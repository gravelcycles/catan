/* Reactive policies. choose(view, state) sees only viewOf(world, seat). Rival hands are never available here.
   Weights are assumptions, checked only by self-play on random boards (docs/EVALUATION.md).
   They have not been fitted to recorded games. */
'use strict';
const M=require('../../src/model'),S=require('../../src/space'),X=require('./rules'),{eta}=require('./economy');
const {zero,sum,COST,map,covers}=X;
const POLICIES={
 'reactive-1':{id:'reactive-1',label:'Balanced',city:1,site:1,dev:2.2,road:1,note:'Scores each build by points and future income per roll of waiting.'},
 'builder-1':{id:'builder-1',label:'Cities and cards',city:1.35,site:.9,dev:2.7,road:.6,note:'Balanced, with extra weight on cities and development cards.'},
 'expander-1':{id:'expander-1',label:'Expansion and roads',city:.85,site:1.4,dev:1.4,road:1.5,note:'Balanced, with extra weight on new sites and longest road.'}
};
const fresh=()=>({ver:-1,routes:null,ext:null,force:null,offered:-1,ord:0});
function routes(v,s){
 if(s.ver!==v.ver){s.ver=v.ver;s.routes=null;s.ext=null}
 if(!s.routes){s.routes=S.sites(v.b,v.roads,v.occ,v.seat,4);if(v.closed)s.routes=s.routes.filter(a=>!(v.closed[a.id]>>v.seat&1))}
 return s.routes;
}
// Best single edge for the longest trail, only looked up when the award is within reach.
function extension(v,s){
 routes(v,s);if(s.ext)return s.ext;const i=v.seat,roads=v.roads.slice();let best={e:-1,len:v.len[i]};
 if(v.p[i].nR<15)for(let e=0;e<72;e++)if(X.roadOK(v,i,e)){roads[e]=i;const n=X.trail(roads,v.occ,i);roads[e]=-1;if(n>best.len)best={e,len:n}}
 return s.ext=best;
}
function goals(v,s,P){
 const i=v.seat,me=v.p[i],h=v.me.hand,k=v.me.k,p=v.me.pip,mine=me.points+v.me.dev[1],lead=Math.max(...v.p.map(q=>q.points));
 const left=Math.max(8,Math.min(60,6*(v.target>90?6:v.target-lead)+6)),card=left/36/5.2,out=[];
 const add=(type,cost,total,vp,gain,extra)=>{
  const wait=eta(h,total,p,k);let score=(vp+gain)*(P[type==='settle'?'site':type]??1)/(wait+3.5);
  if(mine+vp>=v.target)score+=3/(wait+1);const f=s.force;
  if(f&&f.goal===type&&(f.node==null||f.node===extra.node))score+=100;
  out.push({type,cost,total,wait,score,...extra});
 };
 if(me.nC<4)for(const n of me.sites)if(!v.city[n])add('city',COST.city,COST.city,1,v.b.pips[n]*card,{node:n});
 if(me.nS<5||s.force?.node!=null){
  const f=s.force;let seen=0;
  for(const a of routes(v,s)){
   const forced=f&&(f.goal==='settle'||f.goal==='port')&&(f.node!=null?a.id===f.node:f.goal==='port'?a.port!=='-':false);
   if(!forced&&(seen>=5||a.roads>3||me.nS>=5))continue;if(!forced)seen++;
   if(me.nS>=5)continue;
   const loc=v.b.locations[a.id-1];let extra=0;for(const [d,r] of loc.items)if(!p[r])extra+=(6-Math.abs(7-d))*.5;
   if(a.port!=='-'){const r=M.RES.indexOf(a.port);extra+=a.port==='3'?(k.some(x=>x===4)?2:0):k[r]>2?Math.min(6,p[r]*.45):0}
   const total=[1+a.roads,1+a.roads,1,1,0];
   add('settle',a.roads?COST.road:COST.settle,total,1,(a.pips+extra)*card*(1-.07*a.roads),{node:a.id,edge:a.path[0],roads:a.roads,port:a.port});
   if(forced&&f.goal==='port')out[out.length-1].score+=100;
  }
 }
 if(v.deckN>0){
  const kn=me.used[0]+v.me.dev[0],hold=v.army>=0?v.p[v.army].used[0]:2;let army=0;
  if(v.army!==i){const need=Math.max(hold+1-kn,1);army=1.1/need/need}else army=.25;
  add('dev',COST.dev,COST.dev,0,.42+army+(mine>=7?.35:0),{});
 }
 if(me.nR<15&&(v.len[i]>=3||s.force?.goal==='road'||s.force?.goal==='army')&&v.road!==i){
  const goal=Math.max(5,v.road>=0?v.len[v.road]+1:5),n=goal-v.len[i];
  if(n<=3||s.force?.goal==='road'){const x=extension(v,s);if(x.e>=0)add('road',COST.road,[Math.max(n,1),Math.max(n,1),0,0,0],2,v.road>=0?.8:0,{edge:x.e,need:n})}
 }
 if(s.force?.goal==='army')for(const g of out)if(g.type==='dev')g.score+=100;
 return out.sort((a,b)=>b.score-a.score);
}
// One exact step toward a payable goal: a bank exchange, or null when the hand already covers it.
function exchange(h,c,k,bank,p){
 let get=-1;for(let r=0;r<5;r++)if(h[r]<c[r]&&(get<0||c[r]-h[r]>c[get]-h[get]))get=r;
 if(get<0)return null;let give=-1,best=-1e9;
 for(let r=0;r<5;r++)if(h[r]-c[r]>=k[r]){const v=-20*k[r]+Math.min(h[r]-c[r]-k[r],9)+p[r]/40;if(v>best){best=v;give=r}}
 return give<0||bank[get]<1?undefined:{t:'bank',give,get};
}
function setup(v,ch){
 const i=v.seat,me=v.p[i];
 if(v.setup%2===0){let best=null;for(let n=1;n<=54;n++)if(X.openNode(v,n)){const z=siteValue(v,n,me.sites[0]);if(!best||z>best.z)best={n,z}}return {t:'settle',n:best.n}}
 const at=me.sites[me.sites.length-1];let best=null;
 for(const [to,e] of X.adj[at])if(v.roads[e]<0){let z=0;for(const [n2] of X.adj[to])if(n2!==at&&X.openNode(v,n2))z=Math.max(z,v.b.pips[n2]+(v.b.locations[n2-1].port!=='-'?1.5:0));if(!best||z>best.z)best={e,z}}
 return {t:'road',e:best.e};
}
const WEIGHT=[1.02,1.02,.92,1.12,1.08];
function siteValue(v,n,first){
 const L=v.b.locations[n-1],p=zero();if(first)for(const [d,r] of v.b.locations[first-1].items)p[r]+=6-Math.abs(7-d);
 let z=0;const mine=zero();for(const [d,r] of L.items)mine[r]+=6-Math.abs(7-d);
 for(let r=0;r<5;r++){z+=mine[r]*WEIGHT[r];if(mine[r]&&!p[r])z+=1.6}
 if(L.port==='3')z+=1;else if(L.port!=='-')z+=.4+.22*(p[M.RES.indexOf(L.port)]+mine[M.RES.indexOf(L.port)]);
 return z;
}
function robber(v){
 const i=v.seat;let best=null,lead=-1;v.p.forEach((q,j)=>{if(j!==i&&(lead<0||q.points>v.p[lead].points))lead=j});
 for(let t=0;t<19;t++){
  if(t===v.robber)continue;const tile=v.b.tiles[t],pip=tile?6-Math.abs(7-tile[0]):0;let z=0,steal=0;
  for(const n of v.b.nodesOf[t]){const j=v.occ[n];if(j<0)continue;const q=pip*(v.city[n]?2:1);
   if(j===i)z-=2.2*q;else{const w=v.robberMode==='leader'?(j===lead?2.5:.1):.55+v.p[j].points/7;z+=q*w;if(v.p[j].n)steal=Math.max(steal,1.4*w)}}
  z+=steal;if(!best||z>best.z)best={t,z};
 }
 return {t:'robber',tile:best.t};
}
function victim(v){const c=X.victims(v,v.seat);return {t:'steal',from:c.sort((a,b)=>v.p[b].points-v.p[a].points||v.p[b].n-v.p[a].n||a-b)[0]}}
function discard(v,s,P){
 const h=v.me.hand.slice(),g=goals(v,s,P)[0],need=v.need[v.seat],out=zero(),keep=g?g.total:zero();
 for(let n=need;n--;){let b=-1,z=-1e9;for(let r=0;r<5;r++)if(h[r]){const spare=h[r]-keep[r],q=(spare>0?100:0)+4*spare+v.me.pip[r]/5+v.me.k[r];if(q>z){z=q;b=r}}h[b]--;out[b]++}
 return {t:'discard',seat:v.seat,cards:out};
}
// Estimated opposing cards of each resource from public hand sizes and public production.
function guess(v,r){let n=0;for(let j=0;j<4;j++)if(j!==v.seat&&v.p[j].total)n+=v.p[j].n*(v.p[j].pip[r]+1)/(v.p[j].total+5);return n}
function card(v,s,P){
 if(v.played)return null;const d=v.me.dev,f=v.me.fresh,i=v.seat,have=c=>d[c]-f[c]>0;
 if(have(0)){
  const kn=v.p[i].used[0]+1,takes=v.army!==i&&kn>=3&&kn>(v.army>=0?v.p[v.army].used[0]:2);
  const blocked=v.robber>=0&&v.b.tiles[v.robber]&&v.b.nodesOf[v.robber].some(n=>v.occ[n]===i);
  if(takes||blocked||v.phase==='tradeBuild')return {t:'play',c:0};
 }
 if(v.phase!=='tradeBuild')return null;
 const g=goals(v,s,P)[0];if(!g)return null;const h=v.me.hand,miss=g.total.map((c,r)=>Math.max(c-h[r],0)),n=sum(miss);
 if(have(4)&&sum(v.bank)>1&&n>0&&(n<=2||sum(h)>=5))return {t:'play',c:4};
 if(have(2)){for(let r=0;r<5;r++)if(guess(v,r)>=(miss[r]?2.2:4))return {t:'play',c:2}}
 if(have(3)&&v.p[i].nR<14&&X.anyRoad({...v,p:v.p},i)&&(g.type==='road'||(g.type==='settle'&&g.roads)||v.len[i]>=3||v.turn>40))return {t:'play',c:3};
 return null;
}
function resolve(v,s,P){
 const g=goals(v,s,P)[0],h=v.me.hand,c=g?g.total:COST.city;
 if(v.pend===2){let b=0,z=-1;for(let r=0;r<5;r++){const q=guess(v,r)*(h[r]<c[r]?1.8:1);if(q>z){z=q;b=r}}return {t:'mono',r:b}}
 const get=zero(),bank=v.bank.slice();for(let n=Math.min(2,sum(bank));n--;){let b=-1,z=-1e9;for(let r=0;r<5;r++)if(bank[r]){const q=(c[r]-h[r]-get[r])*50-v.me.pip[r];if(q>z){z=q;b=r}}get[b]++;bank[b]--}
 return {t:'plenty',get};
}
function road(v,s,P){
 const g=goals(v,s,P).find(g=>(g.type==='settle'&&g.roads)||g.type==='road');if(g)return {t:'road',e:g.edge};
 const x=extension(v,s);if(x.e>=0)return {t:'road',e:x.e};for(let e=0;e<72;e++)if(X.roadOK(v,v.seat,e))return {t:'road',e};
}
const BUILD={city:g=>({t:'city',n:g.node}),settle:g=>g.roads?{t:'road',e:g.edge}:{t:'settle',n:g.node},dev:()=>({t:'buy'}),road:g=>({t:'road',e:g.edge})};
/* The next single action. s holds caches and an optional priority {goal,node}. Ends the turn when nothing helps. */
function choose(v,s,P=POLICIES['reactive-1'],opt={}){
 if(v.phase==='discard')return discard(v,s,P);
 if(v.phase==='setup')return setup(v);
 if(v.phase==='robber')return v.stealing?victim(v):robber(v);
 if(v.pend)return resolve(v,s,P);if(v.free)return road(v,s,P);
 const c=card(v,s,P);if(c)return c;if(v.phase==='preRoll')return {t:'roll'};
 const list=goals(v,s,P),h=v.me.hand,k=v.me.k,g=list[0];if(!g)return {t:'end'};
 const go=a=>{const x=exchange(h,a.cost,k,v.bank,v.me.pip);return x===null?BUILD[a.type](a):x};
 if(M.canPay(h,g.cost,k)){const x=go(g);if(x)return x}
 // A trade is attempted before settling for the second choice.
 if(opt.offer&&s.offered!==v.turn){s.offered=v.turn;const o=offer(v,g);if(o)return o}
 // Buy something else only if it does not delay the main goal.
 if(!s.force)for(let j=1;j<list.length&&j<6;j++){const a=list[j];if(!covers(h,a.cost))continue;
  const rest=h.map((n,r)=>n-a.cost[r]);if(eta(rest,g.total,v.me.pip,k)<=g.wait+1||a.score>g.score*.8)return BUILD[a.type](a)}
 // Convert a surplus instead of exposing a large hand to a seven.
 if(v.me.n>7||g.total.some((c,r)=>h[r]<c&&!v.me.pip[r])){const x=exchange(h,g.total,k,v.bank,v.me.pip);if(x)return x}
 return {t:'end'};
}
// The active seat asks for one card it lacks and offers its largest surplus, using its own hand only.
function offer(v,g){
 const h=v.me.hand;let get=-1,give=-1;for(let r=0;r<5;r++){if(h[r]<g.total[r]&&(get<0||v.me.pip[r]<v.me.pip[get]))get=r;const spare=h[r]-g.total[r];if(spare>0&&(give<0||spare>h[give]-g.total[give]))give=r}
 return get<0||give<0?null:{t:'offer',give,get};
}
// A rival answers from its own view. Refusing a visible leader is a switchable assumption.
function respond(v,s,P,{from,give,get},refuseLeader=true){
 const h=v.me.hand;if(h[get]<1)return 'no card';if(refuseLeader&&v.p[from].points>=v.target-2)return 'leader';
 const g=goals(v,s,P)[0];if(!g)return 'no use';const after=h.slice();after[get]--;after[give]++;
 const a=eta(h,g.total,v.me.pip,v.me.k),b=eta(after,g.total,v.me.pip,v.me.k);return b<a-.3?'yes':'no use';
}
module.exports={POLICIES,fresh,choose,goals,respond,siteValue,routes,extension,guess};
