'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../src/model'),R=require('../src/replay'),S=require('../src/space'),T=require('../src/race');
const game=require('../fixtures/illustrative-history.json'),copy=()=>structuredClone(game);
const demo=R.read(game),first=demo.frames[0],last=demo.frames.at(-1);
test('Read the wrapper and bare event history without retaining chat, identity, or transport fields',()=>{
 const x=copy();x.data.playerUserStates=[{name:'discardTHIS'}];
 x.data.eventHistory.initialState.gameChatState={1:'discardTHIS'};
 assert.deepEqual(R.read(JSON.stringify(x.data)).hist,demo.hist);
 assert.ok(!JSON.stringify(R.read(x)).includes('discardTHIS'));
 assert.equal(demo.frames.length,25);assert.equal(demo.hist.reduce((s,n)=>s+n),24);
 assert.deepEqual(first.seats.map(s=>s.rate),[23,22,19,16]);
 assert.deepEqual(last.seats.map(s=>s.rate),[35,41,36,31]);
 assert.deepEqual(demo.payoutProblems,[]);
});
test('Reject incompatible variants, malformed inputs and versions',()=>{
 for(const a of ['https://colonist.io/replay/foo','invalid','{}',{},null])assert.throws(()=>R.read(a));
 for(const mutate of [d=>d.playOrder.pop(),d=>d.playOrder[0]=d.playOrder[1],d=>d.gameSettings.victoryPointsToWin=15,
  d=>d.eventHistory.version=8,d=>d.eventHistory.events=[],d=>d.eventHistory.events.splice(0,2),
  d=>d.eventHistory.initialState.mapState.tileHexStates[0].diceNumber=7,
  d=>delete d.eventHistory.initialState.mapState.tileEdgeStates[1],d=>d.eventHistory.events[0].stateChange.mapState.tileCornerStates[10].owner=9]){
  const x=copy();mutate(x.data);assert.throws(()=>R.read(x));
 }
});
test('Map topology derives from coordinates even with shuffled object IDs and port pairs',()=>{
 const x=copy(),b=x.data.eventHistory.initialState.mapState;
 b.portEdgeStates=Object.fromEntries(Object.values(b.portEdgeStates).reverse().map((p,i)=>[i,p]));
 b.tileHexStates=Object.fromEntries(Object.entries(b.tileHexStates).map(([k,v])=>[+k+100,v]));
 x.data.eventHistory.initialState.mechanicRobberState.locationTileIndex+=100;
 x.data.eventHistory.events.forEach(e=>{if(e.stateChange.mechanicRobberState)e.stateChange.mechanicRobberState.locationTileIndex+=100});
 const r=R.read(x);
 assert.deepEqual(M.board(r.position).locations,M.board(demo.position).locations);
 assert.deepEqual(r.payoutProblems,[]);assert.deepEqual(r.hist,demo.hist);
});
test('Frames use pre-roll holdings and post-roll cities only affect subsequent production',()=>{
 for(let t=0;t<24;t++){
  const a=demo.frames[t],b=demo.frames[t+1];
  assert.equal(a.next,t%4);assert.equal(a.through,t);
  for(let i=0;i<4;i++)assert.ok(Math.abs((b.seats[i].income.fair-a.seats[i].income.fair)*36-a.seats[i].rate)<1e-8);
 }
 assert.equal(last.next,null);assert.throws(()=>S.forecast(last));
});
test('Gross, robber blocks, logged payouts and shortages reconcile independently',()=>{
 assert.deepEqual(last.seats.map(s=>s.income.blocked),[7,1,0,0]);
 assert.deepEqual(last.seats.map(s=>s.income.given),[20,22,20,16]);
 for(const s of last.seats)assert.equal(s.income.gross-s.income.blocked-s.income.short,s.income.given);
 const x=copy(),a=x.data.eventHistory.events[16].stateChange;
 const vals=Object.values(a.gameLogState);const payout=vals.find(v=>v.text.type===47);
 const res=payout.text.cardsToBroadcast[0];
 for(const row of vals)if(row.text.type===47)row.text.cardsToBroadcast=row.text.cardsToBroadcast.filter(c=>c!==res);
 assert.ok(R.read(x).payoutProblems.length);
 a.gameLogState[9999]={text:{type:48,cardEnum:res,bankCount:0}};
 assert.ok(R.read(x).shortages.length);
 assert.equal(R.read(x).payoutProblems.length,0);
});
test('Incomplete hands disable retrospective simulation without erasing public geometry',()=>{
 const x=copy();x.data.eventHistory.events[15].stateChange.playerStates[2].resourceCards.cards=[0];
 const f=R.read(x).frames[0];assert.equal(f.seats[0].hand,null);assert.throws(()=>T.sample(f));
 assert.throws(()=>S.forecast(f,'recorded'));assert.doesNotThrow(()=>S.forecast(f));
});
test('Future changes never affect the earlier position or forecast',()=>{
 const x=copy();x.data.eventHistory.events.pop();
 x.data.eventHistory.endGameState={players:{2:{winningPlayer:true}}};
 const y=R.read(x);
 assert.deepEqual(y.frames[3],demo.frames[3]);assert.deepEqual(S.forecast(y.frames[3]),S.forecast(demo.frames[3]));
 assert.deepEqual(T.sample(y.frames[3],{trials:10}),T.sample(demo.frames[3],{trials:10}));
});
test('Every historical prefix can produce a legal fixed-plan input using no future placements',()=>{
 for(const f of demo.frames.slice(0,-1)){
  const cfg=S.forecast(f),r=M.prepare(cfg);assert.deepEqual(r.warnings,[]);
  assert.deepEqual(r.players.map(v=>v.stages[0].total),f.seats.map(p=>p.rate));
  if(f.through>0)assert.ok(r.players.every(p=>M.sum(p.hand)===0));
  const recorded=M.prepare(S.forecast(f,'recorded'));
  assert.deepEqual(recorded.players.map(p=>M.sum(p.hand)),f.seats.map(p=>p.hand.length));
 }
});
test('Road distances treat connections as free and reject adjacent destinations',()=>{
 const options=S.profile(first)[0].options;assert.equal(options.find(a=>a.id===11).roads,1);
 const owners=S.occupied(first.seats);
 for(const a of options){assert.ok(owners[a.id]===-1&&M.map.nodes[a.id-1].near.every(n=>owners[n]===-1));assert.equal(a.path.length,a.roads)}
 const f=structuredClone(first);f.seats[1].sites.push({id:15});
 assert.ok(!S.profile(f)[0].options.find(a=>a.id===11));
});
test('A ring uses each road once, branches do not add together and a foreign settlement interrupts',()=>{
 const ring=M.map.hexes[9].corners.map(v=>v.id),own=Array(55).fill(-1);
 const roads=M.map.edges.map(([a,b])=>ring.includes(a)&&ring.includes(b)?0:-1);
 assert.equal(S.trail(roads,own,0),6);own[ring[0]]=1;own[ring[3]]=2;assert.equal(S.trail(roads,own,0),3);
 const spokes=M.map.edges.map(q=>q.includes(ring[0])?0:-1);
 assert.equal(S.trail(spokes,Array(55).fill(-1),0),2);
});
test('Deck, without replacement, award threshold and tie incumbent',()=>{
 assert.deepEqual(S.deck(first),[14,5,2,2,2]);
 assert.equal(S.chance(25,14,1,1),14/25);assert.ok(Math.abs(S.chance(25,14,2,1)-(1-11*10/(25*24)))<1e-8);
 assert.equal(T.owner([4,3,2,1],-1,5),-1);assert.equal(T.owner([5,5,2,1],1,5),1);assert.equal(T.owner([5,5,2,1],-1,5),-1);
 assert.equal(T.owner([6,5,2,1],1,5),0);
});
test('Paired runs are reproducible and count censored outcomes',()=>{
 const a=T.compare(first,{trials:80,trade:.25,preference:'auto'});assert.deepEqual(a.baseline.winners,a.alternative.winners);assert.equal(a.delta.mean,0);
 const b=T.compare(first,{trials:80,preference:'site'}),c=T.sample(first,{trials:80,preference:'site'});assert.deepEqual(b.alternative,c);
 assert.ok(Math.abs(M.sum(c.seats.map(p=>p.frequency))+c.unresolved-1)<1e-8);
 assert.equal(T.sample(first,{trials:10,horizon:1}).unresolved,1);
 assert.deepEqual(first,R.read(game).frames[0]);
});


test('The per-roll export reconciles the complete ledger without identifiers or hidden state',()=>{
 const x=copy();x.data.gameChatState='DO_NOT_EXPORT';x.data.databaseGameId='DO_NOT_EXPORT';
 const csv=R.csv(R.read(x)),lines=csv.trim().split('\r\n');
 assert.ok(!csv.includes('DO_NOT_EXPORT'));assert.equal(lines.length,481);
 assert.equal(lines.shift().split(',').length,14);
 for(const [i,p] of last.seats.entries()){
  const rows=lines.map(r=>r.split(',')).filter(r=>+r[3]===i+1);
  assert.equal(rows.length,120);assert.ok(rows.every(r=>r.length===14&&Number(r[13])===0));
  for(const [k,q] of [[7,'fair'],[8,'gross'],[10,'blocked'],[11,'short'],[12,'given']])
   assert.ok(Math.abs(rows.reduce((v,r)=>v+Number(r[k]),0)-p.income[q])<1e-8);
 }
});
test('Version inference is explicit, and incomplete opening roads or occupied starting boards are rejected',()=>{
 const x=copy();delete x.data.eventHistory.version;
 assert.ok(R.read(x).warnings.some(t=>t.includes('Version')));
 const y=copy();y.data.eventHistory.events.splice(1,1);assert.throws(()=>R.read(y),/opening roads/);
 const z=copy();z.data.eventHistory.initialState.mapState.tileCornerStates[1].owner=2;
 assert.throws(()=>R.read(z),/before the placements/);
});

