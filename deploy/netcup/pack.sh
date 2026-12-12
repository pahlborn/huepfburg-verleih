#!/bin/sh
set -eu
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
target=${1:?Bitte ein neues Zielverzeichnis angeben}
mkdir "$target"
mkdir "$target/httpdocs"
cp "$here"/app.js "$here"/storage.cjs "$here"/mailer.cjs "$here"/package.json "$here"/package-lock.json "$here"/schema.sql "$target/"
cp "$here/../../dist/server/index.js" "$target/booking-site.mjs"
cp "$here/payment-runtime.mjs" "$target/website.mjs"
