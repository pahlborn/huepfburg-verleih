import {readFileSync,writeFileSync} from 'node:fs'
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8')
writeFileSync(process.argv[2],`<!doctype html>
<html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">
<title>Disposition · Hüpfburg Haimhausen</title><style>${read('style.css')}</style></head>
<body><header class="mast"><div class="wrap"><strong><svg width="28" height="28" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"><path transform="rotate(-8 16 16)" d="M3 27V7h5v5h5V5h6v7h5V7h5v20h-9v-5a4 4 0 0 0-8 0v5Z"/></svg>Hüpfburg <span>Haimhausen</span></strong><span class="sample">DEV · Beispieldaten</span><div class="actions"><button id="help">Hilfe</button><button id="reset">Zurücksetzen</button></div></div></header>
<main class="wrap"></main><dialog aria-labelledby="heading"></dialog><template id="guide">${read('hilfe.html')}</template>
<script>'use strict';
const contract=${read('D01.json')};
${['transfer.js','cases.js','calendar.js'].map(read).join('\n')}
</script></body></html>`)
