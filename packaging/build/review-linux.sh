#!/usr/bin/env bash
# Build precisely HEAD without touching local edits or any existing installed app.
set -euo pipefail
cd "$(dirname "$0")/../.."
root=$PWD
commit=$(git rev-parse HEAD)
id=${commit:0:12}
mkdir -p bin .local
stage=$(mktemp -d "$root/.local/review-build-XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
git archive "$commit" | tar -x -C "$stage"
ln -s "$root/frontend/node_modules" "$stage/frontend/node_modules"
cd "$stage"
unset STUDIO_ACCOUNT_URL STUDIO_GOOGLE_DESKTOP_CLIENT_ID STUDIO_COMMERCIAL
VERSO_BUILD_ID="$id" npm --prefix frontend run build
bash packaging/build/native.sh linux
install -m755 bin/verso "$root/bin/verso-ss8-review-$id"
sed "s/@BUILD@/$id/g" packaging/linux/review.sh >bin/preview
install -m755 bin/preview "$root/bin/verso-issue13-preview"
sha256sum "$root/bin/verso-ss8-review-$id"
