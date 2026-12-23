'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {pool}=require('../core/node-pool'),Z=require('../core/sim'),D=require('../core/decide'),C=require('../core/colonist'),P=require('../core/plans'),{serve}=require('../core/jobs');
const g=C.decode(JSON.parse(fs.readFileSync(path.join(__dirname,'../../fixtures/illustrative-history.json'),'utf8'))),n=g.events.findIndex(e=>e.kind==='city'),base=D.base(g,n,0,'player'),man={trials:60,horizonRolls:50,alternatives:[{type:'priority',goal:'city'}]};
test('Worker counts do not change a result, repeats come from cache and plans match the reference',async()=>{
 const a=pool(1),b=pool(3);try{const x=await a.start('sim',base,man).promise,y=await b.start('sim',base,man).promise;assert.equal(JSON.stringify(x),JSON.stringify(y));assert.equal(JSON.stringify(x),JSON.stringify(Z.run(base,man)));const c=b.start('sim',base,{...man,runId:'other'});assert.ok(c.cached);assert.equal(await c.promise,y);assert.ok(!b.start('sim',base,{...man,seed:138}).cached);
  const conf={...structuredClone(P.EXAMPLE),trials:3000,rolls:60},p=await b.start('plans',null,conf).promise,q=P.run(conf);assert.ok(Math.abs(p.seats[0].cards[60]-q.seats[0].cards[60])<1e-9);assert.deepEqual(p.seats[1].hits,q.seats[1].hits)}finally{await a.close();await b.close()}
});
// The full run would take minutes, so these generous limits still prove that work is reported early and really stops.
// The strict targets are measured by tools/bench.js and tests/browser.js.
test('Progress arrives long before the end, cancel frees the workers and late messages are dropped',async()=>{
 const r=pool(2);try{const t0=Date.now();let first=0,after=0,cancelled=false;const run=r.start('sim',base,{...man,trials:100000,horizonRolls:120},{onProgress:()=>{first=first||Date.now()-t0;if(cancelled)after++}});run.promise.catch(()=>{});while(!first&&Date.now()-t0<15000)await new Promise(f=>setTimeout(f,20));assert.ok(first>0,'no progress in 15 s');
  const c0=Date.now();cancelled=true;r.cancel(run.id);await assert.rejects(run.promise,e=>e.cancelled);assert.ok(Date.now()-c0<250);const t1=Date.now();await r.start('sim',base,{...man,trials:4}).promise;assert.ok(Date.now()-t1<15000,'workers free in '+(Date.now()-t1));assert.equal(after,0)}finally{await r.close()}
});
test('The protocol reports errors with the run and revision, and answers inspect',async()=>{
 const out=[];const rx=serve(m=>out.push(m),f=>f());rx({type:'start',job:'sim',runId:'a',revision:3,base,manifest:{trials:-1},from:0,to:1});assert.deepEqual([out[0].type,out[0].runId,out[0].revision,out[0].field],['error','a',3,'trials']);rx({type:'inspect',runId:'b',revision:3});assert.equal(out[1].engine,Z.ENGINE);
 rx({type:'start',job:'sim',runId:'c',revision:4,base,manifest:{...man,trials:3},from:0,to:3});assert.equal(out.at(-1).type,'result');
});
