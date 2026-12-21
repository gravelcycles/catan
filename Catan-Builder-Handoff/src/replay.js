/* Offline reader for the historical v0 four-player eventHistory file family.
   This module reads local JSON only. No account data, chat, user handles or network I/O. */
'use strict';
const Replay = ((M)=>{
const {map,RES,pips,zero,sum}=M;
const pointId=new Map(map.nodes.map(n=>[n.x+','+n.y,n.id]));
const tileId=new Map(map.hexes.map((t,i)=>[t.q+','+t.r,i]));
const edgeId=new Map(map.edges.map(([a,b],i)=>[[a,b].join(','),i]));
const key=(a,b)=>a<b?a+','+b:b+','+a;
const MAX=8*1024*1024;
function requireThat(cond,message){if(!cond)throw new Error(message)}
function numeric(n,min,max,field){requireThat(Number.isInteger(n)&&n>=min&&n<=max,'Invalid '+field+'.');return n}
function entries(o){return Object.entries(o??{})}
function ids(o,count,fn,label){
 const pairs=entries(o);
 requireThat(pairs.length===count,'Expected '+count+' '+label+' in the opening map.');
 const t=new Map();
 for(const [id,v] of pairs){
  requireThat(/^\d+$/.test(id)&&v&&Number.isInteger(v.x)&&Number.isInteger(v.y),'Malformed '+label+' coordinates.');
  const idx=fn(v);requireThat(idx!==undefined,'Unrecognized '+label+' coordinates.');
  t.set(id,idx);
 }
 requireThat(new Set(t.values()).size===count,'Ambiguous '+label+' coordinates.');return t;
}
function corner({x,y,z}){
 if(z!==0&&z!==1)return;
 return pointId.get((2*x+y)+','+(3*y+(z?2:-2)));
}
function edge({x,y,z}){
 if(!Number.isInteger(z)||z<0||z>2)return;
 const ends=[[[0,-2],[-1,-1]],[[-1,-1],[-1,1]],[[-1,1],[0,2]]][z];
 if(!ends)return;
 const [u,v]=ends.map(([a,b])=>pointId.get((2*x+y+a)+','+(3*y+b)));
 return edgeId.get(key(u,v));
}
function geometry(b){
 requireThat(b,'Missing opening map.');
 const ts=ids(b.tileHexStates,19,v=>tileId.get([v.x,v.y].join(',')),'tiles');
 const ns=ids(b.tileCornerStates,54,corner,'intersections');
 const es=ids(b.tileEdgeStates,72,edge,'edges');
 const ps=ids(b.portEdgeStates,9,edge,'ports');
 const tiles=Array(19),ports=Array(9),portIds=new Map();
 const inventory=[0,0,0,0,0,0],num=Array(13).fill(0);
 for(const [id,j] of ts){
  const v=b.tileHexStates[id],r=numeric(v.type,0,5,'resource');inventory[r]++;
  if(!r){tiles[j]='-';continue}
  const d=numeric(v.diceNumber,2,12,'number token');requireThat(d!==7,'Seven is not a production token.');num[d]++;
  tiles[j]=d+RES[r-1];
 }
 requireThat(inventory.join()==='1,4,3,4,4,3'&&num.slice(2).join()==='1,2,2,2,2,0,2,2,2,2,1','Unsupported board inventory. Select a standard base game.');
 const pairs=[];
 for(const [id,j] of ps){
  const k=pairs.length;portIds.set(id,k);pairs.push(map.edges[j]);
  const v=numeric(b.portEdgeStates[id].type,1,6,'port');ports[k]=v===1?'3':RES[v-2];
 }
 requireThat(new Set(pairs.flat()).size===18&&ports.slice().sort().join('')==='3333BLOSW','Unexpected port layout.');
 for(const [a,b] of pairs)requireThat(map.nodes[a-1].hexes.filter(h=>map.nodes[b-1].hexes.includes(h)).length===1,'Port off coast.');
 const position={tiles:tiles.join(' '),ports:ports.join(' '),portPairs:pairs};
 return {ts,ns,es,ps,portIds,position,board:M.board(position)};
}
function read(raw){
 if(typeof raw==='string'){
  requireThat(raw.length<=MAX&&new TextEncoder().encode(raw).length<=MAX,'Choose a JSON file no larger than 8 MiB.');
  requireThat(!/^https?:/i.test(raw.trim()),'This reader accepts local replay files. A web link has no game events.');
  try{raw=JSON.parse(raw.replace(/^\uFEFF/,''))}catch{throw new Error('Invalid JSON. Select an intact replay file.')}
 }
 const d=raw?.data??raw,h=d?.eventHistory,s=h?.initialState,order=d?.playOrder,gs=d?.gameSettings||{};
 requireThat(h&&s&&Array.isArray(h.events),'Missing eventHistory, initialState or events. A profile, dice histogram or replay link cannot reconstruct a game.');
 requireThat(h.version===0||h.version===undefined,'Unsupported eventHistory version. Expected the historical v0 shape.');
 requireThat(Array.isArray(order)&&order.length===4&&order.every(c=>Number.isSafeInteger(c)&&c>0)&&new Set(order).size===4,'A unique four-seat playOrder is required.');
 requireThat(h.events.length>0&&h.events.length<=12000,'Use a single replay with 1–12,000 events.');
 for(const [k,v] of Object.entries({modeSetting:0,extensionSetting:0,scenarioSetting:0,mapSetting:0,victoryPointsToWin:10,cardDiscardLimit:7,maxPlayers:4})){
  requireThat(gs[k]===undefined||gs[k]===v,'Unsupported '+k+'. Use four-player standard base rules, 10 points and discard limit 7.');
 }
 const g=geometry(s.mapState),warnings=new Set(),logs=[],rolls=[],payoutProblems=[],frames=[];
 requireThat(!entries(s.mapState.tileCornerStates).some(([,v])=>v.owner!=null||v.buildingType)&&!entries(s.mapState.tileEdgeStates).some(([,v])=>v.owner!=null),'This reader needs the full history starting before the placements.');
 if(h.version===undefined)warnings.add('Version is missing. Inferred the historical v0 layout from this file.');
 if(gs.friendlyRobber)warnings.add('Friendly robber is recorded. Forward scenarios use ordinary robber rules.');
 const stock=Array(5).fill(null),shortages=[];
 const seats=order.map((color,i)=>({color,sites:[],hand:null,dev:null,used:[],played:false,roadLength:0,roadAward:false,armyAward:false,turnTrades:0,bankTrades:0,discards:0}));
 const roads=Array(72).fill(-1),owns=Array(55).fill(-1),hist=Array(11).fill(0);
 function id(map,n,field){const v=map.get(String(n));requireThat(v!==undefined,'Unknown '+field+' reference.');return v}
 function seat(c){const i=order.indexOf(c);requireThat(i!==-1,'Unknown seat color.');return i}
 let robber=null,seq=-1,rollCount=0,active=0;
 const name=i=>'Seat '+(i+1);
 const event=(action,i,text)=>{if(seq>=0)logs.push({seq,roll:rollCount,action,seat:i,text})};
 const rollStats=order.map(()=>({fair:0,gross:0,blocked:0,short:0,liveFair:0,given:0,variance:0,pipBy:zero(),drawn:zero(),blockedBy:zero(),givenBy:zero()}));
 function snap(next,final=false){
  if(seats.some(p=>p.sites.length<2))throw new Error('Opening incomplete. Eight placements are needed before the first roll.');
  for(const [i,p] of seats.entries()){
   requireThat(p.sites.filter(v=>v.city).length<=4&&p.sites.filter(v=>!v.city).length<=5&&roads.filter(o=>o===i).length<=15,'Piece counts exceed base-game limits.');
  }
  const row=seats.map((p,i)=>{
   const sites=p.sites.map(a=>({...a})),st=M.stage(sites.map(a=>({...g.board.locations[a.id-1],city:a.city})),true);
   const v=rollStats[i];
   return {...p,sites,hand:p.hand?.slice()??null,dev:p.dev?.slice()??null,used:p.used.slice(),pips:st.p,points:st.points,rate:st.total,k:st.k,
    income:{...v,pipBy:v.pipBy.slice(),drawn:v.drawn.slice(),blockedBy:v.blockedBy.slice(),givenBy:v.givenBy.slice()}};
  });
  return {seq,through:rollCount,next,final,robber,roads:roads.slice(),seats:row,position:g.position};
 }
 function applyPatch(a){
  for(const [code,n] of entries(a.bankState?.resourceCards)){
   if(/^[1-5]$/.test(code)&&Number.isInteger(n)&&n>=0&&n<=19)stock[+code-1]=n;
  }
  const b=a.mapState||{};
  requireThat(!b.tileHexStates,'Changing terrain or number tokens are not supported.');
  for(const [ref,v] of entries(b.tileCornerStates)){
   if(!v||v.owner===null||v.buildingType===0)throw new Error('An intersection was removed or reset.');
   const n=id(g.ns,ref,'intersection'),i=v.owner===undefined?owns[n]:seat(v.owner);
   if(i<0){if(v.buildingType==null)continue;throw new Error('Missing settlement owner.')}
   const p=seats[i],old=p.sites.find(a=>a.id===n),kind=v.buildingType??(old?.city?2:1);
   requireThat(kind===1||kind===2,'Unknown building type.');
   if(old){
    if(old.city&&kind!==2)throw new Error('A city cannot be downgraded.');
    if(kind===2&&!old.city){old.city=true;event('city',i,name(i)+' upgraded node '+n)}
   }else{
    requireThat(owns[n]<0&&kind===1&&map.nodes[n-1].near.every(j=>owns[j]<0),'Impossible settlement placement at node '+n+'.');
    owns[n]=i;p.sites.push({id:n,city:false});event('site',i,name(i)+' settled node '+n);
   }
  }
  for(const [ref,v] of entries(b.tileEdgeStates)){
   if(!v||v.owner===null)throw new Error('A road was removed.');
   if(v.owner===undefined)continue;
   const e=id(g.es,ref,'road'),i=seat(v.owner);
   requireThat(roads[e]===-1||roads[e]===i,'Conflicting edge owners.');
   if(roads[e]===-1)event('road',i,name(i)+' road '+map.edges[e].join('–'));
   roads[e]=i;
  }
  for(const [ref,v] of entries(b.portEdgeStates)){
   if(v?.owner==null)continue;
   const pi=id(g.portIds,ref,'port'),i=seat(v.owner);
   requireThat(g.position.portPairs[pi].some(n=>owns[n]===i),'Port owner disagrees with the board.');
  }
  if(a.mechanicRobberState?.locationTileIndex!=null){
   robber=id(g.ts,a.mechanicRobberState.locationTileIndex,'robber tile');
   event('robber',active,'Robber moved to tile '+(robber+1)+' ('+g.board.labels[robber]+')');
  }
  for(const p of seats){
   const f=a.playerStates?.[p.color],dev=a.mechanicDevelopmentCardsState?.players?.[p.color];
   if(f?.resourceCards?.cards!==undefined){
    const cards=f.resourceCards.cards;
    p.hand=Array.isArray(cards)&&cards.length<=95&&cards.every(v=>Number.isInteger(v)&&v>=1&&v<=5)?cards.map(v=>v-1):null;
   }
   if(dev?.developmentCards?.cards!==undefined){
    const cards=dev.developmentCards.cards;
    p.dev=Array.isArray(cards)&&cards.length<=25&&cards.every(x=>Number.isInteger(x)&&x>=11&&x<=15)?cards.slice():null;
   }
   if(dev&&Object.hasOwn(dev,'hasUsedDevelopmentCardThisTurn'))p.played=!!dev.hasUsedDevelopmentCardThisTurn;
   if(dev?.developmentCardsUsed!==undefined){
    requireThat(Array.isArray(dev.developmentCardsUsed)&&dev.developmentCardsUsed.length<=25&&dev.developmentCardsUsed.every(x=>Number.isInteger(x)&&x>=11&&x<=15),'Invalid played cards.');
    p.used=dev.developmentCardsUsed.slice();
   }
   const lr=a.mechanicLongestRoadState?.[p.color],la=a.mechanicLargestArmyState?.[p.color];
   if(lr?.longestRoad!=null)p.roadLength=numeric(lr.longestRoad,0,15,'road length');
   if(lr&&Object.hasOwn(lr,'hasLongestRoad'))p.roadAward=!!lr.hasLongestRoad;
   if(la&&Object.hasOwn(la,'hasLargestArmy'))p.armyAward=!!la.hasLargestArmy;
   if(f?.bankTradeRatiosState){
    const k=M.stage(p.sites.map(v=>({...g.board.locations[v.id-1],city:v.city})),true).k;
    for(const [r,v] of entries(f.bankTradeRatiosState))if(k[Number(r)-1]!==v)warnings.add('A recorded exchange rate disagrees with the mapped ports. Review ports before forecasting.');
   }
  }
  if(a.currentState?.currentTurnPlayerColor!=null)active=seat(a.currentState.currentTurnPlayerColor);
 }
 applyPatch({...s,mapState:{}});
 if(robber===null){robber=g.board.tiles.indexOf(null);warnings.add('Missing initial robber. Assumed the desert.')}
 for(const [pos,e] of h.events.entries()){
  seq=pos;const a=e?.stateChange;requireThat(a&&typeof a==='object','Missing stateChange at event '+pos+'.');
  const logsHere=entries(a.gameLogState).map(([,v])=>v?.text).filter(Boolean);
  const throws=logsHere.filter(t=>t.type===10);requireThat(throws.length<=1,'Multiple rolls in one event.');
  if(a.diceState?.diceThrown===true&&!throws.length)throw new Error('Roll event without a type 10 log. Check file completeness.');
  if(throws.length){
   const t=throws[0],i=seat(t.playerColor),d=numeric(t.firstDice,1,6,'die')+numeric(t.secondDice,1,6,'die');
   requireThat(rolls.length<500,'More than 500 rolls. Check the game format.');
   if(i!==rollCount%4)warnings.add('Roll order differs from cyclic play. Check for skipped or missing turns.');
   if(!rollCount){
    requireThat(seats.every(p=>p.sites.length===2&&p.sites.every(v=>!v.city)),'Expected two opening settlements per seat.');
    requireThat(seats.every((p,j)=>roads.filter(v=>v===j).length===2&&p.sites.every(a=>map.edges.some((ends,e)=>roads[e]===j&&ends.includes(a.id)))),'Missing or disconnected opening roads.');
    for(const [j,p] of seats.entries()){
     const given=g.board.locations[p.sites[1].id-1].items.map(t=>t[1]).sort().join();
     if(p.hand&&p.hand.slice().sort().join()!==given)warnings.add('Opening grant differs for seat '+(j+1)+'. Check the record.');
    }
   }
   active=i;frames.push(snap(i));hist[d-2]++;rollCount++;
   const bySeat=order.map(()=>zero());
   for(const t2 of logsHere)if(t2.type===47&&t2.distributionType===1){
    const j=seat(t2.playerColor);
    requireThat(Array.isArray(t2.cardsToBroadcast)&&t2.cardsToBroadcast.length<=95,'Malformed production log.');
    for(const c of t2.cardsToBroadcast)bySeat[j][numeric(c,1,5,'card')-1]++;
   }
   const data=seats.map((p,j)=>{
    const A=rollStats[j],gross=zero(),blocked=zero(),rates=zero(),hits=Array(13).fill(0);let lostRate=0;
    for(const {id:n,city} of p.sites)for(const h of map.nodes[n-1].hexes){
     const tile=g.board.tiles[h];if(!tile)continue;
     const [number,r]=tile,qty=city?2:1;
     rates[r]+=qty*pips(number);hits[number]+=qty;
     if(h===robber)lostRate+=qty*pips(number);
     if(number===d){gross[r]+=qty;if(h===robber)blocked[r]+=qty}
    }
    const avg=sum(rates)/36;
    A.fair+=avg;A.liveFair+=avg-lostRate/36;A.gross+=sum(gross);A.blocked+=sum(blocked);A.given+=sum(bySeat[j]);
    A.variance+=hits.reduce((v,n,d)=>v+n*n*pips(d)/36,0)-avg*avg;
    for(let r=0;r<5;r++){
     A.pipBy[r]+=rates[r]/36;A.drawn[r]+=gross[r];A.blockedBy[r]+=blocked[r];A.givenBy[r]+=bySeat[j][r];
     
    }
    return {gross,blocked,granted:bySeat[j]};
   });
   for(let r=0;r<5;r++){
    const owed=data.map(v=>v.gross[r]-v.blocked[r]),total=sum(owed);
    const explicit=logsHere.find(t=>t.type===48&&t.cardEnum===r+1);
    const avail=explicit?.bankCount??stock[r];
    const short=Number.isInteger(avail)&&avail>=0&&total>avail;
    const multi=owed.filter(n=>n>0).length>1;
    for(let j=0;j<4;j++){
     const due=short?(multi?0:Math.min(owed[j],avail)):owed[j];
     const lost=owed[j]-due;
     if(lost){rollStats[j].short+=lost;shortages.push({roll:rollCount,seat:j,resource:RES[r],lost});}
     if(due!==bySeat[j][r]&&payoutProblems.length<10000)payoutProblems.push({roll:rollCount,seat:j,resource:RES[r],owed:due,logged:bySeat[j][r]});
    }
   }
   rolls.push({d,i,seq,produced:data});event('roll',i,name(i)+' rolled '+d);
  }
  applyPatch(a);
  for(const t of logsHere){
   const i=order.indexOf(t.playerColor);
   if(i>=0&&t.type===116){seats[i].bankTrades++;event('bank',i,name(i)+' traded with the bank')}
   if(i>=0&&t.type===115){seats[i].turnTrades++;const j=order.indexOf(t.acceptingPlayerColor);if(j>=0)seats[j].turnTrades++;event('trade',i,name(i)+' traded with '+(j>=0?name(j):'another seat'))}
   if(i>=0&&t.type===55){const count=t.cardEnums?.length||0;seats[i].discards+=count;event('discard',i,name(i)+' discarded '+count)}
   if(i>=0&&t.type===20)event('dev',i,name(i)+' played '+({11:'a knight',13:'Monopoly',14:'Road Building',15:'Year of Plenty'}[t.cardEnum]||'a card'));
   if(i>=0&&t.type===1)event('buy',i,name(i)+' bought a development card');
  }
 }
 requireThat(rollCount>0,'No recorded dice. Choose a completed game.');
 const end=h.endGameState,win=order.findIndex(color=>end?.players?.[color]?.winningPlayer===true);
 if(win===-1)warnings.add('No recorded winner. This may be a partial game.');
 if(Array.isArray(end?.diceStats)&&end.diceStats.join()!==hist.join())warnings.add('Recorded dice histogram disagrees with the events. Check for a truncated replay.');
 for(const p of seats){
  const points=end?.players?.[p.color]?.victoryPoints;
  if(points&&((points[0]??0)!==p.sites.filter(v=>!v.city).length||(points[1]??0)!==p.sites.filter(v=>v.city).length))warnings.add('End-state building counts disagree with the replay.');
 }
 if(payoutProblems.length)warnings.add(payoutProblems.length+' payout differences. Supply shortages, missing logs or an unfamiliar encoding can cause this. The audit keeps modeled payouts separate.');
 frames.push(snap(null,true));
 return {format:'colonist-history-v0',synthetic:raw.synthetic===true,position:g.position,order:order.slice(),settings:{diceSetting:Number.isInteger(gs.diceSetting)?gs.diceSetting:null},rolls,frames,marks:logs,win,warnings:[...warnings],payoutProblems,hist,shortages};
}
// Emit no free text from the source file, card hands, seat handles or external identifiers.
function csv(record){
 const rows=['roll,roller,die_total,seat,building_points_before,resource,pips_before,fair_gross,gross,dice_surprise,blocked,shortage,logged,unexplained'];
 const losses=new Map(record.shortages.map(s=>[[s.roll,s.seat,s.resource].join(','),s.lost]));
 for(const [t,roll] of record.rolls.entries())for(const [i,p] of record.frames[t].seats.entries()){
  const {gross,blocked,granted}=roll.produced[i];
  for(let r=0;r<5;r++){
   const loss=losses.get([t+1,i,RES[r]].join(','))||0,mean=p.pips[r]/36;
   rows.push([t+1,roll.i+1,roll.d,i+1,p.points,M.names[r],p.pips[r],mean,gross[r],gross[r]-mean,blocked[r],loss,granted[r],granted[r]-gross[r]+blocked[r]+loss].join(','));
  }
 }
 return rows.join('\r\n')+'\r\n';
}
return {read,corner,edge,geometry,MAX,csv};
})(typeof module!=='undefined'&&module.exports?require('./model'):Model);
if(typeof module!=='undefined'&&module.exports)module.exports=Replay;

