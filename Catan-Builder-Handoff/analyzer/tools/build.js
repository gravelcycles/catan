/* Bundles the engine, worker and interface into one offline HTML file. No dependencies. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),root=path.join(__dirname,'../..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
function bundle(entry){
 const seen=new Map();(function visit(f){if(seen.has(f))return;const src=read(f),deps={};seen.set(f,null);
  if(f.endsWith('.json')){seen.set(f,'module.exports='+JSON.stringify(JSON.parse(src)));return}
  for(const m of src.matchAll(/require\('(\.[^']+)'\)/g)){let d=path.posix.normalize(path.posix.join(path.posix.dirname(f),m[1]));if(!/\.(js|json)$/.test(d))d+='.js';deps[m[1]]=d;visit(d)}
  seen.set(f,src.replace(/require\('(\.[^']+)'\)/g,(_,d)=>`require('${deps[d]}')`))})(entry);
 return '(()=>{const D={'+[...seen].map(([k,v])=>`${JSON.stringify(k)}:(module,exports,require)=>{${v}\n}`).join(',\n')+`};const C={};function R(k){if(!C[k]){const m=C[k]={exports:{}};D[k](m,m.exports,R)}return C[k].exports}return R(${JSON.stringify(entry)})})()`;
}
const safe=s=>s.replace(/<\/(script)/gi,'<\\/$1').replace(/<!--/g,'<\\!--');
const worker=bundle('analyzer/ui/worker.js'),app=bundle('analyzer/ui/app.js');
const html=read('analyzer/ui/index.html').replace('/*STYLE*/',()=>read('analyzer/ui/style.css')).replace('/*BUNDLE*/',()=>safe('const WORKER_SOURCE='+JSON.stringify(worker)+';\n'+app+';'));
const out=process.argv[2]||path.join(root,'Catan-Analyzer.html');fs.writeFileSync(out,html);console.log(path.basename(out),(html.length/1024).toFixed(0)+' KiB');
