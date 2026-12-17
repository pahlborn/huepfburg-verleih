// Local, read-only review surface. Never expose a directory or the repository.
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
const files = new Map([
  // berlin.mjs imports this shared module. Never expose the rest of lib/.
  ['/lib/booking-time.mjs', '../../lib/booking-time.mjs'],
  ['/', 'index.html'], ['/style.css','style.css'],
  ...['berlin','view','engine','catalog','data'].map(name => ['/'+name+'.mjs',name+'.mjs'])
])
const host = '127.0.0.1'
const server = createServer(async (req,res) => {
  const file = files.get(req.url)
  if (req.method !== 'GET' || !file || req.headers.host !== host+':'+server.address().port)
    return res.writeHead(404).end()
  try {
    const body = await readFile(new URL(file,import.meta.url))
    const type = {html:'text/html',css:'text/css',mjs:'text/javascript'}[file.split('.').pop()]
    res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; form-action 'none'"})
    res.end(body)
  } catch { res.writeHead(500).end() }
})
server.listen(Number(process.argv[2] ?? 4179),host,() => console.log('http://'+host+':'+server.address().port+'/'))
