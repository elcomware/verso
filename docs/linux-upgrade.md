# Private Linux packaging and recovery

## Work offline

Start the installed application and open a saved project or create one as a guest. Before disconnecting, import any photos, voices, clips and permitted pack originals needed for the campaign. Make a local backup from the project menu. Keep separate originals with the backup when prompted. Verify local access by closing and reopening the project before travelling.

Edit the two languages independently. Check each preview and export a local PNG. Manual reminders need the application running. Sign-in, fetching new media, live licence checks and network transfers need connectivity. Reopen Studio and compare saved versions before accepting a Drive update. Keep both copies if two devices edited the same draft. Never restore a queued posting database over a live publishing host.

## Build a local test package

Use an ordinary Linux x64 account with Go, Node.js, Debian packaging tools, OpenSSL and desktop-file-utils. Use the same [feature selection](release-features.md) for the frontend and native app. Run the following from the repository root with a fresh checkout.

```bash
npm --prefix frontend ci
npm --prefix frontend run build
bash packaging/native.sh linux
python3 packaging/linux-upgrade.py
```

The test builds two private test versions with [linux-deb.sh](../packaging/linux-deb.sh). It requires absolute new output paths and a matching private Linux amd64 binary. The package contains the executable, application icon and desktop launcher. It declares GTK4 and WebKitGTK 6.0 dependencies and has no maintainer scripts. Profiles remain outside the package.

For the full three-campaign exercise, use the [isolated Xvfb test setup](native.md#private-linux-keyboard-window-and-export-checks) with `python3 packaging/linux-upgrade.py --native` as the Python command. This controls the disposable display with simulated keyboard and pointer input. Do not run it on an active personal desktop.

## Compare two desktop binaries

Extract each owner ZIP into a different private folder. Verify the ZIP hashes against the owner handoff, then run the commands below with the paths of the two extracted directories. Keep the matching built frontend and feature selection available. The test packages use temporary Debian versions `1.0.0~test.1` and `1.0.0~test.2`. These labels distinguish the two package payloads even when both ZIPs describe the same alpha.

```bash
first=/private/initial/Sivora
next=/private/r3/Sivora
(cd "$first" && sha256sum -c SHA256SUMS)
(cd "$next" && sha256sum -c SHA256SUMS)
python3 packaging/linux-upgrade.py \
  --from-binary "$first/social-studio" --to-binary "$next/social-studio"
```

The pair must contain distinct executable bytes. Each unpack checks its own reference SHA-256, including the restore of the initial package. Omit both paths to repeat the earlier single-build exercise. The executable and package identifiers stay unchanged across the Sivora name change.

On a disposable X11 session with an active window manager, repeat the Python command with `--native --campaigns 1` for one complete campaign. Omit `--campaigns` to use all three profiles. The GTK check edits and exports with the initial application, closes it, opens the saved profile with the new one, then checks it again after restoring the initial build.

## Distinct-build rehearsal on 27 December 2026

| Sivora owner binary | Source revision | Desktop SHA-256 |
| --- | --- | --- |
| Initial alpha.12 | `afe241de3e9000817de5a0aa3c8501e54f917bb0` | `614306d9f7421c6dffb8fc16162e426619ce214753af935992d9bf54c1f13b8b` |
| Alpha.12 R3 | `be090106094dc29f9b5b93ef229d9d2586bd9a48` | `dcc2f94355fc9a80212d685fc0e2c29b5551b3af229a83154af326c0deaa95d3` |

The original ZIP manifests verified. The private test key signed both disposable Debian packages. The truncated R3 package failed verification and extraction. The initial executable still matched its own digest. The complete R3 package replaced it, the rollback restored the original bytes, and removal left the synthetic SQLite and media files unchanged. The temporary root, database, packages and key were discarded.

The first GUI pass missed the moved title control. After updating the native selectors and canvas coordinates, one disposable GTK profile completed the full exercise. The initial desktop saved **Meet the team / Notre collectif**, exported both 1080 × 1350 PNGs and passed the compact canvas and preview comparisons. R3 opened revision 4 with the same two titles and French selected. Rolling back restored the original executable, which reopened the same revision and both titles. The project remained after simulated removal.

This run used Xvfb with a temporary D-Bus session. A local test wrapper exposed that session to the disposable home directories. The container needed a process-only WebKit sandbox exception. Neither owner binary nor the generated Debian packages changed system sandbox policy. A virtual machine and a real system installation were outside this test.

## Earlier single-build rehearsal on 27 December 2026

- A temporary test key signed each package. The interrupted package failed verification and extraction, leaving the first version and profile unchanged. The test uses a private dpkg database under a disposable root. It checks the actual archive payload, then adjusts archive ownership in the temporary copy to let unprivileged dpkg unpack, upgrade, downgrade and remove it. It checks the executable against the original bytes after each unpack. No host-wide installation occurred.
- Three fresh GTK profiles saved **Meet the team / Notre collectif**, **Open day / Portes ouvertes** and **Read together / Lire ensemble**. Each campaign passed window controls, independent edits, restart, narrow preview, cancelled file selection and two 1080 × 1350 PNG exports. Each reopened with the expected revision and both headlines after the upgrade and rollback. Removing the package retained all three projects, the test database and a separate media fixture.
- The first run timed out entering text in the second profile. Explicit window activation, additional time for the input to open and a typed-text screenshot made the repeatable workflow observable. The complete rerun passed. The container used Xvfb with a disposable D-Bus session and a test-only WebKit sandbox exception. Normal desktop launch, accessibility tools and physical hardware still require verification.
- The earlier test used the same compiled application twice. The distinct-build test above adds executable replacement across revisions.

## Remaining release checks

The two owner builds belong to the same alpha. This exercise did not introduce a database schema change. Real distribution signatures, a previous signed release, dependency resolution and installation in a disposable operating system, an interrupted migration across schemas, and Windows and macOS verification remain open. Neither simulation installed packages on the host or authorised public distribution.
