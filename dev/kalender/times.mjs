import {request} from './http.mjs'
import {esc} from './common.mjs'
import {errorText} from './texte.mjs'

const options={pickup:'Selbstabholung',back:'Rückgabe am Lager',delivery:'Lieferung',collection:'Abholung beim Kunden'}
export async function times({show,error}){
  const d=show('Übergabezeiten','<p>Zeiten werden geladen …</p>')
  const title=d.querySelector('h2')
  let data
  try{
    const res=await request('/api/zeiten')
    if(!res.ok)throw Error()
    data=await res.json()
  }catch{if(title.isConnected)error(errorText('NETWORK'));return}
  if(!title.isConnected||!d.open)return
  show('Übergabezeiten',`<form class="stack">
    <p>Diese Zeiten stehen im Kundenformular zur Auswahl. Sie geben keine Verfügbarkeit vor. Ohne Eintrag können Kunden eigene Zeiten vorschlagen.</p>
    <p class="muted">Trenne mehrere Uhrzeiten mit Kommas. Für Fahrten zum Kunden gib jeweils den Beginn des zweistündigen Fensters ein.</p>
    ${Object.entries(options).map(([k,label])=>`<label>${label} · ${['pickup','back'].includes(k)?'Uhrzeit':'Fensterbeginn'}
      <input autocomplete="off" name="${k}" value="${esc(data.times[k].join(', '))}" placeholder="HH:mm"></label>`).join('')}
    ${data.windows?`<fieldset><legend>Verbindliche Zeitfenster im Reservierungsdialog</legend>
      <p>Mehrere Zeitfenster mit Komma trennen. Ohne Angebot bleibt die Freigabe gesperrt.</p>
      ${['pickup','back'].map(k=>`<label>${options[k]}<input name="${k}Windows" value="${esc(data.windows[k].join(', '))}" placeholder="HH:mm-HH:mm"></label>`).join('')}</fieldset>`:''}
    <div role="status"></div><button class="primary">Zeiten speichern</button></form>`)
  const f=d.querySelector('form')
  f.oninput=()=>{f.querySelector('[role=status]').textContent='';d.querySelector('#feedback').textContent=''}
  f.onsubmit=async e=>{
    e.preventDefault()
    const times={}
    for(const k in options){
      const input=f.elements[k]
      const a=input.value.trim()?input.value.split(',').map(t=>t.trim()):[]
      if(a.length>48||a.some(t=>!/^([01]\d|2[0-3]):[0-5]\d$/.test(t))){
        error('Bitte bis zu 48 Uhrzeiten im Format HH:mm eingeben.');input.focus();return
      }
      times[k]=a
    }
    const windows=data.windows&&Object.fromEntries(['pickup','back'].map(k=>[k,
      f.elements[k+'Windows'].value.split(',').map(t=>t.trim()).filter(Boolean)]))
    f.inert=true
    try{
      const response=await request('/api/zeiten',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({version:data.version,times,windows})})
      const result=await response.json()
      if(!f.isConnected)return
      if(result.code==='INVALID')return error('Bitte Zeitfenster im Format HH:mm-HH:mm mit aufsteigenden Zeiten eingeben.')
      if(!response.ok)return error(result.code==='VERSION'?'Die Zeiten wurden inzwischen geändert. Schließe das Fenster und öffne es erneut.':errorText(result.code))
      data=result
      for(const k in options)f.elements[k].value=data.times[k].join(', ')
      f.querySelector('[role=status]').textContent='Gespeichert. Neu geöffnete Kundenformulare zeigen diese Zeiten.'
    }catch{if(f.isConnected)error('Speicherung ungewiss. Öffne die Zeiten erneut und prüfe den Stand.')}
    finally{f.inert=false}
  }
}
