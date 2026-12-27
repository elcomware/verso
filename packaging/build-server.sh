#!/usr/bin/env bash
# Use the same embedded selection that built the editor.
set -euo pipefail
cd "$(dirname "$0")/.."
test -s frontend/dist/features.json || { echo "Build the Studio frontend first." >&2; exit 1; }
tags=server,production
excluded=$(node packaging/release.mjs)
if [[ -n "$excluded" ]]; then tags+=",$excluded"; fi
mkdir -p bin
CGO_ENABLED=0 go build -buildvcs=false -tags "$tags" -trimpath -ldflags="-s -w" -o bin/social-studio-server .
