#!/usr/bin/env node
/* Local engine without a browser. JSON goes to stdout, notes to stderr. Run with no arguments for help. */
'use strict';
const fs=require('node:fs'),Pj=require('./core/project'),{Timeline}=require('./core/replay'),L=require('./core/ledger'),D=require('./core/decide'),Z=require('./core/sim');
const HELP=`usage: node analyzer/cli.js <command> <file> [options]
  inspect  file                     what the file is and what it supports
  events   file                     numbered events
  audit    file                     per-roll dice ledger as CSV
  position file --event N           canonical position before event N
  project  file                     normalized project
  choices  file --event N           recorded choice and legal alternatives
  compare  file --event N           recorded choice against alternatives
           [--trials 1000] [--horizon 100] [--seed 137] [--trade 0.1] [--robber moving|static|none|leader]
           [--hindsight] [--pick 0,3,5] [--search]
  report   file --event N ...       redacted report of the same comparison
Player view is the default. Choice numbers for --pick come from "choices".`;
const [cmd,file,...rest]=process.argv.slice(2),opt=(k,d)=>{const i=rest.indexOf('--'+k);return i<0?d:rest[i+1]},has=k=>rest.includes('--'+k),print=v=>process.stdout.write((typeof v==='string'?v:JSON.stringify(v,null,2))+'\n');
(async()=>{
 if(!cmd||!file){console.error(HELP);process.exitCode=cmd?1:0;return}
 if(fs.statSync(file).size>Pj.MAX)throw new Error('Choose a file up to 8 MiB.');const text=fs.readFileSync(file,'utf8');
 if(cmd==='inspect'){const {value,...s}=Pj.inspect(text);if(s.supported){const p=Pj.open(text);Object.assign(s,{events:p.events.length,rolls:new Timeline(Pj.game(p)).rollAt.length,winner:p.win<0?null:p.win+1,synthetic:p.synthetic,diagnostics:p.diagnostics})}return print(s)}
 const p=Pj.open(text),g=Pj.game(p),t=new Timeline(g);for(const d of p.diagnostics)if(d.severity!=='info')console.error(d.severity+': '+d.message);
 if(cmd==='events')return g.events.forEach((e,n)=>console.log([n,'roll '+e.roll,e.actor==null?'':'seat '+(e.actor+1),e.kind,JSON.stringify(e.pub),e.prov].join('\t')));
 if(cmd==='audit')return process.stdout.write(L.csv(L.build(t)));if(cmd==='project')return print(Pj.save(p));
 const n=Number(opt('event',0));if(cmd==='position')return print(Pj.toPosition(t.at(n),{order:g.order}));
 if(!['choices','compare','report'].includes(cmd))throw new Error('Unknown command '+cmd+'.');
 const h=D.historical(g,n),knowledge=has('hindsight')?'hindsight':'player',seat=h?h.actor:t.at(n).act,b=D.base(g,n,seat,knowledge),alts=D.alternatives({seat,world:b.world});
 if(cmd==='choices')return print({event:n,seat:seat+1,recorded:h&&{label:h.label,actions:h.actions},alternatives:alts.map((a,i)=>({pick:i,label:a.label,type:a.type}))});
 const {pool}=require('./core/node-pool'),r=pool();try{
  const man={observer:seat,knowledge,cursor:{event:n},trials:Number(opt('trials',1000)),horizonRolls:Number(opt('horizon',100)),seed:Number(opt('seed',137)),tradeOpportunity:Number(opt('trade',0)),robber:opt('robber','moving'),baseline:h?{type:'action',actions:h.actions,label:h.label}:{type:'policy'}};
  let list=opt('pick')?opt('pick').split(',').map(i=>alts[+i]).filter(Boolean):D.without(alts,h?.actions).slice(0,has('search')?24:4);if(has('search'))list=D.shortlist(b,man,list);
  const out=await r.start('sim',b,{...man,alternatives:list}).promise;if(cmd==='report')return print(Pj.redacted(p,[out],n));
  console.error((knowledge==='hindsight'?'HINDSIGHT':'Player view')+', seat '+(seat+1)+', '+out.manifest.trials+' trials. Conditional on the policies, not a validated prediction.');
  console.table(out.branches.map((x,i)=>{const s=x.seats[seat],d=x.delta?.win;return {choice:(i?'':'recorded: ')+x.label,first:s.win==null?'illegal: '+x.why:(100*s.win).toFixed(1)+'%',change:d&&d.mean!=null?(d.mean>=0?'+':'')+(100*d.mean).toFixed(1)+' ± '+(196*d.se).toFixed(1)+' pp':'',toFive:s.hitQ[1].value??'beyond '+out.manifest.horizonRolls,gross:s.expectedGross?.toFixed(1),unresolved:x.unresolved?.toFixed(3)}}));
 }finally{await r.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
