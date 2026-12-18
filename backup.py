"""Offline application backup and restore for a fresh Compose project."""

import argparse
import subprocess
from pathlib import Path


def compose(*args):
    subprocess.run(["docker", "compose", *args], check=True)


def backup(folder):
    folder.mkdir()
    compose("stop", "app")
    try:
        compose(
            "exec",
            "-T",
            "db",
            "pg_dump",
            "-U",
            "kontur",
            "-Fc",
            "-f",
            "/tmp/kontur.dump",
            "kontur",
        )
        compose("cp", "db:/tmp/kontur.dump", str(folder / "database.dump"))
        compose("cp", "app:/var/lib/lms/media", str(folder / "media"))
    finally:
        compose("start", "app")


def restore(folder):
    if not (folder / "database.dump").is_file() or not (folder / "media").is_dir():
        raise SystemExit("Incomplete backup")
    if subprocess.check_output(["docker", "compose", "ps", "-aq"]).strip():
        raise SystemExit("Choose an unused COMPOSE_PROJECT_NAME with empty volumes")
    compose("up", "-d", "--wait", "db")
    compose(
        "exec",
        "-T",
        "db",
        "psql",
        "-U",
        "kontur",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
        "SELECT 1 / (count(*)=0)::int FROM pg_tables WHERE schemaname='public'",
    )
    compose("cp", str(folder / "database.dump"), "db:/tmp/kontur.dump")
    compose(
        "exec",
        "-T",
        "db",
        "pg_restore",
        "-U",
        "kontur",
        "-d",
        "kontur",
        "--exit-on-error",
        "--single-transaction",
        "/tmp/kontur.dump",
    )
    compose("up", "--no-start", "--no-build", "--no-deps", "app")
    compose("cp", str(folder / "media") + "/.", "app:/var/lib/lms/media/")
    compose(
        "run",
        "--rm",
        "--no-deps",
        "--user",
        "0",
        "app",
        "chown",
        "-R",
        "10001",
        "/var/lib/lms/media",
    )
    compose("up", "-d", "--no-build", "app")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["backup", "restore"])
    parser.add_argument("folder", type=Path)
    args = parser.parse_args()
    (backup if args.action == "backup" else restore)(args.folder)
