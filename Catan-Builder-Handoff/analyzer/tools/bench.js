/* Timings against the engineering targets. Writes docs/benchmark.json. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{performance}=require('node:perf_hooks');
const make=require('../tests/make-full-game'),Pj=require('../core/project'),{Timeline}=require('../core/replay'),L=require('../core/ledger'),D=require('../core/decide'),{pool}=require('../core/node-pool');
const ms=f=>{const t=performance.now();const r=f();return [performance.now()-t,r]};
(async()=>{
 const f=make(21).file;f.data.pad=[];let text=JSON.stringify(f);while(text.length<2*1024*1024){f.data.pad.push(Object.fromEntries(Array.from({length:60},(_,i)=>['k'+i,i])));if(f.data.pad.length%50===0)text=JSON.stringify(f)}
 const [open,p]=ms(()=>Pj.open(text)),g=Pj.game(p),t=new Timeline(g),[ledger]=ms(()=>L.build(t));t.at(t.length);const seeks=[];for(let k=0;k<2000;k++)seeks.push(ms(()=>t.at((k*7919)%t.length))[0]);seeks.sort((a,b)=>a-b);
 const n=g.events.findIndex((e,k)=>k>60&&e.kind==='city'),h=D.historical(g,n),b=D.base(g,n,h.actor,'player'),r=pool(),man={observer:h.actor,horizonRolls:100,baseline:{type:'action',actions:h.actions},alternatives:[{type:'action',actions:[{t:'end'}]}]};
 await r.start('sim',b,{...man,trials:16}).promise;let first=0;const run=async trials=>{const t0=performance.now();first=0;await r.start('sim',b,{...man,trials,seed:trials},{onProgress:()=>first=first||performance.now()-t0}).promise;return performance.now()-t0};const k1=await run(1000),k10=await run(10000),progress=first;
 const c=r.start('sim',b,{...man,trials:50000,seed:3});await new Promise(f=>setTimeout(f,300));const t0=performance.now();r.cancel(c.id);await c.promise.catch(()=>{});await r.start('sim',b,{...man,trials:1,seed:8}).promise;const cancel=performance.now()-t0;await r.close();
 const out={machine:os.cpus()[0].model,node:process.version,workers:r.workers.length,archiveMiB:+(text.length/1048576).toFixed(2),openMs:Math.round(open),ledgerMs:Math.round(ledger),seekP95Ms:+seeks[Math.floor(.95*seeks.length)].toFixed(3),trials1000x2BranchesMs:Math.round(k1),trials10000x2BranchesMs:Math.round(k10),firstProgressMs:Math.round(progress),cancelToIdleMs:Math.round(cancel)};
 fs.writeFileSync(path.join(__dirname,'../../docs/benchmark.json'),JSON.stringify(out,null,1)+'\n');console.table(out);
})();
