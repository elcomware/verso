#!/usr/bin/env bash
# Run from the Verso clone. Preview by default. Apply only the reviewed names
# below, and only if their current tips are ancestors of the fetched main.
set -euo pipefail
case ${1:---dry-run} in
  --dry-run|--local|--remote|--both) mode=${1:---dry-run} ;;
  *) echo "Usage: bash scripts/cleanup-merged-branches.sh [--dry-run|--local|--remote|--both]" >&2; exit 2 ;;
esac
[[ $# -le 1 ]] || exit 2
cd "$(git rev-parse --show-toplevel)"
for url in "$(git remote get-url origin)" "$(git remote get-url --push origin)"; do
  case "${url%.git}" in
    https://github.com/elcomware/verso|git@github.com:elcomware/verso|ssh://git@github.com/elcomware/verso) ;;
    *) echo 'Expected elcomware/verso on GitHub. Verify origin before cleanup.' >&2; exit 2 ;;
  esac
done
git fetch --no-tags --atomic origin '+refs/heads/*:refs/remotes/origin/*'
base=$(git rev-parse refs/remotes/origin/main)
# Local deletions use normal git branch -d with two additional ancestry checks.
# Never switch a worktree, discard files or follow a locally diverged main.
if [[ $mode == --local || $mode == --both ]]; then
  if [[ $(git branch --show-current) != main || $(git rev-parse HEAD) != "$base" || -n $(git status --porcelain) ]]; then
    echo 'Local cleanup requires a clean, current main. Save local work first.' >&2
    exit 2
  fi
fi
heads=$(git ls-remote --heads origin)
[[ $(awk '$2=="refs/heads/main"{print $1}' <<<"$heads") == "$base" ]] || {
  echo 'Remote main changed. Run the preview again.' >&2; exit 1; }
checked=$(git worktree list --porcelain | sed -n 's/^branch refs\/heads\///p')
known=(
  integration/ss5-bfc4141b integration/ss5-4f062ec integration/ss5-951551e
  integration/ss5-fb84d1c claude/project-thread-ppq233 claude/project-thread-y8o1yd
  chore/local-agent-workflow ss6/character-performance ss7/creative-library
  ss8/issue-13 ss8/p4-integration ss8/ui-review-03 integration/ss8-review-03
  integration/j01-local-handoff
)
echo "Mode $mode. Comparing to origin/main $base"
echo 'Keeping main, handoff/*, ss4/editor-continuation, ss5/carousel-3 and unlisted branches.'
for name in "${known[@]}"; do
  if grep -Fxq "$name" <<<"$checked"; then
    echo "KEEP checked out in a worktree    $name"; continue
  fi
  ref=refs/heads/$name
  local_tip=$(git rev-parse -q --verify "$ref" || :)
  remote_tip=$(awk -v ref="$ref" '$2==ref{print $1}' <<<"$heads")
  [[ -n $local_tip || -n $remote_tip ]] || continue
  if [[ -n $local_tip ]] && ! git merge-base --is-ancestor "$local_tip" "$base"; then
    echo "KEEP local work outside main      $name"; continue
  fi
  if [[ -n $remote_tip ]] && ! git merge-base --is-ancestor "$remote_tip" "$base"; then
    echo "KEEP remote work outside main     $name"; continue
  fi
  if [[ -n $remote_tip ]]; then
    echo "Merged remote  $name  $remote_tip"
    if [[ $mode == --remote || $mode == --both ]]; then
      # A deletion only, conditional on the exact tip verified above. A new
      # remote commit must abort deletion, even between inspection and push.
      git push --force-with-lease="$ref:$remote_tip" origin ":$ref"
    fi
  fi
  if [[ -n $local_tip ]]; then
    echo "Merged local   $name  $local_tip"
    if [[ $mode == --local || $mode == --both ]]; then
      [[ $(git rev-parse "$ref") == "$local_tip" ]] || exit 1
      git branch -d -- "$name"
    fi
  fi
done
