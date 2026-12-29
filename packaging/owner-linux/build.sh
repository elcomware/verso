#!/usr/bin/env bash
# Recreate the private alpha.12 review archive. Keep this outside release workflows.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
tools="$PWD/packaging/owner-linux"
rev=$(git rev-parse --verify "${1:?Supply the tested commit}^{commit}")
tree=$(git rev-parse "$rev^{tree}")
r4_tree=148e47f29f8aa4614828126d81b9f1c4c36b0cc1
case "$tree" in
  5001ededba211242c36b17d49adcffa6fe6b96bd) source_commit=afe241de3e9000817de5a0aa3c8501e54f917bb0; revision="" ;;
  6904d9f022d54722a3be043e30db4da4c4c03259) source_commit=6bf7c39d1e9ad01007e7df88bf6f85375f61812d; revision="-R2" ;;
  8dae64b64ed000344016df16afa06357e6a9dc7b) source_commit=be090106094dc29f9b5b93ef229d9d2586bd9a48; revision="-R3" ;;
  "$r4_tree") source_commit=9b6f4df8333f8e25733ea37e2d7d83376153ca63; revision="-R4" ;;
  bde909b73bc01e53ad8e1c22a6b9b27ce7f0958a) source_commit=2aed1c89faab28f58eb906c6918da24e2fdadaea; revision="-R5" ;;
  f5556ed742ef83547269a827cb7dee8a84214870) source_commit=3f4317b38ec732acbd97959e779dedd2afee45c5; revision="-R6" ;;
  37906024440eb5adfcf63de6192955aefcfdb3d5) source_commit=95c4b5d3cf8a3e1baf2d820b61473e87746f0850; revision="-R7" ;;
  b0fa3003743e7dac3812f68b9afad6798712d548) source_commit=ae0e47ba4679a216e95a2c68335ab4faf6667cce; revision="-SS6" ;;
  3efa53ed57c1ae89703596977a55ae7d1580997d) source_commit=bbd234b9c8acf58abdc3996c5421346549a3a468; revision="-Maths" ;;
  *) echo "Choose a verified alpha.12 source tree. Other trees need their own review." >&2; exit 1 ;;
esac
work=${2:?Supply a new, absolute output folder outside the repository}
[[ $work = /* && $work != "$PWD/"* ]] || exit 2
mkdir -m 700 -- "$work"
printf '%s\n' "$tree" > "$work/tree.sha"
# Use the verified remote revision even for a tree reconstructed from a local mirror.
printf '%s\n' "$source_commit" > "$work/commit.sha"
mkdir "$work/build"
if [[ $revision == -R7 || $revision == -SS6 || $revision == -Maths ]]; then
  git archive "$rev" -- . ':!docs/elcomware_brand_assets.zip' ':!packaging/assets/mark.png' | tar -xf - -C "$work/build"
else
  git archive "$rev" -- . ':!docs/elcomware_brand_assets.zip' | tar -xf - -C "$work/build"
fi
if [[ $revision != -R5 && $revision != -R6 && $revision != -R7 && $revision != -SS6 && $revision != -Maths ]]; then
  # The R4 tree contains the exact launcher and instructions used for R1–R4.
  # Extract just those files so every revision uses today's package checks.
  mkdir "$work/r4-tools"
  git archive "$r4_tree:packaging/owner-linux" start-test START-HERE.txt | tar -xf - -C "$work/r4-tools"
elif [[ $revision != -R7 && $revision != -SS6 && $revision != -Maths ]]; then
  # Pin the approved guides too. Later edits and renames must not change R5/R6.
  guides_tree=a6bc9a14c6dac5bd6b0cb5a59a80ec5f126d4e73
  mkdir "$work/guides"
  for guide in studio-quickstart.md studio-quickstart-fr.md; do
    git cat-file blob "$guides_tree:docs/$guide" > "$work/guides/$guide"
  done
fi
cd "$work/build"
browser=${STUDIO_BROWSER:-}
for name in "${!STUDIO_@}"; do unset "$name"; done
export STUDIO_BROWSER="$browser" STUDIO_PORT=7932 STUDIO_RESULTS="$work/results"
npm --prefix frontend ci --offline --no-audit --no-fund
npm --prefix frontend run build
review=frontend/tooling/assetReview.mjs
if [[ ! -f $review ]]; then review=frontend/assetReview.mjs; fi
# The SS6 application predates the corrected EW-044 report. Compare the
# generated inventory in this disposable archive to the reviewed SS6 bytes.
# The checked-in pack review keeps the separate editorial rights notes.
if [[ $revision == -SS6 ]]; then
  node "$review" --write
  echo '39e54911a945198acca3bf6d74f9846e4b79fa24f4628625785cea07212622e7  docs/asset-review.md' | sha256sum --check -
fi
node "$review" --check
# Run the original build tools from the pinned tree.
go mod verify
if [[ $revision == -R7 || $revision == -SS6 || $revision == -Maths ]]; then
  test -z "$(node packaging/build/release.mjs)"
  bash packaging/build/native.sh linux
  bash packaging/build/server.sh
  bash packaging/checks/acceptance.sh legacy-marks
  if [[ $revision == -SS6 ]]; then bash packaging/checks/acceptance.sh character-library; fi
  if [[ $revision == -Maths ]]; then bash packaging/checks/acceptance.sh teaching-templates wheel-control cue-recording; fi
else
  legacy=packaging
  test -z "$(node "$legacy/release.mjs")"
  bash "$legacy/native.sh" linux
  bash "$legacy/build-server.sh"
  bash "$legacy/acceptance.sh" legacy-marks
fi
python3 "$tools/pack.py" "$work" "$revision"
