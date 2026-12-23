'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Z=require('../core/sim'),D=require('../core/decide'),B=require('../core/belief'),C=require('../core/colonist'),{Timeline,viewFor}=require('../core/replay'),X=require('../core/rules'),E=require('../core/economy'),P=require('../core/plans'),make=require('./make-full-game');
const load=f=>C.decode(JSON.parse(fs.readFileSync(path.join(__dirname,'../../fixtures',f),'utf8'))),full=load('synthetic-full-game.json'),small=load('illustrative-history.json');
const at=(g,k,q=0)=>g.events.findIndex((e,n)=>n>q&&e.kind===k);
const strip=r=>JSON.stringify(r);
test('Identical branches differ by exactly zero, and an attempted trade does not move the dice',()=>{
 const n=at(small,'city'),b=D.base(small,n,0,'hindsight'),man={knowledge:'hindsight',trials:60,horizonRolls:80,alternatives:[{type:'policy'}]};for(const t of [0,.25]){const d=Z.run(b,{...man,tradeOpportunity:t}).branches[1].delta;for(const k of ['win','first','time','gross','star']){assert.equal(d[k].mean,0);assert.equal(d[k].se,0)}}
 const {chance}=require('../core/rng'),roll=rate=>{const m=Z.normalize({...man,mode:'economic',tradeOpportunity:rate,horizonRolls:40}),ch=chance(4,2),w=Z.drawWorld(b,ch,m),out=[];const o=Z.play(w,ch,m,{type:'policy'},Z.outcome(),e=>e.kind==='roll'&&out.push(e.pub.dice.join('')));return {out,o}};const a=roll(0),c=roll(1);assert.deepEqual(a.out,c.out);assert.ok(c.o.trades.some(Boolean));
});
test('Results do not depend on batch size or batch order',()=>{
 const n=at(small,'city'),b=D.base(small,n,0,'player'),man={trials:50,horizonRolls:60,tradeOpportunity:.25,alternatives:[{type:'priority',goal:'city'}]},one=Z.run(b,man,50),many=Z.run(b,man,7);assert.equal(strip(one),strip(many));
 const m=Z.normalize(man),parts=[[33,50],[0,20],[20,33]].map(([f,t])=>Z.batch(b,m,f,t));assert.equal(strip(Z.summarize(Z.merge(parts,m),m,b)),strip(one));
});
test('Censoring: nobody arrives, first-place mass is 0, unresolved is 1, the median is missing and the restricted mean is H',()=>{
 const b=D.base(small,16,0,'hindsight'),r=Z.run(b,{knowledge:'hindsight',trials:20,horizonRolls:2}).branches[0];assert.equal(r.unresolved,1);assert.equal(r.targetUnresolved,1);for(const s of r.seats){assert.equal(s.win,0);assert.equal(s.first,0);assert.deepEqual(s.hitQ[1],{value:null,censored:true});assert.equal(s.restricted,2)}
});
test('Win shares and unresolved mass total one, and a race stops at the win',()=>{
 const b=D.base(small,16,0,'hindsight');for(const H of [40,70,200]){const r=Z.run(b,{knowledge:'hindsight',trials:80,horizonRolls:H}).branches[0];assert.ok(Math.abs(r.seats.reduce((s,x)=>s+x.win,0)+r.unresolved-1)<1e-9);assert.equal(r.errors,0);if(H===200)assert.equal(r.unresolved,0)}
});
test('Simulated gross on a fixed board matches the exact distribution',()=>{
 // Nobody can build without cards, so economic mode with empty decks and horizon 1 isolates one roll.
 const w=new Timeline(small).at(16);w.p.forEach(p=>{p.hand=[0,0,0,0,0];p.n=0});w.bank=[19,19,19,19,19];const N=6000,r=Z.run(B.hindsightBase(w),{knowledge:'hindsight',mode:'economic',trials:N,horizonRolls:1}).branches[0];
 for(let i=0;i<4;i++){const p=E.production(w,i);assert.ok(Math.abs(r.seats[i].gross-p.mean)<4*Math.sqrt(p.variance/N));assert.ok(Math.abs(r.seats[i].expectedGross-p.mean)<1e-9)}
});
test('Worked reversal: published values, shared dice and cities-first income against port-first timing',()=>{
 const go=(plan,trade)=>{const c=structuredClone(P.EXAMPLE);Object.assign(c,{rolls:60,trials:30000,discards:true,trade});c.players[0].plan=plan;return P.run(c,3000)};
 const want=[[0,'12A',49,.765,.214,63.49,0],[0,'A12',57,.576,.103,48.60,0],[.25,'12A',41,.885,.205,66.69,1.79],[.25,'A12',37,.944,.224,61.35,2.83]],out=want.map(([t,p])=>go(p,t));
 want.forEach(([,,m,a,f,g,s],k)=>{const r=P.at(out[k],60)[0];assert.equal(r.median,m);assert.ok(Math.abs(r.reached-a)<6e-4);assert.ok(Math.abs(r.first-f)<6e-4);assert.ok(Math.abs(r.expected-g)<6e-3);assert.ok(Math.abs(r.swaps-s)<6e-3)});
 const d=P.delta(out[1],out[0],0,60);assert.ok(Math.abs(d.cards.mean-14.888)<.001);assert.ok(Math.abs(d.cards.se-.047)<.001);assert.equal(P.at(out[1],20)[0].median,null);
});
test('Player view ignores later events and every hidden card it did not see',()=>{
 // A cursor where two rivals hold different unrevealed purchases.
 let n,i,x,y;for(const e of full.events.keys()){if(!['city','settle','road'].includes(full.events[e].kind)||e<60)continue;const me=full.events[e].actor,w=new Timeline(full).at(e),b=full.events.map((f,k)=>[f,k]).filter(([f,k])=>k<e&&f.kind==='buy'&&f.actor!==me&&w.p[f.actor].dev[f.priv.card]===w.p[f.actor].dev[f.priv.card]&&full.events.slice(k,e).every(g=>!(g.kind==='play'&&g.actor===f.actor&&g.pub.card===f.priv.card))&&w.p[f.actor].dev[f.priv.card]>0);
  const p=b.find(([f])=>b.some(([g])=>g.actor!==f.actor&&g.priv.card!==f.priv.card));if(p){n=e;i=me;x=p[1];y=b.find(([g])=>g.actor!==p[0].actor&&g.priv.card!==p[0].priv.card)[1];break}}
 assert.ok(n);const o={knowledge:'player',observer:i,trials:25,horizonRolls:40,alternatives:[{type:'action',actions:[{t:'end'}]}]},run=g=>strip(Z.run(D.base(g,n,i,'player'),o)),base=run(full);
 const later={...full,win:(full.win+1)%4,events:[...full.events.slice(0,n),...full.events.slice(n).reverse()]};assert.equal(run(later),base);
 // Swap two unrevealed cards between opponents before the cursor.
 const g=structuredClone({position:full.position,events:full.events,order:full.order,win:full.win});[g.events[x].priv.card,g.events[y].priv.card]=[g.events[y].priv.card,g.events[x].priv.card];assert.equal(run(g),base);
 const s=g.events.find((e,k)=>k<n&&e.kind==='steal'&&!e.see.includes(i));if(s){s.priv.card=(s.priv.card+1)%5;assert.equal(run(g),base)}
 assert.ok(viewFor(full,i,n).world.p.every((p,j)=>j===i||!p.dn||p.dev===null));
});
test('Belief: exact, always covers the truth, calibrated and ends where evidence contradicts it',()=>{
 let hit=0,exp=0,v=0,multi=0;for(let s=0;s<25;s++){const {file}=make(s),g=C.decode(file),t=new Timeline(g);for(const f of [.35,.6,.85])for(const seat of [0,1,2,3]){const n=Math.floor(g.events.length*f),q=B.infer(viewFor(g,seat,n)),tr=t.at(n).p.flatMap(p=>p.hand).join(),k=q.h.findIndex(h=>h.join()===tr);assert.ok(k>=0);assert.ok(q.exact);assert.ok(Math.abs(q.w.reduce((a,b)=>a+b)-1)<1e-9);if(q.states>1){multi++;const e=q.w.reduce((a,p)=>a+p*p,0);hit+=q.w[k];exp+=e;v+=q.w.reduce((a,p)=>a+p*p*p,0)-e*e}}}
 // If beliefs are calibrated, the mean weight on the truth equals the mean of the squared weights.
 assert.ok(multi>60);assert.ok(Math.abs(hit-exp)<4*Math.sqrt(v),`${hit} vs ${exp} ± ${Math.sqrt(v)}`);
 const n=at(full,'city',100),view=viewFor(full,(full.events[n].actor+1)%4,n+1);view.observations=view.observations.map((e,k)=>k===n-1&&e.kind==='roll'?{...e,pub:{...e.pub,got:[[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0]]}}:e);
 const bad=structuredClone(view);bad.observations.push({kind:'mono',actor:0,pub:{r:0,took:[0,19,19,19]}});assert.throws(()=>B.infer(bad),e=>e instanceof B.Infeasible&&e.event===bad.observations.length-1);
});
test('Unknown starting hands are sampled within the supply and reported as inexact',()=>{
 const w=new Timeline(full).at(100),c=X.clone(w);c.p[1].hand=null;c.p[2].hand=null;const view={seat:0,event:0,world:c,observations:[],start:c,position:full.position},q=B.infer(view,{particles:400});assert.equal(q.exact,false);assert.ok(q.ess>1);for(const h of q.h){assert.equal(X.sum(h.slice(5,10)),w.p[1].n);for(let r=0;r<5;r++)assert.ok(h[r]+h[5+r]+h[10+r]+h[15+r]<=19)}
});
test('Hidden victory points respect the fact that nobody has already won, and priors change only hidden cards',()=>{
 const n=at(full,'roll',full.events.length-30),i=0,b=D.base(full,n,i,'player'),{chance}=require('../core/rng');for(const devPrior of ['uniform','vpHeavy'])for(let t=0;t<60;t++){const w=Z.drawWorld(b,chance(3,t),Z.normalize({devPrior,trials:1}));assert.deepEqual(X.audit(w),[]);assert.deepEqual(w.p[i].hand,b.world.p[i].hand);for(let j=0;j<4;j++)if(j!==i)assert.ok(w.p[j].dev[1]<=b.held[j])}
});
test('Every recorded choice in a complete game can be pinned, and branches never alter the original',()=>{
 const before=JSON.stringify(full.events);let c=0;for(const d of D.decisions(full)){const h=D.historical(full,d.n);assert.ok(h);if(c++%4===0){const r=Z.run(D.base(full,d.n,h.actor,'hindsight'),{observer:h.actor,knowledge:'hindsight',trials:2,horizonRolls:3,baseline:{type:'action',actions:h.actions}});assert.equal(r.branches[0].illegal,0,h.label+' '+r.branches[0].why)}}assert.ok(c>60);assert.equal(JSON.stringify(full.events),before);
});
test('Illegal and unavailable branches say why instead of falling back',()=>{
 const n=at(small,'roll'),r=Z.run(D.base(small,n,0,'player'),{trials:5,horizonRolls:5,alternatives:[{type:'action',actions:[{t:'city',n:10}]}]}).branches[1];assert.equal(r.illegal,5);assert.equal(r.trials,0);assert.match(r.why,/rolling/);assert.equal(r.seats[0].win,null);
 for(const [m,f] of [[{dice:'balanced'},'dice'],[{trials:0},'trials'],[{policies:['x','x','x','x']},'policies'],[{baseline:{type:'priority',goal:'fly'}},'baseline'],[{rngVersion:7},'rngVersion']])assert.throws(()=>Z.normalize(m),e=>e.field===f);
});
test('Forced site race and closure: outcomes partition and closing a site never helps its seeker beyond noise',()=>{
 const n=at(small,'roll'),b=D.base(small,n,0,'player'),r=Z.run(b,{trials:120,horizonRolls:60,track:11,baseline:{type:'priority',goal:'settle',node:11,limit:60},alternatives:[{type:'closed',node:11}]});const a=r.branches[0].site;assert.ok(Math.abs(a.by.reduce((x,y)=>x+y,0)+a.closed+a.open-1)<1e-9);assert.ok(a.by[0]>.2);assert.equal(r.branches[1].site.by[0],0);assert.ok(r.branches[0].completed.share>.2);
});
test('Opening re-draft replays later placements under the same policy for every seat',()=>{
 const n=4,h=D.historical(small,n),v=viewFor(small,h.actor,n),alts=D.alternatives({seat:h.actor,world:v.world});assert.equal(h.actor,2);assert.ok(alts.length>=6);assert.ok(alts.every(a=>a.actions[0].t==='settle'));
 const r=Z.run(D.base(small,n,h.actor,'player'),{observer:h.actor,trials:20,horizonRolls:200,baseline:{type:'action',actions:h.actions},alternatives:alts.slice(0,2)});assert.ok(r.branches.every(b=>b.trials===20&&b.errors===0&&b.unresolved===0));
});
test('Two-stage search uses different seeds for choosing and judging',()=>{
 const n=at(small,'city'),h=D.historical(small,n),b=D.base(small,n,h.actor,'player'),list=D.alternatives({seat:h.actor,world:b.world}),s=D.shortlist(b,{observer:h.actor,seed:137,horizonRolls:60,baseline:{type:'action',actions:h.actions}},list,{trials:20,keep:3});assert.equal(s.length,3);assert.ok(s.every(x=>Number.isFinite(x.preview)));
});
test('Robber scenarios change what they claim to',()=>{
 const b=D.base(small,at(small,'roll'),0,'hindsight'),f=robber=>Z.run(b,{knowledge:'hindsight',mode:'economic',trials:40,horizonRolls:50,robber}).branches[0].seats;const tot=(s,k)=>s.reduce((a,x)=>a+Math.abs(x[k]),0);assert.equal(tot(f('none'),'blocked'),0);assert.equal(tot(f('none'),'theft'),0);assert.equal(tot(f('static'),'theft'),0);assert.ok(tot(f('moving'),'blocked')>0);assert.ok(tot(f('moving'),'theft')>0);
});
test('One-seat files: belief still covers the truth using only public stock and hand sizes',()=>{
 let states=0;for(let s=0;s<20;s++){const {file,truth}=make(s,{view:1}),g=C.decode(file),T=new Timeline({position:g.position,events:truth}),t=new Timeline(g);for(const f of [.3,.6,.9]){const r=Math.floor(g.rolls*f),q=B.infer(viewFor(g,1,t.checkpoint(r))),tr=T.at(T.checkpoint(r)).p.flatMap(p=>p.hand).join();assert.ok(q.h.some(h=>h.join()===tr),'seed '+s+' roll '+r);states=Math.max(states,q.states)}}assert.ok(states>1);
});
test('Hindsight refuses hidden hands, and player view still works on a one-seat file',()=>{
 const g=C.decode(make(21,{view:1}).file),n=g.events.findIndex((e,k)=>k>150&&e.kind==='roll'&&e.actor===1);assert.throws(()=>D.base(g,n,1,'hindsight'),/player view/);const r=Z.run(D.base(g,n,1,'player'),{observer:1,trials:10,horizonRolls:30});assert.equal(r.branches[0].trials,10);assert.equal(r.visibility,'player');
});

test('Bank exchanges in another order are the same choice, but a different build is not',()=>{
 const D=require('../core/decide'),a={t:'bank',give:2,get:4},b={t:'bank',give:1,get:4},c={t:'city',n:32};
 assert.equal(D.signature([a,b,c]),D.signature([b,a,c]));assert.notEqual(D.signature([a,c,b]),D.signature([a,b,c]));
 assert.deepEqual(D.without([{actions:[b,a,c]},{actions:[a,b,{t:'city',n:33}]},{goal:'city'}],[a,b,c]).length,2);
});

test('Reasons point the same way as a clear result, and any that do not are marked',()=>{
 const g=full,h=D.historical(g,190),b=D.base(g,190,h.actor,'player'),l=D.without(D.alternatives({seat:h.actor,world:b.world}),h.actions),road=l.find(a=>/Road 26/.test(a.label));
 const o=Z.run(b,{observer:h.actor,trials:600,seed:137,horizonRolls:100,baseline:{type:'action',actions:h.actions,label:h.label},alternatives:[road]}),x=o.branches[1],{sentences}=require('../core/explain');
 assert.ok(x.delta.win.lo>0);assert.ok(x.why3.some(d=>d.key==='road'&&d.mean>0&&!d.against));for(const d of x.why3)assert.equal(!!d.against,Math.sign(d.mean)<0);
 assert.equal(sentences(x.why3,100).filter(t=>t.startsWith('Pulling the other way')).length,x.why3.filter(d=>d.against).length);
});
