/* Splits a run across workers, merges by trial index, caches by everything the result depends on,
   and drops messages from cancelled or superseded runs. spawn() must return {postMessage, onmessage, onerror, terminate}.
   A worker can also fail after it was created. Then open runs start again on fallback(), or stop with an error if there is none. */
'use strict';
const Z=require('./sim'),Pl=require('./plans');
class Cancelled extends Error{constructor(){super('Cancelled');this.cancelled=true}}
function hash(s){let a=0x811c9dc5,b=5381;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=Math.imul(a^c,16777619);b=(Math.imul(b,33)+c)|0}return (a>>>0).toString(36)+(b>>>0).toString(36)}
class Runner{
 constructor(spawn,size,fallback){this.runs=new Map();this.cache=new Map();this.n=0;this.fallback=fallback;this.use(Array.from({length:size},()=>spawn()))}
 use(workers){this.workers=workers;workers.forEach(w=>{w.onmessage=e=>this.receive(e.data);w.onerror=e=>{e?.preventDefault?.();this.failed(w,e)}})}
 failed(w,e){
  if(!this.workers.includes(w))return;const open=[...this.runs.values()];this.workers.forEach(o=>{o.onmessage=o.onerror=null;o.terminate?.()});
  if(this.fallback){this.use([this.fallback()]);this.fallback=null;open.forEach(r=>this.send(r));return}
  this.use([]);for(const r of open){this.runs.delete(r.id);r.rej(new Error('The simulation stopped unexpectedly. '+(e?.message||'')))}
 }
 // Hand out trials [0, total) from the start.
 send(run){
  const k=this.workers.length,total=run.man.trials,size=Math.ceil(total/k);run.parts=[];run.done=0;run.open=0;
  this.workers.forEach((w,i)=>{const from=i*size,to=Math.min(total,from+size);if(from>=to)return;run.open++;w.postMessage({type:'start',job:run.kind,runId:run.id,revision:run.revision,base:run.base,manifest:run.man,from,to})});
 }
 key(kind,base,man){const {runId,...rest}=man;return kind+hash(JSON.stringify([Z.ENGINE,rest,base&&{w:{...base.world,b:base.world.b.position},h:base.belief&&[base.belief.h,base.belief.w],u:base.unseen,l:base.held}],(k,v)=>ArrayBuffer.isView(v)?[...v]:v))}
 start(kind,base,manifest,{onProgress,revision=0}={}){
  const man=kind==='plans'?manifest:Z.normalize(manifest),key=this.key(kind,base,man),old=this.cache.get(key);
  if(old)return {id:null,promise:Promise.resolve(old),cached:true};
  if(!this.workers.length)return {id:null,promise:Promise.reject(new Error('The simulation workers stopped. Reload to start again.')),cached:false};
  const id='r'+ ++this.n,run={id,revision,key,kind,base,man,parts:[],done:0,open:0,onProgress};
  run.promise=new Promise((res,rej)=>{run.res=res;run.rej=rej});this.runs.set(id,run);
  this.send(run);return {id,promise:run.promise,cached:false};
 }
 receive(m){
  const r=this.runs.get(m.runId);if(!r||r.revision!==m.revision)return;
  if(m.type==='error'){this.stop(r);r.rej(Object.assign(new Error(m.message),{field:m.field}));return}
  if(m.type!=='progress'&&m.type!=='result')return;r.parts.push(...m.parts);r.done+=m.done;r.onProgress?.(r.done/r.man.trials,r.done);
  if(m.type==='result'&&--r.open===0){this.runs.delete(r.id);let out;try{out=r.kind==='plans'?Pl.merge(r.parts,r.man.rolls):Z.summarize(Z.merge(r.parts,r.man),r.man,r.base)}catch(e){return r.rej(e)}
   if(this.cache.size>40)this.cache.delete(this.cache.keys().next().value);this.cache.set(r.key,out);r.res(out)}
 }
 stop(r){this.runs.delete(r.id);r.parts=[];this.workers.forEach(w=>w.postMessage({type:'cancel',runId:r.id,revision:r.revision}))}
 cancel(id){const r=this.runs.get(id);if(r){this.stop(r);r.rej(new Cancelled())}}
 clear(){for(const id of [...this.runs.keys()])this.cancel(id);this.cache.clear()}
}
module.exports={Runner,Cancelled,hash};
