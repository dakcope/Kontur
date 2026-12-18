import hmac
import os
import re
import secrets
import time
from collections import defaultdict

from argon2.exceptions import VerifyMismatchError
from fastapi import Depends, FastAPI, HTTPException, Request, Response, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.exc import IntegrityError

from .db import (
    Path,
    account,
    add,
    assets,
    course,
    courses,
    engine,
    events,
    lessons,
    media,
    members,
    ph,
    prod,
    rows,
    sa,
    save,
    secret,
    sessions,
    users,
)
from .files import track, upload
from .quiz import public, score, validate

app = FastAPI()
api = "/api/v1"


def check(ok, msg="Нет доступа", code=403):
    if not ok:
        raise HTTPException(code, msg)


def one(db, t, i, lock=False):
    r = rows(db, t, t.c.id == i, lock=lock)
    check(r, "Запись не найдена", 404)
    return r[0]


def conn():
    with engine.begin() as db:
        yield db


@app.exception_handler(IntegrityError)
async def duplicate(req, exc):
    return JSONResponse({"detail": "Запись уже существует"}, 409)


@app.middleware("http")
async def security(req: Request, next_call):
    if not prod and req.url.scheme == "https":
        return Response(status_code=403)
    if prod and req.url.scheme != "https":
        return Response(status_code=403)
    if (
        req.method not in ["GET", "HEAD", "OPTIONS"]
        and req.headers.get("x-kontur") != "1"
    ):
        return Response(status_code=403)
    r = await next_call(req)
    r.headers["X-Content-Type-Options"] = "nosniff"
    r.headers["Cache-Control"] = "private, no-store"
    return r


@app.get("/health/live")
def live():
    return {"ok": True}


@app.get("/health/ready")
def ready():
    try:
        with engine.connect() as db:
            if db.scalar(
                sa.text("select version_num from alembic_version")
            ) == "0001" and os.access(media, os.W_OK):
                return live()
    except sa.exc.SQLAlchemyError:
        return Response(status_code=503)
    return Response(status_code=503)


def digest(s):
    return hmac.new(secret.encode(), s.encode(), "sha256").hexdigest()


def current(req: Request, db=Depends(conn)):
    s = rows(db, sessions, sessions.c.token == digest(req.cookies.get("sid", "")))
    check(s and s[0]["data"]["expires"] > time.time(), "Войдите снова", 401)
    u = one(db, users, s[0]["uid"])
    if u["data"]["change"]:
        check(req.url.path in [api + "/password", api + "/logout", api + "/state"])
    return u


tries = defaultdict(list)


@app.post(api + "/login")
def login(d: dict, req: Request, res: Response, db=Depends(conn)):
    k = req.client.host
    tries[k] = [x for x in tries[k] if x > time.time() - 60]
    check(len(tries[k]) < 12, "Подождите минуту", 429)
    tries[k].append(time.time())
    found = rows(db, users, users.c.login == str(d.get("login", "")).lower().strip())
    check(found, "Проверьте логин и пароль", 400)
    u = found[0]
    check(
        not prod or d.get("password") not in ("admin", "teacher", "user", "11111"),
        "Смените демопароль",
    )
    try:
        ph.verify(u["data"]["password"], str(d.get("password", "")))
    except VerifyMismatchError:
        raise HTTPException(400, "Проверьте логин и пароль") from None
    check(
        not u["data"]["change"] or not prod or u["data"]["expires"] > time.time(),
        "Временный пароль истёк",
    )
    if tries[k]:
        tries[k].pop()
    token = secrets.token_urlsafe(32)
    add(
        db,
        sessions,
        {"expires": time.time() + 43200},
        uid=u["id"],
        token=digest(token),
    )
    res.set_cookie(
        "sid", token, httponly=True, secure=prod, samesite="strict", max_age=43200
    )
    return True


@app.post(api + "/logout")
def logout(req: Request, res: Response, db=Depends(conn)):
    db.execute(
        sessions.delete().where(sessions.c.token == digest(req.cookies.get("sid", "")))
    )
    res.delete_cookie("sid")
    return True


@app.post(api + "/password")
def password(d: dict, u=Depends(current), db=Depends(conn)):
    p = d.get("password", "")
    check(isinstance(p, str) and len(p) >= 10, "Нужно минимум 10 символов", 422)
    save(db, users, u["id"], dict(u["data"], change=False, password=ph.hash(p)))
    db.execute(sessions.delete().where(sessions.c.uid == u["id"]))
    return True


def staff(c):
    return [c["owner"], *c["data"]["authors"]]


def enrolled(db, cid):
    return [m["uid"] for m in rows(db, members, members.c.cid == cid)]


def event(db, k, uid, cid=None, **data):
    return add(db, events, dict(at=time.time(), **data), kind=k, uid=uid, cid=cid)


def notify(db, uid, cid, text, lid=0, peer=0):
    event(db, "notice", uid, cid, text=text, lid=lid, peer=peer, read=False)


def opened(v):
    return v and v["start"] <= time.time()


def progress(db, uid, l):
    v = l["data"].get("live") or {}
    history = [
        r["data"]
        for r in rows(
            db,
            events,
            events.c.uid == uid,
            events.c.cid == l["cid"],
            events.c.kind == "attempt",
        )
        if r["data"]["lid"] == l["id"]
    ]
    active = [a for a in history if a["version"] == v.get("version")]
    logs = [
        r["data"]
        for r in rows(
            db,
            events,
            events.c.uid == uid,
            events.c.cid == l["cid"],
            events.c.kind == "activity",
        )
        if r["data"]["lid"] == l["id"]
    ]
    return {
        "history": history,
        "done": any(a["passed"] for a in active),
        "best": max([a["points"] for a in active], default=0),
        "logs": logs,
    }


@app.get(api + "/state")
def state(u=Depends(current), db=Depends(conn)):
    i = u["id"]
    role = u["data"]["role"]
    me = {
        "id": i,
        "login": u["login"],
        "role": role,
        "change": u["data"]["change"],
        "demo": not prod,
    }
    if me["change"]:
        return {"me": me}
    people = rows(db, users)
    catalog = []
    for c in rows(db, courses):
        cid = c["id"]
        ids = enrolled(db, cid)
        edit = i in staff(c)
        units = []
        for l in rows(db, lessons, lessons.c.cid == cid):
            v = l["data"].get("live")
            if not edit and not v:
                continue
            units.append(
                {
                    "id": l["id"],
                    "title": (v or l["data"]["draft"])["title"],
                    "start": v and v["start"],
                    "order": (v or l["data"]["draft"])["order"],
                    "final": l["data"]["final"],
                    "draft": edit and l["data"].get("dirty"),
                    "progress": progress(db, i, l) if i in ids and opened(v) else None,
                }
            )
        catalog.append(
            dict(
                **c["data"],
                id=cid,
                owner=c["owner"],
                edit=edit,
                count=len(ids),
                joined=i in ids,
                lessons=sorted(units, key=lambda x: (x["final"], x["order"])),
            )
        )
    inbox = []
    for r in rows(db, events, events.c.kind.in_(["proposal", "notice", "private"])):
        if (
            r["uid"] == i
            or (r["kind"] == "private" and r["data"]["to"] == i)
            or (r["kind"] == "proposal" and role == "admin")
        ):
            inbox.append(r)
    visible = {p for c in catalog for p in [c["owner"], *c["authors"]]} | {
        m["uid"] for m in inbox
    }
    return {
        "me": me,
        "courses": catalog,
        "events": inbox,
        "people": [
            {
                "id": p["id"],
                "login": p["login"],
                "role": p["data"]["role"],
                "email": p["email"] if role == "admin" else "",
            }
            for p in people
            if role == "admin" or p["id"] in visible
        ],
    }


@app.post(api + "/manage/{op}")
def manage(op: str, d: dict, u=Depends(current), db=Depends(conn)):
    i = u["id"]
    role = u["data"]["role"]
    if op == "read":
        for r in rows(db, events, events.c.uid == i, events.c.kind == "notice"):
            if r["id"] == d["id"]:
                save(db, events, r["id"], dict(r["data"], read=True))
        return True
    title = str(d.get("title", "")).strip()
    if op == "propose":
        check(role == "teacher" and title)
        return event(
            db,
            "proposal",
            i,
            title=title,
            description=d.get("description", ""),
            status="pending",
        )
    check(role == "admin")
    if op == "user":
        name = d["login"].strip().lower()
        check(
            re.fullmatch(r"[\w.-]{2,50}", name)
            and "@" in d["email"]
            and d["role"] in ["teacher", "student", "admin"],
            "Проверьте данные",
            422,
        )
        pw = secrets.token_urlsafe(16) if prod else "11111"
        account(db, name, d["email"].strip().lower(), d["role"], pw, True)
        return pw
    if op == "course":
        check(
            title and one(db, users, d["owner"])["data"]["role"] in ("teacher", "admin")
        )
        return course(db, title, d["owner"], d.get("description", ""))
    if op == "decision":
        r = one(db, events, d["id"], True)
        check(r["kind"] == "proposal")
        if r["data"]["status"] != "pending":
            return False
        a = r["data"]
        status = "Принято" if d["yes"] else "Отклонено"
        cid = course(db, a["title"], r["uid"], a["description"]) if d["yes"] else None
        save(db, events, r["id"], dict(a, status=status))
        notify(db, r["uid"], cid, status + " · " + a["title"])
        return True
    raise HTTPException(404)


@app.post(api + "/course/{cid}/{op}")
def action(cid: int, op: str, d: dict, u=Depends(current), db=Depends(conn)):
    i = u["id"]
    c = one(db, courses, cid, True)
    data = c["data"]
    ids = enrolled(db, cid)
    if op == "join":
        if i in ids:
            return True
        check(
            (not data["deadline"] or time.time() < data["deadline"])
            and (not data["limit"] or len(ids) < data["limit"]),
            "Запись закрыта",
            409,
        )
        return add(db, members, {}, uid=i, cid=cid)
    if op == "author":
        check(
            u["data"]["role"] == "admin"
            and one(db, users, d["uid"])["data"]["role"] == "teacher"
        )
        if d["uid"] not in staff(c):
            save(db, courses, cid, dict(data, authors=data["authors"] + [d["uid"]]))
        return True
    check(i in staff(c))
    if op == "settings":
        check(
            type(d["limit"]) is int
            and d["limit"] >= 0
            and isinstance(d["deadline"], (float, int))
        )
        save(db, courses, cid, dict(data, limit=d["limit"], deadline=d["deadline"]))
        return True
    ls = rows(db, lessons, lessons.c.cid == cid)
    if op == "report":
        return [
            {
                "login": one(db, users, j)["login"],
                "units": [
                    dict(
                        title=l["data"]["live"]["title"],
                        final=l["data"]["final"],
                        quiz=bool(l["data"]["live"]["quiz"]),
                        available=bool(opened(l["data"]["live"])),
                        **progress(db, j, l),
                    )
                    for l in ls
                    if l["data"].get("live")
                ],
            }
            for j in ids
        ]
    if op == "new":
        final = bool(d.get("final"))
        check(
            not final or not any(l["data"]["final"] for l in ls),
            "Итоговый тест уже создан",
            409,
        )
        return add(
            db,
            lessons,
            {
                "draft": {
                    "title": "Итоговый тест" if final else "Новый урок",
                    "order": len(ls) + 1,
                    "start": 0,
                    "body": "",
                    "files": [],
                    "quiz": None,
                },
                "rev": 1,
                "dirty": True,
                "final": final,
            },
            cid=cid,
        )
    raise HTTPException(404)


@app.post(api + "/upload/{cid}")
def send(cid: int, file: UploadFile, u=Depends(current), db=Depends(conn)):
    check(u["id"] in staff(one(db, courses, cid)))
    return upload(db, cid, file)


def resources(v):
    return v["files"] + [
        q["image_id"]
        for q in (v.get("quiz") or {}).get("questions", [])
        if q.get("image_id")
    ]


def accessible(db, l, i):
    v = l["data"].get("live")
    check(opened(v) and i in enrolled(db, l["cid"]))
    return v


@app.api_route(api + "/file/{lid}/{fid}", methods=["GET", "HEAD"])
def file(
    lid: int,
    fid: int,
    req: Request,
    preview: bool = False,
    u=Depends(current),
    db=Depends(conn),
):
    l = one(db, lessons, lid)
    i = u["id"]
    if preview:
        check(i in staff(one(db, courses, l["cid"])))
        v = l["data"]["draft"]
    else:
        v = accessible(db, l, i)
    check(fid in resources(v))
    a = one(db, assets, fid)
    check(a["cid"] == l["cid"])
    f = a["data"]
    path = media / f["path"]
    check(path.is_file(), "Файл недоступен", 404)
    from starlette.background import BackgroundTask

    def issued():
        with engine.begin() as tx:
            event(tx, "activity", i, l["cid"], lid=lid, name=f["name"], fid=fid)

    full = (
        req.method == "GET"
        and not preview
        and "range" not in req.headers
        and f["type"] == "doc"
    )
    return FileResponse(
        path,
        filename=f["name"] if f["type"] == "doc" else None,
        background=BackgroundTask(issued) if full else None,
    )


@app.post(api + "/lesson/{lid}/{op}")
def lesson(lid: int, op: str, d: dict, u=Depends(current), db=Depends(conn)):
    i = u["id"]
    l = one(db, lessons, lid, True)
    a = l["data"]
    cid = l["cid"]
    c = one(db, courses, cid)

    def files(v):
        return [
            dict(
                id=j,
                **{k: x for k, x in one(db, assets, j)["data"].items() if k != "path"},
            )
            for j in v["files"]
        ]

    if op in ("edit", "save", "publish", "validate"):
        check(i in staff(c))
        if op == "edit":
            return {
                "value": a["draft"],
                "rev": a["rev"],
                "files": files(a["draft"]),
                "final": a["final"],
            }
        if op == "validate":
            validate(d)
            for fid in resources({"files": [], "quiz": d}):
                check(
                    one(db, assets, fid)["cid"] == cid
                    and one(db, assets, fid)["data"]["type"] == "image"
                )
            return True
        check(d.get("rev") == a["rev"], "Черновик изменён другим автором", 409)
        v = {
            k: d["value"].get(k)
            for k in ("body", "title", "quiz", "files", "start", "order")
        }
        check(
            isinstance(v.get("title"), str)
            and isinstance(v.get("body"), str)
            and isinstance(v.get("order"), int)
            and isinstance(v.get("start"), (int, float))
            and isinstance(v.get("files"), list),
            "Проверьте поля",
            422,
        )
        for j in v["files"]:
            check(isinstance(j, int) and one(db, assets, j)["cid"] == cid)
        a.update(draft=v, rev=a["rev"] + 1, dirty=True)
        if op == "publish":
            check(
                v["title"].strip()
                and (
                    v.get("quiz")
                    or (not a["final"] and (v["body"].strip() or v["files"]))
                ),
                "Добавьте название и содержание",
                422,
            )
            if v.get("quiz") is not None:
                validate(v["quiz"])
                for fid in resources({"files": [], "quiz": v["quiz"]}):
                    check(
                        one(db, assets, fid)["cid"] == cid
                        and one(db, assets, fid)["data"]["type"] == "image"
                    )
            old = a.get("live") or {}
            version = old.get("version", 0) + int(
                not old or old.get("quiz") != v.get("quiz")
            )
            a.update(live=dict(v, version=version), dirty=False)
            for j in enrolled(db, cid):
                notify(db, j, cid, "Опубликован урок «" + v["title"] + "»", lid)
        save(db, lessons, lid, a)
        return a["rev"]
    v = accessible(db, l, i)
    salt = f"{i}-{lid}-{v['version']}"
    if op == "open":
        if v["body"]:
            event(db, "activity", i, cid, lid=lid, name="Текст открыт")
        return dict(
            **{k: x for k, x in v.items() if k not in ("quiz", "files")},
            quiz=public(v["quiz"], salt),
            files=files(v),
            progress=progress(db, i, l),
        )
    if op == "submit":
        check(d.get("version") == v["version"], "Обновите урок", 409)
        points, total = score(v["quiz"], salt, d.get("answers", []))
        event(
            db,
            "attempt",
            i,
            cid,
            lid=lid,
            version=v["version"],
            points=points,
            total=total,
            passed=points == total,
        )
        return progress(db, i, l)
    if op == "video":
        check(d["fid"] in v["files"])
        return track(db, i, cid, lid, d)
    if op == "comments":
        return [
            dict(**r["data"], login=one(db, users, r["uid"])["login"])
            for r in rows(db, events, events.c.kind == "comment", events.c.cid == cid)
            if r["data"]["lid"] == lid
        ]
    if op == "comment" or op == "ask":
        msg = d["text"].strip()
        check(0 < len(msg) <= 5000)
        if op == "comment":
            return event(db, "comment", i, cid, lid=lid, text=msg)
        j = d["to"]
        check(j in staff(c) and j != i)
        notify(db, j, cid, "Вопрос · " + v["title"], lid, i)
        return event(db, "private", i, cid, lid=lid, text=msg, to=j, title=v["title"])
    raise HTTPException(404)


@app.post(api + "/reply/{mid}")
def reply(mid: int, d: dict, u=Depends(current), db=Depends(conn)):
    r = one(db, events, mid)
    i = u["id"]
    a = r["data"]
    check(r["kind"] == "private" and i in [r["uid"], a["to"]])
    j = a["to"] if i == r["uid"] else r["uid"]
    check(0 < len(d["text"].strip()) <= 5000)
    notify(db, j, r["cid"], "Ответ · " + a["title"], a["lid"], i)
    return event(
        db, "private", i, r["cid"], lid=a["lid"], title=a["title"], text=d["text"], to=j
    )


if Path("static").exists():
    app.mount("/", StaticFiles(directory="static", html=True))
