'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const C=require('../core/colonist'),{Timeline,viewFor,redact}=require('../core/replay'),X=require('../core/rules'),L=require('../core/ledger'),Pj=require('../core/project'),R=require('../../src/replay'),make=require('./make-full-game'),{fetchRemote}=require('../core/providers');
const text=fs.readFileSync(path.join(__dirname,'../../fixtures/illustrative-history.json'),'utf8'),full=fs.readFileSync(path.join(__dirname,'../../fixtures/synthetic-full-game.json'),'utf8');
const vec=h=>{const v=[0,0,0,0,0];h.forEach(r=>v[r]++);return v},snap=w=>JSON.stringify({...w,b:0,roads:[...w.roads],occ:[...w.occ],city:[...w.city],steals:0});
test('Fixture: 24 rolls, 25 checkpoints, pips 23/22/19/16 to 35/41/36/31 and no winner',()=>{
 const g=C.decode(JSON.parse(text)),t=new Timeline(g),ref=R.read(text);assert.equal(g.rolls,24);assert.equal(g.win,-1);assert.equal(t.rollAt.length+1,25);
 assert.deepEqual(t.at(t.checkpoint(0)).p.map(p=>p.total),[23,22,19,16]);assert.deepEqual(t.at(t.length).p.map(p=>p.total),[35,41,36,31]);assert.ok(!g.events.some(e=>e.kind==='end'));
 ref.frames.forEach((f,k)=>{const w=t.at(t.checkpoint(k));assert.deepEqual(X.audit(w),[]);assert.equal(w.robber,f.robber);f.seats.forEach((s,i)=>{assert.deepEqual(w.p[i].hand,vec(s.hand));assert.equal(w.len[i],s.roadLength)})});
});
test('Ledger: receipts 20/22/20/16, blocks 7/1/0/0, zero residual, 480 rows equal to the reference export',()=>{
 const t=new Timeline(C.decode(JSON.parse(text))),l=L.build(t),r=L.rows(l,24);assert.deepEqual(r.map(x=>x.logged),[20,22,20,16]);assert.deepEqual(r.map(x=>x.blocked),[7,1,0,0]);
 for(const x of r){assert.equal(x.residual,0);assert.ok(Math.abs(x.expected+x.surprise-x.blocked-x.short+x.residual-x.logged)<1e-9)}
 const csv=L.csv(l);assert.equal(csv,R.csv(R.read(text)));assert.equal(csv.trim().split('\r\n').length,481);
});
test('Every card movement in a complete game reconciles to the final hands',()=>{
 const g=C.decode(JSON.parse(full)),t=new Timeline(g),f=L.flows(t,t.length).flow,r=L.build(t).cum.at(-1),end=t.at(t.length);
 end.p.forEach((p,i)=>{const n=[0,0,0,0,0].map((_,k)=>f[i].setup[k]+r[i].logged[k]-f[i].spend[k]-f[i].bankOut[k]+f[i].bankIn[k]-f[i].tradeOut[k]+f[i].tradeIn[k]-f[i].stolenOut[k]+f[i].stolenIn[k]-f[i].discards[k]+f[i].devIn[k]-f[i].devOut[k]+f[i].unexplained[k]);assert.deepEqual(n,p.hand)});
 assert.ok(g.win>=0);assert.ok(X.points(end,g.win)>=10);assert.equal(end.winner,g.win);
});
test('Generated full games survive export and import event for event',()=>{
 const flat=e=>{const o=Object.fromEntries(Object.entries(e.pub).filter(([,v])=>v!=null).sort());return JSON.stringify([e.kind,e.actor,o,e.priv?.card??null])},kinds=new Set();
 for(let s=0;s<30;s++){const {file,truth}=make(s),g=C.decode(file);
  // A monopoly that takes nothing leaves no trace of the named resource in this format.
  const a=truth.filter(e=>!(e.kind==='mono'&&!e.pub.took.some(Boolean))&&e.kind!=='end').map(flat),b=g.events.filter(e=>e.kind!=='end').map(flat);assert.deepEqual(b,a,'seed '+s);assert.ok(!g.diagnostics.some(d=>d.severity!=='info'));truth.forEach(e=>kinds.add(e.kind))}
 for(const k of ['settle','road','city','roll','turn','robber','steal','discard','bank','trade','buy','play','mono','plenty'])assert.ok(kinds.has(k),k);
});
test('Seeking from checkpoints equals replaying from the start, in any order',()=>{
 const g=C.decode(JSON.parse(full)),t=new Timeline(g);for(const n of [200,3,97,24,25,48,g.events.length,0,71,97]){const w=X.create(g.position);const u=new Timeline({...g,events:g.events.slice(0,n)});assert.equal(snap(t.at(n)),snap(u.at(n)));w.b=null}
 const before=snap(t.at(60));const w=t.at(60);w.p[0].hand[0]=99;w.roads[0]=3;assert.equal(snap(t.at(60)),before);assert.throws(()=>t.at(-1));
});
test('Rejections name the problem',()=>{
 const x=f=>{const v=JSON.parse(text);f(v.data);return JSON.stringify(v)};
 for(const [input,code] of [['https://colonist.io/replay/a?token=s','LINK'],['www.colonist.io/x','LINK'],['{oops','TEXT'],['{"wins":3}','UNKNOWN'],['{"diceStats":[1]}','HISTOGRAM'],['','EMPTY'],
  [x(d=>d.eventHistory.version=8),'COLONIST-HISTORY'],[x(d=>d.playOrder[1]=d.playOrder[0]),'SEATS'],[x(d=>d.gameSettings.victoryPointsToWin=12),'VARIANT'],[x(d=>d.eventHistory.events.splice(0,2)),'SETUP'],[x(d=>d.eventHistory.initialState.mapState.tileHexStates[0].type=1),'INVENTORY'],[x(d=>delete d.eventHistory.initialState.mapState.tileCornerStates[4]),'GEOMETRY']])
  assert.throws(()=>Pj.open(input),e=>{assert.equal(e.code,code,e.message);assert.ok(e.message.length>20||code==='EMPTY');assert.ok(!e.message.includes('token='));return true});
 assert.throws(()=>Pj.open('['.repeat(60)+']'.repeat(60)),/nested/);
});
test('Remote ingestion is off',async()=>{await assert.rejects(fetchRemote('https://example.test'),e=>e.code==='REMOTE_DISABLED')});
test('Chat, names and account fields never enter a project or an export',()=>{
 const v=JSON.parse(full);v.data.playerUserStates=[{username:'SECRET1'}];v.data.eventHistory.initialState.gameChatState={1:'SECRET2'};v.data.eventHistory.events[3].stateChange.gameChatState={2:'<img src=x onerror=SECRET3>'};v.data.databaseGameId='SECRET4';
 const p=Pj.open(JSON.stringify(v));assert.ok(!Pj.save(p).includes('SECRET'));assert.ok(!JSON.stringify(Pj.redacted(p,[],50)).includes('SECRET'));assert.ok(!L.csv(L.build(new Timeline(Pj.game(p)))).includes('SECRET'));assert.equal(L.safeCell('=1+1'),"'=1+1");assert.equal(L.safeCell('-2.5'),'-2.5');
});
test('Missing production logs leave a residual instead of a silent fix',()=>{
 const v=JSON.parse(text),e=v.data.eventHistory.events.find(e=>Object.values(e.stateChange.gameLogState).some(l=>l.text.type===47));for(const [k,l] of Object.entries(e.stateChange.gameLogState))if(l.text.type===47)delete e.stateChange.gameLogState[k];
 const g=C.decode(v);assert.ok(g.diagnostics.some(d=>d.code==='PAYOUT_GAP'&&d.expected&&d.observed&&d.recovery));const l=L.build(new Timeline(g));assert.ok(L.rows(l,24).some(r=>r.residual<0));assert.ok(L.rows(l,24).reduce((s,r)=>s+r.logged,0)<78);
});
test('A file recorded from one seat keeps geometry, marks hidden hands and never turns them into zero',()=>{
 for(const s of [21,22]){const {file,truth}=make(s,{view:1}),g=C.decode(file),t=new Timeline(g),n=Math.floor(g.events.length*.6),w=t.at(n),u=new Timeline({position:g.position,events:truth}).at(Math.min(truth.length,n));
  assert.ok(g.diagnostics.some(d=>d.code==='REDACTED'));assert.ok(w.p.some((p,i)=>i!==1&&p.hand===null));assert.ok(w.p.every(p=>p.hand!==null||p.n>0));assert.ok(w.p[1].hand);assert.ok(u);
  assert.deepEqual(t.at(t.length).p.map(p=>p.total),new Timeline({position:g.position,events:truth}).at(truth.length).p.map(p=>p.total))}
});
test('Projects round-trip, future schemas fail closed and damage is caught before loading',()=>{
 const p=Pj.open(full),s=Pj.save(p),q=Pj.open(s);assert.equal(Pj.save(q),s);const f=JSON.parse(s);f.schemaVersion=9;assert.throws(()=>Pj.open(JSON.stringify(f)),/schema 9.*unchanged/i);
 const b=JSON.parse(s);b.events[40].kind='teleport';assert.throws(()=>Pj.open(JSON.stringify(b)),/damaged/);const c=JSON.parse(s);c.events[0].pub.node=99;assert.throws(()=>Pj.open(JSON.stringify(c)));
});
test('Positions round-trip and errors point at fields',()=>{
 const g=C.decode(JSON.parse(full)),t=new Timeline(g);for(const n of [16,60,150]){const w=t.at(n),P=JSON.parse(JSON.stringify(Pj.toPosition(w))),u=Pj.fromPosition(P);assert.deepEqual(X.audit(u),[]);assert.deepEqual(u.p.map(p=>[p.hand,p.total,p.nR]),w.p.map(p=>[p.hand,p.total,p.nR]));assert.deepEqual(u.bank,w.bank);assert.equal(u.road,w.road);assert.equal(u.army,w.army)}
 const bad=(f,field)=>{const P=JSON.parse(JSON.stringify(Pj.toPosition(t.at(60))));f(P);assert.throws(()=>Pj.fromPosition(P),e=>{assert.ok(e.errors.some(x=>x.field.startsWith(field)),JSON.stringify(e.errors));return true})};
 bad(P=>P.tiles[0].token=P.tiles[0].token===6?5:6,'tokens');bad(P=>P.buildings.push({node:X.near[P.buildings[0].node][0],owner:2,city:false,acquired:9}),'buildings');bad(P=>P.players[0].handCount=90,'players.0');bad(P=>P.roads.push({edge:P.roads[0].edge,owner:3}),'roads');bad(P=>P.roadHolder=3,'roadHolder');bad(P=>P.players[1].played=[15,0,0,0,0],'players');bad(P=>P.ports[0].type='L','ports');bad(P=>P.robber=44,'robber');
 const P=JSON.parse(JSON.stringify(Pj.toPosition(t.at(60))));P.players[2].hand.value=null;const u=Pj.fromPosition(P);assert.equal(u.p[2].hand,null);assert.ok(u.p[2].n>=0);
});
test('Corrections and manual records derive new projects and keep the original',()=>{
 const p=Pj.open(text),s=Pj.save(p),q=Pj.insert(p,20,{kind:'robber',actor:0,pub:{tile:4}},'Robber was here');assert.equal(Pj.save(p),s);assert.notEqual(q.id,p.id);assert.equal(q.parent,p.id);assert.equal(q.changeLog.length,1);assert.equal(q.events[20].prov,'corrected');
 let m=Pj.open(JSON.stringify(require('../../src/example.json')));assert.ok(m.diagnostics.some(d=>d.code==='NO_ROADS'));m=Pj.append(m,{t:'roll',dice:[3,5]});m=Pj.append(m,{t:'end'});m=Pj.append(m,{t:'roll',dice:[2,4]});const t=new Timeline(Pj.game(m));assert.equal(t.rollAt.length,2);assert.deepEqual(X.audit(t.at(t.length)),[]);assert.throws(()=>Pj.append(m,{t:'roll',dice:[1,1]}));
});
test('Redacted events remove only what a seat did not witness',()=>{
 const g=C.decode(JSON.parse(full)),r=redact(g.events,0);r.forEach((e,n)=>{const o=g.events[n];if(o.priv&&!o.see.includes(0)){assert.equal(e.priv,undefined);assert.equal(e.see,undefined)}else assert.deepEqual(e,o)});
 const v=viewFor(g,0,150);assert.equal(v.observations.length,150);const w=new Timeline(g).at(150);assert.deepEqual(v.world.p[0].hand,w.p[0].hand);assert.deepEqual(v.world.p.map(p=>p.n),w.p.map(p=>p.n));
});
