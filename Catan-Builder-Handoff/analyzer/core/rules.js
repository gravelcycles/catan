/* Complete four-player base rules on one mutable world. Every transition is checked before it is applied.
   Resources are wood, brick, sheep, wheat, ore. Development kinds are knight, VP, monopoly, roads, plenty. */
'use strict';
const M=require('../../src/model'),S=require('../../src/space');
const {map,recipes}=M;
const RULES={'base-four-1':{id:'base-four-1',variant:'four-player base',target:10,discardAbove:7,supply:19,
 deck:[14,5,2,2,2],pieces:{road:15,settlement:5,city:4},
 shortage:'If several seats claim a resource the bank cannot cover, none receive it. A single claimant takes what is left.'}};
const COST={road:recipes.road,settle:recipes.site,city:recipes.city,dev:recipes.dev};
const DEV=['knight','victory point','monopoly','road building','year of plenty'];
const SETUP=[0,1,2,3,3,2,1,0];
const zero=()=>[0,0,0,0,0],sum=a=>a[0]+a[1]+a[2]+a[3]+a[4];
const edgeAt=new Map(map.edges.map((e,i)=>[e.join(),i]));
const edgeId=(a,b)=>edgeAt.get(a<b?a+','+b:b+','+a);
const near=Array.from({length:55},(_,n)=>n?map.nodes[n-1].near:[]);
const adj=S.adj;
class RuleError extends Error{constructor(code,msg){super(msg);this.code=code}}
const must=(ok,code,msg)=>{if(!ok)throw new RuleError(code,msg)};

function makeBoard(position){
 const b=M.board(position),byRoll=Array.from({length:13},()=>[]);
 b.tiles.forEach((t,h)=>{if(t)byRoll[t[0]].push({h,r:t[1],nodes:map.hexes[h].corners.map(v=>v.id)})});
 b.byRoll=byRoll;b.pips=[0,...b.locations.map(v=>v.items.reduce((s,[d])=>s+M.pips(d),0))];
 b.position={tiles:position.tiles,ports:position.ports,portPairs:b.pairs};
 b.desert=b.tiles.indexOf(null);
 b.nodesOf=map.hexes.map(h=>h.corners.map(v=>v.id));
 return b;
}
function player(){return {hand:zero(),n:0,dev:zero(),dn:0,fresh:zero(),fn:0,used:zero(),nS:0,nC:0,nR:0,sites:[],k:[4,4,4,4,4],pip:zero(),total:0}}
function create(position){
 const b=position.byRoll?position:makeBoard(position);
 return {b,robber:b.desert,roads:new Int8Array(72).fill(-1),occ:new Int8Array(55).fill(-1),city:new Uint8Array(55),
  bank:[19,19,19,19,19],deck:null,deckN:25,p:[player(),player(),player(),player()],len:[0,0,0,0],
  road:-1,army:-1,act:0,phase:'setup',setup:0,roll:0,turn:0,rolled:false,played:false,free:0,pend:0,stealing:false,
  need:[0,0,0,0],owed:null,winner:-1,target:10,ver:0,last:0,closed:null,robberMode:'moving'};
}
function clone(w){
 return {...w,roads:w.roads.slice(),occ:w.occ.slice(),city:w.city.slice(),bank:w.bank&&w.bank.slice(),deck:w.deck&&w.deck.slice(),
  len:w.len.slice(),need:w.need.slice(),owed:w.owed&&{...w.owed},closed:w.closed&&w.closed.slice(),
  p:w.p.map(p=>({...p,hand:p.hand&&p.hand.slice(),dev:p.dev&&p.dev.slice(),fresh:p.fresh.slice(),used:p.used.slice(),sites:p.sites.slice(),k:p.k.slice(),pip:p.pip.slice()}))};
}
// Recompute one seat's exact production and bank rates from its buildings.
function income(w,i){
 const p=w.p[i],k=[4,4,4,4,4],pip=zero();let total=0;
 for(const n of p.sites){
  const loc=w.b.locations[n-1],q=w.city[n]?2:1;
  for(const [d,r] of loc.items){const v=q*(6-Math.abs(7-d));pip[r]+=v;total+=v}
  if(loc.port!=='-')for(let r=0;r<5;r++){const v=loc.port==='3'?3:loc.port===M.RES[r]?2:4;if(v<k[r])k[r]=v}
 }
 p.k=k;p.pip=pip;p.total=total;
}
const built=(w,i)=>w.p[i].nS+2*w.p[i].nC;
const publicPoints=(w,i)=>built(w,i)+(w.road===i?2:0)+(w.army===i?2:0);
const points=(w,i)=>publicPoints(w,i)+(w.p[i].dev?w.p[i].dev[1]:0);
function holder(values,old,min){
 let hi=0,n=0,who=-1;
 for(let i=0;i<4;i++){const v=values[i];if(v>hi){hi=v;n=1;who=i}else if(v===hi)n++}
 if(hi<min)return -1;if(old>=0&&values[old]===hi)return old;return n===1?who:-1;
}
const knights=w=>[w.p[0].used[0],w.p[1].used[0],w.p[2].used[0],w.p[3].used[0]];
function awardRoad(w){w.road=holder(w.len,w.road,5)}
function awardArmy(w){w.army=holder(knights(w),w.army,3)}
// Raw placement effects shared by simulation and recorded replay.
function putSettlement(w,i,n){
 w.occ[n]=i;const p=w.p[i];p.nS++;p.sites.push(n);w.ver++;income(w,i);
 for(let j=0;j<4;j++)if(j!==i&&adj[n].some(([,e])=>w.roads[e]===j))w.len[j]=trail(w.roads,w.occ,j);
 awardRoad(w);
}
function putCity(w,i,n){w.city[n]=1;const p=w.p[i];p.nS--;p.nC++;w.ver++;income(w,i)}
function putRoad(w,i,e){w.roads[e]=i;w.p[i].nR++;w.ver++;w.len[i]=trail(w.roads,w.occ,i);awardRoad(w)}
// Longest trail without per-call allocation. audit() cross-checks it against the reference search.
const used=new Uint8Array(72);let deep=0;
function walk(roads,occ,i,n,len){
 if(len>deep)deep=len;if(len&&occ[n]>=0&&occ[n]!==i)return;const a=adj[n];
 for(let q=0;q<a.length;q++){const e=a[q][1];if(!used[e]&&roads[e]===i){used[e]=1;walk(roads,occ,i,a[q][0],len+1);used[e]=0}}
}
function trail(roads,occ,i){
 deep=0;let count=0;for(let e=0;e<72;e++)if(roads[e]===i)count++;if(count<2)return count;
 for(let n=1;n<55;n++){let d=0;const a=adj[n];for(let q=0;q<a.length;q++)if(roads[a[q][1]]===i)d++;
  // A longest trail starts at an odd junction, at a blocked end, or anywhere on a closed loop.
  if(d){walk(roads,occ,i,n,0);if(deep===count)break}}
 return deep;
}
const openNode=(w,n)=>w.occ[n]<0&&near[n].every(m=>w.occ[m]<0);
function touches(w,i,n){for(const [,e] of adj[n])if(w.roads[e]===i)return true;return false}
// A road joins an own building or continues an own road past a node no rival occupies.
function roadOK(w,i,e){
 if(w.roads[e]>=0)return false;
 for(const n of map.edges[e]){if(w.occ[n]===i)return true;if(w.occ[n]<0&&touches(w,i,n))return true}
 return false;
}
const settleOK=(w,i,n)=>openNode(w,n)&&touches(w,i,n)&&!(w.closed&&w.closed[n]>>i&1);
const covers=(h,c)=>h[0]>=c[0]&&h[1]>=c[1]&&h[2]>=c[2]&&h[3]>=c[3]&&h[4]>=c[4];
function pay(w,i,c){const p=w.p[i];for(let r=0;r<5;r++){p.hand[r]-=c[r];w.bank[r]+=c[r];p.n-=c[r]}}
function gain(w,i,c){const p=w.p[i];for(let r=0;r<5;r++){p.hand[r]+=c[r];w.bank[r]-=c[r];p.n+=c[r]}}
// What a total would pay each seat: gross claims, robber blocks and simultaneous supply shortfalls.
function payout(w,d,bank=w.bank){
 const due=[zero(),zero(),zero(),zero()],blocked=[zero(),zero(),zero(),zero()],short=[zero(),zero(),zero(),zero()];
 for(const t of w.b.byRoll[d])for(const n of t.nodes){
  const i=w.occ[n];if(i<0)continue;const q=w.city[n]?2:1;
  if(t.h===w.robber)blocked[i][t.r]+=q;else due[i][t.r]+=q;
 }
 for(let r=0;r<5;r++){
  let total=0,claims=0;for(let i=0;i<4;i++)if(due[i][r]){total+=due[i][r];claims++}
  if(bank&&total>bank[r])for(let i=0;i<4;i++)if(due[i][r]){
   const got=claims>1?0:bank[r];short[i][r]=due[i][r]-got;due[i][r]=got;
  }
 }
 return {due,blocked,short};
}
function victims(w,i,tile=w.robber){
 const out=[];for(const n of w.b.nodesOf[tile]){const j=w.occ[n];if(j>=0&&j!==i&&w.p[j].n>0&&!out.includes(j))out.push(j)}
 return out.sort((a,b)=>a-b);
}
function nextTurn(w){w.act=(w.act+1)%4;w.turn++;startTurn(w)}
function startTurn(w){w.phase='preRoll';w.rolled=false;w.played=false;w.free=0;w.pend=0;w.stealing=false;w.steals=0;for(const p of w.p){p.fresh=zero();p.fn=0}}
const resume=w=>{w.phase=w.rolled?'tradeBuild':'preRoll'};
const anyRoad=(w,i)=>{if(w.p[i].nR>=15)return false;for(let e=0;e<72;e++)if(roadOK(w,i,e))return true;return false};
function victory(w){
 if(w.phase!=='setup'&&w.phase!=='end'&&w.target<99&&points(w,w.act)>=w.target){w.winner=w.act;w.phase='end'}
}
/* transition(world, action, chance, emit). Mutates the world. Callers clone when they need the original.
   emit receives the same normalized events a recorded game produces. */
function transition(w,a,ch,emit){
 const i=w.act,p=w.p[i],main=w.phase==='tradeBuild';
 must(w.phase!=='end','GAME_OVER','The game has ended.');
 const busy=()=>must(!w.free&&!w.pend,'FINISH_CARD','Finish the development card first.');
 switch(a.t){
 case 'settle':{
  if(w.phase==='setup'){
   must(w.setup%2===0,'SETUP_ORDER','Place the opening road first.');must(openNode(w,a.n),'SPACING','That intersection is occupied or next to a building.');
   const s=SETUP[w.setup>>1];must(s===i,'SETUP_ORDER','Another seat places next.');
   putSettlement(w,i,a.n);w.setup++;let g=null;
   if(w.setup>8){g=zero();for(const [,r] of w.b.locations[a.n-1].items)g[r]++;gain(w,i,g)}
   if(emit)emit({kind:'settle',actor:i,pub:{node:a.n,free:true,grant:g}});break;
  }
  must(main,'PHASE','Settlements are built after rolling.');busy();
  must(p.nS<5,'PIECES','All five settlements are on the board. Upgrade one first.');
  must(settleOK(w,i,a.n),'SITE','That intersection is closed or not connected to your road.');
  must(covers(p.hand,COST.settle),'COST','Not enough cards for a settlement.');
  pay(w,i,COST.settle);putSettlement(w,i,a.n);if(emit)emit({kind:'settle',actor:i,pub:{node:a.n}});break}
 case 'road':{
  if(w.phase==='setup'){
   must(w.setup%2===1,'SETUP_ORDER','Place the settlement first.');
   const at=p.sites[p.sites.length-1];must(w.roads[a.e]<0&&map.edges[a.e]&&map.edges[a.e].includes(at),'ROAD','The opening road must touch the settlement just placed.');
   putRoad(w,i,a.e);w.setup++;if(emit)emit({kind:'road',actor:i,pub:{edge:a.e,free:true}});
   if(w.setup===16){w.act=0;w.turn=0;startTurn(w)}else w.act=SETUP[w.setup>>1];break;
  }
  must(main||(w.phase==='preRoll'&&w.free),'PHASE','Roads are built after rolling.');must(!w.pend,'FINISH_CARD','Finish the development card first.');
  must(p.nR<15,'PIECES','All fifteen roads are on the board.');must(map.edges[a.e]&&roadOK(w,i,a.e),'ROAD','That edge is taken or not connected.');
  const free=w.free>0;
  if(!free){must(covers(p.hand,COST.road),'COST','Not enough cards for a road.');pay(w,i,COST.road)}
  putRoad(w,i,a.e);if(free){w.free--;if(w.free&&!anyRoad(w,i))w.free=0}
  if(emit)emit({kind:'road',actor:i,pub:free?{edge:a.e,free:true}:{edge:a.e}});break}
 case 'city':{
  must(main,'PHASE','Cities are built after rolling.');busy();must(p.nC<4,'PIECES','All four cities are on the board.');
  must(w.occ[a.n]===i&&!w.city[a.n],'SITE','Upgrade one of your own settlements.');must(covers(p.hand,COST.city),'COST','Not enough cards for a city.');
  pay(w,i,COST.city);putCity(w,i,a.n);if(emit)emit({kind:'city',actor:i,pub:{node:a.n}});break}
 case 'buy':{
  must(main,'PHASE','Development cards are bought after rolling.');busy();must(w.deckN>0,'DECK','The development deck is empty.');
  must(covers(p.hand,COST.dev),'COST','Not enough cards for a development card.');
  pay(w,i,COST.dev);const c=w.deck[w.deck.length-w.deckN];w.deckN--;p.dev[c]++;p.dn++;p.fresh[c]++;p.fn++;
  if(emit)emit({kind:'buy',actor:i,pub:{},priv:{card:c},see:[i]});break}
 case 'bank':{
  must(main,'PHASE','Bank trades happen after rolling.');busy();const k=p.k[a.give];
  must(a.give!==a.get&&a.get>=0&&a.get<5,'TRADE','Choose two different resources.');must(p.hand[a.give]>=k,'COST','Not enough cards for that exchange.');must(w.bank[a.get]>0,'BANK','The bank has none left.');
  p.hand[a.give]-=k;w.bank[a.give]+=k;p.hand[a.get]++;w.bank[a.get]--;p.n+=1-k;
  if(emit){const g=zero(),t=zero();g[a.give]=k;t[a.get]=1;emit({kind:'bank',actor:i,pub:{give:g,get:t}})}break}
 case 'trade':{
  must(main,'PHASE','Player trades happen after rolling.');busy();const q=w.p[a.with];
  must(q&&a.with!==i,'TRADE','Trade with another seat.');must(sum(a.give)>0&&sum(a.get)>0,'TRADE','Both sides must give at least one card.');
  must(a.give.every((v,r)=>!v||!a.get[r]),'TRADE','A resource cannot be on both sides.');
  must(covers(p.hand,a.give)&&covers(q.hand,a.get),'COST','One side does not hold those cards.');
  for(let r=0;r<5;r++){p.hand[r]+=a.get[r]-a.give[r];q.hand[r]+=a.give[r]-a.get[r]}
  const n=sum(a.get)-sum(a.give);p.n+=n;q.n-=n;if(emit)emit({kind:'trade',actor:i,pub:{with:a.with,give:a.give.slice(),get:a.get.slice()}});break}
 case 'play':{
  must((main||w.phase==='preRoll'),'PHASE','Play a card on your own turn.');busy();
  must(!w.played,'ONE_CARD','Only one development card per turn.');must(a.c!==1,'VP_CARD','Victory points are counted, not played.');
  must(p.dev[a.c]>0,'CARD','You do not hold that card.');must(p.dev[a.c]-p.fresh[a.c]>0,'NEW_CARD','A card bought this turn cannot be played.');
  if(a.c===3)must(anyRoad(w,i),'ROAD','There is no legal road to place.');
  p.dev[a.c]--;p.dn--;p.used[a.c]++;w.played=true;if(emit)emit({kind:'play',actor:i,pub:{card:a.c}});
  if(a.c===0){awardArmy(w);if(w.robberMode==='moving'||w.robberMode==='leader')w.phase='robber'}
  if(a.c===2||a.c===4)w.pend=a.c;if(a.c===3)w.free=Math.min(2,15-p.nR);break}
 case 'mono':{
  must(w.pend===2,'CARD','No monopoly to resolve.');const took=[0,0,0,0];
  for(let j=0;j<4;j++)if(j!==i){const n=w.p[j].hand[a.r];took[j]=n;w.p[j].hand[a.r]=0;w.p[j].n-=n;p.hand[a.r]+=n;p.n+=n}
  w.pend=0;if(emit)emit({kind:'mono',actor:i,pub:{r:a.r,took}});break}
 case 'plenty':{
  must(w.pend===4,'CARD','No year of plenty to resolve.');const left=Math.min(2,sum(w.bank));
  must(sum(a.get)===left&&covers(w.bank,a.get),'BANK','Take two cards the bank still holds.');gain(w,i,a.get);w.pend=0;
  if(emit)emit({kind:'plenty',actor:i,pub:{get:a.get.slice()}});break}
 case 'roll':{
  must(w.phase==='preRoll'&&!w.rolled,'PHASE','This turn has already been rolled.');busy();
  const dice=ch.dice(w.roll),d=dice[0]+dice[1];w.roll++;w.rolled=true;w.last=d;
  if(d===7){
   let any=false;for(let j=0;j<4;j++){w.need[j]=w.p[j].n>7?w.p[j].n>>1:0;any=any||w.need[j]>0}
   w.phase=any?'discard':w.robberMode==='moving'||w.robberMode==='leader'?'robber':'tradeBuild';if(emit)emit({kind:'roll',actor:i,pub:{dice,got:[zero(),zero(),zero(),zero()],short:null}});
   break;
  }
  const {due,short,blocked}=payout(w,d);for(let j=0;j<4;j++)gain(w,j,due[j]);w.phase='tradeBuild';
  if(w.tally)w.tally(due,blocked,short);
  if(emit)emit({kind:'roll',actor:i,pub:{dice,got:due,short:short.some(sum)?short:null}});break}
 case 'discard':{
  must(w.phase==='discard'&&w.need[a.seat]>0,'PHASE','No discard is due from that seat.');const q=w.p[a.seat];
  must(sum(a.cards)===w.need[a.seat]&&covers(q.hand,a.cards),'DISCARD','Discard half the hand, rounded down.');pay(w,a.seat,a.cards);w.need[a.seat]=0;
  if(emit)emit({kind:'discard',actor:a.seat,pub:{n:sum(a.cards),cards:a.cards.slice()}});
  if(!w.need.some(Boolean))w.phase=w.robberMode==='moving'||w.robberMode==='leader'?'robber':'tradeBuild';break}
 case 'robber':{
  must(w.phase==='robber'&&!w.stealing,'PHASE','The robber does not move now.');must(a.tile>=0&&a.tile<19&&a.tile!==w.robber,'ROBBER','Move the robber to a different hex.');
  w.robber=a.tile;w.stealing=victims(w,i).length>0;if(!w.stealing)resume(w);if(emit)emit({kind:'robber',actor:i,pub:{tile:a.tile}});break}
 case 'steal':{
  must(w.phase==='robber'&&w.stealing,'PHASE','There is no theft to resolve.');must(victims(w,i).includes(a.from),'VICTIM','That seat cannot be robbed here.');
  const q=w.p[a.from];let x=Math.floor(ch.steal(i,w.turn,w.steals=(w.steals||0)+1)*q.n),r=0;while((x-=q.hand[r])>=0)r++;
  q.hand[r]--;q.n--;p.hand[r]++;p.n++;w.stealing=false;resume(w);if(emit)emit({kind:'steal',actor:i,pub:{from:a.from},priv:{card:r},see:[i,a.from]});break}
 case 'end':{must(main,'PHASE','Roll before ending the turn.');busy();nextTurn(w);if(emit)emit({kind:'turn',actor:w.act,pub:{}});break}
 default:throw new RuleError('ACTION','Unknown action '+a.t+'.');
 }
 victory(w);return w;
}
/* Everything seat i may read. Rival hands and card identities are absent, not merely hidden. */
function viewOf(w,i){
 const pub=w.p.map((p,j)=>({n:p.n,dn:p.dn,used:p.used,nS:p.nS,nC:p.nC,nR:p.nR,sites:p.sites,k:p.k,pip:p.pip,total:p.total,points:publicPoints(w,j)}));
 return {seat:i,b:w.b,robber:w.robber,roads:w.roads,occ:w.occ,city:w.city,bank:w.bank,deckN:w.deckN,len:w.len,road:w.road,army:w.army,
  act:w.act,phase:w.phase,setup:w.setup,roll:w.roll,turn:w.turn,rolled:w.rolled,played:w.played,free:w.free,pend:w.pend,stealing:w.stealing,
  need:w.need,target:w.target,ver:w.ver,last:w.last,closed:w.closed,robberMode:w.robberMode,p:pub,
  me:{hand:w.p[i].hand,dev:w.p[i].dev,fresh:w.p[i].fresh,k:w.p[i].k,n:w.p[i].n,total:w.p[i].total,pip:w.p[i].pip}};
}
// Legal choices for the seat that owns the view. Peer deals appear as 1:1 offers, which a rival may refuse.
function legalActions(v){
 const i=v.seat,h=v.me.hand,out=[],me=v.p[i];
 if(v.phase==='end')return out;
 if(v.phase==='discard')return v.need[i]?[{t:'discard',seat:i,choose:v.need[i]}]:out;
 if(i!==v.act)return out;
 if(v.phase==='setup'){
  if(v.setup%2===0){for(let n=1;n<=54;n++)if(openNode(v,n))out.push({t:'settle',n})}
  else for(const [,e] of adj[me.sites[me.sites.length-1]])if(v.roads[e]<0)out.push({t:'road',e});
  return out;
 }
 if(v.phase==='robber'){
  if(v.stealing){for(const j of victims(v,i))out.push({t:'steal',from:j})}
  else for(let t=0;t<19;t++)if(t!==v.robber)out.push({t:'robber',tile:t});
  return out;
 }
 const roads=()=>{if(me.nR<15)for(let e=0;e<72;e++)if(roadOK(v,i,e))out.push({t:'road',e})};
 if(v.free){roads();return out}
 if(v.pend===2)return [0,1,2,3,4].map(r=>({t:'mono',r}));
 if(v.pend===4){
  const bank=v.bank||[19,19,19,19,19],left=Math.min(2,sum(bank)); // an unknown stock is checked in each sampled world
  if(left<2){const g=bank.slice();return [{t:'plenty',get:g}]}
  for(let a=0;a<5;a++)for(let b=a;b<5;b++){const g=zero();g[a]++;g[b]++;if(covers(bank,g))out.push({t:'plenty',get:g})}
  return out;
 }
 if(!v.played)for(const c of [0,2,3,4])if(v.me.dev[c]-v.me.fresh[c]>0){
  if(c===3&&(me.nR>=15||!Array.from({length:72},(_,e)=>e).some(e=>roadOK(v,i,e))))continue;
  out.push({t:'play',c});
 }
 if(v.phase==='preRoll'){out.push({t:'roll'});return out}
 if(covers(h,COST.road))roads();
 if(me.nS<5&&covers(h,COST.settle))for(let n=1;n<=54;n++)if(settleOK(v,i,n))out.push({t:'settle',n});
 if(me.nC<4&&covers(h,COST.city))for(const n of me.sites)if(!v.city[n])out.push({t:'city',n});
 if(v.deckN&&covers(h,COST.dev))out.push({t:'buy'});
 for(let a=0;a<5;a++)for(let b=0;b<5;b++)if(a!==b){
  if(h[a]>=me.k[a]&&(!v.bank||v.bank[b]>0))out.push({t:'bank',give:a,get:b});
  if(h[a])for(let j=0;j<4;j++)if(j!==i&&v.p[j].n)out.push({t:'offer',to:j,give:a,get:b});
 }
 out.push({t:'end'});return out;
}
// Conservation and topology. Returns a list of violations. An empty list is a sound world.
function audit(w){
 const bad=[],say=m=>bad.push(m);
 for(let r=0;r<5;r++){
  const held=w.p.reduce((s,p)=>s+(p.hand?p.hand[r]:0),0);
  if(w.bank&&(w.bank[r]<0||(w.p.every(p=>p.hand)&&held+w.bank[r]!==19)))say(M.names[r]+' does not total 19.');
 }
 const stock=[14,5,2,2,2];let held=w.deckN;
 w.p.forEach((p,i)=>{
  if(p.hand&&(p.hand.some(v=>!Number.isInteger(v)||v<0)||sum(p.hand)!==p.n))say('Seat '+(i+1)+' hand is inconsistent.');
  held+=p.dn+sum(p.used);p.used.forEach((n,c)=>stock[c]-=n);if(p.dev)p.dev.forEach((n,c)=>{stock[c]-=n;if(n<0||n<p.fresh[c])say('Seat '+(i+1)+' cards are inconsistent.')});
  let nr=0;for(let e=0;e<72;e++)if(w.roads[e]===i){nr++;const [a,b]=map.edges[e];
   if(![a,b].some(n=>w.occ[n]===i||adj[n].some(([,f])=>f!==e&&w.roads[f]===i)))say('A road stands alone.')}
  if(nr!==p.nR||nr>15||p.nS>5||p.nC>4||p.nS<0||p.sites.length!==p.nS+p.nC)say('Seat '+(i+1)+' piece counts are wrong.');
  for(const n of p.sites)if(w.occ[n]!==i||near[n].some(m=>w.occ[m]>=0))say('Spacing or ownership is broken at node '+n+'.');
  if(S.trail(w.roads,w.occ,i)!==w.len[i])say('Seat '+(i+1)+' road length is stale.');
 });
 if(held!==25||stock.some(n=>n<0))say('Development cards do not total 25.');
 if(w.deck){const c=stock.slice();for(let j=w.deck.length-w.deckN;j<w.deck.length;j++)c[w.deck[j]]--;if(w.p.every(p=>p.dev)&&c.some(Boolean))say('The deck composition is wrong.')}
 if(w.road>=0&&(w.len[w.road]<5||w.len[w.road]<Math.max(...w.len)))say('Longest road is misassigned.');
 if(w.army>=0&&(w.p[w.army].used[0]<3||w.p[w.army].used[0]<Math.max(...knights(w))))say('Largest army is misassigned.');
 return bad;
}
module.exports={trail,RULES,COST,DEV,SETUP,RuleError,makeBoard,create,clone,income,built,publicPoints,points,holder,knights,awardRoad,awardArmy,putSettlement,putCity,putRoad,
 openNode,roadOK,settleOK,touches,covers,payout,victims,startTurn,nextTurn,resume,anyRoad,transition,viewOf,legalActions,audit,edgeId,adj,near,zero,sum,map};
