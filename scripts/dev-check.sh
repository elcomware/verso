#!/usr/bin/env bash
# Local checks: no installs, real accounts, or deployment.
set -euo pipefail
cd "$(dirname "$0")/.."
mode="${1:-quick}"
if [[ $# -gt 0 ]]; then shift; fi
if [[ "$mode" != quick && "$mode" != full ]] || [[ "$mode" == quick && $# -gt 0 ]]; then
  echo "Usage: bash scripts/dev-check.sh quick | full [browser-suite ...]" >&2
  exit 2
fi
if [[ ! -d frontend/node_modules ]]; then
  echo "Run npm --prefix frontend ci once first." >&2
  exit 1
fi
npm --prefix frontend test
go test ./internal/domain/...
if [[ "$mode" == full ]]; then
  npm --prefix frontend run build
  go test -tags server ./...
  CGO_ENABLED=0 go test -tags purego ./...
  go vet -tags server ./...
  node frontend/tooling/assetReview.mjs --check
  python3 packaging/release/launch-review.py --check
  python3 packaging/checks/check-docs.py
  bash packaging/build/server.sh
  if [[ $# -gt 0 ]]; then bash packaging/checks/acceptance.sh "$@"; fi
fi
