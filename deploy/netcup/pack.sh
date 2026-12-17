#!/bin/sh
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
target=${1:?Bitte ein neues Zielverzeichnis angeben}
if [ ! -f "$here/../../scripts/pack-adapter.mjs" ] && [ "${2:-}" != "--interface-test" ]; then
  echo "Paketbau abgebrochen. Datenadapter #72 fehlt." >&2
  exit 1
fi
mkdir "$target"
mkdir "$target/httpdocs"
cp "$here"/app.js "$here"/storage.cjs "$here"/mailer.cjs "$here"/package.json "$here"/package-lock.json "$here"/schema.sql "$target/"
cp "$here/../../dist/server/index.js" "$target/booking-site.mjs"
cp "$here/payment-runtime.mjs" "$target/website.mjs"
cp "$here/internal.mjs" "$here/routes.mjs" "$target/"
target=$(CDPATH= cd -- "$target" && pwd)
cd "$here/../.."
node scripts/build-internal.mjs
mkdir "$target/internal"
cp dist/internal/dispo.html dist/internal/lager.html "$target/internal/"
# Pin the unchanged internal draft. Never read a different revision or the public export.
guide=docs/hb-dok-002/HB-DOK-002-R04.html
if [ -n "${HB_GUIDE_R04:-}" ]; then
  cp "$HB_GUIDE_R04" "$target/internal/guides.html"
elif [ -f "$guide" ]; then
  cp "$guide" "$target/internal/guides.html"
else
  git show "74f2ed633c8b86023f7588b5e4bbf0b7fa1119a2:$guide" >"$target/internal/guides.html"
fi
echo "e9a3684e92e8e4887ae7c62f2802e73c713a3717ea1cb5df8c853f9ecbc54a8a  $target/internal/guides.html" | sha256sum -c -
if [ -f scripts/pack-adapter.mjs ]; then
  node scripts/pack-adapter.mjs "$target"
  test -s "$target/adapter.mjs"
else
  echo 'Datenadapter #72 fehlt. Nur für isolierte Schnittstellentests geeignet.' >&2
fi
