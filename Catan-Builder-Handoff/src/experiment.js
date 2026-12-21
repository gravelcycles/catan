'use strict';
// Replicate the worked comparison. Anytime two scenarios share a seed,
// trial j has the same dice and trade-opportunity uniforms in both.
const m=require('./model'),config=require('./example.json');
config.rolls=60;config.trials=Number(process.argv[2]||30000);
const round=x=>+x.toFixed(3);
function row(out,i=0){
 const r=out.results[i],s=m.summary(out,60)[i];
 return {seat:s.name,plan:r.p.plan,trialCount:out.N,initial:s.initial,final:r.p.stages.at(-1).total,
 median5:s.medianFive<0?">60":s.medianFive,p5:round(s.reached),first:round(s.first),cards:round(s.expected),
 averagePips:round(s.pips),meanTrades:round(s.trades)};
}
for(const [discard,trade] of [[true,0],[true,.25],[false,0],[false,.25]]){
 config.discards=discard;config.trade=trade;
 config.players[0].plan='12A';const a=m.run(config);
 config.players[0].plan='A12';const b=m.run(config);
 const d=m.paired(a.results[0].earned,b.results[0].earned);
 console.log('Discards',discard,'trade opportunity',trade,'paired mean gain through roll 60',round(d.mean),'MC SE',round(d.se));
 console.table([row(a),row(b),row(a,1),row(a,2),row(a,3)]);
}
