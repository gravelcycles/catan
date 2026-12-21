'use strict';
const fs=require('node:fs'),m=require('./model');
const config=JSON.parse(fs.readFileSync(process.argv[2]||__dirname+'/example.json','utf8'));
if(process.argv[3])config.trials=Number(process.argv[3]);
const out=m.run(config);
for(const message of out.warnings)console.error(message);
console.log('Trials',out.N,' • rolls',out.H,' • seed',config.seed,' • -1 means the quantile was not reached.');
console.table(m.summary(out).map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,typeof v==='number'?+v.toFixed(4):v]))));
console.table(out.results.map(r=>Object.fromEntries([['seat',r.p.name],...Object.entries(m.recipes).map(([g,c])=>[g+' per 36 at horizon',m.quality(r,out.H,out.N,c).q.toFixed(2)])])));
if(process.argv[4]){
 const log=m.audit(config,fs.readFileSync(process.argv[4],'utf8'));
 console.table(log.rows.map(row=>({name:row.name,rolls:log.n,gross:row.got,benchmark:row.expected,difference:row.got-row.expected})));
}
