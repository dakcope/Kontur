import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.db import env
from app.main import app
from app.quiz import norm, public, score, validate
from app.seed_demo import content, quiz, seed


@pytest.fixture(scope="module", autouse=True)
def setup():
    if env != "test":
        pytest.fail("Use APP_ENV=test and isolated PostgreSQL")
    seed()
    seed()


def session(name, pw=None):
    client = TestClient(
        app, headers={"X-Kontur": "1"}, base_url="http://testserver/api/v1/"
    )
    assert client.post("login", json={"login": name, "password": pw or name}).is_success
    return client


def post(client, path, **data):
    r = client.post(path, json=data)
    assert r.is_success, r.text
    return r.json()


def test_content():
    assert norm("  СлОвО  ") == "слово"
    validate(json.loads(Path("../docs/quiz.example.json").read_text("utf8")))
    for _, _, units in content:
        for title, _, lines in units:
            q = quiz(title, lines)
            assert 10 <= len(q["questions"]) <= 15
            view = public(q, "salt")
            answers = []
            for x, y in zip(q["questions"], view["questions"]):
                assert not {"correct", "pairs", "answer"} & y.keys()
                if x["type"] == "short":
                    answers.append(x["answer"].upper())
                else:
                    options = {o["text"]: o["id"] for o in y["options"]}
                    answers.append(
                        [options[b] for a, b in x["pairs"]]
                        if "pairs" in x
                        else [options[x["options"][j]] for j in x["correct"]]
                    )
            assert score(q, "salt", answers) == (10, 10)


def test_access_and_progress():
    a, t, s = session("admin"), session("teacher"), session("user")
    teacher = t.get("state").json()["me"]["id"]
    cid = post(a, "manage/course", owner=teacher, title=uuid4().hex)
    base = f"course/{cid}/"
    lid = post(t, base + "new")
    path = f"lesson/{lid}/"
    post(s, base + "join")
    assert s.post(path + "open", json={}).status_code == 403
    assert s.post(path + "edit", json={}).status_code == 403
    assert a.post(path + "edit", json={}).status_code == 403
    v = post(t, path + "edit")["value"]
    v.update(body="Материал", quiz=quiz("Тест", "Язык|Python"))
    upload = t.post(f"upload/{cid}", files={"file": ("a.md", b"1234567890")}).json()
    fid = upload["id"]
    v["files"] = [fid]
    f = f"file/{lid}/{fid}"
    assert s.get(f, headers={"Range": "bytes=1-3"}).status_code == 403
    rev = post(t, path + "save", value=v, rev=1)
    assert t.post(path + "save", json={"value": v, "rev": 1}).status_code == 409
    rev = post(t, path + "publish", value=v, rev=rev)
    assert s.head(f).status_code == 200
    assert s.get(f, headers={"Range": "bytes=1-3"}).content == b"234"
    assert s.get(f, headers={"Range": "bytes=30-"}).status_code == 416
    assert post(s, path + "submit", version=1, answers=[" PYTHON "])["done"]
    assert post(s, path + "submit", version=1, answers=["java"])["done"]
    mid = post(s, path + "ask", to=teacher, text="Лично")
    assert post(s, path + "comments") == []
    assert a.post(f"reply/{mid}", json={"text": "x"}).status_code == 403
    post(t, f"reply/{mid}", text="Ответ")
    assert post(t, base + "report")[0]["units"][0]["done"]
    v["quiz"] = quiz("Новая версия", "Язык|Rust")
    post(t, path + "publish", value=v, rev=rev)
    p = post(s, path + "open")["progress"]
    assert not p["done"] and len(p["history"]) == 2


def test_capacity():
    a = session("admin")
    cid = post(
        a, "manage/course", owner=a.get("state").json()["me"]["id"], title=uuid4().hex
    )
    post(a, f"course/{cid}/settings", limit=1, deadline=0)
    clients = [session("teacher"), session("user")]
    with ThreadPoolExecutor(2) as pool:
        assert sorted(
            pool.map(
                lambda c: c.post(f"course/{cid}/join", json={}).status_code, clients
            )
        ) == [200, 409]


def test_temporary():
    a = session("admin")
    name = uuid4().hex
    pw = post(a, "manage/user", login=name, email=name + "@example.org", role="student")
    u = session(name, pw)
    assert u.post("course/1/join", json={}).status_code == 403
    assert u.post("password", json={"password": "a" * 9}).status_code == 422
    post(u, "password", password="a" * 10)
    assert u.get("state").status_code == 401
    assert not session(name, "a" * 10).get("state").json()["me"]["change"]
