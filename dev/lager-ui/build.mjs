// Build outside the customer project. No dependency or network access at runtime.
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const output=process.argv[2]
if(!output) throw Error('Bitte einen HTML-Ausgabepfad angeben.')
const cwd=fileURLToPath(new URL('.',import.meta.url))
const css=['style','detail','forms'].map(name=>readFileSync(new URL(name+'.css',import.meta.url),'utf8')).join('\n')
const js=execFileSync(process.env.ESBUILD||'esbuild',['app.mjs','--bundle','--platform=browser',
  '--format=iife','--charset=utf8','--legal-comments=none'],{cwd,encoding:'utf8'})
writeFileSync(output,`<!doctype html>
<html lang="de"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lagerverwaltung · Ahlborn · Entwurf R02</title>
<style>${css}</style></head>
<body><div id="app"></div>
<noscript>Bitte die Datei mit aktiviertem JavaScript im Browser öffnen.</noscript>
<dialog class="reset" aria-labelledby="reset-title">
<h2 id="reset-title">Beispieldaten zurücksetzen?</h2>
<p>Alle Änderungen in diesem Entwurf gehen verloren.</p>
<form method="dialog"><div><button class="btn" autofocus>Abbrechen</button><button class="btn primary" value="reset">Zurücksetzen</button></div></form>
</dialog><script>${js.replace(/<\/script/gi,'<\\/script')}</script></body></html>\n`)
