/* Mind Games — Trivia · Would You Rather · Truth or Dare
   Theme: Cozy party night. Icons come from icons.js (icon(name, cls, color)). */
'use strict';

// ---------- constants ----------
const CATS = {
  science:   {name:'Science',          ic:'science',   c:'#7fd1a8'},
  history:   {name:'History',          ic:'history',   c:'#f2a64a'},
  geography: {name:'Geography',        ic:'geography', c:'#5fc0cc'},
  art:       {name:'Art & Literature', ic:'art',       c:'#ff6f91'},
  screen:    {name:'Movies & TV',      ic:'screen',    c:'#a585ff'},
  music:     {name:'Music',            ic:'music',     c:'#e070c4'},
  sports:    {name:'Sports & Hobbies', ic:'sports',    c:'#ff8a5c'},
  general:   {name:'General',          ic:'general',   c:'#f4c95a'},
  brain:     {name:'Brain Teasers',    ic:'brain',     c:'#b4a6d6'},
};
const WHEEL = ['science','history','geography','art','screen','music','sports','general'];
const LETTERS = ['A','B','C','D','E','F'];
const TOD_ORDER = ['chill','funny','deep','couples','flirty','drinking','adult','kinky'];
const TOD_HEAT = {chill:0, funny:0, deep:1, couples:1, flirty:2, drinking:2, adult:4, kinky:4};
const TOD_COLORS = {chill:'#7fd1a8', funny:'#f4c95a', deep:'#a585ff', couples:'#ff6f91', flirty:'#e070c4', drinking:'#f2a64a', adult:'#ff4f6e', kinky:'#d23c6e'};
const WYR_COLORS = {tricky:'#5fc0cc', funny:'#f4c95a', deep:'#a585ff', gross:'#9bd66a', powers:'#f2a64a', food:'#ff8a5c', travel:'#5fc0cc', money:'#f4c95a', whatif:'#a585ff', couples:'#ff6f91', spicy:'#ff4f6e'};
const SKIP_PENALTIES = ['Do 10 squats.','Let the other player pick your next dare.','Speak in an accent for 2 rounds.','Do your best animal impression.','Hold a plank for 20 seconds.','Sing one line of any song.'];
const SKIP_PENALTIES_ADULT = ['Remove one item of clothing.','Give the other player a kiss of their choosing.','Your next turn must be a dare.'];
const SKIP_PENALTIES_DRINK = ['Take two sips.','Finish your sip and pour the other player a drink.','Take a sip and answer a truth anyway.'];
const GOOD_LINES = ['Nailed it!','Big brain!','Yes, yes, yes!','Look at you!','Correct!'];
const BAD_LINES = ['Nope!','Ouch…','So close…','Not quite!'];

// ---------- storage ----------
const store = {
  get(k, d){ try{ const v = localStorage.getItem('mg_'+k); return v==null ? d : JSON.parse(v);}catch(e){ return d; } },
  set(k, v){ try{ localStorage.setItem('mg_'+k, JSON.stringify(v)); }catch(e){} },
};
const settings = Object.assign({p1:'Player 1', p2:'Player 2', timer:20, sound:true, vibrate:true, adult:false}, store.get('settings', {}));
const saveSettings = () => store.set('settings', settings);
const stats = Object.assign({answered:0, correct:0, bestStreak:0, bestSurvival:0, perCat:{}}, store.get('stats', {}));
const saveStats = () => store.set('stats', stats);
let flagged = new Set(store.get('flagged', []));

// ---------- helpers ----------
const $app = document.getElementById('app');
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shuffle = a => { a = a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
const pick = a => a[Math.floor(Math.random()*a.length)];
const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
function mulberry32(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function toast(msg){ const t=$('toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(toast._t); toast._t=setTimeout(()=>t.classList.remove('show'),1900); }
function buzz(p){ if(settings.vibrate && navigator.vibrate) try{ navigator.vibrate(p); }catch(e){} }
function setHeat(n){
  document.body.dataset.heat = String(n||0);
  const m = document.querySelector('meta[name="theme-color"]'); if(m) m.setAttribute('content', n>=4 ? '#170812' : '#1a0e1f');
}

// soft, warm sound effects (sine + gentle envelopes)
let audioCtx;
function beep(type){
  if(!settings.sound) return;
  try{
    audioCtx = audioCtx || new (window.AudioContext||window.webkitAudioContext)();
    const N = {good:[[659,0],[988,.09]], bad:[[311,0],[233,.12]], tick:[[880,0]], tap:[[520,0]], flip:[[392,0],[523,.06]], win:[[523,0],[659,.12],[784,.24],[1047,.36]], crown:[[784,0],[988,.1],[1175,.2],[1568,.32]]}[type] || [[440,0]];
    N.forEach(([f,d])=>{
      const o=audioCtx.createOscillator(), g=audioCtx.createGain();
      o.type = type==='bad' ? 'triangle' : 'sine'; o.frequency.value=f;
      const t0 = audioCtx.currentTime + d, len = type==='tick'||type==='tap' ? .07 : .28;
      g.gain.setValueAtTime(0.0001,t0); g.gain.exponentialRampToValueAtTime(type==='tick'?0.06:0.16,t0+0.015); g.gain.exponentialRampToValueAtTime(0.0001,t0+len);
      o.connect(g).connect(audioCtx.destination); o.start(t0); o.stop(t0+len+.05);
    });
  }catch(e){}
}

// ---------- particles ----------
function spawn(x, y, color, shape){
  const p = document.createElement('i'); p.className='particle';
  const s = shape==='petal' ? 9 : shape==='dot' ? 6 : 7;
  p.style.cssText = `left:${x}px;top:${y}px;width:${s}px;height:${shape==='petal'?s*1.6:s}px;background:${color};border-radius:${shape==='dot'?'50%':shape==='petal'?'50% 50% 50% 0':'2px'};box-shadow:0 0 8px ${color}`;
  document.body.appendChild(p); return p;
}
function burst(el, colors, count){
  if(reduced() || !el) return;
  const r = el.getBoundingClientRect(), cx = r.left + r.width/2, cy = r.top + r.height/2;
  for(let i=0;i<(count||16);i++){
    const p = spawn(cx, cy, pick(colors), pick(['dot','sq','petal']));
    const a = Math.random()*Math.PI*2, d = 50 + Math.random()*90;
    p.animate([{transform:'translate(-50%,-50%) scale(1)',opacity:1},{transform:`translate(calc(-50% + ${Math.cos(a)*d}px), calc(-50% + ${Math.sin(a)*d}px)) rotate(${Math.random()*360}deg) scale(.3)`,opacity:0}],
      {duration:650+Math.random()*350, easing:'cubic-bezier(.2,.8,.3,1)'}).onfinish = () => p.remove();
  }
}
function confetti(colors){
  if(reduced()) return;
  colors = colors || ['#f4bf5a','#ec5f86','#ffd27a','#c08bff','#fff4ea'];
  const W = innerWidth;
  for(let i=0;i<70;i++){
    const p = spawn(Math.random()*W, -20, pick(colors), pick(['sq','petal','dot']));
    const dx = (Math.random()-.5)*160, rot = (Math.random()-.5)*900;
    p.animate([{transform:'translateY(0) rotate(0)',opacity:1},{transform:`translate(${dx}px, ${innerHeight+60}px) rotate(${rot}deg)`,opacity:.9}],
      {duration:1800+Math.random()*1400, delay:Math.random()*400, easing:'cubic-bezier(.25,.5,.45,1)', fill:'backwards'}).onfinish = () => p.remove();
  }
}
function celebrate(iconName, color, label){
  const o = document.createElement('div'); o.className='celebrate';
  o.innerHTML = `<div class="center">${icon(iconName,'',color)}<div class="lbl">${esc(label)}</div></div>`;
  document.body.appendChild(o); confetti(); beep('crown'); buzz([40,60,40]);
  setTimeout(()=>o.remove(), 1700);
}

// ---------- rendering ----------
function topBar(title, back){
  return `<div class="top">${back ? `<button class="icon-btn" data-act="back" aria-label="Back">${icon('back')}</button>` : '<span class="spacer"></span>'}
  <h2>${title}</h2><button class="icon-btn" data-act="settings" aria-label="Settings">${icon('gear','', '#f4bf5a')}</button></div>`;
}
let backHandler = null;
function render(html, onBack){
  stopTimer(); const rb = $('result-bar'); if(rb) rb.remove();
  $app.innerHTML = `<div class="screen enter">${html}</div>`; backHandler = onBack || null;
  window.scrollTo(0,0);
}
$app.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if(!b) return;
  if(b.dataset.act==='back'){ if(backHandler) backHandler(); else home(); }
  if(b.dataset.act==='settings') openSettings();
});
function confirmLeave(fn){ return () => askDialog('Leave this game?', 'Your progress in this game will be lost.', 'Leave', fn, false, 'back'); }
function lives(n, max){ return `<div class="lives">${Array.from({length:max},(_,i)=>icon(i<n?'heart':'heartBroken', i<n?'':'lost', '#ec5f86')).join('')}</div>`; }

// ---------- data ----------
const cache = {};
async function loadJSON(path){
  if(cache[path]) return cache[path];
  const r = await fetch(path); if(!r.ok) throw new Error('load '+path);
  return cache[path] = await r.json();
}
// Each category keeps a random seed + pointer, so questions don't repeat until the category is used up.
const decks = {};
async function nextQuestion(cat){
  const oc = window.otdbCount ? otdbCount(cat) : 0;
  if(oc && Math.random() < Math.min(.45, oc/(oc+150))){ const fresh = otdbPick(cat); if(fresh) return fresh; }
  const list = await loadJSON(`data/trivia/${cat}.json`);
  const st = store.get('deck_'+cat, null) || {seed: Math.floor(Math.random()*1e9), ptr:0};
  if(!decks[cat] || decks[cat].seed !== st.seed){
    const rnd = mulberry32(st.seed), perm = list.map((_,i)=>i);
    for(let i=perm.length-1;i>0;i--){ const j=Math.floor(rnd()*(i+1)); [perm[i],perm[j]]=[perm[j],perm[i]]; }
    decks[cat] = {seed:st.seed, perm};
  }
  let idx, guard=0;
  do{
    if(st.ptr >= list.length){ st.seed = Math.floor(Math.random()*1e9); st.ptr = 0; store.set('deck_'+cat, st); return nextQuestion(cat); }
    idx = decks[cat].perm[st.ptr++];
  } while(flagged.has(cat+':'+idx) && ++guard < 50);
  store.set('deck_'+cat, st);
  const q = list[idx];
  const isTF = q.o.length===2 && q.o[0]==='True';
  const order = isTF ? [0,1] : shuffle(q.o.map((_,i)=>i));
  return {cat, id:cat+':'+idx, q:q.q, options:order.map(i=>q.o[i]), answer:order.indexOf(q.a)};
}
function prefetchAll(){
  setTimeout(()=>Object.keys(CATS).forEach((c,i)=>setTimeout(()=>fetch(`data/trivia/${c}.json`).catch(()=>{}), i*400)), 2500);
}

// ---------- timer (burning fuse) ----------
let timerId=null;
function startTimer(sec, onTimeout){
  stopTimer(); if(!sec) return;
  const fuse = document.querySelector('.fuse'), bar = fuse && fuse.querySelector('i'), sparkEl = fuse && fuse.querySelector('b'); const t0 = Date.now();
  timerId = setInterval(()=>{
    const left = Math.max(0, sec - (Date.now()-t0)/1000), pct = left/sec*100;
    if(bar){ bar.style.width = pct+'%'; sparkEl.style.left = pct+'%'; fuse.classList.toggle('low', left<=5); }
    if(left<=0){ stopTimer(); onTimeout(); }
  }, 80);
}
function stopTimer(){ if(timerId){ clearInterval(timerId); timerId=null; } }

// ================= HOME =================
function home(){
  setHeat(0);
  const acc = stats.answered ? Math.round(stats.correct/stats.answered*100) : 0;
  const tile = (id, cls, ic, title, sub) => `<button class="tile ${cls} press" id="${id}"><span class="badge">${icon(ic)}</span><span class="tx"><b>${title}</b><small>${sub}</small></span></button>`;
  render(`
    <div class="home-top"><div class="logo-sm"><h1>Mind Games</h1><div class="tag">game night for two</div></div>
      <button class="icon-btn" data-act="settings" aria-label="Settings">${icon('gear','','#f4bf5a')}</button></div>
    <div class="home-sec">Trivia</div>
    <div class="tiles stagger">
      ${tile('go-trivia','m-trivia','trivia','Trivia',`${(34000).toLocaleString()}+ questions`)}
      ${tile('go-sd','m-sd','board','Showdown','Real game-show boards')}
    </div>
    <div class="home-sec">Just the two of us</div>
    <div class="tiles stagger">
      ${tile('go-km','m-km','hearts','Know Me','How well do you know each other?')}
      ${tile('go-lk','m-lk','target',"Who's More Likely",'Count to 3 and point')}
      ${tile('go-nh','m-nh','glass','Never Have I Ever','Admit it, then tell the story')}
      ${tile('go-wyr','m-wyr','wyr','Would You Rather','Tricky, deep & spicy')}
    </div>
    <div class="home-sec">Party</div>
    <div class="tiles stagger">
      ${tile('go-tod','m-tod wide','tod','Truth or Dare',settings.adult?'From chill to red hot':'From chill to spicy (18+ in settings)')}
    </div>
    <div class="home-foot"><span class="stat-pill">${icon('check','', '#5fd39a')} ${stats.correct.toLocaleString()} correct</span><span class="stat-pill">${icon('target','','#ec5f86')} ${acc}%</span><span class="stat-pill">${icon('flame','','#f4bf5a')} best streak ${stats.bestStreak}</span></div>
  `);
  $('go-trivia').onclick = () => { beep('tap'); triviaSetup(); };
  $('go-wyr').onclick = () => { beep('tap'); wyrSetup(); };
  $('go-tod').onclick = () => { beep('tap'); todSetup(); };
  $('go-sd').onclick = () => { beep('tap'); showdownSetup(); };
  $('go-km').onclick = () => { beep('tap'); knowMeSetup(); };
  $('go-lk').onclick = () => { beep('tap'); cpSetup('likely'); };
  $('go-nh').onclick = () => { beep('tap'); cpSetup('nhie'); };
}

// ================= TRIVIA =================
const tset = Object.assign({players:1, mode:'classic', cat:'science', count:10, crowns:6}, store.get('tset', {}));
function triviaSetup(){
  const modes = [
    ['classic','wheel','#f4bf5a','Classic','Spin the wheel, fill the meter, win crowns'],
    ['topic','book','#ec5f86','Topic Quiz','Pick one category'],
    ['survival','hourglass','#c08bff','Survival','Random mix — how long can you last?'],
  ];
  render(`${topBar('Trivia', true)}
    <div class="section-title">Players</div>
    <div class="seg" id="seg-p"><button data-v="1" class="${tset.players==1?'on':''}">${icon('person')} Solo</button><button data-v="2" class="${tset.players==2?'on':''}">${icon('hearts')} 2 Players</button></div>
    <div class="section-title">Mode</div>
    <div class="opt-list stagger" id="modes">${modes.map(m=>`<button class="opt ${tset.mode===m[0]?'on':''}" data-v="${m[0]}">${icon(m[1],'',m[2])}<span><b>${m[3]}</b><small>${m[4]}</small></span></button>`).join('')}</div>
    <div id="mode-extra"></div>
    <button class="big-btn" id="start">${icon('sparkle')} Play</button>
  `);
  const extra = () => {
    let h='';
    if(tset.mode==='classic') h = `<div class="section-title">Crowns to win</div><div class="seg" id="seg-c">${[4,6,8].map(n=>`<button data-v="${n}" class="${tset.crowns==n?'on':''}">${icon('crown','','#f4bf5a')} ${n}</button>`).join('')}</div>`;
    if(tset.mode==='topic') h = `<div class="section-title">Category</div><div class="chips" id="cats">${Object.entries(CATS).map(([k,c])=>`<button class="chip ${tset.cat===k?'on':''}" style="--c:${c.c}" data-v="${k}">${icon(c.ic,'',c.c)} ${c.name}</button>`).join('')}</div>
      <div class="section-title">Questions${tset.players==2?' (each)':''}</div><div class="seg" id="seg-n">${[10,20,50].map(n=>`<button data-v="${n}" class="${tset.count==n?'on':''}">${n}</button>`).join('')}</div>`;
    $('mode-extra').innerHTML = h;
    bindSeg('seg-c', v=>tset.crowns=+v); bindSeg('seg-n', v=>tset.count=+v);
    const cats = $('cats');
    if(cats) cats.onclick = e => { const b=e.target.closest('.chip'); if(!b) return; beep('tap'); tset.cat=b.dataset.v; cats.querySelectorAll('.chip').forEach(x=>x.classList.toggle('on', x===b)); };
  };
  bindSeg('seg-p', v=>{ tset.players=+v; extra(); });
  $('modes').onclick = e => { const b=e.target.closest('.opt'); if(!b) return; beep('tap'); tset.mode=b.dataset.v; document.querySelectorAll('#modes .opt').forEach(x=>x.classList.toggle('on',x===b)); extra(); };
  extra();
  $('start').onclick = () => { store.set('tset', tset); startTrivia(); };
}
function bindSeg(id, fn){
  const el = $(id); if(!el) return;
  el.onclick = e => { const b=e.target.closest('button'); if(!b) return; beep('tap'); el.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b)); fn(b.dataset.v); };
}

let G = null;
function startTrivia(){
  const names = tset.players==2 ? [settings.p1, settings.p2] : [settings.p1];
  G = {mode:tset.mode, players:names.map(n=>({name:n, score:0, crowns:[], meter:0, lives:3, asked:0})), turn:0, streak:0, total:0, startedAt:Date.now(), newCrown:null};
  if(G.mode==='classic') classicSpin(); else nextTopicOrSurvival();
}
function playersBar(){
  if(!G) return '';
  return `<div class="players">${G.players.map((p,i)=>{
    let right = '', inner = '';
    if(G.mode==='classic'){
      if(G.players.length===1) right = lives(p.lives,3);
      inner = `<div class="crowns">${WHEEL.map(c=>`<span class="crown ${p.crowns.includes(c)?'got':''} ${G.newCrown===c&&i===G.turn?'new':''}" style="--c:${CATS[c].c}">${icon(CATS[c].ic,'',CATS[c].c)}</span>`).join('')}</div>
        <div class="meter">${[0,1,2].map(k=>`<i class="${k<p.meter?'on':''}"></i>`).join('')}</div>`;
    } else if(G.mode==='survival'){
      right = `<span class="sc">${p.score}</span>`; if(G.players.length>1) inner = `<div style="margin-top:3px">${lives(Math.max(0,p.lives),3)}</div>`;
    } else right = `<span class="sc">${p.score}<span class="muted" style="font-size:13px;font-family:var(--body)"> / ${p.asked}</span></span>`;
    return `<div class="pcard ${G.players.length>1 && i===G.turn?'turn':''}"><div class="head"><span class="nm">${esc(p.name)}</span>${right}</div>${inner}</div>`;
  }).join('')}</div>`;
}

// --- Classic: spin the wheel ---
let wheelAngle = 0;
function wheelSVG(){
  const n=WHEEL.length, r=100, seg=360/n;
  let paths='', icons='';
  WHEEL.forEach((c,i)=>{
    const a0=(i*seg-90-seg/2)*Math.PI/180, a1=((i+1)*seg-90-seg/2)*Math.PI/180;
    const x0=100+r*Math.cos(a0), y0=100+r*Math.sin(a0), x1=100+r*Math.cos(a1), y1=100+r*Math.sin(a1);
    paths += `<path d="M100,100 L${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 0 1 ${x1.toFixed(2)},${y1.toFixed(2)} Z" fill="${CATS[c].c}"/>`;
    const am=(i*seg-90)*Math.PI/180, tx=100+66*Math.cos(am), ty=100+66*Math.sin(am), ic=ICONS[CATS[c].ic];
    icons += `<svg class="seg-ic" x="${(tx-14).toFixed(2)}" y="${(ty-14).toFixed(2)}" width="28" height="28" viewBox="0 0 24 24" overflow="visible"><g transform="rotate(${i*seg} 12 12)">${ic.f?`<g fill="#fff" opacity=".55">${ic.f}</g>`:''}<g class="ic-s">${ic.s}</g></g></svg>`;
  });
  const lines = WHEEL.map((_,i)=>{ const a=(i*seg-90-seg/2)*Math.PI/180; return `<line x1="100" y1="100" x2="${(100+r*Math.cos(a)).toFixed(2)}" y2="${(100+r*Math.sin(a)).toFixed(2)}" stroke="#2a1230" stroke-width="2.5"/>`; }).join('');
  return `<svg class="wheel" id="wheel" viewBox="0 0 200 200" style="transform:rotate(${wheelAngle}deg)">
    <defs><radialGradient id="wshade" cx="50%" cy="50%" r="50%"><stop offset="55%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity=".22"/></radialGradient></defs>
    ${paths}<circle cx="100" cy="100" r="100" fill="url(#wshade)"/>${lines}${icons}</svg>`;
}
function bulbs(n){ let h=''; for(let i=0;i<n;i++){ const a=i/n*Math.PI*2, c=Math.cos(a), s=Math.sin(a); h += `<span class="bulb" style="left:calc(${(50+50*c).toFixed(2)}% + ${(6*c).toFixed(2)}px);top:calc(${(50+50*s).toFixed(2)}% + ${(6*s).toFixed(2)}px)"></span>`; } return h; }
function classicSpin(){
  const p = G.players[G.turn];
  render(`${topBar('Classic', true)}${playersBar()}
    <div class="wheel-wrap" id="ww"><div class="rim"></div>${bulbs(18)}
      <svg class="pointer" viewBox="0 0 34 44"><path d="M17 42 L4 14 A13 13 0 1 1 30 14 Z" fill="#f4bf5a" stroke="#2a1230" stroke-width="2.5"/><circle cx="17" cy="13" r="5" fill="#fff4ea"/></svg>
      ${wheelSVG()}<button class="hub" id="spin">SPIN</button></div>
    <div class="landed" id="landed">${G.players.length>1?`<span class="hand" style="color:var(--gold)">${esc(p.name)}'s turn</span>`:''}</div>
    <p class="hint">3 right in a row = a shot at a crown.<br>Collect ${tset.crowns} crowns to win.</p>
  `, confirmLeave(home));
  G.newCrown = null;
  const btn = $('spin');
  btn.onclick = () => {
    btn.disabled = true; buzz(15); $('ww').classList.add('spinning');
    const i = Math.floor(Math.random()*WHEEL.length), seg = 360/WHEEL.length;
    const target = 360 - i*seg + (Math.random()-.5)*seg*0.6;
    wheelAngle = wheelAngle - (wheelAngle % 360) + 360*5 + target;
    $('wheel').style.transform = `rotate(${wheelAngle}deg)`;
    // ticking that slows down with the wheel
    let t = 0; const ticks = []; for(let k=0;k<26;k++){ t += 40 + k*k*0.75; if(t<3500) ticks.push(setTimeout(()=>beep('tick'), t)); }
    setTimeout(()=>{
      $('ww').classList.remove('spinning'); const c = CATS[WHEEL[i]];
      const l = $('landed'); l.innerHTML = `<span style="display:inline-flex;align-items:center;gap:8px;color:${c.c}">${icon(c.ic,'lg',c.c)} ${c.name}</span>`; l.classList.add('show');
      beep('flip'); buzz(25);
      setTimeout(()=>askQuestion(WHEEL[i], {}), 850);
    }, 3900);
  };
}
function crownPick(){
  const p = G.players[G.turn];
  const missing = WHEEL.filter(c=>!p.crowns.includes(c));
  render(`${topBar('Crown time', true)}${playersBar()}
    <p class="center hand" style="color:var(--gold);margin:6px 0 12px">Meter's full! Pick a category — get it right to win its crown.</p>
    <div class="opt-list stagger">${missing.map(c=>`<button class="opt" data-v="${c}" style="border-color:${CATS[c].c}55">${icon(CATS[c].ic,'',CATS[c].c)}<b>${CATS[c].name}</b></button>`).join('')}</div>
  `, confirmLeave(home));
  document.querySelector('.opt-list').onclick = e => { const b=e.target.closest('.opt'); if(b){ beep('tap'); askQuestion(b.dataset.v, {crown:true}); } };
}

// --- Topic & Survival ---
function nextTopicOrSurvival(){
  if(G.mode==='topic' && G.players.every(x=>x.asked>=tset.count)) return triviaResults();
  askQuestion(G.mode==='topic' ? tset.cat : pick(WHEEL), {});
}

// --- Asking a question ---
async function askQuestion(cat, opts){
  let q;
  try{ q = await nextQuestion(cat); }
  catch(e){ render(`${topBar('Oops', true)}<p class="center">Couldn't load questions. Check your connection and try again.</p><button class="big-btn" id="retry">${icon('reset')} Retry</button>`); $('retry').onclick=()=>askQuestion(cat,opts); return; }
  const p = G.players[G.turn], c = CATS[cat];
  const label = G.mode==='topic' ? `Q ${p.asked+1} of ${tset.count}` : (G.players.length>1 ? esc(p.name) : '');
  render(`${topBar(opts.crown?'Crown question':c.name, true)}${playersBar()}
    <div class="qhead"><span class="cat-tag" style="--c:${c.c}">${icon(c.ic,'',c.c)} ${c.name}</span><span class="muted" style="font-weight:800">${q.diff?`<span class="diff d${q.diff}">${['','easy','medium','hard'][q.diff]}</span> `:''}${label}</span></div>
    ${settings.timer?'<div class="fuse"><i></i><b></b></div>':''}
    <div class="qcard ${opts.crown?'crownq':''}">${opts.crown?`<span class="corner">${icon('crown','dark','#f4bf5a')}</span>`:''}${esc(q.q)}</div>
    <div class="answers">${q.options.map((o,i)=>`<button class="ans" data-i="${i}"><span class="k">${LETTERS[i]}</span><span>${esc(o)}</span></button>`).join('')}</div>
  `, confirmLeave(home));
  let done = false;
  const finish = (chosen) => {
    if(done) return; done = true; stopTimer();
    const right = chosen === q.answer, btns = document.querySelectorAll('.ans');
    btns.forEach((b,i)=>{ b.disabled=true; b.style.animationDelay='0s'; if(i===q.answer) b.classList.add('right'); else if(i===chosen) b.classList.add('wrong'); else b.classList.add('dim'); });
    const line = right ? pick(GOOD_LINES) : (chosen===-1 ? "Time's up!" : pick(BAD_LINES));
    beep(right?'good':'bad'); buzz(right?30:[60,40,60]);
    if(right) burst(btns[q.answer], ['#f4bf5a','#ffd27a','#5fd39a','#fff4ea'], 18);
    stats.answered++; if(right) stats.correct++;
    const pc = stats.perCat[cat] = stats.perCat[cat] || {a:0,c:0}; pc.a++; if(right) pc.c++;
    G.streak = right ? G.streak+1 : 0; stats.bestStreak = Math.max(stats.bestStreak, G.streak); saveStats();
    const wonCrown = applyResult(cat, right, opts);
    const bar = document.createElement('div'); bar.id='result-bar'; bar.className='result-bar '+(right?'good':'bad');
    bar.innerHTML = `<div class="rb"><div class="rb-top"><div><div class="feedback show ${right?'good':'bad'}">${line}</div>${right?'':`<div class="answer-line">Answer: <b>${esc(q.options[q.answer])}</b></div>`}</div>
      <button class="report" id="report">${icon('flag','','#c4a5b8')} Report</button></div>
      <button class="big-btn alt" id="next">Next ${icon('back','','#fff')}</button></div>`;
    document.body.appendChild(bar); document.querySelector('.screen').classList.add('has-bar');
    $('next').querySelector('.ic').style.transform = 'scaleX(-1)';
    $('next').onclick = afterAnswer;
    $('report').onclick = () => { flagged.add(q.id); store.set('flagged',[...flagged]); toast("Thanks! You won't see that one again."); $('report').remove(); };
    if(wonCrown) setTimeout(()=>celebrate('crown', '#f4bf5a', `${c.name} crown!`), 350);
  };
  document.querySelector('.answers').onclick = e => { const b=e.target.closest('.ans'); if(b) finish(+b.dataset.i); };
  startTimer(settings.timer, ()=>finish(-1));
}

let pendingNext = null;
function applyResult(cat, right, opts){
  const p = G.players[G.turn], multi = G.players.length>1; let wonCrown = false;
  p.asked++; G.total++;
  if(G.mode==='classic'){
    if(right){
      if(opts.crown){ p.crowns.push(cat); p.meter=0; wonCrown = true; G.newCrown = cat; }
      else p.meter = Math.min(3, p.meter+1);
      if(p.crowns.length >= tset.crowns){ pendingNext = () => triviaResults(G.turn); return wonCrown; }
      pendingNext = p.meter>=3 ? crownPick : classicSpin;
    } else {
      if(opts.crown) p.meter = 0;
      if(!multi){ p.lives--; pendingNext = p.lives<=0 ? () => triviaResults() : classicSpin; }
      else { G.turn = (G.turn+1)%G.players.length; pendingNext = () => passScreen(classicSpin); }
    }
  } else if(G.mode==='topic'){
    if(right) p.score++;
    if(multi){ G.turn = (G.turn+1)%G.players.length; pendingNext = () => (G.players.every(x=>x.asked>=tset.count) ? triviaResults() : passScreen(nextTopicOrSurvival)); }
    else pendingNext = nextTopicOrSurvival;
  } else {
    if(right) p.score++; else p.lives -= multi ? 1 : 3;
    if(!multi){
      if(p.lives<=0){ stats.bestSurvival=Math.max(stats.bestSurvival,p.score); saveStats(); pendingNext = () => triviaResults(); }
      else pendingNext = nextTopicOrSurvival;
    } else {
      const alive = G.players.filter(x=>x.lives>0);
      if(alive.length<=1) pendingNext = () => triviaResults(alive.length ? G.players.indexOf(alive[0]) : undefined);
      else { do { G.turn = (G.turn+1)%G.players.length; } while(G.players[G.turn].lives<=0); pendingNext = () => passScreen(nextTopicOrSurvival); }
    }
  }
  return wonCrown;
}
function afterAnswer(){ const f = pendingNext; pendingNext=null; f && f(); }
function passScreen(next){
  const p = G.players[G.turn];
  render(`${topBar('', true)}${playersBar()}<div class="pass">${icon('phone','','#ec5f86')}<h2>${esc(p.name)}'s turn</h2><p class="hand" style="color:var(--gold)">pass the phone ♥</p><button class="big-btn" id="ready" style="max-width:320px">I'm ready</button></div>`, confirmLeave(home));
  $('ready').onclick = () => { beep('tap'); next(); };
}
function triviaResults(winnerIdx){
  const multi = G.players.length>1;
  let ic='trophy', col='#f4bf5a', title='', sub='', big='', win=true;
  if(G.mode==='classic'){
    const p = G.players[0];
    if(multi){ title = `${esc(G.players[winnerIdx].name)} wins!`; sub = `Collected ${tset.crowns} crowns`; }
    else if(winnerIdx===0){ const m=Math.max(1,Math.round((Date.now()-G.startedAt)/60000)); title='You win!'; sub=`${tset.crowns} crowns in ${G.total} questions · ${m} min`; }
    else { ic='heartBroken'; col='#ec5f86'; title='Out of lives'; sub=`You got ${p.crowns.length} of ${tset.crowns} crowns`; win=false; }
  } else if(G.mode==='topic'){
    if(multi){ const [a,b]=G.players; if(a.score===b.score){ ic='handshake'; title="It's a tie!"; } else title = `${esc((a.score>b.score?a:b).name)} wins!`; }
    else { const p=G.players[0], pct=p.score/tset.count; big = `${p.score}/${tset.count}`; title = pct>=.9?'Genius!':pct>=.7?'Great job!':pct>=.5?'Not bad!':'Keep practicing!'; if(pct<.7){ ic=pct>=.5?'sparkle':'book'; col=pct>=.5?'#f4bf5a':'#c08bff'; win=pct>=.5; } sub = CATS[tset.cat].name; }
  } else {
    if(multi){ title = winnerIdx!=null ? `${esc(G.players[winnerIdx].name)} survives!` : 'Everyone is out!'; }
    else { ic='hourglass'; col='#c08bff'; big = G.players[0].score; title='Streak over'; sub = `Best survival: ${stats.bestSurvival}`; win = G.players[0].score>=stats.bestSurvival && G.players[0].score>0; }
  }
  const board = multi ? `<div class="board stagger">${G.players.map(p=>`<div class="opt"><b>${esc(p.name)}</b><span class="v">${G.mode==='classic'? p.crowns.length+' '+icon('crown','sm','#f4bf5a') : p.score}</span></div>`).join('')}</div>` : '';
  render(`${topBar('Results', true)}<div class="result">${icon(ic,'hero',col)}${big!==''?`<div class="score-big">${big}</div>`:''}<h2>${title}</h2><p class="muted" style="font-weight:800">${sub}</p>${board}</div>
    <button class="big-btn" id="again">${icon('reset')} Play again</button><button class="ghost-btn" id="menu">Change mode</button>`, home);
  if(win){ beep('win'); setTimeout(confetti, 250); }
  $('again').onclick = startTrivia;
  $('menu').onclick = triviaSetup;
  G = null;
}

// ================= WOULD YOU RATHER =================
const wset = Object.assign({mode:'solo', packs:['tricky','funny','deep','powers']}, store.get('wset', {}));
let W = null;
async function wyrSetup(){
  setHeat(0);
  const packs = await loadJSON('data/wyr.json');
  const modes = [['solo','person','#f4bf5a','Solo','Just pick and think about it'],['match','hearts','#ec5f86','Match','Both pick secretly — did you match?'],['guess','orb','#c08bff','Guess','Guess what the other person picked']];
  render(`${topBar('Would You Rather', true)}
    <div class="section-title">Mode</div>
    <div class="opt-list stagger" id="modes">${modes.map(m=>`<button class="opt ${wset.mode===m[0]?'on':''}" data-v="${m[0]}">${icon(m[1],'',m[2])}<span><b>${m[3]}</b><small>${m[4]}</small></span></button>`).join('')}</div>
    <div class="section-title">Packs</div>
    <div class="chips" id="packs">${Object.entries(packs).map(([k,p])=>{ const locked = p.adult && !settings.adult, col = WYR_COLORS[k]||'#f4bf5a'; return `<button class="chip ${wset.packs.includes(k)&&!locked?'on':''} ${locked?'locked':''}" style="--c:${col}" data-v="${k}" data-locked="${locked}">${icon(locked?'lock':(ICON_FOR.wyr[k]||'sparkle'),'',col)} ${p.name} <span class="n">${p.items.length}</span></button>`; }).join('')}</div>
    <button class="big-btn" id="start">${icon('sparkle')} Play</button>
  `);
  $('modes').onclick = e => { const b=e.target.closest('.opt'); if(!b) return; beep('tap'); wset.mode=b.dataset.v; document.querySelectorAll('#modes .opt').forEach(x=>x.classList.toggle('on',x===b)); };
  $('packs').onclick = e => {
    const b=e.target.closest('.chip'); if(!b) return;
    if(b.dataset.locked==='true') return toast('Turn on 18+ content in Settings');
    beep('tap'); const k=b.dataset.v; wset.packs = wset.packs.includes(k) ? wset.packs.filter(x=>x!==k) : [...wset.packs,k]; b.classList.toggle('on');
  };
  $('start').onclick = () => {
    const active = wset.packs.filter(k=>packs[k] && (!packs[k].adult || settings.adult));
    if(!active.length) return toast('Pick at least one pack');
    store.set('wset', wset);
    const deck = shuffle(active.flatMap(k=>packs[k].items.map(it=>({pack:k, a:it[0], b:it[1]}))));
    W = {deck, i:0, mode:wset.mode, matches:0, rounds:0, score:[0,0], chooser:0};
    wyrRound();
  };
}
function wyrCard(item, prompt){
  return `<div class="wyr-q">${prompt||'Would you rather…'}</div>
  <div class="wyr"><button class="wyr-opt wyr-a" data-v="0"><span class="t">${esc(item.a)}</span></button><div class="or">or</div><button class="wyr-opt wyr-b" data-v="1"><span class="t">${esc(item.b)}</span></button></div>`;
}
function wyrRound(){
  if(W.i >= W.deck.length){ W.deck = shuffle(W.deck); W.i = 0; toast('You went through every question — reshuffled!'); }
  const item = W.deck[W.i], names = [settings.p1, settings.p2];
  setHeat(item.pack==='spicy' ? 3 : 0);
  const header = W.mode==='match' ? `<div class="score-line"><span class="stat-pill">${icon('hearts','','#ec5f86')} ${W.matches} of ${W.rounds} matched</span></div>`
               : W.mode==='guess' ? `<div class="score-line"><span class="stat-pill">${icon('orb','','#c08bff')} ${esc(names[0])} ${W.score[0]} · ${esc(names[1])} ${W.score[1]}</span></div>` : '';
  const next = () => { beep('tap'); W.i++; wyrRound(); };
  if(W.mode==='solo'){
    render(`${topBar('Would You Rather', true)}${wyrCard(item)}<div id="after" style="min-height:90px"></div>`, wyrSetup);
    bindWyr(v => { markPick(v); $('after').innerHTML = `<button class="big-btn alt" id="next">Next</button>`; $('next').onclick = next; });
    return;
  }
  const leave = confirmLeave(home);
  const first = W.mode==='guess' ? W.chooser : 0, second = 1-first;
  render(`${topBar('Would You Rather', true)}${header}${wyrCard(item, `${esc(names[first])}, pick secretly…`)}`, leave);
  bindWyr(v1 => {
    buzz(20); beep('tap');
    render(`${topBar('', true)}<div class="pass">${icon('phone','','#ec5f86')}<h2>Pass to ${esc(names[second])}</h2><p class="hand" style="color:var(--gold)">${W.mode==='match'?'your turn to pick — no peeking!':'can you guess what they picked?'}</p><button class="big-btn" id="ready" style="max-width:320px">I'm ready</button></div>`, leave);
    $('ready').onclick = () => {
      const prompt2 = W.mode==='match' ? `${esc(names[second])}, your pick` : `${esc(names[second])}: what did ${esc(names[first])} pick?`;
      render(`${topBar('Would You Rather', true)}${header}${wyrCard(item, prompt2)}<div id="after"></div>`, leave);
      bindWyr(v2 => {
        W.rounds++;
        const same = v1===v2, opts = document.querySelectorAll('.wyr-opt');
        opts.forEach((o,i)=>{ o.disabled=true; const who=[]; if(i===v1) who.push(names[first]); if(W.mode==='match' && i===v2) who.push(names[second]);
          if(who.length){ o.classList.add('picked'); o.insertAdjacentHTML('beforeend',`<span class="who"><span>${icon('check','','#5fd39a')} ${who.map(esc).join(' & ')}</span></span>`);} else o.classList.add('faded'); });
        let msg, ic;
        if(W.mode==='match'){ if(same) W.matches++; msg = same ? "It's a match!" : 'Split! Defend your choice.'; ic = same ? 'hearts' : 'bolt'; }
        else { if(same) W.score[second]++; msg = same ? `${esc(names[second])} read your mind! +1` : `Nope — ${esc(names[first])} picked the other one.`; ic = same ? 'orb' : 'close'; W.chooser = second; }
        beep(same?'good':'bad'); buzz(same?30:[50,30,50]);
        if(same) burst(opts[v1], ['#ec5f86','#ff9ab6','#f4bf5a','#fff4ea'], 22);
        $('after').innerHTML = `<div class="match-banner">${icon(ic,'',same?'#ec5f86':'#f4bf5a')} ${msg}</div><button class="big-btn alt" id="next">Next</button>`;
        $('next').onclick = next;
      });
    };
  });
}
function bindWyr(fn){
  let used=false;
  document.querySelectorAll('.wyr-opt').forEach(b=>b.onclick=()=>{ if(used) return; used=true; fn(+b.dataset.v); });
}
function markPick(v){ const o = document.querySelectorAll('.wyr-opt'); o.forEach((x,i)=>{ x.disabled=true; x.classList.add(i===v?'picked':'faded'); }); buzz(20); beep('flip'); burst(o[v], ['#f4bf5a','#ffd27a','#fff4ea'], 12); }

// ================= TRUTH OR DARE =================
const dset = Object.assign({players:null, cats:['chill','funny','couples'], gradual:false}, store.get('dset', {}));
let T = null;
async function todSetup(){
  setHeat(0);
  const data = await loadJSON('data/tod.json');
  if(!dset.players || !dset.players.length) dset.players = [settings.p1, settings.p2];
  const drawPlayers = () => {
    $('plist').innerHTML = dset.players.map((n,i)=>`<div class="row"><input type="text" value="${esc(n)}" data-i="${i}" maxlength="18" aria-label="Player ${i+1} name">${dset.players.length>2?`<button class="icon-btn" data-rm="${i}" aria-label="Remove player">${icon('close')}</button>`:''}</div>`).join('')
      + (dset.players.length<8 ? `<button class="ghost-btn" id="addp" style="margin-top:0">${icon('plus','','#f4bf5a')} Add player</button>` : '');
    const add = $('addp'); if(add) add.onclick = () => { beep('tap'); dset.players.push('Player '+(dset.players.length+1)); drawPlayers(); };
  };
  render(`${topBar('Truth or Dare', true)}
    <div class="section-title">Players</div><div class="plist" id="plist"></div>
    <div class="section-title">Categories</div>
    <div class="chips" id="cats">${TOD_ORDER.map(k=>{ const c=data[k], locked=c.adult&&!settings.adult, col=TOD_COLORS[k]; return `<button class="chip ${dset.cats.includes(k)&&!locked?'on':''} ${locked?'locked':''}" style="--c:${col}" data-v="${k}" data-locked="${locked}">${icon(locked?'lock':ICON_FOR.tod[k],'',col)} ${c.name}</button>`; }).join('')}</div>
    ${settings.adult?'':`<p class="muted" style="font-size:13px;font-weight:700;margin:10px 4px 0;display:flex;gap:6px;align-items:center">${icon('lock','sm','#c4a5b8')} Flirty, Drinking, 18+ and Kinky unlock in Settings</p>`}
    <div id="tod-notes"></div>
    <div class="set-row" style="border:0;margin-top:6px"><div class="lbl">${icon('thermo','','#ff6f91')}<div><b>Heat up gradually</b><small>Start mild, get spicier each round</small></div></div><button class="switch ${dset.gradual?'on':''}" id="grad" aria-label="Heat up gradually"></button></div>
    <button class="big-btn" id="start">${icon('flame')} Play</button>
  `);
  drawPlayers();
  const pl = $('plist');
  pl.oninput = e => { if(e.target.dataset.i!=null) dset.players[+e.target.dataset.i] = e.target.value; };
  pl.onclick = e => { const b=e.target.closest('[data-rm]'); if(b){ dset.players.splice(+b.dataset.rm,1); drawPlayers(); } };
  const notes = () => {
    const n=[]; const on = k => dset.cats.includes(k) && settings.adult;
    if(on('kinky')) n.push(`${icon('shield','sm','#ff6f91')} Kinky: agree on a safeword and your limits before you start. "Stop" always means stop.`);
    if(on('drinking')) n.push(`${icon('glass','sm','#f2a64a')} Drinking: sips, not chugs. Water counts, and know your limits.`);
    $('tod-notes').innerHTML = n.map(x=>`<p class="muted" style="font-size:13px;font-weight:700;margin:10px 4px 0;display:flex;gap:6px;align-items:flex-start;line-height:1.4">${x}</p>`).join('');
  };
  notes();
  $('cats').onclick = e => {
    const b=e.target.closest('.chip'); if(!b) return;
    if(b.dataset.locked==='true') return toast('Turn on 18+ content in Settings');
    beep('tap'); const k=b.dataset.v; dset.cats = dset.cats.includes(k) ? dset.cats.filter(x=>x!==k) : [...dset.cats,k]; b.classList.toggle('on'); notes();
  };
  $('grad').onclick = e => { dset.gradual=!dset.gradual; e.currentTarget.classList.toggle('on', dset.gradual); beep('tap'); };
  $('start').onclick = () => {
    dset.players = dset.players.map((n,i)=>n.trim()||('Player '+(i+1)));
    const cats = TOD_ORDER.filter(k=>dset.cats.includes(k) && (!data[k].adult || settings.adult));
    if(!cats.length) return toast('Pick at least one category');
    store.set('dset', dset);
    const pools = {}; cats.forEach(k=>pools[k] = {truth:shuffle(data[k].truth), dare:shuffle(data[k].dare)});
    T = {data, cats, pools, turn:0, count:0, adultOn: cats.some(k=>data[k].adult)};
    todTurn();
  };
}
function todLevel(){
  if(!dset.gradual || T.cats.length===1) return T.cats.length-1;
  return Math.min(T.cats.length-1, Math.floor(T.count/Math.max(2, dset.players.length*2)));
}
function todPickCat(){
  if(!dset.gradual) return pick(T.cats);
  const lvl = todLevel();
  return Math.random()<0.7 || lvl===0 ? T.cats[lvl] : T.cats[Math.floor(Math.random()*lvl)];
}
function todDraw(kind){
  const cat = todPickCat(), pool = T.pools[cat];
  if(!pool[kind].length) pool[kind] = shuffle(T.data[cat][kind]);
  return {cat, kind, text: pool[kind].pop()};
}
function roomHeat(){ // ambient warmth follows the spiciest category in play (or current level when heating up)
  const top = dset.gradual ? T.cats[todLevel()] : T.cats[T.cats.length-1];
  return TOD_HEAT[top] || 0;
}
function todTurn(){
  const name = dset.players[T.turn];
  setHeat(Math.min(4, roomHeat()));
  const heat = dset.gradual ? `<div class="heat">${T.cats.map((k,i)=>icon(ICON_FOR.tod[k], i<=todLevel()?'':'off', TOD_COLORS[k])).join('')}</div>` : '';
  render(`${topBar('Truth or Dare', true)}
    <div class="round">round ${Math.floor(T.count/dset.players.length)+1}</div>
    <div class="turn-name">${esc(name)}</div>${heat}
    <div class="deck"><div class="cb cardback">${icon('tod')}</div><div class="cb cardback">${icon('tod')}</div><div class="cb cardback">${icon('heart','', '#ec5f86')}</div></div>
    <div class="tod-btns"><button class="tod-btn t-truth press" data-k="truth">${icon('lips','','#cfe4ff')}Truth</button><button class="tod-btn t-dare press" data-k="dare">${icon('flame','','#ffd27a')}Dare</button><button class="tod-btn t-rand press" data-k="rand">${icon('dice','','#f4bf5a')} Let fate decide</button></div>
  `, confirmLeave(home));
  document.querySelector('.tod-btns').onclick = e => {
    const b=e.target.closest('.tod-btn'); if(!b) return;
    const kind = b.dataset.k==='rand' ? pick(['truth','dare']) : b.dataset.k;
    todShow(todDraw(kind));
  };
}
function todShow(card){
  const name = dset.players[T.turn];
  const others = dset.players.filter((_,i)=>i!==T.turn);
  const asker = others.length===1 ? others[0] : pick(others);
  const meta = T.data[card.cat], hot = ['adult','flirty','kinky'].includes(card.cat);
  setHeat(TOD_HEAT[card.cat] || 0);
  beep('flip'); buzz(20);
  render(`${topBar('Truth or Dare', true)}
    <div class="turn-name" style="font-size:30px">${esc(name)}</div>
    <div class="flip"><div class="flip-inner">
      <div class="face tod-card ${card.kind} ${hot?'hot':''}">
        <div class="kind">${icon(card.kind==='truth'?'lips':'flame', hot?'':'dark', card.kind==='truth'?'#8fb0ff':'#ff8aa5')}${card.kind==='truth'?'Truth':'Dare'}</div>
        <div class="txt">${esc(card.text)}</div>
        <div class="from">${icon(ICON_FOR.tod[card.cat], hot?'':'dark', TOD_COLORS[card.cat])} ${meta.name} · “me” = ${esc(asker)}</div>
      </div>
      <div class="face back cardback">${icon(card.kind==='truth'?'lips':'flame')}</div>
    </div></div>
    <button class="big-btn" id="done">${icon('check')} Done</button>
    <div class="row" style="margin-top:10px"><button class="ghost-btn" id="swap" style="margin:0">${icon('swap','','#f4bf5a')} Swap card</button><button class="ghost-btn" id="skip" style="margin:0">${icon('feather','','#ec5f86')} Chicken out</button></div>
  `, confirmLeave(home));
  const next = () => { beep('tap'); T.count++; T.turn = (T.turn+1)%dset.players.length; todTurn(); };
  $('done').onclick = () => { burst($('done'), ['#f4bf5a','#ec5f86','#fff4ea'], 14); setTimeout(next, 260); };
  $('swap').onclick = () => todShow(todDraw(card.kind));
  $('skip').onclick = () => {
    const pen = card.cat==='drinking' ? pick(SKIP_PENALTIES_DRINK) : pick(T.adultOn ? SKIP_PENALTIES.concat(SKIP_PENALTIES_ADULT) : SKIP_PENALTIES);
    askDialog('Chicken!', `Penalty: ${pen}`, 'Done', next, true, 'feather');
  };
}

// ================= SETTINGS / DIALOGS =================
const modal = $('modal');
function closeModal(){ modal.classList.add('hidden'); modal.classList.remove('center-modal'); modal.innerHTML=''; }
modal.addEventListener('click', e => { if(e.target===modal) closeModal(); });
function askDialog(title, body, okText, onOk, noCancel, ic){
  modal.classList.remove('hidden'); modal.classList.add('center-modal');
  modal.innerHTML = `<div class="dialog">${ic?icon(ic,'hero','#ec5f86'):''}<h2>${title}</h2><p>${esc(body)}</p>
    <button class="big-btn" id="d-ok" style="margin-top:10px">${okText}</button>${noCancel?'':'<button class="ghost-btn" id="d-cancel">Cancel</button>'}</div>`;
  $('d-ok').onclick = () => { closeModal(); onOk(); };
  const c = $('d-cancel'); if(c) c.onclick = closeModal;
}
function openSettings(){
  modal.classList.remove('hidden','center-modal');
  const sw = k => `<button class="switch ${settings[k]?'on':''}" data-k="${k}" aria-label="${k}"></button>`;
  modal.innerHTML = `<div class="sheet"><div class="grab"></div>
    <h2>Settings</h2>
    <div class="section-title">Player names</div>
    <div class="row"><input type="text" id="s-p1" value="${esc(settings.p1)}" maxlength="18" aria-label="Player 1"><input type="text" id="s-p2" value="${esc(settings.p2)}" maxlength="18" aria-label="Player 2"></div>
    <div class="section-title">Trivia timer</div>
    <div class="seg" id="s-timer">${[[0,'Off'],[15,'15s'],[20,'20s'],[30,'30s']].map(([v,l])=>`<button data-v="${v}" class="${settings.timer==v?'on':''}">${l}</button>`).join('')}</div>
    <div class="set-row"><div class="lbl">${icon('speaker','','#f4bf5a')}<b>Sound</b></div>${sw('sound')}</div>
    <div class="set-row"><div class="lbl">${icon('vibrate','','#c08bff')}<b>Vibration</b></div>${sw('vibrate')}</div>
    <div class="set-row"><div class="lbl">${icon('flame','','#ff4f6e')}<div><b>18+ content</b><small>Unlocks Flirty, Drinking, 18+ and Kinky Truth or Dare and the Spicy Would You Rather pack</small></div></div>${sw('adult')}</div>
    <div class="set-row"><div class="lbl">${icon('reset','','#c4a5b8')}<div><b>Reset trivia progress</b><small>Stats, seen &amp; reported questions</small></div></div><button class="chip" id="s-reset">Reset</button></div>
    <button class="big-btn alt" id="s-close">Save</button>
    <p class="credits">Trivia questions from <a href="https://github.com/uberspot/OpenTriviaQA" target="_blank" rel="noopener">OpenTriviaQA</a>, licensed <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a> (cleaned and recategorized). Some questions are a few years old — use the flag to hide bad ones. Plus fresh questions from the <a href="https://opentdb.com" target="_blank" rel="noopener">Open Trivia Database</a> (CC BY-SA 4.0), downloaded in the background — ${(window.otdbCount?otdbCount():0).toLocaleString()} so far. Showdown clues come from the public jwolle1/jeopardy_clue_dataset. Would You Rather, Truth or Dare and couple-game content written for this app.</p>
  </div>`;
  bindSeg('s-timer', v=>settings.timer=+v);
  modal.querySelectorAll('.switch').forEach(s=>s.onclick=()=>{
    const k=s.dataset.k;
    if(k==='adult' && !settings.adult){
      askDialog('Are you 18 or older?', 'This unlocks explicit sexual content meant for consenting adults.', "Yes, I'm 18+", ()=>{ settings.adult=true; saveSettings(); openSettings(); }, false, 'shield');
      return;
    }
    settings[k]=!settings[k]; s.classList.toggle('on', settings[k]); beep('tap');
  });
  $('s-reset').onclick = () => askDialog('Reset progress?', 'This clears your stats and question history.', 'Reset', ()=>{
    Object.keys(localStorage).filter(k=>k.startsWith('mg_deck_')||k==='mg_stats'||k==='mg_flagged').forEach(k=>localStorage.removeItem(k));
    Object.assign(stats,{answered:0,correct:0,bestStreak:0,bestSurvival:0,perCat:{}}); flagged=new Set(); toast('Progress reset'); home();
  }, false, 'reset');
  $('s-close').onclick = () => {
    settings.p1 = $('s-p1').value.trim() || 'Player 1';
    settings.p2 = $('s-p2').value.trim() || 'Player 2';
    saveSettings(); closeModal();
    if(!G && !W && !T && !(window.sdActive && sdActive()) && !(window.kmActive && kmActive()) && !(window.cpActive && cpActive())) home(); else toast('Saved');
  };
}

// ---------- updates (same flow as JuasDex) ----------
// When you publish something new: bump VERSION in sw.js and change v + items here.
const CHANGES = {
  v: '2026-12-03e',
  items: [
    'New home screen, sorted into Trivia, Just the two of us, and Party.',
    "Two new couple games: Who's More Likely and Never Have I Ever.",
    'Fresh trivia: newer questions from Open Trivia Database now download in the background, with easy / medium / hard tags.',
    'New couple game: Know Me! Answer about yourself in secret, then see how well your partner really knows you.',
    'New game mode: Showdown! Real boards from real game-show episodes, with buzzers, Daily Doubles and a Final bet.',
    'Every trivia question has been fact-checked: about 14,500 ambiguous, outdated, obscure or wrong questions removed, 929 fixed, and 244 brand-new ones added (34,175 total).',
    'Hundreds of new Would You Rather questions, plus Food & Drink, Travel, Money & Life and What if… packs.',
    'Way more Truth or Dare, plus Deep talk, Kinky 18+ and Drinking categories.',
    'After answering, Next pops up at the bottom — no more scrolling.',
    'Smoother icons, a round app icon, and the status bar now matches the app.',
    'Removed the sliding shine on the home screen buttons.',
  ],
};
function updCard(html){
  const old = $('upd'); if(old) old.remove();
  const d = document.createElement('div'); d.id='upd'; d.className='upd'; d.setAttribute('role','dialog'); d.innerHTML = html;
  document.body.appendChild(d); return d;
}
function closeUpd(after){ const d=$('upd'); if(!d) return after&&after(); d.classList.add('out'); setTimeout(()=>{ d.remove(); after&&after(); }, 240); }
function showUpdate(worker){
  const d = updCard(`<span class="upd-ic">${icon('reset')}</span><strong>New version ready!</strong><p>Update to get the latest. Your stats and settings stay put.</p>
    <div class="acts"><button id="upd-later">Later</button><button class="go" id="upd-go">Update</button></div>`);
  $('upd-later').onclick = () => closeUpd();
  $('upd-go').onclick = () => {
    const b=$('upd-go'); b.disabled=true; b.textContent='Updating…';
    try{ sessionStorage.setItem('mg:updating','1'); sessionStorage.setItem('mg:justUpdated','1'); }catch(e){}
    worker.postMessage({type:'SKIP_WAITING'});
    setTimeout(()=>location.reload(), 4000); // in case the browser doesn't announce the switch
  };
}
const DATA_VERSION = 'trivia-2026-12-03a';
if(store.get('dataVersion','') !== DATA_VERSION){
  try{ Object.keys(localStorage).filter(k=>k.startsWith('mg_deck_')).forEach(k=>localStorage.removeItem(k)); }catch(e){}
  store.set('flagged', []); flagged = new Set(); store.set('dataVersion', DATA_VERSION);
}
function maybeShowNews(){
  let just=null; try{ just = sessionStorage.getItem('mg:justUpdated'); sessionStorage.removeItem('mg:justUpdated'); }catch(e){}
  const seen = store.get('seenVersion','');
  store.set('seenVersion', CHANGES.v);
  if(seen === CHANGES.v || !(just || seen)) return;
  updCard(`<span class="upd-ic news">${icon('sparkle')}</span><strong>You're up to date</strong><p>Here's what's new:</p>
    <ul>${CHANGES.items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>
    <div class="acts"><button class="go" id="upd-ok">Pura vida!</button></div>`);
  $('upd-ok').onclick = () => closeUpd();
}
if('serviceWorker' in navigator && location.protocol==='https:'){
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(reg => {
      const announce = w => { if(w && navigator.serviceWorker.controller) showUpdate(w); };
      announce(reg.waiting);
      reg.addEventListener('updatefound', () => { const w = reg.installing; w && w.addEventListener('statechange', () => { if(w.state==='installed') announce(w); }); });
      const check = () => reg.update().catch(()=>{});
      document.addEventListener('visibilitychange', () => { if(document.visibilityState==='visible') check(); });
      setInterval(check, 30*60*1000);
    }).catch(()=>{});
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      let flag=null; try{ flag = sessionStorage.getItem('mg:updating'); }catch(e){}
      if(reloaded || !flag) return; reloaded = true;
      try{ sessionStorage.removeItem('mg:updating'); }catch(e){}
      location.reload();
    });
  });
}

// ---------- boot ----------
const _home = home; home = function(){ G=null; W=null; T=null; if(window.sdReset) sdReset(); if(window.kmReset) kmReset(); if(window.cpReset) cpReset(); _home(); };
home();
maybeShowNews();
prefetchAll();
