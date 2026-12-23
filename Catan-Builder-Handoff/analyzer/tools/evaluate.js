/* Held-out evaluation on synthetic self-play. Writes docs/evaluation.json.
   usage: node analyzer/tools/evaluate.js [games=240] [trials=120] */
'use strict';
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const make=require('../tests/make-full-game'),C=require('../core/colonist'),V=require('../core/evaluate'),{randomAt}=require('../core/rng');
const MIX=['reactive-1','builder-1','expander-1'];
// Policies vary by game and seat, while the model assumes everyone is balanced. That mismatch is deliberate.
const one=(seed,trials)=>V.score(C.decode(make(seed,{policies:[0,1,2,3].map(i=>MIX[Math.floor(3*randomAt(seed,77,i))]),trade:[0,.1,.25][seed%3]}).file),{trials});
if(!isMainThread){for(const s of workerData.seeds)parentPort.postMessage({s,r:one(s,workerData.trials)})}
else{
 const N=+(process.argv[2]||240),trials=+(process.argv[3]||120),first=50000,k=Math.max(1,Math.min(8,os.availableParallelism()-2)),got=new Map(),t0=Date.now();
 Promise.all(Array.from({length:k},(_,w)=>new Promise((ok,no)=>{const seeds=Array.from({length:N},(_,j)=>first+j).filter(s=>s%k===w),t=new Worker(__filename,{workerData:{seeds,trials}});t.on('message',m=>got.set(m.s,m.r));t.on('error',no);t.on('exit',ok)}))).then(()=>{
  const all=[...got].sort((a,b)=>a[0]-b[0]),cut=first+Math.floor(N*.4),F=all.filter(([s,r])=>s<cut&&r).map(x=>x[1]),T=all.filter(([s,r])=>s>=cut&&r).map(x=>x[1]);
  const out={data:'synthetic self-play',knowledge:'player view of the active seat',fitGames:F.length,testGames:T.length,trials,seconds:Math.round((Date.now()-t0)/1000),...V.report(F,T)};fs.writeFileSync(path.join(__dirname,'../../docs/evaluation.json'),JSON.stringify(out,null,1)+'\n');
  for(const c of out.classes){console.log('\n'+c.name,'games',c.games,'unresolved',c.unresolved.toFixed(3));console.table(c.rows.map(r=>({name:r.name,brier:+r.brier.toFixed(3),ci:r.ci.map(v=>v.toFixed(3)).join('–'),vsPointsPips:r.gap.map(v=>v.toFixed(3)).join(' to '),log:+r.log.toFixed(3),first:+r.accuracy.toFixed(3)})))}console.table(out.bands.map(b=>({band:b.lo+'–'+b.hi,n:b.n,predicted:b.predicted?.toFixed(3),observed:b.observed?.toFixed(3)})));console.log(out.seconds+'s');
 });
}
