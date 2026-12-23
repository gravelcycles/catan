/* Exact income, recipe capacity, affordability and distributions. No sampling here. */
'use strict';
const M=require('../../src/model'),X=require('./rules');
const {zero,sum}=X;
const GOALS={road:M.recipes.road,settlement:M.recipes.site,expansion:M.recipes.expand,city:M.recipes.city,development:M.recipes.dev,'city + 2 dev':[0,0,2,4,5]};
const W=Array.from({length:13},(_,d)=>d<2?0:(6-Math.abs(7-d))/36);
// Y[d][r] for one seat, before robber and supply.
function yields(w,i){
 const Y=Array.from({length:13},zero);
 for(const n of w.p[i].sites)for(const [d,r] of w.b.locations[n-1].items)Y[d][r]+=w.city[n]?2:1;
 return Y;
}
function production(w,i){
 const Y=yields(w,i),pips=zero();let mean=0,e2=0;
 for(let d=2;d<=12;d++){const n=sum(Y[d]);mean+=W[d]*n;e2+=W[d]*n*n;for(let r=0;r<5;r++)pips[r]+=36*W[d]*Y[d][r]}
 return {Y,pips:pips.map(Math.round),total:Math.round(36*mean),mean,variance:Math.max(0,e2-mean*mean)};
}
// Covariance of two seats' total payout on the same roll.
function covariance(w,i,j){
 const a=production(w,i),b=production(w,j);let e=0;for(let d=2;d<=12;d++)e+=W[d]*sum(a.Y[d])*sum(b.Y[d]);return e-a.mean*b.mean;
}
// Production*, the binding deficits and the pure value of better rates at the same buildings.
function capacity(p,k,c){
 const q=M.throughput(p,k,c),star=q*sum(c),total=sum(p),bank=M.throughput(p,[4,4,4,4,4],c);
 const deficits=p.map((v,r)=>({r,gap:Math.max(q*c[r]-v,0)})).filter(d=>d.gap>1e-6).sort((a,b)=>b.gap-a.gap).slice(0,2);
 return {q,star,efficiency:total?star/total:null,deficits,portGain:q-bank,portGainCards:(q-bank)*sum(c)};
}
// Every distinct way to raise cost c from hand h at rates k, keeping bank stock. Fewest cards spent first.
function payOptions(h,c,k,bank=[19,19,19,19,19]){
 const need=c.map((v,r)=>Math.max(v-h[r],0)),n=sum(need),spare=h.map((v,r)=>Math.floor(Math.max(v-c[r],0)/k[r]));
 if(need.some((v,r)=>v>bank[r]))return [];const out=[];
 (function go(r,left,give){
  if(r===5){if(!left){const left2=h.map((v,j)=>v+need[j]-c[j]-give[j]);out.push({give:give.slice(),get:need,left:left2,cards:sum(give)})}return}
  for(let t=0;t<=Math.min(spare[r],left);t++){give[r]=t*k[r];go(r+1,left-t,give)}give[r]=0;
 })(0,n,zero());
 return out.sort((a,b)=>a.cards-b.cards);
}
// Exact distribution of total gross cards over H rolls on a fixed board, by repeated convolution.
function distribution(w,i,H){
 const {Y}=production(w,i),n=Y.map(sum),top=Math.max(...n);let pmf=new Float64Array(top*H+1);pmf[0]=1;let hi=0;
 for(let t=0;t<H;t++){const next=new Float64Array(top*H+1);for(let x=0;x<=hi;x++)if(pmf[x])for(let d=2;d<=12;d++)next[x+n[d]]+=pmf[x]*W[d];pmf=next;hi+=top}
 return pmf;
}
// Conditional expectations on one pre-roll board: gross, blocks and simultaneous supply shortage.
function exposure(w){
 const e=[0,1,2,3].map(()=>({gross:zero(),blocked:zero(),received:zero()}));
 for(let d=2;d<=12;d++){if(d===7)continue;const {due,blocked,short}=X.payout(w,d);
  for(let i=0;i<4;i++)for(let r=0;r<5;r++){e[i].gross[r]+=W[d]*(due[i][r]+blocked[i][r]+short[i][r]);e[i].blocked[r]+=W[d]*blocked[i][r];e[i].received[r]+=W[d]*due[i][r]}}
 return e;
}
// Expected table rolls until a cost can be raised, in a fluid model with bank exchange. Zero means payable now.
function eta(h,c,p,k,cap=150){
 if(M.canPay(h,c,k))return 0;
 const ok=t=>{let v=0;for(let r=0;r<5;r++){const s=h[r]+p[r]*t/36-c[r];v+=s>0?s/k[r]:s}return v>=0};
 if(!ok(cap))return cap;let lo=0,hi=cap;for(let j=0;j<9;j++){const m=(lo+hi)/2;if(ok(m))hi=m;else lo=m}
 return Math.max(1,hi);
}
module.exports={GOALS,W,yields,production,covariance,capacity,payOptions,distribution,exposure,eta};
