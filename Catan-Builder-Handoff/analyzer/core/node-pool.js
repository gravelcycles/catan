/* The browser runner on Node worker threads, for the CLI, tests and benchmarks. */
'use strict';
const {Worker}=require('node:worker_threads'),path=require('node:path'),{Runner}=require('./runner');
function pool(size=Math.max(1,Math.min(8,require('node:os').availableParallelism()-2))){
 const threads=[],r=new Runner(()=>{const t=new Worker(path.join(__dirname,'node-worker.js')),o={postMessage:m=>t.postMessage(m),onmessage:null,onerror:null,terminate:()=>t.terminate()};t.on('message',data=>o.onmessage?.({data}));t.on('error',e=>o.onerror?.(e));threads.push(t);return o},size);
 r.close=()=>Promise.all(threads.map(t=>t.terminate()));return r;
}
module.exports={pool};
