/* Worker side of the run protocol. Accepts start, cancel and inspect. Emits progress, result, cancelled or error,
   each stamped with the run ID and project revision. Yields between small batches so cancel is prompt. */
'use strict';
const Z=require('./sim'),Pl=require('./plans');
function serve(post,later=f=>setTimeout(f,0),now=()=>Date.now()){
 const live=new Map();
 return function receive(m){
  const tag={runId:m.runId,revision:m.revision};
  if(m.type==='cancel'){if(live.delete(m.runId))post({type:'cancelled',...tag});return}
  if(m.type==='inspect'){post({type:'inspect',...tag,engine:Z.ENGINE,active:[...live.keys()]});return}
  if(m.type!=='start')return post({type:'error',...tag,message:'Unknown request.'});
  let man;try{man=m.job==='plans'?m.manifest:Z.normalize(m.manifest)}catch(e){return post({type:'error',...tag,field:e.field,message:e.message})}
  live.set(m.runId,true);let at=m.from,size=m.job==='plans'?100:4,parts=[],sent=now()-100,done=0; // the first report comes after about 40 ms, later ones every 140
  const step=()=>{
   if(!live.has(m.runId))return;
   try{
    const t0=now(),to=Math.min(m.to,at+size);parts.push(m.job==='plans'?Pl.batch(man,at,to):Z.batch(m.base,man,at,to));done+=to-at;at=to;
    const ms=now()-t0;if(ms<40)size=Math.min(512,size*2);else if(ms>120)size=Math.max(1,size>>1);
    const end=at>=m.to;if(end||now()-sent>140){post({type:end?'result':'progress',...tag,done,parts});parts=[];done=0;sent=now()}
    if(end)live.delete(m.runId);else later(step);
   }catch(e){live.delete(m.runId);post({type:'error',...tag,message:e.message})}
  };later(step);
 };
}
module.exports={serve};
