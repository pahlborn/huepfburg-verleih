export interface FaqItem {
  id: string
  category: string
  question: string
  answer: string
  links?: { href: string; label: string }[]
  featured?: boolean
}

export const faqItems: FaqItem[] = [
  {
    id: 'verfuegbarkeit',
    category: 'Buchung und Abholung',
    question: 'Woher weiß ich, ob die Hüpfburg an meinem Termin frei ist?',
    answer: "Haben Sie schon einen Termin für Ihr Fest? Wählen Sie ihn in der Übersicht aus. Dort sehen Sie gleich, welche Burgen während der gesamten Mietzeit frei sind.",
    links: [
      { href: "/huepfburgen/", label: "Hüpfburgen ansehen" },
    ],
    featured: true,
  },
  {
    id: 'buchung',
    category: 'Buchung und Abholung',
    question: 'Wie läuft die Buchung ab?',
    answer: "Wählen Sie Ihre Wunschburg und den Mietzeitraum. Geben Sie an, ob Sie die Burg abholen oder liefern lassen möchten. Wählen Sie anschließend den Untergrund und das gewünschte Zubehör. Vor dem Absenden sehen Sie, ob Sie buchen können oder ob wir den Aufbau erst prüfen müssen.",
    links: [
      { href: "/huepfburgen/", label: "Hüpfburgen ansehen" },
    ],
  },
  {
    id: 'anfrage',
    category: 'Buchung und Abholung',
    question: 'Ist mein Termin nach einer unverbindlichen Anfrage reserviert?',
    answer: "Nein. Der Termin bleibt für andere frei buchbar. Wir reservieren weder Hüpfburg noch Zubehör. Es erfolgt keine Zahlung. Wir prüfen, ob der Aufbau möglich ist, und melden uns bei Ihnen. Erst wenn die Voraussetzungen geklärt sind und die Burg mit dem nötigen Zubehör noch frei ist, können wir sie für Sie befristet vormerken.",
    featured: true,
  },
  {
    id: 'telefonisch',
    category: 'Buchung und Abholung',
    question: 'Kann ich auch telefonisch buchen?',
    answer: "Ihre Wunschburg buchen Sie online. Falls beim Ausfüllen eine Frage auftaucht, helfen wir Ihnen gerne persönlich weiter.",
    links: [
      { href: "/kontakt/", label: "Kontakt aufnehmen" },
    ],
  },
  {
    id: 'zielgruppe',
    category: 'Buchung und Abholung',
    question: 'An wen vermieten Sie?',
    answer: "Wir vermieten an Familien, Vereine und Unternehmen. Ob Geburtstag im Garten, Sommerfest im Verein oder Familienfeier im Betrieb – suchen Sie sich die Burg aus, die zu Ihren Gästen passt.",
  },
  {
    id: 'mehrtagesrabatt',
    category: 'Buchung und Abholung',
    question: 'Wie viel kostet jeder weitere Miettag?',
    answer: "Wählen Sie den ganzen Mietzeitraum und geben Sie an, für wen Sie buchen. Ein möglicher Mehrtagesrabatt wird im Warenkorb berücksichtigt. Bei einer unverbindlichen Anfrage dienen die Preise zur Orientierung.",
    links: [
      { href: "/preise-und-liefergebiet/#mietpreise", label: "Zur Mietpreisübersicht" },
    ],
  },
  {
    id: 'abholzeiten',
    category: 'Buchung und Abholung',
    question: 'Wann hole ich die Burg ab und wann bringe ich sie zurück?',
    answer: "Die Uhrzeiten für Abholung und Rückgabe vereinbaren wir persönlich mit Ihnen. So wissen Sie schon vor der Feier, wann Sie die Burg bei uns abholen und zurückbringen können.",
  },
  {
    id: 'vorabend',
    category: 'Buchung und Abholung',
    question: 'Kann ich die Hüpfburg schon am Vortag abholen?',
    answer: "Ihre Feier beginnt schon am Vormittag? Fragen Sie uns gerne nach einer Abholung am Vortag. Wir schauen, ob Ihre Wunschburg dann schon frei ist.",
    links: [
      { href: "/kontakt/", label: "Kontakt aufnehmen" },
    ],
  },
  {
    id: 'standort',
    category: 'Buchung und Abholung',
    question: 'Wo hole ich die Burg ab?',
    answer: "Sie holen Ihre Hüpfburg bei uns in Haimhausen ab. Die Adresse schicken wir Ihnen mit der Buchungsbestätigung, damit Sie Ihre Fahrt planen können.",
    links: [
      { href: "/preise-und-liefergebiet/#selbstabholung", label: "Informationen zur Selbstabholung" },
    ],
  },
  {
    id: 'liefergebiet',
    category: 'Buchung und Abholung',
    question: 'Liefern Sie auch zu mir?',
    answer: "Gerne bringen wir die Burg zu Ihrem Fest, bauen sie auf und nach der Feier wieder ab. In der Lieferübersicht finden Sie die Orte und Fahrtkosten. Ihr Fest findet etwas weiter weg statt? Schreiben Sie uns gerne.",
    links: [
      { href: "/preise-und-liefergebiet/#zonen", label: "Liefergebiete und Fahrtkosten ansehen" },
    ],
  },
  {
    id: 'transport',
    category: 'Buchung und Abholung',
    question: 'Welches Fahrzeug brauche ich zur Abholung?',
    answer: "Unter „Maße und techn. Details“ finden Sie Packmaß und Gewicht Ihrer Wunschburg. So können Sie vorab prüfen, ob sie in Ihr Fahrzeug passt. Am einfachsten klappt das Einladen, wenn die Ladefläche schon frei ist.",
    links: [
      { href: "/huepfburgen/", label: "Hüpfburgen ansehen" },
    ],
  },
  {
    id: 'mitbringen',
    category: 'Buchung und Abholung',
    question: 'Was muss ich zur Abholung mitbringen?',
    answer: "Bitte bringen Sie Ihren Personalausweis, die Buchungsbestätigung und die Kaution mit. Denken Sie auch an jemanden, der Ihnen beim Einladen der gerollten Burg hilft.",
    links: [
      { href: "/mietbedingungen/#abholung", label: "Abholung und Übernahme" },
    ],
  },
  {
    id: 'abholung-dritte',
    category: 'Buchung und Abholung',
    question: 'Darf jemand anderes die Burg für mich abholen?',
    answer: "Ja, gerne kann jemand die Burg für Sie abholen. Welche Vollmacht und Unterlagen Sie der Person mitgeben, erfahren Sie unter „Abholung und Übernahme“.",
    links: [
      { href: "/mietbedingungen/#abholung", label: "Abholung und Übernahme" },
    ],
  },
  {
    id: 'aufbau',
    category: 'Aufbau und Abbau',
    question: 'Wer baut die Hüpfburg auf und ab?',
    answer: "Holen Sie die Burg selbst ab, zeigen wir Ihnen bei der Übergabe, wie Sie sie auf- und abbauen. Bei gebuchter Lieferung erledigen wir beides für Sie. Wir brauchen vor Ort lediglich Hilfe beim Tragen.",
    links: [
      { href: "/mietbedingungen/#aufbau", label: "Aufbau, Abbau und Lieferung" },
    ],
  },
  {
    id: 'aufbaudauer',
    category: 'Aufbau und Abbau',
    question: 'Wie lange dauert der Aufbau?',
    answer: "Eine gute Orientierung gibt Ihnen die Aufbauzeit unter „Maße und techn. Details“ bei Ihrer Wunschburg. Rechnen Sie für Ihren Zeitplan auch das Ausladen, den Weg bis zum Aufstellort und unsere Einweisung mit ein.",
    links: [
      { href: "/huepfburgen/", label: "Hüpfburgen ansehen" },
    ],
    featured: true,
  },
  {
    id: 'aufblasen',
    category: 'Aufbau und Abbau',
    question: 'Wie lange dauert das Aufblasen?',
    answer: "Je nach Modell dauert das Aufblasen unterschiedlich lange. Bei der Übergabe zeigen wir Ihnen, woran Sie erkennen, dass die Burg vollständig aufgeblasen ist und die Kinder loshüpfen dürfen.",
  },
  {
    id: 'abbaudauer',
    category: 'Aufbau und Abbau',
    question: 'Wie lange dauern Luft ablassen und Abbau?',
    answer: "Zum Abbau gehören auch das Trocknen, Einrollen und Verladen. Wenn Sie den Platz nach der Feier zu einer festen Uhrzeit räumen müssen, sprechen Sie uns bei der Übergabe an. Dann können wir den Ablauf für Ihre Burg mit Ihnen durchgehen.",
  },
  {
    id: 'zusammenlegen',
    category: 'Aufbau und Abbau',
    question: 'Wie lege ich die Burg richtig zusammen?',
    answer: "Das zeigen wir Ihnen bei der Übergabe direkt an Ihrer Burg. Sie erfahren, wie Sie die Luft ablassen und die trockene Burg einrollen. Für zu Hause geben wir Ihnen die passende Anleitung mit.",
  },
  {
    id: 'einweisung',
    category: 'Aufbau und Abbau',
    question: 'Bekomme ich eine Einweisung?',
    answer: "Ja, natürlich. Bei der Übergabe zeigen wir Ihnen, wie Sie Ihre Burg aufbauen, sicher verankern, betreiben und wieder abbauen. Zum Nachlesen geben wir Ihnen die Anleitung mit.",
  },
  {
    id: 'lieferumfang',
    category: 'Aufbau und Abbau',
    question: 'Was ist bei der Miete dabei?',
    answer: "Auf der Seite Ihrer Wunschburg finden Sie unter „Bei jeder Miete dabei“ alles, was Sie mitbekommen. Auch die persönliche Einweisung in Aufbau, Betrieb und Abbau gehört dazu.",
    links: [
      { href: "/huepfburgen/", label: "Hüpfburgen ansehen" },
    ],
  },
  {
    id: 'zubehoer',
    category: 'Aufbau und Abbau',
    question: 'Welches Zubehör kann ich dazubuchen?',
    answer: "Auf geeignetem Rasen oder einer geeigneten Wiese können Sie Safety-Set 1 zur Hüpfburg dazubuchen. Safety-Set 2 und den Gebläse-Schallschutz können Sie nur unverbindlich anfragen. Das gilt auch, wenn Sie den Schallschutz mit Safety-Set 1 kombinieren.",
    links: [
      { href: "/preise-und-liefergebiet/#zubehoer", label: "Safety-Sets und Zubehör ansehen" },
    ],
  },
  {
    id: 'platzbedarf',
    category: 'Aufstellort und Strom',
    question: 'Wie viel Platz brauche ich für eine Hüpfburg?',
    answer: "Am besten messen Sie die freie Fläche dort aus, wo die Kinder hüpfen sollen. Denken Sie dabei auch an den Platz vor dem Einstieg. Unter „Maße und techn. Details“ sehen Sie, wie viel Raum Ihre Wunschburg insgesamt braucht.",
    links: [
      { href: "/huepfburgen/", label: "Hüpfburgen ansehen" },
    ],
    featured: true,
  },
  {
    id: 'untergrund',
    category: 'Aufstellort und Strom',
    question: 'Auf welchem Untergrund kann die Burg stehen?',
    answer: "Ein ebener, sauberer Rasen mit gutem Zugang und geeigneter Verankerung kommt infrage. Sie kennen den Untergrund noch nicht? Wählen Sie „Ich bin mir noch nicht sicher“. Unter „Hinweise zum Aufstellort“ können Sie den Platz beschreiben. Wir prüfen Ihre Anfrage mit Ihnen.",
    links: [
      { href: "/mietbedingungen/#aufstellort", label: "Anforderungen an den Aufstellort" },
    ],
    featured: true,
  },
  {
    id: 'pflaster',
    category: 'Aufstellort und Strom',
    question: 'Geht das auch auf Pflaster, Asphalt oder Beton?',
    answer: "Das hängt vom Aufstellort ab. Wählen Sie „Hartfläche“ und fragen Sie unverbindlich an. Wir klären mit Ihnen, wie sich die Burg sicher verankern lässt und welcher Fallschutz nötig ist. Das gilt auch, wenn Sie selbst dafür sorgen möchten oder kein Zubehör wählen.",
    links: [
      { href: "/preise-und-liefergebiet/#zubehoer", label: "Safety-Sets und Zubehör ansehen" },
    ],
  },
  {
    id: 'indoor',
    category: 'Aufstellort und Strom',
    question: 'Kann ich die Burg in einer Halle oder Turnhalle aufstellen?',
    answer: "Wählen Sie „Halle / Innenraum“ und fragen Sie unverbindlich an. Wir klären mit Ihnen, ob die freie Fläche und die Höhe bis zur nächsten Lampe oder zum nächsten Sportgerät ausreichen und ob eine sichere Verankerung möglich ist.",
    links: [
      { href: "/mietbedingungen/#aufstellort", label: "Anforderungen an den Aufstellort" },
    ],
  },
  {
    id: 'strom',
    category: 'Aufstellort und Strom',
    question: 'Brauche ich Strom?',
    answer: "Ja, das Gebläse braucht während der gesamten Nutzung Strom. Schauen Sie am besten schon bei der Platzwahl, wo die nächste geeignete Steckdose ist. Die benötigte Leistung finden Sie bei Ihrer Wunschburg.",
    links: [
      { href: "/mietbedingungen/#strom", label: "Vorgaben zum Stromanschluss" },
    ],
    featured: true,
  },
  {
    id: 'kabel',
    category: 'Aufstellort und Strom',
    question: 'Darf ich ein Verlängerungskabel benutzen?',
    answer: "Ja, Sie können eine geeignete Verlängerung verwenden. Bitte rollen Sie die Kabeltrommel vollständig ab und führen Sie das Kabel so, dass niemand darüber stolpert.",
    links: [
      { href: "/mietbedingungen/#strom", label: "Vorgaben zum Stromanschluss" },
    ],
  },
  {
    id: 'geblaese',
    category: 'Aufstellort und Strom',
    question: 'Muss das Gebläse die ganze Zeit laufen?',
    answer: "Ja, denn das laufende Gebläse hält die Burg aufgeblasen. Fällt der Strom aus, müssen alle Kinder die Burg sofort verlassen.",
    links: [
      { href: "/mietbedingungen/#strom", label: "Vorgaben zum Stromanschluss" },
    ],
  },
  {
    id: 'alter',
    category: 'Nutzung und Sicherheit',
    question: 'Für welches Alter und wie viele Kinder sind die Burgen gedacht?',
    answer: "Wie viele Kinder gleichzeitig hüpfen dürfen, hängt von der Burg ab. Die Angaben finden Sie bei Ihrem Lieblingsmodell unter „Maße und techn. Details“. Wenn Sie uns das Alter Ihrer Gäste nennen, helfen wir Ihnen gerne bei der Auswahl.",
    links: [
      { href: "/huepfburgen/", label: "Hüpfburgen ansehen" },
    ],
    featured: true,
  },
  {
    id: 'erwachsene',
    category: 'Nutzung und Sicherheit',
    question: 'Dürfen auch Erwachsene in die Hüpfburg?',
    answer: "Das Hüpfen ist bei unseren Burgen den Kindern vorbehalten. Die Nutzungsvorgaben für Ihre Burg können Sie vor der Feier in Ruhe nachlesen.",
    links: [
      { href: "/mietbedingungen/#nutzung", label: "Nutzung und Aufsicht" },
    ],
  },
  {
    id: 'aufsicht',
    category: 'Nutzung und Sicherheit',
    question: 'Muss jemand aufpassen?',
    answer: "Ja. Während des Betriebs muss immer eine erwachsene, nüchterne Aufsichtsperson an der Burg bleiben. Am besten sprechen Sie schon vor dem Fest ab, wer diese Aufgabe übernimmt.",
    links: [
      { href: "/mietbedingungen/#nutzung", label: "Nutzung und Aufsicht" },
    ],
  },
  {
    id: 'schuhe',
    category: 'Nutzung und Sicherheit',
    question: 'Was ist in der Burg nicht erlaubt?',
    answer: "Vor dem Hüpfen ziehen die Kinder ihre Schuhe aus, legen Schmuck ab und leeren die Taschen. Für Essen und Getränke machen die Kinder draußen eine Pause. Die Spielregeln können Sie vor der Feier gemeinsam durchgehen.",
    links: [
      { href: "/mietbedingungen/#verhalten", label: "Spielregeln für die Hüpfburg" },
    ],
  },
  {
    id: 'betreuung',
    category: 'Nutzung und Sicherheit',
    question: 'Kann ich eine Betreuung dazubuchen?',
    answer: "Wenn Sie für Ihr Fest Betreuung suchen, sprechen Sie uns bitte vor der Buchung darauf an. So können Sie rechtzeitig klären, wer während der Feier auf die Kinder achtet.",
    links: [
      { href: "/kontakt/", label: "Kontakt aufnehmen" },
    ],
  },
  {
    id: 'pruefung',
    category: 'Nutzung und Sicherheit',
    question: 'Sind die Hüpfburgen geprüft?',
    answer: "Die Angaben zur Sicherheit finden Sie auf der Seite Ihrer Burg unter „Maße und techn. Details“. Brauchen Sie für die Schule, den Verein oder den Veranstaltungsort einen Prüfnachweis? Dann melden Sie sich gerne bei uns.",
    links: [
      { href: "/huepfburgen/", label: "Hüpfburgen ansehen" },
    ],
  },
  {
    id: 'versicherung',
    category: 'Nutzung und Sicherheit',
    question: 'Sind die Burgen versichert?',
    answer: "Fragen zu unserem Versicherungsschutz beantworten wir Ihnen gerne persönlich. Welche Verantwortung Sie bei der Miete übernehmen, können Sie unter „Haftung“ nachlesen. Ob Ihr eigenes Fest versichert ist, erfahren Sie bei Ihrem Versicherer.",
    links: [
      { href: "/mietbedingungen/#haftung", label: "Haftung bei Schäden" },
    ],
  },
  {
    id: 'wetter',
    category: 'Wetter',
    question: 'Was passiert bei schlechtem Wetter?',
    answer: "Wenn für Ihren Aufstellort schlechtes Wetter angekündigt ist, melden Sie sich bitte möglichst früh bei uns. Unsere Bedingungen für Wetterabsagen zeigen Ihnen, bis wann Sie kostenlos absagen oder umbuchen können und was bei gebuchter Lieferung gilt.",
    links: [
      { href: "/mietbedingungen/#wetterabsage", label: "Stornierung wegen Schlechtwetters" },
    ],
    featured: true,
  },
  {
    id: 'regen-party',
    category: 'Wetter',
    question: 'Was mache ich, wenn es während der Feier zu regnen beginnt?',
    answer: "Bitte unterbrechen Sie das Hüpfen sofort und holen Sie alle Kinder aus der Burg. Halten Sie sich beim Abschalten und beim späteren Wiederaufbau an die Einweisung und die Anleitung für Ihr Modell.",
    links: [
      { href: "/mietbedingungen/#wetter", label: "Wetter und Betriebsgrenzen" },
    ],
  },
  {
    id: 'wind',
    category: 'Wetter',
    question: 'Ab wann ist es zu windig?',
    answer: "Bitte behalten Sie den Wind direkt am Aufstellort im Blick. Die Windgrenze für den Betrieb finden Sie unter „Wetter“. Sobald sie erreicht ist, beenden Sie das Hüpfen sofort und holen alle Kinder aus der Burg.",
    links: [
      { href: "/mietbedingungen/#wetter", label: "Wetter und Betriebsgrenzen" },
    ],
  },
  {
    id: 'hitze',
    category: 'Wetter',
    question: 'Und wenn es sehr heiß wird?',
    answer: "In der Sonne kann die Plane sehr heiß werden. Prüfen Sie die Oberfläche bitte, bevor die Kinder die Burg betreten. Unsere Wetterbedingungen erklären auch, ab welcher vorhergesagten Temperatur Sie wegen Hitze absagen können.",
    links: [
      { href: "/mietbedingungen/#wetter", label: "Wetter und Betriebsgrenzen" },
    ],
  },
  {
    id: 'reinigung',
    category: 'Rückgabe',
    question: 'Muss ich die Burg reinigen?',
    answer: "Bitte bringen Sie die Burg trocken und besenrein zurück. Falls sie bei der Feier nass oder stärker verschmutzt geworden ist, finden Sie alles Weitere unter „Rückgabe und Reinigung“.",
    links: [
      { href: "/mietbedingungen/#rueckgabe", label: "Rückgabe und Reinigung" },
    ],
  },
  {
    id: 'nass',
    category: 'Rückgabe',
    question: 'Die Burg ist nass geworden. Was jetzt?',
    answer: "Lassen Sie die Burg bitte trocknen, bevor Sie sie einrollen. Falls die Zeit bis zur vereinbarten Rückgabe dafür zu knapp wird, geben Sie uns Bescheid, damit wir das weitere Vorgehen mit Ihnen abstimmen können.",
    links: [
      { href: "/mietbedingungen/#rueckgabe", label: "Rückgabe und Reinigung" },
    ],
  },
  {
    id: 'verspaetung',
    category: 'Rückgabe',
    question: 'Was passiert, wenn ich die Burg zu spät zurückbringe?',
    answer: "Wenn absehbar ist, dass Sie sich verspäten, geben Sie uns bitte gleich Bescheid. Was eine spätere Rückgabe für Ihre Buchung bedeutet, können Sie unter „Rückgabe und Reinigung“ nachlesen.",
    links: [
      { href: "/mietbedingungen/#rueckgabe", label: "Rückgabe und Reinigung" },
    ],
  },
  {
    id: 'schaden',
    category: 'Rückgabe',
    question: 'Was passiert, wenn etwas kaputtgeht?',
    answer: "Bitte beenden Sie das Hüpfen sofort und melden Sie sich bei uns. Wenn Sie uns ein Foto der beschädigten Stelle schicken, können wir besser einschätzen, was zu tun ist.",
    links: [
      { href: "/mietbedingungen/#haftung", label: "Haftung bei Schäden" },
    ],
  },
  {
    id: 'fotos',
    category: 'Rückgabe',
    question: 'Sollte ich Fotos machen?',
    answer: "Ja, ein paar Fotos bei der Übergabe und vor der Rückgabe sind hilfreich. So können Sie und wir später leicht nachvollziehen, in welchem Zustand die Burg war.",
  },
  {
    id: 'zahlung',
    category: 'Zahlung und Stornierung',
    question: 'Wie kann ich bezahlen?',
    answer: "Sofort online bezahlen können Sie nur für eine einzelne Hüpfburg auf geeignetem Rasen oder einer geeigneten Wiese, entweder ohne Zubehör oder nur mit Safety-Set 1. Das Formular zeigt Ihnen, ob für Ihren Termin noch etwas zu klären ist. Bei einer unverbindlichen Anfrage erfolgt keine Zahlung.",
    links: [
      { href: "/kontakt/", label: "Kontakt aufnehmen" },
    ],
  },
  {
    id: 'kaution',
    category: 'Zahlung und Stornierung',
    question: 'Wie hoch ist die Kaution und wann bekomme ich sie zurück?',
    answer: "In der Mietpreisübersicht sehen Sie auf einen Blick, welche Kaution zu Ihrer Wunschburg gehört. Unter „Kaution“ erklären wir Ihnen, wann sie fällig ist und wie Sie sie nach der Rückgabe zurückerhalten.",
    links: [
      { href: "/preise-und-liefergebiet/#mietpreise", label: "Zur Mietpreisübersicht" },
      { href: "/mietbedingungen/#kaution", label: "Fälligkeit und Rückzahlung der Kaution" },
    ],
  },
  {
    id: 'storno',
    category: 'Zahlung und Stornierung',
    question: 'Wie storniere ich meine Buchung?',
    answer: "Falls Sie absagen müssen, antworten Sie bitte auf Ihre Buchungsbestätigung. Mit Ihrer Buchungsnummer und dem Miettermin können wir die Absage zuordnen und Ihnen per E-Mail bestätigen. Für die Frist zählt, wann Ihre Nachricht bei uns eingeht.",
    links: [
      { href: "/mietbedingungen/#stornierung", label: "Stornierung und Umbuchung" },
    ],
  },
  {
    id: 'stornokosten',
    category: 'Zahlung und Stornierung',
    question: 'Was kostet eine Absage aus anderen Gründen als dem Wetter?',
    answer: "Wenn sich Ihre Pläne ändern, kommt es darauf an, wie viel Zeit zwischen dem Eingang Ihrer Absage und dem vereinbarten Abhol- oder Liefertermin liegt. Unter „Stornierung aus anderen Gründen“ finden Sie die Staffelung und erfahren, wie bereits erbrachte Lieferleistungen berücksichtigt werden.",
    links: [
      { href: "/mietbedingungen/#sonstige-absage", label: "Stornierung aus anderen Gründen" },
    ],
  },
  {
    id: 'umbuchen',
    category: 'Zahlung und Stornierung',
    question: 'Kann ich meinen Termin verschieben?',
    answer: "Schicken Sie uns gerne Ihre Buchungsnummer und Ihren neuen Wunschtermin. Wir schauen, ob Ihre Burg dann frei ist. Bitte beachten Sie hierbei unsere Stornierungs- und Umbuchungsbedingungen.",
    links: [
      { href: "/mietbedingungen/#stornierung", label: "Stornierung und Umbuchung" },
    ],
  },
  {
    id: 'widerruf',
    category: 'Zahlung und Stornierung',
    question: 'Habe ich ein Widerrufsrecht?',
    answer: "Für die Miete einer Hüpfburg zu einem festen Termin finden Sie die Informationen zum Widerrufsrecht in unseren Mietbedingungen. Über den Link gelangen Sie direkt zum passenden Abschnitt.",
    links: [
      { href: "/mietbedingungen/#widerruf", label: "Zum Widerrufsrecht" },
    ],
  },
]

export const faqCategories = [...new Set(faqItems.map((item) => item.category))]
