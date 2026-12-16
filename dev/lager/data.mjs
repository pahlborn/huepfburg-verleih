// Independent synthetic snapshots. All offsets are specific to this summer date in Berlin.
const asOf = '2027-06-10'
const at = hour => Date.parse(asOf + 'T00:00:00+02:00') + hour * 3600000
const part = (id, qty = 1, props = {}) => ({
  id, qty, bought: '2027-01-15', state: 'ready',
  last: '2027-06-01', result: 'pass', due: '2027-12-01', ...props,
})
const item = (id, qty, partId) => partId ? {id, qty, part:partId} : {id, qty}
const binding = (ref, start, end, ...items) => ({
  ref, from:at(start), to:end === null ? null : at(end), items,
})
const demand = (id,qty) => ({extra:[item(id,qty)]})
const example = (id, title, description, stock, selection, props = {}) => ({
  id, title, description, from:at(8), to:at(20), asOf, stock, bindings:[], losses:[],
  request:{ref:'Vorschau-'+id, selection}, ...props,
})
const timeline = (id, title, description, bindings, props = {}) =>
  example(id,title,description,{mat:[part('M-11',11)]},{},{bindings,
    legend:'Belegungsplan · Alle Einsätze stehen in „Gebunden“. Kein zusätzlicher Bedarf. M = Mini-Zirkus, P = Partyburg, C = Clown Standard.',
    ...props})
const mini = () => binding('M',8,14,item('mat',5))
const party = (start=8,end=14) => binding('P',start,end,item('mat',6))
const clown = (start=14,end=20) => binding('C',start,end,item('mat',6))
const damage = (partId,start,end) => ({
  id:'mat', part:partId, qty:1, from:at(start), to:end === null ? null : at(end), reason:'Defekt',
})

const ranges = [
  timeline('R1','Voll ausgelastet','Mini-Zirkus und Partyburg brauchen zwischen 9 und 14 Uhr alle elf Matten.',
    [mini(),party(9,16)]),
  timeline('R2','Eine Matte fehlt','Partyburg und Clown Standard brauchen von 9 bis 14 Uhr zusammen zwölf Matten.',
    [party(),clown(9,16)]),
  timeline('R3','Eine Stunde Abstand','Zwischen Freigabe um 14 Uhr und Packbeginn um 15 Uhr ist der gesamte Bestand frei.',
    [party(),clown(15)]),
  timeline('R4','Direkter Wechsel','Um 14 Uhr wechselt der Bedarf ohne Zeitreserve. Tatsächliche Freigabe und Puffer gesondert prüfen.',
    [party(),clown()]),
  timeline('R5','Drei Einsätze','Mini-Zirkus läuft über den Wechsel um 14 Uhr hinweg. Nur zwei Einsätze überschneiden sich.',
    [party(),clown(),binding('M',10,18,item('mat',5))]),
  timeline('R6','Unabhängiger Ausfall','Eine weitere Matte fällt von 11 bis 14 Uhr aus. Beide Zusagen bleiben sichtbar.',
    [mini(),party(9,16)],{losses:[damage('M-11',11,14)]}),
  timeline('R7','Spätere Wiederverwendung','Partyburg bindet bis 16 Uhr. Beispielrechnung mit vier Stunden Lieferzeit und einer Stunde Prüfung.',
    [party(8,16),clown(15)],{leadHours:4,checkHours:1}),
]

const baseStock = model => ({
  [model]:[part(model+'-01')], mat:[part('MAT-01',11)], vest:[part('WEST-01',6)],
  wind:[part('WIND-01')], noise:[part('LEISE-01')],
})
const rental = (model,offer,version=1) => ({
  model, version, offers:offer ? [offer] : [], surface:offer==='S2' ? 'hartflaeche' : 'rasen',
})
const sets = ['M','P','C'].flatMap(model => ['S1','S2'].map(offer =>
  example(model==='M' && offer==='S1' ? 'A03' : 'A03-'+model+'-'+offer,
    model+' · Safety-Set '+offer.slice(1),'Zwei Miettage. Die Stückliste zählt pro Einsatz und bleibt an Version 1 gebunden.',
    baseStock(model),rental(model,offer),{to:at(44)})))
const own = verified => ({ref:'P-Neu',selection:rental('P','S1'),own:[{id:'mat',qty:2,verified}]})
const smallPool = () => ({...baseStock('P'),mat:[part('MAT-04',4)]})
const returnCase = (id,title,affected) => example(id,title,
  'Vier Matten sind ab 12 Uhr freigegeben. Eine weitere wartet bis 16 Uhr auf Kontrolle, eine bleibt ohne Freigabe gebunden.',
  {mat:[part('Zurück',4),part('Spät'),part('Offen'),part('Reserve')]},demand('mat',5),{
    bindings:[binding('Ausgabe',8,12,item('mat',4,'Zurück')),binding('Ausgabe',8,16,item('mat',1,'Spät')),
      binding('Ausgabe',8,null,item('mat',1,'Offen'))],
    losses:[damage(affected,11,null)],
  })

const process = [
  example('A01','Bestand unbekannt','Der Zählnachweis für die Matten fehlt.',{},demand('mat',1)),
  example('A01-0','Gezählte Null','Die Zählung ist abgeschlossen. Es gibt keine Matten.',{mat:[]},demand('mat',1)),
  example('A01-B','Ballast ungeklärt','Eine bestätigte Vorgabe für den Bedarf an Wassersäcken fehlt.',baseStock('P'),rental('P','S2')),
  ...sets,
  example('A03-N','Mini-Zirkus · neue Stückliste','Die Testversion 2 braucht sieben statt fünf Matten. Version 1 bleibt unverändert.',
    baseStock('M'),rental('M','S1',2)),
  example('A04','Set 2 abgewählt','Nur die Grundausstattung zählt. Die Eigenlösung braucht eine gesonderte Prüfung.',
    baseStock('M'),{...rental('M'),surface:'hartflaeche'}),
  example('A04-S2','Set 2 erneut gewählt','Der Bedarf wird neu berechnet. Die Vorschau trifft keine Sicherheitsentscheidung.',
    baseStock('M'),rental('M','S2')),
  returnCase('A05','Defekt am ausgegebenen Teil','Offen'),
  returnCase('A05-R','Defekt an der Reserve','Reserve'),
  example('A17','Teilmenge verfügbar','Sechs benötigt, vier im Lager. Die vorgeschlagenen zwei eigenen Matten sind ungeprüft.',
    smallPool(),rental('P','S1'),{request:own(false)}),
  example('A17-E','Eigenanteil geprüft','Zwei geeignete eigene Matten senken den Mietbedarf auf vier.',
    smallPool(),rental('P','S1'),{request:own(true)}),
  example('A17-B','Bestellt, noch nicht geprüft','Die erwarteten zwei Matten zählen noch nicht.',
    {...smallPool(),mat:[part('MAT-04',4),{id:'Zugang',qty:2,state:'expected'}]},rental('P','S1')),
  example('A17-Z','Eingang geprüft','Zwei weitere Matten sind eingegangen und geprüft.',
    {...smallPool(),mat:[part('MAT-04',4),part('Zugang',2,{bought:'2027-06-08',last:'2027-06-09'})]},rental('P','S1')),
]

const cables = () => ({cable:[part('K-03',3)]})
const deadline = (id,title,day) => example(id,title,
  'Die Prüfung einer Kabeltrommel wird am 11. Juni fällig. Die zweite Trommel bleibt trotz Prüfnachweis defekt.',
  {cable:[part('K-1',1,{due:'2027-06-11'}),part('K-2',1,{state:'defect'})]},
  demand('cable',1),{asOf:day,to:at(44)})
const second = {bought:'2027-03-15'}
function continuousExample(id,title,description,second) {
  return example(id,title,description,
    {...baseStock('M'),M:[part('M-01'),part('M-02')]},rental('M'),{
      bindings:[binding('A',8,14,item('M',1,'M-01')),binding('B',14,20,item('M',1,second))],
    })
}
const warehouse = [
  continuousExample('LAG-04-R1','Wechselnde freie Exemplare',
    'Ab 14 Uhr wechselt die freie Burg. Für den gesamten Zeitraum fehlt ein Exemplar.','M-02'),
  continuousExample('LAG-04-R1-F','Ein Exemplar bleibt frei',
    'Beide Vorgänge binden M-01. M-02 bleibt durchgehend frei.','M-01'),
  continuousExample('LAG-04-R1-U','Offene Inventarzuordnung',
    'Für Vorgang B fehlt die Inventar-ID. Die Zuteilung bleibt offen.'),
  example('LAG-01','Kabeltrommeln im gemeinsamen Pool','Zwei im Set und zwei einzeln. Von vier benötigten Trommeln fehlt eine.',
    cables(),{offers:['pair'],extra:[item('cable',2)]}),
  example('LAG-01-T','Einsätze ohne Überschneidung','Zwei Trommeln für das Set bis 14 Uhr. Zwei einzeln ab 14 Uhr.',
    cables(),demand('cable',2),{from:at(14),bindings:[binding('Set',8,14,item('cable',2))]}),
  example('LAG-01-E','Eigene Anfrage ändern','Die neue Menge von zwei Trommeln ersetzt die bisherige Menge von drei für denselben Vorgang.',
    cables(),demand('cable',2),{bindings:[binding('Vorschau-LAG-01-E',8,20,item('cable',3))]}),
  example('LAG-02','Neues Modell · erste Stückliste','Die archivierte Version 1 des Testmodells X benötigt drei Matten.',
    baseStock('X'),rental('X','S1',1)),
  example('LAG-02-N','Neues Modell · neue Stückliste','Die Version 2 desselben Modells benötigt vier Matten.',
    baseStock('X'),rental('X','S1',2)),
  example('LAG-03','Gleicher Name, getrennte Artikel','Das defekte Gerät und das einsatzbereite Gerät tragen denselben Namen. Ihre IDs bleiben getrennt.',
    {g1:[part('G-01',1,{state:'defect'})],g2:[part('G-02')]},
    {extra:[item('g1',1),item('g2',1)]}),
  example('LAG-04','Zwei Exemplare einer Burg','Nur M-01 ist einsatzbereit. M-02 bleibt defekt.',
    {...baseStock('M'),M:[part('M-01'),part('M-02',1,{state:'defect'})]},rental('M')),
  example('LAG-04-K','Zubehör ohne Burg','Die Anfrage umfasst ausschließlich eine Kabeltrommel.',
    cables(),demand('cable',1)),
  example('LAG-05','Zwei Einkäufe, vier Teilmengen','Von acht Matten ist eine in Reparatur. Zwei weitere sind durch die Prüfung gefallen.',
    {mat:[part('A-1',4),part('A-2',1,{state:'repair'}),part('B-1',1,second),
      part('B-2',2,{...second,result:'fail'})]},demand('mat',6)),
  deadline('LAG-06','Prüfung während der Miete','2027-06-10'),
  deadline('LAG-06-H','Heute fällig','2027-06-11'),
  deadline('LAG-06-Ü','Überfällig','2027-06-12'),
  example('LAG-06-P','Prüfnachweis fehlt','Für die Trommel fehlt ein Prüfnachweis. Die Westen im Testdatensatz sind ausdrücklich von der Prüfpflicht ausgenommen.',
    {cable:[{id:'K-01',qty:1,bought:'2027-01-15',state:'ready'}],vest:[{id:'V-01',qty:2,bought:'2027-01-15',state:'ready'}]},
    {extra:[item('cable',1),item('vest',2)]}),
  example('LAG-07','Kompatibel oder mitgegeben','Zum Mini-Zirkus passt die Kabeltrommel. Nur das gewählte Kabelpaar erzeugt Bedarf. Kein zusätzlicher Einzelmietpreis.',
    {...baseStock('M'),...cables()},rental('M','pair')),
  example('LAG-07-S','Mehrfach zugeordnet','Set 2 enthält Set 1. Die beiden Warnwesten gehören auch zur Grundausstattung und zählen einmal.',
    baseStock('M'),rental('M','S2')),
  example('LAG-07-Z','Separates Zubehör','Nur der ausgewählte Schallschutz kommt zur Grundausstattung. Eine kompatible Trommel wird nicht mitgegeben.',
    baseStock('P'),rental('P','noise')),
]

export const scenarios = [...ranges,...process,...warehouse]
