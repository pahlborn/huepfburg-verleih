# Hüpfburg-Verleih Ahlborn

[Produktdokumentation · Kundenwege, Prozessketten und Prüffälle](docs/produkt/README.md)

GitHub `main` ist der verbindliche Entwicklungszweig. Änderungen gehen über einen geprüften Pull Request zurück. Lokale Kopien sind temporär. Netcup dient als geschützte Testumgebung. Für HB-DEV-001 bleibt der PR bis zum Abgleich und zur Prüfung offen. Keine Produktivfreigabe.

[Backlog E0–E11](BACKLOG.md) · [Integrationsauftrag](https://github.com/pahlborn/huepfburg-verleih/issues/2) · [Netcup-Testinstallation](deploy/netcup/README.md)

## Paket aus sauberem Checkout prüfen

Für die geschützte Vermieteransicht zusätzlich [Bau und Prüfung des internen Pakets](docs/ep-03/netcup23.md) beachten. Vor dem Packen esbuild 0.28.2 und den geprüften R04-Entwurf bereitstellen.

Linux mit Node.js 24.24.0, npm 11.21.3, pnpm 12.3.4 und GNU tar. Im Wurzelverzeichnis eines neuen Checkouts den geprüften Commit auschecken. Keine Hostkonfiguration oder Schlüssel kopieren.

```sh
set -eu
git rev-parse HEAD
test -z "$(git status --porcelain)"
node -v
npm -v
test "$(pnpm -v)" = 12.3.4
pnpm install --frozen-lockfile
NEXT_TELEMETRY_DISABLED=1 pnpm run build:booking
tmp=$(mktemp -d)
sh deploy/netcup/pack.sh "$tmp/paket"
tar --sort=name --mtime=@0 --owner=0 --group=0 --numeric-owner --mode='u+rwX,go+rX,go-w' -cf "$tmp/paket.tar" -C "$tmp/paket" .
sha256sum "$tmp/paket.tar" "$tmp/paket/booking-site.mjs"
(cd "$tmp/paket" && npm ci --omit=dev --no-audit --no-fund)
node tests/booking.mjs "$tmp/paket"
git status --short
```

Der Next.js-Export erzeugt `out/`. Das Buildskript bündelt die Seiten, Bedingungen und Worker in `dist/server/index.js`. Beide Verzeichnisse sind Buildprodukte. Das Paket enthält den Worker als `booking-site.mjs`, den Zahlungsadapter als `website.mjs` und die Node-Anwendung samt Lockfile. Neue Builds können andere Build-IDs enthalten. Für die spätere Zuordnung das konkrete Archiv vor der Installation der Abhängigkeiten prüfen.

Der Test führt den gebauten Worker mit synthetischen Daten aus. SQLite im Speicher mit SQL-Anpassung ersetzt MySQL. Google, Mollie und der SMTP-Transport werden lokal simuliert. Der Test lädt keine Hostschlüssel und prüft keine externen Zustellungen. Next ignoriert im bestehenden Build TypeScript-Fehler. Ein erfolgreicher Build ersetzt keine Typprüfung.

## Zuständigkeiten

- Sortiment und Preisberechnung liegen in `lib/castles.ts`, `lib/pricing.ts` und `lib/extras.ts`.
- Formular und Verfügbarkeit liegen in `components/booking/` und `lib/availability.ts`. Die serverseitige Prüfung erfolgt in `worker/service.js`.
- Kalender und Checkout liegen in `worker/google-calendar.js` und `worker/direct-payment.js`. Netcup-Speicher und Mailversand liegen in `deploy/netcup/`.
- [Planungsseiten](einkauf/README.md) werden separat für GitHub Pages erzeugt. Das Netcup-Paket schließt diese HTML-Dateien aus.

## PK-04 · Schutz vor Doppelbelegung

Die reguläre Paketsuite oben enthält D05/D06 und PK04-R01 bis R05. Für den zusätzlichen Mehrprozesslauf unter Linux mit lokal installiertem MariaDB-Server als normaler Benutzer ausführen. Der Test erzeugt eine temporäre Instanz mit eigener Datenbank auf Loopback. Er verwendet keine bestehende Installation als Datenquelle. Das zweite Argument bezeichnet das Verzeichnis mit `bin/mariadb-install-db` und `sbin/mariadbd`.

```sh
node tests/pk04-innodb.mjs "$tmp/paket" /usr
```

[DEV-Prüfprotokoll, Übernahme von Altbeständen und Rückweg](docs/ep-02/testprotokolle/da05beba5a95dbacf6c9b70aba75a0045f118f3a.md)
