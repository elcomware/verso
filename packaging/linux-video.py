"""Verify the silent, constant-rate desktop MP4 fallback under an isolated X11 display.

Run from the repository root under Xvfb with the same prerequisites as
linux-journey.py, Node >= 24, local pilot desktop/server builds and a system
FFmpeg with libx264 and ffprobe. The private GStreamer registry models a
Linux WebKit without H.264 WebCodecs. Set STUDIO_TEST_CAPTIONS=1 for the
alternate timed-caption fixture. Allow 15 minutes on software rendering.
"""
import json
import os
from pathlib import Path
import runpy
import signal
import socket
import subprocess
import sys
import tempfile
from time import monotonic, sleep
from urllib.request import Request, ProxyHandler, build_opener

from PIL import Image, ImageChops, ImageStat

journey = Path(__file__).with_name("linux-journey.py")
helpers = runpy.run_path(str(journey))
Studio, key, x, run, search, until = [helpers[k] for k in ("Studio", "key", "x", "run", "search", "until")]


def seed(profile, server):
    # Use the product model and the guest API, never alter the database directly.
    body = run("node", "--input-type=module", "-e", """
      import {createProject} from './frontend/src/features/projects/model.ts'
      const p = createProject()
      p.format = 'story'
      p.pages[0].duration = 15
      if (process.env.STUDIO_TEST_CAPTIONS === '1') {
        p.pages[0].style = 12
        p.captions = {burn:true,cues:[
          {start:5000,end:10000,text:"Part two"},
          {start:10000,end:15000,text:"The end"},
        ]}
      }
      console.log(JSON.stringify(p))
    """)
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    env = {k: v for k, v in os.environ.items() if not k.startswith("STUDIO_")}
    env["HOME"] = str(profile)
    url = f"http://127.0.0.1:{port}/api/projects"
    opener = build_opener(ProxyHandler({}))
    process = subprocess.Popen([server, "-data", profile / "private", "-port", str(port)], cwd=profile, env=env)
    try:
        def ready():
            if process.poll() is not None:
                raise RuntimeError("Fixture server exited")
            try:
                with opener.open(url, timeout=1) as response:
                    return not json.load(response)
            except OSError:
                return False
        until("Guest profile unavailable", ready, 30)
        request = Request(url + "/" + json.loads(body)["id"], data=body.encode(), method="PUT",
                          headers={"Content-Type": "application/json"})
        with opener.open(request, timeout=6) as response:
            if json.load(response)["revision"] != 1:
                raise RuntimeError("Expected first local revision")
    finally:
        process.send_signal(signal.SIGINT)
        process.wait(timeout=10)


def start():
    if len(sys.argv) != 4 or os.environ.get("STUDIO_TEST_X11") != "isolated":
        sys.exit("Set STUDIO_TEST_X11=isolated and pass desktop, server and new proof directory")
    until("An EWMH window manager is required", lambda: "window id" in run("xprop", "-root", "_NET_SUPPORTING_WM_CHECK"))
    if search(helpers["APP_WINDOW"]):
        sys.exit("Display already contains a Verso window")
    proofs = Path(sys.argv[3]).resolve()
    proofs.mkdir(mode=0o700)
    tmp = tempfile.TemporaryDirectory(prefix="studio-native-video-")
    profile = Path(tmp.name)
    seed(profile, Path(sys.argv[2]).resolve(strict=True))
    app = Studio(Path(sys.argv[1]).resolve(strict=True), profile, proofs)
    return app, tmp


def restrict_gstreamer(profile):
    # Model a WebKit system lacking H.264 WebCodecs by giving this one
    # process a private plugin registry without the system's AVC encoders.
    # Neither the desktop executable nor installed plugins are modified.
    source = Path(os.getenv("STUDIO_TEST_GST_PLUGINS", "/usr/lib/x86_64-linux-gnu/gstreamer-1.0"))
    if not (source / "libgstcoreelements.so").is_file():
        sys.exit("Set STUDIO_TEST_GST_PLUGINS to the system GStreamer plugin directory")
    plugins = profile / "plugins"
    plugins.mkdir()
    for path in source.resolve().glob("*.so"):
        if "264" not in path.name and "libav" not in path.name:
            (plugins / path.name).symlink_to(path)
    os.environ.update(GST_PLUGIN_SYSTEM_PATH_1_0=str(plugins), GST_PLUGIN_PATH_1_0="",
                      GST_REGISTRY=str(profile / "gstreamer.bin"))


def verify_cues(path):
    # Measure changes inside the caption area on each decoded frame. The
    # fixture uses a flat background and two cues that switch at 5 s and 10 s.
    frame = (400, 132)
    stride = frame[0] * frame[1]
    video = subprocess.run([
        "ffmpeg", "-hide_banner", "-nostdin", "-loglevel", "error", "-threads", "2",
        "-i", path, "-filter_threads", "1", "-vf", "crop=400:132:340:1420",
        "-f", "rawvideo", "-pix_fmt", "gray", "-threads", "1", "pipe:1",
    ], timeout=120, capture_output=True, check=True)
    if video.stderr or len(video.stdout) != 450 * stride:
        raise ValueError("Incomplete frame decode")
    previous, cuts = None, []
    for i in range(450):
        current = Image.frombytes("L", frame, video.stdout[i * stride:(i + 1) * stride])
        if previous is not None:
            error = ImageStat.Stat(ImageChops.difference(previous, current)).mean[0]
            if error > 1:
                cuts.append(i)
        previous = current
    if cuts != [150, 300]:
        raise ValueError(f"Expected caption changes at 150/300, saw {cuts}")
    print("Caption transitions at frames", cuts)


def verify(app):
    app.size(1380, 900)
    path = app.proofs / "verified.mp4"
    cancelled = app.proofs / "cancelled.mp4"

    def pending():
        return list(app.proofs.glob(".studio-mp4-*"))

    def picker(y, destination=None):
        app.click(680, y)
        choice = until("Expected a native save picker before rendering", lambda: search("^Save a File$"), 35)[0]
        x("windowactivate", "--sync", choice)
        sleep(.8)
        if destination is None:
            run("import", "-window", choice, app.proofs / "picker.png")
            key("Escape")
        else:
            key("ctrl+a")
            x("type", "--delay", 20, destination)
            key("Return")
        until("Save picker remains", lambda: not search("^Save a File$"))
        x("windowactivate", "--sync", app.win)
        sleep(.9)

    app.click(1200, 20)
    sleep(.8)
    app.click(860, 410)
    sleep(.8)
    app.shot("mp4")
    picker(670)
    app.shot("picker-cancelled")
    if pending() or list(app.proofs.glob("*.mp4")):
        raise RuntimeError("Cancelled picker left output")
    print("Native picker cancellation OK")
    picker(675, cancelled)
    until("FFmpeg output not started", pending, 15)
    sleep(2)
    app.shot("encoding")
    app.click(690, 630)
    until("Pending video leaked", lambda: not pending(), 30)
    sleep(1)
    app.shot("encoder-cancelled")
    if cancelled.exists():
        raise RuntimeError("Incomplete MP4 was published")
    print("In-progress cancellation removed temporary file")
    start = monotonic()
    picker(675, path)
    until("Expected FFmpeg output", pending, 20)
    app.shot("retry")
    until("No committed MP4", lambda: path.exists() or not pending(), 900)
    if pending() or not path.exists() or cancelled.exists():
        raise RuntimeError("Invalid or missing video output")
    print("Encoding took", round(monotonic() - start, 2), "s including the picker,", path.stat().st_size, "bytes")
    sleep(1)
    app.shot("finished")

    entries = "stream=codec_name,codec_type,width,height,avg_frame_rate,duration,pix_fmt:frame=best_effort_timestamp_time"
    probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", entries, "-of", "json", path],
                           check=True, capture_output=True, timeout=90, text=True)
    if probe.stderr:
        raise RuntimeError(probe.stderr)
    (app.proofs / "probe.json").write_text(probe.stdout)
    info = json.loads(probe.stdout)
    stream, = info["streams"]
    frames = info["frames"]
    if (stream["codec_type"], stream["codec_name"], stream["pix_fmt"], stream["width"], stream["height"],
        stream["avg_frame_rate"], float(stream["duration"]), len(frames)) != (
            "video", "h264", "yuv420p", 1080, 1920, "30/1", 15, 450):
        raise ValueError(f"Unexpected video {stream}, {len(frames)} frames")
    for i, frame in enumerate(frames):
        if abs(float(frame["best_effort_timestamp_time"]) - i / 30) > 1e-6:
            raise ValueError(f"Unexpected frame time at {i}")
    print("Validated 450 timestamps, no audio,", stream)
    if os.environ.get("STUDIO_TEST_CAPTIONS") == "1":
        verify_cues(path)


if __name__ == "__main__":
    studio, tmp = start()
    try:
        restrict_gstreamer(studio.root)
        initial = studio.start()
        print("Loaded guest fixture", initial)
        verify(studio)
        studio.close()
        if helpers["project"](studio.db) != initial:
            raise ValueError("Export altered the saved project")
    finally:
        studio.stop()
        tmp.cleanup()
