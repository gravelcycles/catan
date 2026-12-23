/* Plays complete synthetic games with the rules engine and writes them in the historical v0 shape.
   These are original fixtures. No recorded match is involved. usage: node make-full-game.js [seed] [out] */
'use strict';
const path=require('node:path'),X=require('../core/rules'),Z=require('../core/sim'),{chance}=require('../core/rng'),{randomBoard}=require('../core/boards'),{reduce}=require('../core/replay');
const M=require('../../src/model'),R=require('../../src/replay');
const {hexes}=M.map;
function make(seed,{position=randomBoard(seed),order=[7,3,9,1],trade=.25,horizon=300,view=null,policies=['reactive-1','builder-1','expander-1','reactive-1']}={}){
 const w0=X.create(position),man=Z.normalize({trials:1,horizonRolls:horizon,tradeOpportunity:trade,policies}),ch=chance(seed,0),events=[];
 const w=Z.drawWorld({world:w0,unseen:[14,5,2,2,2]},ch,man);Z.play(w,ch,man,{type:'policy'},Z.outcome(),e=>events.push(structuredClone(e)));
 const map={tileHexStates:{},portEdgeStates:{},tileCornerStates:{},tileEdgeStates:{}},b=w0.b;
 hexes.forEach(({q,r},i)=>{const t=b.tiles[i];map.tileHexStates[i]={x:q,y:r,type:t?t[1]+1:0,diceNumber:t?t[0]:0}});
 for(let x=-4;x<=4;x++)for(let y=-4;y<=4;y++)for(let z=0;z<3;z++){const e=R.edge({x,y,z}),c=R.corner({x,y,z});if(c)map.tileCornerStates[c]={x,y,z};if(e!==undefined)map.tileEdgeStates[e]={x,y,z}}
 b.pairs.forEach(([a,c],i)=>{map.portEdgeStates[i]={...map.tileEdgeStates[X.edgeId(a,c)],type:b.ports[i]==='3'?1:2+M.RES.indexOf(b.ports[i])}});
 const s=X.create(position),hide=i=>view!=null&&i!==view,cards=i=>s.p[i].hand.flatMap((n,r)=>Array(n).fill(hide(i)?0:r+1)),dev=i=>s.p[i].dev.flatMap((n,c)=>Array(n).fill(hide(i)?10:c+11));
 const per=f=>Object.fromEntries(order.map((c,i)=>[c,f(i)])),initialState={mapState:map,playerStates:per(()=>({resourceCards:{cards:[]}})),mechanicDevelopmentCardsState:{players:per(()=>({developmentCards:{cards:[]},developmentCardsUsed:[]}))},mechanicRobberState:{locationTileIndex:b.desert},bankState:{resourceCards:{1:19,2:19,3:19,4:19,5:19}},currentState:{currentTurnPlayerColor:order[0]}};
 const out=[],hist=Array(11).fill(0);let id=0;
 for(const e of events){
  if(e.kind==='end')continue;const {kind,actor:i,pub:o}=e,before=s.p.map(p=>p.hand.join()+'/'+p.dev.join()+'/'+p.used.join()),ro=s.road,ar=s.army,len=s.len.slice(),act=s.act;
  reduce(s,e);const c={},log=[],say=t=>log.push(t);
  if(kind==='settle')c.mapState={tileCornerStates:{[o.node]:{owner:order[i],buildingType:1}}};if(kind==='city')c.mapState={tileCornerStates:{[o.node]:{buildingType:2}}};if(kind==='road')c.mapState={tileEdgeStates:{[o.edge]:{owner:order[i],type:1}}};
  if(o.grant)say({type:47,playerColor:order[i],distributionType:0,cardsToBroadcast:o.grant.flatMap((n,r)=>Array(n).fill(r+1))});
  if(kind==='roll'){hist[o.dice[0]+o.dice[1]-2]++;c.diceState={dice1:o.dice[0],dice2:o.dice[1],diceThrown:true};say({type:10,playerColor:order[i],firstDice:o.dice[0],secondDice:o.dice[1]});
   o.got.forEach((g,j)=>{if(X.sum(g))say({type:47,playerColor:order[j],distributionType:1,cardsToBroadcast:g.flatMap((n,r)=>Array(n).fill(r+1))})});
   if(o.short)for(let r=0;r<5;r++){const t=o.short.reduce((a,v)=>a+v[r],0);if(t){const paid=o.got.reduce((a,v)=>a+v[r],0);say({type:48,cardEnum:r+1,bankCount:19-(19-s.bank[r]-paid)-0})}}}
  if(kind==='robber')c.mechanicRobberState={locationTileIndex:o.tile};if(kind==='buy')say({type:1,playerColor:order[i]});if(kind==='play')say({type:20,playerColor:order[i],cardEnum:o.card+11});
  if(kind==='trade')say({type:115,playerColor:order[i],acceptingPlayerColor:order[o.with]});if(kind==='bank')say({type:116,playerColor:order[i]});
  if(kind==='discard')say({type:55,playerColor:order[i],cardEnums:o.cards.flatMap((n,r)=>Array(n).fill(r+1))});
  s.p.forEach((p,j)=>{const [h,d,u]=before[j].split('/');if(p.hand.join()!==h)(c.playerStates??={})[order[j]]={resourceCards:{cards:cards(j)}};
   if(p.dev.join()!==d||p.used.join()!==u)((c.mechanicDevelopmentCardsState??={players:{}}).players)[order[j]]={developmentCards:{cards:dev(j)},developmentCardsUsed:p.used.flatMap((n,k)=>Array(n).fill(k+11)),hasUsedDevelopmentCardThisTurn:j===s.act&&s.played};
   if(s.len[j]!==len[j]||(s.road===j)!==(ro===j)){const v=(c.mechanicLongestRoadState??={})[order[j]]={longestRoad:s.len[j]};if((s.road===j)!==(ro===j))v.hasLongestRoad=s.road===j}
   if((s.army===j)!==(ar===j))(c.mechanicLargestArmyState??={})[order[j]]={hasLargestArmy:s.army===j}});
  if(s.bank)c.bankState={resourceCards:Object.fromEntries(s.bank.map((n,r)=>[r+1,n]))};if(s.act!==act||kind==='turn')c.currentState={currentTurnPlayerColor:order[s.act]};
  c.gameLogState={};log.forEach(text=>c.gameLogState[id++]={text});out.push({stateChange:c});
 }
 const endGameState=w.winner<0?undefined:{players:per(i=>({winningPlayer:i===w.winner,victoryPoints:{0:s.p[i].nS,1:s.p[i].nC}})),diceStats:hist};
 return {truth:events,file:{synthetic:true,note:'Synthetic self-play. Not a recorded match.',data:{playOrder:order,gameSettings:{modeSetting:0,extensionSetting:0,scenarioSetting:0,mapSetting:0,victoryPointsToWin:10,cardDiscardLimit:7,maxPlayers:4,diceSetting:0},eventHistory:{version:0,initialState,events:out,endGameState}}}};
}
if(require.main===module){const seed=+(process.argv[2]||21),f=process.argv[3]||path.join(__dirname,'../../fixtures/synthetic-full-game.json');require('node:fs').writeFileSync(f,JSON.stringify(make(seed).file)+'\n');console.log('Wrote',f)}
module.exports=make;
