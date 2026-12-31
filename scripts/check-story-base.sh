#!/usr/bin/env bash
# Compare one fresh remote snapshot, including branches outside a single-branch clone.
# Only remote-tracking refs are refreshed. Never merge or switch the working tree.
set -euo pipefail
cd "$(dirname "$0")/.."
git fetch --atomic --no-tags origin '+refs/heads/*:refs/remotes/origin/*'
snapshot=$(git ls-remote --heads origin)
main=$(awk '$2 == "refs/heads/main" {print $1}' <<<"$snapshot")
[[ -n "$main" ]] || { echo 'Remote main missing' >&2; exit 2; }
git cat-file -e "$main^{commit}"
failed=0
while read -r tip ref; do
  git cat-file -e "$tip^{commit}"
  if ! git merge-base --is-ancestor "$tip" "$main"; then
    printf 'Outside main: %s %s\n' "${ref#refs/heads/}" "$tip"
    failed=1
  fi
done <<<"$snapshot"
if [[ $(git rev-parse HEAD) != "$main" || -n $(git status --porcelain) ]]; then
  echo "Use a clean checkout at origin/main $main for J01."
  failed=1
fi
exit "$failed"
