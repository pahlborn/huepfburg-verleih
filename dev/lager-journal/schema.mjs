// Shared SQL layout for the local reference store and InnoDB.
// No user-controlled identifiers. Composite identities fit the 3072 byte key limit.
const id='VARBINARY(1024)',code='VARBINARY(32)',day='CHAR(10)',num='BIGINT'
export const layout={}
function define(name,columns,pk,relations=[],unique=[],checks=[]) {
  const fields=Object.fromEntries(columns.split(/\s+/).map(item=>{
    const [key,type='n']=item.split(':')
    return [key,{type:({i:id,c:code,d:day,t:'TEXT',n:num})[type.replace('?','')],nullable:type.endsWith('?')}]
  }))
  layout['lag_'+name]={fields,pk,relations,unique,checks}
}
const article='article>article',master='article,on_day>master',part='article,part>part'
define('article','article:i created_idx','article',[],['created_idx'])
define('part','part:i article:i origin:i?','part',[article,'article,origin>part:article,part'],['article,part'])
define('master',`article:i on_day:d number_id:i label:t category:t unit_name:t tracking:c exchange_name:t?
  rent:n? deposit:n? target_qty:n? minimum_qty:n? known policy:c rule_days:n? months_n:n? uses_n:n? counter:c?
  fixed_cycle:n? allowed:n? custom_notice bulk_due:d? barcode:t? manufacturer:t? article_note:t?`,'article,on_day',[article],['on_day,number_id'],["tracking IN ('single','bulk')"])
define('override','article:i on_day:d target_id:i field_id:c','article,on_day,target_id,field_id',[article])
define('reminder','article:i on_day:d idx days_n','article,on_day,idx',[master])
define('stock',`article:i on_day:d part:i idx qty bought:d inventory:i? condition_id:c planned_end:d? needs_check:n?
  last_day:d? result_id:c? due_day:d? used_n:n?`,'article,on_day,part',[master,part],['on_day,inventory'],['qty>=0','inventory IS NULL OR qty<=1',"condition_id IN ('ready','defect','repair','lost','retired')"])
define('place','article:i on_day:d part:i idx site:t place_name:t qty','article,on_day,part,idx',['article,on_day,part>stock'],[],['qty>0'])
define('expected','article:i on_day:d id:i qty reported:d arrival:d','article,on_day,id',[master],[],['qty>=0'])
define('movement','id:i article:i part:i on_day:d kind:c qty reason:t document_ref:t? movement_note:t?','id',[part,'id>events'],[],['qty<>0'])
define('inspection','id:i article:i part:i? on_day:d result_id:c due_day:d?','id',[article,part,'id>events'])
define('product','model:c rev','model,rev')
define('set','offer:c edition','offer,edition')
for(const [target,key] of [['set','edition'],['product','rev']]){
  const code=target==='set'?'offer':'model'
  define(target+'_use','article:i on_day:d '+code+':c '+key+' qty description:t compatible',
    'article,on_day,'+code,[master,code+','+key+'>'+target],[],['qty>0','compatible IN (0,1)'])
}
define('role','purpose:c','purpose')
define('component','model:c rev purpose:c offer:c? edition:n? qty','model,rev,purpose',
  ['model,rev>product','purpose>role','offer,edition>set'],[],['qty>0','(offer IS NULL)=(edition IS NULL)'])
define('links','on_day:d','on_day')
define('assignment','on_day:d purpose:c article:i','on_day,purpose',['on_day>links','purpose>role',article],['on_day,article','on_day,purpose,article'])
define('equipment','on_day:d model:c rev slot_id:c purpose:c article:i part:i','on_day,model,rev,slot_id',
  ['model,rev,purpose>component','on_day,purpose,article>assignment',part],['on_day,model,rev,part'])
define('reservation','ref:i model:c rev start_ms end_ms enabled','ref',['ref>dis_orders','model,rev>product'],[],['end_ms>start_ms','enabled IN (0,1)'])
define('line','ref:i part:i article:i idx held issued returned checked cleared issued_ms:n? returned_ms:n? packed_ms:n? packed_by:t? failed_ms:n? material_ms:n? material_actor:t? usage_id:t? release_seq:n?','ref,part',
  ['ref>reservation',part],['ref,idx'],['held>0','held>=issued','issued>=returned','returned>=checked','checked>=cleared','cleared>=0'])

export function foreign(spec) {
  const [cols,target]=spec.split('>')
  const [name,keys=cols]=target.split(':')
  return [cols,['events','dis_orders'].includes(name)?name:'lag_'+name,keys]
}
export function ddl(mysql) {
  return Object.entries(layout).map(([name,{fields,pk,relations,unique,checks}])=>{
    const clauses=Object.entries(fields).map(([key,{type,nullable}])=>key+' '+(!mysql&&type.startsWith('VARBINARY')?'TEXT':type)+(nullable?'':' NOT NULL'))
    clauses.push('PRIMARY KEY('+pk+')',...unique.map(key=>'UNIQUE('+key+')'))
    for(const spec of relations) {
      const [cols,target,keys]=foreign(spec)
      clauses.push('FOREIGN KEY('+cols+') REFERENCES '+target+'('+keys+')')
    }
    for(const check of checks) clauses.push('CHECK('+check+')')
    if(mysql && name==='lag_reservation') clauses.push('INDEX span_idx(enabled,start_ms,end_ms)')
    if(mysql && name==='lag_line') clauses.push('INDEX usage_idx(part,ref)')
    return 'CREATE TABLE IF NOT EXISTS '+name+' ('+clauses.join(',\n')+')'+
      (mysql?' ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin':'')
  })
}

// Approved product definitions only. No article, inventory or assignment defaults.
export function definitions() {
  const product=[],component=[]
  for(const model of ['M','P','C']) {
    product.push([model,3])
    for(const role of [model,'bag','fan']) component.push([model,3,role,null,null,1])
    for(const [role,qty] of [['mat',model==='M'?5:6],['vest',2],['wind',1],['noise',1]])
      component.push([model,3,role,role==='noise'?'noise':'S1',1,qty])
  }
  return {lag_product:product,lag_set:[['S1',1],['S2',1],['noise',1]],
    lag_role:['M','P','C','bag','fan','mat','vest','wind','noise'].map(id=>[id]),lag_component:component}
}
export const insert=(table,row)=>'INSERT INTO '+table+' VALUES ('+row.map(()=>'?').join(',')+')'
export function initLocal(db) {
  if(db.dialect==='innodb') return
  if(db.prepare("SELECT 1 FROM sqlite_schema WHERE name='lag_article'").get()) {
    for(const table of ['lag_master','lag_movement','lag_line']){
      const names=db.prepare('PRAGMA table_info('+table+')').all().map(row=>row.name)
      if(names.join()!==Object.keys(layout[table].fields).join()) throw Error('Lager zuerst offline für MS1/MS2 migrieren.')
    }
    return
  }
  db.exec('SAVEPOINT install_lag')
  try {
    if(db.prepare('SELECT 1 FROM events LIMIT 1').get()) throw Error('Altbestand zuerst offline übernehmen.')
    db.exec('CREATE TABLE IF NOT EXISTS dis_orders(ref TEXT PRIMARY KEY,body TEXT NOT NULL)')
    for(const sql of ddl(false)) db.exec(sql)
    for(const [name,rows] of Object.entries(definitions()))
      for(const row of rows) db.prepare(insert(name,row)).run(...row)
    db.exec('RELEASE install_lag')
  } catch(e) {db.exec('ROLLBACK TO install_lag; RELEASE install_lag');throw e}
}
