// Run from pack.sh with a fresh package directory. The allow-list deliberately
// excludes the local servers, installers, fixtures and simulated transports.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {catalog,pack} from '../dev/lager/catalog.mjs'
import {withCurrentBom,currentBomVersion} from '../dev/lager/current-bom.mjs'
import {isDeepStrictEqual} from 'node:util'
import {lastBookable} from '../dev/disposition/binding.mjs'

if(process.argv.length!==3) throw Error('Neues Paketverzeichnis angeben.')
const target=resolve(process.argv[2])
// Catch drift between the client horizon and the independent server-side
// calendar, including Berlin midnight and daylight saving time transitions.
const rules=readFileSync(new URL('../lib/booking-rules.ts',import.meta.url),'utf8')
const limits=[...rules.matchAll(/^\s*maxAdvanceDays:\s*(\d+),\s*$/gm)]
if(limits.length!==1 || !rules.includes('return addDays(today, bookingRules.maxAdvanceDays)'))
  throw Error('Buchungsregeln prüfen.')
for(const date of ['2027-03-28','2027-10-31','2028-02-29']) {
  const expected=new Date(Date.parse(date)+Number(limits[0][1])*86400000).toISOString().slice(0,10)
  if(lastBookable(Date.parse(date+'T00:00:00+01:00'))!==expected) throw Error('Buchungshorizont abweichend.')
}
const modules={
  'dev/innodb':['verify-lag','persistent','transaction','command','statements','upgrade22'],
  'dev/disposition':['reservations','binding','booking','capacity','channel','desk','handover','inquiries','ledger','plan','service','stock','time'],
  'dev/lager':['berlin','catalog','current-bom','engine'],
  'dev/lager-journal':['schema','values','links','adapter','inspection','journal','service'],
  lib:['booking-time']
}

// Include only the identity and bill of materials required by pack(). Stock,
// condition, master data and prices must come from the journal or checkout.
function billOfMaterials() {
  const articles=catalog.articles.filter(a=>['M','P','C','mat','vest','wind','water','noise'].includes(a.id))
    .map(({id,number,name})=>({id,number,name}))
  const offers=catalog.offers.filter(o=>['S1','S2','noise'].includes(o.id))
  const models=catalog.models.filter(m=>['M','P','C'].includes(m.id) && m.version===1)
    .map(m=>({...m,offers:Object.fromEntries(offers.map(o=>[o.id,m.offers[o.id]])),
      items:m.items.filter(i=>!i.compatibleOnly)}))
  if(articles.length!==8 || offers.length!==3 || models.length!==3) throw Error('Stücklisten prüfen.')
  const filtered=withCurrentBom({articles,offers,models})
  const original=withCurrentBom(catalog)
  for(const {id:model} of models) for(const selected of [[],['S1'],['noise'],['S1','noise'],['S2']])
    for(const surface of ['rasen','hartflaeche']) {
      const request={model,offers:selected,surface,version:currentBomVersion}
      if(!isDeepStrictEqual(pack(filtered,request),pack(original,request))) throw Error('Stückliste abweichend.')
    }
  return 'export const catalog='+JSON.stringify({articles,offers,models})+'\nexport '+pack.toString()+'\n'
}

function source(file) {
  if(file==='dev/lager/catalog.mjs') return billOfMaterials()
  if(file==='dev/disposition/channel.mjs')
    return "export * from './binding.mjs'\nexport function submit(){throw Error('Unsupported')}\n"
  let code=readFileSync(new URL('../'+file,import.meta.url),'utf8')
  // Refuse to package a changed storage boundary silently.
  function replace(pattern,replacement,count=1) {
    if([...code.matchAll(pattern)].length!==count) throw Error('Adaptergrenze prüfen: '+file+' '+pattern)
    code=code.replace(pattern,replacement)
  }
  if(file==='dev/lager-journal/schema.mjs') {
    code=code.slice(0,code.indexOf('export function ddl'))+code.slice(code.indexOf('export function definitions'),code.indexOf('export function initLocal'))+
      "export function initLocal(){}\n"
  }
  if(file==='dev/innodb/upgrade22.mjs') {
    code=code.replace('layout,ddl,definitions,insert','layout,definitions')
    replace(/^import .* from 'node:(?:crypto|fs)'\n/gm,'',2)
    replace(/^(export async function verify22\(c\) \{[\s\S]*?^\})[\s\S]+$/gm,'$1\n')
  }
  if(file==='dev/innodb/statements.mjs') {
    replace(/^.*'dev\/calendar\/.*\n/gm,'',2)
  }
  if(['dev/disposition/desk.mjs','dev/disposition/service.mjs','dev/lager-journal/journal.mjs'].includes(file)) {
    replace(/^import \{DatabaseSync\} from 'node:sqlite'\n/gm,'')
    replace(/^  const db=path\?\.dialect==='innodb'.*new DatabaseSync\(path.*$/gm,
      "  if(path?.dialect!=='innodb') throw Error('InnoDB erforderlich.')\n  const db=path")
    if(file!=='dev/lager-journal/journal.mjs')
      replace(/actor='dev',rights=\['read','plan','handover','inspect','stock'\]/g,'actor,rights')
  }
  if(file==='dev/lager-journal/journal.mjs')
    replace(/^ +const grouped=.*sqlite_schema.*$/gm,'          const grouped=true')
  if(file==='dev/disposition/stock.mjs') {
    replace(/^  const \{timeout\}=.*PRAGMA.*\n/gm,'')
    replace(/^    if \(error.code\?\.startsWith\('ERR_SQLITE'\)\) \{[^}]*\}\n/gm,'')
    replace(/ finally \{\n    if\(db.dialect!=='innodb'\) db.exec\('PRAGMA busy_timeout='\+timeout\)\n  \}/g,'')
  }
  if(file==='dev/disposition/desk.mjs')
    replace(/^  if\(db.dialect!=='innodb'\) db.exec\('PRAGMA busy_timeout=0'\)\n/gm,'')
  if(['dev/disposition/service.mjs','dev/disposition/ledger.mjs','dev/lager-journal/journal.mjs'].includes(file))
    replace(/^ +if\(db.dialect!=='innodb'\) db.exec\(`[^`]*`\)\n/gm,'',file.startsWith('dev/lager-journal/')?2:1)
  return code
}

function write(file,code) {
  if(/node:sqlite|DatabaseSync|sqlite_schema|HB_DEV_|dev\/calendar\/|Demoartikel|Testmodell|CREATE TABLE|CREATE TRIGGER|['"]\.\/?(?:online|local)\.mjs['"]/i.test(code))
    throw Error('Unzulässige Paketabhängigkeit: '+file)
  const dest=join(target,file)
  mkdirSync(dirname(dest),{recursive:true})
  writeFileSync(dest,code,{flag:'wx'})
}
mkdirSync(target,{recursive:true})
mkdirSync(join(target,'runtime'))
for(const [folder,names] of Object.entries(modules)) for(const name of names) {
  const file=folder+'/'+name+'.mjs'
  write('runtime/'+file,source(file))
}
for(const file of ['worker/review-clock.js','deploy/netcup/storage.cjs']) write('runtime/'+file,source(file))
write('adapter.mjs',source('deploy/netcup/adapter.mjs'))
// Resolve both module graphs now. The command thread itself requires workerData.
for(const file of ['adapter.mjs','runtime/dev/disposition/desk.mjs']) await import(pathToFileURL(join(target,file)))
