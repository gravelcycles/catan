let replay=null,step=0,requestNo=0;
const reviewName=i=>'Seat '+(i+1);
const badge=i=>`<span class="marker"><i class="mark m${i}" style="--c:${colors[i]}"></i>${reviewName(i)}</span>`;
const seatOpts=[0,1,2,3].map(i=>`<option value="${i}">Seat ${i+1}</option>`).join('');
$('seatChoice').innerHTML=seatOpts;
function replayMap(f){
 const b=m.board(f.position),locs=new Map();
 f.seats.forEach((s,i)=>s.sites.forEach(v=>locs.set(v.id,{i,city:v.city})));
 const x=n=>300+n.x*49,y=n=>269+n.y*28.29,nodes=m.map.nodes;
 let svg='<svg role="img" aria-label="Board, owned roads, ports, buildings and robber at the selected position" viewBox="-20 -6 640 550" font-size="18" font-weight="600" text-anchor="middle" fill="#213734">';
 m.map.hexes.forEach((h,i)=>{
  svg+=`<polygon stroke="#fffffb" stroke-width="3" points="${h.corners.map(v=>x(v)+','+y(v)).join(' ')}" fill="${b.tiles[i]?resources[b.tiles[i][1]]:'#eee9da'}"/><text x="${x(h)}" y="${y(h)+6}" font-size="22">${b.labels[i]}</text>`;
  if(f.robber===i)svg+=`<circle cx="${x(h)}" cy="${y(h)+24}" r="8" fill="#121d1d" stroke="white" stroke-width="2"/>`;
 });
 b.pairs.forEach(([a,c],i)=>{
  const u=nodes[a-1],v=nodes[c-1],p=b.ports[i],mx=(x(u)+x(v))/2,my=(y(u)+y(v))/2,vx=x(v)-x(u),vy=y(v)-y(u),side=Math.sign((mx-300)*vy-(my-269)*vx);
  svg+=`<path stroke="#6b8278" stroke-width="5" d="M${x(u)} ${y(u)}L${x(v)} ${y(v)}"/><text x="${mx+side*vy*.68}" y="${my-side*vx*.68+5}">${p==='3'?'3:1':p+' 2:1'}</text>`;
 });
 f.roads.forEach((i,j)=>{
  if(i<0)return;const [a,b]=m.map.edges[j].map(n=>nodes[n-1]);
  svg+=`<path d="M${x(a)} ${y(a)}L${x(b)} ${y(b)}" stroke="${colors[i]}" stroke-width="8" fill="none"/>`;
 });
 for(const n of nodes){
  const v=locs.get(n.id);
  svg+=`<g transform="translate(${x(n)},${y(n)})"><circle r="${v?18:15}" stroke="${v?colors[v.i]:'#9fac9f'}" fill="${v?colors[v.i]:'#fffffc'}"/>${v?.city?'<circle r="15" fill="none" stroke="white" stroke-width="2"/>':''}<text y="6" fill="${v?'white':'#16332d'}" font-size="19">${n.id}</text></g>`;
 }
 $('reviewMap').innerHTML=svg+'</svg>';
}
function graphLuck(){
 if(!replay||active!=='review')return;
 plot('luckGraph',[0,1,2,3].map(i=>replay.frames.map(f=>{const a=f.seats[i].income;return a.gross-a.fair})),replay.rolls.length,'Cards above or below expectation',step,false);
}
function ledger(){
 if(!replay)return;
 const r=+$('resource').value,f=replay.frames[step];
 const rows=f.seats.map(({income:a},i)=>{
  let gross=a.gross,expected=a.fair,block=a.blocked,supply=a.short,paid=a.given;
  if(r>=0){
   gross=a.drawn[r];expected=a.pipBy[r];block=a.blockedBy[r];paid=a.givenBy[r];
   supply=replay.shortages.filter(v=>v.roll<=step&&v.seat===i&&v.resource===m.RES[r]).reduce((n,v)=>n+v.lost,0);
  }
  return [badge(i),fmt(expected),gross,signed(gross-expected),block,supply,paid,signed(paid-(gross-block-supply),0)];
 });
 $('ledger').innerHTML=table(['Seat','Expected','Gross','Luck','Blocked','Shortage','Logged','Unexplained'],rows,true);
}
function renderReview(){
 if(!replay||active!=='review')return;
 const f=replay.frames[step],last=replay.rolls[step-1],i=+$('seatChoice').value;
 $('reviewAt').value=step;$('reviewLabel').textContent='Roll '+step;
 $('replayHead').textContent=step===0?'Opening placements':(f.final?'End of record':'After roll '+step);
 $('seatTurn').textContent=f.final?'LAST POSITION':'NEXT  ·  SEAT '+(f.next+1);
 $('lastRoll').textContent=(last?'Seat '+(last.i+1)+' rolled '+last.d+'. ':'')+(f.final?'The record ends here. Step back to compare plans.':'This checkpoint is immediately before roll '+(step+1)+'. It includes any pre-roll actions already taken.');
 $('seatLegend').innerHTML=f.seats.map((s,i)=>`<span>${badge(i)} · color ${s.color}</span>`).join('');
 $('reviewTotals').innerHTML=table(['Seat','Pips','Building<br>points','Road','Knights','Luck'],f.seats.map((s,i)=>[badge(i),s.rate,s.points,s.roadLength+(s.roadAward?' ★':''),s.used.filter(c=>c===11).length+(s.armyAward?' ★':''),signed(s.income.gross-s.income.fair)]))+
  '<p class="quiet">★ indicates a recorded award. Points in this table count buildings only. A road length counts connected edges in the longest trail.</p>';
 replayMap(f);graphLuck();ledger();
 const profiles=Space.profile(f),routes=profiles[i].options.filter(a=>a.roads<=3);
 $('routes').innerHTML=routes.length?table(['Site','Roads left','New pips','Port','Closest rival','Their roads left'],routes.slice(0,8).map(a=>{
  const r=a.rivals[0];return [a.id,a.roads,a.pips,a.port==='-'?'—':a.port==='3'?'3:1':a.port+' 2:1',r?badge(r.seat)+' at '+r.id:'—',r?r.roads:'—']
 }),true):'<p>No open site found within three roads.</p>';
 const s=f.seats[i],n=s.used.filter(x=>x===11).length,pool=Space.deck(f),nKnights=Math.max(0,Math.max(3,1+Math.max(...f.seats.filter((_,k)=>k!==i).map(x=>x.used.filter(c=>c===11).length)))-n);
 $('deckView').textContent=reviewName(i)+' · '+s.turnTrades+' player trades, '+s.bankTrades+' bank transactions and '+s.discards+' cards lost to discards. '+(s.armyAward?'Currently holds largest army.':'Needs '+nKnights+' additional knight plays to take the army if the other counts stay fixed.')+' '+(pool&&m.sum(pool)?'Hindsight only · '+pool[0]+' knights among '+m.sum(pool)+' undrawn cards. Chance of at least one in the next '+Math.min(3,m.sum(pool))+' table draws is '+percent(Space.chance(m.sum(pool),pool[0],Math.min(3,m.sum(pool)),1),1)+'.':'No available deck estimate.');
 $('branchPanel').hidden=f.final;$('racePanel').hidden=f.final;
 $('raceOutput').innerHTML='';$('sendMessage').textContent='';
 $('historyLines').innerHTML=replay.marks.filter(a=>f.final||a.seq<f.seq).slice(-35).reverse().map(v=>`<p><button data-history="${Math.min(replay.rolls.length,v.roll)}">Roll ${v.roll}</button>${safe(v.text)}</p>`).join('')||'<p>Opening map loaded.</p>';
}
function moveTo(n){if(!replay)return;step=Math.max(0,Math.min(n,replay.rolls.length));renderReview()}
function clearReview(){
 requestNo++;replay=null;step=0;
 $('loaded').hidden=true;$('clearReplay').hidden=true;$('replayFile').value='';$('pasteReplay').value='';$('replayMessage').textContent='';
 for(const id of ['matchMeta','replayHead','lastRoll','reviewMap','reviewTotals','luckGraph','routes','deckView','ledger','raceOutput','historyLines','jump','seatLegend'])$(id).replaceChildren();
 if(state.importLabel){apply(clone(example),true);$('json').value='';$('upstream').hidden=true}
}
function loadRecord(data,synthetic=false){
 try{
  const result=Replay.read(data);
  replay=result;
  $('replayMessage').textContent=result.warnings.join(' ');$('loaded').hidden=false;$('clearReplay').hidden=false;
  $('historyKind').textContent=synthetic||result.synthetic?'ILLUSTRATIVE · '+result.rolls.length+' ROLLS':'COLONIST · HISTORICAL V0';
  $('matchMeta').textContent=`${result.rolls.length} dice rolls · ${result.order.map(c=>'#'+c).join(' → ')} in turn order · ${result.win<0?'no winner in record':reviewName(result.win)+' won'} · ${result.payoutProblems.length} unexplained payout differences. The chart and result show the whole record. The calculations below the slider use the selected prefix.`;
  $('seatChoice').value='0';$('resource').value='-1';$('handMode').value='empty';
  $('reviewAt').max=result.rolls.length;
  $('jump').innerHTML='<option value="0">Opening</option>'+result.marks.filter(v=>v.roll&&['site','city','buy'].includes(v.action)).map(v=>`<option value="${v.roll}">${v.roll} · ${safe(v.text)}</option>`).join('');
  moveTo(0);$('pasteReplay').value='';
 }catch(e){$('replayMessage').textContent='Could not load this file. '+e.message+(replay?' The previous record is still open.':'')}
}
function showRace(){
 const f=replay.frames[step],i=+$('seatChoice').value;
 const {baseline:a,alternative:b,delta}=Race.compare(f,{seat:i,trials:+$('runs').value,preference:$('priority').value,trade:+$('oppty').value,block:$('movingRobber').checked});
 $('raceOutput').innerHTML=table(['Seat','Baseline first','Changed first','Change (pp)','Holds road','Holds army','Dev buys'],a.seats.map((v,i)=>{
  const w=b.seats[i];return [badge(i),percent(v.frequency,1),percent(w.frequency,1),signed(100*(w.frequency-v.frequency)),percent(w.road),percent(w.army),fmt(w.dev)]
 }),true)+`<p class="insight">${reviewName(i)} · Change in finishing first by 120 rolls: ${signed(delta.mean*100)} percentage points. Approximate sampling margin ±${fmt(delta.se*196)} points (two standard errors). Unresolved runs: ${percent(a.unresolved,1)} baseline and ${percent(b.unresolved,1)} after the change.</p><p class="quiet">Road, army and mean dev purchases refer to the changed scenario at its stopping point. This compares a priority, not a guaranteed move. An unavailable priority falls back to the same purchasing policy. The margin excludes policy and model uncertainty.</p>`;
}
$('replayFile').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;const seq=++requestNo;
 try{if(file.size>Replay.MAX)throw new Error('Choose a file up to 8 MiB.');const input=await file.text();if(seq===requestNo)loadRecord(input)}
 catch(e){$('replayMessage').textContent=e.message}
 $('replayFile').value='';
};
$('loadReplay').onclick=()=>{requestNo++;loadRecord($('pasteReplay').value)};
$('sampleReplay').onclick=()=>{requestNo++;loadRecord(reviewExample,true)};
$('clearReplay').onclick=clearReview;
$('auditCSV').onclick=()=>{
 if(!replay)return;
 const url=URL.createObjectURL(new Blob([Replay.csv(replay)],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download='dice-audit.csv';
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
};
$('reviewAt').oninput=e=>moveTo(+e.target.value);
$('seatChoice').onchange=renderReview;$('resource').onchange=ledger;
$('prevStep').onclick=()=>moveTo(step-1);$('nextStep').onclick=()=>moveTo(step+1);
$('toOpen').onclick=()=>moveTo(0);$('toEnd').onclick=()=>moveTo(replay.rolls.length);
$('jump').onchange=e=>{moveTo(+e.target.value);e.target.selectedIndex=0};
$('historyLines').onclick=e=>{if(e.target.dataset.history!=null)moveTo(+e.target.dataset.history)};
$('sendForecast').onclick=()=>change(()=>{
 const cfg=Space.forecast(replay.frames[step],$('handMode').value);
 cfg.importLabel=`Imported checkpoint after ${step} rolls · ${$('handMode').value==='recorded'?'recorded hands (hindsight)':step===0?'starting grants':'empty-hand assumption'}. Plans are generated from the current sites. The fixed-plan forecast ignores robber movement and site competition.`;
 setPosition(cfg)
},e=>$('sendMessage').textContent=e.message);
$('project').onclick=()=>change(showRace,e=>$('raceOutput').textContent=e.message);
for(const k of ['priority','runs','oppty','movingRobber'])$(k).onchange=()=>{$('raceOutput').innerHTML=''};
window.addEventListener('resize',graphLuck);

