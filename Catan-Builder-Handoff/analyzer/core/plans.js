/* Fixed-plan economics on the reference model: shared dice, censored finishes and paired differences.
   Trials are addressed by index, so batches reproduce the original unbatched run exactly. */
'use strict';
const M=require('../../src/model');
const KEYS=['pips','reached','first','gross','trades','lost','city','settle','port'];
function batch(conf,from,to){
 const r=M.run({...conf,seed:(conf.seed+Math.imul(from,0x9E3779B9))>>>0,trials:to-from});
 return {from,n:to-from,seats:r.results.map(q=>({final:q.p.stages.at(-1).total,initial:q.p.stages[0].total,...Object.fromEntries(KEYS.map(k=>[k,Array.from(q[k],v=>v*(to-from))])),hits:q.hits,earned:q.earned,done:q.completed.filter(Boolean).length}))};
}
function merge(parts,H){
 parts=parts.slice().sort((a,b)=>a.from-b.from);const N=parts.reduce((s,p)=>s+p.n,0);
 return {N,H,seats:[0,1,2,3].map(i=>{const o={initial:parts[0].seats[i].initial,final:parts[0].seats[i].final,hits:[],earned:[],done:0};
  for(const k of KEYS)o[k]=Array.from({length:H+1},(_,t)=>parts.reduce((s,p)=>s+p.seats[i][k][t],0)/N);
  for(const p of parts){for(const v of p.seats[i].hits)o.hits.push(v);for(const v of p.seats[i].earned)o.earned.push(v);o.done+=p.seats[i].done}
  o.done/=N;o.cards=[0];for(let t=1;t<=H;t++)o.cards.push(o.cards[t-1]+o.pips[t-1]/36);return o})};
}
const q=(cdf,p,t)=>{const i=cdf.findIndex(v=>v+1e-9>=p);return i<0||i>t?null:i};
// Readout at a chosen horizon within the run. Quantiles past it are null, never the horizon itself.
function at(out,t){return out.seats.map(s=>({initial:s.initial,final:s.final,expected:s.cards[t],gross:s.gross[t],pips:s.pips[t],reached:s.reached[t],first:s.first[t],fast:q(s.reached,.1,t),median:q(s.reached,.5,t),slow:q(s.reached,.9,t),restricted:s.reached.slice(0,t).reduce((a,v)=>a+1-v,0),swaps:s.trades[t],discards:s.lost[t],medianCity:q(s.city,.5,t),medianPort:q(s.port,.5,t)}))}
const noWinner=(out,t)=>1-out.seats.reduce((s,v)=>s+v.first[t],0);
function delta(a,b,i,H){const cap=v=>v.map(x=>Math.min(x,H)),first=o=>o.seats[i].hits.map((h,j)=>h<=H&&o.seats.every((s,k)=>k===i||s.hits[j]>h)?1:0);
 return {cards:M.paired(b.seats[i].earned,a.seats[i].earned),time:M.paired(cap(a.seats[i].hits),cap(b.seats[i].hits)),first:M.paired(first(b),first(a))}}
const EXAMPLE=require('../../src/example.json');
function run(conf,size=1000){const parts=[];for(let f=0;f<conf.trials;f+=size)parts.push(batch(conf,f,Math.min(conf.trials,f+size)));return merge(parts,conf.rolls)}
module.exports={batch,merge,at,noWinner,delta,run,EXAMPLE};
