import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {openJournal} from './journal.mjs'
import {execute} from './service.mjs'

const [file,port='8746',page]=process.argv.slice(2)
if (!file) throw Error('Bitte eine lokale DEV-Datei angeben.')
const html=page && readFileSync(page)
const roles=new Map([['owner',['catalog','stock','inspection']],['read',[]],
  ...['catalog','stock','inspection'].map(x=>[x,[x]])])
const grants=roles.get(process.env.LAGER_ROLE ?? 'owner')
if (!grants) throw Error('Unbekannte Testrolle.')
const journal=openJournal(file,{local:grants})
const server=createServer(async (req,res)=>{
  const reply=(status,body)=>{
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
    res.end(JSON.stringify(body))
  }
  const fail=(status,code,message)=>reply(status,{ok:false,revision:'R02',code,message})
  const host='127.0.0.1:'+server.address().port
  if (req.headers.host!==host || (req.headers.origin && req.headers.origin!=='http://'+host))
    return fail(403,'FORBIDDEN','Nur im lokalen Fenster verfügbar.')
  if (req.method==='GET' && req.url==='/' && html) {
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
    return res.end(html)
  }
  if (req.method!=='POST' || req.url!=='/api/lager')
    return fail(404,'NOT_FOUND','Unbekannter Aufruf.')
  if (req.headers['content-type']?.split(';')[0]!=='application/json')
    return fail(415,'INVALID','JSON erwartet.')
  try {
    let body=''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body+=chunk
      if (body.length>512000) return fail(413,'INVALID','Anfrage zu groß.')
    }
    const input=JSON.parse(body)
    const value=execute(journal,input)
    reply(200,value)
  } catch (e) {
    if (e.message.startsWith('Keine Schreibberechtigung'))
      return fail(403,'FORBIDDEN','Sie dürfen diese Änderung nicht speichern.')
    if (e.code==='CONFLICT'||e.message.startsWith('Meldungs-ID'))
      return fail(409,'CONFLICT',e.message)
    if (e.code?.startsWith('ERR_SQLITE'))
      return fail(500,'STORAGE','Bitte den gespeicherten Stand prüfen.')
    fail(400,'INVALID',e.constructor===Error ? e.message : 'Bitte die Eingaben prüfen.')
  }
})
server.listen(Number(port),'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port))
process.on('SIGTERM',()=>server.close(()=>journal.close()))
