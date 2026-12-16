// HB-DEV-013 · HB-LAG-US04 · R01 · LEXA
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
    <dt>Mindestens frei</dt><dd>Die kleinste freie Menge im Mietzeitraum. Bei 0 kann der Bedarf genau gedeckt sein. Erst eine Fehlmenge zeigt, wie viel fehlt.</dd>
  </dl>
  <h3>Änderungen speichern</h3>
  <p>Prüfe die Vorschau und speichere die Änderung. Fehlt die Bestätigung, prüfe zuerst den gespeicherten Stand. Erfasse dieselbe Bewegung nicht neu.</p>
  <p>Weitere Beispiele findest du im Handbuch zur Lagerverwaltung unter „Speichern und wiederöffnen“ in <code>docs/ep-03/hb-dev-013/handbuch.md</code>.</p>
</div>`
