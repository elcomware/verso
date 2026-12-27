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

## Evidence from 27 December 2026

- A temporary test key signed each package. The interrupted package failed verification and extraction, leaving the first version and profile unchanged. The test uses a private dpkg database under a disposable root. It checks the actual archive payload, then adjusts archive ownership in the temporary copy to let unprivileged dpkg unpack, upgrade, downgrade and remove it. It checks the executable against the original bytes after each unpack. No host-wide installation occurred.
- Three fresh GTK profiles saved **Meet the team / Notre collectif**, **Open day / Portes ouvertes** and **Read together / Lire ensemble**. Each campaign passed window controls, independent edits, restart, narrow preview, cancelled file selection and two 1080 × 1350 PNG exports. Each reopened with the expected revision and both headlines after the upgrade and rollback. Removing the package retained all three projects, the test database and a separate media fixture.
- The first run timed out entering text in the second profile. Explicit window activation, additional time for the input to open and a typed-text screenshot made the repeatable workflow observable. The complete rerun passed. The container used Xvfb with a disposable D-Bus session and a test-only WebKit sandbox exception. Normal desktop launch, accessibility tools and physical hardware still require verification.
- Both test versions used the same compiled application. This checks package replacement and file retention. It cannot establish upgrade compatibility with an earlier schema. Require real distribution signatures, a previous signed binary, a dependency-resolving installation in an isolated system, a failed migration exercise and platform-specific Windows and macOS tests before release. Nothing here authorises distribution.
