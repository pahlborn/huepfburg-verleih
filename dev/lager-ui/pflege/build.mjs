// Separate entry point. The R02 offline bundle is intentionally untouched.
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const output=process.argv[2]
if(!output) throw Error('Ausgabepfad für die lokale Pflegeansicht fehlt.')
const cwd=fileURLToPath(new URL('.',import.meta.url))
const css=['../style','../detail','../forms','pflege','local'].map(name=>
  readFileSync(new URL(name+'.css',import.meta.url),'utf8')).join('\n')
const js=execFileSync(process.env.ESBUILD||'esbuild',['local.mjs','--bundle','--platform=browser',
  '--format=iife','--charset=utf8','--legal-comments=none'],{cwd,encoding:'utf8'})
writeFileSync(output,`<!doctype html>
<html lang="de"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; base-uri 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Lagerverwaltung · Ahlborn · Lokal</title>
<style>${css}</style></head>
<body class="pflege"><div id="app"></div>
<noscript>Bitte JavaScript aktivieren.</noscript>
<script>${js.replace(/<\/script/gi,'<\\/script')}</script></body></html>\n`)
