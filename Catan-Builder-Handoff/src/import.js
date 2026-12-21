'use strict';
// node src/import.js game.json [0-based checkpoint] [--recorded]
const fs=require('node:fs'),R=require('./replay'),S=require('./space'),M=require('./model');
try{
 const file=process.argv[2];if(!file||fs.statSync(file).size>R.MAX)throw new Error('Supply a local JSON file up to 8 MiB.');
 const game=R.read(fs.readFileSync(file,'utf8')),args=process.argv.slice(3);
 if(args.includes('--audit')){
  for(const w of game.warnings)console.error(w);
  process.stdout.write(R.csv(game));return;
 }
 const n=Number(args.find(x=>x!=='--recorded')||0);
 if(!Number.isInteger(n)||n<0||n>=game.rolls.length)throw new Error('Choose a pre-roll checkpoint from 0 to '+(game.rolls.length-1)+'.');
 const handMode=process.argv.includes('--recorded')?'recorded':'empty';
 const cfg=S.forecast(game.frames[n],handMode);M.prepare(cfg);
 console.error('Rolls:',game.rolls.length,'| before roll',n+1,'| hand mode:',handMode,'| unaccounted payouts:',game.payoutProblems.length);
 for(const w of game.warnings)console.error(w);
 process.stdout.write(JSON.stringify(cfg,null,2)+'\n');
}catch(e){console.error(e.message);process.exitCode=1}

