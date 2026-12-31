# Private Linux packaging and recovery

## Work offline

Start the installed application and open a saved project or create one as a guest. Before disconnecting, import any photos, voices, clips and permitted pack originals needed for the campaign. Make a local backup from the project menu. Keep separate originals with the backup when prompted. Verify local access by closing and reopening the project before travelling.

Edit the two languages independently. Check each preview and export a local PNG. Manual reminders need the application running. Sign-in, fetching new media, live licence checks and network transfers need connectivity. Reopen Verso and compare saved versions before accepting a Drive update. Keep both copies if two devices edited the same draft. Never restore a queued posting database over a live publishing host.

## Build a local test package

Use an ordinary Linux x64 account with Go, Node.js, Debian packaging tools, OpenSSL and desktop-file-utils. Use the same [feature selection](release-features.md) for the frontend and native app. Run the following from the repository root with a fresh checkout.

```bash
npm --prefix frontend ci
npm --prefix frontend run build
bash packaging/build/native.sh linux
python3 packaging/linux/upgrade.py
```

The test builds two private test versions with [deb.sh](../packaging/linux/deb.sh). It requires absolute new output paths and a matching private Linux amd64 binary. The package contains the executable, application icon and desktop launcher. The default build requires GTK 4 and WebKitGTK 6.0. For older desktops use `VERSO_LINUX_GTK=3 bash packaging/build/native.sh linux` before the rehearsal. The packager reads the binary's build tags and declares GTK 3 and WebKitGTK 4.1 for that build. Both packages use the same application identity, have no maintainer scripts and leave profiles outside the package.

For the full three-campaign exercise, use the [isolated Xvfb test setup](native.md#private-linux-keyboard-window-and-export-checks) with `python3 packaging/linux/upgrade.py --native` as the Python command. This controls the disposable display with simulated keyboard and pointer input. Do not run it on an active personal desktop.

## Compare two desktop binaries

Extract each owner ZIP into a different private folder. Verify the ZIP hashes against the owner handoff, then run the commands below with the paths of the two extracted directories. Keep the matching built frontend and feature selection available. The test packages use temporary Debian versions `1.0.0~test.1` and `1.0.0~test.2`. These labels distinguish the two package payloads even when both ZIPs describe the same alpha.

```bash
first=/private/initial/Verso
next=/private/next/Verso
(cd "$first" && sha256sum -c SHA256SUMS)
(cd "$next" && sha256sum -c SHA256SUMS)
python3 packaging/linux/upgrade.py \
  --from-binary "$first/verso" --to-binary "$next/verso"
```

The pair must contain distinct executable bytes. Each unpack checks its own reference SHA-256, including the restore of the initial package. Omit both paths for a single-binary rehearsal. Keep package identifiers stable for in-place updates.

On a disposable X11 session with an active window manager, repeat the Python command with `--native --campaigns 1` for one complete campaign. Omit `--campaigns` to use all three profiles. The GTK check edits and exports with the initial application, closes it, opens the saved profile with the new one, then checks it again after restoring the initial build.

## Remaining release checks

Verify distribution signatures, a previous signed release, dependency resolution, installation in a disposable operating system, interrupted schema migration and rollback. Repeat on Windows and macOS. Do not install test packages over a working profile.
