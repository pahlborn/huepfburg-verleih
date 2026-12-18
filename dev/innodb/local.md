# HB-DEV-018 · Lokale InnoDB-Probe

EP-03 · R01 · 17.12.2026 · Atlas1-A, Fachrolle lokale DEV-Instanz · [F01 und Ziel HB-LAG-Z01](https://github.com/pahlborn/huepfburg-verleih/issues/62) unverändert. Grundlage ist [das isolierte InnoDB-Verfahren aus PK-04](../../tests/pk04-innodb.mjs) auf 0f64aef. Die neue Probe hält alle synthetischen Daten einer Sitzung in einer eigenen InnoDB-Instanz und erlaubt den Rückweg nach SQLite.

## Lokalen Speicher starten

Im Projektstamm unter Linux als normaler Benutzer ausführen. Voraussetzung sind Node 24 oder 26, pnpm 12.3.4, MariaDB einschließlich `mariadb-install-db` und `mariadbd` sowie deren Bibliotheken. Bei abweichendem Installationsort `HB_MARIADB_BASE` auf das Verzeichnis mit `bin` und `sbin` setzen. Der folgende Ablauf verwendet das aus dem lokalen Build gepackte mysql2. Alle Shell-Schritte laufen in derselben Bash-Sitzung.

```bash
set -eu
run=$(mktemp -d)
export HB_DEV_PACKAGE="$run/package"
export HB_MARIADB_BASE="${HB_MARIADB_BASE:-/usr}"
pnpm install --frozen-lockfile
NEXT_TELEMETRY_DISABLED=1 pnpm run build:booking
sh deploy/netcup/pack.sh "$HB_DEV_PACKAGE"
(cd "$HB_DEV_PACKAGE" && npm ci --omit=dev --no-audit --no-fund)

start_fixture() {
  rm -f "$run/socket"
  node dev/innodb/local.mjs "$@" >"$run/socket" &
  fixture_pid=$!
  while [ ! -s "$run/socket" ]; do
    kill -0 "$fixture_pid" || return 1
    sleep 0.1
  done
  HB_DEV_SOCKET=$(cat "$run/socket")
  export HB_DEV_SOCKET
}

stop_fixture() {
  kill -TERM "$fixture_pid"
  wait "$fixture_pid"
  unset HB_DEV_SOCKET
}

export HB_MATS=12
start_fixture
```

Der Dienst erhält `HB_DEV_SOCKET` und `HB_DEV_PACKAGE` aus der laufenden Sitzung. Die erste Ausgabezeile des Startprogramms enthält ausschließlich den Verweis auf die private Instanz. Ein Start ohne Import legt die [synthetischen Ausgangsdaten](../disposition/examples.mjs) mit standardmäßig zwölf Matten an. Das Programm entfernt die Zwischenkopie nach der Übernahme. Für Prüfungen mit dem Beispieltermin 10. Juni 2027 etwa `HB_DEV_NOW=2027-05-01T10:00:00+02:00` für den Kalenderdienst setzen. Zum Start der gemeinsamen Oberfläche sind beide Entwicklungsstände aus #62 und #63 nötig.

## Übergabe und Rückweg

Vor dem Wechsel alle auf die bisherige Instanz zugreifenden Anwendungen anhalten. Nur mit eigenen synthetischen DEV-Daten arbeiten. Eine neue Zieldatei im privaten Arbeitsverzeichnis wählen. Die Übernahme belegt die gemeinsame Auftragssperre während des Datenabgleichs. Der Export überschreibt keine vorhandene Datei.

```bash
node dev/innodb/local.mjs --export "$run/rueckweg.sqlite"
stop_fixture
```

Die exportierte Datei kann nun mit dem bisherigen SQLite-Dienst geöffnet werden. Für eine erneute Übernahme den SQLite-Dienst zuerst beenden. Im folgenden Beispiel entsteht eine neue Instanz aus genau dieser Datei.

```bash
start_fixture --import "$run/rueckweg.sqlite"
# Nach Abschluss der Probe
stop_fixture
```

Für den Rückweg auf den **ursprünglichen** SQLite-Stand die Quelldatei vor der Übernahme sichern, unverändert aufbewahren und nach Beenden der InnoDB-Instanz diese Ausgangsdatei öffnen. Die nach der Übernahme angefallenen Änderungen liegen nur im aktuellen Export. Kein paralleles Fortschreiben beider Stände.

## Laufzeit und Grenzen

- `startLocal()` aus [local.mjs](local.mjs) erzeugt für Tests eine leere Datenbank. `connection(instance.socket)` verbindet sie mit mysql2. Für den ersten Einsatz [install und importFixture](migrate.mjs) aufrufen. Vor `await instance.restart()` die Verbindungen beenden und danach neu öffnen. Der Neustart erhält das Datenverzeichnis. `await instance.close()` entfernt es.
- Das Startprogramm beendet seine eigene MariaDB bei SIGTERM oder SIGINT und entfernt die temporären Daten. Vor dem Beenden alles Benötigte exportieren. Ein erzwungener Abbruch mit SIGKILL kann den Aufräumschritt verhindern.
- Der lokale Prozess verwendet einen Unix-Socket mit abgeschaltetem Netzwerk. Verweigert die Umgebung dessen Einrichtung mit EPERM, bindet die Probe ausschließlich an 127.0.0.1 auf einem dynamischen Port wie PK-04. Jede Instanz erhält ein eigenes Verzeichnis mit Modus 0700 und einen zufälligen Testzugang. Die Verbindung prüft den Datenpfad und den Netzwerkmodus. Es werden keine konfigurierten Betriebszugänge verwendet.
- Geprüft unter Node 24.24.0 und 26.15.0 mit MariaDB 11.8.9 InnoDB und mysql2 3.26.6. In der Prüfumgebung war der Unix-Socket gesperrt. Dort wurden der lokale Loopback-Weg, der Neustart, die Übernahme von 29 Lagerereignissen mit elf Matten, der Rückweg und die Ablehnung eines bereits belegten Exportziels geprüft. Die native Unix-Socket-Verbindung und eine externe Zielinstallation sind damit nicht nachgewiesen.

## R1 · Verbindungsaufbau im lokalen DEV

Mit den obigen Variablen und gebautem Paket `node --test --test-concurrency=1 tests/connect18.mjs tests/unknown18.mjs` ausführen. Beim Start gilt die bisherige Abfragegrenze von 150 Warteintervallen zu 100 ms als Obergrenze von 15 s. Für eine reine Leseverbindung bleiben 3000 ms. Der erste Aufbau erhält bis 1500 ms, nach eindeutigem `connect ETIMEDOUT` bleibt höchstens die Restzeit für einen weiteren Versuch. Die Startprüfung teilt sich diese eine Wiederholung über alle Bereitschaftsabfragen. Die Treiberfrist steuert den Verbindungsaufbau. Sie kann eine blockierte Ereignisschleife nicht unterbrechen.

Nach einem zweiten Fehler bleibt STORAGE sichtbar. Referenz erneut lesen. Bei UNKNOWN kann das Speichern bereits erfolgreich gewesen sein. Den Stand über die ursprüngliche Referenz abgleichen und keinen neuen Schlüssel erzeugen. Keine automatische Wiederholung von SQL, Schreibvorschau, Schreiben oder Commit. Sperrfrist und Worker bleiben unverändert.

## LAG-R01 · MySQL und leerer Start

Mit MySQL 8.4 unter Linux `HB_MYSQL_BASE` auf das Installationsverzeichnis mit `sbin/mysqld` setzen. Diese Variable hat Vorrang vor `HB_MARIADB_BASE`. Der Testprozess erstellt ein eigenes temporäres Datenverzeichnis, liest dessen lokalen öffentlichen Serverschlüssel und startet nur die isolierte Instanz. Das zusätzliche Leserecht für den Deadlock-Zähler im Performance Schema gilt nur für die lokale Testinstanz. Die Paketprüfung verwendet separate Konten.

`node dev/innodb/local.mjs --empty` startet ohne Beispieldaten. Den ausgegebenen Socket für die eigene Sitzung als `HB_DEV_SOCKET` verwenden. Der Aufruf ohne Parameter bleibt ausschließlich für vorbereitete Beispiele. Die [Wechselanleitung](../../docs/ep-03/migration22.md) beschreibt beide Ausgangsschemata und die Altübernahme.

Für `tests/lag-r01.mjs` den separat gebauten [Vorgänger](../kalender/README.md) über `HB_LEGACY_SOURCE` und `HB_LEGACY_PACKAGE` bereitstellen. Die Zuordnungen in den synthetischen Testfällen gelten ausschließlich für diese Daten.
