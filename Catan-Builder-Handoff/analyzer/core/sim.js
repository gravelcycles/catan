/* Paired continuations from one checkpoint. A run is a pure function of its manifest and base position,
   so it is identical across batch sizes and worker counts. */
'use strict';
const X=require('./rules'),P=require('./policy'),{chance,RNG_VERSION,randomAt,STREAM}=require('./rng'),M=require('../../src/model');
const {zero,sum}=X;
const ENGINE='1.1.0',PRESETS=[20,40,60,80,100],GUARD=30000;
const DEFAULTS={schemaVersion:1,runId:'run',projectId:'local',revision:0,cursor:null,observer:0,knowledge:'player',mode:'race',rules:'base-four-1',
 objective:{kind:'buildingPoints',target:5},trials:1000,horizonRolls:100,seed:137,rngVersion:RNG_VERSION,dice:'fair',tradeOpportunity:0,refuseLeader:true,robber:'moving',
 policies:['reactive-1','reactive-1','reactive-1','reactive-1'],devPrior:'uniform',track:null,recipe:'city',historicalDice:null,baseline:{type:'policy'},alternatives:[]};
const fail=(f,m)=>{const e=new Error(m);e.field=f;throw e};
const int=(v,a,b,f)=>Number.isInteger(v)&&v>=a&&v<=b||fail(f,f+' must be a whole number from '+a+' to '+b+'.');
const GOALS=['city','settle','port','dev','road','army'];
function checkBranch(b,f){
 if(!b||typeof b!=='object')fail(f,'Describe each branch.');
 if(b.type==='policy')return {type:'policy',label:b.label||'Adaptive play'};
 if(b.type==='priority'){if(!GOALS.includes(b.goal))fail(f,'Unknown priority '+b.goal+'.');const o={type:'priority',goal:b.goal,limit:b.limit??40,label:b.label||'Prioritize '+b.goal};int(o.limit,1,500,f+'.limit');if(b.node!=null){int(b.node,1,54,f+'.node');o.node=b.node}return o}
 if(b.type==='action'){if(!Array.isArray(b.actions)||!b.actions.length||b.actions.length>12)fail(f,'A prescribed line has 1 to 12 actions.');return {type:'action',actions:b.actions,label:b.label||b.actions.map(a=>a.t).join(', '),then:b.then?checkBranch(b.then,f):null}}
 if(b.type==='closed'){int(b.node,1,54,f+'.node');return {type:'closed',node:b.node,label:b.label||'Without node '+b.node}}
 fail(f,'Unknown branch type '+b.type+'.');
}
// Fill defaults, validate and freeze everything a result depends on.
function normalize(m){
 const o={...DEFAULTS,...m};if(o.schemaVersion!==1)fail('schemaVersion','This engine reads run manifests of version 1.');
 if(!X.RULES[o.rules])fail('rules','Unknown rules '+o.rules+'.');if(o.rngVersion!==RNG_VERSION)fail('rngVersion','This run needs RNG version '+o.rngVersion+'.');
 int(o.observer,0,3,'observer');int(o.trials,1,200000,'trials');int(o.horizonRolls,1,500,'horizonRolls');int(o.seed,0,4294967295,'seed');
 if(!['player','hindsight'].includes(o.knowledge))fail('knowledge','Choose player or hindsight.');if(!['race','economic'].includes(o.mode))fail('mode','Choose race or economic.');
 if(!(o.tradeOpportunity>=0&&o.tradeOpportunity<=1))fail('tradeOpportunity','Trade opportunity is a probability.');
 if(!['none','static','moving','leader'].includes(o.robber))fail('robber','Unknown robber scenario.');if(o.dice!=='fair'&&o.dice!=='historical')fail('dice','Only fair dice are implemented. Balanced dice need a documented law.');
 if(!Array.isArray(o.policies)||o.policies.length!==4||o.policies.some(p=>!P.POLICIES[p]))fail('policies','Give one known policy per seat.');
 if(!['uniform','vpHeavy'].includes(o.devPrior))fail('devPrior','Unknown card prior.');
 o.objective={kind:'buildingPoints',target:int(o.objective.target,3,13,'objective.target')&&o.objective.target};
 o.baseline=checkBranch(o.baseline,'baseline');o.alternatives=o.alternatives.map((b,i)=>checkBranch(b,'alternatives.'+i));
 if(o.alternatives.length>40)fail('alternatives','Compare at most 40 alternatives.');return o;
}
/* Draw one starting world. unseen is the pool of unseen development cards; hands come from a belief sample.
   The same trial index gives every sibling branch the same world. */
function drawWorld(base,ch,man){
 const w=X.clone(base.world);
 if(base.belief){const s=base.belief,u=ch.world(0);let c=0,j=0;while(j<s.w.length-1&&(c+=s.w[j])<=u)j++;for(let i=0;i<4;i++){w.p[i].hand=s.h[j].slice(i*5,i*5+5);w.p[i].n=sum(w.p[i].hand)}w.bank=zero().map((_,r)=>19-w.p.reduce((t,p)=>t+p.hand[r],0))}
 const pool=base.unseen.flatMap((n,c)=>Array(n).fill(c));let deck=ch.shuffle(pool);
 const hidden=w.p.map((p,i)=>p.dev?0:p.dn);
 if(hidden.some(Boolean)){
  if(man.devPrior==='vpHeavy'){// Cards kept through several own turns are more likely to be points.
   for(let i=0,at=0;i<4;i++)for(let n=0;n<hidden[i];n++,at++)if(n<hidden[i]-w.p[i].fn&&deck[at]!==1&&ch.world(20+at)<.5){const k=deck.indexOf(1,at+1);if(k>0){deck[k]=deck[at];deck[at]=1}}}
  for(let i=0;i<4;i++)if(hidden[i]){const dev=zero(),f=zero();const got=deck.splice(0,hidden[i]);got.forEach((c,n)=>{dev[c]++;if(n>=got.length-w.p[i].fn)f[c]++});
   // Someone who has already had a turn at ten would have won, so swap surplus points back into the deck.
   if(base.held)while(dev[1]>base.held[i]){const k=deck.findIndex(c=>c!==1);if(k<0)break;const c=deck[k];deck[k]=1;dev[1]--;dev[c]++;if(f[1]>dev[1]){f[1]--;f[c]++}}
   w.p[i].dev=dev;w.p[i].fresh=f}
 }
 w.deck=deck;w.deckN=deck.length;w.robberMode=man.robber;w.target=man.mode==='race'?X.RULES[man.rules].target:99;
 if(man.robber==='none'&&w.phase!=='robber'&&w.phase!=='discard')w.robber=-1;
 if(w.owed){const g=zero();for(const [,r] of w.b.locations[w.owed.node-1].items)g[r]++;for(let r=0;r<5;r++){w.p[w.owed.seat].hand[r]+=g[r];w.bank[r]-=g[r]}w.p[w.owed.seat].n+=sum(g);w.owed=null}
 return w;
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Play one continuation. out collects outcomes. Returns null when a prescribed action is illegal in this world.
function play(w,ch,man,branch,out,trace){
 const H=man.horizonRolls,start=w.roll,me=man.observer,pol=man.policies.map(p=>P.POLICIES[p]),st=[P.fresh(),P.fresh(),P.fresh(),P.fresh()];
 const rate=man.tradeOpportunity,goal=man.objective.target;let guard=0,script=branch.type==='action'?branch.actions:null,pos=0,plan=branch.type==='priority'?branch:branch.then;
 if(branch.type==='closed'){w.closed=w.closed||new Uint8Array(55);w.closed[branch.node]|=1<<me}
 if(plan&&plan.type==='priority')st[me].force={goal:plan.goal,node:plan.node};
 // The scenario covers later robber moves. A move already due, or part of the prescribed line, is played out first.
 const held=()=>w.phase==='robber'||w.phase==='discard'||!!script&&pos<script.length;let hold=(man.robber==='static'||man.robber==='none')&&(w.phase==='robber'||w.phase==='discard'||!!script&&script.some(a=>a.t==='robber'));if(hold)w.robberMode='moving';
 const T=()=>w.roll-start,b0=w.p.map((_,i)=>X.built(w,i)),k0=w.p.map(p=>p.k.join());
 for(let i=0;i<4;i++){out.hit[i]=b0[i]>=goal?0:-1;if(out.hit[i]===0)out.pipsAt[i]=w.p[i].total}
 const seen=()=>{for(let i=0;i<4;i++){const n=X.built(w,i);if(n>=goal&&out.hit[i]<0){out.hit[i]=T();out.pipsAt[i]=w.p[i].total;if(out.firstHit<0)out.firstHit=i}}};
 const note=(i,a)=>{const t=T();if(a.t==='city'&&out.city[i]<0)out.city[i]=t;if(a.t==='settle'){if(out.site[i]<0)out.site[i]=t;if(out.port[i]<0&&w.p[i].k.join()!==k0[i])out.port[i]=t}if(a.t==='buy'){out.cards[i]++;if(out.dev[i]<0)out.dev[i]=t}if(a.t==='play'&&a.c===0&&out.knight[i]<0)out.knight[i]=t;
  if(man.track!=null&&out.siteBy===-1&&(a.t==='settle')){const n=man.track;if(w.occ[n]>=0){out.siteBy=w.occ[n];out.siteAt=t}else if(X.near[n].some(m=>w.occ[m]>=0)){out.siteBy=4+w.occ[X.near[n].find(m=>w.occ[m]>=0)];out.siteAt=t}}
  if(i===me&&plan?.type==='priority'&&st[me].force){const f=st[me].force,ok=f.goal==='port'?a.t==='settle'&&(f.node?a.n===f.node:w.p[i].k.join()!==k0[i]):f.goal==='settle'||f.goal==='city'?a.t===f.goal&&(!f.node||a.n===f.node):f.goal==='dev'?a.t==='buy':f.goal==='road'?w.road===i||(a.t==='road'&&plan.once):f.goal==='army'?w.army===i:false;if(ok){st[me].force=null;out.done=t}}};
 w.tally=(due,blocked,short)=>{for(let i=0;i<4;i++){const b=sum(blocked[i]),s=sum(short[i]);out.gross[i]+=sum(due[i])+b+s;out.blocked[i]+=b;out.short[i]+=s}};
 if(man.track!=null){const n=man.track;if(w.occ[n]>=0)out.siteBy=w.occ[n];else if(X.near[n].some(m=>w.occ[m]>=0))out.siteBy=8}
 while(w.phase!=='end'){
  if(++guard>GUARD){out.error=true;break}
  const i=w.phase==='discard'?w.need.findIndex(Boolean):w.act;
  if(w.phase==='preRoll'&&!w.free&&!w.pend&&T()>=H&&!(script&&pos<script.length))break;
  let a;
  if(script&&pos<script.length&&i===me)a=script[pos++];
  else{
   if(script&&pos<script.length&&w.phase!=='discard'&&i!==me)script=null;
   if(st[me].force&&plan&&T()>=plan.limit)st[me].force=null;
   const can=rate>0&&w.phase==='tradeBuild'&&st[i].offered!==w.turn&&ch.trade(w.turn)<rate;
   if(can&&!out.opp[i+'@'+w.turn]){out.opp[i+'@'+w.turn]=1;out.chances[i]++}
   a=P.choose(X.viewOf(w,i),st[i],pol[i],{offer:can});
  }
  if(a.t==='offer'){// Ask willing rivals in turn order. Each decides from its own view.
   const ask=a.to!=null?[a.to]:[1,2,3].map(d=>(i+d)%4);let deal=-1;
   for(const j of ask){const say=P.respond(X.viewOf(w,j),st[j],pol[j],{from:i,give:a.give,get:a.get},man.refuseLeader);out.answers[say]=(out.answers[say]||0)+1;if(say==='yes'){deal=j;break}}
   if(deal>=0){const g=zero(),t=zero();g[a.give]=1;t[a.get]=1;X.transition(w,{t:'trade',with:deal,give:g,get:t},ch,trace);out.trades[i]++;out.trades[deal]++;out.pairs[i*4+deal]++}
   continue;
  }
  if(a.t==='roll'){for(let j=0;j<4;j++){out.exposure[j]+=w.p[j].total;if(out.curve)out.curve[j][T()]+=w.p[j].total}if(T()%10===0)out.fan.push(out.gross[me])}
  const from=a.t==='steal'?a.from:-1;
  if(a.t==='bank')out.bank[i]+=w.p[i].k[a.give]-1;if(a.t==='discard')out.lost[a.seat]+=sum(a.cards);
  try{X.transition(w,a,ch,trace)}catch(e){if(script&&i===me&&pos<=script.length&&e.code){out.illegal=e.message;break}throw e}
  if(hold&&!held()){hold=false;w.robberMode=man.robber;if(man.robber==='none')w.robber=-1}
  if(from>=0){out.stolen[i]++;out.stolen[from]--}
  if(a.t==='settle'||a.t==='city'||a.t==='buy'||a.t==='road'||a.t==='play'){note(i,a);if(a.t==='settle'||a.t==='city')seen()}
 }
 w.tally=null;out.winner=w.winner;out.end=T();return out;
}
const outcome=(curve)=>({winner:-1,end:0,hit:[-1,-1,-1,-1],firstHit:-1,pipsAt:[0,0,0,0],city:[-1,-1,-1,-1],site:[-1,-1,-1,-1],port:[-1,-1,-1,-1],dev:[-1,-1,-1,-1],knight:[-1,-1,-1,-1],cards:[0,0,0,0],
 gross:[0,0,0,0],exposure:[0,0,0,0],blocked:[0,0,0,0],short:[0,0,0,0],bank:[0,0,0,0],lost:[0,0,0,0],stolen:[0,0,0,0],trades:[0,0,0,0],chances:[0,0,0,0],pairs:Array(16).fill(0),opp:{},answers:{},siteBy:-1,siteAt:-1,done:-1,fan:[],error:false,illegal:null,curve});
/* One batch of trials [from, to). Aggregates are integer counts and sums, so merge order cannot matter.
   Per-trial values are kept only for the focus seat's paired metrics. */
const SERIES=['win','finish','hit','gross','exposure','city','site','port','bank','lost','blocked','stolen','trades','cards','road','army','vp','first','final','star'];
function batch(base,man,from,to){
 const H=man.horizonRolls,all=[man.baseline,...man.alternatives],n=to-from,me=man.observer,cost=require('./economy').GOALS[man.recipe]||M.recipes.city;
 return {from,to,branches:all.map(branch=>{
  const hist=()=>[0,1,2,3].map(()=>new Uint32Array(H+2)),z=()=>[0,0,0,0];
  const A={win:hist(),hit:hist(),firstHit:hist(),city:hist(),site:hist(),port:hist(),dev:hist(),knight:hist(),curve:[0,1,2,3].map(()=>new Float64Array(H+1)),alive:new Uint32Array(H+2),
   wins:z(),firsts:z(),gross:z(),exposure:z(),blocked:z(),short:z(),bank:z(),lost:z(),stolen:z(),trades:z(),chances:z(),cards:z(),road:z(),army:z(),pipsHit:z(),mech:[0,1,2,3].map(()=>({road:0,army:0,vp:0,both:0,build:0})),
   fan:Array.from({length:Math.ceil((H+1)/10)},()=>new Uint32Array(400)),pairs:Array(16).fill(0),answers:{},siteBy:Array(9).fill(0),siteAt:hist(),done:0,doneAt:0,unresolved:0,illegal:0,errors:0,why:null,valid:new Uint8Array(n),s:Object.fromEntries(SERIES.map(k=>[k,new Float32Array(n)]))};
  for(let t=from;t<to;t++){
   const ch=chance(man.seed,t);if(man.dice==='historical'){const h=man.historicalDice,f=ch.dice,r0=base.world.roll;ch.dice=r=>h[r-r0]||f(r)}
   const w=drawWorld(base,ch,man),o=play(w,ch,man,branch,outcome(A.curve)),j=t-from;
   if(o.illegal){A.illegal++;A.why=A.why||o.illegal;continue}if(o.error){A.errors++;continue}
   A.valid[j]=1;const cap=v=>v<0||v>H?H+1:v;
   for(let i=0;i<4;i++){for(const k of ['hit','city','site','port','dev','knight'])A[k][i][cap(o[k][i])]++;
    for(const k of ['gross','exposure','blocked','short','bank','lost','stolen','trades','chances','cards'])A[k][i]+=o[k][i];if(o.hit[i]>=0)A.pipsHit[i]+=o.pipsAt[i]}
   if(o.firstHit>=0){A.firsts[o.firstHit]++;A.firstHit[o.firstHit][cap(o.hit[o.firstHit])]++}
   if(o.winner>=0){const i=o.winner,p=w.p[i];A.wins[i]++;A.win[i][cap(o.end)]++;const m=A.mech[i],r=w.road===i,a=w.army===i;if(r)m.road++;if(a)m.army++;if(p.dev[1])m.vp++;if(r&&a)m.both++;if(!r&&!a&&!p.dev[1])m.build++}else A.unresolved++;
   if(w.road>=0)A.road[w.road]++;if(w.army>=0)A.army[w.army]++;o.pairs.forEach((v,q)=>A.pairs[q]+=v);for(const k in o.answers)A.answers[k]=(A.answers[k]||0)+o.answers[k];
   if(man.track!=null){A.siteBy[o.siteBy<0?8:o.siteBy]++;if(o.siteBy>=0&&o.siteBy<4)A.siteAt[o.siteBy][cap(o.siteAt)]++}
   o.fan.forEach((v,k)=>A.fan[k][Math.min(v,399)]++);
   if(o.done>=0){A.done++;A.doneAt+=o.done}A.alive[Math.min(o.end,H)]++;
   const s=A.s,p=w.p[me];s.win[j]=o.winner===me?1:0;s.finish[j]=o.winner===me?o.end:H;s.hit[j]=cap(o.hit[me]);s.first[j]=o.firstHit===me?1:0;s.gross[j]=o.gross[me];s.exposure[j]=o.exposure[me];s.city[j]=cap(o.city[me]);s.site[j]=cap(o.site[me]);s.port[j]=cap(o.port[me]);
   s.bank[j]=o.bank[me];s.lost[j]=o.lost[me];s.blocked[j]=o.blocked[me];s.stolen[j]=o.stolen[me];s.trades[j]=o.trades[me];s.cards[j]=o.cards[me];s.road[j]=w.road===me?1:0;s.army[j]=w.army===me?1:0;s.vp[j]=p.dev[1];s.final[j]=p.total;
   s.star[j]=p.total?M.throughput(p.pip,p.k,cost)*sum(cost):0;
  }
  return A;
 })};
}
function add(a,b){for(const k in b){const v=b[k];if(k==='s'||k==='valid'||k==='why')continue;if(typeof v==='number')a[k]=(a[k]||0)+v;else if(v&&typeof v==='object'){a[k]=a[k]||(Array.isArray(v)?[]:{});add(a[k],v)}}return a}
// Merge batches in any order. The outcome depends only on which trials ran.
function merge(parts,man){
 parts=parts.slice().sort((a,b)=>a.from-b.from);const n=parts.reduce((s,p)=>s+p.to-p.from,0);
 return parts[0].branches.map((_,b)=>{
  const A=structuredClone(parts[0].branches[b]);A.valid=new Uint8Array(n);for(const k of SERIES)A.s[k]=new Float32Array(n);let at=0;
  parts.forEach((p,q)=>{const B=p.branches[b];if(q)add(A,B);A.why=A.why||B.why;A.valid.set(B.valid,at);for(const k of SERIES)A.s[k].set(B.s[k],at);at+=p.to-p.from});
  return A;
 });
}
function quantiles(hist,n,H,ps=[.1,.5,.9]){return ps.map(p=>{let c=0;for(let t=0;t<=H;t++){c+=hist[t];if(c>=p*n-1e-9&&n)return {value:t,censored:false}}return {value:null,censored:true}})}
const restricted=(hist,n,H)=>{let c=0,e=0;for(let t=0;t<H;t++){c+=hist[t];e+=1-c/n}return n?e:null};
// Mean paired difference with its own standard error. Trials invalid in either branch are left out of both.
function paired(a,b,key,sign=1){
 let n=0,s=0,q=0;for(let j=0;j<a.valid.length;j++)if(a.valid[j]&&b.valid[j]){const d=sign*(b.s[key][j]-a.s[key][j]);n++;s+=d;q+=d*d}
 if(!n)return {n:0,mean:null,se:null,lo:null,hi:null};const mean=s/n,se=n>1?Math.sqrt(Math.max(0,q-s*s/n)/(n*(n-1))):null;return {n,mean,se,lo:se==null?null:mean-1.96*se,hi:se==null?null:mean+1.96*se};
}
// Bootstrap the difference of two medians, flagging medians past the horizon.
function medianGap(a,b,key,H,seed,B=200){
 const idx=[];for(let j=0;j<a.valid.length;j++)if(a.valid[j]&&b.valid[j])idx.push(j);const n=idx.length;if(n<20)return {value:null,censored:true};
 const med=(s,pick)=>{const h=new Uint32Array(H+2);for(const j of pick)h[s[j]]++;let c=0;for(let t=0;t<H+2;t++){c+=h[t];if(c>=n/2)return t}};
 const A=med(a.s[key],idx),C=med(b.s[key],idx),d=[];let cens=A>H||C>H;const cap=Math.min(n,4000);
 for(let r=0;r<B;r++){const pick=Array(n);for(let j=0;j<n;j++)pick[j]=idx[Math.floor(randomAt(seed,STREAM.boot,r,j)*n)];d.push(med(b.s[key],pick)-med(a.s[key],pick))}
 d.sort((x,y)=>x-y);return {value:cens?null:C-A,lo:d[Math.floor(B*.025)],hi:d[Math.floor(B*.975)],censored:cens};
}
const MECH={exposure:['gross cards by the horizon',1/36,'cards'],city:['first city',-1,'rolls sooner'],site:['first new settlement',-1,'rolls sooner'],port:['port access',-1,'rolls sooner'],bank:['cards lost to bank exchange',-1,'cards kept'],lost:['discards to sevens',-1,'cards kept'],blocked:['robber blocks',-1,'cards kept'],stolen:['net theft',1,'cards'],trades:['player trades',1,'trades'],cards:['development purchases',1,'cards bought'],road:['longest road',100,'pp more often held'],army:['largest army',100,'pp more often held'],vp:['hidden victory points',1,'points'],final:['closing production',1,'pips']};
/* Three measured differences, each clear of its own error. Every key is signed so that positive helps the player.
   When the result itself is clear, two that point the same way come first, then the largest on the other side (marked against).
   Descriptive, never causal. */
function mechanisms(a,b,outcome='win'){
 const all=Object.entries(MECH).map(([k,[label,f,unit]])=>{const d=paired(a,b,k);return {key:k,label,unit,mean:d.mean*f,se:d.se*Math.abs(f),z:d.se?Math.abs(d.mean/d.se):0}}).filter(d=>d.z>2.6).sort((x,y)=>y.z-x.z),o=paired(a,b,outcome),dir=o.lo>0?1:o.hi<0?-1:0;
 if(!dir)return all.slice(0,3);const same=all.filter(d=>Math.sign(d.mean)===dir),other=all.filter(d=>Math.sign(d.mean)!==dir).map(d=>({...d,against:true})),award=same.findIndex(d=>d.key==='road'||d.key==='army');
 // An award is worth two points, so a clear award change is always named.
 if(award>1)same.unshift(...same.splice(award,1));const lead=same.slice(0,other.length?2:3);return [...lead,...other.slice(0,3-lead.length)];
}
function summarize(branches,man,base){
 const H=man.horizonRolls,all=[man.baseline,...man.alternatives],me=man.observer;
 const rows=branches.map((A,b)=>{
  const n=man.trials-A.illegal-A.errors,seats=[0,1,2,3].map(i=>{const div=v=>n?v/n:null;return {
   win:div(A.wins[i]),first:div(A.firsts[i]),reached:n?1-A.hit[i][H+1]/n:null,hitQ:quantiles(A.hit[i],n,H),finishQ:quantiles(A.win[i],n,H),restricted:restricted(A.hit[i],n,H),
   cityQ:quantiles(A.city[i],n,H)[1],siteQ:quantiles(A.site[i],n,H)[1],portQ:quantiles(A.port[i],n,H)[1],knightQ:quantiles(A.knight[i],n,H)[1],
   expectedGross:div(A.exposure[i]/36),gross:div(A.gross[i]),blocked:div(A.blocked[i]),short:div(A.short[i]),bankLoss:div(A.bank[i]),discards:div(A.lost[i]),theft:div(A.stolen[i]),trades:div(A.trades[i]),opportunities:div(A.chances[i]),
   dev:div(A.cards[i]),road:div(A.road[i]),army:div(A.army[i]),pipsAtTarget:n-A.hit[i][H+1]?A.pipsHit[i]/(n-A.hit[i][H+1]):null,mechanism:A.wins[i]?Object.fromEntries(Object.entries(A.mech[i]).map(([k,v])=>[k,v/A.wins[i]])):null,
   cdf:Array.from({length:H+1},(()=>{let c=0;return (_,t)=>n?(c+=A.hit[i][t])/n:null})()),winCdf:Array.from({length:H+1},(()=>{let c=0;return (_,t)=>n?(c+=A.win[i][t])/n:null})())}});
  const mean=k=>{let s=0,c=0;for(let j=0;j<A.valid.length;j++)if(A.valid[j]){s+=A.s[k][j];c++}return c?s/c:null};
  const ended=[];{let c=0;for(let t=0;t<=H;t++){c+=A.alive[t];ended.push(n-c)}}
  const band=A.fan.map((h,k)=>{const m=h.reduce((s,v)=>s+v,0);if(m<Math.max(5,n*.05))return null;const q=quantiles(h,m,399);return {roll:k*10,trials:m,q:q.map(x=>x.value)}}).filter(Boolean);
  const r={band,pipsCurve:[0,1,2,3].map(i=>Array.from({length:H},(_,t)=>ended[t]>=Math.max(5,n*.05)?A.curve[i][t]/ended[t]:null)),label:all[b].label,branch:all[b],trials:n,illegal:A.illegal,why:A.why,errors:A.errors,unresolved:n?A.unresolved/n:null,targetUnresolved:n?1-A.firsts.reduce((s,v)=>s+v,0)/n:null,seats,star:mean('star'),
   pairs:A.pairs.map(v=>n?v/n:null),answers:A.answers,completed:all[b].type==='priority'||all[b].then?{share:n?A.done/n:null,meanRoll:A.done?A.doneAt/A.done:null}:null,
   site:man.track!=null?{node:man.track,by:A.siteBy.slice(0,4).map(v=>n?v/n:null),closed:n?A.siteBy.slice(4,8).reduce((s,v)=>s+v,0)/n:null,open:n?A.siteBy[8]/n:null,when:[0,1,2,3].map(i=>quantiles(A.siteAt[i],A.siteBy[i],H)[1])}:null};
  if(b){const a=branches[0];r.delta={win:paired(a,A,'win'),first:paired(a,A,'first'),time:paired(a,A,'hit',-1),gross:paired(a,A,'exposure'),star:paired(a,A,'star'),median:medianGap(a,A,'hit',H,man.seed)};for(const k of ['mean','se','lo','hi'])if(r.delta.gross[k]!=null)r.delta.gross[k]/=36;r.why3=mechanisms(a,A,man.mode==='race'?'win':'first')}
  return r;
 });
 const errors=rows.reduce((s,r)=>s+r.errors,0);
 return {engine:ENGINE,manifest:man,visibility:man.knowledge,publishable:errors===0,errors,branches:rows,evidence:base.evidence||null,
  limits:['Results are conditional on the listed policies. They are not validated predictions.','Sampling error excludes policy, hidden-hand and rules uncertainty.',...(man.knowledge==='hindsight'?['Uses recorded hidden cards. Do not grade a decision with this result.']:[])]};
}
// Run everything here. Workers use batch() and merge() instead and reach the same result.
function run(base,manifest,size=256){const man=normalize(manifest),parts=[];for(let f=0;f<man.trials;f+=size)parts.push(batch(base,man,f,Math.min(man.trials,f+size)));return summarize(merge(parts,man),man,base)}
module.exports={ENGINE,PRESETS,DEFAULTS,GOALS,normalize,drawWorld,play,outcome,batch,merge,summarize,run,paired,quantiles,restricted,medianGap,same};
