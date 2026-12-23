/* Versioned local projects, canonical positions, source detection, corrections and redacted export. */
'use strict';
const M=require('../../src/model'),X=require('./rules'),{Timeline}=require('./replay'),C=require('./colonist'),R=require('../../src/replay');
const {zero,sum}=X;
const KEEP=30,SCHEMA=1,KIND='catan-analyzer-project',MAX=R.MAX,FACES=['desert','wood','brick','sheep','wheat','ore'];
const MIGRATIONS={}; // from-version -> function. Version 1 is the first schema.
class FieldError extends Error{constructor(list){super(list.map(e=>e.message).join(' '));this.errors=list}}
const err=(field,message,fix)=>({field,message,fix});
// Bound nesting and size before anything walks the data.
function guard(v,depth=0,n={c:0}){if(depth>40)throw new Error('This JSON is nested too deeply.');if(++n.c>3e6)throw new Error('This JSON holds too many values.');if(Array.isArray(v)){if(v.length>200000)throw new Error('This JSON holds an oversized list.');for(const x of v)guard(x,depth+1,n)}else if(v&&typeof v==='object')for(const k of Object.keys(v)){if(k==='__proto__')throw new Error('This JSON uses a reserved key.');guard(v[k],depth+1,n)}}
/* Decide what a pasted or selected text is, and what it can support. Nothing is fetched. */
function inspect(text){
 const t=String(text).trim();
 if(/^(https?:\/\/|www\.|colonist\.io)/i.test(t)||/^[a-z0-9-]+\.[a-z]{2,}\/\S*$/i.test(t))return {family:'link',supported:false,message:'A link holds no moves, and this analyzer does not fetch replays. Choose a game file you may analyze, or rebuild the position by hand.'};
 if(t.length>MAX)return {family:'oversized',supported:false,message:'Choose a file up to 8 MiB.'};if(!t)return {family:'empty',supported:false,message:'The input is empty.'};
 let v;try{v=JSON.parse(t.replace(/^\uFEFF/,''));guard(v)}catch(e){return {family:'text',supported:false,message:/JSON (is|uses|holds)|nested/.test(e.message)?e.message:'This is not valid JSON. Select an intact file.'}}
 if(v?.kind===KIND)return v.schemaVersion>SCHEMA?{family:'project',supported:false,message:'This project uses schema '+v.schemaVersion+'. This version reads up to '+SCHEMA+'. The file was left unchanged.'}:{family:'project',supported:true,value:v,message:'Saved analyzer project.'};
 if(v?.kind==='catan-position')return {family:'position',supported:true,value:v,message:'Position. It supports economy and forecasts, but no history.'};
 if(v&&typeof v.tiles==='string'&&typeof v.ports==='string'&&Array.isArray(v.players))return {family:'position-legacy',supported:true,value:v,message:'Position from the reference tool. It has no roads or moves.'};
 const d=v?.data??v;if(d?.eventHistory)return {family:'colonist-history',supported:d.eventHistory.version===0||d.eventHistory.version===undefined,value:v,message:d.eventHistory.version?'Unknown history version '+String(d.eventHistory.version).slice(0,20)+'. Only the historical v0 shape is supported.':'Historical Colonist four-player record.'};
 if(d&&(Array.isArray(d.diceStats)||Array.isArray(d.histogram)))return {family:'histogram',supported:false,message:'A dice histogram cannot recover build timing. Enter a fixed position to compare totals.'};
 return {family:'unknown',supported:false,message:'No move history was found. A profile or score summary cannot reconstruct a game.'};
}
// Turn text into a project. Throws with a specific reason and never returns partial data.
function open(text,meta={}){
 const s=inspect(text);if(!s.supported){const e=new Error(s.message);e.code=s.family.toUpperCase();throw e}
 if(s.family==='project')return load(s.value);
 if(s.family==='colonist-history'){const g=C.decode(s.value);return create({source:g.format,...g},meta)}
 const start=s.family==='position'?fromPosition(s.value):fromLegacy(s.value);
 return create({source:s.family,position:start.b.position,start,order:[1,2,3,4],events:[],win:-1,rolls:0,synthetic:false,diagnostics:s.family==='position-legacy'?[C.diag('info','NO_ROADS','This position has no roads, so sites and longest road stay unknown until you add them.',{permits:['economy']})]:[]},meta);
}
const newId=()=>'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
function create(g,meta={}){return {kind:KIND,schemaVersion:SCHEMA,id:meta.id||newId(),title:String(meta.title||(g.synthetic?'Synthetic example':g.events.length?'Imported game':'Position')).slice(0,80),revision:1,parent:null,
 source:g.source,synthetic:!!g.synthetic,position:g.position,start:g.start?pack(g.start):null,order:g.order,events:g.events,win:g.win,diceMode:g.diceMode??null,diagnostics:g.diagnostics,changeLog:[],cursor:0,observer:0,branches:[],settings:{},results:[]}}
const pack=w=>{const {b,tally,roads,occ,city,closed,...r}=w;return {...r,roads:[...roads],occ:[...occ],city:[...city]}};
function unpack(s,position){const b=X.makeBoard(position);return {...structuredClone(s),b,roads:Int8Array.from(s.roads),occ:Int8Array.from(s.occ),city:Uint8Array.from(s.city),closed:null}}
// A project file may come from anyone, so every stored field is checked before a screen or the engine reads it.
const whole=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b,vec5=(v,b=95)=>Array.isArray(v)&&v.length===5&&v.every(n=>whole(n,0,b)),four=f=>v=>Array.isArray(v)&&v.length===4&&v.every(f),flag=v=>typeof v==='boolean';
const numeric=v=>v===null||typeof v==='boolean'||(typeof v==='number'?Number.isFinite(v):Array.isArray(v)?v.every(numeric):typeof v==='object'&&Object.values(v).every(numeric));
const SEAT={hand:v=>v===null||vec5(v),n:v=>whole(v,0,95),dev:v=>v===null||vec5(v),dn:v=>whole(v,0,25),fresh:v=>vec5(v),fn:v=>whole(v,0,25),used:v=>vec5(v),nS:v=>whole(v,0,5),nC:v=>whole(v,0,4),nR:v=>whole(v,0,15),sites:v=>Array.isArray(v)&&v.length<=9&&v.every(n=>whole(n,1,54)),k:v=>vec5(v,4)&&v.every(n=>n>1),pip:v=>vec5(v,500),total:v=>whole(v,0,500)};
const cells=(n,a,b)=>v=>Array.isArray(v)&&v.length===n&&v.every(x=>whole(x,a,b)),fits=(o,spec)=>!!o&&typeof o==='object'&&Object.keys(o).every(k=>Object.hasOwn(spec,k))&&Object.keys(spec).every(k=>spec[k](o[k]));
const START={robber:v=>whole(v,-1,18),roads:cells(72,-1,3),occ:cells(55,-1,3),city:cells(55,0,1),bank:v=>v===null||vec5(v,19),deck:v=>v===null||Array.isArray(v)&&v.length<=25&&v.every(n=>whole(n,0,4)),deckN:v=>whole(v,0,25),p:four(p=>fits(p,SEAT)),len:cells(4,0,15),road:v=>whole(v,-1,3),army:v=>whole(v,-1,3),act:v=>whole(v,0,3),
 phase:v=>['setup','preRoll','tradeBuild','robber','discard','end'].includes(v),setup:v=>whole(v,0,16),roll:v=>whole(v,0,500),turn:v=>whole(v,0,5000),rolled:flag,played:flag,free:v=>whole(v,0,2),pend:v=>[0,2,4].includes(v),stealing:flag,need:cells(4,0,95),owed:v=>v===null||fits(v,{seat:n=>whole(n,0,3),node:n=>whole(n,1,54)}),winner:v=>whole(v,-1,3),target:v=>whole(v,3,99),ver:v=>whole(v,0,1e6),last:v=>whole(v,0,12),robberMode:v=>['none','static','moving','leader'].includes(v),steals:v=>v===undefined||whole(v,0,1000)};
const eventOK=e=>!!e&&KINDS.has(e.kind)&&(e.actor===null||whole(e.actor,0,3))&&!!e.pub&&typeof e.pub==='object'&&numeric(e.pub)&&(e.priv===undefined||numeric(e.priv))&&(e.see===undefined||Array.isArray(e.see)&&e.see.every(i=>whole(i,0,3)))&&whole(e.roll,0,40000)&&(e.src==null||whole(e.src,-1,1e7))&&['recorded','inferred','corrected'].includes(e.prov);
// Kept results are only drawn, never replayed. One that is not plain data for this project is dropped.
const clean=v=>typeof v==='string'?!/[<>]/.test(v):v===null||typeof v!=='object'||Object.values(v).every(clean);
const resultOK=(r,n)=>clean(r)&&!!r?.manifest&&!!r.manifest.objective&&whole(r.manifest.cursor?.event,0,n)&&whole(r.manifest.observer,0,3)&&whole(r.manifest.horizonRolls,1,500)&&whole(r.manifest.trials,1,200000)&&Array.isArray(r.manifest.alternatives)&&Array.isArray(r.branches)&&r.branches.length===r.manifest.alternatives.length+1&&r.branches.every(b=>b&&whole(b.trials,0,200000)&&Array.isArray(b.seats)&&b.seats.length===4)&&Array.isArray(r.limits);
const KINDS=new Set(['settle','road','grant','city','turn','roll','discard','robber','steal','bank','trade','buy','play','mono','plenty','adjust','sync','award','end']);
// Validate a saved project fully by replaying it before accepting it.
function load(v){
 guard(v);let p=structuredClone(v);while(p.schemaVersion<SCHEMA){const f=MIGRATIONS[p.schemaVersion];if(!f)throw new Error('No migration from schema '+p.schemaVersion+'.');p=f(p)}
 if(p.schemaVersion!==SCHEMA)throw new Error('Unsupported project schema.');
 if(!Array.isArray(p.events)||p.events.length>40000||!p.events.every(eventOK))throw new Error('This project has damaged events.');
 if(!four(c=>whole(c,0,999))(p.order)||!whole(p.win,-1,3))throw new Error('This project has a damaged seat list.');if(p.start!=null&&!fits(p.start,START))throw new Error('This project has a damaged starting position.');
 X.makeBoard(p.position);let t;try{t=new Timeline(game(p));t.at(t.length)}catch(e){throw new Error('This project cannot be replayed. '+e.message)}
 p.title=String(p.title||'Project').slice(0,80);p.cursor=Math.min(Math.max(0,p.cursor|0),p.events.length);p.observer=(p.observer|0)&3;p.branches=Array.isArray(p.branches)?p.branches.slice(0,200):[];p.results=Array.isArray(p.results)?p.results.filter(r=>resultOK(r,p.events.length)).slice(-KEEP):[];p.changeLog=Array.isArray(p.changeLog)?p.changeLog:[];p.diagnostics=Array.isArray(p.diagnostics)?p.diagnostics:[];return p;
}
// The form the analysis modules read.
const game=p=>({position:p.position,start:p.start?unpack(p.start,p.position):null,events:p.events,order:p.order,win:p.win});
const save=p=>JSON.stringify(p);
/* A correction never edits the original. It returns a derived project with a change log. */
function derive(p,edit,note){
 const q=structuredClone(p);q.id=newId();q.parent=p.id;q.revision=p.revision+1;q.title=(p.title.replace(/ \(corrected\)$/,'')+' (corrected)').slice(0,80);q.results=[];q.branches=[];
 edit(q);q.events.forEach((e,i)=>e.seq=i);q.win=q.events.at(-1)?.kind==='end'?q.events.at(-1).pub.winner:-1;q.changeLog=[...p.changeLog,{at:new Date().toISOString(),note:String(note).slice(0,200),revision:q.revision}];
 const t=new Timeline(game(q));t.at(t.length);return q;
}
const insert=(p,n,ev,note)=>derive(p,q=>{const w=new Timeline(game(p)).at(n);q.events.splice(n,0,{src:null,roll:w.roll,priv:undefined,...ev,prov:'corrected'})},note);
const remove=(p,n,note)=>derive(p,q=>q.events.splice(n,1),note);
/* Append an event the user enters by hand, after checking it against the rules on a copy.
   A hand this record does not know is padded on the copy with exactly the cards the action needs.
   With assume, a build that a known hand cannot pay for adds the missing cards as an inferred change. */
const PRICE={settle:X.COST.settle,road:X.COST.road,city:X.COST.city,buy:X.COST.dev};
function needs(w,a){
 const need=[zero(),zero(),zero(),zero()],i=w.act;
 if(PRICE[a.t]&&w.phase!=='setup'&&!(a.t==='road'&&w.free))need[i]=PRICE[a.t].slice();
 if(a.t==='bank')need[i][a.give]=w.p[i].k[a.give];if(a.t==='trade'){need[i]=a.give.slice();if(w.p[a.with])need[a.with]=a.get.slice()}
 if(a.t==='discard'&&a.cards)need[a.seat]=a.cards.slice();if(a.t==='steal'&&a.card!=null)need[a.from][a.card]=1;
 if(a.t==='mono')for(let j=0;j<4;j++)if(j!==i&&!w.p[j].hand)need[j][a.r]=a.took?.[j]||0;
 return need;
}
function append(p,a,{assume=false}={}){
 const t=new Timeline(game(p)),w=t.at(t.length),i=w.act,out=[];if(w.phase==='end')throw new Error('The game has ended.');
 if(a.t==='roll'){if(w.phase!=='preRoll'||w.free||w.pend)throw new Error('Finish the current turn before the next roll.');const d=a.dice,{due,short}=X.payout(w,d[0]+d[1]);out.push({kind:'roll',actor:i,pub:{dice:d,got:due,short:short.some(sum)?short:null}})}
 else if(a.t==='end'){if(!w.rolled)throw new Error('Roll before ending the turn.');if(w.phase!=='tradeBuild'||w.free||w.pend)throw new Error('Finish this step before ending the turn.');out.push({kind:'turn',actor:(i+1)%4,pub:{}})}
 else{
  const need=needs(w,a),c=X.clone(w),fix=[];
  for(let j=0;j<4;j++){const q=c.p[j],total=sum(need[j]);
   if(!q.hand){const lack=Math.max(0,total-q.n);if(lack&&!(PRICE[a.t]&&j===i))throw new Error('Seat '+(j+1)+' does not hold that many cards.');if(lack)fix.push({kind:'adjust',actor:j,pub:{n:lack}});q.hand=need[j].slice();q.n=Math.max(q.n,total)}
   else if(assume&&PRICE[a.t]&&j===i){const d=need[j].map((v,r)=>Math.max(0,v-q.hand[r]));if(sum(d)){fix.push({kind:'adjust',actor:j,pub:{n:sum(d)},priv:{delta:d},see:[j]});q.hand=q.hand.map((v,r)=>v+d[r]);q.n+=sum(d)}}}
  if(!c.bank)c.bank=[19,19,19,19,19];
  if(a.t==='discard'&&!a.cards){if(w.phase!=='discard'||!w.need[a.seat])throw new Error('No discard is due from that seat.');if(w.p[a.seat].hand)throw new Error('This hand is known, so list the '+w.need[a.seat]+' cards it discards.');out.push({kind:'discard',actor:a.seat,pub:{n:w.need[a.seat]}})}
  else if(a.t==='steal'){if(w.phase!=='robber'||!w.stealing)throw new Error('There is no theft to resolve.');if(!X.victims(w,i).includes(a.from))throw new Error('That seat cannot be robbed here.');if(a.card!=null&&w.p[a.from].hand&&!w.p[a.from].hand[a.card])throw new Error('Seat '+(a.from+1)+' does not hold that card.');out.push({kind:'steal',actor:i,pub:{from:a.from},...(a.card==null?{}:{priv:{card:a.card},see:[i,a.from]})})}
  else{
   if(a.t==='buy'){const left=[14,5,2,2,2];w.p.forEach(q=>{q.used.forEach((n,k)=>left[k]-=n);q.dev?.forEach((n,k)=>left[k]-=n)});if(a.card!=null&&left[a.card]<1)throw new Error('No card of that kind is left.');c.deck=Array(c.deckN).fill(a.card??0);if(!c.p[i].dev)c.p[i].dev=zero()}
   if(a.t==='play'&&!c.p[i].dev){const q=c.p[i];if(q.dn-q.fn<1)throw new Error('This seat holds no card it could play.');q.dev=zero();q.dev[a.c]=1;q.fresh=zero()}
   if(a.t==='mono')for(let j=0;j<4;j++)if(j!==i&&!w.p[j].hand&&!whole(a.took?.[j]??0,0,w.p[j].n))throw new Error('Seat '+(j+1)+' does not hold that many cards.');
   if(!c.p.every(q=>q.dev))c.p.forEach(q=>q.dev=q.dev||zero());X.transition(c,a,{steal:()=>0,dice:()=>[1,1]},e=>out.push(e));
   if(a.t==='buy'&&a.card==null)for(const e of out){delete e.priv;delete e.see}
  }
  out.unshift(...fix);
 }
 const q=structuredClone(p),add=e=>q.events.push({seq:q.events.length,src:null,roll:w.roll,...structuredClone(e),prov:e.kind==='adjust'?'inferred':'corrected'});out.forEach(add);
 const z=new Timeline(game(q)),end=z.at(z.length);
 // Ten points on your own turn end the game, exactly as in the engine.
 if(end.phase!=='setup'&&X.points(end,end.act)>=end.target){add({kind:'end',actor:end.act,pub:{winner:end.act}});q.win=end.act}
 q.revision++;q.source=q.source==='position'?'manual':q.source;const chk=new Timeline(game(q));chk.at(chk.length);return q;
}
/* Canonical position (schema 1). Unknown hands are null with visibility "missing". */
const known=(value,visibility,source)=>({value,visibility:value===null?'missing':visibility,source});
function toPosition(w,{visibility='hindsight',source='replay',order=[1,2,3,4]}={}){
 return {kind:'catan-position',schemaVersion:1,cursor:{event:null,rollCount:w.roll,phase:w.phase,active:w.act},turn:{rolled:w.rolled,playedCard:w.played,freeRoads:w.free,placements:w.setup,pendingCard:w.pend||null,stealing:w.phase==='robber'&&w.stealing,discards:w.phase==='discard'?w.need.slice():null},colorBySeat:order.slice(),rules:{id:'base-four-1',target:10,discardAbove:7,supply:19,dice:'fair'},
  tiles:X.map.hexes.map((h,i)=>({q:h.q,r:h.r,face:FACES[w.b.tiles[i]?w.b.tiles[i][1]+1:0],token:w.b.tiles[i]?w.b.tiles[i][0]:null})),ports:w.b.pairs.map((e,i)=>({edge:e.slice(),type:w.b.ports[i]})),
  roads:[...w.roads].flatMap((o,e)=>o<0?[]:[{edge:X.map.edges[e].slice(),owner:o}]),buildings:w.p.flatMap((p,i)=>p.sites.map((n,k)=>({node:n,owner:i,city:!!w.city[n],acquired:k}))),robber:w.robber,bank:known(w.bank&&w.bank.slice(),'public',source),
  players:w.p.map(p=>({handCount:p.n,hand:known(p.hand&&p.hand.slice(),visibility,source),devCount:p.dn,dev:known(p.dev&&p.dev.slice(),visibility,source),boughtThisTurn:p.fn,boughtCards:known(p.dev&&p.fresh.slice(),visibility,source),played:p.used.slice(),remaining:{road:15-p.nR,settlement:5-p.nS,city:4-p.nC}})),
  roadHolder:w.road<0?null:w.road,armyHolder:w.army<0?null:w.army,deckCount:known(w.deckN,'public',source)};
}
/* Validate and build a world. Every problem is reported next to its field. */
function fromPosition(P){
 const e=[],bad=(f,m,x)=>e.push(err(f,m,x)),int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
 if(P?.kind!=='catan-position')throw new Error('This is not a position file.');if(P.schemaVersion>1)throw new Error('This position uses a newer schema.');
 if(!Array.isArray(P.tiles)||P.tiles.length!==19)bad('tiles','Give 19 hexes.');else{
  const inv=P.tiles.map(t=>FACES.indexOf(t.face)),need=[1,4,3,4,4,3];need.forEach((n,k)=>{const c=inv.filter(v=>v===k).length;if(c!==n)bad('tiles','The base game has '+n+' '+FACES[k]+' hex'+(n>1?'es':'')+'. This board has '+c+'.')});if(inv.includes(-1))bad('tiles','Every hex needs a terrain.');
  const tok=[0,0,1,2,2,2,2,0,2,2,2,2,1];for(let d=2;d<=12;d++){const c=P.tiles.filter(t=>t.token===d).length;if(d===7?c:c!==tok[d])bad('tokens',d===7?'Seven is not a number token.':'Number '+d+' appears '+c+' time'+(c===1?'':'s')+' instead of '+tok[d]+'.')}
  P.tiles.forEach((t,i)=>{if((t.face==='desert')!==(t.token==null))bad('tiles.'+i,t.face==='desert'?'The desert has no number.':'Hex '+(i+1)+' needs a number.')});
 }
 if(!Array.isArray(P.ports)||P.ports.length!==9)bad('ports','Give nine ports.');else if(P.ports.map(p=>p.type).sort().join('')!=='3333BLOSW')bad('ports','Use four 3:1 ports and one 2:1 port for each resource.');
 if(e.length)throw new FieldError(e);
 let w;try{w=X.create({tiles:P.tiles.map(t=>t.face==='desert'?'-':t.token+M.RES[FACES.indexOf(t.face)-1]).join(' '),ports:P.ports.map(p=>p.type).join(' '),portPairs:P.ports.map(p=>p.edge)})}catch(x){throw new FieldError([err('ports',x.message)])}
 const bs=(P.buildings||[]).slice().sort((a,b)=>(a.acquired??0)-(b.acquired??0));
 for(const b of bs){if(!int(b.node,1,54)||!int(b.owner,0,3)){bad('buildings','A building has an invalid node or seat.');continue}if(w.occ[b.node]>=0){bad('buildings','Node '+b.node+' holds two buildings.');continue}const c=X.near[b.node].find(n=>w.occ[n]>=0);if(c)bad('buildings','Nodes '+b.node+' and '+c+' are adjacent. Buildings must be two edges apart.','Move one of them.');X.putSettlement(w,b.owner,b.node);if(b.city)X.putCity(w,b.owner,b.node)}
 for(const r of P.roads||[]){const id=Array.isArray(r.edge)?X.edgeId(+r.edge[0],+r.edge[1]):undefined;if(id===undefined||!int(r.owner,0,3)){bad('roads','A road is not on a map edge.');continue}if(w.roads[id]>=0){bad('roads','Edge '+r.edge.join('–')+' has two roads.');continue}w.roads[id]=r.owner;w.p[r.owner].nR++}
 for(let i=0;i<4;i++){const p=w.p[i];if(p.nS>5)bad('buildings','Seat '+(i+1)+' has more than five settlements.');if(p.nC>4)bad('buildings','Seat '+(i+1)+' has more than four cities.');if(p.nR>15)bad('roads','Seat '+(i+1)+' has more than fifteen roads.');
  for(let k=0;k<72;k++)if(w.roads[k]===i){const [a,b]=X.map.edges[k];if(![a,b].some(n=>w.occ[n]===i||X.adj[n].some(([,f])=>f!==k&&w.roads[f]===i)))bad('roads','Seat '+(i+1)+' has a road at '+a+'–'+b+' that touches nothing it owns.','Add the building or remove the road.')}}
 for(let i=0;i<4;i++)w.len[i]=require('../../src/space').trail(w.roads,w.occ,i);
 (P.players||[]).forEach((q,i)=>{if(i>3)return;const p=w.p[i],h=q.hand?.value??null;p.hand=h&&h.length===5&&h.every(n=>int(n,0,19))?h.slice():null;if(h&&!p.hand)bad('players.'+i+'.hand','Seat '+(i+1)+' has an invalid hand.');p.n=p.hand?sum(p.hand):q.handCount??0;if(!int(p.n,0,95))bad('players.'+i+'.handCount','Seat '+(i+1)+' needs a hand size.');if(p.hand&&q.handCount!=null&&q.handCount!==p.n)bad('players.'+i+'.handCount','Seat '+(i+1)+' lists '+p.n+' cards but a hand size of '+q.handCount+'.','Use '+p.n+'.');if(!p.n)p.hand=zero();
  const d=q.dev?.value??null;p.used=(q.played||zero()).slice();p.dev=d?d.slice():null;p.dn=p.dev?sum(p.dev):q.devCount??0;if(!p.dn)p.dev=zero();p.fn=int(q.boughtThisTurn,0,p.dn)?q.boughtThisTurn:0;
  // Cards bought this turn cannot be played. Older files give only a count, so then every kind held may be the new one.
  const nw=q.boughtCards?.value;p.fresh=!p.fn||!p.dev?zero():nw?.length===5&&nw.every((n,c)=>int(n,0,p.dev[c]))&&sum(nw)===p.fn?nw.slice():p.dev.map(n=>Math.min(n,p.fn));if(q.devCount!=null&&p.dev&&q.devCount!==p.dn)bad('players.'+i+'.devCount','Seat '+(i+1)+' has '+p.dn+' listed cards but a count of '+q.devCount+'.')});
 const pool=[14,5,2,2,2];w.p.forEach(p=>{p.used.forEach((n,c)=>pool[c]-=n);p.dev?.forEach((n,c)=>pool[c]-=n)});pool.forEach((n,c)=>{if(n<0)bad('players','There are too many '+X.DEV[c]+' cards.')});w.deckN=25-w.p.reduce((s,p)=>s+p.dn+sum(p.used),0);if(w.deckN<0)bad('players','More than 25 development cards are in play.');if(P.deckCount?.value!=null&&P.deckCount.value!==w.deckN)bad('deckCount','The deck should have '+w.deckN+' cards left.','Use '+w.deckN+'.');
 for(let r=0;r<5;r++){const n=w.p.reduce((s,p)=>s+(p.hand?p.hand[r]:0),0);if(n>19)bad('players','Hands hold '+n+' '+M.names[r].toLowerCase()+' cards, more than the 19 in the game.')}
 if(w.p.every(p=>p.hand))w.bank=zero().map((_,r)=>19-w.p.reduce((s,p)=>s+p.hand[r],0));else{const b=P.bank?.value;w.bank=null;if(b!=null){if(!vec5(b,19))bad('bank','The bank needs five counts from 0 to 19.');else if(b.some((n,r)=>n>19-w.p.reduce((s,p)=>s+(p.hand?p.hand[r]:0),0))||sum(b)+w.p.reduce((s,p)=>s+p.n,0)!==95)bad('bank','The bank and the hands do not add up to 95 cards.','Mark the bank as unknown or correct a hand.');else w.bank=b.slice()}}
 if(int(P.robber,0,18))w.robber=P.robber;else bad('robber','Place the robber on a hex.');
 X.awardRoad(w);X.awardArmy(w);if(P.roadHolder!=null){if(w.len[P.roadHolder]>=5&&w.len[P.roadHolder]===Math.max(...w.len))w.road=P.roadHolder;else bad('roadHolder','Seat '+(P.roadHolder+1)+' does not have a longest road of five or more.','Clear the award.')}
 const kn=X.knights(w);if(P.armyHolder!=null){if(kn[P.armyHolder]>=3&&kn[P.armyHolder]===Math.max(...kn))w.army=P.armyHolder;else bad('armyHolder','Seat '+(P.armyHolder+1)+' does not hold the largest army.','Clear the award.')}
 const c=P.cursor||{};w.act=int(c.active,0,3)?c.active:0;w.roll=int(c.rollCount,0,500)?c.rollCount:0;w.turn=w.roll;w.setup=P.turn?.placements??(P.buildings?.length?16:0);
 if(w.setup<16){const n=bs.length+(P.roads||[]).length;w.setup=n;w.phase=n>=16?'preRoll':'setup';if(n<16){w.act=X.SETUP[n>>1];
  const due=(k,i)=>X.SETUP.slice(0,k).filter(s=>s===i).length;for(let i=0;i<4;i++){const s=due((n+1)>>1,i),r=due(n>>1,i),p=w.p[i];if(p.nS+p.nC!==s||p.nR!==r){bad('buildings','Opening pieces go down in turn: seats 1, 2, 3, 4, then 4, 3, 2, 1, each a settlement and then its road. After '+n+' piece'+(n===1?'':'s')+', Seat '+(i+1)+' should have '+s+' settlement'+(s===1?'':'s')+' and '+r+' road'+(r===1?'':'s')+'.');break}}
  if(bs.some(b=>b.city))bad('buildings','Cities cannot be placed in the opening.')}}else w.phase=['preRoll','tradeBuild','robber','discard'].includes(c.phase)?c.phase:'preRoll';
 w.rolled=['robber','discard'].includes(w.phase)?P.turn?.rolled!==false:w.phase==='tradeBuild';w.played=!!P.turn?.playedCard;w.free=int(P.turn?.freeRoads,0,2)?P.turn.freeRoads:0;w.pend=[2,4].includes(P.turn?.pendingCard)&&['preRoll','tradeBuild'].includes(w.phase)?P.turn.pendingCard:0;
 if(w.phase==='robber')w.stealing=P.turn?.stealing===true&&w.robber>=0&&X.victims(w,w.act).length>0;
 if(w.phase==='discard'){const d=P.turn?.discards;w.need=Array.isArray(d)&&d.length===4&&d.every((n,i)=>int(n,0,w.p[i].n))?d.slice():w.p.map(p=>p.n>7?p.n>>1:0);if(!w.need.some(Boolean))w.phase='robber'}
 if(e.length)throw new FieldError(e);return w;
}
function fromLegacy(v){
 const prep=M.prepare(v),w=X.create(v),miss=[];prep.players.forEach((p,i)=>{for(const s of String(v.players[i].start).trim().split(/\s+/)){const city=s.startsWith('*'),n=Number(s.replace(/^\*/,'').split('@')[0]);if(!Number.isInteger(n)){miss.push(i+1);continue}if(!X.openNode(w,n))throw new Error('Node '+n+' breaks the spacing rule.');X.putSettlement(w,i,n);if(city)X.putCity(w,i,n)}w.p[i].hand=p.hand.slice();w.p[i].n=sum(p.hand)});
 if(miss.length)throw new Error('Seat '+miss[0]+' lists payouts instead of map nodes. Payout lists work in the plan tool only.');w.bank=zero().map((_,r)=>19-w.p.reduce((s,p)=>s+p.hand[r],0));w.setup=16;w.phase='preRoll';w.act=v.first||0;return w;
}
/* A shareable report. It drops hands, hidden cards, private event payloads, colors, titles and source references. */
function redacted(p,results,at){
 const t=new Timeline(game(p)),n=at??p.cursor,w=t.at(n);const pub=toPosition(w,{visibility:'public',source:'redacted'});pub.players.forEach((q,i)=>{q.hand={value:null,visibility:'missing',source:'redacted'};q.dev={value:null,visibility:'missing',source:'redacted'};q.boughtCards={value:null,visibility:'missing',source:'redacted'}});delete pub.colorBySeat;
 const list=results.map(r=>{const c=structuredClone(r);delete c.manifest.projectId;delete c.manifest.historicalDice;return {...c,usesPrivateState:c.visibility==='hindsight'}});
 return {kind:'catan-analyzer-report',schemaVersion:1,synthetic:p.synthetic,usesPrivateState:list.some(r=>r.usesPrivateState),notice:list.some(r=>r.usesPrivateState)?'HINDSIGHT. At least one result used recorded hidden cards.':'Player view or public information only.',position:pub,rolls:t.rollAt.length,atRoll:w.roll,results:list};
}
module.exports={KEEP,SCHEMA,KIND,MAX,FACES,inspect,open,create,load,save,game,derive,insert,remove,append,toPosition,fromPosition,fromLegacy,pack,unpack,redacted,guard,FieldError,newId,MIGRATIONS};
