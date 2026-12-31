#!/usr/bin/env bash
# Produce a private Debian test package from the prepared native editor.
# No registration, maintainer scripts, data migration, install or upload.
set -euo pipefail
cd "$(dirname "$0")/../.."
if [[ ( $# != 2 && $# != 3 ) || ! "$1" =~ ^[0-9]+\.[0-9]+\.[0-9]+~(alpha|beta|test)\.[0-9]+([.+][0-9a-z]+)*$ ]]; then
  echo 'Usage: bash packaging/linux/deb.sh 1.0.0~test.1 /private/path/to/output.deb [/absolute/path/to/desktop]' >&2
  exit 2
fi
version=$1
output=$2
if [[ "$output" != /*.deb || -e "$output" || -L "$output" ]]; then
  echo 'Use a new absolute .deb path in a private output directory.' >&2
  exit 2
fi
editor=${3:-"$PWD/bin/verso"}
[[ "$editor" == /* && -f "$editor" && -x "$editor" ]] || {
  echo 'Specify an absolute path to the Linux desktop executable.' >&2
  exit 2
}
test -s frontend/dist/features.json
tags=$(node packaging/build/release.mjs)
meta=$(go version -m "$editor")
# Inspect the executable, since it may come from an earlier preview archive.
# Require the exact feature tags for either supported runtime.
expected="production,purego${tags:+,$tags}"
depends="libgtk-4-1, libwebkitgtk-6.0-4"
if grep -Fqx -- $'\tbuild\t-tags='"$expected,gtk3" <<< "$meta"; then
  expected+=",gtk3"
  depends="libgtk-3-0, libwebkit2gtk-4.1-0"
fi
for field in 'GOARCH=amd64' 'GOOS=linux' "-tags=$expected"; do
  grep -Fqx -- $'\tbuild\t'"$field" <<< "$meta" || {
    echo 'Rebuild the matching private Linux x64 editor first.' >&2
    exit 1
  }
done
stage=$(mktemp -d "$(dirname "$output")/.verso-deb.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
root="$stage/root"
umask 022
install -d -m 0755 "$root/DEBIAN" "$root/usr/share/applications"
install -D -m 0755 "$editor" "$root/usr/bin/verso"
install -D -m 0644 packaging/assets/icon.png "$root/usr/share/icons/hicolor/256x256/apps/com.elcomware.socialstudio.png"
launcher="$root/usr/share/applications/com.elcomware.socialstudio.desktop"
cat > "$launcher" <<'DESKTOP'
[Desktop Entry]
Type=Application
Name=Verso
Comment=Write, design and export content offline
Comment[fr]=Rédiger, concevoir et exporter des contenus hors connexion
Exec=/usr/bin/verso %f
MimeType=application/vnd.verso.project+zip;application/vnd.verso.pack+zip;
Icon=com.elcomware.socialstudio
Terminal=false
Categories=Graphics;Publishing;
DESKTOP
desktop-file-validate "$launcher"
install -d -m 0755 "$root/usr/share/mime/packages"
cat > "$root/usr/share/mime/packages/com.elcomware.socialstudio.xml" <<'XML'
<mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">
  <mime-type type="application/vnd.verso.project+zip"><comment>Verso Project</comment><glob pattern="*.verso"/></mime-type>
  <mime-type type="application/vnd.verso.pack+zip"><comment>Verso Pack</comment><glob pattern="*.versopack"/></mime-type>
</mime-info>
XML
cat > "$root/DEBIAN/control" <<CONTROL
Package: elcomware-social-studio
Version: $version
Section: graphics
Priority: optional
Architecture: amd64
Maintainer: Elcomware <contact@elcomware.com>
Installed-Size: $(du -sk "$root/usr" | cut -f1)
Depends: $depends
Description: Verso private offline design editor
 Create bilingual posts, carousels, video, articles and books. Private testing only.
CONTROL
(cd "$root"; find usr -type f -print0 | LC_ALL=C sort -z | xargs -0 md5sum > DEBIAN/md5sums)
dpkg-deb --root-owner-group --build -Zgzip -z3 "$root" "$stage/candidate.deb"
chmod 0600 "$stage/candidate.deb"
# A same-filesystem link never overwrites a concurrent build.
ln -- "$stage/candidate.deb" "$output"
sha256sum "$output"
