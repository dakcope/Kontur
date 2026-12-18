import hmac
import secrets
import unicodedata

from fastapi import HTTPException

from .db import secret


def norm(s):
    return " ".join(unicodedata.normalize("NFC", s).casefold().split())


def valid(s):
    return isinstance(s, str) and bool(s.strip())


def validate(q):
    if (
        not isinstance(q, dict)
        or q.get("version") != 1
        or not valid(q.get("title"))
        or not isinstance(q.get("questions"), list)
        or not q["questions"]
    ):
        raise HTTPException(422, "Проверьте version, title и questions")
    for n, x in enumerate(q["questions"], 1):

        def error(field, n=n):
            raise HTTPException(422, f"Вопрос {n} · {field}")

        if not isinstance(x, dict):
            error("формат")
        if x.get("image_id"):
            if type(x["image_id"]) != int or not valid(x.get("alt")):
                error("описание картинки")
        elif not valid(x.get("text")):
            error("текст")
        match x.get("type"):
            case "short":
                if not valid(x.get("answer")) or len(norm(x["answer"]).split()) > 2:
                    error("ответ из 1–2 слов")
            case "choice":
                o = x.get("options")
                c = x.get("correct")
                if (
                    not isinstance(o, list)
                    or len(o) < 2
                    or not all(map(valid, o))
                    or len(set(o)) != len(o)
                ):
                    error("варианты")
                if (
                    not isinstance(c, list)
                    or not c
                    or any(type(j) != int or j not in range(len(o)) for j in c)
                    or len(set(c)) != len(c)
                ):
                    error("правильные варианты")
            case "match":
                p = x.get("pairs")
                if (
                    not isinstance(p, list)
                    or len(p) < 2
                    or any(
                        not isinstance(z, list) or len(z) != 2 or not all(map(valid, z))
                        for z in p
                    )
                    or any(len(set(col)) != len(p) for col in zip(*p))
                ):
                    error("пары")
            case _:
                error("тип")


def options(x, n, salt):
    vals = x["options"] if x["type"] == "choice" else [p[1] for p in x["pairs"]]
    return [
        {
            "id": hmac.digest(
                secret.encode(), f"{salt}/{n}/{j}".encode(), "sha256"
            ).hex()[:24],
            "text": t,
        }
        for j, t in enumerate(vals)
    ]


def public(q, salt):
    if not q:
        return None
    out = []
    for n, x in enumerate(q["questions"]):
        item = {k: x.get(k) for k in ("type", "text", "image_id", "alt")}
        if x["type"] != "short":
            item["options"] = options(x, n, salt)
            secrets.SystemRandom().shuffle(item["options"])
            if x["type"] == "match":
                item["left"] = [p[0] for p in x["pairs"]]
        out.append(item)
    return {"title": q["title"], "questions": out}


def score(q, salt, answers):
    if not q:
        return 0, 0
    if len(answers) != len(q["questions"]):
        raise HTTPException(422, "Ответьте на все вопросы")
    points = 0
    for n, (x, a) in enumerate(zip(q["questions"], answers)):
        if x["type"] == "short":
            if not valid(a) or len(norm(a).split()) > 2:
                raise HTTPException(422, f"Вопрос {n + 1} · введите 1–2 слова")
            points += norm(a) == norm(x["answer"])
        else:
            ids = [z["id"] for z in options(x, n, salt)]
            if not isinstance(a, list) or not a or any(v not in ids for v in a):
                raise HTTPException(422, f"Заполните вопрос {n + 1}")
            points += (
                a == ids
                if x["type"] == "match"
                else sorted(a) == sorted(ids[j] for j in x["correct"])
            )
    return points, len(answers)
