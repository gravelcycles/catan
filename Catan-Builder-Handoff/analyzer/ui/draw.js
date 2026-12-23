/* Board and chart drawing. All inputs are numbers or fixed labels; user text is escaped by the caller. */
'use strict';
const M=require('../../src/model'),X=require('../core/rules');
const TILE=['#86b487','#dd9b7d','#c9df9c','#f1d47c','#b4bec8'],esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const LET=['Wood','Brick','Sheep','Wheat','Ore'];
const shape=(i,r,x=0,y=0)=>i===0?`<circle cx="${x}" cy="${y}" r="${r}"/>`:i===1?`<rect x="${x-r*.88}" y="${y-r*.88}" width="${r*1.76}" height="${r*1.76}"/>`:i===2?`<path d="M${x} ${y-r*1.15}L${x+r*1.12} ${y+r*.8}H${x-r*1.12}Z"/>`:`<path d="M${x} ${y-r*1.22}L${x+r*1.22} ${y}L${x} ${y+r*1.22}L${x-r*1.22} ${y}Z"/>`;
const mark=i=>`<svg width="16" height="16" viewBox="-9 -9 18 18" aria-hidden="true" style="fill:var(--s${i})">${shape(i,6.5)}</svg>`;
// Table cells are escaped unless they were built here or by the caller as markup.
class Html{constructor(s){this.s=s}toString(){return this.s}}
const html=s=>new Html(String(s)),cell=c=>c instanceof Html?c.s:esc(c??'');
const seat=(i,t='Seat '+(i+1))=>html(`<span class="seat">${mark(i)}${esc(t)}</span>`);
const px=n=>320+n.x*52,py=n=>285+n.y*30;
/* opt: open (nodes to ring), pick, hot (nodes at risk), numbers, onNode adds hit targets. */
function board(w,opt={}){
 const N=M.map.nodes,b=w.b;let s=`<svg viewBox="-22 0 684 570" role="${opt.click?'group':'img'}" aria-label="${esc(opt.label||'Board with roads, buildings, ports and robber')}" text-anchor="middle" font-family="system-ui,sans-serif">`;
 M.map.hexes.forEach((h,i)=>{const t=b.tiles[i],P=h.corners.map(v=>px(v)+','+py(v)).join(' ');s+=`<polygon data-hex="${i}" points="${P}" fill="${t?TILE[t[1]]:'#e8dfc8'}" stroke="var(--sea)" stroke-width="4"/>`;
  if(t){const hot=t[0]===6||t[0]===8;s+=`<g pointer-events="none"><circle cx="${px(h)}" cy="${py(h)-4}" r="19" fill="#fffdf6"/><text x="${px(h)}" y="${py(h)+3}" font-size="20" font-weight="700" fill="${hot?'#b3261e':'#1b2a30'}">${t[0]}</text><text x="${px(h)}" y="${py(h)+31}" font-size="13" font-weight="600" fill="#1b2a30">${LET[t[1]]}</text></g>`}else s+=`<text x="${px(h)}" y="${py(h)+31}" font-size="13" fill="#4b4636">Desert</text>`;
  if(i===w.robber)s+=`<g pointer-events="none" transform="translate(${px(h)+29} ${py(h)-6})" fill="#14181b" stroke="#fff" stroke-width="1.500"><circle cy="-9" r="6"/><path d="M-8 13C-8-6 8-6 8 13Z"/></g>`});
 b.pairs.forEach(([a,c],i)=>{const u=N[a-1],v=N[c-1],mx=(px(u)+px(v))/2,my=(py(u)+py(v))/2,dx=mx-320,dy=my-285,L=Math.hypot(dx,dy),x=mx+dx/L*30,y=my+dy/L*30,p=b.ports[i];s+=`<path d="M${px(u)} ${py(u)}L${x} ${y}L${px(v)} ${py(v)}" fill="none" stroke="#e8d9ad" stroke-width="3"/><text x="${x}" y="${y+5}" font-size="13" font-weight="700" fill="#fff" stroke="var(--sea)" stroke-width="5" paint-order="stroke">${p==='3'?'3:1':LET[M.RES.indexOf(p)]+' 2:1'}</text>`});
 for(let e=0;e<72;e++){const [a,c]=M.map.edges[e].map(n=>N[n-1]),o=w.roads[e];if(o>=0)s+=`<path d="M${px(a)} ${py(a)}L${px(c)} ${py(c)}" stroke="#fff" stroke-width="12" stroke-linecap="round"/><path d="M${px(a)} ${py(a)}L${px(c)} ${py(c)}" stroke="var(--s${o})" stroke-width="7.500" stroke-linecap="round"/>`;
  else if(opt.click)s+=`<path data-edge="${e}" d="M${px(a)} ${py(a)}L${px(c)} ${py(c)}" stroke="transparent" stroke-width="22"/>`}
 (opt.path||[]).forEach(e=>{const [a,c]=M.map.edges[e].map(n=>N[n-1]);s+=`<path d="M${px(a)} ${py(a)}L${px(c)} ${py(c)}" stroke="#14232a" stroke-width="5" stroke-dasharray="3 9" stroke-linecap="round"/>`});
 for(const n of N){const o=w.occ[n.id],x=px(n),y=py(n);
  if(o>=0){s+=`<g style="fill:var(--s${o})" stroke="#fff" stroke-width="3">${shape(o,w.city[n.id]?16:11,x,y)}</g>`;if(w.city[n.id])s+=`<circle cx="${x}" cy="${y}" r="5" fill="#fff"/>`}
  else if(opt.open?.includes(n.id))s+=`<circle cx="${x}" cy="${y}" r="8" fill="#fffdf6" stroke="#14232a" stroke-width="2.500"/>`;
  if(opt.hot?.includes(n.id))s+=`<path d="M${x-7} ${y-7}l14 14m0-14l-14 14" stroke="#b3261e" stroke-width="4"/>`;
  if(opt.pick===n.id)s+=`<circle cx="${x}" cy="${y}" r="21" fill="none" stroke="#f2c14e" stroke-width="5"/>`;
  if(opt.numbers)s+=`<text x="${x}" y="${y+4}" font-size="11" font-weight="700" fill="${o>=0?'#fff':'#14232a'}" stroke="${o>=0?'none':'#fffdf6'}" stroke-width="3" paint-order="stroke">${n.id}</text>`;
  s+=`<circle data-node="${n.id}" cx="${x}" cy="${y}" r="21" fill="transparent" style="cursor:pointer"/>`}
 return s+'</svg>';
}
const nice=v=>{const p=10**Math.floor(Math.log10(v||1)),m=v/p;return (m<=1?1:m<=2?2:m<=2.5?2.5:m<=5?5:10)*p};
/* One line chart. series: {name, i?, pts:[[x,y]], dash?, color}. Includes crosshair, keyboard reading and a table. */
function chart(el,{series,x0=0,x1,xName='Table roll',fmt=v=>v.toFixed(1),split,band,yMin,yMax,note,label}){
 series=series.map(s=>({...s,color:s.color||`var(--s${s.i})`}));const off=el._off||(el._off=new Set());
 el.innerHTML=`<div class="keys">${series.map((s,k)=>`<label><input type="checkbox" data-k="${esc(s.name)}" ${off.has(s.name)?'':'checked'}>${s.i!=null?mark(s.i):`<svg width="20" height="8" aria-hidden="true"><path d="M0 4H20" stroke="${s.color}" stroke-width="3" ${s.dash?'stroke-dasharray="5 4"':''}/></svg>`}${esc(s.name)}</label>`).join('')}</div><svg tabindex="0" role="img" aria-label="${esc(label||'Line chart')}. Use left and right arrow keys to read values."></svg><div class="tip" hidden></div>${note?`<p class="note">${esc(note)}</p>`:''}<details><summary>Show as a table</summary><div class="scroll"></div></details>`;
 const svg=el.querySelector('svg[role]'),tip=el.querySelector('.tip'),W=Math.max(280,el.clientWidth||600),H=270,L=44,R=14,T=12,B=34;svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
 const on=series.filter(s=>!off.has(s.name)),all=on.flatMap(s=>s.pts.map(p=>p[1])).concat(band?band.flatMap(b=>[b.lo,b.hi]):[]).filter(v=>v!=null);let lo=yMin??Math.min(0,...all),hi=yMax??Math.max(1,...all);const st=yMax===1?.25:nice((hi-lo)/4);lo=Math.floor(lo/st)*st;if(yMax==null)hi=Math.ceil(hi/st)*st;x1=Math.max(x1,x0+1);
 const X=v=>L+(v-x0)/(x1-x0)*(W-L-R),Y=v=>T+(hi-v)/(hi-lo)*(H-T-B);let s='';
 for(let v=lo;v<=hi+1e-9;v+=st)s+=`<path d="M${L} ${Y(v)}H${W-R}" stroke="var(--line)"/><text x="${L-7}" y="${Y(v)+4}" text-anchor="end">${yMax===1?Math.round(v*100)+'%':+v.toFixed(2)}</text>`;
 if(lo<0)s+=`<path d="M${L} ${Y(0)}H${W-R}" stroke="var(--sub)"/>`;const xs=Math.max(1,nice((x1-x0)/6));for(let v=Math.ceil(x0/xs)*xs;v<=x1;v+=xs)s+=`<text x="${X(v)}" y="${H-14}" text-anchor="middle">${+v.toFixed(2)}</text>`;s+=`<text x="${W-R}" y="${H-1}" text-anchor="end">${esc(xName)}</text>`;
 if(split!=null)s+=`<path d="M${X(split)} ${T}V${H-B}" stroke="var(--sub)" stroke-dasharray="6 4" stroke-width="1.500"/>`;
 if(band?.length)s+=`<path d="M${band.map(b=>X(b.x)+' '+Y(b.hi)).join('L')}L${band.slice().reverse().map(b=>X(b.x)+' '+Y(b.lo)).join('L')}Z" style="fill:${band.color||'var(--sub)'}" opacity=".16"/>`;
 for(const q of on){const p=q.pts.filter(v=>v[1]!=null);if(!p.length)continue;s+=`<path d="M${p.map(v=>X(v[0]).toFixed(1)+' '+Y(v[1]).toFixed(1)).join('L')}" fill="none" style="stroke:${q.color}" stroke-width="2.500" stroke-linejoin="round" ${q.dash?'stroke-dasharray="6 5"':''}/>`;const e=p.at(-1);if(q.i!=null)s+=`<g style="fill:${q.color}" stroke="var(--panel)" stroke-width="2">${shape(q.i,5,X(e[0]),Y(e[1]))}</g>`}
 svg.innerHTML=s+`<path class="cross" stroke="var(--ink)" d=""/>`;
 let at=null;const show=v=>{at=Math.max(x0,Math.min(x1,Math.round(v)));const rows=on.map(q=>{let b=null;for(const p of q.pts)if(p[0]<=at&&p[1]!=null)b=p;return b&&(b[0]===at||q.pts.at(-1)[0]>=at)?`${esc(q.name)}: ${esc(fmt(b[1]))}`:null}).filter(Boolean);svg.querySelector('.cross').setAttribute('d',`M${X(at)} ${T}V${H-B}`);tip.hidden=false;tip.innerHTML=`<b>${esc(xName)} ${at}</b><br>${rows.join('<br>')||'No value'}`;const px=X(at)/W*svg.clientWidth;tip.style.top='40px';tip.style.left=Math.max(0,Math.min(px+12,el.clientWidth-tip.offsetWidth))+'px';if(px+12+tip.offsetWidth>el.clientWidth)tip.style.left=Math.max(0,px-12-tip.offsetWidth)+'px'};
 const hide=()=>{tip.hidden=true;svg.querySelector('.cross').setAttribute('d','')};svg.onpointermove=svg.onpointerdown=e=>{const r=svg.getBoundingClientRect();show(x0+((e.clientX-r.left)/r.width*W-L)/(W-L-R)*(x1-x0))};svg.onpointerleave=hide;svg.onblur=hide;
 svg.onkeydown=e=>{const d={ArrowRight:1,ArrowLeft:-1,PageUp:10,PageDown:-10}[e.key];if(d){e.preventDefault();show((at??x0)+d)}else if(e.key==='Escape')hide()};
 el.querySelectorAll('[data-k]').forEach(c=>c.onchange=()=>{c.checked?off.delete(c.dataset.k):off.add(c.dataset.k);const k=c.dataset.k;chart(el,{series,x0,x1,xName,fmt,split,band,yMin,yMax,note,label});[...el.querySelectorAll('[data-k]')].find(c=>c.dataset.k===k)?.focus()});
 el.querySelector('details').ontoggle=e=>{const box=e.target.querySelector('.scroll');if(!e.target.open||box.innerHTML)return;const xs2=[...new Set(on.flatMap(q=>q.pts.map(p=>p[0])))].sort((a,b)=>a-b),step=Math.max(1,Math.ceil(xs2.length/40));box.innerHTML=`<table><thead><tr><th>${esc(xName)}</th>${on.map(q=>`<th>${esc(q.name)}</th>`).join('')}</tr></thead><tbody>${xs2.filter((_,k)=>k%step===0||k===xs2.length-1).map(v=>`<tr><td>${v}</td>${on.map(q=>{const p=q.pts.find(p=>p[0]===v);return `<td>${p&&p[1]!=null?esc(fmt(p[1])):'–'}</td>`}).join('')}</tr>`).join('')}</tbody></table>`};
}
const table=(head,rows,cls='',cap='')=>`<div class="scroll"><table class="${cls}">${cap?`<caption>${cap}</caption>`:''}<thead><tr>${head.map(h=>`<th scope="col">${cell(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr${r.you?' class="you"':''}>${(r.c||r).map(c=>`<td>${cell(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
module.exports={board,chart,table,html,seat,mark,esc,LET};
