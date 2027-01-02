#!/usr/bin/env bash
# Use the same embedded selection that built the editor.
set -euo pipefail
cd "$(dirname "$0")/../.."
test -s frontend/dist/features.json || { echo "Build the Verso frontend first." >&2; exit 1; }
tags=server,production
excluded=$(node packaging/build/release.mjs)
if [[ -n "$excluded" ]]; then tags+=",$excluded"; fi
mkdir -p bin
CGO_ENABLED=0 node packaging/build/host-notices.mjs "$tags" frontend/dist/host-notices.json
CGO_ENABLED=0 go build -buildvcs=false -tags "$tags" -trimpath -ldflags="-s -w" -o bin/verso-server .
node packaging/build/host-notices.mjs --verify frontend/dist/host-notices.json bin/verso-server
