/* Held-out scoring of first-place forecasts. Snapshots are grouped by game and each game has equal weight in a class. */
'use strict';
const M=require('../../src/model'),X=require('./rules'),E=require('./economy'),Z=require('./sim'),B=require('./belief'),{Timeline,viewFor}=require('./replay'),{randomAt,STREAM}=require('./rng');
const {sum}=X;
const CLASSES=['placement','early','middle','late'];
// Snapshot boundaries: before roll 1, then after a quarter, a half and 80% of the game's rolls.
const snapshots=t=>[0,.25,.5,.8].map(f=>t.checkpoint(Math.floor(f*t.rollAt.length)));
function features(w,hands){return [0,1,2,3].map(i=>{const p=w.p[i],c=E.capacity(p.pip,p.k,E.GOALS.expansion).star+E.capacity(p.pip,p.k,E.GOALS['city + 2 dev']).star;return {equal:0,points:X.publicPoints(w,i),pips:p.total/10,star:c/20,speed:-E.eta(hands[i],[2,2,1,1,0].map((v,r)=>v+[0,0,0,2,3][r]*Math.max(0,5-X.built(w,i)-1)),p.pip,p.k,200)/20}})}
const PREDICTORS={'Equal shares':[],'Visible points':['points'],'Gross pips':['pips'],'Points and pips':['points','pips'],'Speed to five':['speed'],'Production*':['star']};
const soft=v=>{const m=Math.max(...v),e=v.map(x=>Math.exp(x-m)),s=e.reduce((a,b)=>a+b);return e.map(x=>x/s)};
const share=(f,keys,b)=>soft(f.map(x=>keys.reduce((s,k,j)=>s+b[j]*x[k],0)));
// Plain gradient fit of the baseline weights. Uses fitting games only.
function fit(rows,keys){const b=keys.map(()=>.3);for(let it=0;it<400;it++){const g=keys.map(()=>0);for(const r of rows){const p=share(r.f,keys,b);keys.forEach((k,j)=>{for(let i=0;i<4;i++)g[j]+=((i===r.win?1:0)-p[i])*r.f[i][k]})}keys.forEach((_,j)=>b[j]+=.6*g[j]/rows.length)}return b}
/* Score one game from the view of whichever seat is active at each snapshot. The model gets that seat's redacted view,
   and the baselines get public facts plus its average belief about each hand. No recorded hidden card is read. */
function score(game,{trials=120,seed=9001}={}){const t=new Timeline(game),end=t.at(t.length);if(end.winner<0)return null;
 return snapshots(t).map((n,c)=>{const seat=t.at(n).act,b=B.playerBase(viewFor(game,seat,n)),r=Z.run(b,{trials,seed,horizonRolls:200,knowledge:'player',observer:seat}).branches[0];
  return {c,win:end.winner,f:features(b.world,b.belief.seats.map(s=>s.mean)),model:r.seats.map(s=>(s.win*trials+.5)/(trials+2)).map(v=>v+(r.unresolved*trials)/(trials+2)/4),unresolved:r.unresolved}})}
const metrics=(rows)=>{const n=rows.length;let b=0,l=0,a=0;for(const {p,win} of rows){b+=p.reduce((s,v,i)=>s+(v-(i===win?1:0))**2,0);l-=Math.log(Math.max(p[win],1e-6));a+=p.indexOf(Math.max(...p))===win?1:0}return {n,brier:b/n,log:l/n,accuracy:a/n}};
function boot(rows,ref,seed,B=400){const n=rows.length,d=[],b=[];for(let r=0;r<B;r++){let x=0,y=0;for(let j=0;j<n;j++){const k=Math.floor(randomAt(seed,STREAM.boot,r,j)*n);x+=rows[k];y+=ref[k]}b.push(x/n);d.push((x-y)/n)}const q=v=>{v.sort((a,b)=>a-b);return [v[Math.floor(B*.025)],v[Math.floor(B*.975)]]};return {ci:q(b),gap:q(d)}}
const brier1=(p,win)=>p.reduce((s,v,i)=>s+(v-(i===win?1:0))**2,0);
// fitGames and testGames are arrays of score() results. They must not share a game.
function report(fitGames,testGames,seed=5){
 const out=CLASSES.map((name,c)=>{const F=fitGames.map(g=>g[c]),T=testGames.map(g=>g[c]),rows={};
  for(const [k,keys] of Object.entries(PREDICTORS)){const b=fit(F,keys);rows[k]=T.map(r=>({p:share(r.f,keys,b),win:r.win}))}rows['Full model']=T.map(r=>({p:r.model,win:r.win}));
  const ref=rows['Points and pips'].map(r=>brier1(r.p,r.win));return {name,games:T.length,unresolved:T.reduce((s,r)=>s+r.unresolved,0)/T.length,rows:Object.entries(rows).map(([k,v])=>({name:k,...metrics(v),...boot(v.map(r=>brier1(r.p,r.win)),ref,seed)}))}});
 const bands=Array.from({length:8},()=>({n:0,p:0,w:0}));for(const g of testGames)for(const r of g)r.model.forEach((p,i)=>{const k=Math.min(7,Math.floor(p*8));bands[k].n++;bands[k].p+=p;bands[k].w+=r.win===i?1:0});
 return {classes:out,bands:bands.map((b,i)=>({lo:i/8,hi:(i+1)/8,n:b.n,predicted:b.n?b.p/b.n:null,observed:b.n?b.w/b.n:null}))};
}
module.exports={CLASSES,PREDICTORS,snapshots,features,score,report,metrics,fit};
