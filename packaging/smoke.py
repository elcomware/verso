"""Check the bundled editor, Wails calls and the initial SQLite autosave together."""

import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import time


def verify(executable):
    with tempfile.TemporaryDirectory(prefix="studio-smoke-") as folder:
        db = Path(folder) / "studio.db"
        app = subprocess.Popen([executable], env={**os.environ, "STUDIO_DATA_DIR": folder, "STUDIO_QUICK_START": "post"})
        try:
            deadline = time.monotonic() + 50
            while time.monotonic() < deadline:
                if app.poll() is not None:
                    raise RuntimeError(f"Studio exited with status {app.returncode}")
                if db.exists():
                    conn = sqlite3.connect(f"{db.as_uri()}?mode=ro", uri=True, timeout=2)
                    try:
                        row = conn.execute("SELECT revision, document FROM projects LIMIT 1").fetchone()
                        if row and row[0] > 0 and json.loads(row[1])["pages"]:
                            print("The packaged editor saved a project through the Wails bridge.")
                            return
                    except sqlite3.OperationalError:
                        # SQLite can be busy creating the first tables.
                        pass
                    finally:
                        conn.close()
                time.sleep(0.5)
            raise TimeoutError("No autosaved project after 50 seconds")
        finally:
            if app.poll() is None:
                app.terminate()
                try:
                    app.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    app.kill()
                    app.wait()


if __name__ == "__main__":
    verify(sys.argv[1])
