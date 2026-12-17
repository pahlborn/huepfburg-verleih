// HB-DEV-025. Read archives as data. Never extract or import candidate code.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { gzipSync, gunzipSync } from 'node:zlib'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const requireMatch = (ok, label) => { if (!ok) throw Error(label) }
const guide = {
  commit: 'fe1c7d1c0a303a43a71632ef0f6c72fe359002af',
  path: 'docs/hb-dok-002/HB-DOK-002-R06.html',
  sha256: '40eda0182a8e4a4b18f7c2039ee0fba0ac13641efd474987484e4c8d5c2994d5'
}
const worker = './booking-site.mjs'
const block = n => Math.ceil(n / 512) * 512
const zeros = n => Buffer.alloc(n)
const octal = (n, width) => n.toString(8).padStart(width,'0')

// Only the normalized GNU tar format in README.md. Rebuilding each header
// also checks checksums, modes, owner, timestamps, type, and unused fields.
function header(name, size, dir) {
  const h = zeros(512)
  h.write(name)
  h.write(dir ? '0000755' : '0000644',100)
  for (const pos of [108,116]) h.write('0000000',pos)
  h.write(octal(size,11),124)
  h.write('00000000000',136)
  h.fill(32,148,156)
  h.write(dir ? '5' : '0',156)
  h.write('ustar  ',257)
  h.write(octal(h.reduce((a,b)=>a+b),6)+'\0 ',148)
  return h
}

function archive(bytes) {
  requireMatch(bytes.length<=64*1024*1024,'Archiv zu groß')
  const files = new Map()
  let pos = 0
  while (bytes[pos]) {
    const h = bytes.subarray(pos,pos+512)
    const name = h.toString('utf8',0,100).split('\0')[0]
    const size = parseInt(h.toString('ascii',124,135),8)
    const dir = name.endsWith('/')
    requireMatch(/^\.\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]*$/.test(name) &&
      !name.slice(2).split('/').some(s=>s==='.' || s==='..' || s==='node_modules') &&
      !files.has(name) && (!dir || size===0) && (!name.startsWith('./httpdocs/') || name==='./httpdocs/') &&
      h.equals(header(name,size,dir)), 'TAR-Kopf oder Paketgrenze ungültig')
    pos += 512
    const data = bytes.subarray(pos,pos+size)
    requireMatch(data.length===size && bytes.subarray(pos+size,pos+block(size)).every(x=>!x),'TAR-Daten ungültig')
    files.set(name,data)
    pos += block(size)
  }
  const end = Math.ceil((pos+1024)/10240)*10240
  requireMatch(bytes.length===end && bytes.subarray(pos).every(x=>!x),'TAR-Ende ungültig')
  for (const path of ['httpdocs/','app.js','adapter.mjs','internal.mjs','routes.mjs','booking-site.mjs',
    'package.json','package-lock.json','internal/guides.html','runtime/dev/innodb/upgrade22.mjs'])
    requireMatch(files.has('./'+path),'Fehlt im Paket: '+path)
  requireMatch(sha(files.get('./internal/guides.html'))===guide.sha256,'R06 abweichend')
  return files
}

function repack(files, replacement) {
  const chunks = []
  for (const [name,raw] of files) {
    const data = name===worker ? replacement : raw
    chunks.push(header(name,data.length,name.endsWith('/')),data,zeros(block(data.length)-data.length))
  }
  const length = chunks.reduce((n,b)=>n+b.length,0)
  return Buffer.concat([...chunks,zeros(Math.ceil((length+1024)/10240)*10240-length)])
}

function partition(text, marker) {
  const parts=text.split(marker)
  requireMatch(parts.length===2,'Worker-Struktur geändert')
  return parts
}

// Reproduce the original Worker including gzip, JSON order and content IDs.
// No generic ID substitution in scripts, prose or arbitrary asset paths.
function inspectWorker(bytes, target) {
  const [code,a] = partition(bytes.toString(),'\nconst assets=')
  const [table,b] = partition(a,';\nconst blobs=')
  const [encoded,tail] = partition(b,';\nconst terms=')
  const assets=JSON.parse(table), blobs=JSON.parse(encoded)
  const idPath=/^\/_next\/static\/([A-Za-z0-9_-]{21})\/_(?:buildManifest|clientMiddlewareManifest|ssgManifest)\.js$/
  const paths=Object.keys(assets).filter(path=>idPath.test(path))
  requireMatch(paths.length===3,'Build-ID-Pfade fehlen')
  const id=paths[0].match(idPath)[1]
  target ??= id
  const raw={}, restored={}, compressed={}, mapped={}, details=[]
  let total=0
  for (const [path,entry] of Object.entries(assets)) {
    const [key,mime]=entry
    requireMatch(typeof mime==='string' && /^[a-f0-9]{64}$/.test(key) && Object.hasOwn(blobs,key),'Asset-Tabelle ungültig')
    const zip=Buffer.from(blobs[key],'base64')
    const data=gunzipSync(zip,{maxOutputLength:32*1024*1024})
    total+=data.length
    requireMatch(total<=128*1024*1024 && sha(data)===key && gzipSync(data,{level:9}).equals(zip),'Blob abweichend: '+path)
    const row={path,mime,sha256:key,gzipSha256:sha(zip),bytes:data.length}
    const tagged=idPath.test(path)
    if (tagged) {
      requireMatch(path.match(idPath)[1]===id,'Uneinheitliche Build-ID')
      row.pathOffset=path.indexOf(id)
    }
    const offset=data.indexOf(id)
    let normalized=data
    if (offset!==-1) {
      const before=data.subarray(0,offset).toString('latin1')
      const after=data.subarray(offset+id.length).toString('latin1')
      const txt=path.endsWith('.txt') && mime==='text/plain; charset=utf-8'
      const html=path.endsWith('.html') && mime==='text/html; charset=utf-8'
      const escaped=String.raw`\",\"b\":\"`
      const allowed=(txt && before.endsWith('"buildId":"') && (after.startsWith('","data":') || after.startsWith('"}\n'))) ||
        (txt && before.endsWith('"$undefined","b":"') && after.startsWith('"}\n')) ||
        (html && before.endsWith(escaped) && after.startsWith(String.raw`\"}`))
      requireMatch(allowed && data.indexOf(id,offset+1)===-1,'Unbekannte Build-ID-Stelle: '+path)
      row.byteOffset=offset
      normalized=Buffer.from(data)
      normalized.write(target,offset,'ascii')
    }
    const hash=sha(normalized)
    const dest=tagged ? path.replace(id,target) : path
    requireMatch(!Object.hasOwn(restored,dest) && path.startsWith('/'),'Pfadkollision')
    raw[path]=[key,mime]
    restored[dest]=[hash,mime]
    mapped[key]=blobs[key]
    compressed[hash]=gzipSync(normalized,{level:9}).toString('base64')
    details.push(row)
  }
  const render=(index,bodies)=>Buffer.from(code+'\nconst assets='+JSON.stringify(index)+';\nconst blobs='+JSON.stringify(bodies)+';\nconst terms='+tail)
  requireMatch(render(raw,mapped).equals(bytes),'Unbenutzte Blobs oder unerwartete Worker-Kodierung')
  // fs.readdirSync lists the ID directory before, between or after chunks
  // and media depending on its ASCII name. Preserve all within-group order.
  const staticDir=path=>path.startsWith('/_next/static/') ? path.split('/')[3] : ''
  const pathsInOrder=Object.keys(raw)
  const dirs=pathsInOrder.map(staticDir).filter(Boolean)
  requireMatch(dirs.every((v,i)=>[id,'chunks','media'].includes(v) && (!i || dirs[i-1]<=v)),
    'Unbekannte Sortierung der statischen Dateien')
  const ordered=Object.keys(restored)
  const statics=ordered.filter(staticDir).sort((a,b)=>Buffer.compare(Buffer.from(staticDir(a)),Buffer.from(staticDir(b))))
  const index={}, bodies={}
  let i=0
  for (const path of ordered) {
    const dest=staticDir(path) ? statics[i++] : path
    index[dest]=restored[dest]
    const [key]=index[dest]
    bodies[key]=compressed[key]
  }
  return {id,details,codeSha256:sha(code),termsAndEntrySha256:sha(tail),restored:render(index,bodies)}
}

function inspect(bytes, target) {
  const files=archive(bytes)
  const result=inspectWorker(files.get(worker),target)
  const rawFiles=Array.from(files,([path,data])=>path.endsWith('/') ? {path,type:'directory'} :
    {path,type:'file',bytes:data.length,sha256:sha(data)})
  const pkg=JSON.parse(files.get('./package.json'))
  const lock=JSON.parse(files.get('./package-lock.json'))
  requireMatch(isDeepStrictEqual(pkg.dependencies,lock.packages[''].dependencies),'Abhängigkeiten abweichend')
  const dependencies=Object.entries(lock.packages).filter(([name])=>name).map(([name,v])=>{
    requireMatch(v.version && v.integrity,'Unvollständige Sperrdatei')
    return {name,version:v.version,integrity:v.integrity}
  })
  return {sha256:sha(bytes),bytes:bytes.length,buildId:result.id,files:rawFiles,dependencies,
    worker:{codeSha256:result.codeSha256,termsAndEntrySha256:result.termsAndEntrySha256,assets:result.details},
    restoredSha256:sha(repack(files,result.restored))}
}

const read = path => readFileSync(path)
const json = path => JSON.parse(read(path))
const run = (cmd,...args)=>execFileSync(cmd,args,{encoding:'utf8'}).trimEnd()
const id = /^[0-9a-f]{40}$/
const hash = /^[0-9a-f]{64}$/

function reference(repo,commit,src,tar,pin) {
  requireMatch(hash.test(pin) && id.test(commit),'Vollständigen Commit und Archiv-SHA-256 angeben')
  const bytes=read(tar)
  requireMatch(sha(bytes)===pin,'Originalarchiv stimmt nicht mit Freigabe überein')
  const result=inspect(bytes)
  requireMatch(result.restoredSha256===pin,'Archiv nicht reproduzierbar')
  const git=(...args)=>run('git','-C',repo,...args)
  const tree=git('rev-parse',commit+'^{tree}')
  const entries=git('ls-tree','-r','-z',commit).split('\0').filter(Boolean)
  for(const entry of entries){
    const parts=entry.match(/^100(?:644|755) blob ([a-f0-9]{40})\t(.+)$/)
    requireMatch(parts,'Unbekannter Quelldateityp')
    const data=read(join(src,parts[2]))
    const value=createHash('sha1').update('blob '+data.length+'\0').update(data).digest('hex')
    requireMatch(value===parts[1],'Quelldatei weicht ab: '+parts[2])
  }
  const guideBytes=execFileSync('git',['-C',repo,'show',guide.commit+':'+guide.path])
  requireMatch(sha(guideBytes)===guide.sha256,'R06-Quelle abweichend')
  const files=archive(bytes)
  for(const name of ['app.js','routes.mjs','internal.mjs','adapter.mjs','storage.cjs','mailer.cjs','package.json','package-lock.json','schema.sql']){
    requireMatch(files.get('./'+name).equals(read(join(src,'deploy/netcup',name))),'Paketquelle abweichend: '+name)
  }
  requireMatch(files.get(worker).equals(read(join(src,'dist/server/index.js'))) &&
    result.buildId===read(join(src,'.next/BUILD_ID')).toString(),'Worker oder Build-ID ungleich')
  const tools={node:process.version,zlib:process.versions.zlib,platform:process.platform,arch:process.arch,
    npm:run('npm','--version'),pnpm:run('pnpm','--version'),esbuild:run(process.env.ESBUILD||'esbuild','--version'),
    tar:run('tar','--version').split('\n')[0],next:json(join(src,'node_modules/next/package.json')).version,
    typescript:json(join(src,'node_modules/typescript/package.json')).version}
  return {format:1,commit,tree,tracked:entries.length,tools,guide,pnpmLockSha256:sha(read(join(src,'pnpm-lock.yaml'))),...result}
}

export function compare(bytes,manifest,pin) {
  requireMatch(hash.test(pin) && sha(manifest)===pin,'Manifest nicht bestätigt')
  const ref=JSON.parse(manifest)
  requireMatch(ref.format===1 && id.test(ref.commit) && hash.test(ref.sha256) &&
    /^[A-Za-z0-9_-]{21}$/.test(ref.buildId) && isDeepStrictEqual(guide,ref.guide),'Referenz nicht unterstützt')
  const candidate=inspect(bytes,ref.buildId)
  const paths=rows=>rows.map(r=>[r.pathOffset===undefined ? r.path :
    r.path.slice(0,r.pathOffset)+'{BUILD_ID}'+r.path.slice(r.pathOffset+21),r.mime,r.pathOffset,r.byteOffset])
    .sort(([a],[b])=>a<b?-1:a>b?1:0)
  requireMatch(isDeepStrictEqual(paths(candidate.worker.assets),paths(ref.worker.assets)), 'Assetpfade, Medientypen oder ID-Positionen abweichend')
  requireMatch(candidate.restoredSha256===ref.sha256,'Rekonstruiertes Archiv weicht von Referenz ab')
  return {status:candidate.sha256===ref.sha256?'IDENTICAL':'BUILD_ID_ONLY',referenceCommit:ref.commit,
    referenceSha256:ref.sha256,candidateSha256:candidate.sha256,restoredSha256:candidate.restoredSha256,
    referenceBuildId:ref.buildId,candidateBuildId:candidate.buildId,
    workerSha256:candidate.files.find(r=>r.path===worker).sha256,
    files:candidate.files.filter(r=>r.type==='file').length,
    directories:candidate.files.filter(r=>r.type==='directory').length,assets:candidate.worker.assets.length,dependencies:candidate.dependencies.length}
}

if(process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try {
    const [mode,...args]=process.argv.slice(2)
    if(mode==='reference' && args.length===5) console.log(JSON.stringify(reference(...args)))
    else if(mode==='compare' && args.length===3)
      console.log(JSON.stringify(compare(read(args[0]),read(args[1]),args[2]),null,2))
    else throw Error('reference REPO COMMIT BUILD_DIR TAR TAR_SHA256 | compare TAR MANIFEST MANIFEST_SHA256')
  } catch(e) {
    console.error('ABGELEHNT',e.message.slice(0,200))
    process.exitCode=1
  }
}
