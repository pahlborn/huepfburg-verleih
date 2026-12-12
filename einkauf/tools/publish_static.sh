#!/usr/bin/env bash
# Derselbe isolierte Build für den bisherigen Einkaufs-Einstieg.
set -euo pipefail
exec bash "$(dirname "$0")/../../scripts/deploy-pages.sh" "$@"
