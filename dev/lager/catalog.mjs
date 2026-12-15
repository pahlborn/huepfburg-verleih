// Synthetic, local-only master data. No import by the booking application.
// An absent interval means unknown. Only null explicitly waives inspection.
function article(id,number,name,kind,mode,fields={}) {
  return {id,number,name,kind,mode,unit:'Stück',rentCents:null,depositCents:null,...fields}
}

const articles=[
  article('M','B-01','Mini-Zirkus','Hüpfburg','single',{rentCents:16900,depositCents:10000}),
  article('P','B-02','Partyburg','Hüpfburg','single',{rentCents:19900,depositCents:20000}),
  article('C','B-03','Clown Standard','Hüpfburg','single',{rentCents:20900,depositCents:20000}),
  article('mat','Z-01','Fallschutzmatte','Fallschutz','bulk',{exchangeGroup:'Geprüfter Beispielpool Matten'}),
  article('vest','Z-02','Warnweste','Textil','bulk',{inspection:null}),
  article('wind','Z-03','Windmesser','Messgerät','single'),
  article('water','Z-04','Wassersack','Ballast','bulk'),
  article('noise','Z-05','Gebläse-Schallschutz','Zubehör','bulk',{rentCents:1500}),
  article('X','D-02','Testmodell','Demoartikel','single'),
  article('g1','D-03','Testgerät','Demoartikel','single'),
  article('g2','D-04','Testgerät','Demoartikel','single'),
  article('cable','D-01','Kabeltrommel','Demoartikel','bulk',{rentCents:850,inspection:{value:6,unit:'Monate'}}),
]

// Each model revision points to explicit offer revisions. Add new revisions
// instead of overwriting old rows. A shared purpose merges only identical needs.
const offers=[
  {id:'S1',version:1,name:'Safety-Set 1',items:[
    {id:'mat',purpose:'Einstieg',quantityKey:'entrance'},
    {id:'vest',purpose:'Aufsicht',qty:2},
    {id:'wind',purpose:'Windkontrolle',qty:1}
  ]},
  {id:'S2',version:1,name:'Safety-Set 2',covers:'hartflaeche',
    includes:[{id:'S1',version:1}],items:[{id:'water',purpose:'Verankerung',quantityKey:'ballast'}]},
  {id:'noise',version:1,name:'Gebläse-Schallschutz',items:[{id:'noise',purpose:'Lärmschutz',qty:1}]},
  {id:'pair',version:1,name:'Kabelpaar (Demo)',items:[{id:'cable',purpose:'Stromversorgung',qty:2}]}
]

function model(id,version,entrance) {
  return {id,version,quantities:{entrance,ballast:null},
    offers:{S1:1,S2:1,noise:1,pair:1},
    items:[
      {id,qty:1,purpose:'Mietgerät'},
      {id:'vest',qty:2,purpose:'Aufsicht'},
      {id:'cable',qty:1,purpose:'Stromversorgung',compatibleOnly:true}
    ]}
}

export const catalog={articles,offers,models:[model('M',1,5),model('P',1,6),model('C',1,6),model('M',2,7),model('X',1,3),model('X',2,4)]}

export function pack(data,selection={}) {
  const issues=new Set()
  const byId=new Map()
  const numbers=new Set()
  for (const a of data.articles) {
    if (!a.id || !a.number || byId.has(a.id) || numbers.has(a.number))
      throw Error('Artikel-ID und Artikelnummer müssen eindeutig sein.')
    byId.set(a.id,a)
    numbers.add(a.number)
  }
  const lines=new Map()
  const seen=new Set()
  const purposes=new Map()
  const revision=selection.version ?? 1
  const bill=data.models.find(m=>m.id===selection.model && m.version===revision)
  if (selection.model && !bill) issues.add('Stückliste fehlt für '+selection.model+' · Version '+revision)
  function include(item,origin,additional=false) {
    if (item.compatibleOnly) return
    const id=item.id
    const article=byId.get(id)
    if (!article) issues.add('Artikelstamm fehlt für '+id)
    const line=lines.get(id) ?? {id,qty:0,sources:[]}
    lines.set(id,line)
    line.sources.push(origin+(item.purpose?' · '+item.purpose:''))
    const qty=item.quantityKey ? bill?.quantities?.[item.quantityKey] : item.qty
    if (!Number.isSafeInteger(qty) || qty<0) {
      issues.add((article?.name ?? id)+' · Bedarf ungeklärt')
      line.qty=null
      return
    }
    // A purpose shared between base equipment and a set counts once.
    // Independently ordered pieces always add, even for the same article.
    let duplicate=0
    if (!additional && item.purpose) {
      const key=JSON.stringify([id,item.purpose])
      const previous=purposes.get(key) ?? 0
      purposes.set(key,Math.max(previous,qty))
      duplicate=Math.min(previous,qty)
    }
    if (line.qty!==null) line.qty+=qty-duplicate
  }
  for (const item of bill?.items ?? []) include(item,'Grundausstattung v'+revision)
  let ownSafety=selection.surface==='hartflaeche'
  function addOffer(id,version) {
    const key=JSON.stringify([id,version])
    if (seen.has(key)) return
    seen.add(key)
    const offer=data.offers.find(o=>o.id===id && o.version===version)
    if (!offer) {
      issues.add('Zuordnung fehlt für Angebot '+id)
      return
    }
    if (offer.covers===selection.surface) ownSafety=false
    for (const child of offer.includes ?? []) addOffer(child.id,child.version)
    for (const item of offer.items) include(item,offer.name+' v'+version)
  }
  for (const id of selection.offers ?? []) addOffer(id,selection.model ? bill?.offers?.[id] : revision)
  for (const item of selection.extra ?? []) include(item,'Zusätzliche Anforderung',true)
  return {lines:[...lines.values()],issues:[...issues],ownSafety}
}
