"""Exercise the actual Wails/GTK editor on a disposable X11 display.

Run only under Xvfb with a window manager, e.g. xfwm4. The keyboard and
pointer commands affect the active display. See docs/native.md for details.
"""
from contextlib import closing
import json
import os
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
from time import monotonic, sleep

from PIL import Image, ImageChops, ImageStat

APP_WINDOW = "[Vv]erso|com[.]elcomware[.]socialstudio"


def run(*args, check=True):
    return subprocess.run(list(map(str, args)), check=check, capture_output=True,
                          timeout=12, text=True).stdout.strip()


def x(*args, **kwargs):
    return run("xdotool", *args, **kwargs)


def until(desc, read, timeout=12):
    start = monotonic()
    while monotonic() - start < timeout:
        value = read()
        if value:
            return value
        sleep(.10)
    raise TimeoutError(desc)


def key(*keys):
    x("key", "--clearmodifiers", *keys)


def search(pattern):
    return x("search", "--onlyvisible", "--name", pattern, check=False).splitlines()


def project(db):
    if not db.exists():
        return None
    try:
        with closing(sqlite3.connect(db.as_uri() + "?mode=ro", uri=True, timeout=.2)) as conn:
            rows = conn.execute("select revision,document from projects").fetchall()
    except sqlite3.OperationalError:
        return None
    if not rows:
        return None
    if len(rows) != 1:
        raise ValueError("Expected exactly one local project")
    revision, raw = rows[0]
    doc = json.loads(raw)
    page = doc["pages"][0]
    return revision, page["en"]["title"], page["fr"]["title"], doc["locale"]


def compare_art(label, screen, bounds, export):
    crop = screen.crop(bounds)
    w, h = crop.size
    delta = ImageChops.difference(crop, export.resize(crop.size))
    mean = ImageStat.Stat(delta).mean
    # The dark background dominates. Independently compare the large title
    # area to detect the wrong language even if the backdrop matches.
    title = (int(.11 * w), int(.365 * h), int(.69 * w), int(.43 * h))
    title_error = max(ImageStat.Stat(delta.crop(title)).mean)
    if max(mean) > 8 or title_error > 35:
        raise ValueError(f"{label} and export diverged {mean}, title {title_error}")
    print(label, bounds, "mean RGB difference", [round(v, 2) for v in mean],
          "title max channel", round(title_error, 2))


def artwork(views, export):
    screen, preview = views
    # Default Free build, fresh profile. The dark fixture has no other
    # bright elements here. Check both the logo and the name on the plate.
    badge = export.crop((800, 1260, 1060, 1340)).convert("L").point(lambda v: 255 if v > 190 else 0)
    if badge.histogram()[255] < 5000 or badge.getbbox() != (123, 10, 252, 62):
        raise ValueError("Missing Verso export watermark")
    left, top, right, bottom = badge.getbbox()
    logo = badge.crop((left + 9, top + 8, left + 46, bottom - 8))
    name = badge.crop((left + 57, top + 10, right - 10, bottom - 10))
    if logo.histogram()[0] < 400 or name.histogram()[0] < 400:
        raise ValueError("Missing logo or name in the export watermark")
    # Compact layout at 820x530, 100% X11 scaling, default dark post. Check
    # the four boundaries separately so a clipped artboard cannot pass even
    # if the crop mostly shows a correctly coloured background.
    view = screen.convert('L')
    xline = [x for x in range(90, 537) if view.getpixel((x, 210)) < 100]
    yline = [y for y in range(138, 530) if view.getpixel((192, y)) < 100]
    bounds = (min(xline), min(yline), max(xline) + 1, max(yline) + 1)
    if any(abs(a - b) > 2 for a, b in zip(bounds, (157, 145, 456, 519))):
        raise ValueError(f"Unexpected compact canvas bounds {bounds}")
    compare_art("Compact canvas", screen, bounds, export)
    compare_art("Preview", preview, (270, 95, 550, 444), export)


class Verso:
    def __init__(self, executable, folder, proofs):
        self.root = folder
        self.db = folder / "private" / "studio.db"
        self.exe = executable
        self.proofs = proofs
        self.process = None

    def start(self):
        env = {k: v for k, v in os.environ.items() if not k.startswith("STUDIO_")}
        env.update(HOME=str(self.root), STUDIO_DATA_DIR=str(self.db.parent), STUDIO_QUICK_START="post",
                   XDG_CONFIG_HOME=str(self.root / "config"), XDG_CACHE_HOME=str(self.root / "cache"),
                   XDG_DATA_HOME=str(self.root / "data"), LANG="C.UTF-8", LC_ALL="C.UTF-8")
        self.process = subprocess.Popen([self.exe], env=env, cwd=self.root)
        self.win = until("No Verso window", lambda: search(APP_WINDOW), 40)[0]
        first = until("No autosave", lambda: project(self.db), 50)
        x("windowactivate", "--sync", self.win)
        # On restart the previous revision already exists in SQLite. The GTK
        # surface can be mapped for several seconds before WebKit paints it.
        started = monotonic()
        until("Editor and window controls were not painted", self.painted, 30)
        print("Editor visible after", round(monotonic() - started, 2), "s")
        return first

    def painted(self):
        image = self.shot("launch")
        width, height = image.size
        if width < 600 or height < 400:
            return False
        close_button = image.crop((width - 42, 3, width - 4, 38))
        canvas = image.crop((width // 3, 90, 2 * width // 3, height - 100))
        return (max(ImageStat.Stat(close_button).stddev) > 10 and
                max(ImageStat.Stat(canvas).stddev) > 25)

    def stop(self):
        if self.process and self.process.poll() is None:
            self.process.terminate()
            try:
                self.process.wait(timeout=4)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait()

    def click(self, left, top):
        x("mousemove", "--window", self.win, left, top, "click", 1)

    def geometry(self):
        d = dict(line.split("=") for line in x("getwindowgeometry", "--shell", self.win).splitlines())
        return tuple(int(d[k]) for k in ("X", "Y", "WIDTH", "HEIGHT"))

    def shot(self, name):
        path = self.proofs / (name + ".png")
        run("import", "-window", self.win, path)
        with Image.open(path) as img:
            return img.convert("RGB")

    def size(self, w, h):
        x("windowsize", self.win, w, h)
        until(f"Expected {w}x{h}", lambda: self.geometry()[2:] == (w, h))
        sleep(1.7)

    def close(self):
        self.click(self.geometry()[2] - 22, 21)
        if self.process.wait(timeout=15) != 0:
            raise RuntimeError("Abnormal close")

    def window_actions(self):
        self.size(1380, 900)
        self.shot("desktop")
        before = self.geometry()
        # Let WebKit see the pointer enter the title strip before pressing.
        # The window manager needs motion events after GTK starts the drag.
        x("mousemove", "--window", self.win, 550, 21, "sleep", ".25", "mousedown", 1, "sleep", ".3")
        for _ in range(6):
            x("mousemove_relative", 10, 4, "sleep", ".10")
        x("mouseup", 1)
        until("Title drag did not move window", lambda: self.geometry()[:2] != before[:2])
        after = self.geometry()
        print("Drag", before, "->", after)
        self.click(1320, 21)
        full = tuple(map(int, x("getdisplaygeometry").split()))
        until("Maximise", lambda: self.geometry()[2:] == full)
        sleep(.6)
        self.shot("maximised")
        self.click(full[0] - 60, 21)
        until("Restore", lambda: self.geometry()[2:] == before[2:])
        sleep(.6)
        self.click(1282, 21)
        until("Minimise", lambda: "Iconic" in run("xprop", "-id", self.win, "WM_STATE"))
        x("windowactivate", "--sync", self.win)
        until("Unminimise", lambda: "Normal" in run("xprop", "-id", self.win, "WM_STATE"))
        print("Maximise, restore, minimise and reactivate", full)
        x("windowmove", self.win, 50, 50)
        self.size(1600, 1000)
        self.shot("laptop")

    def compact(self, name):
        # WebKit can present the old desktop layout or just the selection
        # handles for a frame after GTK reports the new window dimensions.
        def visible():
            image = self.shot(name)
            gray = image.convert("L")
            if (gray.getpixel((30, 39)) > 235 and gray.getpixel((305, 135)) > 200
                    and gray.getpixel((192, 210)) < 100 and gray.getpixel((433, 209)) < 100):
                return image
        return until("Compact page not painted", visible, 20)

    def edit(self, locale, text):
        self.size(820, 530)
        x("windowactivate", "--sync", self.win)
        self.compact(locale + "-before")
        x("mousemove", "--window", self.win, 250, 295, "click", "--repeat", 2, 1)
        sleep(1.0)
        key("ctrl+a")
        x("type", "--clearmodifiers", "--delay", 70, text)
        self.shot(locale + "-typed")
        start = monotonic()
        key("ctrl+Return")
        key("ctrl+s")
        index = 1 if locale == "en" else 2
        until("No persisted " + locale + " edit", lambda: (project(self.db) or (None,) * 3)[index] == text)
        print(locale, "commit to SQLite observed after", round(1000 * (monotonic() - start)), "ms")
        sleep(.8)
        self.shot(locale + "-edited")

    def french(self):
        self.size(1380, 900)
        self.shot("language")
        self.click(214, 870)  # Language selector below the brand kit in the left sidebar.
        sleep(.4)
        key("End", "Return")
        until("French selection", lambda: (project(self.db) or (None,))[-1] == "fr")
        self.shot("french")

    def preview(self, locale):
        self.compact(locale + "-ready")
        self.click(606, 21)

        def visible():
            image = self.shot(locale + "-preview")
            gray = image.convert("L")
            # The canvas stays dark behind the modal. Check the dimmed
            # toolbar, the white dialog margin and the portrait itself.
            if (gray.getpixel((30, 39)) <= 235 and gray.getpixel((246, 135)) > 235
                    and gray.getpixel((305, 135)) < 100 and gray.getpixel((192, 210)) < 100):
                return image
        screen = until("Preview did not open", visible, 20)
        key("Escape")
        return self.compact(locale + "-returned"), screen

    def picker(self, keyboard=False):
        if keyboard:
            key("Return")  # Escape restored focus to Export.
        else:
            self.click(656, 21)
        sleep(.6)
        self.shot("export-" + ("return" if keyboard else project(self.db)[3]))
        self.click(405, 451)  # Save PNG below the watermark options.
        choice = until("No GTK picker", lambda: search("^Save a File$"), 25)[0]
        x("windowactivate", "--sync", choice)
        sleep(.7)

    def export(self, locale):
        path = self.proofs / (locale + ".png")
        self.picker(keyboard=locale == "en")
        key("ctrl+a")
        x("type", "--delay", 18, path)
        key("Return")
        until("No output PNG", lambda: path.exists() and path.stat().st_size, 25)
        until("Save picker remains", lambda: not search("^Save a File$"))
        x("windowactivate", "--sync", self.win)
        with Image.open(path) as img:
            if img.size != (1080, 1350) or img.format != "PNG":
                raise ValueError("Unexpected export format or dimensions")
            img.load()
            print(locale, img.size, path.stat().st_size, "bytes")
            return img.convert("RGB")


def verify_identity(window):
    if x("getwindowname", window) != "Verso":
        raise ValueError("The task switcher must display the Verso title")
    if '"com.elcomware.socialstudio"' not in run("xprop", "-id", window, "WM_CLASS"):
        raise ValueError("The desktop application identity changed")


def journey(studio, english_title='Meet the team', french_title='Notre collectif', *, historical=False):
    original = studio.start()
    if not historical:
        verify_identity(studio.win)
    print("Initial autosave", original)
    studio.window_actions()
    studio.edit("en", english_title)
    en = project(studio.db)
    if en[0] <= original[0] or en[2] != original[2]:
        raise ValueError("English edit did not advance revision independently")
    studio.close()
    reopened = studio.start()
    if reopened[1:] != en[1:]:
        raise ValueError("Restart did not preserve the English edit")
    studio.size(820, 530)
    en_screen = studio.preview("en")
    studio.picker()
    key("Escape")
    until("Cancel failed", lambda: not search("^Save a File$"))
    x("windowactivate", "--sync", studio.win)
    sleep(.8)
    studio.shot("cancelled")
    key("Escape")
    sleep(.6)
    studio.shot("focus")
    english = studio.export("en")
    artwork(en_screen, english)
    studio.french()
    studio.edit("fr", french_title)
    fr = project(studio.db)
    if fr[0] <= en[0] or fr[1] != en[1]:
        raise ValueError("French edit did not advance revision independently")
    fr_screen = studio.preview("fr")
    french = studio.export("fr")
    artwork(fr_screen, french)
    print("Final document", fr)
    if not ImageChops.difference(english, french).getbbox():
        raise ValueError("Expected different bilingual exports")
    studio.close()
    if studio.start()[1:] != fr[1:]:
        raise ValueError("Restart did not preserve the French edit")
    studio.shot("reopened-fr")
    studio.close()


if __name__ == "__main__":
    if len(sys.argv) != 3 or os.environ.get("STUDIO_TEST_X11") != "isolated":
        sys.exit("Use a disposable display and STUDIO_TEST_X11=isolated, then pass executable and a new proof directory")
    until("An EWMH window manager is required",
          lambda: "window id" in run("xprop", "-root", "_NET_SUPPORTING_WM_CHECK"))
    width, height = map(int, x("getdisplaygeometry").split())
    if width < 1760 or height < 1130:
        sys.exit("Run with a 1760x1130 display or larger")
    if search(APP_WINDOW):
        sys.exit("Display already contains a Verso window")
    proofs = Path(sys.argv[2]).resolve()
    proofs.mkdir(mode=0o700)
    with tempfile.TemporaryDirectory(prefix="verso-native-") as profile:
        app = Verso(Path(sys.argv[1]).resolve(strict=True), Path(profile), proofs)
        try:
            journey(app)
        finally:
            app.stop()
