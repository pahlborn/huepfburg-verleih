// HB-DEV-021 · LEXA · Disposition für Vermieter
export const help = `
<p>Hier arbeitest du mit lokalen Testdaten. Gespeicherte Änderungen bleiben nach dem Neustart erhalten. Im Lesemodus kannst du nur nachsehen.</p>
<h3>Termin prüfen</h3>
<p>Nutze das Datumsfeld oder die Pfeile am Wochenplan und am Tagesablauf. Unter <strong>Alle Vorgänge dieser Woche</strong> findest du Vormerkungen und Buchungen. Unverbindliche Anfragen stehen separat unter <strong>Anfragen</strong>.</p>
<p>Alle Zeiten gelten für Berlin. Die Burg ist vom Packen bis zur erneuten Einsatzbereitschaft belegt. Bei Selbstabholung und Rückgabe am Lager gilt die genaue Uhrzeit, bei Lieferung und Abholung beim Kunden jeweils ein Zweistundenfenster.</p>
<p>Eine Vollsperre verhindert neue Mieten im gesperrten Zeitraum. Eine Übergabesperre lässt laufende Mieten zu, wenn alle Übergaben außerhalb liegen. Prüfe Konflikte mit bestehenden Buchungen einzeln.</p>
<h3>Unverbindliche Anfrage bearbeiten</h3>
<p>Öffne unter <strong>Anfragen</strong> die gewünschte Referenz. Eine Anfrage löst keine Zahlung aus und hält weder Termin noch Material frei. Andere können die Burg weiterhin buchen.</p>
<p>Unter <strong>Eignung prüfen</strong> dokumentierst du, wie sich die Burg am Aufstellort sicher verankern lässt und welcher Fallschutz vorgesehen ist. Prüfe zuerst geeignete Möglichkeiten vor Ort. Safety-Set 2 lässt sich nicht vormerken. Stimme eine Alternative und abweichende Zeiten vorab mit dem Kunden ab.</p>
<p>Die <strong>Vorschau</strong> hält nichts frei. Erst mit <strong>Erneut prüfen und befristet vormerken</strong> prüft das System die Verfügbarkeit noch einmal und legt bei Erfolg eine Vormerkung an. Über <strong>Vorgang öffnen</strong> bearbeitest du sie weiter. Ist inzwischen etwas belegt, bleibt die Anfrage offen.</p>
<p>Ist der Aufbau nicht möglich, wähle <strong>Ablehnen</strong>, gib die Kategorie und den Grund an und bestätige mit <strong>Anfrage ablehnen</strong>. Die <strong>Auswertung</strong> zeigt unter anderem, welche Burgen für welche Untergründe angefragt wurden und warum du Anfragen abgelehnt hast.</p>
<h3>Vormerkung bearbeiten</h3>
<p>Am Telefon kannst du zuerst nur die Burg vormerken. Ergänze das Zubehör später unter derselben Referenz. Öffne eine bestehende Vormerkung direkt im Kalender. Eine Vormerkung ist noch keine Zusage.</p>
<p><strong>Termin offen</strong> bedeutet, dass die Übergaben noch nicht vereinbart sind. Unter <strong>Termin abstimmen</strong> trägst du nach Rücksprache beide Übergaben, Packbeginn, Feierbeginn und Einsatzbereitschaft ein. Prüfe Abweichungen für Hin- und Rückweg einzeln. Der gespeicherte Zeitplan allein bestätigt die Buchung noch nicht. Erst <strong>Buchung bestätigen</strong> schließt die Prüfung ab.</p>
<p>Sind von sechs benötigten Matten vier vorgemerkt, fehlen noch zwei. Ein Ersatzgerät ist erst nach erneuter Prüfung und Bestätigung für den Einsatz reserviert.</p>
<h3>Material übergeben</h3>
<p>Öffne <strong>Ausgabe</strong> oder <strong>Rückgabe</strong>. Nutze <strong>Alle auswählen</strong> oder markiere einzelne Artikel. Ändere die Menge nur für Teilmengen. Bestätige die Auswahl einmal. Abbrechen ändert nichts.</p>
<p>Von vier ausgegebenen Matten kommen drei zurück? Eine bleibt draußen. Kontrolliere die drei zurückgegebenen Matten und gib sie erst danach wieder frei.</p>
<h3>Nach dem Speichern</h3>
<p>Die Bestätigung erscheint sofort. Während der Kalender aktualisiert wird, kannst du noch nichts ändern. Falls die Anzeige nicht aktualisiert werden kann, wähle <strong>Stand neu laden</strong>. Die gespeicherte Änderung wird dabei nicht erneut ausgeführt.</p>
<h3>Wenn die Bestätigung fehlt</h3>
<p>Überprüfe die Referenz. Mit <strong>Stand abgleichen</strong> sendest du denselben Auftrag erneut. Falls er noch nicht gespeichert war, wird er jetzt ausgeführt.</p>`

const errors = new Map([
  ['BUSY', 'Der Speicher ist gerade belegt. Bitte versuche es erneut.'],
  ['BOM', 'Die erforderliche Ausstattung ist noch ungeklärt. Es wurde kein Material gebunden.'],
  ['NETWORK', 'Die Daten konnten nicht geladen werden. Prüfe die Verbindung zum lokalen Dienst und lade die Daten erneut.'],
  ['UNKNOWN', 'Speicherung ungewiss. Prüfe die Referenz. Lege keinen neuen Vorgang an.'],
  ['VERSION', 'Der Stand hat sich geändert. Lade die Daten neu und prüfe deine Auswahl.'],
  ['KEY', 'Für diese Änderung sind bereits andere Angaben gespeichert. Prüfe zuerst den Verlauf.'],
  ['DENIED', 'Für diese Aktion fehlt dir die Berechtigung.'],
  ['NOT_FOUND', 'Vorgang nicht gefunden. Prüfe die Referenz und lade die Daten neu.'],
  ['CONFLICT', 'Prüfe den Termin, die Sperren und das verfügbare Material.'],
  ['INVALID', 'Prüfe deine Angaben.']
])

const hints = new Map([
  ['Mietmenge für Matten prüfen.', 'Prüfe, wie viele Matten du für diesen Einsatz vormerken möchtest.'],
  ['Eignung für Burg und Standort nachweisen.', 'Dokumentiere, dass die eigenen Matten zu dieser Burg und zum Standort passen.'],
  ['Ersatz ist nicht verfügbar.', 'Das Ersatzgerät ist nicht verfügbar. Prüfe, ob ein anderes Gerät infrage kommt.'],
  ['Zubehör, Fehlmenge oder Eignung noch offen.', 'Prüfe den Mietzeitraum, das Zubehör, fehlende Mengen und die Eignung eigener Matten.'],
  ['Neue Wiederverwendbarkeit und Grund prüfen.', 'Gib an, ab wann die Burg wieder einsatzbereit ist und warum sich der Termin verschiebt.'],
  ['Termin oder Position inzwischen gesperrt oder belegt.', 'Der Termin oder ein Artikel ist inzwischen gesperrt oder belegt. Prüfe den aktuellen Stand.'],
  ['Bitte jede Position nur einmal wählen und höchstens die offene Menge eintragen.', 'Wähle jeden Artikel nur einmal und trage höchstens die offene Menge ein.']
])

export function errorText(code, message) {
  // Nur fachliche Hinweise anzeigen. Technische Fehler können interne Daten enthalten.
  if ((code === 'CONFLICT' || code === 'INVALID') && typeof message === 'string') {
    if (hints.has(message)) return hints.get(message)
    if (message.startsWith('Nicht genügend freigegebener Bestand für ')) {
      return 'Für diesen Zeitraum ist zu wenig Material freigegeben. Prüfe den Bestand im Lager.'
    }
    if (/^[A-ZÄÖÜ][\p{L}\d ,.–-]{4,220}\.$/u.test(message)) return message
  }
  return errors.get(code) ?? 'Die Aktion konnte nicht bestätigt werden. Prüfe den aktuellen Stand, bevor du fortfährst.'
}
