#!/usr/bin/env bash
# Recreate the private alpha.12 review archive. Keep this outside release workflows.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
repo="$PWD"
tools="$PWD/packaging/owner-linux"
rev=$(git rev-parse --verify "${1:?Supply the tested commit}^{commit}")
tree=$(git rev-parse "$rev^{tree}")
case "$tree" in
  5001ededba211242c36b17d49adcffa6fe6b96bd) source_commit=afe241de3e9000817de5a0aa3c8501e54f917bb0; revision="" ;;
  6904d9f022d54722a3be043e30db4da4c4c03259) source_commit=6bf7c39d1e9ad01007e7df88bf6f85375f61812d; revision="-R2" ;;
  8dae64b64ed000344016df16afa06357e6a9dc7b) source_commit=be090106094dc29f9b5b93ef229d9d2586bd9a48; revision="-R3" ;;
  148e47f29f8aa4614828126d81b9f1c4c36b0cc1) source_commit=9b6f4df8333f8e25733ea37e2d7d83376153ca63; revision="-R4" ;;
  bde909b73bc01e53ad8e1c22a6b9b27ce7f0958a) source_commit=2aed1c89faab28f58eb906c6918da24e2fdadaea; revision="-R5" ;;
  f5556ed742ef83547269a827cb7dee8a84214870) source_commit=3f4317b38ec732acbd97959e779dedd2afee45c5; revision="-R6" ;;
  *) echo "Choose a verified alpha.12 source tree. Other trees need their own review." >&2; exit 1 ;;
esac
work=${2:?Supply a new, absolute output folder outside the repository}
[[ $work = /* && $work != "$PWD/"* ]] || exit 2
mkdir -m 700 -- "$work"
printf '%s\n' "$tree" > "$work/tree.sha"
# Use the verified remote revision even for a tree reconstructed from a local mirror.
printf '%s\n' "$source_commit" > "$work/commit.sha"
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
if [[ $revision != -R5 && $revision != -R6 ]]; then
  # Earlier application trees predate their packaging changes.
  tools="$work/r4-tools"
  mkdir "$tools"
  git -C "$repo" archive 400ded5b303d108d88750c888309a792210035d9 packaging/owner-linux | tar xf - -C "$tools" --strip-components=2
fi
python3 "$tools/pack.py" "$work" "$revision"
