'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const X=require('../core/rules'),{chance,randomAt,die36}=require('../core/rng'),{randomBoard}=require('../core/boards'),E=require('../core/economy'),M=require('../../src/model'),S=require('../../src/space');
const cfg=require('../../src/example.json'),z=()=>[0,0,0,0,0];
const fixed=d=>({dice:()=>d,steal:()=>0,trade:()=>1});
const code=(c,f)=>assert.throws(f,e=>{assert.equal(e.code,c);return true});
// A sound midgame world with chosen hands. Bank and deck follow.
function world(hands,{dev=[],used=[],act=0,phase='tradeBuild'}={}){
 const w=X.create(cfg);for(const [i,a,b] of [[0,10,15],[1,42,47],[2,29,23],[3,41,46],[3,32,37],[2,20,25],[1,13,9],[0,40,44]]){X.putSettlement(w,i,a);X.putRoad(w,i,X.edgeId(a,b))}
 w.setup=16;w.act=act;w.phase=phase;w.rolled=phase!=='preRoll';w.p.forEach((p,i)=>{p.hand=(hands[i]||z()).slice();p.n=X.sum(p.hand);p.dev=(dev[i]||z()).slice();p.dn=X.sum(p.dev);p.used=(used[i]||z()).slice()});
 w.bank=z().map((_,r)=>19-w.p.reduce((s,p)=>s+p.hand[r],0));const pool=[14,5,2,2,2];w.p.forEach(p=>{p.dev.forEach((n,c)=>pool[c]-=n);p.used.forEach((n,c)=>pool[c]-=n)});w.deck=pool.flatMap((n,c)=>Array(n).fill(c));w.deckN=w.deck.length;X.awardArmy(w);assert.deepEqual(X.audit(w),[]);return w;
}
test('Keyed dice are fair, reproducible and unaffected by other draws',()=>{
 const n=Array(13).fill(0);for(let i=0;i<36;i++){const [a,b]=die36((i+.5)/36);n[a+b]++}assert.deepEqual(n.slice(2),[1,2,3,4,5,6,5,4,3,2,1]);
 const N=90000,h=Array(13).fill(0);for(let i=0;i<N;i++){const [a,b]=die36(randomAt(137,1,i,3));h[a+b]++}
 let chi=0;for(let d=2;d<=12;d++){const e=N*(6-Math.abs(7-d))/36;chi+=(h[d]-e)**2/e}assert.ok(chi<29.6,'chi-square '+chi); // 0.001 level, 10 df
 const a=chance(5,9),b=chance(5,9);a.steal(1,2,3);a.trade(8);assert.deepEqual(a.dice(4),b.dice(4));
});
test('Random legal games conserve cards, pieces and topology after every transition',()=>{
 for(let s=0;s<40;s++){const w=X.create(randomBoard(s)),ch=chance(s,1);w.deck=ch.shuffle([14,5,2,2,2].flatMap((n,c)=>Array(n).fill(c)));let k=0;
  while(w.phase!=='end'&&k<6000){let a;if(w.phase==='discard'){const i=w.need.findIndex(Boolean),h=w.p[i].hand.slice(),c=z();for(let n=w.need[i];n--;){const r=h.indexOf(Math.max(...h));h[r]--;c[r]++}a={t:'discard',seat:i,cards:c}}
   else{const l=X.legalActions(X.viewOf(w,w.act)).filter(a=>a.t!=='offer'),g=l.filter(a=>['city','settle','buy','road'].includes(a.t)),u=g.length&&ch.policy(0,k,0)<.6?g:l;a=u[Math.floor(ch.policy(1,k,0)*u.length)]}
   X.transition(w,a,ch);k++;const bad=X.audit(w);assert.deepEqual(bad,[],'seed '+s+' step '+k)}
  assert.equal(w.phase,'end');assert.ok(X.points(w,w.winner)>=10);assert.equal(w.winner,w.act);}
});
test('Shortage pays nobody when several seats claim, and the remainder to a single claimant',()=>{
 const w=world([]),t=w.b.byRoll.flatMap((l,d)=>l.map(t=>({...t,d}))).find(t=>{const s=new Set(t.nodes.map(n=>w.occ[n]).filter(i=>i>=0));return s.size>=2&&t.h!==w.robber});assert.ok(t);
 const full=X.payout(w,t.d,null),claim=full.due.map(v=>v[t.r]),tot=claim.reduce((a,b)=>a+b),bank=[19,19,19,19,19];bank[t.r]=tot-1;
 const p=X.payout(w,t.d,bank);assert.ok(p.due.every(v=>v[t.r]===0));assert.equal(p.short.reduce((s,v)=>s+v[t.r],0),tot);
 const w2=world([]);w2.occ.fill(-1);w2.occ[t.nodes[0]]=2;w2.city[t.nodes[0]]=1;const one=[19,19,19,19,19];one[t.r]=1;const q=X.payout(w2,t.d,one);assert.equal(q.due[2][t.r],1);assert.equal(q.short[2][t.r],1);
});
test('Bank purchases, piece returns and exact trade ratios',()=>{
 let w=world([[0,0,0,2,3]]);X.transition(w,{t:'city',n:10},fixed([1,1]));assert.equal(w.p[0].nS,1);assert.equal(w.p[0].nC,1);assert.deepEqual(w.bank,[19,19,19,19,19]);assert.deepEqual(X.audit(w),[]);
 w=world([[4,3,0,0,0]]);X.transition(w,{t:'bank',give:0,get:4},fixed([1,1]));assert.deepEqual(w.p[0].hand,[0,3,0,0,1]);code('COST',()=>X.transition(w,{t:'bank',give:1,get:4},fixed([1,1])));
 w=world([[4,0,0,0,0],[0,0,0,0,10],[0,0,0,0,9]]);code('BANK',()=>X.transition(w,{t:'bank',give:0,get:4},fixed([1,1])));
 // Independent enumeration of small hands agrees with payOptions, including what is left over.
 for(let n=0;n<600;n++){const h=z().map((_,r)=>Math.floor(6*randomAt(3,1,n,r))),k=z().map((_,r)=>2+Math.floor(3*randomAt(3,2,n,r))),c=Object.values(M.recipes)[n%5],bank=z().map((_,r)=>Math.floor(4*randomAt(3,3,n,r)));
  const found=new Set();(function go(x,b,need){const i=need.findIndex(v=>v>0);if(i<0){if(x.every(v=>v>=0))found.add(x.join());return}for(let r=0;r<5;r++)if(x[r]>=k[r]&&b[i]>0){const y=x.slice(),q=b.slice(),m=need.slice();y[r]-=k[r];q[i]--;m[i]--;go(y,q,m)}})(h.map((v,r)=>Math.max(v-c[r],0)),bank,h.map((v,r)=>Math.max(c[r]-v,0)));
  assert.deepEqual(new Set(E.payOptions(h,c,k,bank).map(o=>o.left.join())),found)}
});
test('Development card timing, one per turn, victory points and exhaustion',()=>{
 let w=world([[0,0,3,3,3]],{dev:[[1,0,1,0,0]]});w.deck[0]=0;X.transition(w,{t:'buy'},fixed([1,1]));assert.equal(w.p[0].fresh[0],1);
 X.transition(w,{t:'play',c:0},fixed([1,1]));assert.equal(w.phase,'robber');X.transition(w,{t:'robber',tile:w.robber===0?1:0},fixed([1,1]));if(w.stealing)X.transition(w,{t:'steal',from:X.victims(w,0)[0]},fixed([1,1]));code('ONE_CARD',()=>X.transition(w,{t:'play',c:2},fixed([1,1])));
 w=world([[0,0,1,1,1]],{});w.deck[0]=0;X.transition(w,{t:'buy'},fixed([1,1]));code('NEW_CARD',()=>X.transition(w,{t:'play',c:0},fixed([1,1])));assert.ok(!X.legalActions(X.viewOf(w,0)).some(a=>a.t==='play'));
 // A victory point bought this turn counts at once.
 w=world([[0,0,1,1,1]],{dev:[[0,4,0,0,0]]});w.deck.sort((a,b)=>(b===1)-(a===1));w.target=7;X.transition(w,{t:'buy'},fixed([1,1]));assert.equal(w.winner,0);
 w=world([[0,0,1,1,1]]);w.deckN=0;code('DECK',()=>X.transition(w,{t:'buy'},fixed([1,1])));code('VP_CARD',()=>X.transition(world([],{dev:[[0,1,0,0,0]]}),{t:'play',c:1},fixed([1,1])));
});
test('Pre-roll knight moves the robber before production, and discards precede theft',()=>{
 let w=world([[1,0,0,0,0],[2,2,2,2,2]],{dev:[[1,0,0,0,0]],phase:'preRoll'});X.transition(w,{t:'play',c:0},fixed([1,1]));const tile=w.b.nodesOf.findIndex((l,t)=>l.includes(42)&&t!==w.robber);X.transition(w,{t:'robber',tile},fixed([1,1]));X.transition(w,{t:'steal',from:1},fixed([1,1]));assert.equal(w.phase,'preRoll');
 X.transition(w,{t:'roll'},fixed([3,4]));assert.equal(w.phase,'discard');assert.equal(w.need[1],4);code('PHASE',()=>X.transition(w,{t:'robber',tile:0},fixed([1,1])));code('DISCARD',()=>X.transition(w,{t:'discard',seat:1,cards:[1,0,0,0,0]},fixed([1,1])));
 const h=w.p[1].hand,c=z();let n=4;for(let r=0;r<5;r++){const q=Math.min(n,h[r]);c[r]=q;n-=q}X.transition(w,{t:'discard',seat:1,cards:c},fixed([1,1]));assert.equal(w.phase,'robber');code('ROBBER',()=>X.transition(w,{t:'robber',tile:w.robber},fixed([1,1])));assert.deepEqual(X.audit(w),[]);
});
test('Monopoly, year of plenty from limited stock and road building',()=>{
 let w=world([[0,0,0,0,0],[0,0,0,3,1],[0,0,0,2,0]],{dev:[[0,0,1,0,0]]});X.transition(w,{t:'play',c:2},fixed([1,1]));code('FINISH_CARD',()=>X.transition(w,{t:'end'},fixed([1,1])));X.transition(w,{t:'mono',r:3},fixed([1,1]));assert.deepEqual(w.p[0].hand,[0,0,0,5,0]);assert.equal(w.p[1].n,1);
 w=world([],{dev:[[0,0,0,0,1]]});X.transition(w,{t:'play',c:4},fixed([1,1]));w.bank[2]=1;code('BANK',()=>X.transition(w,{t:'plenty',get:[0,0,2,0,0]},fixed([1,1])));
 w=world([],{dev:[[0,0,0,1,0]]});X.transition(w,{t:'play',c:3},fixed([1,1]));for(let k=0;k<2;k++)X.transition(w,X.legalActions(X.viewOf(w,0))[0],fixed([1,1]));assert.equal(w.free,0);assert.equal(w.p[0].nR,4);assert.equal(X.sum(w.bank),95);
});
test('Longest road on a ring, cuts, Y junction and award transfer rules',()=>{
 const ring=M.map.hexes[9].corners.map(v=>v.id),roads=new Int8Array(72).fill(-1),occ=new Int8Array(55).fill(-1);ring.forEach((n,i)=>roads[X.edgeId(n,ring[(i+1)%6])]=0);
 assert.equal(X.trail(roads,occ,0),6);occ[ring[0]]=1;occ[ring[3]]=2;assert.equal(X.trail(roads,occ,0),3);
 const y=new Int8Array(72).fill(-1);X.adj[ring[0]].forEach(([,e])=>y[e]=0);assert.equal(X.trail(y,new Int8Array(55).fill(-1),0),2);
 for(let s=0;s<400;s++){const r=Int8Array.from({length:72},(_,e)=>randomAt(s,1,e)<.22?0:randomAt(s,2,e)<.1?1:-1),o=Int8Array.from({length:55},(_,n)=>n&&randomAt(s,3,n)<.1?1:-1);if(r.filter(v=>v===0).length<=15)assert.equal(X.trail(r,o,0),S.trail(r,o,0))}
 assert.equal(X.holder([5,5,0,0],1,5),1);assert.equal(X.holder([5,5,0,0],-1,5),-1);assert.equal(X.holder([6,5,0,0],1,5),0);assert.equal(X.holder([4,4,0,0],1,5),-1);assert.equal(X.holder([3,6,6,0],0,5),-1);
});
test('A rival settlement splits a road and reassigns the award at once',()=>{
 const w=world([]);let path;(function go(p){if(path)return;if(p.length===7){if(p.slice(2,-1).some((n,k)=>X.openNode(w,n)&&k>0&&k<3))path=p;return}for(const [n,e] of X.adj[p.at(-1)])if(!p.includes(n)&&w.occ[n]<0&&w.roads[e]<0)go([...p,n])})([10,15]);for(let k=1;k<6;k++)X.putRoad(w,0,X.edgeId(path[k],path[k+1]));
 assert.ok(w.len[0]>=5);assert.equal(w.road,0);const mid=path.find((n,k)=>k>1&&k<path.length-2&&X.openNode(w,n));assert.ok(mid);X.putSettlement(w,2,mid);assert.ok(w.len[0]<5);assert.equal(w.road,-1);assert.equal(w.len[0],S.trail(w.roads,w.occ,0));
});
test('Views contain no rival hand or card identity, and policies act only on legal moves',()=>{
 const w=world([[1,1,0,0,0],[0,0,0,0,7]],{dev:[z(),[1,0,0,0,0]]}),v=X.viewOf(w,0),s=JSON.stringify(v.p);assert.ok(!/hand|dev"|fresh/.test(s));assert.equal(v.p[1].n,7);
 const P=require('../core/policy');for(let g=0;g<12;g++){const w=X.create(randomBoard(300+g)),ch=chance(g,0);w.deck=ch.shuffle([14,5,2,2,2].flatMap((n,c)=>Array(n).fill(c)));const st=[0,1,2,3].map(P.fresh);
  while(w.phase!=='end'&&w.roll<150){const i=w.phase==='discard'?w.need.findIndex(Boolean):w.act,v=X.viewOf(w,i),a=P.choose(v,st[i]);if(a.t!=='discard')assert.ok(X.legalActions(v).some(b=>JSON.stringify(b)===JSON.stringify(a)),JSON.stringify(a));X.transition(w,a,ch)}}
});
test('Exact income, covariance, sevens and the fixed-board oracle',()=>{
 const w=world([]),p=[0,1,2,3].map(i=>E.production(w,i));assert.deepEqual(p.map(x=>x.total),[23,22,19,16]);assert.ok(p.every(x=>X.sum(x.Y[7])===0));
 for(const i of [0,1,2,3]){assert.ok(Math.abs(E.covariance(w,i,i)-p[i].variance)<1e-12);const f=E.distribution(w,i,20);let m=0,v=0;f.forEach((q,x)=>m+=q*x);f.forEach((q,x)=>v+=q*(x-m)**2);assert.ok(Math.abs(m-20*p[i].mean)<1e-9);assert.ok(Math.abs(v-20*p[i].variance)<1e-8)}
 const tw=E.capacity([8,2,0,0,0],[2,4,4,4,4],M.recipes.road);assert.ok(Math.abs(tw.q-4)<1e-8);assert.ok(Math.abs(tw.portGain-.8)<1e-8);assert.ok(Math.abs(tw.portGainCards-1.6)<1e-8);assert.ok(Math.abs(35-21*60/36)<1e-12);
 // Joint bank rule: expected receipt never exceeds expected gross less expected blocks.
 for(const e of E.exposure(w))for(let r=0;r<5;r++)assert.ok(e.received[r]<=e.gross[r]-e.blocked[r]+1e-12);
});
