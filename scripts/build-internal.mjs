// These templates belong outside the public export. The session handler inserts
// fresh tokens and serves them only after the landlord has authenticated.
import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const root=new URL('../',import.meta.url)
const destination=new URL('dist/internal/',root)
mkdirSync(destination,{recursive:true})
const navigation=`<nav class="wrap internal-nav" aria-label="Vermietung">
  <!--HB_GUIDES-->
  <form method="post" action="/intern/logout" data-end-session data-scope="__HB_SCOPE__">
    <input type="hidden" name="csrf" value="__HB_CSRF__">
    <button class="btn" type="submit">Abmelden</button>
  </form>
</nav>`

function build(name,title,styles,entry,body){
  const script=execFileSync(process.env.ESBUILD||'esbuild',[
    entry,'--bundle','--platform=browser','--format=iife','--charset=utf8','--minify','--legal-comments=none'
  ],{cwd:fileURLToPath(root),encoding:'utf8'}).replace(/<\/script/gi,'<\\/script')
  const css=execFileSync(process.env.ESBUILD||'esbuild',['--loader=css','--minify','--charset=utf8','--legal-comments=none'],{
    input:styles.map(path=>readFileSync(new URL('dev/'+path+'.css',root),'utf8')).join('\n'),
    encoding:'utf8'
  })
  writeFileSync(new URL(name+'.html',destination),`<!doctype html>
<html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Hüpfburg Haimhausen</title>
<style>${css}
.internal-nav{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;padding-block:8px}
.internal-nav a{min-height:44px;display:inline-flex;align-items:center;color:var(--accent);font-weight:600}
.internal-nav [data-calendar]{margin-right:auto}
.internal-nav form,.internal-nav .btn{width:auto;margin:0}
</style></head>
${body}
<noscript>Bitte JavaScript aktivieren.</noscript>
<script nonce="__HB_NONCE__">${script}</script>
</body></html>\n`)
}

build('dispo','Disposition',['dispo/style','kalender/style'],'dev/kalender/app.mjs',
  `<body>${navigation}
  <header class="mast"><div class="wrap">
    <strong>Hüpfburg <span>Haimhausen</span></strong>
    <div class="actions">
      <button data-times>Übergabezeiten</button>
      <button data-lager>Lagerverwaltung</button>
      <button data-help>Hilfe</button>
    </div>
  </div></header>
  <main class="wrap" aria-live="polite">Kalender wird geladen …</main>
  <dialog aria-labelledby="heading"></dialog>`)

build('lager','Lagerverwaltung',['lager-ui/style','lager-ui/detail','lager-ui/forms','lager-ui/pflege/pflege'],
  'dev/lager-ui/pflege/internal.mjs',`<body class="pflege">
  ${navigation.replace('<!--HB_GUIDES-->','<a data-calendar href="/intern/">Zum Kalender</a><!--HB_GUIDES-->')}
  <div id="app"></div>`)
