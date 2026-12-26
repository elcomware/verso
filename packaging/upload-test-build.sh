#!/usr/bin/env bash
# Only an explicitly requested private draft created by this workflow can receive files.
set -euo pipefail
file="${1:?missing file}"
test -s "$file"
if [[ -z "${DRAFT_ID:-}" ]]; then
  echo "Build check only. No draft was requested."
  exit 0
fi
[[ "$DRAFT_ID" =~ ^[0-9]+$ && "$GITHUB_REF" == refs/heads/main && "$GITHUB_EVENT_NAME" == push ]]
name=$(basename "$file")
[[ "$name" =~ ^[a-zA-Z0-9._-]+$ ]]
release=$(gh api "repos/$GITHUB_REPOSITORY/releases/$DRAFT_ID")
jq -e --arg sha "$GITHUB_SHA" '.draft == true and .target_commitish == $sha' <<< "$release" >/dev/null
result=$(gh api -X POST -H 'Content-Type: application/octet-stream' \
  "https://uploads.github.com/repos/$GITHUB_REPOSITORY/releases/$DRAFT_ID/assets?name=$name" --input "$file")
jq -e --arg name "$name" --argjson bytes "$(wc -c < "$file" | tr -d ' ')" \
  '.state=="uploaded" and .name==$name and .size==$bytes' <<< "$result" >/dev/null
echo "Stored $name in private draft $DRAFT_ID"
if command -v sha256sum >/dev/null; then sha256sum "$file"; else shasum -a 256 "$file"; fi
