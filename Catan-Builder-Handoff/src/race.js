/* Experimental postgame economic projections. Aggregate outcomes only.
   These are policy-conditional scenario frequencies. They have no empirical calibration. */
'use strict';
const Race=((M,S)=>{
const {map,recipes:R,zero,sum}=M;
function owner(values,old,minimum){
 const high=Math.max(...values);
 if(high<minimum)return -1;
 if(old>=0&&values[old]===high)return old;
 return values.filter(v=>v===high).length===1?values.indexOf(high):-1;
}
function sample(frame,{trials=250,seed=137,horizon=120,seat=0,preference='auto',trade=0,block=true}={}){
 if(!frame||frame.final||frame.next==null)throw new Error('Pick a checkpoint before the end of the record.');
 if(frame.seats.some(p=>!p.hand||!p.dev)||!S.deck(frame))throw new Error('This projection requires complete recorded hands and card counts.');
 if(!Number.isInteger(trials)||trials<1||trials>30000||!Number.isInteger(horizon)||horizon<1||horizon>500||!Number.isInteger(seat)||seat<0||seat>3||!['auto','city','site','dev','road'].includes(preference))throw new Error('Incorrect projection settings.');
 const b=M.board(frame.position),deck=S.deck(frame).flatMap((n,j)=>Array(n).fill(j+11));
 const weights=b.locations.map(v=>v.items.reduce((z,[d])=>z+M.pips(d),0));
 const winners=[],durations=[],bySeat=frame.seats.map(()=>({wins:0,finish:[],sites:0,cities:0,cards:0,army:0,road:0,swaps:0,earned:0,blocked:0}));
 for(let it=0;it<trials;it++){
  const base=(seed+Math.imul(it,0x9E3779B9))|0;
  const dice=M.random(base),chance=M.random(base^0x9f4e3dad),draw=M.random(base^0xdd3387af),steal=M.random(base^0x19511b9a);
  const stack=deck.slice();
  for(let j=stack.length-1;j>0;j--){const k=Math.floor(draw()*(j+1));[stack[k],stack[j]]=[stack[j],stack[k]]}
  const ps=frame.seats.map((s,i)=>{
   const h=zero();for(const r of s.hand)h[r]++;
   return {i,h,sites:s.sites.map(x=>({...x})),dev:s.dev.slice(),knights:s.used.filter(c=>c===11).length,
    extra:s.dev.filter(x=>x===12).length,points:s.points,force:i===seat?preference:'auto',path:null,built:false,routeVersion:-1,goal:null,version:-1};
  });
  const roads=frame.roads.slice(),occ=S.occupied(ps);
  let robber=frame.robber??-1,version=0,army=frame.seats.findIndex(s=>s.armyAward),long=frame.seats.findIndex(s=>s.roadAward),winner=-1,ended=horizon+1;
  function refresh(p){p.f=M.stage(p.sites.map(v=>({...b.locations[v.id-1],city:v.city})),true)}
  ps.forEach(refresh);
  const vp=p=>p.points+p.extra+2*(army===p.i)+2*(long===p.i);
  const publicVP=p=>vp(p)-p.extra;
  function awards(){
   long=owner(ps.map(p=>S.trail(roads,occ,p.i)),long,5);
   army=owner(ps.map(p=>p.knights),army,3);
  }
  awards();
  function routes(p){
   if(p.routeVersion===version)return p.path;
   const opts=S.sites(b,roads,occ,p.i,4);
   let best=null,high=-Infinity;
   for(const a of opts){
    const idx=M.RES.indexOf(a.port),port=idx>=0?(p.f.k[idx]>2?Math.min(5,p.f.p[idx]*.45):0):a.port==='3'&&p.f.k.includes(4)?2:0;
    const diversity=b.locations[a.id-1].items.reduce((x,[d,r])=>x+(p.f.p[r]===0?M.pips(d)*.7:0),0);
    const value=(a.pips+port+diversity+2)/(4+2*a.roads);
    if(value>high){high=value;best={...a,value}}
   }
   p.path=best;p.routeVersion=version;return best;
  }
  function next(p){
   const cities=p.sites.filter(v=>v.city).length;
   const up=cities===4?null:p.sites.filter(v=>!v.city).sort((a,b)=>weights[b.id-1]-weights[a.id-1])[0];
   const site=p.sites.length-cities<5?routes(p):null,choices=[];
   const push=(type,cost,value,details={})=>{
    const deficits=cost.map((c,r)=>Math.max(c-p.h[r],0));
    const miss=deficits.reduce((v,n,r)=>v+n/(1+p.f.p[r]*.25),0);
    const ready=M.canPay(p.h,cost,p.f.k);
    const score=value-.45*miss+(ready?1.8:0)+(p.force===type?100:0);
    choices.push({type,cost,score,...details});
   };
   if(up)push('city',R.city,weights[up.id]/5+.65,{up});
   if(site)push('site',site.roads?R.road:R.site,site.value+(site.roads===0?2.1:0),{site});
   if(stack.length)push('dev',R.dev,(publicVP(p)>=6?2.1:.6)+(army!==p.i&&p.knights===2?1:0));
   if(p.force==='road'&&routes(p)?.path.length)push('road',R.road,1,{site:routes(p)});
   return choices.sort((a,b)=>b.score-a.score)[0];
  }
  function buildRoad(p,e){
   if(e===undefined||roads[e]!==-1)return false;
   roads[e]=p.i;version++;awards();return true;
  }
  function rob(p){
   if(!block)return;
   let high=-Infinity,target=-1,victim=null;
   for(let j=0;j<19;j++){
    if(j===robber||!b.tiles[j])continue;
    const affected=map.hexes[j].corners.map(v=>occ[v.id]).filter(q=>q>=0);
    let value=0;let pick=null;
    for(const q of affected){
     const enemy=ps[q],worth=M.pips(b.tiles[j][0])*(1+publicVP(enemy)/8);
     value+=p===enemy?-2*worth:worth;
     if(p!==enemy&&sum(enemy.h)&&(!pick||publicVP(enemy)>publicVP(pick)))pick=enemy;
    }
    value+=pick?2:0;
    if(value>high){high=value;target=j;victim=pick}
   }
   robber=target;const rnd=steal();
   if(victim){let k=Math.floor(rnd*sum(victim.h));for(let r=0;r<5;r++)if((k-=victim.h[r])<0){victim.h[r]--;p.h[r]++;break}}
  }
  function play(p){
   const j=p.dev.findIndex(c=>c!==12);if(j<0)return;
   const c=p.dev.splice(j,1)[0];
   if(c===11){p.knights++;army=owner(ps.map(x=>x.knights),army,3);rob(p)}
   if(c===13){
    // Monopoly uses production visible on the map rather than hidden hand contents.
    const v=zero().map((_,r)=>ps.reduce((s,q)=>s+(q===p?0:q.f.p[r]),0)),r=v.indexOf(Math.max(...v));
    for(const q of ps)if(q!==p){p.h[r]+=q.h[r];q.h[r]=0}
   }
   if(c===14)for(let k=0;k<2;k++)if(!buildRoad(p,routes(p)?.path[0]))break;
   if(c===15)for(let k=0;k<2;k++){
    const goal=next(p)?.cost||R.city;
    const ranks=goal.map((n,r)=>(n-p.h[r])*50-p.f.p[r]);p.h[ranks.indexOf(Math.max(...ranks))]++;
   }
  }
  function swap(p,goal){
   const reserve=goal.cost;
   for(let n=1;n<4;n++){
    const q=ps[(p.i+n)%4],other=next(q)?.cost;if(!other)continue;
    let a=-1,z=-1;
    for(let r=0;r<5;r++){
     if(p.h[r]>reserve[r]&&q.h[r]<other[r])a=r;
     if(p.h[r]<reserve[r]&&q.h[r]>other[r])z=r;
    }
    if(a>=0&&z>=0){p.h[a]--;p.h[z]++;q.h[z]--;q.h[a]++;bySeat[p.i].swaps++;bySeat[q.i].swaps++;return true}
   }
   return false;
  }
  for(let t=1;t<=horizon;t++){
   const p=ps[(frame.next+t-1)%4],d=M.dice(dice());
   let offer=chance()<trade;
   if(vp(p)>=10){winner=p.i;ended=t-1;break}
   if(d===7){
    for(const q of ps)M.discard(q.h,{...q.f,reserve:next(q)?.cost});
    rob(p);
   }else{
    for(const q of ps){
     for(const r of q.f.by[d]){q.h[r]++;bySeat[q.i].earned++}
     if(block&&b.tiles[robber]?.[0]===d)for(const v of q.sites)if(map.nodes[v.id-1].hexes.includes(robber)){
      const n=v.city?2:1;q.h[b.tiles[robber][1]]-=n;bySeat[q.i].blocked+=n;
     }
    }
   }
   if(t>1||!frame.seats[p.i].played)play(p);
   for(let step=0;step<24&&vp(p)<10;step++){
    const goal=next(p);if(!goal)break;
    if(offer&&swap(p,goal))offer=false;
    const f={...p.f,cost:goal.cost};
    if(!M.buy(p.h,f,{})){M.protect(p.h,f);break}
    if(goal.type==='dev'){
     const card=stack.pop();p.dev.push(card);if(card===12)p.extra++;bySeat[p.i].cards++;
    }else if(goal.type==='city'){
     goal.up.city=true;p.points++;refresh(p);version++;bySeat[p.i].cities++;
    }else if(goal.site.path.length){
     buildRoad(p,goal.site.path[0]);
     if(goal.type==='site')continue;
    }else{
     occ[goal.site.id]=p.i;p.sites.push({id:goal.site.id,city:false});p.points++;
     version++;refresh(p);awards();bySeat[p.i].sites++;
    }
    p.force='auto';
   }
   if(vp(p)>=10){winner=p.i;ended=t;break}
  }
  winners.push(winner);durations.push(ended);
  if(winner>=0){bySeat[winner].wins++;bySeat[winner].finish.push(ended)}
  if(army>=0)bySeat[army].army++;if(long>=0)bySeat[long].road++;
 }
 return {trials,horizon,seed,preference,seat,winners,durations,
  unresolved:winners.filter(v=>v<0).length/trials,
  seats:bySeat.map(v=>({frequency:v.wins/trials,road:v.road/trials,army:v.army/trials,
    sites:v.sites/trials,cities:v.cities/trials,dev:v.cards/trials,trades:v.swaps/trials,gross:v.earned/trials,blocked:v.blocked/trials}))};
}
function compare(frame,opts={}){
 const baseline=sample(frame,{...opts,preference:'auto'}),alternative=sample(frame,opts);
 const i=alternative.seat,delta=M.paired(alternative.winners.map(n=>+(n===i)),baseline.winners.map(n=>+(n===i)));
 return {baseline,alternative,delta};
}
return {owner,sample,compare};
})(typeof module!=='undefined'&&module.exports?require('./model'):Model,typeof module!=='undefined'&&module.exports?require('./space'):Space);
if(typeof module!=='undefined'&&module.exports)module.exports=Race;

