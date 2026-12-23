'use strict';
// One test per bug found in review, so none of them can return unnoticed.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const Pj=require('../core/project'),X=require('../core/rules'),D=require('../core/decide'),B=require('../core/belief'),Z=require('../core/sim'),V=require('../core/evaluate'),{Runner}=require('../core/runner'),{serve}=require('../core/jobs'),{Timeline,viewFor}=require('../core/replay');
const full=Pj.open(fs.readFileSync(path.join(__dirname,'../../fixtures/synthetic-full-game.json'),'utf8')),g=Pj.game(full),T=new Timeline(g),copy=v=>JSON.parse(JSON.stringify(v)),miss={value:null,visibility:'missing',source:'t'};
const position=(n,f=()=>{})=>{const q=copy(Pj.toPosition(T.at(n)));f(q);return Pj.open(JSON.stringify(q))},end=p=>{const t=new Timeline(Pj.game(p));return t.at(t.length)},base=(p,n,seat)=>D.base(Pj.game(p),n,seat,'player');
test('A project with markup or wrong types in any stored field is refused',()=>{
 const evil='<img src=x onerror=1>',put=(p,f)=>{const q=JSON.parse(Pj.save(p));f(q);assert.throws(()=>Pj.open(JSON.stringify(q)),/damaged/)};
 put(full,q=>q.order[0]=evil);put(full,q=>q.win=evil);put(full,q=>q.events[60].roll=evil);put(full,q=>q.events[60].actor='1');put(full,q=>q.events[60].pub.x=evil);put(full,q=>q.events[60].prov=evil);
 const m=position(190);assert.equal(Pj.save(Pj.open(Pj.save(m))),Pj.save(m));for(const k of ['total','n','dn','nS'])put(m,q=>q.start.p[0][k]=evil);for(const k of ['deckN','road','roll','act','phase','robber'])put(m,q=>q.start[k]=evil);put(m,q=>q.start.extra=evil);put(m,q=>q.start.p[1].used[0]=evil);
 const q=JSON.parse(Pj.save(full));q.results=[{manifest:{cursor:{event:evil}}},{branches:[]},null];assert.deepEqual(Pj.open(JSON.stringify(q)).results,[]);
});
test('Forecast scoring reads no card the active seat could not see',()=>{
 const n=V.snapshots(T)[2],i=T.at(n).act,h=structuredClone(g),k=h.events.findIndex((e,j)=>j<n&&e.kind==='steal'&&!e.see.includes(i));assert.ok(k>=0);h.events[k].priv.card=(h.events[k].priv.card+1)%5;
 const row=v=>JSON.stringify(V.score(v,{trials:6}).find(r=>r.c===2));assert.equal(row({...h,win:g.win}),row(g));
});
test('A public bank limits the hands a position can hide',()=>{
 const c=T.at(190);c.p[3].hand=null;const b=B.infer({seat:2,event:0,world:c,observations:[],start:c,position:full.position});assert.equal(b.states,1);assert.deepEqual(b.h[0].slice(15),T.at(190).p[3].hand);assert.equal(b.exact,true);
 const two=base(position(190,q=>{q.players[3].hand=miss;q.players[0].hand=miss}),0,2).belief,w=T.at(190);assert.ok(two.states>1);for(const h of two.h)for(let r=0;r<5;r++)assert.equal(h[r]+h[5+r]+h[10+r]+h[15+r],19-w.bank[r]);
 assert.throws(()=>position(190,q=>{q.players[3].hand=miss;q.bank.value=[50,-3,0,0,0]}),e=>e.errors.some(x=>x.field==='bank'));
});
test('An unknown bank still gives a list of choices',()=>{
 const p=position(190,q=>{q.players[0].hand=miss;q.bank=miss}),b=base(p,0,2);assert.equal(b.world.bank,null);assert.ok(D.alternatives({seat:2,world:b.world}).length>5);
});
test('Robber scenarios leave a move that is already due, and a played knight, playable',()=>{
 for(const robber of ['static','none'])for(const f of [e=>e.kind==='robber',e=>e.kind==='play'&&e.pub.card===0]){const n=g.events.findIndex(f),h=D.historical(g,n),b=base(full,n,h.actor),o=Z.run(b,{observer:h.actor,trials:20,horizonRolls:30,robber,baseline:{type:'action',actions:h.actions},alternatives:[{type:'policy'}]});for(const x of o.branches){assert.equal(x.trials,20,x.why);assert.equal(x.errors,0)}
  const own=h.actions.some(a=>a.t==='steal')?1:0;for(const s of o.branches[0].seats)assert.ok(Math.abs(s.theft)<=own+1e-9)}
});
test('Setting a hand keeps player view working for every seat',()=>{
 const n=190,h=T.at(n).p[2].hand,a=h.findIndex(Boolean),swap=h.slice();swap[a]--;swap[(a+1)%5]++;for(const x of [h,swap,h.map((v,r)=>v+(r===0)),h.map((v,r)=>v-(r===a))]){const q=Pj.insert(full,n,{kind:'sync',actor:2,pub:{n:X.sum(x)},priv:{hand:x},see:[2]},'t');
  for(let s=0;s<4;s++){const b=base(q,n+1,s).belief;assert.ok(b.h.every(v=>X.sum(v.slice(10,15))===X.sum(x)));if(s===2)assert.ok(b.h.every(v=>v.slice(10,15).join()===x.join()))}assert.equal(Z.run(base(q,n+1,2),{observer:2,trials:5,horizonRolls:10}).branches[0].trials,5)}
});
test('Positions keep new cards, a due steal, a card being resolved and discards',()=>{
 const again=w=>Pj.fromPosition(copy(Pj.toPosition(w))),list=w=>JSON.stringify(X.legalActions(X.viewOf(w,w.act)));let fresh=0,steal=0,pend=0,due=0;
 for(let n=16;n<g.events.length;n++){const w=T.at(n),q=again(w);assert.deepEqual([q.phase,q.stealing,q.pend,q.rolled,q.act],[w.phase,w.stealing,w.pend,w.rolled,w.act],'event '+n);assert.deepEqual(q.p.map(p=>p.fresh),w.p.map(p=>p.fresh));if(w.phase==='discard')assert.deepEqual(q.need,w.need);assert.equal(list(q),list(w),'event '+n);fresh+=w.p[w.act].fn>0;steal+=w.stealing;pend+=w.pend>0;due+=w.phase==='discard'}
 assert.ok(fresh&&steal&&pend&&due);const n=g.events.findIndex(e=>e.kind==='buy'&&e.priv.card!==1)+1,old=copy(Pj.toPosition(T.at(n)));for(const p of old.players)delete p.boughtCards;const q=Pj.fromPosition(old);assert.ok(X.legalActions(X.viewOf(q,q.act)).every(a=>a.t!=='play'));
 const r=Pj.redacted(full,[],n);assert.ok(r.position.players.every(p=>p.boughtCards.value===null));
});
test('Opening pieces entered out of turn are explained, and every real opening is accepted',()=>{
 const q=copy(Pj.toPosition(X.create(full.position)));q.cursor.phase='setup';q.buildings=[{node:14,owner:1,city:false,acquired:0}];q.turn.placements=1;assert.throws(()=>Pj.fromPosition(q),/Seat 1 should have 1 settlement/);q.buildings[0].owner=0;assert.equal(Pj.fromPosition(q).act,0);
 for(let n=0;n<16;n++){const w=T.at(n),v=Pj.fromPosition(copy(Pj.toPosition(w)));assert.equal(v.act,w.act);assert.equal(v.setup,w.setup)}
});
test('A whole game can be recorded by hand, with or without knowing the hands',()=>{
 for(const known of [true,false]){let p=position(16,q=>{if(!known){for(const x of q.players)x.hand=miss;q.bank=miss}}),kinds=new Set();
  for(const e of g.events.slice(16)){const o=e.pub;if(e.kind==='end')break;const a={roll:()=>({t:'roll',dice:o.dice}),turn:()=>({t:'end'}),settle:()=>({t:'settle',n:o.node}),city:()=>({t:'city',n:o.node}),road:()=>({t:'road',e:o.edge}),buy:()=>({t:'buy',card:known?e.priv.card:null}),bank:()=>({t:'bank',give:o.give.findIndex(Boolean),get:o.get.findIndex(Boolean)}),trade:()=>({t:'trade',with:o.with,give:o.give,get:o.get}),discard:()=>({t:'discard',seat:e.actor,cards:end(p).p[e.actor].hand?o.cards:null}),robber:()=>({t:'robber',tile:o.tile}),steal:()=>({t:'steal',from:o.from,card:known?e.priv.card:null}),play:()=>({t:'play',c:o.card}),mono:()=>({t:'mono',r:o.r,took:o.took}),plenty:()=>({t:'plenty',get:o.get})}[e.kind]();kinds.add(e.kind);
   p=Pj.append(p,a,{assume:true})}
  const w=end(p),z=T.at(T.length);assert.deepEqual(w.p.map(q=>[q.n,q.nS,q.nC,q.nR,q.dn]),z.p.map(q=>[q.n,q.nS,q.nC,q.nR,q.dn]));assert.ok(!p.events.some(e=>e.kind==='adjust'));assert.ok(kinds.size>=12);if(known){assert.deepEqual(w.p.map(q=>q.hand),z.p.map(q=>q.hand));assert.equal(p.win,g.win);assert.equal(w.phase,'end')}Pj.open(Pj.save(p))}
});
test('Recording by hand refuses what the rules do not allow and never drops below zero cards',()=>{
 const p=position(190,q=>{q.players[2].hand=miss;q.players[2].handCount=1;q.bank=miss});let e=0;while(!X.roadOK(end(p),2,e))e++;const q=Pj.append(p,{t:'road',e},{assume:true});assert.equal(end(q).p[2].n,0);assert.deepEqual(q.events.map(e=>e.kind),['adjust','road']);
 assert.throws(()=>Pj.append(p,{t:'bank',give:0,get:1},{assume:true}),/hold that many/);assert.throws(()=>Pj.append(p,{t:'steal',from:0,card:null}),/no theft/);assert.throws(()=>Pj.append(p,{t:'discard',seat:0,cards:null}),/No discard/);
 const seven=Pj.append(position(190,q=>{q.cursor.phase='preRoll'}),{t:'roll',dice:[3,4]});assert.throws(()=>Pj.append(seven,{t:'end'}),/Finish this step/);assert.throws(()=>Pj.append(seven,{t:'discard',seat:2,cards:null}),/list the 5 cards/);
});
test('Ten points reached by hand end the game, and removing that move reopens it',()=>{
 const n=250,w=T.at(n),i=[0,1,2,3].find(i=>w.p[i].sites.some(s=>!w.city[s])&&X.points(w,i)<9&&9-X.points(w,i)+w.p[i].dev[1]<=5),p=position(n,q=>{q.cursor.active=i;q.cursor.phase='tradeBuild';q.players.forEach((x,j)=>{const v=[0,j===i?9-X.points(w,i)+w.p[i].dev[1]:0,0,0,0];x.dev={value:v};x.devCount=X.sum(v);x.boughtThisTurn=0});q.deckCount=miss});
 const q=Pj.append(p,{t:'city',n:w.p[i].sites.find(s=>!w.city[s])},{assume:true});assert.equal(q.win,i);assert.equal(end(q).phase,'end');assert.throws(()=>Pj.append(q,{t:'end'}),/ended/);const r=Pj.remove(q,q.events.length-1,'t');assert.equal(r.win,-1);assert.equal(end(r).phase,'tradeBuild');
});
test('A worker that dies hands its runs to the fallback, or reports the failure',async()=>{
 const n=190,b=base(full,n,2),man={observer:2,trials:12,horizonRolls:20,alternatives:[{type:'priority',goal:'city'}]},inline=()=>{const o={onmessage:null},rx=serve(m=>setImmediate(()=>o.onmessage?.({data:m})),f=>setImmediate(f));o.postMessage=m=>rx(structuredClone(m));return o},dead=()=>{const o={postMessage(){setImmediate(()=>o.onerror?.({message:'blocked'}))}};return o};
 const r=new Runner(dead,3,inline);assert.equal(JSON.stringify(await r.start('sim',b,man).promise),JSON.stringify(Z.run(b,man)));assert.equal(r.workers.length,1);
 const s=new Runner(dead,2);await assert.rejects(s.start('sim',b,man).promise,/stopped unexpectedly.*blocked/);await assert.rejects(s.start('sim',b,man).promise,/Reload/);
});
