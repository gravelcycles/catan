/* Plain sentences built only from the measured differences of one run. */
'use strict';
const n1=v=>(Math.abs(v)<10?Math.abs(v).toFixed(1):Math.abs(v).toFixed(0)),s=(v,w)=>n1(v)+' '+w+'s';
const SAY={
 exposure:(v,H)=>'The dice are expected to pay '+s(v,v>0?'more card':'fewer card')+' by roll '+H+'.',
 city:v=>'The first city arrives '+s(v,'roll')+(v>0?' sooner':' later')+' on average.',site:v=>'The next settlement arrives '+s(v,'roll')+(v>0?' sooner':' later')+' on average.',port:v=>'Better bank rates arrive '+s(v,'roll')+(v>0?' sooner':' later')+' on average.',
 bank:v=>'Bank exchanges cost '+s(v,v>0?'fewer card':'more card')+'.',lost:v=>'Sevens cost '+s(v,v>0?'fewer card':'more card')+' in discards.',blocked:v=>'The robber blocks '+s(v,v>0?'fewer card':'more card')+'.',stolen:v=>'Theft nets '+s(v,v>0?'more card':'fewer card')+'.',
 trades:v=>'It completes '+s(v,v>0?'more player trade':'fewer player trade')+'.',cards:v=>'It buys '+s(v,v>0?'more development card':'fewer development card')+'.',road:v=>'Longest road is held at the end '+n1(v)+' points '+(v>0?'more':'less')+' often.',army:v=>'Largest army is held at the end '+n1(v)+' points '+(v>0?'more':'less')+' often.',
 vp:v=>'It ends with '+n1(v)+(v>0?' more':' fewer')+' hidden victory points.',final:v=>'Production ends '+n1(v)+' pips '+(v>0?'higher':'lower')+'.'};
// An item marked against runs the other way from the result, and the sentence says so.
const sentences=(why,H)=>(why||[]).map(d=>{const t=SAY[d.key](d.mean,H);return d.against?'Pulling the other way: '+t[0].toLowerCase()+t.slice(1):t}).filter(t=>!/ 0\.0 /.test(t));
function conclusion(d,key='win'){const x=d[key];if(!x||x.mean==null)return 'No comparable runs.';if(x.se===0&&x.mean===0)return 'Identical outcomes in every paired run.';const pp=100*x.mean,m=196*x.se;return Math.abs(pp)<=m?'No clear difference: '+(pp>=0?'+':'−')+Math.abs(pp).toFixed(1)+' ± '+m.toFixed(1)+' points.':(pp>0?'Ahead of':'Behind')+' the recorded choice by '+Math.abs(pp).toFixed(1)+' ± '+m.toFixed(1)+' points.'}
module.exports={sentences,conclusion};
