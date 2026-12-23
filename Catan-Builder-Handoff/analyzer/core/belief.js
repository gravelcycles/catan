/* What one seat can infer about hidden hands. Input is only a redacted view.
   Theft and unlogged discards are the hidden transitions, so the filter tracks the exact set of
   feasible joint hands, merging duplicates, and falls back to resampled particles past a size limit. */
'use strict';
const {reduce}=require('./replay'),X=require('./rules'),{randomAt,STREAM}=require('./rng');
const {zero,sum}=X;
const LIMIT=6000,PARTICLES=1024;
const PRIORS={uniform:'Every unseen development card is equally likely to be any unseen copy.',vpHeavy:'Cards kept beyond the turn they were bought are more likely to be victory points.'};
class Infeasible extends Error{constructor(ev,i){super('No set of hands fits the public record at event '+i+' ('+ev.kind+').');this.event=i;this.kind=ev.kind}}
const key=h=>h.join();
function infer(view,{seed=137,limit=LIMIT,particles=PARTICLES}={}){
 const start=view.start,me=view.seat,w=start?X.clone(start):X.create(view.position);
 let S=new Map(),exact=true,resampled=0,hiddenSteps=0,minEss=Infinity;
 const put=(m,h,p)=>{const k=key(h),o=m.get(k);if(o)o.p+=p;else m.set(k,{h,p})};
 if(!start||w.p.every(p=>p.hand))put(S,w.p.flatMap(p=>p.hand),1);
 else{// Unknown opening hands: draw from the unseen inventory without replacement.
  exact=false;let pool=zero().map((_,r)=>19-w.p.reduce((s,p)=>s+(p.hand?p.hand[r]:0),0));
  // A public bank says exactly which cards are out, so only their split between hidden hands is unknown.
  const owed=w.p.reduce((s,p)=>s+(p.hand?0:p.n),0);if(w.bank&&pool.every((v,r)=>v>=w.bank[r])&&sum(pool)-sum(w.bank)===owed){pool=pool.map((v,r)=>v-w.bank[r]);exact=w.p.filter(p=>!p.hand).length===1}
  for(let t=0;t<particles;t++){const q=pool.slice(),h=[];let n=0;w.p.forEach((p,i)=>{if(p.hand){h.push(...p.hand);return}const x=zero();for(let c=0;c<p.n;c++){let u=Math.floor(randomAt(seed,STREAM.world,t,i,c)*sum(q)),r=0;while((u-=q[r])>=0)r++;q[r]--;x[r]++}h.push(...x)});put(S,h,1/particles)}
 }
 const apply=(f)=>{const m=new Map();for(const s of S.values())f(s,(h,p)=>{if(p>0)put(m,h,p)});S=m};
 const ch=(h,i,d,g=1)=>{const x=h.slice();for(let r=0;r<5;r++)if((x[i*5+r]+=g*d[r])<0)return null;return x};
 const each=(changes)=>apply((s,out)=>{let h=s.h;for(const [i,d,g] of changes){h=ch(h,i,d,g);if(!h)return}out(h,s.p)});
 const hidden=f=>{hiddenSteps++;apply(f)};
 view.observations.forEach((ev,n)=>{
  const {kind,actor:i,pub:o,priv}=ev;const free=w.phase==='setup'||o.free;
  switch(kind){
  case 'settle':if(!free)each([[i,X.COST.settle,-1]]);if(o.grant)each([[i,o.grant,1]]);break;
  case 'grant':each([[i,o.cards,1]]);break;
  case 'road':if(!free)each([[i,X.COST.road,-1]]);break;
  case 'city':each([[i,X.COST.city,-1]]);break;
  case 'buy':each([[i,X.COST.dev,-1]]);break;
  case 'roll':each(o.got.map((g,j)=>[j,g,1]));break;
  case 'bank':if(o.give){each([[i,o.give,-1],[i,o.get,1]]);break}
   // One unseen exchange. Every ratio that fits the net change and this seat's ports is equally likely a priori.
   hidden((s,out)=>{const opt=[];for(let r=0;r<5;r++)if(w.p[i].k[r]===1-o.net&&s.h[i*5+r]>=1-o.net)for(let g=0;g<5;g++)if(g!==r)opt.push([r,g]);for(const [r,g] of opt){const h=s.h.slice();h[i*5+r]+=o.net-1;h[i*5+g]++;out(h,s.p/opt.length)}});break;
  case 'trade':if(o.give)each([[i,o.give,-1],[o.with,o.get,-1],[i,o.get,1],[o.with,o.give,1]]);else{// An unlogged deal: the smallest exchange that fits the net change. This is an approximation.
    exact=false;const a=o.net<0?1-o.net:1,b=o.net>0?1+o.net:1,pick=(h,j,n)=>{let L=[[h.slice(j*5,j*5+5),1,zero()]];for(let q=0;q<n;q++)L=L.flatMap(([c,p,g])=>c.flatMap((v,r)=>{if(!v)return [];const d=c.slice(),x=g.slice();d[r]--;x[r]++;return [[d,p*v/sum(c),x]]}));return L};
    hidden((s,out)=>{for(const [,p,g] of pick(s.h,i,a))for(const [,q,t] of pick(s.h,o.with,b)){const h=s.h.slice();for(let r=0;r<5;r++){h[i*5+r]+=t[r]-g[r];h[o.with*5+r]+=g[r]-t[r]}out(h,s.p*p*q)}})}break;
  case 'plenty':each([[i,o.get,1]]);break;
  case 'mono':(o.r==null?hidden:apply)((s,out)=>{const fits=(o.r==null?[0,1,2,3,4]:[o.r]).filter(r=>[0,1,2,3].every(j=>j===i||s.h[j*5+r]===o.took[j]));
   for(const r of fits){const h=s.h.slice();let t=0;for(let j=0;j<4;j++)if(j!==i){h[j*5+r]=0;t+=o.took[j]}h[i*5+r]+=t;out(h,s.p/fits.length)}});break;
  case 'discard':{const c=o.cards||priv?.cards;if(c)each([[i,c,-1]]);else unknown(i,-o.n);break}
  case 'steal':{const f=o.from;
   if(priv)apply((s,out)=>{const c=s.h[f*5+priv.card],t=sum(s.h.slice(f*5,f*5+5));if(!c)return;const h=s.h.slice();h[f*5+priv.card]--;h[i*5+priv.card]++;out(h,s.p*c/t)});
   else hidden((s,out)=>{const t=sum(s.h.slice(f*5,f*5+5));for(let r=0;r<5;r++){const c=s.h[f*5+r];if(!c)continue;const h=s.h.slice();h[f*5+r]--;h[i*5+r]++;out(h,s.p*c/t)}});break}
  case 'adjust':if(priv)each([[i,priv.delta,1]]);else unknown(i,o.n);break;
  case 'sync':{// Evidence when some possibility agrees with it. Otherwise it is a correction, which replaces that seat's hand.
   if(!priv?.hand){unknown(i,o.n-w.p[i].n);break}
   const old=S;apply((s,out)=>{if(priv.hand.every((v,r)=>s.h[i*5+r]===v))out(s.h,s.p)});
   if(!S.size){S=old;apply((s,out)=>{const h=s.h.slice();priv.hand.forEach((v,r)=>h[i*5+r]=v);if([0,1,2,3,4].every(r=>h[r]+h[5+r]+h[10+r]+h[15+r]<=19))out(h,s.p)})}break}
  }
  function unknown(j,n){if(!n)return;
   if(n<0){for(let k=0;k<-n;k++)hidden((s,out)=>{const t=sum(s.h.slice(j*5,j*5+5));for(let r=0;r<5;r++){const c=s.h[j*5+r];if(c){const h=s.h.slice();h[j*5+r]--;out(h,s.p*c/t)}}})}
   else for(let k=0;k<n;k++)hidden((s,out)=>{const left=zero().map((_,r)=>19-s.h[r]-s.h[5+r]-s.h[10+r]-s.h[15+r]),t=sum(left);for(let r=0;r<5;r++)if(left[r]>0){const h=s.h.slice();h[j*5+r]++;out(h,s.p*left[r]/t)}});
  }
  reduce(w,ev);
  // Public hand sizes and total supply are observations too.
  apply((s,out)=>{for(let j=0;j<4;j++)if(sum(s.h.slice(j*5,j*5+5))!==w.p[j].n)return;for(let r=0;r<5;r++)if(s.h[r]+s.h[5+r]+s.h[10+r]+s.h[15+r]>19)return;out(s.h,s.p)});
  let tot=0,sq=0;for(const s of S.values())tot+=s.p;if(!S.size||!(tot>0))throw new Infeasible(ev,n);
  for(const s of S.values()){s.p/=tot;sq+=s.p*s.p}minEss=Math.min(minEss,1/sq);
  if(S.size>limit){// Systematic resampling keeps the posterior and bounds the work.
   exact=false;resampled++;const L=[...S.values()].sort((a,b)=>b.p-a.p||(key(a.h)<key(b.h)?-1:1)),m=new Map();let c=L[0].p,j=0;const u=randomAt(seed,STREAM.world,900000,n);
   for(let t=0;t<particles;t++){const x=(t+u)/particles;while(c<x&&j<L.length-1)c+=L[++j].p;put(m,L[j].h,1/particles)}S=m;
  }
 });
 const L=[...S.values()].sort((a,b)=>b.p-a.p||(key(a.h)<key(b.h)?-1:1)),ess=1/L.reduce((s,x)=>s+x.p*x.p,0);
 const seats=[0,1,2,3].map(i=>{const mean=zero(),any=zero();for(const s of L)for(let r=0;r<5;r++){mean[r]+=s.p*s.h[i*5+r];if(s.h[i*5+r])any[r]+=s.p}return {n:w.p[i].n,mean,any,known:L.every(s=>s.h.slice(i*5,i*5+5).join()===L[0].h.slice(i*5,i*5+5).join())}});
 return {ok:true,h:L.map(s=>s.h),w:L.map(s=>s.p),states:L.length,exact,ess,resampled,hiddenSteps,seats,seat:me};
}
// Development cards nobody has shown this observer: 25 less played cards and the observer's own.
function unseen(w,me){const pool=[14,5,2,2,2];w.p.forEach((p,i)=>{p.used.forEach((n,c)=>pool[c]-=n);if(i===me&&p.dev)p.dev.forEach((n,c)=>pool[c]-=n)});return pool}
/* Most hidden points each rival could hold: anyone who ended a turn on ten would already have won. */
function heldLimit(view){
 const w=view.start?X.clone(view.start):X.create(view.position),lim=[5,5,5,5];
 for(const ev of view.observations){if(ev.kind==='turn'&&w.phase!=='setup'){const i=w.act;lim[i]=Math.min(5,Math.max(0,9-X.publicPoints(w,i)))+0}else if(ev.kind==='buy')lim[ev.actor]=Math.min(5,lim[ev.actor]+1);reduce(w,ev)}
 return lim;
}
/* base for sim.run. Player view uses only viewFor output. Hindsight uses the true state. Neither reads the suffix. */
function playerBase(view,opt){
 const b=infer(view,opt),w=X.clone(view.world);w.p.forEach((p,i)=>{if(i!==view.seat&&p.dn)p.dev=null});
 if(!w.p[view.seat].dev)throw new Error('Your own development cards are hidden in this file, so player view cannot run here.');
 return {world:w,belief:b,unseen:unseen(w,view.seat),held:heldLimit(view),evidence:{kind:'player',states:b.states,exact:b.exact,ess:b.ess,hiddenSteps:b.hiddenSteps}};
}
function hindsightBase(w){
 if(w.p.some(p=>!p.hand||!p.dev))throw new Error('Some hands or cards are hidden at this point, so hindsight is unavailable. Use player view.');
 const pool=[14,5,2,2,2];w.p.forEach(p=>{p.used.forEach((n,c)=>pool[c]-=n);p.dev.forEach((n,c)=>pool[c]-=n)});
 if(pool.some(n=>n<0))throw new Error('The recorded development cards exceed the deck.');w=X.clone(w);w.deckN=sum(pool);if(!w.bank)w.bank=zero().map((_,r)=>19-w.p.reduce((s,p)=>s+p.hand[r],0));
 return {world:w,belief:null,unseen:pool,evidence:{kind:'hindsight'}};
}
module.exports={infer,unseen,heldLimit,playerBase,hindsightBase,PRIORS,Infeasible};
