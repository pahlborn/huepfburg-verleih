import {layout,foreign} from '../lager-journal/schema.mjs'

export async function verifyLag(c,expected=layout) {
  const [columns]=await c.query(`SELECT t.TABLE_NAME AS tbl,t.ENGINE AS engine,c.COLUMN_NAME AS col,
    c.COLUMN_TYPE AS typ,c.IS_NULLABLE AS nullable FROM information_schema.TABLES t
    JOIN information_schema.COLUMNS c USING(TABLE_SCHEMA,TABLE_NAME)
    WHERE t.TABLE_SCHEMA=DATABASE() ORDER BY c.ORDINAL_POSITION`)
  const [keys]=await c.query(`SELECT TABLE_NAME AS tbl,INDEX_NAME AS idx,COLUMN_NAME AS col,NON_UNIQUE AS n,SUB_PART AS prefix_len
    FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() ORDER BY SEQ_IN_INDEX`)
  const [refs]=await c.query(`SELECT k.TABLE_NAME AS tbl,k.CONSTRAINT_NAME AS fk,k.COLUMN_NAME AS col,
    k.REFERENCED_TABLE_NAME AS target,k.REFERENCED_COLUMN_NAME AS dest,r.DELETE_RULE AS del,r.UPDATE_RULE AS upd
    FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r
    USING(CONSTRAINT_SCHEMA,CONSTRAINT_NAME,TABLE_NAME) WHERE k.TABLE_SCHEMA=DATABASE() ORDER BY k.ORDINAL_POSITION`)
  const [[{version}]]=await c.query('SELECT VERSION() AS version')
  const maria=/mariadb/i.test(version)
  const [checks]=await c.query(`SELECT t.TABLE_NAME AS tbl,c.CHECK_CLAUSE AS expr,
    ${maria?"'YES'":"t.ENFORCED"} AS enforced
    FROM information_schema.TABLE_CONSTRAINTS t JOIN information_schema.CHECK_CONSTRAINTS c
    ON t.CONSTRAINT_SCHEMA=c.CONSTRAINT_SCHEMA AND t.CONSTRAINT_NAME=c.CONSTRAINT_NAME
    ${maria?'AND t.TABLE_NAME=c.TABLE_NAME':''}
    WHERE t.TABLE_SCHEMA=DATABASE() AND t.CONSTRAINT_TYPE='CHECK'`)
  // These rules contain only individual comparisons, IN lists and a single OR.
  const norm=s=>s.replaceAll('`','').replaceAll("_utf8mb4","").replaceAll("\\'","'")
    .replace(/'[^']*'|[^']+/g,x=>x.startsWith("'")?x:x.toLowerCase().replace(/[\s()]/g,''))
  const signatures=rules=>JSON.stringify(rules.map(norm).sort())
  for(const [table,{fields,pk,relations,unique,checks:rules}] of Object.entries(expected)) {
    const rows=columns.filter(r=>r.tbl===table)
    const indexes=keys.filter(r=>r.tbl===table&&!Number(r.n))
    const fks=refs.filter(r=>r.tbl===table)
    const valid=Object.entries(fields).every(([name,{type,nullable}],i)=>{
      const r=rows[i]
      return r?.engine==='InnoDB'&&r.col===name&&r.typ.toUpperCase().replace('BIGINT(20)','BIGINT')===type&&
        r.nullable===(nullable?'YES':'NO')
    })
    const uniques=[...new Set(indexes.map(i=>i.idx))].map(idx=>indexes.filter(i=>i.idx===idx).map(i=>i.col).join())
    const links=[...new Set(fks.map(i=>i.fk))].map(fk=>{
      const group=fks.filter(r=>r.fk===fk)
      return [group.map(r=>r.col).join(),group[0].target,group.map(r=>r.dest).join()].join('|')
    })
    if(!valid||rows.length!==Object.keys(fields).length||indexes.some(i=>i.prefix_len)||
      indexes.filter(i=>i.idx==='PRIMARY').map(i=>i.col).join()!==pk||
      uniques.sort().join('|')!==[pk,...unique].sort().join('|')||
      fks.some(r=>![r.del,r.upd].every(v=>['RESTRICT','NO ACTION'].includes(v)))||
      links.sort().join(';')!==relations.map(s=>foreign(s).join('|')).sort().join(';')||
      checks.some(r=>r.tbl===table&&r.enforced!=='YES')||
      signatures(checks.filter(r=>r.tbl===table).map(r=>r.expr))!==signatures(rules)) throw Error('Schema abweichend: '+table)
  }
}
