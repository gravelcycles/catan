/* Seeded, legal random base boards for tests, tuning and synthetic evaluation. */
'use strict';
const M=require('../../src/model'),{randomAt,STREAM}=require('./rng');
const LAND='-LLLLBBBSSSSWWWWOOO',NUM=[2,3,3,4,4,5,5,6,6,8,8,9,9,10,10,11,11,12],PORTS='3333LBSWO';
function randomBoard(seed){
 let n=0;const u=()=>randomAt(seed,STREAM.setup,n++),mix=a=>{a=[...a];for(let j=a.length-1;j>0;j--){const k=Math.floor(u()*(j+1));[a[j],a[k]]=[a[k],a[j]]}return a};
 for(;;){
  const land=mix(LAND),num=mix(NUM);let k=0;const t=land.map(r=>r==='-'?'-':num[k++]+r);
  const hot=t.map(x=>/^[68]\D/.test(x)),h=M.map.hexes,bad=h.some((a,i)=>hot[i]&&h.some((b,j)=>j>i&&hot[j]&&a.corners.filter(c=>b.corners.includes(c)).length===2));
  if(!bad)return {tiles:t.join(' '),ports:mix(PORTS).join(' '),portPairs:M.map.pairs};
 }
}
module.exports={randomBoard};
