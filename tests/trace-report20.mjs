// Display timings from synthetic browser probes. Internal DB timer is not observed.
// Gate = wall time surrounding SELECT FOR UPDATE, including scheduler + transport.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
for(const file of process.argv.slice(2)){
  const all=readFileSync(file,'utf8').trim().split('\n').map(s=>JSON.parse(s))
  const commands=all.filter(r=>r.kind==='command')
  const rejected=commands.filter(r=>r.http!==200)
  const errors=commands.filter(r=>r.connectError || r.workerError || !r.finished ||
    r.sqlError && r.sqlError!=='ER_DUP_ENTRY' || r.http===500 || r.failed==='STORAGE')
  const waits=commands.filter(r=>r.acquired).map(r=>r.acquired-r.wait).sort((a,b)=>a-b)
  const latencies=commands.map(r=>r.end-r.start).sort((a,b)=>a-b)
  const p95=list=>list[Math.ceil(.95*list.length)-1]
  const starts=all.filter(r=>r.kind==='start')
  const cpuSeconds=starts.map(s=>Math.max(...all.filter(r=>r.pid===s.pid)
    .map(r=>r.userCPUTime+r.systemCPUTime))/1e6).reduce((a,b)=>a+b,0)
  const summary={node:starts[0].node,processes:starts.length,commands:commands.length,
    wallSeconds:(Math.max(...all.map(r=>r.end??r.epoch))-all[0].epoch)/1000,
    commits:commands.filter(r=>r.commit).length,rollbacks:commands.filter(r=>r.rollback).length,
    httpErrors:rejected.map(r=>[r.http,r.action,r.failed]),unexpected:errors.length,
    gateMs:[p95(waits),waits.at(-1)],responseMs:[p95(latencies),latencies.at(-1)],
    peakRSSKiB:Math.max(...all.map(r=>r.maxRSS)),cpuSeconds,
    maxLagMs:Math.max(...all.map(r=>r.lagMs)),minAvailableKiB:Math.min(...all.map(r=>r.availKiB))}
  console.log(file,JSON.stringify(summary))
  const slow=commands.find(r=>r.end-r.start===latencies.at(-1))
  console.log('longest',JSON.stringify({n:slow.n,action:slow.action,sql:slow.sqlCount,
    gate:slow.acquired-slow.wait,worker:slow.workerDone-slow.worker,start:slow.start,
    commit:slow.commit,end:slow.end,http:slow.http,finished:slow.finished}))
  const writes=commands.filter(r=>['plan','confirm'].includes(r.action) && !r.preview && r.commit)
  for(const w of writes){
    const read=commands.find(r=>r.pid===w.pid && r.reference===w.reference &&
      r.action==='read' && r.start>=w.commit)
    if(w.reference===4)console.log(w.action,JSON.stringify({model:w.model,delivery:w.delivery,
      version:w.version,commitToReadStartMs:read?.start-w.commit,readMs:read?.end-read?.start,
      result:read?.status,versionRead:read?.version,gateMs:read?.acquired-read?.wait}))
    assert.equal(read?.version,w.version)
    assert.equal(read?.status,w.status)
    assert.ok(read.commit && read.http===200)
  }
  assert.equal(errors.length,0)
  for(const r of commands){
    assert.ok(r.beginTransactionActive && r.acquired && r.finished)
    assert.ok((r.commit && !r.commitActive && !r.rollback) || (r.rollback && !r.rollbackActive && !r.commit))
  }
  assert.equal(writes.length,12,'Expected six plans and confirmations')
  assert.deepEqual(rejected.map(r=>[r.http,r.action,r.failed]),
    Array.from({length:3},()=>[409,'check','INVALID']))
  assert.equal(summary.commits,214)
  assert.equal(summary.rollbacks,9)
}
