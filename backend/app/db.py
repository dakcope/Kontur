import os
import secrets
import time
from pathlib import Path

import sqlalchemy as sa
from argon2 import PasswordHasher

env = os.environ["APP_ENV"]
assert_env = env in ("demo", "test", "production")
prod = env == "production"
secret = os.environ["SECRET_KEY"]
if not assert_env or (prod and len(secret) < 32):
    raise RuntimeError("Invalid configuration")
media = Path(
    os.getenv("MEDIA_ROOT", "media" if env == "test" else "/var/lib/lms/media")
)
media.mkdir(parents=True, exist_ok=True)
engine = sa.create_engine(os.environ["DATABASE_URL"], pool_pre_ping=True)
meta = sa.MetaData()
ph = PasswordHasher()


def table(name, *fields):
    return sa.Table(
        name,
        meta,
        sa.Column("id", sa.Integer, primary_key=True),
        *fields,
        sa.Column("data", sa.JSON, nullable=False),
    )


def ref(k, t):
    return sa.Column(
        k, sa.Integer, sa.ForeignKey(t + ".id"), nullable=False, index=True
    )


def key(k):
    return sa.Column(k, sa.String, unique=True, nullable=False)


users = table("users", key("login"), key("email"))
sessions = table("sessions", key("token"), ref("uid", "users"))
courses = table("courses", ref("owner", "users"))
members = table(
    "members",
    ref("uid", "users"),
    ref("cid", "courses"),
    sa.UniqueConstraint("uid", "cid"),
)
lessons = table("lessons", ref("cid", "courses"))
assets = table("assets", ref("cid", "courses"))
events = table(
    "events",
    ref("uid", "users"),
    sa.Column("cid", sa.Integer, index=True),
    sa.Column("kind", sa.String, index=True),
)


def rows(db, t, *where, lock=False):
    q = sa.select(t).where(*where).order_by(t.c.id)
    return [dict(r) for r in db.execute(q.with_for_update() if lock else q).mappings()]


def add(db, t, data, **kw):
    return db.execute(t.insert().values(data=data, **kw)).inserted_primary_key[0]


def save(db, t, i, data):
    db.execute(t.update().where(t.c.id == i).values(data=data))


def account(db, login, email, role, password, change=False):
    return add(
        db,
        users,
        {
            "role": role,
            "password": ph.hash(password),
            "change": change,
            "expires": time.time() + 86400,
        },
        login=login,
        email=email,
    )


def course(db, title, owner, description=""):
    return add(
        db,
        courses,
        {
            "title": title,
            "description": description,
            "authors": [],
            "limit": 0,
            "deadline": 0,
        },
        owner=owner,
    )


if __name__ == "__main__":
    with engine.begin() as db:
        if rows(db, users, users.c.login == "admin"):
            raise SystemExit("Admin exists")
        pw = secrets.token_urlsafe(18)
        account(db, "admin", "admin@localhost", "admin", pw, True)
        print(pw)
