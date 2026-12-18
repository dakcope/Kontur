from pathlib import Path
import secrets, subprocess, time, urllib.request, os

if not Path(".env").exists():
    with open(".env", "x") as f:
        f.write(
            f"SECRET_KEY={secrets.token_hex(32)}\nDB_PASSWORD={secrets.token_hex(24)}\n"
        )
subprocess.run(["docker", "compose", "build", "app"], check=True)
subprocess.run(["docker", "compose", "up", "-d", "--no-build", "app"], check=True)
url = "http://127.0.0.1:" + os.getenv(
    "PORT",
    dict(
        line.split("=", 1)
        for line in Path(".env").read_text().splitlines()
        if "=" in line
    ).get("PORT", "8000"),
)
for _ in range(60):
    try:
        urllib.request.urlopen(url + "/health/ready", timeout=2).close()
        print(url)
        break
    except OSError:
        time.sleep(1)
else:
    raise SystemExit("docker compose logs app init")
