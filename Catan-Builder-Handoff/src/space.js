/* Deterministic map analysis. Closed edges and occupied intersections change reachable sites. */
'use strict';
const Space=((M)=>{
const {map}=M,adj=Array.from({length:55},()=>[]);
map.edges.forEach(([a,b],e)=>{adj[a].push([b,e]);adj[b].push([a,e])});
function occupied(seats){
 const a=Array(55).fill(-1);
 seats.forEach((s,i)=>s.sites.forEach(v=>{
  if(a[v.id]!==-1)throw new Error('Duplicate occupied node.');
  a[v.id]=i;
 }));return a;
}
// A trail may revisit a junction, but may never reuse an edge. Rival buildings split it.
function trail(roads,owners,seat){
 const starts=new Set(),used=new Uint8Array(72);let longest=0;
 roads.forEach((v,e)=>{if(v===seat)for(const n of map.edges[e])starts.add(n)});
 function dfs(n,length){
  if(length>longest)longest=length;
  if(length&&owners[n]!==-1&&owners[n]!==seat)return;
  for(const [to,e] of adj[n])if(!used[e]&&roads[e]===seat){
   used[e]=1;dfs(to,length+1);used[e]=0;
  }
 }
 for(const s of starts)dfs(s,0);return longest;
}
function sites(board,roads,owners,seat,limit=15){
 const dist=new Int16Array(55).fill(-1),prev=new Int16Array(55),via=new Int16Array(55);
 const q=[];let left=15;
 function add(n){if(dist[n]===-1&&(owners[n]===seat||owners[n]===-1)){dist[n]=0;q.push(n)}}
 for(let i=1;i<=54;i++)if(owners[i]===seat)add(i);
 for(let e=0;e<72;e++)if(roads[e]===seat){left--;add(map.edges[e][0]);add(map.edges[e][1])}
 const cap=Math.min(left,limit),out=[];
 for(let h=0;h<q.length;h++){
  const n=q[h];
  if(owners[n]===-1&&adj[n].every(([v])=>owners[v]===-1)){
   const path=[];for(let u=n;dist[u]>0;u=prev[u])path.push(via[u]);path.reverse();
   const x=board.locations[n-1],pips=x.items.reduce((s,[d])=>s+M.pips(d),0);
   out.push({id:n,roads:dist[n],path,port:x.port,pips});
  }
  if(dist[n]===cap)continue;
  for(const [v,e] of adj[n])if(roads[e]===-1&&owners[v]===-1&&dist[v]===-1){
   dist[v]=dist[n]+1;via[v]=e;prev[v]=n;q.push(v);
  }
 }
 return out.sort((a,b)=>a.roads-b.roads||b.pips-a.pips||a.id-b.id);
}
function profile(frame){
 const owners=occupied(frame.seats),board=M.board(frame.position);
 const all=frame.seats.map((s,i)=>sites(board,frame.roads,owners,i));
 return all.map((options,i)=>({
  longest:trail(frame.roads,owners,i),
  options:options.map(a=>{
   const rivals=all.flatMap((list,j)=>j===i?[]:list.filter(b=>b.id===a.id||map.nodes[a.id-1].near.includes(b.id)).map(b=>({seat:j,id:b.id,roads:b.roads})));
   return {...a,rivals:rivals.sort((a,b)=>a.roads-b.roads)};
  })
 }));
}
function chance(N,K,n,atLeast){
 if(![N,K,n,atLeast].every(Number.isInteger)||K<0||K>N||n<0||n>N||atLeast<0)throw new Error('Invalid deck counts.');
 function C(n,k){if(k<0||k>n)return 0;let v=1;for(let i=1;i<=k;i++)v*=((n-i+1)/i);return v}
 let x=0;for(let k=atLeast;k<=Math.min(K,n);k++)x+=C(K,k)*C(N-K,n-k);
 return Math.max(0,Math.min(1,x/C(N,n)));
}
function deck(frame){
 const pool=[14,5,2,2,2];
 for(const p of frame.seats){
  if(!p.dev)return null;
  for(const c of p.dev.concat(p.used))pool[c-11]--;
 }
 if(pool.some(n=>n<0))return null;
 return pool;
}
// Input to the narrower fixed-plan model. Plans use only current map geometry.
// Gold-standard no-hindsight opening uses the grant at the second settlement.
function forecast(frame,hands='empty'){
 if(frame.final||frame.next===null)throw new Error('Choose a position before a recorded roll.');
 if(hands==='recorded'&&frame.seats.some(s=>!s.hand))throw new Error('Resource hands are redacted. Use the empty-hand scenario.');
 const routes=profile(frame),b=M.board(frame.position),taken=occupied(frame.seats);
 const players=frame.seats.map((s,i)=>{
  const candidates=routes[i].options.filter(a=>a.roads<=3&&taken[a.id]===-1&&map.nodes[a.id-1].near.every(j=>taken[j]===-1));
  const A=candidates[0],B=candidates[1];
  const upgrades=s.sites.map((v,j)=>({...v,j,p:b.locations[v.id-1].items.reduce((a,[n])=>a+M.pips(n),0)})).filter(v=>!v.city).sort((a,b)=>b.p-a.p);
  const target=Math.max(0,5-s.points);
  let plan=upgrades.slice(0,Math.min(target,4-s.sites.filter(v=>v.city).length)).map(v=>v.j+1).join('');
  if(plan.length<target&&A){plan+='A';taken[A.id]=i}
  const hand=hands==='recorded'?s.hand.map(r=>M.RES[r]).join('')||'-':frame.through===0?'auto':'-';
  return {name:'Seat '+(i+1),start:s.sites.map(v=>(v.city?'*':'')+v.id).join(' '),hand,
   a:A?String(A.id):'',b:B?String(B.id):'',roads:[A?.roads??0,B?.roads??0],plan};
 });
 return {...frame.position,players,seed:137,trials:5000,rolls:100,first:frame.next,trade:0,discards:true,protect:true,usePorts:true};
}
return {occupied,trail,sites,profile,chance,deck,forecast,adj};
})(typeof module!=='undefined'&&module.exports?require('./model'):Model);
if(typeof module!=='undefined'&&module.exports)module.exports=Space;

