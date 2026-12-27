"""EW-050. Exercise private SQLite recovery using a disposable loopback host.

This is a test, never a command to restore a live queue. No user database,
operator configuration, network identity or external service is used.
"""
from contextlib import closing, contextmanager
from datetime import datetime, timedelta, timezone
from http.client import HTTPConnection
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic
import base64
import json
import os
import re
import selectors
import signal
import sqlite3
import subprocess

ROOT = Path(__file__).resolve().parents[1]
SERVER = ROOT / "bin/social-studio-server"


def check(condition, detail):
    if not condition:
        raise RuntimeError(detail)


def call(port, method, path, body=None, expected=200):
    with closing(HTTPConnection("127.0.0.1", port, timeout=15)) as conn:
        headers = {"Content-Type": "application/json", "Origin": f"http://127.0.0.1:{port}"}
        conn.request(method, path, json.dumps(body) if body is not None else None, headers)
        result = conn.getresponse()
        raw = result.read()
        check(result.status == expected, f"{method} {path} returned {result.status}")
        return json.loads(raw) if raw else None


@contextmanager
def isolated(folder):
    env = {"HOME": str(folder), "GOMAXPROCS": "1", "GOMEMLIMIT": "128MiB"}
    start = monotonic()
    proc = subprocess.Popen([SERVER, "-port", "0", "-data", folder], env=env, cwd=folder,
                            stderr=subprocess.PIPE, text=True)
    try:
        with selectors.DefaultSelector() as selector:
            selector.register(proc.stderr, selectors.EVENT_READ)
            check(selector.select(timeout=20), "Studio did not start")
        match = re.search(r"http://127[.]0[.]0[.]1:(\d+)$", proc.stderr.readline().strip())
        check(match, "local-only Studio address missing")
        port = int(match[1])
        call(port, "GET", "/api/health")
        print(f"{folder.name} ready in {monotonic()-start:.3f} s")
        check(not any(c['connected'] for c in call(port, "GET", "/api/channels")), "require manual mode")
        yield port
        usage = Path(f"/proc/{proc.pid}/status").read_text()
        rss = re.search(r"VmHWM:\s+(\d+)", usage)
        cpu = Path(f"/proc/{proc.pid}/stat").read_text().split()
        seconds = (int(cpu[13])+int(cpu[14]))/os.sysconf("SC_CLK_TCK")
        print(f"Peak RSS {int(rss[1]) / 1024:.1f} MiB, CPU {seconds:.2f} s")
    finally:
        if proc.poll() is None:
            proc.send_signal(signal.SIGTERM)
            try:
                proc.wait(timeout=12)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
                raise
        proc.stderr.close()
        check(proc.returncode == 0, "local host failed graceful termination")


def trial(work):
    original, restored = work / "original", work / "restored"
    for folder in (original, restored):
        folder.mkdir(mode=0o700)
    image = "data:image/png;base64," + base64.b64encode((ROOT / "packaging/icon.png").read_bytes()).decode()
    page = dict(id="page-1", zoom=100, size=90, align="left", logo="none", accent="gold", duration=5,
                en={"title": "Open studio"}, fr={"title": "Portes ouvertes"})
    saved = []
    job_ids = []
    with isolated(original) as port:
        now = datetime.now(timezone.utc)
        for i in range(25):
            key = f"campaign-{i}"
            project = dict(schema=1, id=key, name=f"Atelier {i}", revision=0,
                           locale="fr", format="portrait", pages=[page])
            doc = call(port, "PUT", "/api/projects/" + key, project)
            persisted = call(port, "GET", "/api/projects/" + key)
            check(persisted["revision"] == doc["revision"] and
                  persisted["pages"][0]["fr"]["title"] == page["fr"]["title"] and
                  persisted["pages"][0]["en"]["title"] == page["en"]["title"], "incorrect draft")
            saved.append(persisted)
            job = dict(id="reminder-" + key, channel="linkedin", project=key, auto=False,
                       caption=doc["name"], alt="Studio", image=image, timeZone="Africa/Lome",
                       scheduledAt=(now + timedelta(days=2, minutes=i)).isoformat())
            delivery = call(port, "POST", "/api/deliveries", job)
            check(delivery["status"] == "queued", "incorrect scheduled state")
            job_ids.append(delivery["id"])
        source = original / "studio.db"
        snapshot = restored / "studio.db"
        # The SQLite backup API includes committed WAL pages. Copying a
        # running database file alone can lose them.
        started = monotonic()
        with closing(sqlite3.connect(source.as_uri() + "?mode=ro", uri=True)) as db, \
             closing(sqlite3.connect(snapshot)) as copy:
            db.backup(copy)
            check(copy.execute("PRAGMA integrity_check").fetchall() == [("ok",)], "corrupt backup")
        print(f"Checked SQLite snapshot {snapshot.stat().st_size} bytes in {monotonic()-started:.3f} s")
        call(port, "DELETE", "/api/deliveries/" + job_ids[0])
        check([d["id"] for d in call(port, "GET", "/api/deliveries") if d["status"] == "cancelled"]
              == [job_ids[0]], "cancellation missing")
    with isolated(restored) as port:
        check(len(call(port, "GET", "/api/projects")) == len(saved), "project count differs")
        for doc in saved:
            result = call(port, "GET", "/api/projects/" + doc["id"])
            check(result == doc, "different saved revision or edit")
        jobs = call(port, "GET", "/api/deliveries")
        check(sorted(d["id"] for d in jobs) == sorted(job_ids), "lost or repeated job")
        for job in jobs:
            check(job["status"] == "queued" and not job["auto"], "unintended dispatch")
            media = call(port, "GET", "/api/deliveries/" + job["id"] + "/media")
            check(media["image"] == image, "changed media")
        call(port, "DELETE", "/api/deliveries/" + job_ids[1])
    with isolated(restored) as port:
        jobs = call(port, "GET", "/api/deliveries")
        check([job["id"] for job in jobs if job["status"] == "cancelled"] == [job_ids[1]],
              "cancellation crossed databases or was lost")
        print("25 bilingual projects, 25 manual jobs, private media and isolated cancellation survived recovery.")


if __name__ == "__main__":
    os.umask(0o077)
    with TemporaryDirectory(prefix="studio-rehearsal-") as where:
        trial(Path(where))
