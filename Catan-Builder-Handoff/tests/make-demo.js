/* Synthetic file for repeatable offline import tests. This is not a recorded Colonist match. */
'use strict';
const M=require('../src/model'),R=require('../src/replay'),S=require('../src/space'),cfg=require('../src/example.json');
const {nodes,edges,hexes}=M.map,b=M.board(cfg),order=[2,5,3,1];
const state={tileHexStates:{},portEdgeStates:{},tileCornerStates:{},tileEdgeStates:{}};
hexes.forEach(({q,r},i)=>{const [diceNumber,type]=b.tiles[i]||[0,-1];state.tileHexStates[i]={x:q,y:r,type:type+1,diceNumber}});
for(let x=-4;x<=4;x++)for(let y=-4;y<=4;y++)for(let z=0;z<3;z++){
 const e=R.edge({x,y,z}),c=R.corner({x,y,z});
 if(c)state.tileCornerStates[c]={x,y,z};
 if(e!==undefined)state.tileEdgeStates[e]={x,y,z};
}
const edge=(a,b)=>edges.findIndex(p=>p.includes(a)&&p.includes(b));
M.map.pairs.forEach(([a,c],i)=>{const k=b.ports[i];state.portEdgeStates[i]={...state.tileEdgeStates[edge(a,c)],type:k==='3'?1:2+M.RES.indexOf(k)}});
const playerStates={},devs={};
for(const c of order){playerStates[c]={resourceCards:{cards:[]}};devs[c]={developmentCards:{cards:[]},developmentCardsUsed:[]}}
let block=9;
const events=[],initialState={mapState:state,playerStates,mechanicDevelopmentCardsState:{players:devs},mechanicRobberState:{locationTileIndex:block}};
const game={synthetic:true,data:{playOrder:order,gameSettings:{modeSetting:0,extensionSetting:0,scenarioSetting:0,mapSetting:0,victoryPointsToWin:10,cardDiscardLimit:7,maxPlayers:4,diceSetting:0},eventHistory:{version:0,initialState,events}}};
let logid=0;
function add(change,logs=[]){
 const gameLogState={};
 logs.forEach(text=>gameLogState[logid++]={text});
 events.push({stateChange:{...change,gameLogState}});
}
const sites=[[],[],[],[]],roads=Array(72).fill(-1),hands=order.map(()=>M.zero());
function ps(){return Object.fromEntries(order.map((c,i)=>[c,{resourceCards:{cards:hands[i].flatMap((n,r)=>Array(n).fill(r+1))}}]))}
function road(i,a,b){
 const e=edge(a,b);roads[e]=i;
 const n=S.trail(roads,S.occupied(sites.map(sites=>({sites}))),i);
 add({mapState:{tileEdgeStates:{[e]:{type:1,owner:order[i]}}},mechanicLongestRoadState:{[order[i]]:{longestRoad:n}},playerStates:ps()});
}
function build(i,id,city=false,grant=false){
 if(city)sites[i].find(v=>v.id===id).city=true;
 else sites[i].push({id,city});
 if(grant)for(const [,r] of b.locations[id-1].items)hands[i][r]++;
 add({mapState:{tileCornerStates:{[id]:city?{buildingType:2}:{buildingType:1,owner:order[i]}}},playerStates:ps()});
}
for(const [i,n,v] of [[0,10,15],[1,42,47],[2,29,23],[3,41,46],[3,32,37],[2,20,25],[1,13,9],[0,40,44]]){
 build(i,n,false,sites[i].length===1);road(i,n,v);
}
const rolls=[5,8,7,9,5,6,4,10,5,6,8,4,11,5,6,9,8,3,4,10,5,8,11,6];
for(const [t,d] of rolls.entries()){
 const i=t%4,firstDice=Math.floor(d/2),secondDice=d-firstDice;
 const logs=[{type:10,playerColor:order[i],firstDice,secondDice}];
 for(let j=0;j<4;j++){
  const cards=[];
  for(const s of sites[j])for(const h of nodes[s.id-1].hexes){
   if(h===block||b.tiles[h]?.[0]!==d)continue;
   const r=b.tiles[h][1];for(let q=0;q<1+s.city;q++){hands[j][r]++;cards.push(r+1)}
  }
  if(cards.length)logs.push({type:47,playerColor:order[j],cardsToBroadcast:cards,distributionType:1});
 }
 add({diceState:{dice1:firstDice,dice2:secondDice,diceThrown:true},playerStates:ps()},logs);
 if(d===7){
  block=1;hands[0][2]--;hands[i][2]++;
  add({mechanicRobberState:{locationTileIndex:block},playerStates:ps()});
 }
 const h=hands[i],f=M.stage(sites[i].map(x=>({...b.locations[x.id-1],city:x.city})),true);
 const buy=c=>M.buy(h,{...f,cost:c},{});
 const [a,v]=[[15,11],[9,5],[23,17],[46,50]][i];
 if(t>5&&sites[i].every(x=>!x.city)&&buy(M.recipes.city))build(i,sites[i][0].id,true);
 if(roads[edge(a,v)]===-1&&buy(M.recipes.road))road(i,a,v);
 if(roads[edge(a,v)]===i&&sites[i].length===2&&buy(M.recipes.site))build(i,v);
}
const result=R.read(game);
if(result.payoutProblems.length||result.rolls.length!==24)throw new Error('Bad demo');
if(require.main===module)require('node:fs').writeFileSync(require('node:path').join(__dirname,'../fixtures/illustrative-history.json'),JSON.stringify(game,null,2)+'\n');
module.exports=game;

