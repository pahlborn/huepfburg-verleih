// Inputs are trusted local test fixtures. No extraction of candidate archives.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import {compare} from '../../scripts/compare-package.mjs'

const [original,rebuild,manifest,pin]=process.argv.slice(2)
const ref=readFileSync(manifest)
const archive=readFileSync(original)
const candidate=readFileSync(rebuild)
const check=data=>compare(data,ref,pin)
const sha=data=>createHash('sha256').update(data).digest('hex')

test('Original und unabhängiger Neubau',()=>{
  assert.equal(check(archive).status,'IDENTICAL')
  const output=check(candidate)
  assert.equal(output.status,'BUILD_ID_ONLY')
  assert.notEqual(output.candidateSha256,output.referenceSha256)
  assert.equal(output.restoredSha256,sha(archive))
})
test('Geändertes Manifest',()=>{
  assert.throws(()=>compare(candidate,Buffer.concat([ref,Buffer.from(' ')]),pin),/Manifest/)
})

// Preserve archive validity, even if a modified file has a different length.
function change(name,edit) {
  let i=0
  while(candidate[i]){
    const h=Buffer.from(candidate.subarray(i,i+512))
    const size=parseInt(h.toString('ascii',124,135),8)
    const next=i+512+Math.ceil(size/512)*512
    if(h.toString('ascii',0,h.indexOf(0))==='./'+name){
      const data=edit(candidate.subarray(i+512,i+512+size))
      h.write(data.length.toString(8).padStart(11,'0'),124)
      h.fill(32,148,156)
      h.write(h.reduce((a,b)=>a+b).toString(8).padStart(6,'0')+'\0 ',148)
      let end=next
      while(candidate[end])end+=512+Math.ceil(parseInt(candidate.toString('ascii',end+124,end+135),8)/512)*512
      const newBytes=Buffer.concat([candidate.subarray(0,i),h,data,Buffer.alloc((512-data.length%512)%512),candidate.subarray(next,end)])
      return Buffer.concat([newBytes,Buffer.alloc(Math.ceil((newBytes.length+1024)/10240)*10240-newBytes.length)])
    }
    i=next
  }
  throw Error('Testdatei fehlt')
}

const append=data=>Buffer.concat([data,Buffer.from(' ')])
for(const name of ['app.js','runtime/dev/innodb/persistent.mjs','package.json','package-lock.json','internal/guides.html']){
  test('Dateiänderung '+name,()=>{
    const changed=change(name,append)
    assert.throws(()=>check(changed),/Rekonstruiertes Archiv|R06 abweichend/)
  })
}

function updateAsset(data){
  const [code,a]=data.toString().split('\nconst assets=')
  const [table,b]=a.split(';\nconst blobs=')
  const [encoded,tail]=b.split(';\nconst terms=')
  const index=JSON.parse(table), blobs=JSON.parse(encoded)
  const [old]=index['/index.html']
  const content=append(gunzipSync(Buffer.from(blobs[old],'base64')))
  const key=sha(content)
  for(const entry of Object.values(index))if(entry[0]===old)entry[0]=key
  const values={}
  for(const [id,value] of Object.entries(blobs)){
    if(id===old)values[key]=gzipSync(content,{level:9}).toString('base64')
    else values[id]=value
  }
  return Buffer.from(code+'\nconst assets='+JSON.stringify(index)+';\nconst blobs='+JSON.stringify(values)+';\nconst terms='+tail)
}

for(const [name,edit,reason] of [
  ['Worker-Code',data=>Buffer.concat([Buffer.from('// Änderung\n'),data]),/Rekonstruiertes Archiv/],
  ['Worker-Ende',append,/Rekonstruiertes Archiv/],
  ['Build-ID in falschem Pfad',data=>Buffer.from(data.toString().replace('/_ssgManifest.js"', '/_extra.js"')),/Build-ID-Pfade/],
  ['Medientyp mit eingebetteter ID',data=>Buffer.from(data.toString().replace('text/html; charset=utf-8"]','text/plain; charset=utf-8"]')),/Unbekannte Build-ID-Stelle/],
  ['Medientyp',data=>Buffer.from(data.toString().replace('image/png"]','image/jpeg"]')),/Medientypen/],
  ['Asset mit neu berechnetem Hash und gzip',updateAsset,/Rekonstruiertes Archiv/]
]){
  test(name,()=>{
    const changed=change('booking-site.mjs',edit)
    assert.notDeepEqual(sha(changed),sha(candidate))
    assert.throws(()=>check(changed),reason)
  })
}
test('Paketgrenzen und zusätzliche Daten',()=>{
  assert.throws(()=>check(candidate.subarray(0,-512)),/TAR-Ende/)
  assert.throws(()=>check(Buffer.concat([candidate,Buffer.alloc(10240)])),/TAR-Ende/)
  const bad=Buffer.from(candidate)
  bad.write('../',0)
  assert.throws(()=>check(bad),/TAR-Kopf/)
})
