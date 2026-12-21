/* A production and timing model, not a game engine. No dependencies.
   Every array in resource space uses lumber, brick, sheep, wheat, ore, in that order. */
'use strict';
const Model = (() => {
const RES='LBSWO', names=['Wood','Brick','Sheep','Wheat','Ore'];
const recipes={road:[1,1,0,0,0], site:[1,1,1,1,0], expand:[2,2,1,1,0], city:[0,0,0,2,3], dev:[0,0,1,1,1]};
const zero=()=>[0,0,0,0,0], sum=a=>a.reduce((s,x)=>s+x,0);
const pips=n=>Math.max(0,6-Math.abs(7-n));
function check(ok,msg){if(!ok)throw new Error(msg)}
function integer(x,lo,hi,label){check(Number.isInteger(x)&&x>=lo&&x<=hi,label+' must be an integer from '+lo+' to '+hi+'.');return x}
const words=s=>String(s||'').trim().toUpperCase().split(/\s+/).filter(Boolean);
const tokens=s=>String(s||'').toUpperCase().replace(/\s/g,'');
function tile(s){
 if(s==='-') return null;
 check(/^(?:[2-68-9]|1[012])[LBSWO]$/.test(s),'Invalid tile “'+s+'”. Use 6L, 10O or - for desert.');
 return [+s.slice(0,-1),RES.indexOf(s.slice(-1))];
}
// In these units, a pointy hex center is (2q+r, 3r). Equal integer corners are one node.
function geometry(){
 const hexes=[],nodes=[],byPos=new Map(),edges=new Map();
 for(let r=-2;r<=2;r++)for(let q=-2;q<=2;q++)if(Math.abs(q+r)<=2){
  const x=2*q+r,y=3*r,id=hexes.length;
  const corners=[[0,-2],[1,-1],[1,1],[0,2],[-1,1],[-1,-1]].map(([u,v])=>{
   const a=x+u,b=y+v,key=a+','+b;
   if(!byPos.has(key)){const obj={x:a,y:b,hexes:[],near:[]};byPos.set(key,obj);nodes.push(obj)}
   const obj=byPos.get(key);obj.hexes.push(id);return obj;
  });
  hexes.push({q,r,x,y,corners});
 }
 nodes.sort((a,b)=>a.y-b.y||a.x-b.x).forEach((n,j)=>n.id=j+1);
 for(const h of hexes)h.corners.forEach((v,i)=>{
  const w=h.corners[(i+1)%6],e=[v.id,w.id].sort((a,b)=>a-b);
  if(!edges.has(e.join())){edges.set(e.join(),e);v.near.push(w.id);w.near.push(v.id)}
 });
 const pairs=[[2,6],[7,11],[27,33],[43,47],[54,50],[52,48],[39,34],[22,17],[4,1]];
 return {hexes,nodes,edges:[...edges.values()],pairs};
}
const map=geometry();
function board(conf){
 const labels=words(conf.tiles),ports=words(conf.ports);
 check(labels.length===19,'Use 19 tile entries in rows of 3, 4, 5, 4 and 3.');
 check(ports.length===9&&ports.every(v=>/^[3LBSWO-]$/.test(v)),'Supply 9 port codes. Use 3, L, B, S, W, O or -.');
 const tiles=labels.map(tile),pairs=conf.portPairs||map.pairs;
 check(Array.isArray(pairs)&&pairs.length===9&&pairs.every(v=>Array.isArray(v)&&v.length===2&&v.every(n=>Number.isInteger(n)&&n>=1&&n<=54)&&map.nodes[v[0]-1].near.includes(v[1]))&&new Set(pairs.flat()).size===18,'Use nine separate paired port edges.');
 const locations=map.nodes.map(n=>{
  const pi=pairs.findIndex(p=>p.includes(n.id));
  return {id:n.id,items:n.hexes.map(j=>tiles[j]).filter(Boolean),port:pi<0?'-':ports[pi]};
 });
 return {labels,tiles,ports,locations,pairs};
}
function location(raw,brd){
 let [s,override,...rest]=String(raw||'').trim().toUpperCase().split('@');
 check(rest.length===0&&(override===undefined||/^[3LBSWO-]$/.test(override)),'Use a port suffix such as @3, @L or @-.');
 let place;
 if(/^\d+$/.test(s)) place=brd.locations[integer(+s,1,54,'Intersection')-1];
 else {check(s&&s.split(',').length<=3,'Enter a node ID or up to three comma-separated tiles per site.');
  place={id:null,items:s.split(',').map(tile).filter(Boolean),port:'-'};
 }
 return {...place,port:override||place.port};
}
// Sustainable bundles per 36 rolls. Fractional bank conversions are allowed here only.
function throughput(p,k,c){
 check(sum(c)>0,'A bundle must cost at least one card.');
 let lo=0,hi=sum(p)/sum(c);
 for(let j=0;j<52;j++){
  const q=(lo+hi)/2;let bal=0;
  for(let r=0;r<5;r++){const s=p[r]-q*c[r];bal+=s>0?s/k[r]:s}
  if(bal>=0)lo=q;else hi=q;
 }
 return lo;
}
function stage(sites,enabled){
 const by=Array.from({length:13},()=>[]),p=zero(),k=[4,4,4,4,4];
 let points=0;
 for(const {items,port,city} of sites){
  points+=city?2:1;
  for(const [d,r] of items)for(let m=0;m<(city?2:1);m++){by[d].push(r);p[r]+=pips(d)}
  if(enabled&&port!=='-')for(let r=0;r<5;r++)k[r]=Math.min(k[r],port==='3'?3:port===RES[r]?2:4);
 }
 let e2=0,hit=0;
 for(let d=2;d<=12;d++)if(by[d].length){e2+=pips(d)*by[d].length**2/36;hit+=pips(d)/36}
 return {by,p,k,points,total:sum(p),variance:Math.max(0,e2-(sum(p)/36)**2),hit,sites:sites.slice(),cost:null};
}
function prepare(conf){
 const brd=board(conf),taken=[],warnings=[];
 check(conf.players.length===4,'This model expects four seats.');
 const players=conf.players.map((raw,i)=>{
  const label=raw.name+' • ',start=words(raw.start),plan=tokens(raw.plan);
  check(start.length>=2&&start.length<=9,label+'Enter at least two occupied sites and at most nine.');
  check(/^[ABDR1-9]{0,20}$/.test(plan),label+'Plans take up to 20 steps. Use A, B, R, D or a site number.');
  const sites=start.map(str=>({...location(str.replace(/^\*/,''),brd),city:str.startsWith('*')}));
  check(sites.filter(s=>s.city).length<=4&&sites.filter(s=>!s.city).length<=5,label+'Check the number of cities and settlements.');
  const hand=zero();
  if(tokens(raw.hand)==='AUTO'){for(const [,r] of sites[1].items)hand[r]++}
  else if(tokens(raw.hand)!=='-'&&tokens(raw.hand)!=='0'){
   const h=tokens(raw.hand);check(/^[LBSWO]{0,95}$/.test(h),label+'Enter hand as card letters, e.g. LLWO, auto or -.');
   for(const c of h)hand[RES.indexOf(c)]++;
  }
  const enabled=conf.usePorts!==false&&raw.disablePorts!==true;
  const stages=[],used=new Set();
  function add(action,cost,reserve,doIt){
   const f=stage(sites,enabled);
   stages.push({...f,action,cost,reserve:reserve||cost});doIt();
  }
  for(const act of plan){
   if(act==='A'||act==='B'){
    check(!used.has(act),label+'Each expansion site can be used once.');used.add(act);
    check(sites.filter(s=>!s.city).length<5,label+'Upgrade a settlement before adding another.');
    const place=location(raw[act.toLowerCase()],brd),roads=integer(raw.roads[act==='A'?0:1],0,15,label+'Road count');
    for(let j=roads;j>0;j--)add('road',recipes.road,[j+1,j+1,1,1,0],()=>{});
    add('site',recipes.site,null,()=>sites.push({...place,city:false}));
   }else if(act==='R'||act==='D')add(act==='R'?'road':'dev',act==='R'?recipes.road:recipes.dev,null,()=>{});
   else {
    const j=Number(act)-1;
    check(sites[j]&&!sites[j].city,label+'Site '+act+' must already be a settlement to upgrade it.');
    check(sites.filter(s=>s.city).length<4,label+'Four cities are already on the board.');
    add('city',recipes.city,null,()=>sites[j]={...sites[j],city:true});
   }
  }
  stages.push(stage(sites,enabled));
  for(const s of sites)if(s.id) {
    for(const id of taken)if(id===s.id||map.nodes[id-1].near.includes(s.id))warnings.push('Nodes '+id+' and '+s.id+' overlap or violate spacing. Forecasts treat routes as independent.');
    taken.push(s.id);
  }
  check(stages.length<=64,label+'Shorten this plan to 63 individual purchases or less.');
  return {name:raw.name,raw,hand,plan,stages};
 });
 return {players,brd,warnings:[...new Set(warnings)]};
}
// Test exact affordability. Protect all direct ingredients first, then count whole trades.
function canPay(h,c,k){
 let spare=0;
 for(let r=0;r<5;r++){const d=h[r]-c[r];spare+=d<0?d:Math.floor(d/k[r])}
 return spare>=0;
}
function buy(h,f,next){
 const c=f.cost,k=f.k;
 if(!canPay(h,c,k))return false;
 let due=0;
 for(let r=0;r<5;r++){
  if(h[r]<c[r]){due+=c[r]-h[r];h[r]=0}
  else h[r]-=c[r];
 }
 // Prefer cheap conversions and avoid sacrificing inputs to the next purchase when possible.
 while(due>0){
  let best=-1,score=-Infinity;
  for(let r=0;r<5;r++)if(h[r]>=k[r]){
   const v=h[r]-k[r],guard=next.reserve?next.reserve[r]:0;
   const val=-20*k[r]-4*Math.max(0,guard-v)+Math.min(v,9)+f.p[r]/40;
   if(val>score){best=r;score=val}
  }
  if(best<0)throw new Error('Conversion invariant failed.');
  h[best]-=k[best];due--;
 }
 return true;
}
// Reduce exposure to discards while saving for a multi-card purchase.
// Each exchange fills a current deficit, so the loop finishes in at most sum(cost) steps.
function protect(h,f){
 const c=f.cost;
 while(true){
  let src=-1,dst=-1;
  for(let r=0;r<5;r++){
   if(h[r]<c[r]&&(dst<0||f.p[r]<f.p[dst]))dst=r;
   if(h[r]-c[r]>=f.k[r]&&(src<0||f.k[r]<f.k[src]||(f.k[r]===f.k[src]&&h[r]-c[r]>h[src]-c[src])))src=r;
  }
  if(src<0||dst<0||(f.p[dst]>0&&sum(h)<8))break;
  h[src]-=f.k[src];h[dst]++;
 }
}
function discard(h,f){
 const n=h[0]+h[1]+h[2]+h[3]+h[4];if(n<=7)return 0;
 const loss=Math.floor(n/2);
 for(let j=0;j<loss;j++){
  let best=-1,val=-Infinity;
  for(let r=0;r<5;r++)if(h[r]){
   const spare=h[r]-(f.reserve?f.reserve[r]:0);
   const v=(spare>0?100:0)+4*spare+f.p[r]/5+f.k[r];
   if(v>val){val=v;best=r}
  }
  h[best]--;
 }
 return loss;
}
// One reciprocal 1:1 swap if both players have an excess and a deficit for their next bundle.
function swap(i,states,players){
 const a=states[i],f=players[i].stages[a.j];if(!f.reserve)return false;
 for(let delta=1;delta<4;delta++){
  const j=(i+delta)%4,b=states[j],g=players[j].stages[b.j];if(!g.reserve)continue;
  let give=-1,get=-1;
  for(let r=0;r<5;r++){
   if(a.h[r]>f.reserve[r]&&b.h[r]<g.reserve[r])give=r;
   if(a.h[r]<f.reserve[r]&&b.h[r]>g.reserve[r])get=r;
  }
  if(give>=0&&get>=0){
   a.h[give]--;b.h[give]++;a.h[get]++;b.h[get]--;a.trades++;b.trades++;return true;
  }
 }
 return false;
}
function random(seed){
 // Mulberry32. A new deterministic stream for each trial, independent of plan and horizon.
 return ()=>{let t=seed=(seed+0x6D2B79F5)|0;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296};
}
function dice(u){const v=Math.floor(36*u);return 2+Math.floor(v/6)+(v%6)}
function run(conf,probe=null){
 const prep=prepare(conf),ps=prep.players,H=integer(conf.rolls,1,1000,'Horizon'),N=integer(conf.trials,1,1000000,'Trials');
 const first=integer(conf.first,0,3,'Next seat');integer(conf.seed,0,4294967295,'Seed');
 check(Number.isFinite(conf.trade)&&conf.trade>=0&&conf.trade<=1,'Trade chance must be between 0 and 1.');
 if(probe){
  check(Object.hasOwn(recipes,probe)&&conf.trade===0,'Benchmarks require a known cost and no player trades.');
  // A separate purchasing-power benchmark, ignoring space, pieces and rivals.
  for(const p of ps){
   const f=p.stages[0],actions=probe==='expand'?['road','site']:[probe];
   p.stages=actions.map((x,j)=>({...f,cost:recipes[x],action:x,reserve:j===0?recipes[probe]:recipes[x]})).concat(f);
  }
 }
 const hist=()=>new Float64Array(H+1);
 const results=ps.map(p=>({p,counts:p.stages.map(hist),first:hist(),gross:hist(),lost:hist(),trades:hist(),hands:hist(),observed:[],hits:[],completed:[],earned:[]}));
 for(let it=0;it<N;it++){
  const rand=random((conf.seed+Math.imul(it,0x9E3779B9))|0);
  const states=ps.map((p,i)=>{
   const points=p.stages[0].points;results[i].counts[0][0]++;
   results[i].hands[0]+=sum(p.hand);
   return {h:p.hand.slice(),j:0,gross:0,lost:0,trades:0,hit:points>=5?0:H+1,area:0};
  });
  let won=states.some(a=>a.hit===0);
  for(let t=1;t<=H;t++){
   const d=dice(rand()),tradeCoin=rand(),i=(first+t-1)%4;
   for(let b=0;b<4;b++){
    const a=states[b],f=ps[b].stages[a.j],pay=f.by[d];
    a.area+=f.total;a.gross+=pay.length;
    for(let z=0;z<pay.length;z++)a.h[pay[z]]++;
    if(d===7&&conf.discards)a.lost+=discard(a.h,f);
   }
   const a=states[i],stages=ps[i].stages;
   let tryTrade=tradeCoin<conf.trade;
   while(a.j<stages.length-1){
    const f=stages[a.j];
    if(tryTrade&&swap(i,states,ps))tryTrade=false;
    if(!buy(a.h,f,stages[a.j+1])){
     if(conf.protect!==false)protect(a.h,f);
     break;
    }
    a.j++;
    if(a.hit===H+1&&stages[a.j].points>=5){
     a.hit=t;if(!won){results[i].first[t]++;won=true}
    }
   }
   for(let b=0;b<4;b++){
    const a=states[b],r=results[b],h=a.h;
    r.counts[a.j][t]++;r.gross[t]+=a.gross;r.lost[t]+=a.lost;r.trades[t]+=a.trades;
    r.hands[t]+=h[0]+h[1]+h[2]+h[3]+h[4];
   }
  }
  for(let b=0;b<4;b++){
   const a=states[b],r=results[b];r.hits.push(a.hit);r.observed.push(a.gross);r.earned.push(a.area/36);
   r.completed.push(a.j===ps[b].stages.length-1);
  }
 }
 for(const r of results){
  r.pips=hist();r.vp=hist();r.reached=hist();r.cards=hist();r.finish=hist();r.city=hist();r.settle=hist();r.port=hist();r.dev=hist();
  r.third=hist();r.fourth=hist();
  let city=false,site=false,dev=false;
  for(let j=0;j<r.counts.length;j++){
   const stage=r.p.stages[j],last=j?r.p.stages[j-1].action:null;
   city ||= last==='city';site ||=last==='site';dev ||=last==='dev';
   for(let t=0;t<=H;t++){
    const w=r.counts[j][t]/N;
    r.pips[t]+=stage.total*w;r.vp[t]+=stage.points*w;
    if(stage.points>=3)r.third[t]+=w;
    if(stage.points>=4)r.fourth[t]+=w;
    if(stage.points>=5)r.reached[t]+=w;
    if(j===r.counts.length-1)r.finish[t]+=w;
    if(city)r.city[t]+=w;
    if(site)r.settle[t]+=w;
    if(dev)r.dev[t]+=w;
    if(stage.k.some(x=>x<4))r.port[t]+=w;
   }
  }
  for(let t=0;t<=H;t++){
   r.first[t]=r.first[t]/N+(t?r.first[t-1]:0);
   r.gross[t]/=N;r.lost[t]/=N;r.trades[t]/=N;r.hands[t]/=N;
   if(t)r.cards[t]=r.cards[t-1]+r.pips[t-1]/36;
  }
 }
 return {...prep,H,N,results,conf};
}
function quantile(cdf,p=.5){return cdf.findIndex(x=>x+1e-12>=p)}
function summary(out,t=out.H){
 return out.results.map(r=>({name:r.p.name,initial:r.pips[0],expected:r.cards[t],observed:r.gross[t],pips:r.pips[t],meanPoints:r.vp[t],first:r.first[t],reached:r.reached[t],medianFive:quantile(r.reached),fastFive:quantile(r.reached,.1),slowFive:quantile(r.reached,.9),medianCity:quantile(r.city),medianSite:quantile(r.settle),medianPort:quantile(r.port),medianFinish:quantile(r.finish),trades:r.trades[t],lost:r.lost[t],hand:r.hands[t]}));
}
// Weighted averages of position-level metrics, keeping joint ownership of ports and production.
function quality(r,t,n,c){
 let q=0,gross=0,bank=0;const p=zero();
 for(let j=0;j<r.counts.length;j++){
  const w=r.counts[j][t]/n;if(w===0)continue;
  const f=r.p.stages[j];q+=w*throughput(f.p,f.k,c);bank+=w*throughput(f.p,[4,4,4,4,4],c);gross+=w*f.total;
  for(let z=0;z<5;z++)p[z]+=w*f.p[z];
 }
 return {q,star:q*sum(c),bank,gross,p};
}
// Fixed pre-roll exposure audit. Counts refer to completed plan symbols, excluding automatic roads.
// This uses what was actually in place before each roll, independent of the forecast policy.
function audit(conf,log){
 const {players}=prepare(conf),last=[0,0,0,0];
 const rows=players.map(p=>({name:p.name,expected:0,got:0,variance:0,by:zero(),actual:zero(),trace:[0]}));
 let n=0;
 for(const line of log.split(/\r?\n/)){
  if(!line.trim())continue;
  const parts=line.split('|');check(parts.length<=2,'Use at most one | per line.');
  const progress=parts.length===2?words(parts[0]).map(Number):last.slice();
  check(progress.length===4,'Give four step counts before |, one per seat.');
  const rolls=words(parts.at(-1).replace(/[,;]/g,' ')).map(Number);
  check(rolls.length&&rolls.every(d=>Number.isInteger(d)&&d>=2&&d<=12),'Enter roll totals from 2 through 12.');
  players.forEach((p,i)=>{
   const j=integer(progress[i],last[i],p.plan.length,p.name+' completed steps');last[i]=j;
   let idx=0;
   for(const a of p.plan.slice(0,j)){idx+=1+(a==='A'?p.raw.roads[0]:a==='B'?p.raw.roads[1]:0)}
   const f=p.stages[idx],r=rows[i];
   for(const d of rolls){
    r.expected+=f.total/36;r.got+=f.by[d].length;r.variance+=f.variance;
    for(let b=0;b<5;b++)r.by[b]+=f.p[b]/36;
    for(const res of f.by[d])r.actual[res]++;
    r.trace.push(r.got-r.expected);
   }
  });
  n+=rolls.length;
 }
 check(n>0,'Enter at least one roll.');return {rows,n};
}
function paired(a,b){
 check(a.length===b.length,'Use equal trial counts.');
 const n=a.length;let s=0,s2=0,better=0,same=0;
 for(let i=0;i<n;i++){const x=a[i]-b[i];s+=x;s2+=x*x;if(x>1e-8)better++;else if(x>=-1e-8)same++}
 return {mean:s/n,se:Math.sqrt(Math.max(0,s2-s*s/n)/(n*Math.max(1,n-1))),better:better/n,same:same/n};
}
return {RES,names,recipes,sum,zero,pips,tile,geometry,map,board,location,stage,prepare,throughput,canPay,buy,protect,discard,swap,dice,random,run,quantile,summary,quality,audit,paired};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=Model;
