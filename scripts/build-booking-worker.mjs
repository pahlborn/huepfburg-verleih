import fs from 'node:fs'
import path from 'node:path'
import {gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import ts from 'typescript'

const root='out'
const types={html:'text/html; charset=utf-8',txt:'text/plain; charset=utf-8',js:'application/javascript',css:'text/css',json:'application/json',svg:'image/svg+xml',webmanifest:'application/manifest+json',woff2:'font/woff2',xml:'application/xml',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',ico:'image/x-icon'}
// Older snapshots still exist in public/. Never package planner pages for Netcup.
const planning = new Set(['einkauf-eu.html', 'zubehoer-eu.html', 'merkliste.html',
  'korb.html', 'vergleich.html', 'wettbewerb.html', 'kalendercodes.html'])
const assets={}, blobs={}
for(const file of fs.readdirSync(root,{recursive:true})){
  if(planning.has(file))continue
  const src=path.join(root,file)
  if(!fs.statSync(src).isFile())continue
  const bytes=fs.readFileSync(src)
  const id=createHash('sha256').update(bytes).digest('hex')
  blobs[id]??=gzipSync(bytes,{level:9}).toString('base64')
  const asset = [id,types[file.split('.').pop()]||'application/octet-stream']
  assets['/'+file] = asset
  // Next emits URL-encoded paths for chunks in dynamic route folders such as [slug].
  assets['/'+file.split('/').map(encodeURIComponent).join('/')] = asset
}
// Include only the reviewed file identity in an explicitly requested preview package.
if (process.env.HB_GUIDE_PREVIEW === '1' && process.env.GITHUB_PAGES !== '1') {
  const guide = fs.readFileSync('docs/hb-dok-002/HB-DOK-002-R09-Web.html')
  const id = createHash('sha256').update(guide).digest('hex')
  if (id !== '6499583531f534019ab08ad314156c51c40f6dbcab5e97a7a5eb84ab225a3812')
    throw Error('Bitte die R09-Lesefassung für die Vorschau prüfen.')
  blobs[id] = gzipSync(guide, {level:9}).toString('base64')
  assets['/anleitungen/index.html'] = [id, types.html]
}
const termsHtml=fs.readFileSync(root+'/mietbedingungen/index.html','utf8').split('<main')[1].split('</main>')[0]
const terms=termsHtml.slice(termsHtml.indexOf('>')+1).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<!--.*?-->/gs,'').replace(/<\/(?:p|li|h[1-6]|section)>/g,'\n').replace(/<[^>]+>/g,'').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#x27;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').trim()
if(!terms.includes('Mietvertrag'))throw Error('Mietbedingungen fehlen')
const modules={}
for(const name of ['dates','site-config','castles','booking-rules','booking-validation','pricing','extras','holidays']){
  modules['@/lib/'+name]=ts.transpileModule(fs.readFileSync('lib/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
}
modules['@/lib/booking-time']=ts.transpileModule(fs.readFileSync('lib/booking-time.mjs','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText
modules['google-calendar']=fs.readFileSync('worker/google-calendar.js','utf8')
modules.pdf=fs.readFileSync('worker/pdf.js','utf8')
modules['direct-payment']=fs.readFileSync('worker/direct-payment.js','utf8')
for(const name of ['inquiry','safety','review','review-clock','review-pages','reminder-calendar'])
  modules[name]=fs.readFileSync('worker/'+name+'.js','utf8')
modules.booking=fs.readFileSync('worker/service.js','utf8')
const factories=Object.entries(modules).map(([k,v])=>JSON.stringify(k)+':(module,exports,require)=>{'+v+'\n}').join(',\n')
const manifest=fs.readFileSync('.openai/hosting.json','utf8')
fs.rmSync('dist',{recursive:true,force:true});fs.mkdirSync('dist/server',{recursive:true});fs.mkdirSync('dist/.openai',{recursive:true})
fs.writeFileSync('dist/.openai/hosting.json',manifest)
fs.writeFileSync('dist/server/index.js', 'const factories={'+factories+'};\nconst modules={};function require(key){if(!modules[key]){const m={exports:{}};modules[key]=m;factories[key](m,m.exports,require)}return modules[key].exports}\nconst assets='+JSON.stringify(assets)+';\nconst blobs='+JSON.stringify(blobs)+';\nconst terms='+JSON.stringify(terms)+';\n'+fs.readFileSync('worker/entry.mjs','utf8'))
