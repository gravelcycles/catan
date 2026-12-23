/* Event-sourced replay. Events are the source of truth; states are derived and cached every 24 events.
   The same reducer serves the true record and one seat's redacted view of it. */
'use strict';
const X=require('./rules');
const {zero,sum,COST}=X;
const STEP=24;
const minus=(a,b)=>a.map((v,r)=>v-b[r]);
// Apply a hand change. A null change means the cards are not known to this reader.
function shift(w,i,delta,n){
 const p=w.p[i];p.n+=n??sum(delta);
 if(p.hand&&delta){p.hand=p.hand.map((v,r)=>v+delta[r]);if(p.hand.some(v=>v<0))p.hand=null}
 else if(!delta&&n!==0)p.hand=null;
 if(p.n===0)p.hand=zero();
}
const toBank=(w,delta)=>{if(w.bank)w.bank=delta?w.bank.map((v,r)=>v+delta[r]):null;if(w.bank&&w.bank.some(v=>v<0||v>19))w.bank=null};
/* reduce(state, event) mutates and returns the state. It records what happened, without judging legality.
   priv is present only for readers entitled to it. */
function reduce(w,ev){
 const {kind,actor:i,pub:o={},priv}=ev,p=i==null?null:w.p[i];
 const spend=c=>{shift(w,i,c.map(v=>-v));toBank(w,c)};
 const ready=()=>{if(w.phase==='setup')return;w.pend=0;if(kind!=='road')w.free=0;if(kind!=='robber'&&kind!=='steal'&&kind!=='discard'){w.need=[0,0,0,0];w.stealing=false;X.resume(w)}};
 switch(kind){
 case 'settle':
  ready();if(!o.free)spend(COST.settle);X.putSettlement(w,i,o.node);
  if(w.phase==='setup'){w.setup++;if(o.grant){shift(w,i,o.grant);toBank(w,o.grant.map(v=>-v))}else if(p.sites.length===2)w.owed={seat:i,node:o.node};w.act=i}break;
 case 'road':
  ready();if(!o.free)spend(COST.road);else if(w.free)w.free--;X.putRoad(w,i,o.edge);
  if(w.phase==='setup'){w.setup++;if(w.setup>=16){w.act=0;w.turn=0;X.startTurn(w)}else w.act=X.SETUP[w.setup>>1]}break;
 case 'grant':shift(w,i,o.cards);toBank(w,o.cards.map(v=>-v));w.owed=null;break;
 case 'city':ready();spend(COST.city);X.putCity(w,i,o.node);break;
 case 'turn':if(w.phase!=='setup'){w.turn++;w.act=i;X.startTurn(w)}else w.act=i;break;
 case 'roll':{
  w.act=i;w.free=0;w.pend=0;w.roll++;w.rolled=true;w.last=o.dice[0]+o.dice[1];
  for(let j=0;j<4;j++)shift(w,j,o.got[j]);
  toBank(w,zero().map((_,r)=>-o.got.reduce((s,g)=>s+g[r],0)));
  if(w.last===7){w.need=w.p.map(q=>q.n>7?q.n>>1:0);w.phase=w.need.some(Boolean)?'discard':'robber'}else w.phase='tradeBuild';break}
 case 'discard':{
  const c=o.cards||priv?.cards||null;shift(w,i,c&&c.map(v=>-v),-o.n);toBank(w,c);w.need[i]=0;
  if(!w.need.some(Boolean)&&w.phase==='discard')w.phase='robber';break}
 case 'robber':w.need=[0,0,0,0];w.robber=o.tile;w.phase='robber';w.stealing=X.victims(w,i).length>0;if(!w.stealing)X.resume(w);break;
 case 'steal':{
  const c=priv?zero():null;if(c)c[priv.card]=1;shift(w,o.from,c&&c.map(v=>-v),-1);shift(w,i,c,1);w.stealing=false;X.resume(w);break}
 case 'bank':ready();shift(w,i,o.give?minus(o.get,o.give):null,o.give?undefined:o.net);toBank(w,o.give?minus(o.give,o.get):null);break;
 case 'trade':{ready();const d=o.give&&o.get?minus(o.get,o.give):null;shift(w,i,d,d?undefined:o.net);shift(w,o.with,d&&d.map(v=>-v),d?undefined:-o.net);break}
 case 'buy':
  ready();spend(COST.dev);w.deckN--;p.dn++;p.fn++;
  if(priv&&priv.card!=null){if(p.dev){p.dev[priv.card]++;p.fresh[priv.card]++}}else p.dev=null;break;
 case 'play':
  ready();p.dn--;p.used[o.card]++;w.played=true;if(p.dev){p.dev[o.card]--;if(p.dev[o.card]<0)p.dev=null}
  if(p.dn===0){p.dev=zero();p.fresh=zero()}
  if(o.card===0){X.awardArmy(w);w.phase='robber';w.stealing=false}
  if(o.card===2||o.card===4)w.pend=o.card;if(o.card===3)w.free=2;break;
 case 'mono':{
w.pend=0;let all=0;const c=n=>{if(o.r==null)return null;const v=zero();v[o.r]=n;return v};for(let j=0;j<4;j++)if(j!==i&&o.took[j]){shift(w,j,c(-o.took[j]),-o.took[j]);all+=o.took[j]}
  if(all)shift(w,i,c(all),all);break}
 case 'plenty':w.pend=0;shift(w,i,o.get);toBank(w,o.get.map(v=>-v));break;
 // Repairs for records that cannot be explained by a rule. The count is public, the cards are not.
 case 'adjust':shift(w,i,priv?priv.delta:null,o.n);toBank(w,priv?priv.delta.map(v=>-v):null);break;
 case 'sync':if(ev.prov==='corrected'&&o.n!==p.n){w.bank=null;if(!priv?.hand)p.hand=null}if(priv?.hand){p.hand=priv.hand.slice();p.n=sum(p.hand)}else p.n=o.n;if(priv?.dev){p.dev=priv.dev.slice();p.dn=sum(p.dev)}if(o.bank)w.bank=o.bank.slice();break;
 case 'award':if(o.road!==undefined)w.road=o.road;if(o.army!==undefined)w.army=o.army;break;
 case 'end':w.winner=o.winner;w.phase='end';break;
 default:throw new Error('Unknown event kind '+kind+'.');
 }
 // A turn that has built past 16 placements cannot still be in setup.
 if(w.bank&&w.p.every(q=>q.hand)&&w.bank.some((v,r)=>v!==19-w.p.reduce((s,q)=>s+q.hand[r],0)))w.bank=zero().map((_,r)=>19-w.p.reduce((s,q)=>s+q.hand[r],0));
 return w;
}
// Strip private payloads from events seat i did not witness.
const redact=(events,seat)=>events.map(ev=>!ev.priv||ev.see?.includes(seat)?ev:(({priv,see,...rest})=>rest)(ev));
/* game: {position, start?, events, order, ...}. start is an optional midgame world for manual records. */
class Timeline{
 constructor(game,events=game.events){
  this.game=game;this.events=events;this.cache=new Map();this.base=game.start?X.clone(game.start):X.create(game.position);
  this.cache.set(0,this.base);this.rollAt=[];events.forEach((e,n)=>{if(e.kind==='roll')this.rollAt.push(n)});
 }
 get length(){return this.events.length}
 // State at the boundary immediately before event n. The caller owns the copy.
 at(n){
  if(!Number.isInteger(n)||n<0||n>this.events.length)throw new Error('Choose an event from 0 to '+this.events.length+'.');
  let k=n-n%STEP;while(!this.cache.has(k))k-=STEP;
  let w=X.clone(this.cache.get(k));
  for(;k<n;k++){reduce(w,this.events[k]);if((k+1)%STEP===0&&!this.cache.has(k+1))this.cache.set(k+1,X.clone(w))}
  return w;
 }
 cursor(n){const w=this.at(n);return {event:n,rollCount:w.roll,phase:w.phase==='setup'||w.phase==='end'?w.phase:w.phase,active:w.act}}
 // The reference checkpoint t is immediately before roll t+1, after every earlier action.
 checkpoint(t){return t<this.rollAt.length?this.rollAt[t]:this.events.length}
}
/* What seat i could know at event n: a redacted state plus the redacted prefix. Nothing later is read. */
function viewFor(game,seat,n){
 const prefix=redact(game.events.slice(0,n),seat),t=new Timeline({...game,start:game.start&&hideStart(game.start,seat)},prefix);
 return {seat,event:n,world:t.at(n),observations:prefix,start:game.start?hideStart(game.start,seat):null,position:game.position};
}
function hideStart(w,seat){const c=X.clone(w);c.p.forEach((p,i)=>{if(i!==seat){if(p.n)p.hand=null;if(p.dn){p.dev=null}p.fresh=zero()}});if(c.p.some(p=>!p.hand)&&!w.bankPublic)c.bank=w.bank?w.bank.slice():null;c.deck=null;return c}
module.exports={reduce,redact,Timeline,viewFor,shift,minus};
