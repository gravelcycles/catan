'use strict';
const $=id=>document.getElementById(id), m=Model,colors=['#c54d32','#2765bc','#118161','#8e51a6'],resources=['#acd5c1','#edb29e','#cddf9f','#f3d683','#c1ccdc'];
const clone=x=>JSON.parse(JSON.stringify(x));
const safe=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
let state=clone(example),out=null,trialAlt=null,historyData=null,metric='reached',current=60,active='forecast',mapData,locSelected=10,busy=false;
const fmt=(x,n=1)=>Number(x).toFixed(n),percent=(x,d=0)=>fmt(100*x,d)+'%',signed=(x,n=1)=>(x>0?'+':'')+fmt(x,n);
const seat=i=>`<span class="marker"><i class="mark m${i}" style="--c:${colors[i]}"></i>${safe(state.players[i].name)}</span>`;
const tagList=()=>state.players.map((_,i)=>seat(i)).join('');
const getQuant=(series,p=.5)=>{const q=m.quantile(series,p);return q<0?'&gt;100':q};
function table(head,rows,responsive=false){
 return `<div class="tbl"><table class="${responsive?'responsive':''}"><thead><tr>${head.map(h=>'<th scope="col">'+h+'</th>').join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map((v,j)=>`<td data-key="${safe(head[j].replace(/<br\s*\/?>/g,' '))}">${v}</td>`).join('')+'</tr>').join('')}</tbody></table></div>`;
}
const meaning={reached:['Chance of reaching five','% of trials'],cards:['Expected gross cards','Cards earned'],pips:['Production after building','Pips'],vp:['Building points','Mean points'],settle:['New settlement built','% of trials'],city:['New city built','% of trials'],port:['Port available','% of trials'],dev:['Development card bought','% of trials'],finish:['Plan complete','% of trials']};
const isChance=()=>!['cards','pips','vp'].includes(metric);
function plot(id,series,horizon,label,cursor,probability){
 const el=$(id),w=Math.floor(el.clientWidth);if(w<80)return;
 const h=w<420?228:250,L=probability?40:32,R=15,B=32,T=27,W=w-L-R,H=h-B-T;
 let lo=0,hi=0;
 for(const arr of series)for(const y of arr){lo=Math.min(lo,y);hi=Math.max(hi,y)}
 const step=probability?.25:Math.max(1,Math.ceil((hi-lo)/4/(hi-lo>45?5:1))*(hi-lo>45?5:1));
 const bot=probability?0:Math.floor(lo/step)*step,top=probability?1:Math.max(bot+step,Math.ceil(hi/step)*step);
 const x=t=>+(L+W*t/horizon).toFixed(2),y=v=>+(T+H*(top-v)/(top-bot)).toFixed(2);
 let svg=`<svg role="img" aria-label="${safe(label)} over ${horizon} table rolls. Exact values are provided in the tables." width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-size="12" fill="#536963"><text x="0" y="12">${safe(label)}</text>`;
 for(let v=bot;v<=top+1e-8;v+=step){
  svg+=`<path stroke="${v===0?'#99ada6':'#dee6df'}" stroke-width="1" d="M${L} ${y(v)}H${w-R}"/><text x="${L-7}" y="${y(v)+4}" text-anchor="end">${probability?percent(v):+v.toFixed(2)}</text>`;
 }
 const intervals=Math.min(horizon,w<400?4:5);
 for(let i=0;i<=intervals;i++){
  const t=Math.round(i*horizon/intervals);
  svg+=`<text x="${x(t)}" y="${h-12}" text-anchor="middle">${t}</text>`;
 }
 svg+=`<text x="${w-R}" text-anchor="end" y="12">Table rolls</text>`;
 if(cursor!==null)svg+=`<path stroke="#68857e" stroke-dasharray="4 3" d="M${x(cursor)} ${T}V${h-B}"/>`;
 series.forEach((s,i)=>{
  let d='M'+x(0)+' '+y(s[0]);
  for(let t=1;t<=horizon;t++)d+=(probability?'H'+x(t)+'V':'L'+x(t)+' ')+y(s[t]);
  svg+=`<path stroke="${colors[i]}" stroke-linejoin="round" fill="none" stroke-width="2.4" d="${d}"/>`;
 });
 if(cursor!==null)series.forEach((s,i)=>{svg+=`<circle cx="${x(cursor)}" cy="${y(s[cursor])}" r="4.3" stroke="white" stroke-width="1.5" fill="${colors[i]}"/>`});
 el.innerHTML=svg+'</svg>';el.dataset.left=L;el.dataset.width=W;
}
function chart(){
 if(!out||active!=='forecast')return;
 $('chartHead').textContent=meaning[metric][0];
 const rs=out.results;
 $('legend').innerHTML=rs.map((r,i)=>{
  const v=r[metric][current];return `<span>${seat(i)} <b>${isChance()?percent(v):fmt(v)}</b></span>`;
 }).join('');
 plot('graph',rs.map(r=>r[metric]),out.H,meaning[metric][1],current,isChance());
}
function updateRoll(t){
 current=Math.max(0,Math.min(100,t));$('roll').value=current;$('rollNumber').textContent=current;
 $('snapTitle').textContent=current===0?'Starting position':'After '+current+' roll'+(current===1?'':'s');
 $('phase').options[1].textContent='Forecast at roll '+current;
 if(!out)return;
 const s=m.summary(out,current),best=key=>Math.max(...s.map(x=>x[key])),winners=key=>s.filter(x=>x[key]===best(key)).map(x=>x.name).join(' & ');
 const open=out.players.some(p=>p.stages[0].points>=5);
 const stat=(x,k,v)=>x[k]===best(k)&&x[k]>0?'<span class="best">'+v+'</span>':v;
 $('snap').innerHTML=table(['Seat','Pips','Gross<br>cards','At five','First to<br>five'],s.map((x,i)=>[seat(i),stat(x,'pips',fmt(x.pips)),stat(x,'expected',fmt(x.expected)),stat(x,'reached',percent(x.reached,1)),open?'—':stat(x,'first',percent(x.first,1))]));
 const noOne=Math.max(0,1-s.reduce((a,x)=>a+x.first,0));
 $('description').textContent=open?'A seat already has five building points. The race column is disabled.':'In '+percent(noOne,1)+' of trials, no one has reached five yet. Pips are the expected rate after this roll. Gross cards count dice payouts before spending or discards and exclude the starting hand.';
 $('takeaway').textContent=current===0?('The largest opening income belongs to '+winners('initial')+' at '+fmt(best('initial')/36,2)+' cards per roll.'):
  (best('first')>0?winners('first')+' reaches five first most often. ':'')+winners('expected')+' has the highest expected gross income through roll '+current+', at '+fmt(best('expected'))+' cards.';
 chart();if(trialAlt)displayComparison();renderSweep();
}
function timing(){
 const rows=out.results.map((r,i)=>{
  const f=r.p.stages.find(f=>f.points>=5),g=(key,possible)=>possible?getQuant(r[key]):'—';
  return [seat(i),r.p.plan||'Hold',r.pips[0],g('settle',/[AB]/.test(r.p.plan)),g('city',/[1-9]/.test(r.p.plan)),g('port',r.p.stages.some(f=>f.k.some(v=>v<4))),g('third',r.p.stages.at(-1).points>=3),g('fourth',r.p.stages.at(-1).points>=4),f?`<b>${getQuant(r.reached)}</b> <small>${getQuant(r.reached,.1)} – ${getQuant(r.reached,.9)}</small>`:'—',f?f.total:'—'];
 });
 $('timeTable').innerHTML=table(['Seat','Plan','Start pips','Next site','Next city','Port','3 points','4 points','5 points','Pips at five'],rows,true);
}
function displayComparison(){
 const {comparison,i}=trialAlt,a=out.results[i],b=comparison.results[i],t=current;
 const row=(s,label)=>[label,s.p.plan||'Hold',s.p.stages.at(-1).total,fmt(s.cards[t]),percent(s.reached[t],1),percent(s.first[t],1),getQuant(s.reached),fmt(s.trades[t],2)];
 const diff=b.cards[t]-a.cards[t],dp=b.reached[t]-a.reached[t],paired=m.paired(b.earned,a.earned);
 let extra=`In the 100-roll forecast the paired difference is ${signed(paired.mean)} cards (Monte Carlo standard error ${fmt(paired.se,2)}).`;
 if(a.p.stages[0].points>=5||out.results.some(x=>x.p.stages[0].points>=5))extra='A seat already started at five or more. The first-to-five race is unavailable.';
 $('compResult').innerHTML=table(['At roll '+t,'Plan','Final pips','Gross cards','At five','First to five','Median to five','Swaps'],[row(a,'Applied'),row(b,'Alternative'+(trialAlt.off?' • no ports':''))],true)+
  `<p class="insight">${seat(i)} &nbsp; The alternative changes expected gross income by <b>${signed(diff)} cards</b> and the chance of reaching five by <b>${signed(dp*100)} percentage points</b> through roll ${t}.</p><p class="quiet">${extra} The alternative is a separate forecast. Edit the seat’s plan to make it the baseline.</p>`;
}
function compare(){
 const i=+$('who').value,conf=clone(state);conf.players[i].plan=$('alt').value;conf.players[i].disablePorts=$('noPort').checked;
 trialAlt={comparison:m.run(conf),i,off:conf.players[i].disablePorts};
 displayComparison();
}
function change(fn,onError){
 if(busy)return;busy=true;$('status').textContent='Calculating…';document.querySelectorAll('button,select,input,textarea').forEach(b=>b.disabled=true);
 setTimeout(()=>{try{fn()}catch(e){if(onError)onError(e);else warn(e.message)}finally{
  busy=false;document.querySelectorAll('button,select,input,textarea').forEach(b=>b.disabled=false);statusLine();
 }},35);
}
function warn(msg){$('warning').textContent=msg;$('warning').hidden=!msg}
function statusLine(){$('status').textContent=out?`${out.N.toLocaleString('en-US')} trials  ·  100 rolls  ·  Seed ${state.seed}`:'Check inputs'}
function apply(conf,reset=false){
 const newOut=m.run(conf);
 out=newOut;state=clone(conf);trialAlt=null;historyData=null;
 $('compResult').innerHTML='';$('auditHist').hidden=true;$('auditTable').textContent='Enter the rolls from a game to see the running card difference.';$('probes').innerHTML='';
 warn(out.warnings.join(' '));
 if(reset){fillControls();fillEditor();$('who').value='0';$('alt').value=out.players[0].plan==='12A'?'A12':out.players[0].plan;$('noPort').checked=false}
 resetSweep();updateRoll(current);timing();renderQuality();
 $('logNames').textContent=out.players.map(p=>p.name+' ('+(p.plan||'hold')+')').join('  ·  ');
 if(active==='edit')drawMap(m.board(state),state.players);
 statusLine();
}
function fillControls(){
 const options=state.players.map((p,i)=>`<option value="${i}">${safe(p.name)}</option>`).join('');
 $('first').innerHTML=options;$('who').innerHTML=options;
 for(const k of ['first','trade','trials'])$(k).value=state[k];
 for(const k of ['protect','discards','usePorts'])$(k).checked=state[k]!==false;
}
function settings(){
 const cfg=clone(state);
 for(const k of ['first','trade','trials'])cfg[k]=+$(k).value;
 for(const k of ['protect','discards','usePorts'])cfg[k]=$(k).checked;
 change(()=>apply(cfg));
}
function go(name){
 active=name;document.querySelectorAll('.view').forEach(el=>el.hidden=el.id!==name);
 document.querySelectorAll('nav button').forEach(b=>{if(b.dataset.go===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 $('settings').hidden=!['forecast','mix'].includes(active);
 $('upstream').hidden=!state.importLabel||!['forecast','edit','mix'].includes(active);
 $('upstream').textContent=state.importLabel||'';
 if(name==='review'&&typeof renderReview==='function')renderReview();
 if(name==='forecast')chart();if(name==='mix')renderQuality();if(name==='audit')auditChart();
}
function renderQuality(){
 if(!out)return;
 const g=$('goal').value,phase=$('phase').value;
 const c=g==='custom'?m.names.map((_,i)=>+$('c'+i).value):m.recipes[g];
 $('custom').hidden=g!=='custom';
 if(!c.every(x=>Number.isInteger(x)&&x>=0&&x<=99)||!m.sum(c)){$('recipe').textContent='Use whole card counts from 0 to 99 and at least one card.';$('quality').innerHTML='';return}
 $('recipe').textContent=c.map((x,i)=>x?x+' '+m.names[i].toLowerCase():'').filter(Boolean).join('  +  ')+'  ·  '+m.sum(c)+' cards per purchase';
 const q=(r,cost)=>{
  if(phase==='at'){
   const v=m.quality(r,current,out.N,cost);
   v.hit=r.counts.reduce((x,k,i)=>x+k[current]*r.p.stages[i].hit/out.N,0);return v;
  }
  const f=phase==='initial'?r.p.stages[0]:r.p.stages.at(-1),v=m.throughput(f.p,f.k,cost);
  return {star:v*m.sum(cost),q:v,bank:m.throughput(f.p,[4,4,4,4,4],cost),p:f.p,gross:f.total,hit:f.hit};
 };
 const values=out.results.map(r=>q(r,c)),max=Math.max(1,...values.map(x=>x.gross));
 $('quality').innerHTML='<div class="rates header"><span>Seat</span><span>Usable / gross</span><span>Pips*</span><span>Buys</span><span>Port gain*</span></div>'+values.map((v,i)=>`<div class="rates">${seat(i)}<div class="track" style="width:${100*v.gross/max}%"><div class="bar" style="--c:${colors[i]};width:${v.gross?100*v.star/v.gross:0}%"></div></div><b>${fmt(v.star)}</b><span>${fmt(v.q,2)}</span><span>${signed((v.q-v.bank)*m.sum(c))}</span></div>`).join('');
 const f=v=>fmt(v,phase==='at'?1:0);
 $('mixTable').innerHTML=table(['Seat','Wood','Brick','Sheep','Wheat','Ore','Hit'],values.map((v,i)=>[seat(i),...v.p.map(f),percent(v.hit)]));
 $('recipeTable').innerHTML=table(['Seat','Road','Road +<br>site','City','Dev'],out.results.map((r,i)=>[seat(i),...['road','expand','city','dev'].map(g=>fmt(q(r,m.recipes[g]).q,2))]));
}
function probes(){
 const cfg={...state,trade:0,trials:Math.min(5000,state.trials)};
 const results=['road','expand','city','dev'].map(key=>m.run(cfg,key).results);
 $('probes').innerHTML=table(['Seat','Road','Road + site','City','Dev'],state.players.map((p,i)=>[seat(i),...results.map(rs=>{
   const dist=rs[i].finish;return `<b>${getQuant(dist)}</b><small>${getQuant(dist,.1)} – ${getQuant(dist,.9)}</small>`;
 })]),true)+`<p class="quiet">Median table roll with the 10th to 90th percentiles below. ${cfg.trials.toLocaleString('en-US')} trials per recipe. A road can be paid for before the settlement. Sites and hands come from the current input position, regardless of the rate selector above.</p>`;
}
function fillEditor(){
 const b=m.board(state),t=b.labels;
 $('portCaption').textContent=state.portPairs?'Port pairs in file order · '+b.pairs.map(v=>v.join('–')).join(', '):'Ports in clockwise order, starting at nodes 2 and 6';
 $('tiles').value=[t.slice(0,3),t.slice(3,7),t.slice(7,12),t.slice(12,16),t.slice(16)].map(x=>x.join(' ')).join('\n');
 $('ports').value=b.ports.join(' ');$('seed').value=state.seed;
 $('seats').innerHTML=state.players.map((p,i)=>{
  const field=(k,name,v,num=false)=>`<label>${name}<input id="p${i}${k}" aria-label="${safe(p.name)} ${name}" value="${safe(v)}" ${num?'type="number" min="0" max="15" step="1"':'spellcheck="false"'}></label>`;
  return `<div class="seat">${seat(i)}${field('s','Occupied sites',p.start)}${field('h','Hand',p.hand)}${field('a','Site A',p.a)}${field('ar','Roads A',p.roads[0],true)}${field('b','Site B',p.b)}${field('br','Roads B',p.roads[1],true)}${field('pl','Plan',p.plan)}<span class="readout" id="read${i}"></span></div>`;
 }).join('');
 for(const id of ['editMsg','previewMsg','importMsg'])$(id).textContent='';
 drawMap(b,state.players);
}
function getEditor(){
 const cfg=clone(state);cfg.tiles=$('tiles').value;cfg.ports=$('ports').value;cfg.seed=+$('seed').value;
 cfg.players=cfg.players.map((p,i)=>{
  const val=k=>$('p'+i+k).value.trim();
  return {name:p.name,start:val('s'),hand:val('h'),a:val('a'),b:val('b'),roads:[+val('ar'),+val('br')],plan:val('pl')};
 });
 return cfg;
}
function infoAt(i){
 locSelected=i;const loc=mapData.locations[i-1];
 const text=loc.items.map(([n,x])=>n+' '+m.names[x].toLowerCase()).join(' · ')||'Desert only';
 const port=loc.port==='-'?'no port':loc.port==='3'?'3:1 port':m.names[m.RES.indexOf(loc.port)]+' 2:1 port';
 $('nodeDetails').textContent=`Node ${i}  ·  ${text}  ·  ${m.sum(loc.items.map(a=>m.pips(a[0])))} pips  ·  ${port}. Adjacent nodes are ${m.map.nodes[i-1].near.join(', ')}.`;
}
function drawMap(b,players){
 mapData=b;
 const nodes=m.map.nodes,numbers={},future={};
 players.forEach((p,i)=>{
  try{
   const sites=p.start.trim().split(/\s+/).map(s=>({...m.location(s.replace(/^\*/,''),b),city:s.startsWith('*')}));
   sites.forEach(s=>{if(s.id)numbers[s.id]=[i,s.city]});
   const f=m.stage(sites,true);
   const desc=sites.map((s,k)=>`${k+1} ${s.city?'city':'site'} · ${s.items.map(a=>a[0]+m.RES[a[1]]).join('/')}${s.port!=='-'?' @'+s.port:''}`).join('     /     ');
   $('read'+i).textContent=f.total+' pips   ·   '+desc;
   for(const a of ['a','b'])if(p.plan.toUpperCase().includes(a.toUpperCase())){
    const site=m.location(p[a],b);if(site.id)future[site.id]=i;
   }
  }catch(e){$('read'+i).textContent=e.message}
 });
 const x=v=>300+v.x*49,y=v=>269+v.y*28.29,xy=v=>x(v)+','+y(v);
 let markup='<svg viewBox="-19 0 638 538" aria-label="Map of intersection IDs with current and planned sites" role="group" text-anchor="middle" font-weight="550" fill="#223630">';
 m.map.hexes.forEach((h,i)=>{
  const c=b.tiles[i],label=c?b.labels[i]:'–',fill=c?resources[c[1]]:'#eceae0';
  markup+=`<polygon points="${h.corners.map(xy).join(' ')}" stroke="#fcfdf9" stroke-width="3" fill="${fill}"/><text x="${x(h)}" y="${y(h)+7}" font-size="21">${label}</text>`;
 });
 b.pairs.forEach(([a,c],i)=>{
  const u=nodes[a-1],v=nodes[c-1],p=b.ports[i];if(p==='-')return;
  const mx=(x(u)+x(v))/2,my=(y(u)+y(v))/2,vx=x(v)-x(u),vy=y(v)-y(u),side=Math.sign((mx-300)*vy-(my-269)*vx),tx=mx+side*vy*.68,ty=my-side*vx*.68;
  markup+=`<line x1="${x(u)}" y1="${y(u)}" x2="${x(v)}" y2="${y(v)}" stroke="#50675c" stroke-width="3"/><text x="${tx}" y="${ty+5}" font-size="18">${p==='3'?'3:1':p+' 2:1'}</text>`;
 });
 for(const n of nodes){
  const v=numbers[n.id],candidate=future[n.id],color=v?colors[v[0]]:candidate!==undefined?colors[candidate]:'#9fac9f';
  markup+=`<g role="button" aria-label="Inspect node ${n.id}" tabindex="0" data-id="${n.id}" transform="translate(${xy(n)})"><circle r="${v?16:15}" stroke="${color}" fill="${v?color:'#fffffc'}" stroke-width="${candidate!==undefined?3:1}"/>${v&&v[1]?'<circle r="13" fill="none" stroke="white" stroke-width="1"/>':''}<text y="6" fill="${v?'white':'#1f3934'}" font-size="19">${n.id}</text><circle r="24" fill="transparent"/></g>`;
 }
 $('board').innerHTML=markup+'</svg>';
 $('key').innerHTML=m.names.map((name,i)=>`<span><i style="background:${resources[i]}"></i>${m.RES[i]} · ${name}</span>`).join('')+'<span>Solid = owned &nbsp; / &nbsp; Ring = planned &nbsp; / &nbsp; White inset = city</span>';
 infoAt(locSelected);
}
function preview(){
 try{const cfg=getEditor();drawMap(m.board(cfg),cfg.players);$('previewMsg').textContent=''}
 catch(e){$('previewMsg').textContent=e.message}
}
function normalizeInput(raw){
 if(!raw||!Array.isArray(raw.players)||raw.players.length!==4)throw new Error('Use an exported four-seat configuration.');
 const conf={players:raw.players.map((p,i)=>({
  name:('Seat '+(i+1)===p.name?p.name:example.players[i].name),start:String(p.start),hand:String(p.hand??'auto'),a:String(p.a??''),b:String(p.b??''),roads:[+p.roads[0],+p.roads[1]],plan:String(p.plan||'')
 })),portPairs:raw.portPairs,tiles:String(raw.tiles),ports:String(raw.ports),trade:+raw.trade,discards:raw.discards!==false,protect:raw.protect!==false,usePorts:raw.usePorts!==false,rolls:100,first:+raw.first,seed:+raw.seed,trials:+raw.trials};
 if(![1000,5000,10000,30000].includes(conf.trials)||![0,.1,.25,.5,1].includes(conf.trade))throw new Error('Use the available trial counts and trade rates in this report.');
 if(typeof raw.importLabel==='string'&&raw.importLabel.startsWith('Imported checkpoint after '))conf.importLabel=raw.importLabel.slice(0,320);
 return conf;
}
function setPosition(cfg){
 m.prepare(cfg);apply(cfg,true);go('forecast');window.scrollTo(0,0);
}
function auditChart(){
 if(!historyData||active!=='audit')return;
 plot('auditGraph',historyData.rows.map(r=>r.trace),historyData.n,'Cards above or below expectation',null,false);
}
function audit(){
 try{
  if($('rollLog').value.length>24000)throw new Error('Use a shorter roll history.');
  const log=m.audit(state,$('rollLog').value);historyData=log;
  $('auditTable').innerHTML=table(['Seat','Rolled','Expected','Gap','Scale σ'],log.rows.map((r,i)=>[seat(i),r.got,fmt(r.expected),'<b>'+signed(r.got-r.expected)+'</b>',fmt(Math.sqrt(r.variance))]))+
   `<p class="insight">${log.n} rolls checked against the buildings in place before each roll. The scale σ shows typical dice variation in cards, using the square root of the summed pre-roll variances.</p>`;
  $('auditHist').hidden=false;$('auditLegend').innerHTML=tagList();
  $('auditRes').innerHTML=table(['Gap',...m.names],log.rows.map((r,i)=>[seat(i),...r.by.map((e,j)=>signed(r.actual[j]-e))]));
  auditChart();
 }catch(e){$('auditTable').textContent=e.message;$('auditHist').hidden=true;historyData=null}
}
let swept=null;
function resetSweep(){
 swept=null;$('orders').innerHTML='';$('sweepBtn').textContent='Test '+state.players[+$('who').value].name+'’s orders';
}
function renderSweep(){
 $('sweepAt').textContent='roll '+current;
 if(!swept)return;
 const {scores,i,n}=swept,t=current,rows=scores.slice().sort((a,b)=>b.first[t]-a.first[t]||b.cards[t]-a.cards[t]);
 const bestCards=Math.max(...rows.map(r=>r.cards[t])),bestFirst=rows[0].first[t];
 const vals=rows.map(r=>[
  `<button type="button" class="altplan" data-plan="${r.p.plan}" title="Load into comparison">${r.p.plan}</button>${r.p.plan===out.players[i].plan?' <small>Applied</small>':''}`,
  getQuant(r.reached),percent(r.reached[t],1),
  r.first[t]===bestFirst&&bestFirst?`<b class="best">${percent(r.first[t],1)}</b>`:percent(r.first[t],1),
  r.cards[t]===bestCards?`<b class="best">${fmt(r.cards[t])}</b>`:fmt(r.cards[t]),fmt(r.pips[t])]);
 $('orders').innerHTML=table(['Order','Median to 5','At five','First to five','Gross cards','Pips'],vals,true)+`<p class="quiet">${seat(i)} &nbsp; ${n.toLocaleString('en-US')} trials per order. Ranked by the chance of being first through roll ${t}. Small differences can be noise. Click a plan to load the paired comparison. Upgrades refer to sites in order of ownership.</p>`;
}
function sweep(){
 const i=+$('who').value,plan=out.players[i].plan;
 if(plan.length<2||plan.length>4)throw new Error('Use an applied plan of two to four steps to compare its orderings.');
 function permutations(a){return a.length===0?['']:[...new Set([...a].flatMap((c,j)=>permutations(a.slice(0,j)+a.slice(j+1)).map(s=>c+s)))]}
 const cfg=clone(state),scores=[];cfg.trials=Math.min(2500,cfg.trials);
 for(const p of permutations(plan)){
  cfg.players[i].plan=p;
  try{m.prepare(cfg)}catch{continue}
  scores.push(m.run(cfg).results[i]);
 }
 if(!scores.length)throw new Error('No valid orders for this plan.');
 swept={scores,i,n:cfg.trials};renderSweep();
}


function begin(){
 $('custom').innerHTML=m.names.map((name,i)=>`<label>${name}<input id="c${i}" type="number" min="0" max="99" step="1" value="${m.recipes.expand[i]}"></label>`).join('');
 apply(state,true);
 document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
 for(const k of ['first','trade','trials','discards','usePorts','protect'])$(k).onchange=settings;
 $('measure').onchange=()=>{metric=$('measure').value;chart()};
 $('roll').oninput=e=>updateRoll(+e.target.value);
 function inspect(e){
  const box=$('graph'),offset=e.clientX-box.getBoundingClientRect().left;
  updateRoll(Math.round((offset-Number(box.dataset.left))/Number(box.dataset.width)*100));
 }
 $('graph').onpointerdown=inspect;
 $('graph').onpointermove=e=>{if(e.buttons===1&&e.pointerType!=='touch')inspect(e)};
 $('phase').onchange=$('goal').onchange=renderQuality;$('custom').oninput=renderQuality;
 $('probeBtn').onclick=()=>change(probes);
 $('compareForm').onsubmit=e=>{e.preventDefault();change(compare,err=>{$('compResult').textContent=err.message;trialAlt=null})};
 $('who').onchange=()=>{resetSweep();$('alt').value=out.players[+$('who').value].plan};
 $('compareForm').oninput=()=>{trialAlt=null;$('compResult').innerHTML=''};
 $('sweepBtn').onclick=()=>change(sweep,e=>{$('orders').textContent=e.message;swept=null});
 $('orders').onclick=e=>{
  const plan=e.target.dataset.plan;if(!plan)return;
  $('alt').value=plan;$('noPort').checked=false;
  change(compare);$('compareBox').scrollIntoView({block:'start'});
 };
 $('preview').onclick=preview;$('seats').onchange=preview;
 $('board').onclick=e=>{const el=e.target.closest('[data-id]');if(el)infoAt(+el.dataset.id)};
 $('board').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();infoAt(+e.target.dataset.id)}};
 $('apply').onclick=()=>change(()=>setPosition(getEditor()),e=>$('editMsg').textContent=e.message);
 $('reset').onclick=()=>change(()=>setPosition(clone(example)));
 $('export').onclick=()=>{$('json').value=JSON.stringify(state,null,2);$('json').focus();$('json').select()};
 $('import').onclick=()=>change(()=>setPosition(normalizeInput(JSON.parse($('json').value))),e=>$('importMsg').textContent=e.message);
 $('auditBtn').onclick=audit;$('demoLog').onclick=()=>{
  $('rollLog').value='0 0 0 0 | 6 6 10 5 8 11 7 9 2 6 8 6\n'+(out.players.map(p=>p.plan?'1':'0').join(' '))+' | 5 4 9 10 11 6 3 12 4 3';audit();
 };
 window.addEventListener('resize',()=>{chart();auditChart()});
}

$('methods').innerHTML=`
<h2>How to read this forecast</h2>
<p>The example is a constructed four-seat position. Start with one question, such as whether to take the port before the first city. Change that one plan, keep everyone else’s plan fixed, and compare the results across several trading assumptions. A lead that survives the changes is stronger evidence than a narrow lead under one policy.</p>
<h3>01 &nbsp; What one pip buys</h3>
<p>For a total d from two independent fair dice, the number of ordered outcomes is 6 − |7 − d|. A 7 produces no resources. Record how many cards of each type each player receives on each total. Give a settlement one share and a city two. The result is a payout table with 11 rows and five columns for each seat.</p>
<p class="eq">Resource pips = sum over totals of (outcomes × cards of that type).<br>Mean gross income per table roll = total pips ÷ 36.</p>
<p>For a fixed 21-pip position, 60 rolls yield 35 gross cards in expectation. With four seats, four rolls make a round. A 12-pip upgrade built 12 rolls earlier adds four expected cards over that interval if neither position changes again.</p>
<h3>02 &nbsp; Why the number labels matter</h3>
<p>Start empty with no trading or theft. A wood 6 and a brick 6 pay a complete road on the first 6. With wood 6 and brick 8 you need both totals. Both positions have ten pips, yet the chance of holding the ingredients by roll eight is 69.8% in the first case and 46.9% in the second.</p>
<p class="eq">Together by roll n = 1 − (31/36)<sup>n</sup><br>Split by roll n = 1 − 2(31/36)<sup>n</sup> + (26/36)<sup>n</sup></p>
<p>That is readiness before waiting for a turn. In the split case the expected wait for the first useful number is 36/10, followed by 36/5 for the missing number. Pairing is useful here. Doubling a single resource on one number instead increases streakiness without completing a two-resource recipe.</p>
<h3>03 &nbsp; What counts as useful production</h3>
<p>Let p be the five resource rates per 36 rolls, c the recipe, and k the best exchange rate for each resource. Try buying q copies. Keep direct ingredients first. Every positive surplus can be traded. The largest sustainable q satisfies</p>
<p class="eq">Σ max(qcᵣ − pᵣ, 0) ≤ Σ max(pᵣ − qcᵣ, 0) ÷ kᵣ<br>Production* = q × total cards in the recipe.</p>
<p>The comparison uses fractional rates and unlimited time to even out unlucky rolls. It estimates long-run capacity at a fixed position. For a finite hand the model instead sums <b>whole</b> trades, rounding each resource’s surplus down after division by its rate. Eight wood and two brick can pay for three roads with the bank or four with a wood port. With a custom recipe, combine several planned purchases before measuring the bottleneck.</p>
<p>For example, the development-card recipe is one sheep, one wheat and one ore. A city uses two wheat and three ore. A new settlement with one road left costs two wood, two brick, one sheep and one wheat. When “Forecast” is selected, Production* is computed separately for each possible position and then averaged. Averaging the resources first can give a player credit for combinations they never actually own.</p>
<h3>04 &nbsp; Simulating a sequence</h3>
<p>The seeded simulation generates up to 100 table rolls per run. All four players share each roll. Alternatives reuse the same dice and trade-opportunity draws. The active seat rotates. Players collect resources together and may spend only on their own turns, immediately buying as many consecutive steps as possible. Each purchase changes future payouts or port access. The active player can use a new port on that same turn. This benchmark fixes the build order in advance.</p>
<p class="eq">Expected cards through H = (pips before roll 1 + … + pips before roll H) ÷ 36, averaged over runs.</p>
<p>This averages pre-roll rates across each simulated path. It gives the same expectation as averaging all the cards actually rolled. An opening hand helps pay for builds but is excluded from gross income. Cards used in trades or lost to discards can delay upgrades. They do not reduce the gross card count already earned. Production continues after the final step with no further purchases.</p>
<ul>
<li><b>Sevens.</b> If enabled, a player holding more than seven discards half, rounded down. The policy first discards surplus relative to the next purchase or expansion, favoring resources that are easier to replace.</li>
<li><b>Bank and ports.</b> Pay the current recipe in full when possible. Prefer cheaper conversions and then protect the next purchase. “Trade early” also converts surplus for an ingredient with zero production, or to reduce hands of eight or more, while saving for the current purchase.</li>
<li><b>Player trades.</b> The percentage is the chance of looking for a trade on the active turn. Allow one 1:1 swap if each side can give a surplus and receive something missing for its next purchase, including the remaining cost of a planned expansion. Scan seats clockwise. Actual trades depend on hands, so this is a sensitivity test. Completed plans stop offering swaps.</li>
<li><b>Five points.</b> Each settlement counts for one, each city for two. Points from cards and awards are excluded. The first-to-five column uses the first qualifying active seat in each run, including unfinished trials in the denominator. The 10th and 90th percentiles describe dice variability. A Monte Carlo standard error describes only the precision of the estimated mean.</li>
</ul>
<h3>05 &nbsp; Checking actual rolls</h3>
<p>At every roll, calculate cards produced minus the expected payout of the buildings in place just before the roll. Sum those differences by resource. A city bought on roll 30 starts paying its extra share on roll 31. Calculate the variance from the whole payout on each total, since multiple tiles can pay together. The displayed scale is a rough benchmark when builds react to earlier rolls. It is not a formal significance test. This measures the direct surprise from dice along the observed path. To include lost growth from building late, replay the earlier position many times with the same plan and compare its final result with the actual one.</p>
<p>The manual Audit tab assumes unblocked production. Import a compatible game to measure robber blocks and supply shortages alongside logged receipts. The imported dice ledger excludes theft, grants, trades and discards. For a fair decision comparison use only information known at that moment. Sample unknown hands consistent with the public history, and evaluate both moves on the same samples.</p>
<h3>06 &nbsp; Scope and extensions</h3>
<p>The map uses integer corner coordinates. A hex at axial (q,r) has center (2q+r, 3r) in scaled units. Merge equal corners and connect consecutive ones. This creates 19 tiles, 54 nodes and 72 edges. Node numbers here run top to bottom and left to right. The example uses a fixed port orientation with per-site overrides. Imported games preserve the file’s port edges. They have no dependency on another tool’s identifiers.</p>
<p>Routes in the fixed-order forecast are reserved. You supply remaining road lengths. The model flags overlapping or neighboring numbered destinations but does not choose routes or resolve races. It assumes an unlimited bank, fair independent rolls and no robber placement or theft. It values dev purchases only by their cost. No hidden points, card effects, army or road awards enter the result. Use a replay to explore a separate competitive scenario.</p>
<p>Import &amp; replay maps the roads in a local historical record and checks which rivals threaten an expansion. Its experimental Race to ten uses recorded hidden hands, adaptive spending, simplified card timing, awards and a newly shuffled remaining deck. The simulation percentages measure how often the policies win in those trials. They have no empirical calibration and cannot grade what you knew during the game.</p>
<h3>References &amp; related work</h3>
<ul>
<li><a href="https://colonist.io/catan-rules/" target="_blank" rel="noopener">Colonist base rules</a> for costs, production, ports and card composition.</li>
<li><a href="https://blog.colonist.io/designing-balanced-dice/" target="_blank" rel="noopener">Colonist on balanced dice</a> for the distinction between ordinary independent rolls and their optional balancing algorithm.</li>
<li><a href="https://www.pure.ed.ac.uk/ws/files/19351482/CIG2014_GS.pdf" target="_blank" rel="noopener">Guhe and Lascarides, 2014</a> on time to build, speedup and build plans in JSettlers.</li>
<li><a href="https://www.columbia.edu/~jsl2239/catan.html" target="_blank" rel="noopener">Justin S. Lee’s Monte Carlo calculator</a> for a one-position purchasing benchmark.</li>
<li><a href="https://catanatron.readthedocs.io/en/latest/catanatron.gym.envs.html" target="_blank" rel="noopener">Catanatron coordinate reference</a> for an alternative representation of tiles, nodes and edges.</li>
</ul>`;
begin();
