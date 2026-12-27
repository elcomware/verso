#!/usr/bin/env bash
# Recreate the private alpha.12 review archive. Keep this outside release workflows.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
tools="$PWD/packaging/owner-linux"
rev=$(git rev-parse --verify "${1:?Supply the tested commit}^{commit}")
tree=$(git rev-parse "$rev^{tree}")
[[ $tree = 5001ededba211242c36b17d49adcffa6fe6b96bd ]] || {
  echo "Choose the verified alpha.12 source tree. Other trees need their own review." >&2
  exit 1
}
work=${2:?Supply a new, absolute output folder outside the repository}
[[ $work = /* && $work != "$PWD/"* ]] || exit 2
mkdir -m 700 -- "$work"
printf '%s\n' "$tree" > "$work/tree.sha"
# Use the verified remote revision even for a tree reconstructed from a local mirror.
printf '%s\n' afe241de3e9000817de5a0aa3c8501e54f917bb0 > "$work/commit.sha"
mkdir "$work/build"
git archive "$rev" -- . ':!docs/elcomware_brand_assets.zip' | tar -xf - -C "$work/build"
cd "$work/build"
browser=${STUDIO_BROWSER:-}
for name in "${!STUDIO_@}"; do unset "$name"; done
export STUDIO_BROWSER="$browser" STUDIO_PORT=7932 STUDIO_RESULTS="$work/results"
npm --prefix frontend ci --offline --no-audit --no-fund
npm --prefix frontend run build
node frontend/assetReview.mjs --check
test -z "$(node packaging/release.mjs)"
go mod verify
bash packaging/native.sh linux
bash packaging/build-server.sh
bash packaging/acceptance.sh legacy-marks
python3 "$tools/pack.py" "$work"
