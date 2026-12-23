/* Accounting for one game: rolled income with expectations, plus every other card movement.
   Unknown amounts are null, never zero. */
'use strict';
const M=require('../../src/model'),X=require('./rules'),E=require('./economy');
const {zero,sum}=X;
const FLOWS=['setup','spend','bankOut','bankIn','tradeOut','tradeIn','stolenOut','stolenIn','discards','devIn','devOut','unexplained'];
// One pass over the events. rolls[t] describes roll t+1; cum[t] holds totals after t rolls.
function build(timeline){
 const rolls=[],seat=()=>({expected:zero(),gross:zero(),blocked:zero(),short:zero(),logged:zero(),expBlocked:zero(),expReceived:zero(),variance:0}),run=[0,1,2,3].map(seat),cum=[structuredClone(run)];
 const flow=[0,1,2,3].map(()=>Object.fromEntries(FLOWS.map(f=>[f,zero()]))),hidden=[0,1,2,3].map(()=>({stolenIn:0,stolenOut:0,discards:0,trades:0,bank:0,dev:0,unexplained:0})),flowAt=[];
 const w=X.clone(timeline.at(0)),{reduce}=require('./replay');
 const add=(i,f,c,g=1)=>{for(let r=0;r<5;r++)flow[i][f][r]+=g*c[r]};
 timeline.events.forEach((e,n)=>{
  if(n%50===0)flowAt.push({n,flow:structuredClone(flow),hidden:structuredClone(hidden)});
  const {kind,actor:i,pub:o,priv}=e;
  if(kind==='roll'){
   const d=o.dice[0]+o.dice[1],p=X.payout(w,d),ex=E.exposure(w),row={d,roller:i,seats:[]};
   for(let j=0;j<4;j++){const pr=E.production(w,j),R=run[j],short=o.short?o.short[j]:p.short[j];
    const gross=zero().map((_,r)=>p.due[j][r]+p.blocked[j][r]+p.short[j][r]);const sh=zero().map((_,r)=>o.short?short[r]:p.short[j][r]);
    row.seats.push({points:X.built(w,j),pips:pr.pips,gross,blocked:p.blocked[j],short:sh,logged:o.got[j]});
    for(let r=0;r<5;r++){R.expected[r]+=pr.pips[r]/36;R.gross[r]+=gross[r];R.blocked[r]+=p.blocked[j][r];R.short[r]+=sh[r];R.logged[r]+=o.got[j][r];R.expBlocked[r]+=ex[j].blocked[r];R.expReceived[r]+=ex[j].received[r]}
    R.variance+=pr.variance;}
   rolls.push(row);cum.push(structuredClone(run));
  }else if(kind==='settle'){if(o.grant)add(i,'setup',o.grant);if(!o.free)add(i,'spend',X.COST.settle)}
  else if(kind==='grant')add(i,'setup',o.cards);else if(kind==='city')add(i,'spend',X.COST.city);else if(kind==='road'){if(!o.free)add(i,'spend',X.COST.road)}else if(kind==='buy')add(i,'spend',X.COST.dev);
  else if(kind==='bank'){if(o.give){add(i,'bankOut',o.give);add(i,'bankIn',o.get)}else hidden[i].bank++}
  else if(kind==='trade'){if(o.give){add(i,'tradeOut',o.give);add(i,'tradeIn',o.get);add(o.with,'tradeOut',o.get);add(o.with,'tradeIn',o.give)}else{hidden[i].trades++;hidden[o.with].trades++}}
  else if(kind==='steal'){if(priv){const c=zero();c[priv.card]=1;add(i,'stolenIn',c);add(o.from,'stolenOut',c)}else{hidden[i].stolenIn++;hidden[o.from].stolenOut++}}
  else if(kind==='discard'){const c=o.cards||priv?.cards;if(c)add(i,'discards',c);else hidden[i].discards+=o.n}
  else if(kind==='plenty')add(i,'devIn',o.get);else if(kind==='mono'){for(let j=0;j<4;j++)if(o.took[j]){if(o.r==null){hidden[i].dev+=o.took[j];hidden[j].dev+=o.took[j];continue}const c=zero();c[o.r]=o.took[j];add(j,'devOut',c);add(i,'devIn',c)}}
  else if(kind==='adjust'){if(priv)add(i,'unexplained',priv.delta);else hidden[i].unexplained+=o.n}
  reduce(w,e);
 });
 flowAt.push({n:timeline.events.length,flow,hidden});
 return {rolls,cum,flowAt};
}
// Non-dice movements before event n, recomputed over at most the whole prefix.
function flows(timeline,n){const t={events:timeline.events.slice(0,n),at:()=>timeline.at(0)};const l=build(t);return l.flowAt.at(-1)}
/* logged = expected + surprise − blocked − shortage + unexplained, per seat and optional resource. */
function rows(L,t,r=null){const pick=v=>r==null?sum(v):v[r];return L.cum[t].map(s=>{const expected=pick(s.expected),gross=pick(s.gross),blocked=pick(s.blocked),short=pick(s.short),logged=pick(s.logged);
 return {expected,gross,surprise:gross-expected,blocked,short,logged,residual:logged-(gross-blocked-short),expectedBlocked:pick(s.expBlocked),expectedReceived:pick(s.expReceived),sd:r==null?Math.sqrt(s.variance):null}})}
// Standardized gap between two seats, using the variance of the difference on each shared roll.
function gap(timeline,t,i,j){let mean=0,v=0,got=0;for(let k=0;k<t;k++){const w=timeline.at(timeline.rollAt[k]),a=E.yields(w,i),b=E.yields(w,j),d=timeline.events[timeline.rollAt[k]].pub.dice;let m=0,q=0;for(let x=2;x<=12;x++){const y=sum(a[x])-sum(b[x]);m+=E.W[x]*y;q+=E.W[x]*y*y}mean+=m;v+=q-m*m;const x=d[0]+d[1];got+=sum(a[x])-sum(b[x])}return {expected:mean,actual:got,sd:Math.sqrt(v),z:v>0?(got-mean)/Math.sqrt(v):null}}
const safeCell=v=>{const s=String(v);return /^[=+\-@\t\r]/.test(s)&&!/^-?\d+(\.\d+)?(e-?\d+)?$/i.test(s)?"'"+s:/[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
// Same columns and rows as the reference export. No names, chat, hands or source identifiers.
function csv(L){const out=['roll,roller,die_total,seat,building_points_before,resource,pips_before,fair_gross,gross,dice_surprise,blocked,shortage,logged,unexplained'];
 L.rolls.forEach((q,t)=>q.seats.forEach((s,i)=>{for(let r=0;r<5;r++){const mean=s.pips[r]/36;out.push([t+1,q.roller+1,q.d,i+1,s.points,M.names[r],s.pips[r],mean,s.gross[r],s.gross[r]-mean,s.blocked[r],s.short[r],s.logged[r],s.logged[r]-s.gross[r]+s.blocked[r]+s.short[r]].map(safeCell).join(','))}}));return out.join('\r\n')+'\r\n'}
module.exports={build,flows,rows,gap,csv,safeCell,FLOWS};
