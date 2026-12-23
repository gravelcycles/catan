/* Historical Colonist eventHistory v0 to normalized events. Reads local text only.
   The bundled reference reader validates shape and geometry first; this module then explains every state change. */
'use strict';
const R=require('../../src/replay'),M=require('../../src/model'),X=require('./rules');
const {reduce,Timeline,minus}=require('./replay');
const {zero,sum}=X;
const entries=o=>Object.entries(o??{});
const diag=(severity,code,message,extra={})=>({severity,code,message,...extra});
class ImportError extends Error{constructor(d){super(d.message);this.diagnostic=d;this.code=d.code}}
const vec=cards=>{const v=zero();for(const c of cards)v[c-1]++;return v};
const known=(cards,lo,hi)=>Array.isArray(cards)&&cards.length<=95&&cards.every(c=>Number.isInteger(c)&&c>=lo&&c<=hi);
const devs=cards=>{const v=zero();for(const c of cards)v[c-11]++;return v};
const CODES=[[/no larger than|up to 8 MiB/,'FILE_SIZE'],[/web link/,'LINK_ONLY'],[/Invalid JSON/,'BAD_JSON'],[/Missing eventHistory/,'NO_EVENTS'],[/version/i,'VERSION'],[/playOrder/,'SEATS'],[/Unsupported (?:mode|ext|scen|map|vic|card|max)/,'VARIANT'],
 [/inventory|port layout/,'INVENTORY'],[/coordinates|opening map|Port off/,'GEOMETRY'],[/Opening|opening|placements/,'SETUP'],[/Impossible|Conflicting|Unknown|removed|reset|downgraded|Piece counts/,'CONTRADICTION'],[/dice|roll|die/i,'DICE']];
function wrap(e){
 const code=CODES.find(([re])=>re.test(e.message))?.[1]||'STRUCTURE';
 const recovery=code==='LINK_ONLY'?'Choose a JSON file you may analyze, or rebuild the position by hand.':code==='VARIANT'||code==='INVENTORY'?'Only standard four-player base games are supported. Enter a position by hand to use the economic tools.':'Check that the file is complete, or rebuild the position by hand.';
 return new ImportError(diag('error',code,e.message,{field:null,recovery,permits:[]}));
}
function decode(raw){
 let ref;try{ref=R.read(raw)}catch(e){throw wrap(e)}
 if(typeof raw==='string')raw=JSON.parse(raw.replace(/^\uFEFF/,''));
 const d=raw.data??raw,h=d.eventHistory,init=h.initialState,g=R.geometry(init.mapState),order=d.playOrder.slice();
 const seat=c=>order.indexOf(c),events=[],diagnostics=ref.warnings.map(m=>diag('warning',/winner/.test(m)?'NO_WINNER':/Version/.test(m)?'VERSION_INFERRED':/payout/.test(m)?'PAYOUT_GAP':'CHECK',m));
 const w=X.create(ref.position);let src=-1;
 w.robber=ref.frames[0].robber??w.b.desert;
 const r0=init.mechanicRobberState?.locationTileIndex;if(r0!=null)w.robber=g.ts.get(String(r0));
 const start=w.robber!==w.b.desert?X.clone(w):null;
 function push(ev,prov='recorded'){
  const e={seq:events.length,src,roll:w.roll,...ev,prov};if(!e.priv){delete e.priv;delete e.see}
  events.push(e);reduce(w,e);return e;
 }
 const rec=order.map(()=>({hand:null,n:0,seen:false,dev:[],dn:0,used:[]}));
 function takeHands(a,first){
  const got=[];
  for(const [i,c] of order.entries()){
   const f=a.playerStates?.[c]?.resourceCards?.cards;
   if(f!==undefined){rec[i].hand=known(f,1,5)?vec(f):null;rec[i].n=Array.isArray(f)?f.length:null;rec[i].seen=true;got.push(i)}
  }
  return first?[]:got;
 }
 takeHands(init,true);
 // The bank's stock is public, so its change reveals exchanges even when a rival's hand is hidden.
 const stockOf=a=>{const o=a.bankState?.resourceCards;if(!o)return null;const v=[1,2,3,4,5].map(k=>o[k]);return v.every(n=>Number.isInteger(n)&&n>=0&&n<=19)?v:null};
 let stock=stockOf(init),stockMove=null;
 for(const [i,c] of order.entries()){const dv=init.mechanicDevelopmentCardsState?.players?.[c];if(dv?.developmentCardsUsed)rec[i].used=dv.developmentCardsUsed.slice()}
 for(const [pos,e] of h.events.entries()){
  src=pos;const a=e.stateChange,logs=entries(a.gameLogState).map(([,v])=>v?.text).filter(Boolean),of=t=>logs.filter(l=>l.type===t);
  const before=events.length,nextStock=stockOf(a);stockMove=stock&&nextStock?minus(nextStock,stock):null;if(nextStock)stock=nextStock;
  const nextColor=a.currentState?.currentTurnPlayerColor,rollLog=of(10)[0];
  if(rollLog){
   const i=seat(rollLog.playerColor);if(w.phase!=='setup'&&(i!==w.act||w.rolled))push({kind:'turn',actor:i,pub:{}},'inferred');
   const dice=[rollLog.firstDice,rollLog.secondDice],got=[zero(),zero(),zero(),zero()],held=w.bank;
   for(const l of of(47))if(l.distributionType===1)for(const c of l.cardsToBroadcast)got[seat(l.playerColor)][c-1]++;
   const {due,short}=X.payout(w,dice[0]+dice[1],held);
   // A recorded short supply takes precedence over the derived bank.
   for(const l of of(48)){const r=l.cardEnum-1;if(r>=0&&r<5&&Number.isInteger(l.bankCount)&&l.bankCount>=0){
    const all=X.payout(w,dice[0]+dice[1],null).due,tot=all.reduce((s,v)=>s+v[r],0),n=all.filter(v=>v[r]).length;
    if(tot>l.bankCount)for(let j=0;j<4;j++){const paid=n>1?0:Math.min(all[j][r],l.bankCount);due[j][r]=paid;short[j][r]=all[j][r]-paid}
   }}
   const bad=due.some((v,j)=>v.some((n,r)=>n!==got[j][r]));
   if(bad)diagnostics.push(diag('warning','PAYOUT_GAP','Logged production differs from the board at roll '+(w.roll+1)+'.',{event:pos,roll:w.roll+1,field:'gameLogState',expected:due,observed:got,permits:['geometry','replay','ledger with residual'],recovery:'Inspect the residual column for this roll.'}));
   push({kind:'roll',actor:i,pub:{dice,got,short:short.some(sum)?short:null}});
  }
  // Development cards. Growth of the used pile is a play; growth of the held pile or a type 1 log is a purchase.
  const plays=[],buys=[];
  for(const [i,c] of order.entries()){
   const dv=a.mechanicDevelopmentCardsState?.players?.[c];const R0=rec[i];let played=[];
   if(dv?.developmentCardsUsed!==undefined){const old=R0.used.slice();played=dv.developmentCardsUsed.filter(k=>{const j=old.indexOf(k);if(j<0)return true;old.splice(j,1);return false});R0.used=dv.developmentCardsUsed.slice()}
   for(const k of played)plays.push([i,k-11]);
   const cards=dv?.developmentCards?.cards;let gained=0,kinds=null;
   if(cards!==undefined){
    const ok=known(cards,11,15),n=Array.isArray(cards)?cards.length:R0.dn;gained=n-R0.dn+played.filter(k=>k!==12).length;
    if(ok&&R0.dev){kinds=minus(devs(cards),devs(R0.dev));for(const k of played)kinds[k-11]++}
    R0.dev=ok?cards.slice():null;R0.dn=n;
   }else if(played.length){R0.dn-=played.length;if(R0.dev)for(const k of played){const j=R0.dev.indexOf(k);if(j>=0)R0.dev.splice(j,1)}}
   if(!gained&&cards===undefined)for(const l of of(1))if(seat(l.playerColor)===i){gained++;R0.dn++;R0.dev=null}
   for(let n=0;n<gained;n++){let card=null;if(kinds){card=kinds.findIndex(v=>v>0);if(card>=0)kinds[card]--;else card=null}buys.push([i,card])}
  }
  for(const [i,c] of plays)if(c!==1)push({kind:'play',actor:i,pub:{card:c}});
  if(a.mechanicRobberState?.locationTileIndex!=null){const tile=g.ts.get(String(a.mechanicRobberState.locationTileIndex));if(tile!==w.robber||w.phase==='robber'){
   // Discards are resolved before the robber moves, even when one patch holds both.
   settleHands('discard');push({kind:'robber',actor:w.act,pub:{tile}})}}
  const built=[];
  for(const [ref,v] of entries(a.mapState?.tileCornerStates)){const n=g.ns.get(ref),i=v.owner===undefined?w.occ[n]:seat(v.owner);if(w.occ[n]<0&&i>=0)built.push(['settle',i,n]);if((v.buildingType??1)===2&&!w.city[n])built.push(['city',i,n])}
  const roads=[];for(const [ref,v] of entries(a.mapState?.tileEdgeStates)){if(v.owner===undefined)continue;const x=g.es.get(ref);if(w.roads[x]<0)roads.push(['road',seat(v.owner),x])}
  const touched=takeHands(a);
  // Purchases may depend on exchanges in the same patch, so explain exchanges first when the cards would not cover.
  const costs=order.map(()=>zero());
  for(const [k,i,x] of built)if(w.phase!=='setup'){const c=k==='city'?X.COST.city:X.COST.settle;c.forEach((v,r)=>costs[i][r]+=v)}
  {let f=w.free;for(const [,i] of roads)if(w.phase!=='setup'){if(f>0)f--;else X.COST.road.forEach((v,r)=>costs[i][r]+=v)}}
  for(const [i] of buys)X.COST.dev.forEach((v,r)=>costs[i][r]+=v);
  explain(costs);
  for(const [k,i,x] of built){
   const setup=w.phase==='setup',ev={kind:k,actor:i,pub:{node:x}};if(setup)ev.pub.free=true;
   if(setup&&k==='settle'&&w.p[i].sites.length===1&&touched.includes(i)&&rec[i].hand&&sum(rec[i].hand))ev.pub.grant=rec[i].hand.slice();
   push(ev);
  }
  for(const [k,i,x] of roads)push({kind:k,actor:i,pub:w.phase==='setup'||w.free>0?{edge:x,free:true}:{edge:x}});
  for(const [i,card] of buys)push(card==null?{kind:'buy',actor:i,pub:{}}:{kind:'buy',actor:i,pub:{},priv:{card},see:[i]});
  for(const l of of(47))if(l.distributionType===0&&w.owed&&Array.isArray(l.cardsToBroadcast)&&seat(l.playerColor)===w.owed.seat)push({kind:'grant',actor:w.owed.seat,pub:{cards:vec(l.cardsToBroadcast)}});
  repair();
  if(nextColor!=null&&w.phase!=='setup'&&seat(nextColor)>=0&&seat(nextColor)!==w.act)push({kind:'turn',actor:seat(nextColor),pub:{}});
  checkAwards(a);
  for(let n=before;n<events.length;n++)events[n].src=pos;

  // Difference between the recorded hand and the replayed hand, after planned purchases are set aside.
  function rest(i,costs){const p=w.p[i];if(!touched.includes(i))return null;const t=rec[i];return {n:t.n==null?0:t.n-p.n+(costs?sum(costs[i]):0),c:t.hand&&p.hand?minus(t.hand,p.hand).map((v,r)=>v+(costs?costs[i][r]:0)):null}}
  function settleHands(){
   if(!w.need.some(Boolean))return;takeHands(a);const saw=order.map((c,i)=>i).filter(i=>a.playerStates?.[order[i]]?.resourceCards?.cards!==undefined);
   for(const l of of(55)){const i=seat(l.playerColor),c=known(l.cardEnums,1,5)?vec(l.cardEnums):null;if(i>=0&&w.need[i])push({kind:'discard',actor:i,pub:{n:l.cardEnums?.length??w.need[i],cards:c}})}
   return saw;
  }
  function explain(costs){
   settleHands();
   const x=order.map((_,i)=>rest(i,costs));
   for(let i=0;i<4;i++)if(w.need[i]&&x[i]&&x[i].n===-w.need[i]&&!of(116).length){
    const c=x[i].c?.every(v=>v<=0)?x[i].c.map(v=>-v):null;push(c?{kind:'discard',actor:i,pub:{n:w.need[i]},priv:{cards:c},see:[i]}:{kind:'discard',actor:i,pub:{n:w.need[i]}});x[i]={n:0,c:zero()};
   }
   const i=w.act,me=x[i];
   if(w.pend===2&&me&&me.n>0){
    // Counts are public. The resource comes from any hand this file shows; otherwise it stays unknown.
    const took=x.map((v,j)=>j===i||!v?0:-v.n),r=me.c?me.c.findIndex(v=>v>0):x.map((v,j)=>j!==i&&v?.c?v.c.findIndex(n=>n<0):-1).find(v=>v>=0)??null;
    if(took.every(n=>n>=0)&&sum4(took)===me.n){push({kind:'mono',actor:i,pub:{r,took}});return}
   }
   if(w.pend===4&&me&&me.n>0){const got=me.c??(stockMove?stockMove.map((v,r)=>costs[i][r]-v):null);if(got&&got.every(v=>v>=0)){push({kind:'plenty',actor:i,pub:{get:got.slice()}});return}}
   for(const l of of(115)){
    const from=seat(l.playerColor),to=seat(l.acceptingPlayerColor);if(from<0||to<0)continue;const u=x[from]?.c?x[from].c:x[to]?.c?.map(v=>-v);
    if(u&&u.some(Boolean)){push({kind:'trade',actor:from,pub:{with:to,give:u.map(v=>Math.max(-v,0)),get:u.map(v=>Math.max(v,0))}})}
    else if(x[from])push({kind:'trade',actor:from,pub:{with:to,give:null,get:null,net:x[from].n}});
    x[from]=x[to]=null;
   }
   const swapped=j=>rest(j,costs)?.c??(stockMove?stockMove.map((v,r)=>costs[j][r]-v):null);
   for(const l of of(116)){const j=seat(l.playerColor),u=j>=0?swapped(j):null;if(u&&u.some(v=>v<0)&&u.some(v=>v>0))push({kind:'bank',actor:j,pub:{give:u.map(v=>Math.max(-v,0)),get:u.map(v=>Math.max(v,0))}});else if(j>=0&&!u&&rest(j,costs)?.n<0)push({kind:'bank',actor:j,pub:{give:null,get:null,net:rest(j,costs).n}})}
   // A silent exchange folded into a purchase: every card given up must match this seat's own bank rate.
   if(w.phase==='tradeBuild'&&!of(116).length&&!of(115).length){
    const u=touched.includes(i)?swapped(i):null,k=w.p[i].k;
    if(u&&u.some(v=>v<0)&&u.some(v=>v>0)&&u.every((v,r)=>v>=0||-v%k[r]===0)&&u.reduce((s,v,r)=>s+(v<0?-v/k[r]:-v),0)===0){
     push({kind:'bank',actor:i,pub:{give:u.map(v=>Math.max(-v,0)),get:u.map(v=>Math.max(v,0))}},'inferred');
     diagnostics.push(diag('info','INFERRED_EXCHANGE','Seat '+(i+1)+' made a bank exchange that the log omits. Inferred from the cards and the seat\u2019s ports.',{event:pos,roll:w.roll,permits:['all'],recovery:'None needed.'}));
    }
   }
   if(w.phase==='robber'&&w.stealing){
    const y=order.map((_,j)=>rest(j,costs)),to=y[w.act],from=X.victims(w,w.act).find(j=>y[j]&&y[j].n===-1);
    if(from!==undefined&&(!to||to.n===1)){const c=(y[from].c?.map(v=>-v))??to?.c,card=c?c.findIndex(v=>v===1):-1;push(card>=0?{kind:'steal',actor:w.act,pub:{from},priv:{card},see:[w.act,from]}:{kind:'steal',actor:w.act,pub:{from}})}
   }
  }
  function repair(){
   for(const i of touched){
    const t=rec[i],p=w.p[i],same=t.hand&&p.hand?t.hand.every((v,r)=>v===p.hand[r]):t.n===p.n;
    if(t.hand&&!p.hand&&t.n===p.n){push({kind:'sync',actor:i,pub:{n:t.n},priv:{hand:t.hand.slice()},see:[i]},'inferred');continue}
// A hidden hand stays known while public events alone determine it. It becomes unknown when an unseen card moves.
    if(!t.hand&&t.n===p.n)continue;
    if(same)continue;
    const delta=t.hand&&p.hand?minus(t.hand,p.hand):null;
    diagnostics.push(diag('warning','UNEXPLAINED_CARDS','Seat '+(i+1)+' changed by '+((t.n??p.n)-p.n)+' cards with no recorded cause.',{event:pos,roll:w.roll,field:'playerStates.'+i+'.resourceCards',expected:p.n,observed:t.n,permits:['geometry','dice audit','hindsight from the next known hand'],recovery:'The hand is resynchronized to the record.'}));
    if(delta)push({kind:'adjust',actor:i,pub:{n:sum(delta)},priv:{delta},see:[i]},'inferred');
    else if(t.hand)push({kind:'sync',actor:i,pub:{n:t.n},priv:{hand:t.hand.slice()},see:[i]},'inferred');
    else push({kind:'adjust',actor:i,pub:{n:(t.n??p.n)-p.n}},'inferred');
   }
  }
 }
 function checkAwards(a){
  for(const [key,flag,field] of [['mechanicLongestRoadState','hasLongestRoad','road'],['mechanicLargestArmyState','hasLargestArmy','army']]){
   let who;for(const [i,c] of order.entries())if(a[key]?.[c]&&Object.hasOwn(a[key][c],flag)){if(a[key][c][flag])who=i;else if(who===undefined&&w[field]===i)who=-1}
   if(who!==undefined&&who!==w[field]){
    diagnostics.push(diag('warning','AWARD','Recorded '+(field==='road'?'longest road':'largest army')+' differs from the board.',{event:src,roll:w.roll,field:key,expected:w[field],observed:who,permits:['all, using the recorded holder'],recovery:'Check the roads or knights around this event.'}));
    push({kind:'award',actor:who<0?null:who,pub:{[field]:who}},'inferred');
   }
  }
 }
 const last=ref.frames.at(-1);
 for(let i=0;i<4;i++)if(last.seats[i].points!==X.built(w,i)||last.seats[i].rate!==w.p[i].total)diagnostics.push(diag('error','CROSS_CHECK','The two readers disagree about seat '+(i+1)+'. Do not rely on this file.',{permits:['geometry']}));
 if(ref.win>=0){
  if(w.p[ref.win].dev&&X.points(w,ref.win)<10)diagnostics.push(diag('warning','FINAL_SCORE','The recorded winner has '+X.points(w,ref.win)+' reconstructed points.',{event:src,expected:10,observed:X.points(w,ref.win),permits:['replay']}));
  push({kind:'end',actor:ref.win,pub:{winner:ref.win}});
 }
 const hidden=events.findIndex(e=>['buy','steal'].includes(e.kind)&&!e.priv);
 if(hidden>=0)diagnostics.push(diag('info','REDACTED','Some cards are hidden in this file. Hindsight tools are off wherever a hand is unknown.',{event:events[hidden].src,permits:['geometry','dice audit','player view'],recovery:'Use player view, which samples hands consistent with the public record.'}));
 return {format:'colonist-history-v0',synthetic:raw.synthetic===true,position:ref.position,start,order,events,win:ref.win,rolls:ref.rolls.length,diceMode:ref.settings.diceSetting,diagnostics};
}
const sum4=a=>a[0]+a[1]+a[2]+a[3];
module.exports={decode,ImportError,diag};
