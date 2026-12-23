/* Opt-in local storage. Nothing is written until the user chooses Save locally. */
'use strict';
const DB='catan-analyzer',T='projects';
const BLOCKED='This browser blocks local storage here. Download the project file instead.';
const open=()=>new Promise((ok,no)=>{let r;try{r=indexedDB.open(DB,1)}catch{return no(new Error(BLOCKED))}r.onupgradeneeded=()=>r.result.createObjectStore(T,{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(new Error(BLOCKED))});
async function tx(mode,f){const d=await open();try{return await new Promise((ok,no)=>{const t=d.transaction(T,mode),q=f(t.objectStore(T));t.oncomplete=()=>ok(q?.result);t.onerror=t.onabort=()=>no(t.error||new Error('Could not save.'))})}finally{d.close()}}
module.exports={save:p=>tx('readwrite',s=>s.put({id:p.id,title:p.title,at:Date.now(),data:JSON.stringify(p)})),list:()=>tx('readonly',s=>s.getAll()),remove:id=>tx('readwrite',s=>s.delete(id)),clear:()=>tx('readwrite',s=>s.clear())};
