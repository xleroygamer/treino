/* Treino Monstrão — app pessoal de treino. Dados ficam só neste aparelho (localStorage). */
const VERSION='1.0.0';
const KEY='treino-monstrao-v1';
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const slug=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
function dateKey(d=new Date()){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
const pdate=s=>new Date(s+'T12:00:00');
const addDays=(s,n)=>{const d=pdate(s);d.setDate(d.getDate()+n);return dateKey(d);};
const dm=d=>d.slice(8)+'/'+d.slice(5,7);
const num=v=>{const n=parseFloat(String(v==null?'':v).replace(',','.'));return isNaN(n)?0:n;};
const fmtKg=v=>{const r=Math.round(v*10)/10;return String(r).replace('.',',');};
const today=dateKey();
const wdNow=new Date().getDay();
const todayIdx=(wdNow>=1&&wdNow<=5)?wdNow-1:-1;
const WDN=['domingo','segunda','terça','quarta','quinta','sexta','sábado'];
let tab='treino', cur=todayIdx>=0?todayIdx:0;

/* ---------- estado e persistência local ---------- */
const DEFAULT_MEALS=[
 {id:'m1',t:'07:00',n:'Café da manhã',p:30,d:'Fonte de proteína + carboidrato.'},
 {id:'m2',t:'10:30',n:'Lanche',p:20,d:''},
 {id:'m3',t:'13:00',n:'Almoço',p:45,d:'Carne, frango ou peixe, arroz, feijão e legumes.'},
 {id:'m4',t:'16:30',n:'Lanche',p:25,d:''},
 {id:'m5',t:'20:00',n:'Jantar',p:40,d:''}
];
const blank=()=>({logs:{},settings:{ramp:true,rest:90},weights:{},gear:{},sessions:[],sw:null,custom:{},subs:null,
  profile:{nome:'',idade:'',altura:'',peso:'',sexo:'m',obj:'definir'},reminders:{},aval:[],meals:null,dietTips:'',welcome:true,ts:0});
let state=blank();
function norm(d){
  const o=blank(); if(!d||typeof d!=='object') return o;
  o.settings=Object.assign(o.settings,d.settings||{});
  o.weights=d.weights||{}; o.gear=d.gear||{}; o.sw=d.sw||null; o.ts=d.ts||0;
  o.sessions=Array.isArray(d.sessions)?d.sessions.slice():[];
  o.custom=d.custom||{}; o.subs=d.subs||null;
  o.profile=Object.assign(o.profile,d.profile||{});
  o.reminders=d.reminders||{}; o.aval=Array.isArray(d.aval)?d.aval:[];
  o.meals=Array.isArray(d.meals)&&d.meals.length?d.meals:null; o.dietTips=d.dietTips||'';
  o.welcome=d.welcome!==undefined?d.welcome:!(d.logs&&Object.keys(d.logs).length);
  const L=d.logs||{};
  for(const dt in L){
    o.logs[dt]=o.logs[dt]||{};
    for(const k in L[dt]){
      const v=L[dt][k];
      if(k==='__meals'){ o.logs[dt][k]=Object.assign({},o.logs[dt][k]||{},v); continue; }
      if(!Array.isArray(v)) continue;
      const m=/^(seg|ter|qua|qui|sex)-[^-]+-(.+)$/.exec(k);
      const nk=m?slug(m[2]):k;
      const arr=o.logs[dt][nk]=o.logs[dt][nk]||[];
      v.forEach((x,i)=>{ if(x&&(!arr[i]||(x.u||0)>=(arr[i].u||0))) arr[i]=x; });
    }
  }
  return o;
}
let saveTimer=null,dirty=false,persistAsked=false;
function save(now){ dirty=true; state.ts=Date.now(); clearTimeout(saveTimer); if(now) flush(); else saveTimer=setTimeout(flush,400); askPersist(); }
function flush(){ clearTimeout(saveTimer); if(!dirty) return; try{ localStorage.setItem(KEY,JSON.stringify(state)); dirty=false; }catch(e){ toast('Não consegui salvar. Faça um backup em Perfil.'); } }
function askPersist(){ if(persistAsked) return; persistAsked=true; try{ navigator.storage&&navigator.storage.persist&&navigator.storage.persist(); }catch(e){} }
window.addEventListener('pagehide',flush);
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='hidden') flush(); });
try{ const raw=localStorage.getItem(KEY); if(raw) state=norm(JSON.parse(raw)); }catch(e){}

/* ---------- músculos, execução e biblioteca ---------- */
EXTRA.forEach(x=>{INFO_RAW[x.n]={p:x.p,s:x.ss,h:x.h};});
const INFO={};
Object.keys(INFO_RAW).forEach(k=>{
  const r=INFO_RAW[k], parse=str=>(str||'').split(',').filter(Boolean).map(t=>{const a=t.split('=');return{id:a[0],label:a[1]||MUS[a[0]]};});
  INFO[slug(k)]={p:parse(r.p),s:parse(r.s),h:r.h};
});
const LIB=(()=>{const m={};DAYS.forEach(d=>d.ex.forEach(x=>{const k=slug(x.n);if(!m[k])m[k]={n:x.n,s:x.s,r:x.r,t:x.t,g:x.g,g2:x.g2,arm:x.arm,caution:x.caution};}));
  EXTRA.forEach(x=>{const k=slug(x.n);if(!m[k])m[k]={n:x.n,s:x.s,r:x.r,t:x.t,g:x.g,arm:x.arm};});
  return Object.keys(m).map(k=>m[k]).sort((a,b)=>a.n.localeCompare(b.n,'pt'));})();
const EXNAME={}; LIB.forEach(x=>{EXNAME[slug(x.n)]=x.n;});
function refreshNames(){ Object.keys(state.custom||{}).forEach(id=>{const c=state.custom[id]; if(c&&c.list) c.list.forEach(x=>{EXNAME[slug(x.n)]=x.n;});}); }
const exKey=(day,ex)=>slug(ex.n);

function bodySvg(pri,sec){
  const c=id=>pri.indexOf(id)>=0?'m':sec.indexOf(id)>=0?'s':'';
  const one=(id,sh)=>`<g class="${c(id)}">${sh}</g>`;
  const two=(id,sh)=>`<g class="${c(id)}">${sh}<g transform="translate(100 0) scale(-1 1)">${sh}</g></g>`;
  const base=`<circle cx="50" cy="13" r="9"/><path d="M28 30Q50 24 72 30L68 62Q66 80 64 100L36 100Q34 80 32 62Z"/><g><path d="M26 32L14 36L10 70L7 110L17 112L22 76L30 46Z"/><path d="M36 100L50 100L49 150L47 196L39 196L37 150Z"/></g><g transform="translate(100 0) scale(-1 1)"><path d="M26 32L14 36L10 70L7 110L17 112L22 76L30 46Z"/><path d="M36 100L50 100L49 150L47 196L39 196L37 150Z"/></g>`;
  const fr=base+two('ombro_l','<ellipse cx="16" cy="43" rx="4.5" ry="7"/>')+two('ombro_a','<ellipse cx="24" cy="38" rx="6" ry="7"/>')+two('peito','<ellipse cx="39" cy="48" rx="11" ry="8"/>')+two('biceps','<ellipse cx="18" cy="62" rx="4.5" ry="11"/>')+two('antebraco','<ellipse cx="12" cy="92" rx="4" ry="13"/>')+one('abdomen','<rect x="42" y="60" width="16" height="34" rx="5"/>')+two('quadriceps','<ellipse cx="42" cy="128" rx="8" ry="22"/>')+two('tibial','<ellipse cx="43" cy="174" rx="3.5" ry="15"/>');
  const bk=base+one('trapezio','<path d="M50 26L36 34L50 64L64 34Z"/>')+one('costas_meio','<ellipse cx="50" cy="55" rx="10" ry="6"/>')+two('dorsal','<path d="M30 46L46 58L46 86L38 90L32 72Z"/>')+two('ombro_l','<ellipse cx="16" cy="43" rx="4.5" ry="7"/>')+two('ombro_p','<ellipse cx="24" cy="38" rx="6" ry="7"/>')+two('triceps','<ellipse cx="18" cy="62" rx="4.5" ry="11"/>')+two('antebraco','<ellipse cx="12" cy="92" rx="4" ry="13"/>')+one('lombar','<ellipse cx="50" cy="90" rx="9" ry="6"/>')+two('gluteo','<ellipse cx="42" cy="110" rx="8" ry="8"/>')+two('posterior','<ellipse cx="42" cy="132" rx="8" ry="19"/>')+two('panturrilha','<ellipse cx="42" cy="172" rx="5.5" ry="15"/>');
  return `<svg class="bd" viewBox="0 0 200 200" role="img" aria-label="Mapa muscular: frente e costas">${fr}<g transform="translate(100 0)">${bk}</g></svg>`;
}
function howHtml(ex){
  const inf=INFO[slug(ex.n)];
  if(!inf) return '<p class="muted sm">Exercício personalizado: sem mapa muscular nem explicação.</p>';
  const ids=a=>a.map(x=>x.id);
  const chips=inf.p.map(x=>`<span class="mc p">${esc(x.label)}</span>`).join('')+inf.s.map(x=>`<span class="mc s">${esc(x.label)}</span>`).join('');
  const L=['Posição inicial','Movimento','Evite'];
  return `<div class="how"><div class="mrow">${bodySvg(ids(inf.p),ids(inf.s))}<div class="mtxt"><div class="mlab"><i class="p"></i>principal <i class="s"></i>auxiliar</div><div class="chips2">${chips}</div></div></div><dl>${inf.h.map((t,i)=>`<dt>${L[i]}</dt><dd>${esc(t)}</dd>`).join('')}</dl></div>`;
}

/* ---------- lista do dia (padrão, personalizada e substitutos de hoje) ---------- */
function rawList(day){
  const c=state.custom&&state.custom[day.id];
  if(c&&c.list) return c.list.map((x,i)=>Object.assign({},x,{c:(day.ex[i]&&day.ex[i].c)||'+'}));
  return day.ex;
}
function todaySubs(){ const s=state.subs; return (s&&s.date===today&&s.map)?s.map:{}; }
function exList(day){
  const L=rawList(day), m=todaySubs()[day.id]||{};
  return L.map((x,i)=>{ const n=m[i]; if(!n) return x; const it=LIB.find(y=>y.n===n); if(!it) return x; return Object.assign({},it,{c:x.c,s:x.s,r:it.r,subOf:x.n}); });
}
function setsFor(ex){ return (state.settings.ramp&&ex.arm)?Math.max(2,ex.s-1):ex.s }
function entry(k,i){ const l=state.logs[today]&&state.logs[today][k]; return (l&&l[i])||{} }
function prevEntry(k,i){
  const ds=Object.keys(state.logs).filter(d=>d<today).sort().reverse();
  for(const d of ds){ const l=state.logs[d][k]; if(l&&l[i]&&(l[i].kg||l[i].reps)) return l[i]; }
  for(const d of ds){ const l=state.logs[d][k]; if(l){ const x=l.slice().reverse().find(y=>y&&(y.kg||y.reps)); if(x) return x; } }
  return {};
}
function setVal(k,i,patch){
  state.logs[today]=state.logs[today]||{};
  const l=state.logs[today][k]=state.logs[today][k]||[];
  l[i]=Object.assign(l[i]||{},patch,{u:Date.now()});
  save();
}
function progress(day){
  let done=0,total=0;
  exList(day).forEach(ex=>{const n=setsFor(ex);total+=n;for(let i=0;i<n;i++) if(entry(exKey(day,ex),i).done) done++;});
  return {done,total};
}

/* ---------- cronômetro do treino ---------- */
let swConfirm=false,swConfTimer=null;
const swMs=()=>{const s=state.sw;return s?s.acc+(s.run?Date.now()-s.t0:0):0};
function fmtHMS(ms){const t=Math.floor(ms/1000),h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60;const mm=String(m).padStart(2,'0'),ss=String(s).padStart(2,'0');return h?h+':'+mm+':'+ss:mm+':'+ss}
function swHtml(){
  const s=state.sw;
  if(!s) return `<button class="startbtn" data-sw="start"><span>▶</span> Iniciar treino</button>`;
  return `<div class="sw ${s.run?'on':''}"><div><div class="swl">${s.run?'Treinando':'Pausado'} · ${esc(s.tab||'')}</div><div class="swt" id="swt">${fmtHMS(swMs())}</div></div><div class="swb">${s.run?'<button data-sw="pause">Pausar</button>':'<button class="pri" data-sw="resume">Retomar</button>'}<button class="fin" data-sw="finish">${swConfirm?'Confirmar':'Finalizar'}</button></div></div>`;
}
function startSw(){ const cd=DAYS[cur],n=Date.now(); state.sw={run:true,t0:n,acc:0,start:n,day:cd.id,tab:cd.tab,title:cd.title}; }
function swAct(a){
  const now=Date.now(), cd=DAYS[cur]||DAYS[0];
  if(a==='start'){ startSw(); swConfirm=false; }
  else if(a==='pause'&&state.sw&&state.sw.run){ state.sw.acc=swMs(); state.sw.run=false; }
  else if(a==='resume'&&state.sw&&!state.sw.run){ state.sw.t0=now; state.sw.run=true; }
  else if(a==='finish'&&state.sw){
    if(!swConfirm){ swConfirm=true; clearTimeout(swConfTimer); swConfTimer=setTimeout(()=>{swConfirm=false;render();},4000); render(); return; }
    swConfirm=false; clearTimeout(swConfTimer);
    const sw=state.sw, dd=DAYS.find(d=>d.id===sw.day)||cd, dt=dateKey(new Date(sw.start));
    let sets=0,vol=0;
    exList(dd).forEach(ex=>{ const l=(state.logs[dt]||{})[exKey(dd,ex)]||[]; l.forEach(x=>{ if(x&&x.done){ sets++; vol+=num(x.kg)*(parseInt(x.reps)||0); } }); });
    state.sessions.push({id:sw.start,date:dt,day:sw.day,title:sw.title,ms:swMs(),sets:sets,vol:Math.round(vol)});
    state.sw=null; stopRest();
    toast('Treino salvo: '+fmtHMS(state.sessions[state.sessions.length-1].ms)+' · '+sets+' séries');
  }
  save(true); render();
}
setInterval(()=>{const e=$('#swt'); if(e) e.textContent=fmtHMS(swMs());},1000);

/* ---------- descanso ---------- */
let restEnd=0,restId=null,restTotal=0;
function startRest(sec){ restTotal=sec; restEnd=Date.now()+sec*1000; clearInterval(restId); restId=setInterval(restTick,250); restTick(); }
function restTick(){
  const el=$('#rest'); const left=Math.max(0,Math.ceil((restEnd-Date.now())/1000));
  if(!restEnd){ el.hidden=true; return; }
  el.hidden=false;
  $('#rt').textContent=String(Math.floor(left/60)).padStart(2,'0')+':'+String(left%60).padStart(2,'0');
  $('#rbar').style.width=(restTotal?Math.max(0,(restEnd-Date.now())/(restTotal*1000))*100:0)+'%';
  if(left<=0){ try{navigator.vibrate&&navigator.vibrate([250,120,250,120,400]);}catch(e){} stopRest(); toast('Descanso acabou. Próxima série!'); }
}
function stopRest(){ clearInterval(restId); restId=null; restEnd=0; const el=$('#rest'); if(el) el.hidden=true; }

/* ---------- editor do treino ---------- */
let editing=false,pick=null,edConfirm=null,edTimer=null;
function editList(day,fn,norender){
  const lst=rawList(day).map(x=>{const o=Object.assign({},x);delete o.c;delete o.subOf;return o;});
  fn(lst);
  state.custom=state.custom||{}; state.custom[day.id]={ts:Date.now(),list:lst};
  refreshNames(); save(true); if(!norender) render();
}
function edConfirmSet(k){ edConfirm=k; clearTimeout(edTimer); edTimer=setTimeout(()=>{edConfirm=null;render();},3500); }
function edAct(a,i){
  const day=DAYS[cur];
  if(a==='toggle'){ editing=!editing; pick=null; edConfirm=null; render(); return; }
  if(a==='up'&&i>0){ editList(day,l=>{const t=l[i];l[i]=l[i-1];l[i-1]=t;}); return; }
  if(a==='down'){ editList(day,l=>{ if(i<l.length-1){const t=l[i];l[i]=l[i+1];l[i+1]=t;} }); return; }
  if(a==='del'){ if(edConfirm!=='d'+i){ edConfirmSet('d'+i); render(); return; } edConfirm=null; editList(day,l=>{l.splice(i,1);}); return; }
  if(a==='swap'){ pick={mode:'swap',i:i,sel:-1,name:'',s:3,r:'10–12',err:''}; render(); return; }
  if(a==='add'){ pick={mode:'add',i:-1,sel:-1,name:'',s:3,r:'10–12',err:''}; render(); return; }
  if(a==='pk-cancel'){ pick=null; render(); return; }
  if(a==='pk-ok'&&pick){
    let item;
    if(pick.sel>=0){ item=Object.assign({},LIB[pick.sel]); }
    else{ const nm=(pick.name||'').trim(); if(!nm){ pick.err='Escolha um exercício da lista ou digite o nome.'; render(); return; } item={n:nm,t:'Exercício personalizado.',arm:0}; }
    item.s=Math.max(1,Math.min(10,parseInt(pick.s)||3)); item.r=(pick.r||'10–12').trim()||'10–12';
    const p=pick; pick=null;
    editList(day,l=>{ if(p.mode==='add') l.push(item); else l[p.i]=item; });
    return;
  }
  if(a==='reset'){ if(edConfirm!=='reset'){ edConfirmSet('reset'); render(); return; } edConfirm=null; state.custom=state.custom||{}; state.custom[day.id]={ts:Date.now(),list:null}; save(true); render(); return; }
}
function pickHtml(){
  if(!pick) return '';
  return `<div class="box pick"><h3>${pick.mode==='add'?'Adicionar exercício':'Trocar exercício'}</h3>
  <select id="pksel" aria-label="Exercício"><option value="-1" ${pick.sel<0?'selected':''}>Outro: digitar o nome abaixo</option>${LIB.map((x,i)=>`<option value="${i}" ${pick.sel===i?'selected':''}>${esc(x.n)}</option>`).join('')}</select>
  <input id="pkname" placeholder="Nome do exercício (se for outro)" value="${esc(pick.name)}">
  <div class="edf"><label>Séries<input id="pks" inputmode="numeric" value="${esc(pick.s)}"></label><label>Reps<input id="pkr" value="${esc(pick.r)}"></label></div>
  ${pick.err?`<p class="err">${esc(pick.err)}</p>`:''}
  <div class="btnrow"><button class="btn pri" data-ed="pk-ok">Confirmar</button><button class="btn" data-ed="pk-cancel">Cancelar</button></div></div>`;
}
function thumb(ex){ return ex.g?`<img class="th" loading="lazy" alt="" src="img/${ex.g}_0.jpg">`:'<span class="th none">—</span>'; }
function editCard(ex,idx,n){
  return `<section class="ex ed"><div class="edhead">${thumb(ex)}<div class="exn"><span class="code">${esc(ex.c)}</span>${esc(ex.n)}</div></div>
  <div class="edctl"><button class="ib" data-ed="up" data-i="${idx}" ${idx===0?'disabled':''} aria-label="Subir">▲</button><button class="ib" data-ed="down" data-i="${idx}" ${idx===n-1?'disabled':''} aria-label="Descer">▼</button><button class="btn sm" data-ed="swap" data-i="${idx}">Trocar</button><button class="btn sm ${edConfirm==='d'+idx?'danger':''}" data-ed="del" data-i="${idx}">${edConfirm==='d'+idx?'Confirmar':'Remover'}</button></div>
  <div class="edf"><label>Séries<input data-eds="${idx}" inputmode="numeric" value="${esc(ex.s)}"></label><label>Reps<input data-edr="${idx}" value="${esc(ex.r)}"></label></div></section>`;
}

/* ---------- substitutos ---------- */
function subsFor(ex){
  const me=INFO[slug(ex.n)]; if(!me) return [];
  const P=me.p.map(x=>x.id), S=me.s.map(x=>x.id);
  const all=[];
  LIB.forEach((x,i)=>{ if(slug(x.n)===slug(ex.n)) return; const o=INFO[slug(x.n)]; if(!o) return;
    const p=o.p.map(y=>y.id), s=o.s.map(y=>y.id);
    const pp=P.filter(id=>p.indexOf(id)>=0).length;
    const raw=pp*3+P.filter(id=>s.indexOf(id)>=0).length+S.filter(id=>p.indexOf(id)>=0).length*0.5;
    const extra=p.filter(id=>P.indexOf(id)<0).length;
    const fw=t=>slug(t).split('-')[0], same=fw(x.n)===fw(ex.n)?1:0, ss=S.filter(id=>s.indexOf(id)>=0).length*0.5;
    all.push({i,pp,raw,sc:raw+ss+same-extra*1.5,x}); });
  const by=(a,b)=>b.sc-a.sc||a.x.n.localeCompare(b.x.n,'pt');
  let res=all.filter(o=>o.pp>0).sort(by);
  if(res.length<3) res=res.concat(all.filter(o=>!o.pp&&o.raw>0).sort(by).slice(0,4));
  return res.slice(0,8);
}
function subPanel(ex,idx){
  const c=subsFor(ex);
  return `<div class="panel gold"><p class="sm">Aparelho ocupado? Escolha um substituto para <b>hoje</b>. Amanhã volta o original, a não ser que você toque em “Fixar no treino”.</p>`
   +(c.length?c.map(o=>{const inf=INFO[slug(o.x.n)];return `<button class="subopt" data-sub="pick" data-i="${idx}" data-lib="${o.i}">${thumb(o.x)}<span><b>${esc(o.x.n)}</b><small>${esc(inf.p.map(y=>y.label).join(', '))}</small></span></button>`;}).join(''):'<p class="muted sm">Sem substituto cadastrado.</p>')
   +`</div>`;
}
function subAct(a,idx,lib){
  const day=DAYS[cur];
  const s=state.subs=(state.subs&&state.subs.date===today)?state.subs:{date:today,map:{}};
  const m=s.map[day.id]=s.map[day.id]||{};
  if(a==='pick'){ m[idx]=LIB[lib].n; panel=null; }
  else if(a==='undo'){ delete m[idx]; }
  else if(a==='fix'){
    const item=LIB.find(x=>x.n===m[idx]);
    if(item){ delete m[idx]; s.ts=Date.now(); editList(day,list=>{ const o=Object.assign({},item); if(list[idx]) o.s=list[idx].s; list[idx]=o; },true); }
  }
  s.ts=Date.now(); save(true); render();
}

/* ---------- aba Treino ---------- */
const openEx={}; let panel=null; // panel = 'sub:idx' | 'how:idx'
function dayKey(idx){ return DAYS[cur].id+':'+idx; }
function isOpen(idx,exs){
  const k=dayKey(idx); if(k in openEx) return openEx[k];
  const day=DAYS[cur];
  const first=exs.findIndex(ex=>{const n=setsFor(ex);for(let i=0;i<n;i++) if(!entry(exKey(day,ex),i).done) return true; return false;});
  return idx===first;
}
function stepper(k,i,f,val,ph,step){
  return `<div class="stp"><button class="sb" data-step="${f}" data-k="${esc(k)}" data-i="${i}" data-d="-${step}" aria-label="Diminuir">−</button><input inputmode="decimal" data-k="${esc(k)}" data-i="${i}" data-f="${f}" value="${esc(val)}" placeholder="${esc(ph)}" aria-label="${f==='kg'?'Carga':'Repetições'} série ${i+1}"><button class="sb" data-step="${f}" data-k="${esc(k)}" data-i="${i}" data-d="${step}" aria-label="Aumentar">+</button></div>`;
}
function exCard(day,ex,idx,exs){
  const key=exKey(day,ex), n=setsFor(ex), open=isOpen(idx,exs);
  let done=0; for(let i=0;i<n;i++) if(entry(key,i).done) done++;
  const pv=prevEntry(key,0);
  const last=pv.kg?`última ${fmtKg(num(pv.kg))} kg × ${esc(pv.reps||'?')}`:'sem registro';
  const dots=Array.from({length:n},(_,i)=>`<i class="${entry(key,i).done?'on':''}"></i>`).join('');
  let h=`<section class="ex ${done===n?'done':''} ${open?'open':''} ${ex.subOf?'subbed':''} ${ex.caution?'caution':''}">
  <button class="exh" data-open="${idx}" aria-expanded="${open}">${thumb(ex)}<div class="exn"><div><span class="code">${esc(ex.c)}</span>${esc(ex.n)}</div><div class="meta"><b>${n}×${esc(ex.r)}</b> · ${last}</div></div><div class="dots">${dots}</div></button>`;
  if(!open) return h+'</section>';
  if(ex.subOf) h+=`<div class="subtag">⇄ Substituto de hoje no lugar de <b>${esc(ex.subOf)}</b> <button class="lnk" data-sub="undo" data-i="${idx}">voltar</button> · <button class="lnk" data-sub="fix" data-i="${idx}">fixar no treino</button></div>`;
  const gif=g=>`<span class="gif" data-gif="1" role="button" tabindex="0" aria-label="Ampliar demonstração"><img loading="lazy" alt="" src="img/${g}_0.jpg"><img class="b" loading="lazy" alt="" src="img/${g}_1.jpg"></span>`;
  h+=`<div class="exbody"><div class="media">${ex.g?gif(ex.g):''}${ex.g2?gif(ex.g2):''}<p class="tip">${ex.t||''}</p></div>`;
  h+=`<div class="acts">${ex.subOf?'':`<button class="chipb ${panel==='sub:'+idx?'on':''}" data-panel="sub:${idx}">⇄ Substituir</button>`}<button class="chipb ${panel==='how:'+idx?'on':''}" data-panel="how:${idx}">ⓘ Como fazer</button></div>`;
  if(panel==='sub:'+idx&&!ex.subOf) h+=subPanel(ex,idx);
  if(panel==='how:'+idx) h+=`<div class="panel">${howHtml(ex)}</div>`;
  h+=`<input class="gear" data-gear="${esc(key)}" placeholder="Ajuste do aparelho: banco 4, pino 7…" value="${esc(state.gear[key]||'')}" aria-label="Ajuste do aparelho">`;
  h+=`<div class="sets"><div class="sh"><span>série</span><span>kg</span><span>reps</span><span></span></div>`;
  for(let i=0;i<n;i++){
    const e=entry(key,i), p=prevEntry(key,i);
    h+=`<div class="set ${e.done?'on':''}"><span class="sn">${i+1}</span>${stepper(key,i,'kg',e.kg!=null&&e.kg!==''?e.kg:'',p.kg||'kg',2.5)}${stepper(key,i,'reps',e.reps!=null&&e.reps!==''?e.reps:'',p.reps||'reps',1)}<button class="ck" data-done="1" data-k="${esc(key)}" data-i="${i}" aria-label="Concluir série ${i+1}">${e.done?'✓':''}</button></div>`;
  }
  return h+'</div></div></section>';
}
function renderTreino(){
  const day=DAYS[cur], p=progress(day), exs=exList(day);
  let h=`<div class="days" role="tablist">${DAYS.map((d,i)=>{const pr=progress(d);return `<button class="dayb ${i===cur?'sel':''} ${i===todayIdx?'today':''}" data-day="${i}" role="tab" aria-selected="${i===cur}"><b>${d.tab}</b>${pr.done&&pr.done>=pr.total?'<i class="ok">✓</i>':''}</button>`;}).join('')}</div>`;
  if(state.welcome) h+=`<div class="box welcome"><h3>Bem-vindo ao app instalado</h3><p class="sm">Seus dados ficam só neste celular. Se você tem um backup, importe em <b>Perfil → Backup</b> para trazer seus treinos, cargas e personalizações.</p><div class="btnrow"><button class="btn pri" data-go="perfil">Importar backup</button><button class="btn" data-act="welcome-off">Começar do zero</button></div></div>`;
  if(todayIdx<0&&!editing) h+=`<div class="box gold"><b>Fim de semana: descanso.</b> <span class="sm muted">Abaixo, o plano de ${esc(day.title)} para consulta.</span></div>`;
  h+=`<div class="dhead"><div><h2>${esc(day.title)}</h2><div class="muted sm">${cur===todayIdx?'Hoje':WDN[cur+1][0].toUpperCase()+WDN[cur+1].slice(1)} · ${exs.length} exercícios</div></div><div class="pct"><b>${p.done}</b><span>/${p.total}</span></div></div><div class="bar"><i style="width:${p.total?Math.round(p.done/p.total*100):0}%"></i></div>`;
  (state.reminders[day.id]||[]).filter(Boolean).forEach(a=>h+=`<div class="remind">${esc(a)}</div>`);
  if(editing){
    const has=state.custom&&state.custom[day.id]&&state.custom[day.id].list;
    h+=`<div class="btnrow"><button class="btn pri" data-ed="toggle">✓ Concluir edição</button>${has?`<button class="btn ${edConfirm==='reset'?'danger':''}" data-ed="reset">${edConfirm==='reset'?'Confirmar restaurar':'Restaurar original'}</button>`:''}</div><p class="sm muted">▲ ▼ mudam a ordem. A mesma letra (A1 e A2) é super-série e segue a posição.</p>`+pickHtml();
    const raw=rawList(day); raw.forEach((ex,idx)=>{h+=editCard(Object.assign({},ex),idx,raw.length);});
    h+=`<button class="btn wide" data-ed="add">+ Adicionar exercício</button>`;
  }else{
    h+=swHtml();
    h+=`<details class="note"><summary>Como é o treino de hoje</summary><p>${esc(day.note)}</p><p>Aquecimento: 5 min de bike ou esteira e 1–2 séries leves do primeiro exercício. Exercícios com a mesma letra (A1 e A2) são super-série: faça um, depois o outro, e descanse.</p></details>`;
    exs.forEach((ex,idx)=>{h+=exCard(day,ex,idx,exs);});
    h+=`<div class="btnrow center"><button class="btn" data-ed="toggle">✎ Editar treino</button></div>`;
  }
  return h;
}

/* ---------- aba Dieta ---------- */
let mealEdit=false;
const meals=()=>state.meals||DEFAULT_MEALS;
function targets(){
  const p=state.profile,w=num(p.peso)||80,h=num(p.altura)||175,a=num(p.idade)||30;
  let bmr=10*w+6.25*h-5*a+(p.sexo==='f'?-161:5);
  let kcal=bmr*1.45*({massa:1.08,definir:0.82,recomp:0.95,manter:1}[p.obj]||1);
  kcal=Math.max(kcal,bmr*1.05);
  const pg={massa:1.9,definir:2.2,recomp:2.0,manter:1.6}[p.obj]||2;
  const pr=Math.round(w*pg), g=Math.round(w*0.8), c=Math.max(0,Math.round((kcal-pr*4-g*9)/4));
  return {kcal:Math.round(kcal/10)*10,p:pr,g:g,c:c,has:!!num(p.peso)};
}
function renderDieta(){
  const L=meals(), m=(state.logs[today]&&state.logs[today].__meals)||{}, t=targets();
  const got=L.reduce((a,x)=>a+(m[x.id]?num(x.p):0),0);
  let h=`<div class="dhead"><div><h2>Dieta</h2><div class="muted sm">Marque cada refeição que fizer hoje</div></div><div class="pct"><b>${got}</b><span>/${t.p} g</span></div></div><div class="bar ${got>=t.p*0.9?'ok':''}"><i style="width:${Math.min(100,Math.round(got/t.p*100))}%"></i></div>`;
  h+=`<div class="macros"><div><b>${t.kcal}</b><span>kcal</span></div><div><b>${t.p}</b><span>proteína g</span></div><div><b>${t.c}</b><span>carbo g</span></div><div><b>${t.g}</b><span>gordura g</span></div></div>`;
  if(!t.has) h+=`<p class="sm muted">Metas estimadas. Preencha peso, altura e idade em <button class="lnk" data-go="perfil">Perfil</button> para calcular as suas.</p>`;
  if(mealEdit){
    L.forEach((x,i)=>{h+=`<section class="box"><div class="grid3"><label>Refeição<input data-mf="n" data-mi="${i}" value="${esc(x.n)}"></label><label>Hora<input type="time" data-mf="t" data-mi="${i}" value="${esc(x.t)}"></label><label>Prot. g<input inputmode="numeric" data-mf="p" data-mi="${i}" value="${esc(x.p)}"></label></div><label>O que comer<textarea rows="2" data-mf="d" data-mi="${i}">${esc(x.d||'')}</textarea></label><div class="btnrow"><button class="btn sm" data-act="meal-del" data-mi="${i}">Excluir</button></div></section>`;});
    h+=`<label class="box">Dicas e trocas (uma por linha)<textarea rows="5" id="diettips">${esc(state.dietTips)}</textarea></label><div class="btnrow"><button class="btn" data-act="meal-add">+ Refeição</button><button class="btn pri" data-act="meal-edit">✓ Concluir</button></div>`;
  }else{
    L.forEach(x=>{const on=!!m[x.id];h+=`<button class="meal ${on?'on':''}" data-meal="${esc(x.id)}"><span class="when">${esc(x.t)}</span><span class="mi"><b>${esc(x.n)}</b>${x.d?`<small>${esc(x.d)}</small>`:''}<em>≈ ${esc(x.p)} g de proteína</em></span><span class="ck">${on?'✓':''}</span></button>`;});
    const tips=(state.dietTips||'').split('\n').map(s=>s.trim()).filter(Boolean);
    if(tips.length) h+=`<div class="box"><h3>Dicas e trocas</h3><ul class="tight">${tips.map(s=>`<li>${esc(s)}</li>`).join('')}</ul></div>`;
    h+=`<div class="btnrow center"><button class="btn" data-act="meal-edit">✎ Editar refeições</button></div>`;
  }
  return h;
}

/* ---------- gráficos ---------- */
function bars(vals,labels,fv,color){
  const n=vals.length; if(!n) return '';
  const W=320,H=110,mx=Math.max.apply(null,vals.concat([1])),slot=(W-16)/n,bw=Math.min(28,slot-6);
  let s=`<svg viewBox="0 0 ${W} ${H+20}" class="chart" role="img" aria-label="Gráfico de barras">`;
  vals.forEach((v,i)=>{const x=8+i*slot+(slot-bw)/2,hh=Math.round(v/mx*(H-18)),y=H-hh;
    s+=`<rect x="${x}" y="${y}" width="${bw}" height="${hh}" rx="4" style="fill:${i===n-1?'var(--gold)':(color||'var(--red)')}"/>${v?`<text x="${x+bw/2}" y="${y-4}" text-anchor="middle" class="cv">${fv(v)}</text>`:''}<text x="${x+bw/2}" y="${H+14}" text-anchor="middle" class="cl">${labels[i]}</text>`;});
  return s+'</svg>';
}
function lineChart(vals,labels,fv){
  const n=vals.length; if(n<2) return '';
  const W=320,H=110,mn=Math.min.apply(null,vals),mx=Math.max.apply(null,vals),rg=(mx-mn)||1,px=i=>18+i*(W-36)/(n-1),py=v=>H-14-((v-mn)/rg)*(H-34);
  let s=`<svg viewBox="0 0 ${W} ${H+20}" class="chart" role="img" aria-label="Gráfico de linha"><polyline fill="none" style="stroke:var(--red)" stroke-width="2.5" stroke-linejoin="round" points="${vals.map((v,i)=>px(i)+','+py(v)).join(' ')}"/>`;
  vals.forEach((v,i)=>{ s+=`<circle cx="${px(i)}" cy="${py(v)}" r="3.5" style="fill:${i===n-1?'var(--gold)':'var(--red)'}"/>`;
    if(n<=8||i===0||i===n-1||v===mx) s+=`<text x="${px(i)}" y="${py(v)-8}" text-anchor="middle" class="cv">${fv(v)}</text>`;
    if(n<=8||i===0||i===n-1) s+=`<text x="${px(i)}" y="${H+14}" text-anchor="middle" class="cl">${labels[i]}</text>`; });
  return s+'</svg>';
}

/* ---------- aba Evolução ---------- */
function weekStart(ds){const d=pdate(ds);d.setDate(d.getDate()-((d.getDay()+6)%7));return dateKey(d);}
function sessionDates(){return Object.keys(state.logs).filter(d=>{const l=state.logs[d];return Object.keys(l).some(k=>k[0]!=='_'&&Array.isArray(l[k])&&l[k].some(s=>s&&s.done));}).sort();}
function doneSets(d){const out=[];const l=state.logs[d]||{};Object.keys(l).forEach(k=>{if(k[0]==='_'||!Array.isArray(l[k]))return;l[k].forEach(s=>{if(s&&s.done)out.push({k:k,kg:num(s.kg),reps:parseInt(s.reps)||0});});});return out;}
function weekStreak(){
  const sd=sessionDates(); let streak=0, w=weekStart(today);
  for(let i=0;i<52;i++){ const a=addDays(w,-7*i), b=addDays(a,6), c=sd.filter(d=>d>=a&&d<=b).length;
    if(i===0&&c<4) continue; if(c>=4) streak++; else break; }
  return streak;
}
function topSet(dt,key){
  const l=(state.logs[dt]||{})[key]||[]; let best=null;
  l.forEach(x=>{ if(!x) return; const kg=num(x.kg),r=parseInt(x.reps); if(!(kg>0)) return; if(!best||kg>best.kg||(kg===best.kg&&r>(best.reps||0))) best={kg:kg,reps:r||0}; });
  return best;
}
const GOAL={peito:10,dorsal:10,costas_meio:6,ombro_a:6,ombro_l:10,ombro_p:8,biceps:10,triceps:10,antebraco:8,trapezio:4,abdomen:6,quadriceps:6,posterior:6,gluteo:6,panturrilha:6,lombar:3,tibial:3};
function coverage(from){const g={};sessionDates().forEach(d=>{if(d<from)return;doneSets(d).forEach(s=>{const inf=INFO[s.k];if(!inf)return;inf.p.forEach(p=>{g[p.id]=(g[p.id]||0)+1;});});});return g;}
function cmpRows(rows,a,b){
  return rows.map(r=>{const x=a[r[0]],y=b[r[0]];if(x==null||y==null)return'';const dv=Math.round((y-x)*10)/10;const cls=dv===0||!r[1]?'':(dv*r[1]>0?'up':'dn');const dec=r[2]!=null?r[2]:1;
   return `<tr><td>${esc(r[3]||r[0])}</td><td>${(+x).toFixed(dec)}</td><td>${(+y).toFixed(dec)}</td><td class="${cls}">${dv>0?'+':''}${dv===0?'0':dv.toFixed(dec)}</td></tr>`;}).join('');
}
function avalHtml(){
  const A=state.aval.slice().sort((p,q)=>p.d<q.d?-1:1); if(!A.length) return '';
  const b=A[A.length-1], a=A.length>1?A[A.length-2]:null;
  const d=(k,u)=>a&&a[k]!=null&&b[k]!=null?`<i class="${(b[k]-a[k])*(k==='mm'?1:-1)>0?'up':'dn'}">${b[k]-a[k]>0?'+':''}${fmtKg(b[k]-a[k])}${u}</i>`:'';
  let h=`<div class="box"><h3>Avaliação física <span class="muted sm">${dm(b.d)}</span></h3><div class="kpis"><div><span>Peso</span><b>${fmtKg(b.peso)}</b>${d('peso',' kg')}</div><div><span>Gordura</span><b>${fmtKg(b.gord)}%</b>${d('gord','')}</div><div><span>Massa magra</span><b>${fmtKg(b.mm)}</b>${d('mm',' kg')}</div></div>`;
  if(a){
    const head=`<thead><tr><th></th><th>${dm(a.d)}</th><th>${dm(b.d)}</th><th>Δ</th></tr></thead>`;
    h+=`<details><summary>Comparar com ${dm(a.d)}</summary><table class="cmp">${head}<tbody>${cmpRows([['peso',-1,1,'Peso (kg)'],['gord',-1,1,'% gordura'],['mg',-1,1,'Massa gorda (kg)'],['mm',1,1,'Massa magra (kg)'],['dobras',-1,1,'Soma das dobras (mm)'],['imc',0,1,'IMC'],['rcq',0,2,'Cintura-quadril']],a,b)}</tbody></table></details>`;
    const cg={'Ombros':1,'Cintura':-1,'Abdômen':-1};
    if(a.c&&b.c) h+=`<details><summary>Circunferências (cm)</summary><table class="cmp">${head}<tbody>${cmpRows(Object.keys(b.c).map(k=>[k,cg[k]||0]),a.c,b.c)}</tbody></table></details>`;
    if(a.f&&b.f) h+=`<details><summary>Dobras cutâneas (mm)</summary><table class="cmp">${head}<tbody>${cmpRows(Object.keys(b.f).map(k=>[k,-1]),a.f,b.f)}</tbody></table></details>`;
    h+=`<div class="two"><div><p class="cap">% gordura</p>${lineChart(A.map(x=>x.gord),A.map(x=>dm(x.d)),v=>fmtKg(v))}</div><div><p class="cap">Massa magra</p>${lineChart(A.map(x=>x.mm),A.map(x=>dm(x.d)),v=>fmtKg(v))}</div></div>`;
  }
  return h+'</div>';
}
function renderEvo(){
  const sd=sessionDates(), all=sd.reduce((a,d)=>a.concat(doneSets(d)),[]), vol=all.reduce((a,s)=>a+s.kg*s.reps,0);
  let h=`<div class="dhead"><div><h2>Evolução</h2></div></div>`;
  h+=`<div class="stats"><div><b>${sd.length}</b><span>treinos</span></div><div><b>${all.length}</b><span>séries</span></div><div><b>${vol>=1000?fmtKg(vol/1000)+' t':Math.round(vol)+' kg'}</b><span>carga total</span></div><div><b>${weekStreak()}</b><span>sem. seguidas</span></div></div>`;
  // calendário
  const w0=weekStart(today); let cal='';
  for(let i=7;i>=0;i--){ const a=addDays(w0,-7*i); let row=''; for(let j=0;j<7;j++){ const d=addDays(a,j); row+=`<i class="${sd.indexOf(d)>=0?'on':''} ${d===today?'now':''}"></i>`; } cal+=`<div class="wk">${row}</div>`; }
  h+=`<div class="box"><h3>Calendário</h3><div class="calh"><span>S</span><span>T</span><span>Q</span><span>Q</span><span>S</span><span>S</span><span>D</span></div><div class="cal">${cal}</div><p class="cap">Últimas 8 semanas. Vermelho = dia treinado.</p></div>`;
  h+=avalHtml();
  // carga nos aparelhos
  const seen={}; Object.keys(state.logs).forEach(dt=>Object.keys(state.logs[dt]).forEach(k=>{ if(k[0]==='_') return; if(topSet(dt,k)) seen[k]=1; }));
  const keys=Object.keys(seen).sort((a,b)=>(EXNAME[a]||a).localeCompare(EXNAME[b]||b,'pt'));
  h+='<div class="box"><h3>Carga nos aparelhos</h3>';
  if(!keys.length) h+='<p class="muted sm">Anote as cargas nas séries e elas aparecem aqui.</p>';
  else{
    const sel=keys.indexOf(state.settings.evoex)>=0?state.settings.evoex:keys[0];
    h+=`<select id="evoex" aria-label="Exercício">${keys.map(k=>`<option value="${esc(k)}" ${k===sel?'selected':''}>${esc(EXNAME[k]||k.replace(/-/g,' '))}</option>`).join('')}</select>`;
    const pts=Object.keys(state.logs).sort().map(dt=>({dt:dt,t:topSet(dt,sel)})).filter(x=>x.t), lp=pts.slice(-12);
    h+=lineChart(lp.map(x=>x.t.kg),lp.map(x=>dm(x.dt)),v=>fmtKg(v))||`<p class="muted sm">Um registro até agora: ${fmtKg(pts[0].t.kg)} kg × ${pts[0].t.reps}.</p>`;
    const dts=Object.keys(state.logs).sort();
    h+=`<details><summary>Todos os aparelhos</summary><table class="cmp loads"><thead><tr><th>Aparelho</th><th>início</th><th>atual</th><th>Δ</th><th>recorde</th></tr></thead><tbody>${keys.map(k=>{const p=dts.map(dt=>topSet(dt,k)).filter(Boolean);const f=p[0].kg,l=p[p.length-1].kg,b=Math.max.apply(null,p.map(x=>x.kg)),dv=Math.round((l-f)*10)/10;return `<tr><td>${esc(EXNAME[k]||k)}</td><td>${fmtKg(f)}</td><td>${fmtKg(l)}</td><td class="${dv>0?'up':dv<0?'dn':''}">${dv>0?'+':''}${fmtKg(dv)}</td><td>${fmtKg(b)}</td></tr>`;}).join('')}</tbody></table></details>`;
  }
  h+='</div>';
  // tempo e volume
  const ss=state.sessions.filter(x=>x.ms>3*60000&&x.ms<4*3600000).sort((a,b)=>a.id-b.id);
  h+='<div class="box"><h3>Tempo de treino</h3>';
  if(!ss.length) h+='<p class="muted sm">Toque em “Iniciar treino” (ou marque a primeira série) e em “Finalizar” no fim.</p>';
  else{ const l=ss.slice(-10), avg=ss.reduce((a,x)=>a+x.ms,0)/ss.length; h+=bars(l.map(x=>Math.round(x.ms/60000)),l.map(x=>dm(x.date)),v=>v+'′')+`<p class="cap">Média ${fmtHMS(avg)} · ${ss.length} treinos cronometrados</p>`; }
  h+='</div>';
  const ws=[]; for(let i=7;i>=0;i--) ws.push(addDays(w0,-7*i));
  const wv=ws.map(a=>sd.filter(d=>d>=a&&d<=addDays(a,6)).reduce((s,d)=>s+doneSets(d).reduce((t,x)=>t+x.kg*x.reps,0),0));
  if(wv.some(Boolean)) h+=`<div class="box"><h3>Carga por semana</h3>${bars(wv,ws.map(dm),v=>v>=1000?fmtKg(v/1000)+'t':Math.round(v))}<p class="cap">Soma de carga × repetições (kg).</p></div>`;
  // cobertura muscular
  const per=state.settings.cov==='28'?28:7, mult=per/7, g=coverage(addDays(today,-(per-1)));
  h+=`<div class="box"><h3>Séries por músculo</h3><div class="seg"><button class="${per===7?'on':''}" data-cov="7">7 dias</button><button class="${per===28?'on':''}" data-cov="28">4 semanas</button></div>`
   +Object.keys(GOAL).map(id=>{const c=g[id]||0,goal=Math.round(GOAL[id]*mult);return `<div class="mbar"><span>${esc(MUS[id])}</span><div class="bar sm ${c>=goal?'ok':''}"><i style="width:${Math.min(100,Math.round(c/goal*100))}%"></i></div><b>${c}<small>/${goal}</small></b></div>`;}).join('')
   +`<p class="cap">Verde: chegou à meta de séries do período (músculo principal do exercício).</p></div>`;
  // peso
  const wmap={}; state.aval.forEach(x=>{if(x.peso)wmap[x.d]=x.peso;}); Object.keys(state.weights||{}).forEach(d=>{const v=num(state.weights[d]);if(v>0)wmap[d]=v;});
  const wd=Object.keys(wmap).sort().slice(-12);
  h+=`<div class="box"><h3>Peso corporal</h3><div class="wrow"><input id="peso" inputmode="decimal" placeholder="kg" value="${esc(state.weights[today]||'')}" aria-label="Peso de hoje"><span class="sm muted">peso de hoje · 1x por semana, mesmo horário</span></div>${wd.length>=2?lineChart(wd.map(d=>wmap[d]),wd.map(dm),v=>fmtKg(v)):''}</div>`;
  return h;
}

/* ---------- aba Marcos ---------- */
const ICO={flag:'<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',dumbbell:'<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',bolt:'<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',medal:'<circle cx="12" cy="9" r="5"/><path d="M8.5 13.5L7 21l5-3 5 3-1.5-7.5"/>',shield:'<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',crown:'<path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z"/>',calendar:'<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>',flame:'<path d="M12 3c1 3.5 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>',trophy:'<path d="M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H4v1a3 3 0 0 0 4 3M16 6h4v1a3 3 0 0 1-4 3M12 13v4M8 20h8"/>',star:'<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',utensils:'<path d="M7 3v8a2 2 0 0 0 2 2v8M11 3v8a2 2 0 0 1-2 2M17 21V3c-2.5 1.5-3.5 4-3.5 7.5V14H17"/>',body:'<circle cx="12" cy="5" r="2"/><path d="M12 8v7M6 10l6 2 6-2M9 21l3-6 3 6"/>',scale:'<path d="M4 5h16v14H4zM8 9a4 4 0 0 1 8 0M12 9l2-2"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',lock:'<path d="M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3"/>'};
const ico=(n,s)=>`<svg viewBox="0 0 24 24" width="${s||22}" height="${s||22}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[n]||ICO.star}</svg>`;
const TITLES=[[0,'Calouro','flag'],[1,'Primeiro passo','star'],[5,'Aquecendo','flame'],[10,'Frequentador','bolt'],[25,'Rato de academia','dumbbell'],[50,'Máquina','shield'],[100,'Monstro','crown']];
function gainOver(min){const dts=Object.keys(state.logs).sort();return Object.keys(EXNAME).some(k=>{const p=dts.map(d=>topSet(d,k)).filter(Boolean);return p.length>=2&&p[p.length-1].kg-p[0].kg>=min;});}
const BADGES=[
 {t:'Primeiro treino',i:'flag',d:'Conclua sua primeira série.',f:()=>sessionDates().length>=1},
 {t:'5 treinos',i:'dumbbell',d:'Treine em 5 dias diferentes.',f:()=>sessionDates().length>=5},
 {t:'10 treinos',i:'bolt',d:'Treine em 10 dias diferentes.',f:()=>sessionDates().length>=10},
 {t:'25 treinos',i:'medal',d:'Treine em 25 dias diferentes.',f:()=>sessionDates().length>=25},
 {t:'50 treinos',i:'shield',d:'Treine em 50 dias diferentes.',f:()=>sessionDates().length>=50},
 {t:'100 treinos',i:'crown',d:'Treine em 100 dias diferentes.',f:()=>sessionDates().length>=100},
 {t:'Semana completa',i:'calendar',d:'Treine de segunda a sexta na mesma semana.',f:()=>{const sd=sessionDates();return sd.some(d=>{const a=weekStart(d);return [0,1,2,3,4].every(i=>sd.indexOf(addDays(a,i))>=0);});}},
 {t:'4 semanas seguidas',i:'flame',d:'Treine 4 ou mais dias por semana, 4 semanas seguidas.',f:()=>weekStreak()>=4},
 {t:'+5 kg em um exercício',i:'trophy',d:'Aumente 5 kg em qualquer exercício.',f:()=>gainOver(5)},
 {t:'+10 kg em um exercício',i:'trophy',d:'Aumente 10 kg em qualquer exercício.',f:()=>gainOver(10)},
 {t:'Treino cronometrado',i:'clock',d:'Finalize um treino com o cronômetro.',f:()=>state.sessions.length>=1},
 {t:'Dieta completa',i:'utensils',d:'Marque todas as refeições de um mesmo dia.',f:()=>Object.keys(state.logs).some(d=>{const m=(state.logs[d]||{}).__meals;return m&&meals().every(x=>m[x.id]);})},
 {t:'Corpo todo na semana',i:'body',d:'Treine 10 ou mais músculos em 7 dias.',f:()=>Object.keys(coverage(addDays(today,-6))).length>=10},
 {t:'4 pesagens',i:'scale',d:'Registre seu peso em 4 dias diferentes.',f:()=>Object.keys(state.weights||{}).filter(d=>num(state.weights[d])>0).length>=4}
];
function renderMarcos(){
  const n=sessionDates().length; let ci=0; TITLES.forEach((t,i)=>{if(n>=t[0])ci=i;});
  const cu=TITLES[ci],nx=TITLES[ci+1],earned=BADGES.filter(b=>b.f()).length;
  let h=`<div class="dhead"><div><h2>Marcos</h2></div></div><div class="hero"><span class="medal on big">${ico(cu[2],40)}</span><div><div class="cap">SEU TÍTULO</div><div class="bigt">${esc(cu[1])}</div><div class="sm muted">${n} treino${n===1?'':'s'} · ${earned} de ${BADGES.length} conquistas</div></div></div>`;
  h+=nx?`<div class="box"><p class="sm">Próximo título: <b>${esc(nx[1])}</b> com ${nx[0]} treinos. Faltam ${nx[0]-n}.</p><div class="bar"><i style="width:${Math.round((n-cu[0])/(nx[0]-cu[0])*100)}%"></i></div></div>`:'<div class="box"><p class="sm">Título máximo. Agora é manter o nível.</p></div>';
  h+=`<div class="box"><h3>Títulos</h3><div class="ladder">${TITLES.map((t,i)=>`<div class="rung ${i<=ci?'on':''}"><span class="medal ${i<=ci?'on':''}">${ico(i<=ci?t[2]:'lock',18)}</span><span>${esc(t[1])}</span><i>${t[0]?t[0]+' treinos':'início'}</i></div>`).join('')}</div></div>`;
  h+=`<div class="box"><h3>Conquistas</h3><div class="trophies">${BADGES.map(b=>{const on=b.f();return `<div class="trophy ${on?'on':''}"><span class="medal ${on?'on':''}">${ico(on?b.i:'lock',20)}</span><div><b>${esc(b.t)}</b><small>${esc(b.d)}</small></div></div>`;}).join('')}</div></div>`;
  return h;
}

/* ---------- aba Perfil ---------- */
let importConfirm=null;
function renderPerfil(){
  const p=state.profile,t=targets(),R=state.reminders||{};
  const ini=((p.nome||'?').trim()[0]||'?').toUpperCase();
  let h=`<div class="pcard"><div class="avatar">${esc(ini)}</div><div><div class="pname">${esc(p.nome||'Atleta')}</div><div class="sm muted">${[p.idade?p.idade+' anos':'',p.altura?p.altura+' cm':'',p.peso?fmtKg(num(p.peso))+' kg':''].filter(Boolean).join(' · ')||'Preencha seus dados abaixo'}</div></div></div>`;
  h+=`<details class="box" open><summary><h3>Dados pessoais</h3></summary><div class="grid2"><label>Nome<input data-pf="nome" value="${esc(p.nome)}"></label><label>Idade<input data-pf="idade" inputmode="numeric" value="${esc(p.idade)}"></label><label>Altura (cm)<input data-pf="altura" inputmode="numeric" value="${esc(p.altura)}"></label><label>Peso (kg)<input data-pf="peso" inputmode="decimal" value="${esc(p.peso)}"></label><label>Sexo<select data-pf="sexo"><option value="m" ${p.sexo!=='f'?'selected':''}>Masculino</option><option value="f" ${p.sexo==='f'?'selected':''}>Feminino</option></select></label><label>Objetivo<select data-pf="obj">${[['definir','Definir'],['recomp','Recomposição'],['massa','Ganhar massa'],['manter','Manter']].map(o=>`<option value="${o[0]}" ${p.obj===o[0]?'selected':''}>${o[1]}</option>`).join('')}</select></label></div><p class="cap">Metas estimadas: ${t.kcal} kcal · ${t.p} g proteína · ${t.c} g carbo · ${t.g} g gordura.</p></details>`;
  h+=`<details class="box"><summary><h3>Lembretes por dia</h3></summary><p class="cap">Aparecem no topo do treino do dia. Um por linha.</p>${DAYS.map(d=>`<label>${d.tab}<textarea rows="2" data-rem="${d.id}">${esc((R[d.id]||[]).join('\n'))}</textarea></label>`).join('')}</details>`;
  h+=`<details class="box"><summary><h3>Treino</h3></summary><label>Descanso automático depois de cada série<select id="restsel">${[45,60,90,120,150,180].map(s=>`<option value="${s}" ${+state.settings.rest===s?'selected':''}>${s<120?s+' s':(s/60).toString().replace('.',',')+' min'}</option>`).join('')}<option value="0" ${+state.settings.rest===0?'selected':''}>Desligado</option></select></label><label class="tog"><input type="checkbox" id="ramp" ${state.settings.ramp?'checked':''}> Uma série a menos nos exercícios de braço (semanas de adaptação)</label></details>`;
  h+=`<div class="box gold"><h3>Backup</h3><p class="sm">Seus dados ficam só neste celular. Faça um backup de vez em quando e guarde o arquivo no WhatsApp ou no Drive: se limpar os dados do Chrome ou trocar de celular, é ele que recupera tudo.</p><div class="btnrow"><button class="btn pri" data-act="export">⬇ Exportar backup</button><label class="btn">⬆ Importar backup<input type="file" id="importf" accept=".json,application/json" hidden></label></div>${importConfirm?`<div class="panel gold"><p class="sm">Importar <b>${esc(importConfirm.name)}</b>? Isso <b>substitui</b> os dados atuais deste celular (${importConfirm.info}).</p><div class="btnrow"><button class="btn pri" data-act="import-ok">Substituir</button><button class="btn" data-act="import-cancel">Cancelar</button></div></div>`:''}<p class="cap" id="pst">Último backup: ${state.settings.lastBackup?dm(state.settings.lastBackup):'nunca'}</p></div>`;
  h+=`<div class="box"><h3>Sobre</h3><p class="sm">Versão <b>${VERSION}</b> · <span id="upd">${updReady?'<button class="lnk" data-act="update">nova versão pronta: atualizar</button>':'<button class="lnk" data-act="check">procurar atualização</button>'}</span></p><p class="cap">Imagens dos exercícios: free-exercise-db (domínio público). Este app não substitui médico, nutricionista ou educador físico.</p></div>`;
  return h;
}
function exportBackup(){
  flush();
  const data=JSON.stringify(Object.assign({},state,{app:'treino-monstrao',exported:new Date().toISOString()}));
  const name='treino-backup-'+today+'.json';
  state.settings.lastBackup=today; save(true);
  try{
    const file=new File([data],name,{type:'application/json'});
    if(navigator.canShare&&navigator.canShare({files:[file]})){ navigator.share({files:[file],title:'Backup do treino'}).catch(()=>download(data,name)); render(); return; }
  }catch(e){}
  download(data,name); render();
}
function download(data,name){ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([data],{type:'application/json'})); a.download=name; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000); toast('Backup salvo em Downloads'); }
function readImport(file){
  const r=new FileReader();
  r.onload=()=>{ try{ const d=JSON.parse(r.result); if(!d||typeof d!=='object'||!('logs' in d)) throw 0;
      const n=Object.keys(d.logs||{}).length; importConfirm={name:file.name,data:d,info:n+' dia'+(n===1?'':'s')+' de treino no arquivo'}; render();
    }catch(e){ toast('Esse arquivo não é um backup válido.'); } };
  r.readAsText(file);
}

/* ---------- casca ---------- */
const NAV=[['treino','Treino','dumbbell'],['dieta','Dieta','utensils'],['evo','Evolução','chart'],['marcos','Marcos','trophy'],['perfil','Perfil','user']];
ICO.chart='<path d="M3 20h18M5 16l4-5 4 3 6-8"/>'; ICO.user='<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.5-6 8-6s8 2 8 6"/>';
function render(){
  refreshNames();
  $('#nav').innerHTML=NAV.map(n=>`<button class="nv" data-go="${n[0]}" aria-current="${tab===n[0]?'page':'false'}">${ico(n[2],22)}<span>${n[1]}</span></button>`).join('');
  const d=new Date(); $('#hdate').textContent=WDN[d.getDay()]+', '+d.getDate()+'/'+String(d.getMonth()+1).padStart(2,'0');
  $('#main').innerHTML=tab==='dieta'?renderDieta():tab==='evo'?renderEvo():tab==='marcos'?renderMarcos():tab==='perfil'?renderPerfil():renderTreino();
}
let toastT=null;
function toast(msg){ const t=$('#toast'); t.textContent=msg; t.hidden=false; clearTimeout(toastT); toastT=setTimeout(()=>{t.hidden=true;},2600); }

/* ---------- eventos ---------- */
document.addEventListener('click',e=>{
  const T=e.target;
  const go=T.closest('[data-go]'); if(go){ tab=go.dataset.go; editing=false; panel=null; mealEdit=false; render(); window.scrollTo(0,0); return; }
  const dy=T.closest('[data-day]'); if(dy){ cur=+dy.dataset.day; panel=null; editing=false; render(); return; }
  const sb=T.closest('[data-sub]'); if(sb){ subAct(sb.dataset.sub,+sb.dataset.i,+sb.dataset.lib); return; }
  const ed=T.closest('[data-ed]'); if(ed){ edAct(ed.dataset.ed,+ed.dataset.i); return; }
  const pn=T.closest('[data-panel]'); if(pn){ panel=panel===pn.dataset.panel?null:pn.dataset.panel; render(); return; }
  const op=T.closest('[data-open]'); if(op){ const i=+op.dataset.open, exs=exList(DAYS[cur]); openEx[dayKey(i)]=!isOpen(i,exs); panel=null; render(); return; }
  const g=T.closest('[data-gif]'); if(g){ g.classList.toggle('big'); return; }
  const sw=T.closest('[data-sw]'); if(sw){ swAct(sw.dataset.sw); return; }
  const st=T.closest('[data-step]');
  if(st){ const k=st.dataset.k,i=+st.dataset.i,f=st.dataset.step,dlt=num(st.dataset.d); const e0=entry(k,i),p=prevEntry(k,i);
    const base=num(e0[f]!=null&&e0[f]!==''?e0[f]:p[f]); setVal(k,i,{[f]:String(Math.max(0,Math.round((base+dlt)*10)/10))}); render(); return; }
  const dn=T.closest('[data-done]');
  if(dn){ const k=dn.dataset.k,i=+dn.dataset.i,e0=entry(k,i),was=!!e0.done,p=prevEntry(k,i);
    const patch={done:!was}; if(!was){ if(!e0.kg&&p.kg) patch.kg=p.kg; if(!e0.reps&&p.reps) patch.reps=p.reps; }
    setVal(k,i,patch);
    if(!was){ try{navigator.vibrate&&navigator.vibrate(30);}catch(x){}
      if(!state.sw&&cur===todayIdx){ startSw(); save(); }
      if(+state.settings.rest) startRest(+state.settings.rest);
      const day=DAYS[cur], exs=exList(day), idx=exs.findIndex(x=>exKey(day,x)===k);
      if(idx>=0){ const n=setsFor(exs[idx]); let all=true; for(let j=0;j<n;j++) if(!entry(k,j).done) all=false;
        if(all){ openEx[dayKey(idx)]=false; const nx=exs.findIndex((x,j)=>j>idx&&!Array.from({length:setsFor(x)}).every((_,s)=>entry(exKey(day,x),s).done)); if(nx>=0) openEx[dayKey(nx)]=true; } } }
    render(); return; }
  const ml=T.closest('[data-meal]'); if(ml){ state.logs[today]=state.logs[today]||{}; const m=state.logs[today].__meals=state.logs[today].__meals||{}; m[ml.dataset.meal]=!m[ml.dataset.meal]; save(); render(); return; }
  const cv=T.closest('[data-cov]'); if(cv){ state.settings.cov=cv.dataset.cov; save(); render(); return; }
  if(T.closest('#radd')){ restEnd+=30000; restTotal+=30; restTick(); return; }
  if(T.closest('#rskip')){ stopRest(); return; }
  const ac=T.closest('[data-act]'); if(!ac) return;
  const a=ac.dataset.act;
  if(a==='welcome-off'){ state.welcome=false; save(true); render(); }
  else if(a==='meal-edit'){ if(!state.meals) state.meals=DEFAULT_MEALS.map(x=>Object.assign({},x)); mealEdit=!mealEdit; save(true); render(); }
  else if(a==='meal-add'){ state.meals.push({id:'m'+Date.now(),t:'12:00',n:'Nova refeição',p:20,d:''}); save(true); render(); }
  else if(a==='meal-del'){ state.meals.splice(+ac.dataset.mi,1); save(true); render(); }
  else if(a==='export') exportBackup();
  else if(a==='import-cancel'){ importConfirm=null; render(); }
  else if(a==='import-ok'&&importConfirm){ state=norm(importConfirm.data); state.welcome=false; importConfirm=null; save(true); toast('Backup importado ✓'); tab='treino'; render(); }
  else if(a==='check'){ checkUpdate(true); }
  else if(a==='update'){ applyUpdate(); }
});
document.addEventListener('input',e=>{
  const el=e.target, ds=el.dataset||{};
  if(el.id==='peso'){ state.weights[today]=el.value.replace(',','.'); save(); return; }
  if(el.id==='pkname'&&pick){ pick.name=el.value; return; }
  if(el.id==='pks'&&pick){ pick.s=el.value; return; }
  if(el.id==='pkr'&&pick){ pick.r=el.value; return; }
  if(el.id==='diettips'){ state.dietTips=el.value; save(); return; }
  if(ds.eds!==undefined){ const i=+ds.eds; editList(DAYS[cur],l=>{ if(l[i]) l[i].s=Math.max(1,Math.min(10,parseInt(el.value)||1)); },true); return; }
  if(ds.edr!==undefined){ const i=+ds.edr; editList(DAYS[cur],l=>{ if(l[i]) l[i].r=el.value; },true); return; }
  if(ds.gear){ state.gear[ds.gear]=el.value; save(); return; }
  if(ds.mf){ const m=state.meals[+ds.mi]; if(m){ m[ds.mf]=ds.mf==='p'?num(el.value):el.value; save(); } return; }
  if(ds.pf){ state.profile[ds.pf]=el.value; save(); return; }
  if(ds.rem){ state.reminders[ds.rem]=el.value.split('\n'); save(); return; }
  if(ds.f){ setVal(ds.k,+ds.i,{[ds.f]:el.value.replace(',','.')}); }
});
document.addEventListener('change',e=>{
  const el=e.target;
  if(el.id==='ramp'){ state.settings.ramp=el.checked; save(true); render(); }
  else if(el.id==='restsel'){ state.settings.rest=+el.value; save(true); }
  else if(el.id==='pksel'&&pick){ const v=+el.value; pick.sel=v; if(v>=0){ pick.s=LIB[v].s; pick.r=LIB[v].r; pick.name=LIB[v].n; } render(); }
  else if(el.id==='evoex'){ state.settings.evoex=el.value; save(); render(); }
  else if(el.id==='importf'&&el.files&&el.files[0]){ readImport(el.files[0]); el.value=''; }
  else if(el.dataset&&el.dataset.pf){ render(); }
});
document.addEventListener('error',e=>{const t=e.target;if(t&&t.tagName==='IMG'){ if(t.parentNode&&t.parentNode.classList&&t.parentNode.classList.contains('gif'))t.parentNode.style.display='none'; else t.style.visibility='hidden'; }},true);

/* ---------- atualização (service worker) ---------- */
let updReady=false,reg=null;
function checkUpdate(manual){ if(!reg){ if(manual) toast('Atualização só funciona no app instalado.'); return; } reg.update().then(()=>{ if(manual&&!updReady) toast('Você já está na versão mais nova.'); }).catch(()=>{ if(manual) toast('Sem internet para procurar atualização.'); }); }
function showUpd(){ updReady=true; $('#updbar').hidden=false; if(tab==='perfil') render(); }
function applyUpdate(){ flush(); if(reg&&reg.waiting) reg.waiting.postMessage('skip'); else location.reload(); }
if('serviceWorker' in navigator&&location.protocol==='https:'){
  navigator.serviceWorker.register('sw.js').then(r=>{ reg=r;
    if(r.waiting&&navigator.serviceWorker.controller) showUpd();
    r.addEventListener('updatefound',()=>{ const nw=r.installing; nw&&nw.addEventListener('statechange',()=>{ if(nw.state==='installed'&&navigator.serviceWorker.controller) showUpd(); }); });
    setInterval(()=>r.update().catch(()=>{}),60*60*1000);
  }).catch(()=>{});
  let reloading=false; navigator.serviceWorker.addEventListener('controllerchange',()=>{ if(reloading) return; reloading=true; location.reload(); });
}

render();
if(state.sw&&state.sw.run===undefined) state.sw=null;
