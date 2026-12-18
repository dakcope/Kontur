import math
import secrets
import time
import zipfile

from fastapi import HTTPException
from mutagen.mp4 import MP4
from PIL import Image

from .db import Path, add, assets, events, media, rows, save


def upload(db, cid, file):
    ext = Path(file.filename).suffix.lower()
    path = media / (secrets.token_hex(22) + ext)
    kind = "doc"
    duration = 0
    try:
        size = 0
        with path.open("xb") as out:
            while chunk := file.file.read(65536):
                size += len(chunk)
                if size > (512 if ext == ".mp4" else 24) * 1024**2:
                    raise ValueError
                out.write(chunk)
        if ext == ".mp4":
            info = MP4(path).info
            duration = info.length
            with path.open("rb") as f:
                import mmap

                with mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_READ) as m:
                    if (
                        m[4:8] != b"ftyp"
                        or m.find(b"avc1") < 0
                        or m.find(b"mp4a") < 0
                        or not duration > 0
                    ):
                        raise ValueError
            kind = "video"
        elif ext in [".jpg", ".jpeg", ".png"]:
            with Image.open(path) as im:
                if (
                    im.format != ("PNG" if ext == ".png" else "JPEG")
                    or im.width * im.height > 20000000
                ):
                    raise ValueError
                im.verify()
            kind = "image"
        elif ext in [".docx", ".pptx"]:
            with zipfile.ZipFile(path) as z:
                if (
                    sum(f.file_size for f in z.infolist()) > 100 * 1024**2
                    or (
                        "word/document.xml"
                        if ext == ".docx"
                        else "ppt/presentation.xml"
                    )
                    not in z.namelist()
                ):
                    raise ValueError
        elif ext == ".md":
            if "\0" in path.read_text("utf8"):
                raise ValueError
        elif ext != ".pdf" or not path.read_bytes().startswith(b"%PDF-"):
            raise ValueError
    except Exception as exc:
        path.unlink(missing_ok=True)
        raise HTTPException(422, "Проверьте размер и формат файла") from exc
    data = {"name": Path(file.filename).name, "type": kind, "duration": duration}
    return dict(id=add(db, assets, dict(data, path=path.name), cid=cid), **data)


def track(db, i, cid, lid, d):
    fid = d["fid"]
    duration = rows(db, assets, assets.c.id == fid)[0]["data"]["duration"]
    pos = float(d["pos"])
    now = time.time()
    if not math.isfinite(pos) or not 0 <= pos <= duration + 1 or not duration:
        raise HTTPException(422)
    old = [
        r
        for r in rows(
            db,
            events,
            events.c.uid == i,
            events.c.cid == cid,
            events.c.kind == "activity",
        )
        if r["data"].get("video") == fid and r["data"]["lid"] == lid
    ]
    a = old[-1]["data"] if old else {"video": fid, "lid": lid, "intervals": [], "at": 0}
    if not isinstance(d.get("tab"), str) or not isinstance(d.get("seq"), int):
        raise HTTPException(422)
    if a.get("tab") == d["tab"] and d["seq"] <= a.get("seq", -1):
        return a["name"]
    a["seq"] = d["seq"]
    dt = now - a["at"]
    if (
        a.get("tab") == d["tab"]
        and a.get("playing")
        and 0 < dt < 15
        and 0 < pos - a["pos"] <= 2 * dt + min(dt * 0.1, 0.35)
        and d["action"] != "seek"
    ):
        merged = []
        for x, y in sorted(a["intervals"] + [[a["pos"], min(duration, pos)]]):
            if merged and x <= merged[-1][1]:
                merged[-1][1] = max(y, merged[-1][1])
            else:
                merged.append([x, y])
        a["intervals"] = merged
    pct = int(100 * sum(y - x for x, y in a["intervals"]) / duration)
    a.update(
        tab=d["tab"],
        playing=d["action"] in ["play", "tick"],
        pos=pos,
        at=now,
        name=f"Видео {pct}%" + (" · просмотрено" if pct >= 90 else ""),
    )
    if old:
        save(db, events, old[-1]["id"], a)
    else:
        add(db, events, a, uid=i, cid=cid, kind="activity")
    return a["name"]
