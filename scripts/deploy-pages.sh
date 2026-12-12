#!/usr/bin/env bash
# Nur lokale Vorbereitung. Keine Git-Operation und kein Upload.
set -euo pipefail
if [[ $# != 1 ]]; then
  echo "Aufruf: $0 NEUES_ZIELVERZEICHNIS" >&2
  exit 2
fi
root=$(cd "$(dirname "$0")/.." && pwd)
exec python3 -I "$root/einkauf/tools/build.py" "$1"
