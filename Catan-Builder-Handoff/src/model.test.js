'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const m=require('./model'),example=require('./example.json');
const config=()=>structuredClone(example);
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} differs from ${b} by at least ${tol}`);
test('The 36 equiprobable outcomes give the two-dice distribution',()=>{
 const counts=Array(13).fill(0);
 for(let i=0;i<36;i++)counts[m.dice((i+.5)/36)]++;
 assert.deepEqual(counts.slice(2),[1,2,3,4,5,6,5,4,3,2,1]);
 assert.equal(m.sum(counts),36);
});
test('Coordinate graph, coastal pairs, example access roads and spacing',()=>{
 const {nodes,edges,hexes,pairs}=m.map;
 assert.deepEqual([hexes.length,nodes.length,edges.length],[19,54,72]);
 assert.equal(new Set(pairs.flat()).size,18);
 for(const [a,b] of pairs)assert.ok(nodes[a-1].near.includes(b));
 const prep=m.prepare(config());assert.deepEqual(prep.warnings,[]);
 assert.deepEqual(prep.players.map(p=>p.stages[0].total),[23,22,19,16]);
 assert.deepEqual(prep.players.map(p=>p.stages.at(-1).total),[53,51,46,38]);
 assert.deepEqual(prep.players[0].hand,[0,0,1,2,0]);
 assert.deepEqual(prep.players[0].stages[0].p,[0,0,13,6,4]);
 assert.equal(prep.players[0].stages.at(-1).k[2],2);
 const paths=[[10,15,11],[40,44,39],[13,9,5],[42,47,51],[29,23,17],[20,25,19],[41,46,50],[32,37,31]];
 const occupied=paths.flatMap(([x,,y])=>[x,y]);
 for(const [x,v,y] of paths){
  assert.ok(nodes[x-1].near.includes(v)&&nodes[v-1].near.includes(y));
  assert.ok(!occupied.includes(v));
 }
 for(const x of occupied)assert.ok(nodes[x-1].near.every(j=>!occupied.includes(j)));
});
test('Pip rates, variance and correlated production',()=>{
 const b=m.board(example);
 const same=m.stage([m.location('6B,6L',b)],true),split=m.stage([m.location('6B,8L',b)],true);
 assert.equal(same.total,10);assert.equal(split.total,10);
 close(same.hit,5/36);close(split.hit,10/36);assert.ok(same.variance>split.variance);
 const city=m.stage([{...m.location('6B,6L@3',b),city:true},m.location('9O@L',b)],true);
 assert.deepEqual(city.p,[10,10,0,0,4]);assert.deepEqual(city.k,[2,3,3,3,3]);
});
test('Fractional throughput keeps direct cards, then converts surplus',()=>{
 const four=[4,4,4,4,4],wood=[2,4,4,4,4],p=[8,2,0,0,0];
 close(m.throughput(p,four,m.recipes.road),3.2);
 close(m.throughput(p,wood,m.recipes.road),4);
 close(m.throughput([0,0,0,2,3],wood,m.recipes.city),1);
 close(m.throughput([0,0,0,0,0],four,m.recipes.city),0);
 const rnd=m.random(42);
 for(let i=0;i<500;i++){
  const p=m.zero().map(()=>Math.floor(rnd()*12)),goal=Object.values(m.recipes)[i%5];
  const q=m.throughput(p,wood,goal);
  assert.ok(q*m.sum(goal)<=m.sum(p)+1e-6);
  assert.ok(q+1e-8>=m.throughput(p,four,goal));
 }
});
test('Exact trades match direct search and preserve whole cards',()=>{
 function brute(h,c,k){
  if(h.every((n,i)=>n>=c[i]))return true;
  const need=h.findIndex((n,i)=>n<c[i]);
  for(let i=0;i<5;i++)if(h[i]-c[i]>=k[i]){
   const x=h.slice();x[i]-=k[i];x[need]++;
   if(brute(x,c,k))return true;
  }
  return false;
 }
 const rng=m.random(777);
 for(let n=0;n<2000;n++){
  const h=m.zero().map(()=>Math.floor(7*rng())),k=m.zero().map(()=>2+Math.floor(3*rng())),cost=Object.values(m.recipes)[n%5];
  const can=brute(h,cost,k);assert.equal(m.canPay(h,cost,k),can);
  const x=h.slice();
  assert.equal(m.buy(x,{cost,k,p:m.zero()},{reserve:null}),can);assert.ok(x.every(v=>Number.isInteger(v)&&v>=0));
  if(!can)assert.deepEqual(x,h);
 }
 assert.equal(m.canPay([1,1,0,0,0],m.recipes.road,[4,4,4,4,4]),true);
 assert.equal(m.canPay([4,0,0,0,0],m.recipes.road,[4,4,4,4,4]),false);
});
test('Sevens, card protection and a mutually useful trade',()=>{
 const f={reserve:m.recipes.road,cost:m.recipes.road,k:[4,4,4,4,4],p:[5,0,0,1,0]};
 let x=[3,1,1,3,1];assert.equal(m.discard(x,f),4);assert.equal(m.sum(x),5);assert.ok(x[0]&&x[1]);
 assert.equal(m.discard([7,0,0,0,0],f),0);
 x=[0,0,0,0,4];m.protect(x,f);assert.deepEqual(x,[0,1,0,0,0]);
 const seats=[[2,0,0,0,0],[0,2,0,0,0],m.zero(),m.zero()].map(h=>({h,trades:0,j:0}));
 const plans=seats.map(()=>({stages:[f]}));
 assert.ok(m.swap(0,seats,plans));assert.deepEqual(seats[0].h,m.recipes.road);assert.deepEqual(seats[1].h,m.recipes.road);
 assert.ok(!m.swap(2,seats,plans));
});
test('A city starts paying the roll after its purchase, on the proper seat',()=>{
 const cfg=config();cfg.trials=5;cfg.rolls=6;
 for(const p of cfg.players){p.start='6L 8W';p.hand='WWOOO';p.plan='1'}
 const rs=m.run(cfg).results;
 for(const [i,r] of rs.entries()){
  assert.equal(m.quantile(r.city),i+1);
  close(r.cards[6],(10*(i+1)+15*(5-i))/36);
  close(r.pips[i],10);close(r.pips[i+1],15);
 }
});
test('Eight-roll road readiness agrees with two closed forms',()=>{
 const cfg=config();cfg.trials=30000;cfg.rolls=8;cfg.discards=false;cfg.protect=false;
 for(const paired of [true,false]){
  for(const p of cfg.players){p.start=paired?'6L 6B':'6L 8B';p.hand='-';p.plan='R'}
  // A 4:1 conversion would allow five same-type hits. Disable conversions for this pure waiting-time check.
  let ready=0;
  for(let it=0;it<cfg.trials;it++){
   const rand=m.random((cfg.seed+Math.imul(it,0x9E3779B9))|0);let wood=false,brick=false;
   for(let j=0;j<8;j++){const d=m.dice(rand());rand();wood||=d===6;brick||=d===(paired?6:8)}
   ready+=wood&&brick?1:0;
  }
  const exact=paired?1-(31/36)**8:1-2*(31/36)**8+(26/36)**8;
  close(ready/cfg.trials,exact,.01);
  if(paired)close(m.run(cfg).results[3].finish[8],exact,.01);
 }
});
test('No builds means constant rates, shared rolls and censoring',()=>{
 const cfg=config();cfg.trials=1300;
 for(const p of cfg.players){p.start='6B,5O 3S,8L';p.plan=''}
 const rs=m.run(cfg).results;
 for(const r of rs){close(r.cards[100],1600/36);assert.deepEqual(r.observed,rs[0].observed);assert.equal(m.quantile(r.reached),-1);assert.equal(r.first[100],0)}
});
test('A counterfactual keeps opponents identical when player trades are off',()=>{
 const cfg=config();cfg.trials=1000;
 const a=m.run(cfg);cfg.players[0].plan='A12';const b=m.run(cfg);
 for(let i=1;i<4;i++){assert.deepEqual(a.results[i].earned,b.results[i].earned);assert.deepEqual(a.results[i].hits,b.results[i].hits)}
 assert.ok(m.paired(a.results[0].earned,b.results[0].earned).mean>0);
 for(let t=0;t<=100;t++){
  assert.ok(m.sum(a.results.map(r=>r.first[t]))<=1+1e-8);
  for(const r of a.results)assert.equal(m.sum(r.counts.map(k=>k[t])),cfg.trials);
 }
 for(const r of a.results)close(r.cards[100],m.sum(r.earned)/cfg.trials);
});
test('Replay audit uses positions at each roll and handles a changed rate',()=>{
 const cfg=config();cfg.players[0].start='6B 8L';cfg.players[0].plan='1';
 const log=m.audit(cfg,'6 7 8\n1 0 0 0 | 6 8 7');
 assert.equal(log.n,6);assert.equal(log.rows[0].got,5);close(log.rows[0].expected,75/36);
 assert.deepEqual(log.rows[0].actual,[2,3,0,0,0]);assert.throws(()=>m.audit(cfg,'13'));
 assert.throws(()=>m.audit(cfg,'1 0 0 0 | 6\n0 0 0 0 | 8'));
});
test('Reject bad plans, and allow later snapshots and repeated resource types',()=>{
 const cfg=config();cfg.players[0].plan='11';assert.throws(()=>m.prepare(cfg));
 cfg.players[0].start='*10 40 11';cfg.players[0].plan='2';cfg.players[0].hand='LLBO';
 const p=m.prepare(cfg).players[0];assert.equal(p.stages[0].points,4);assert.equal(p.stages.at(-1).points,5);assert.deepEqual(p.hand,[2,1,0,0,1]);
});

