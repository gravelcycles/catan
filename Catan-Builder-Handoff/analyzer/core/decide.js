/* Decision review: the recorded choice at a boundary, its legal alternatives, and fair paired comparisons. */
'use strict';
const X=require('./rules'),Z=require('./sim'),B=require('./belief'),P=require('./policy'),S=require('../../src/space'),M=require('../../src/model');
const {Timeline,viewFor}=require('./replay');
const {zero,sum}=X;
const letters=v=>v.map((n,r)=>n?n+' '+M.names[r].toLowerCase():'').filter(Boolean).join(' + ')||'nothing';
const seatName=i=>'Seat '+(i+1);
const SKIP=new Set(['turn','roll','grant','sync','adjust','award','end','discard']);
// Convert one recorded event to an action the engine can replay. Luck in the event is never carried over.
function asAction(e){const o=e.pub;switch(e.kind){
 case 'settle':return {t:'settle',n:o.node};case 'road':return {t:'road',e:o.edge};case 'city':return {t:'city',n:o.node};case 'buy':return {t:'buy'};
 case 'bank':{if(!o.give)return null;const g=o.give.findIndex(Boolean),r=o.get.findIndex(Boolean);return sum(o.get)===1&&o.give.filter(Boolean).length===1?{t:'bank',give:g,get:r}:null}
 case 'trade':return o.give?{t:'trade',with:o.with,give:o.give,get:o.get}:null;case 'play':return {t:'play',c:o.card};case 'mono':return o.r==null?null:{t:'mono',r:o.r};case 'plenty':return {t:'plenty',get:o.get};
 case 'robber':return {t:'robber',tile:o.tile};case 'steal':return {t:'steal',from:o.from};case 'roll':return {t:'roll'};case 'turn':return {t:'end'};default:return null}}
function describe(a,w){
 const e=x=>X.map.edges[x].join('–');switch(a.t){
 case 'settle':return 'Settle node '+a.n;case 'road':return 'Road '+e(a.e);case 'city':return 'City at node '+a.n;case 'buy':return 'Buy a development card';
 case 'bank':return 'Bank: '+(w?w.p[w.act].k[a.give]+' ':'')+M.names[a.give].toLowerCase()+' for 1 '+M.names[a.get].toLowerCase();
 case 'trade':return 'Trade '+letters(a.give)+' for '+letters(a.get)+' with '+seatName(a.with);case 'offer':return 'Offer '+M.names[a.give].toLowerCase()+' for '+M.names[a.get].toLowerCase()+(a.to!=null?' to '+seatName(a.to):'');
 case 'play':return 'Play '+X.DEV[a.c];case 'mono':return 'Name '+M.names[a.r].toLowerCase();case 'plenty':return 'Take '+letters(a.get);
 case 'robber':return 'Robber to hex '+(a.tile+1)+(w?' ('+w.b.labels[a.tile]+')':'');case 'steal':return 'Steal from '+seatName(a.from);case 'roll':return 'Roll the dice';case 'end':return 'End the turn';default:return a.t}}
const COSTS={settle:X.COST.settle,road:X.COST.road,city:X.COST.city,buy:X.COST.dev};
/* The recorded choice at event n. Consecutive steps that only make sense together, such as an exchange
   followed by the build it paid for, are pinned as one line. */
function historical(game,n){
 const ev=game.events,out=[];let k=n;const actor=k<ev.length?(ev[k].kind==='turn'?null:ev[k].actor):null;
 if(k>=ev.length||ev[k].kind==='end')return null;const w=new Timeline(game).at(n);if(ev[k].kind==='turn')return {actor:w.act,actions:w.rolled?[{t:'end'}]:[],events:[k],label:'End the turn',w};
 if(ev[k].kind==='roll'&&w.act===ev[k].actor)return {actor,actions:[{t:'roll'}],events:[k],label:'Roll the dice',w};
 if(SKIP.has(ev[k].kind))return null;
 for(;k<ev.length&&out.length<8;k++){const e=ev[k];if(e.actor!==actor||SKIP.has(e.kind))break;const a=asAction(e);if(!a)break;out.push([a,k]);
  const joint=['bank','trade'].includes(e.kind)||(e.kind==='play'&&e.pub.card!==1)||(e.kind==='robber')||(e.kind==='mono')||(e.kind==='plenty')||(w.phase==='setup'&&e.kind==='settle');
  if(e.kind==='steal'||(!joint&&!(e.kind==='road'&&e.pub.free&&ev[k+1]?.kind==='road'&&ev[k+1].pub.free&&w.phase!=='setup')))break;
  if(e.kind==='mono'||e.kind==='plenty'){break}
 }
 return out.length?{actor,actions:out.map(x=>x[0]),events:out.map(x=>x[1]),label:out.map(x=>describe(x[0],w)).join(', then '),w}:null;
}
// Points where a seat made a consequential choice. Used by the review timeline.
const decisions=game=>game.events.flatMap((e,n)=>['settle','road','city','buy','trade','bank','play','robber'].includes(e.kind)?[{n,seat:e.actor,kind:e.kind}]:[]);
/* Affordable moves and plausible priorities for the active seat, using its own view.
   Moves reachable through bank exchanges list the exchange first. */
function alternatives(view){
 const w=view.world,i=view.seat,v=X.viewOf(w,i),out=[],seen=new Set();
 const push=(b,cost,why,rank=0)=>{const k=JSON.stringify([b.type,b.actions,b.goal,b.node]);if(!seen.has(k)){seen.add(k);out.push({...b,cost,why,rank})}};
 if(w.act!==i&&w.phase!=='discard')return out;
 if(w.phase==='setup'){
  const sc=X.legalActions(v);if(w.setup%2===0)for(const a of sc.map(a=>({a,z:P.siteValue(v,a.n,w.p[i].sites[0])})).sort((x,y)=>y.z-x.z).slice(0,12))push({type:'action',actions:[a.a],label:'Open at node '+a.a.n},zero(),w.b.pips[a.a.n]+' pips',a.z);
  else for(const a of sc)push({type:'action',actions:[a],label:describe(a,w)},zero(),'Free opening road');return out;
 }
 const own=v.me.hand;if(!own)return out;
 const legal=X.legalActions(v);
 for(const a of legal){if(a.t==='discard'||a.t==='offer')continue;if(a.t==='end'){push({type:'action',actions:[a],label:'Save and end the turn'},zero(),'Keep '+v.me.n+' cards',3);continue}
  if(a.t==='roll'){push({type:'action',actions:[a],label:'Roll now, keep any card'},zero(),'',2);continue}
  if(a.t==='bank')continue;let rank=0;if(a.t==='settle')rank=5+w.b.pips[a.n]/10;if(a.t==='city')rank=5+w.b.pips[a.n]/10;if(a.t==='buy')rank=3.5;if(a.t==='play')rank=4;if(a.t==='steal')rank=1;
  if(a.t==='robber'){let z=0;for(const n of w.b.nodesOf[a.tile]){const j=w.occ[n];if(j>=0)z+=(j===i?-2:1)*(w.b.tiles[a.tile]?6-Math.abs(7-w.b.tiles[a.tile][0]):0)*(w.city[n]?2:1)}rank=z/5}
  if(a.t==='road'){const near=X.map.edges[a.e].map(n=>w.occ[n]<0&&X.openNode(w,n)?w.b.pips[n]:0);rank=Math.max(...near)/8}
  push({type:'action',actions:[a],label:describe(a,w)},COSTS[a.t]||zero(),w.free&&a.t==='road'?'Free road':'',rank);
 }
 if(w.phase==='tradeBuild'&&!w.free&&!w.pend){
  const builds=[];if(v.p[i].nC<4)for(const n of v.p[i].sites)if(!w.city[n])builds.push({t:'city',n});if(v.p[i].nS<5)for(let n=1;n<=54;n++)if(X.settleOK(w,i,n))builds.push({t:'settle',n});if(w.deckN)builds.push({t:'buy'});
  const rt=S.sites(w.b,w.roads,w.occ,i,3).filter(a=>a.roads).slice(0,3);for(const r of rt)builds.push({t:'road',e:r.path[0],to:r.id});
  for(const b of builds){const c=COSTS[b.t],h=own.slice(),pre=[];if(X.covers(h,c))continue;if(!M.canPay(h,c,v.me.k))continue;const bank=v.bank?.slice()||[19,19,19,19,19];let bad=false;
   while(!X.covers(h,c)){let get=0;while(h[get]>=c[get])get++;let give=-1;for(let r=0;r<5;r++)if(h[r]-c[r]>=v.me.k[r]&&(give<0||v.me.k[r]<v.me.k[give]||v.me.k[r]===v.me.k[give]&&h[r]-c[r]>h[give]-c[give]))give=r;if(give<0||!bank[get]){bad=true;break}h[give]-=v.me.k[give];h[get]++;bank[get]--;pre.push({t:'bank',give,get})}
   if(!bad){const {to,...act}=b;push({type:'action',actions:[...pre,act],label:pre.map(p=>describe(p,w)).join(', ')+', then '+describe(act,w)},c,'Uses the bank',4+(b.n?w.b.pips[b.n]/10:0))}}
 }
 if(w.phase==='tradeBuild'||w.phase==='preRoll')for(const [g,l] of [['city','Save for a city'],['settle','Head for the next settlement'],['port','Head for a port'],['dev','Buy development cards'],['road','Go for longest road'],['army','Go for largest army']]){
  if(g==='city'&&(v.p[i].nC>=4||!v.p[i].nS))continue;if(g==='port'&&!S.sites(w.b,w.roads,w.occ,i,4).some(a=>a.port!=='-'))continue;
  push({type:'priority',goal:g,label:l,limit:40},null,'Priority for up to 40 rolls, then adaptive play',1);
 }
 return out.sort((a,b)=>b.rank-a.rank);
}
// Which seat decides at n. Everything a run needs, without touching any later event.
function base(game,n,seat,knowledge,opt){return knowledge==='hindsight'?B.hindsightBase(new Timeline(game).at(n)):B.playerBase(viewFor(game,seat,n),opt)}
/* Two-stage search. Finalists are chosen on one set of seeds and evaluated on another,
   so the winner is not picked by the same luck that made it look good. */
function shortlist(b,man,list,{trials=200,keep=4}={}){
 const r=Z.run(b,{...man,trials,seed:(man.seed^0x5bd1e995)>>>0,alternatives:list});
 const key=man.mode==='race'?'win':'first';return r.branches.slice(1).map((x,i)=>({x,i,d:x.delta[key].mean??-9})).filter(o=>!o.x.illegal||o.x.trials>trials/2).sort((p,q)=>q.d-p.d).slice(0,keep).map(o=>({...list[o.i],preview:o.d}));
}
const SENSITIVITY=[['As chosen',{}],['No player trades',{tradeOpportunity:0}],['Trades on 10% of turns',{tradeOpportunity:.1}],['Trades on 25% of turns',{tradeOpportunity:.25}],['Robber stays put',{robber:'static'}],['Robber hunts the leader',{robber:'leader'}],['Rivals expand more',{rivals:'expander-1'}],['Rivals build more',{rivals:'builder-1'}],['Points-heavy hidden cards',{devPrior:'vpHeavy'}]];
// Rerun one comparison under other assumptions, keeping only informative rows.
function sensitivityManifests(man){return SENSITIVITY.map(([label,{rivals,...o}])=>({label,man:{...man,...o,policies:rivals?man.policies.map((p,i)=>i===man.observer?p:rivals):man.policies}})).filter(({label,man:m},i)=>i===0||!Z.same(m,man)&&!(label==='Points-heavy hidden cards'&&man.knowledge==='hindsight'))}
function verdict(rows,key='win'){
 const clear=rows.filter(r=>r.d.se!=null&&Math.abs(r.d.mean)>1.96*r.d.se),pos=clear.filter(r=>r.d.mean>0).length,neg=clear.length-pos;
 return !clear.length?'No setting shows a difference larger than its sampling error.':pos&&neg?'The preferred choice changes with the assumptions.':clear.length===rows.length?'The same choice is ahead under every tested setting.':'The same choice is ahead wherever a difference is clear ('+clear.length+' of '+rows.length+' settings).';
}
/* Static partner matrix: how often one seat's surplus meets another's shortage for a chosen recipe, per 36 rolls. */
function partners(w,recipe=X.COST.settle){
 return [0,1,2,3].map(i=>[0,1,2,3].map(j=>{if(i===j)return null;const a=w.p[i],b=w.p[j],need=p=>{const s=p.total/sum(recipe);return recipe.map((c,r)=>c*s-p.pip[r])},A=need(a),C=need(b);let give=0,get=0;for(let r=0;r<5;r++){give+=Math.max(0,Math.min(-A[r],C[r]));get+=Math.max(0,Math.min(A[r],-C[r]))}return Math.min(give,get)}));
}
/* Neighbouring bank exchanges can be made in either order with the same result, so order alone is not an alternative. */
function signature(actions){const out=[];let run=[];for(const a of [...(actions||[]),null]){const k=JSON.stringify(a);if(a?.t==='bank')run.push(k);else{out.push(...run.sort());run=[];if(a)out.push(k)}}return out.join()}
const without=(list,actions)=>actions?list.filter(a=>!a.actions||signature(a.actions)!==signature(actions)):list;
module.exports={signature,without,asAction,describe,historical,decisions,alternatives,base,shortlist,sensitivityManifests,verdict,partners,letters,seatName};
