// HB-DEV-013 · HB-LAG-US04 · R02 · LEXA
export const texte = {
  loading: 'Lager wird geladen …',
  empty: 'Noch keine Artikel',
  emptyHint: 'Lege den ersten Artikel an. Den Bestand kannst du anschließend erfassen.',
  noResults: 'Keine Treffer. Ändere den Suchbegriff oder den Filter.',
  loadError: 'Das Lager konnte nicht geladen werden. Prüfe, ob der lokale Lagerdienst läuft.',
  retry: 'Erneut laden',
  preview: 'Änderungen prüfen',
  save: 'Speichern',
  saving: 'Speicherung läuft …',
  saved: 'Änderung gespeichert.',
  unconfirmed: 'Die letzte Änderung ist unbestätigt. Prüfe den Verlauf, bevor du weiterarbeitest.',
  noFree: 'Nicht verfügbar',
  fullyBooked: 'Voll belegt',
  noContinuity: 'Kein Exemplar durchgehend frei',
  outage: 'Ausfall',
  noStock: 'Kein Bestand im Mietzeitraum',
  denied: 'Du hast für diese Änderung keine Schreibberechtigung.',
  failed: 'Änderung nicht gespeichert.',
  uncertain: 'Die Bestätigung fehlt. Prüfe den gespeicherten Stand, bevor du den Vorgang erneut sendest.',
  reconcile: 'Stand prüfen',
  resend: 'Vorgang erneut senden',
  stock: 'Gesamtbestand',
  target: 'Sollbestand',
  ready: 'Einsatzbereit',
  minimum: 'Mindestbestand',
  free: 'Mindestens frei',
  shortage: 'Größte Fehlmenge',
  warning: (ready, minimum, name) =>
    `Mindestbestand unterschritten. ${name ? name+' · ' : ''}${ready} von ${minimum} einsatzbereit.`,
  unknown: 'Unbekannt',
  help: 'Hilfe'
}

export const hilfe = `<div class="lager-hilfe">
  <h3>Artikel finden</h3>
  <p>Suche nach Name, Artikelnummer oder Inventarnummer. Prüfe bei fehlenden Treffern auch den Filter und den gewählten Stichtag.</p>
  <h3>Bestände lesen</h3>
  <dl>
    <dt>Gesamtbestand</dt><dd>Wie viele Stücke erfasst sind. „Unbekannt“ bedeutet, dass der Bestand noch offen ist. Eine 0 bestätigt, dass kein Stück vorhanden ist.</dd>
    <dt>Sollbestand</dt><dd>Wie viele Stücke du einplanst. Der Planwert bucht keinen Zugang und setzt keine Warnschwelle.</dd>
    <dt>Einsatzbereit</dt><dd>Wie viele Stücke du einsetzen kannst. Auch einsatzbereite vermietete Stücke zählen mit.</dd>
    <dt>Mindestbestand</dt><dd>Unter dieser optionalen Schwelle warnt dich die Anwendung. Maßgeblich ist die einsatzbereite Menge.</dd>
    <dt>Mindestens frei</dt><dd>Wie viele Stücke im gesamten Mietzeitraum frei sind. Bei Einzelstücken muss dasselbe Exemplar durchgehend frei sein. Auch ohne Belegung kann die freie Menge 0 sein, etwa nach einem Abgang.</dd>
    <dt>Erster Engpass</dt><dd>Die Karte zeigt, wann erstmals Material fehlt und wie viel dann fehlt.</dd>
    <dt>Größte Fehlmenge</dt><dd>Die Liste zeigt je Artikel die höchste Zahl fehlender Stücke im Mietzeitraum. Fehlen zuerst fünf und später elf Matten, zeigt die Karte fünf und die Liste elf.</dd>
  </dl>
  <h3>Änderungen speichern</h3>
  <p>Prüfe die Vorschau und speichere die Änderung. Fehlt die Bestätigung, wähle „Stand prüfen“. Mit „Vorgang erneut senden“ kannst du die Bestätigung anfordern. Bei „Gelesenen Stand übernehmen“ bleibt die Änderung unbestätigt. Prüfe den Verlauf und erfasse dieselbe Bewegung nicht neu.</p>
  <p>Weitere Beispiele findest du im Handbuch zur Lagerverwaltung unter „Speichern und wiederöffnen“ in <code>docs/ep-03/hb-dev-013/handbuch.md</code>.</p>
</div>`
