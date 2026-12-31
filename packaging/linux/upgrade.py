"""Rehearse Debian updates only inside a disposable, unprivileged test root.

By default the same build tests packaging. Supply a pair to test different
executables without changing the local build. Never register a
package with the machine, read a real profile, or use a release signing key.
"""
from pathlib import Path
import argparse
import hashlib
import os
import runpy
import sqlite3
import subprocess
import tempfile


root = Path(__file__).resolve().parents[2]
package = "elcomware-social-studio"
binary = Path("usr/bin/verso")


def run(*args, success=True):
    result = subprocess.run(args, cwd=root, capture_output=True, text=True)
    if (result.returncode == 0) != success:
        raise RuntimeError(f"{args[0]} returned {result.returncode}: {result.stderr[:512]}")
    return result.stdout.strip()


def digest(path):
    with path.open("rb") as data:
        return hashlib.file_digest(data, "sha256").hexdigest()


def require(ok, message):
    if not ok:
        raise ValueError(message)


def rehearse(work, native, editors, campaigns):
    target = work / "root"
    admin = target / "var/lib/dpkg"
    admin.mkdir(parents=True)
    (admin / "status").touch()
    app = target / binary
    references = {n: digest(editor) for n, editor in enumerate(editors, start=1)}
    key = work / "fixture.pem"
    pub = work / "fixture.pub"
    run("openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048", "-out", key)
    run("openssl", "pkey", "-in", key, "-pubout", "-out", pub)
    dpkg = ["dpkg", "--root=" + str(target), "--log=" + str(work / "dpkg.log"),
            "--force-not-root", "--no-triggers"]

    def check(version, reference):
        actual = run("dpkg-query", "--admindir=" + str(admin), "-W", "-f=${Version}", package)
        require(actual == version and digest(app) == reference, "wrong version or executable")

    def build(number):
        version = "1.0.0~test." + str(number)
        deb = work / (version + ".deb")
        sig = deb.with_suffix(".sig")
        editor = editors[number - 1]
        run("bash", "packaging/linux/deb.sh", version, deb, editor)
        tags = next(line.split("=", 1)[1] for line in run("go", "version", "-m", editor).splitlines()
                    if line.startswith("\tbuild\t-tags="))
        dependencies = ("libgtk-3-0, libwebkit2gtk-4.1-0" if "gtk3" in tags.split(",")
                        else "libgtk-4-1, libwebkitgtk-6.0-4")
        require(run("dpkg-deb", "--field", deb, "Depends") == dependencies,
                "package dependencies do not match the desktop runtime")
        run("openssl", "dgst", "-sha256", "-sign", key, "-out", sig, deb)
        return version, deb, sig, references[number]

    def verify(deb, sig, valid=True):
        run("openssl", "dgst", "-sha256", "-verify", pub, "-signature", sig, deb, success=valid)

    def unpack(candidate):
        version, deb, sig, reference = candidate
        verify(deb, sig)
        with tempfile.TemporaryDirectory(dir=work) as staging:
            tree = Path(staging) / "deb"
            run("dpkg-deb", "--raw-extract", deb, tree)
            files = {str(p.relative_to(tree)) for p in tree.rglob("*") if not p.is_dir()}
            require(files == {"DEBIAN/control", "DEBIAN/md5sums", str(binary),
                              "usr/share/applications/com.elcomware.socialstudio.desktop",
                              "usr/share/mime/packages/com.elcomware.socialstudio.xml",
                              "usr/share/icons/hicolor/256x256/apps/com.elcomware.socialstudio.png"},
                    "unexpected package data or installer hook")
            require(digest(tree / binary) == reference, "packaged executable differs")
            # A normal Debian archive owns /usr as root. Exercise unprivileged
            # dpkg file replacement on the same bytes with fixture ownership.
            shadow = Path(staging) / "user-owned.deb"
            run("dpkg-deb", "--build", "-Zgzip", "-z1", tree, shadow)
            # Keep peak space bounded when the old and new editor coexist.
            (tree / binary).unlink()
            run(*dpkg, "--unpack", shadow)
        check(version, reference)
        print("Verified and unpacked", version, reference, flush=True)

    first, next_build = build(1), build(2)
    unpack(first)
    snapshots = {}
    # Updates must preserve both original and new installation directories.
    for name in ("SocialStudio", "Verso"):
        profiles = target / "home/creator/.config/Elcomware" / name
        profiles.mkdir(parents=True)
        db = profiles / "studio.db"
        with sqlite3.connect(db) as conn:
            conn.execute("CREATE TABLE retained(value TEXT)")
            conn.execute("INSERT INTO retained VALUES (?)", (name + " · École · 東京",))
        original = profiles / "original.jpg"
        original.write_bytes(os.urandom(1024))
        for item in (db, original):
            snapshots[item] = digest(item)

    def retained():
        for item, expected in snapshots.items():
            require(digest(item) == expected, f"profile content changed for {item.name}")

    cases = []
    if native:
        gui = runpy.run_path(str(root / "packaging/linux/journey.py"))
        require(os.environ.get("STUDIO_TEST_X11") == "isolated" and not gui["search"](gui["APP_WINDOW"]),
                "Use a disposable X11 display with a window manager")
        width, height = map(int, gui["x"]("getdisplaygeometry").split())
        require(width >= 1760 and height >= 1130,
                "Use a 1760x1130 or larger display")
        for n, titles in enumerate([("Meet the team", "Notre collectif"), ("Open day", "Portes ouvertes"),
                                    ("Read together", "Lire ensemble")][:campaigns]):
            folder = target / "home" / f"trial-{n}"
            folder.mkdir()
            proofs = work / f"proofs-{n}"
            proofs.mkdir()
            studio = gui["Verso"](app, folder, proofs)
            try:
                # Previous builds may still show the old task-switcher label.
                gui["journey"](studio, *titles, historical=editors[0] != editors[1])
                expected = gui["project"](studio.db)
                require(expected and expected[0] > 0 and expected[1] and expected[2],
                        "a saved bilingual project is required")
                cases.append((studio, expected))
                print("Saved campaign", n + 1, expected, flush=True)
            finally:
                studio.stop()

    def reopen():
        retained()
        for studio, expected in cases:
            try:
                require(studio.start() == expected, "saved campaign changed across package versions")
                studio.close()
                require(gui["project"](studio.db) == expected, "campaign changed on close")
                print("Reopened campaign", expected, flush=True)
            finally:
                studio.stop()

    damaged = work / "interrupted.deb"
    damaged.write_bytes(next_build[1].read_bytes()[:8192])
    verify(damaged, next_build[2], False)
    run("dpkg-deb", "--extract", damaged, work / "quarantine", success=False)
    check(first[0], first[3])
    retained()
    print("Interrupted update rejected. Previous package and data intact.", flush=True)
    unpack(next_build)
    reopen()
    unpack(first)
    reopen()
    run(*dpkg, "--remove", package)
    require(not app.exists(), "uninstall left the program behind")
    retained()
    if native:
        for studio, expected in cases:
            require(gui["project"](studio.db) == expected, "campaign removed on uninstall")
    print(f"Upgrade, rollback and uninstall retained SQLite and media. Native campaigns checked: {len(cases)}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--native", action="store_true", help="run GTK campaigns on an isolated display")
    parser.add_argument("--from-binary", type=Path, help="previous Linux desktop executable")
    parser.add_argument("--to-binary", type=Path, help="new Linux desktop executable")
    parser.add_argument("--campaigns", type=int, choices=(1, 2, 3), default=3,
                        help="number of independent native test profiles (default 3)")
    options = parser.parse_args()
    editors = (root / "bin/verso",) * 2
    if options.from_binary or options.to_binary:
        if not (options.from_binary and options.to_binary):
            parser.error("Pass both --from-binary and --to-binary, or neither")
        editors = tuple(path.resolve(strict=True) for path in (options.from_binary, options.to_binary))
        if digest(editors[0]) == digest(editors[1]):
            parser.error("The paired executable test requires different builds")
    if os.geteuid() == 0:
        parser.error("Use an ordinary, unprivileged test user")
    os.umask(0o077)
    with tempfile.TemporaryDirectory(prefix="verso-deb-") as folder:
        rehearse(Path(folder), options.native, editors, options.campaigns)
