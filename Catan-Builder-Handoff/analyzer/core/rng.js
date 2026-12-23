/* Stateless keyed randomness. Every draw is addressed by (seed, stream, key...), so adding a
   trade, a card or a branch can never shift the dice. RNG_VERSION changes if this file's output does. */
'use strict';
const RNG_VERSION=1;
const STREAM={dice:1,deck:2,steal:3,trade:4,world:5,policy:6,search:7,boot:8,setup:9,trial:10};
function round(h,k){
 k=Math.imul(k,0xcc9e2d51);k=(k<<15)|(k>>>17);k=Math.imul(k,0x1b873593);
 h^=k;h=(h<<13)|(h>>>19);return (Math.imul(h,5)+0xe6546b64)|0;
}
function finish(h){
 h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h^=h>>>16;return h>>>0;
}
// Uniform in [0,1).
function randomAt(seed,stream,a=0,b=0,c=0,d=0){
 return finish(round(round(round(round(round(seed|0,stream|0),a|0),b|0),c|0),d|0))/4294967296;
}
const die36=u=>{const v=Math.floor(36*u),x=Math.floor(v/6)+1,y=v%6+1;return [x,y]};
// A chance source for one trial. Dice are keyed by table roll, theft by seat, turn and ordinal.
function chance(seed,trial){
 return {
  dice:roll=>die36(randomAt(seed,STREAM.dice,trial,roll)),
  steal:(seat,turn,ord)=>randomAt(seed,STREAM.steal,trial,seat,turn,ord),
  trade:turn=>randomAt(seed,STREAM.trade,trial,turn),
  policy:(seat,turn,ord)=>randomAt(seed,STREAM.policy,trial,seat,turn,ord),
  world:n=>randomAt(seed,STREAM.world,trial,n),
  shuffle(list){
   const a=list.slice();
   for(let j=a.length-1;j>0;j--){const k=Math.floor(randomAt(seed,STREAM.deck,trial,j)*(j+1));const t=a[j];a[j]=a[k];a[k]=t}
   return a;
  }
 };
}
module.exports={RNG_VERSION,STREAM,randomAt,chance,die36};
