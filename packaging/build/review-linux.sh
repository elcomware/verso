#!/usr/bin/env bash
# Build precisely HEAD without touching local edits or any existing installed app.
set -euo pipefail
cd "$(dirname "$0")/../.."
root=$PWD
profile=${1:-issue13}
case "$profile" in issue13|ui03|ui03-editor) ;; *) exit 2;; esac
commit=$(git rev-parse HEAD)
id=${commit:0:12}
# Keep compatibility builds, test profiles and launchers separate.
if [[ "${VERSO_LINUX_GTK:-4}" == 3 ]]; then
  [[ "$profile" == ui03-editor ]] || { echo "Use ui03-editor for GTK 3" >&2; exit 2; }
  id="$id-gtk3"
  profile="$profile-gtk3"
fi
mkdir -p bin .local
stage=$(mktemp -d "$root/.local/review-build-XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
git archive "$commit" | tar -x -C "$stage"
ln -s "$root/frontend/node_modules" "$stage/frontend/node_modules"
cd "$stage"
unset STUDIO_ACCOUNT_URL STUDIO_GOOGLE_DESKTOP_CLIENT_ID STUDIO_COMMERCIAL
VERSO_BUILD_ID="$id" npm --prefix frontend run build
bash packaging/build/native.sh linux
if [[ "$profile" == ui03 ]]; then
  bash packaging/build/server.sh
  install -m755 bin/verso-server "$root/bin/verso-ui03-server"
fi
install -m755 bin/verso "$root/bin/verso-ss8-review-$id"
sed -e "s/preview-issue13/preview-$profile/g" -e "s/@BUILD@/$id/g" packaging/linux/review.sh >bin/preview
install -m755 bin/preview "$root/bin/verso-$profile-preview"
sha256sum "$root/bin/verso-ss8-review-$id"
