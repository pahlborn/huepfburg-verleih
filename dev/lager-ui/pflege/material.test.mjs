import test from 'node:test'
import assert from 'node:assert/strict'
import {materialView} from './material.mjs'

test('Materialstatus und Verlauf gehören zur stabilen Artikel- und Stück-ID',()=>{
  const data={locations:[{articleId:'a',part:'p',site:'Halle',place:'Fach 1'}],material:[
    {id:'a',part:'p',location:'Beim Kunden',state:'Ausgegeben',at:0,actor:'Team',history:[{action:'issue',at:0,actor:'Team',reason:'<Hinweis>'}]},
    {id:'a',part:'q',location:'Lager',state:'Freigegeben',at:0,actor:'Andere',history:[]}]}
  const html=materialView(data,'a','p')
  for(const s of ['Beim Kunden','Ausgegeben','Halle · Fach 1','Team','&lt;Hinweis&gt;']) assert.ok(html.includes(s))
  assert.ok(!html.includes('Freigegeben'))
  assert.ok(!html.includes('<Hinweis>'))
  const other=materialView(data,'a','q')
  assert.ok(other.includes('Freigegeben'))
  assert.ok(other.includes('Nicht zugeordnet'))
  const unknown=materialView(data,'a','missing')
  assert.ok(unknown.includes('Nicht bekannt'))
  assert.ok(unknown.includes('Kein Verlauf vorhanden.'))
})

test('Beanstandung und korrigierter Schritt sind unterscheidbar',()=>{
  const data={locations:[],material:[{id:'a',part:'p',history:[
    {action:'check',passed:false,at:0,actor:'Prüfung'},
    {action:'correct',step:'issue',at:0,actor:'Prüfung'}]}]}
  const html=materialView(data,'a','p')
  assert.ok(html.includes('Beanstandet'))
  assert.ok(html.includes('Korrektur: Ausgegeben'))
})
