'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const json=f=>JSON.stringify(JSON.parse(read(f))).replace(/</g,'\\u003c');
const doc=read('report.html')
 .replace('/*STYLE*/',()=>read('report.css')+'\n'+read('review.css'))
 .replace('<!--REVIEW-->',()=>read('review.html'))
 .replace('/*MODEL*/',()=>['model.js','replay.js','space.js','race.js'].map(read).join('\n'))
 .replace('/*CONFIG*/',()=>json('example.json'))
 .replace('/*REPORT*/',()=>read('report.js')+'\nconst reviewExample='+json('../fixtures/illustrative-history.json')+';\n'+read('review.js'));
fs.writeFileSync(process.argv[2]||'Catan-Replay-Lab.html',doc);
