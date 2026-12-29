#!/usr/bin/env bash
# Operator-only preparation. Never run from the app, CI or native packaging.
set -euo pipefail
umask 077
root="$(cd "$(dirname "$0")/../.." && pwd -P)"
archive="${1:-$root/docs/elcomware_brand_assets.zip}"
out="$(mktemp -d /tmp/verso-merchant.XXXXXXXX)"
trap 'rm -rf -- "$out"' EXIT

# Keep both sources out of the output until the approved artwork is verified.
unzip -p "$archive" 'elcomware_brand_assets/logos/color/elcomware_mark_color_1024.png' > "$out/company.png"
cp "$root/packaging/assets/mark.png" "$out/product.png"
(
  cd "$out"
  sha256sum --check --status <<'HASHES'
c9c02413ab7a667c3f877d78738b8dc6d0182df656e739de3d1f51346b3ec5a5  company.png
9d9da7003c3116f46eb4d8068bf27cda29e70dcdb41bf1bdd52d8f1245d2bb1d  product.png
HASHES
  convert company.png -resize 300x300 -strip PNG32:store.png
  convert product.png -resize 300x300 -strip PNG32:verso.png
  for icon in store.png verso.png; do
    test "$(identify -format '%m %wx%h' "$icon")" = 'PNG 300x300'
    test "$(wc -c < "$icon")" -lt 1000000
  done
  rm company.png product.png
)
trap - EXIT
printf '%s\n' "$out"
