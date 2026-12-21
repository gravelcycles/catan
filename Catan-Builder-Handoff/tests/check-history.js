'use strict';
// A non-interactive check for files already available to the user. No network access.
const fs=require('node:fs'),R=require('../src/replay'),S=require('../src/space');
const files=process.argv.slice(2);
if(!files.length){console.error('Supply one or more local v0 JSON files.');process.exitCode=1}
for(const [i,file] of files.entries()){
 try{
  if(fs.statSync(file).size>R.MAX)throw Error('File exceeds 8 MiB');
  const g=R.read(fs.readFileSync(file,'utf8'));
  let roads=0,roadErrors=0,available=0;
  for(const frame of g.frames){
   for(const [j,profile] of S.profile(frame).entries()){
    roads++;if(profile.longest!==frame.seats[j].roadLength)roadErrors++;
   }
   if(!frame.final&&frame.seats.every(p=>p.hand&&p.dev)&&S.deck(frame))available++;
  }
  console.log(JSON.stringify({input:i+1,rolls:g.rolls.length,frames:g.frames.length,
   winnerRecorded:g.win>=0,openingPips:g.frames[0].seats.map(s=>s.rate),
   finalPips:g.frames.at(-1).seats.map(s=>s.rate),roadChecks:roads,roadErrors,
   checkpointsWithHands:available,unexplained:g.payoutProblems.length,shortageEntries:g.shortages.length,
   warnings:g.warnings}));
  if(roadErrors||g.payoutProblems.length)process.exitCode=1;
 }catch(e){console.error(JSON.stringify({input:i+1,error:e.code||e.message}));process.exitCode=1}
}
