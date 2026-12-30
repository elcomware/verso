#!/usr/bin/env bash
# Native review only. Install beside a versioned executable; never edit the desktop profile.
set -euo pipefail
umask 077
here=$(cd -- "$(dirname -- "$0")" && pwd)
profile="$here/../.local/preview-issue13"
old_config="${XDG_CONFIG_HOME:-$HOME/.config}"
export STUDIO_DATA_DIR="$profile/workspace" XDG_CONFIG_HOME="$profile/config" XDG_DATA_HOME="$profile/data" XDG_CACHE_HOME="$profile/cache" XDG_STATE_HOME="$profile/state"
mkdir -p "$STUDIO_DATA_DIR" "$XDG_CONFIG_HOME" "$XDG_DATA_HOME" "$XDG_CACHE_HOME" "$XDG_STATE_HOME"
if [[ ! -e "$XDG_CONFIG_HOME/user-dirs.dirs" && -f "$old_config/user-dirs.dirs" ]]; then
  cp -n "$old_config/user-dirs.dirs" "$XDG_CONFIG_HOME/"
fi
export GSETTINGS_BACKEND=keyfile
for schema in org.gtk.gtk4.Settings.FileChooser org.gtk.Settings.FileChooser; do
  gsettings set "$schema" show-hidden true 2>/dev/null || true
done
if [[ -d "$here/../.local/assets" ]]; then
  export VERSO_OPEN_DIR="$(cd "$here/../.local/assets" && pwd)"
  if command -v python3 >/dev/null; then
    python3 - <<'PY'
from pathlib import Path
import os
for gtk in ('gtk-3.0','gtk-4.0'):
    path = Path(os.environ['XDG_CONFIG_HOME']) / gtk / 'bookmarks'
    path.parent.mkdir(exist_ok=True)
    if not path.exists():
        with path.open('x') as stream:
            print(Path(os.environ['VERSO_OPEN_DIR']).as_uri(), 'Verso – Packs', file=stream)
            for name in ('Documents','Downloads'):
                folder = Path.home() / name
                if folder.is_dir():
                    print(folder.as_uri(), file=stream)
PY
  fi
fi
exec "$here/verso-ss8-review-@BUILD@" "$@"
