/* Mind Games — Trivia · Would You Rather · Truth or Dare */
'use strict';

// ---------- constants ----------
const CATS = {
  science:   {name:'Science',        em:'🔬', c:'#2ed47a'},
  history:   {name:'History',        em:'📜', c:'#ffb02e'},
  geography: {name:'Geography',      em:'🌍', c:'#3db7ff'},
  art:       {name:'Art & Literature',em:'🎨', c:'#ff4d6d'},
  screen:    {name:'Movies & TV',    em:'🎬', c:'#a35cff'},
  music:     {name:'Music',          em:'🎵', c:'#ff5ca8'},
  sports:    {name:'Sports & Hobbies',em:'⚽', c:'#ff7a2e'},
  general:   {name:'General',        em:'💡', c:'#1fc8c0'},
  brain:     {name:'Brain Teasers',  em:'🧩', c:'#8a93a6'},
};
const WHEEL = ['science','history','geography','art','screen','music','sports','general'];
const LETTERS = ['A','B','C','D','E','F'];
const TOD_ORDER = ['chill','funny','couples','flirty','adult'];
const SKIP_PENALTIES = ['Do 10 squats.','Let the other player pick your next dare.','Speak in an accent for 2 rounds.','Do your best animal impression.','Hold a plank for 20 seconds.','Sing one line of any song.'];
const SKIP_PENALTIES_ADULT = ['Remove one item of clothing.','Give the other player a kiss of their choosing.','Your next turn must be a dare.'];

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
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const shuffle = a => { a = a.slice(); for(let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };
const pick = a => a[Math.floor(Math.random()*a.length)];
function mulberry32(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
function toast(msg){ const t=document.getElementById('toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(toast._t); toast._t=setTimeout(()=>t.classList.remove('show'),1800); }
function buzz(p){ if(settings.vibrate && navigator.vibrate) try{ navigator.vibrate(p); }catch(e){} }
let audioCtx;
function beep(type){
  if(!settings.sound) return;
  try{
    audioCtx = audioCtx || new (window.AudioContext||window.webkitAudioContext)();
    const notes = {good:[660,880], bad:[220,160], tick:[520], spin:[400], win:[523,659,784,1046]}[type] || [440];
    notes.forEach((f,i)=>{
      const o=audioCtx.createOscillator(), g=audioCtx.createGain();
      o.type = type==='bad' ? 'sawtooth' : 'triangle'; o.frequency.value=f;
      const t0 = audioCtx.currentTime + i*0.11;
      g.gain.setValueAtTime(0.0001,t0); g.gain.exponentialRampToValueAtTime(0.18,t0+0.02); g.gain.exponentialRampToValueAtTime(0.0001,t0+0.18);
      o.connect(g).connect(audioCtx.destination); o.start(t0); o.stop(t0+0.2);
    });
  }catch(e){}
}
function topBar(title, back){
  return `<div class="top">${back ? `<button class="icon-btn" data-act="back" aria-label="Back">←</button>` : '<span class="spacer"></span>'}
  <h2>${title}</h2><button class="icon-btn" data-act="settings" aria-label="Settings">⚙️</button></div>`;
}
let backHandler = null;
function render(html, onBack){
  stopTimer();
  $app.innerHTML = html; backHandler = onBack || null;
  window.scrollTo(0,0);
}
$app.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if(!b) return;
  if(b.dataset.act==='back'){ if(backHandler) backHandler(); else home(); }
  if(b.dataset.act==='settings') openSettings();
});
function confirmLeave(fn){ return () => askDialog('Leave this game?', 'Your progress in this game will be lost.', 'Leave', fn); }

// ---------- data ----------
const cache = {};
async function loadJSON(path){
  if(cache[path]) return cache[path];
  const r = await fetch(path); if(!r.ok) throw new Error('load '+path);
  return cache[path] = await r.json();
}
// Each category has a stored random seed + pointer, so questions don't repeat until the whole category is used up.
const decks = {};
async function nextQuestion(cat){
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
function prefetchAll(){ // make every category available offline in the background
  setTimeout(()=>Object.keys(CATS).forEach((c,i)=>setTimeout(()=>fetch(`data/trivia/${c}.json`).catch(()=>{}), i*400)), 2500);
}

// ---------- timer ----------
let timerId=null;
function startTimer(sec, onTimeout){
  stopTimer(); if(!sec) return;
  const bar = document.querySelector('.timer i'); const t0 = Date.now();
  timerId = setInterval(()=>{
    const left = Math.max(0, sec - (Date.now()-t0)/1000);
    if(bar){ bar.style.width = (left/sec*100)+'%'; bar.style.backgroundPosition = (100-left/sec*100)+'% 0'; }
    if(left<=0){ stopTimer(); onTimeout(); }
  }, 100);
}
function stopTimer(){ if(timerId){ clearInterval(timerId); timerId=null; } }

// ================= HOME =================
function home(){
  const acc = stats.answered ? Math.round(stats.correct/stats.answered*100) : 0;
  render(`
    <div class="top"><span class="spacer"></span><span style="flex:1"></span><button class="icon-btn" data-act="settings">⚙️</button></div>
    <div class="logo"><h1>Mind Games</h1><p>Trivia · Would You Rather · Truth or Dare</p></div>
    <button class="mode-card m-trivia" id="go-trivia"><span class="em">🧠</span><div><h3>Trivia</h3><p>48,000+ questions · spin the wheel or pick a topic</p></div></button>
    <button class="mode-card m-wyr" id="go-wyr"><span class="em">🤔</span><div><h3>Would You Rather</h3><p>Tricky, funny, deep, gross & more</p></div></button>
    <button class="mode-card m-tod" id="go-tod"><span class="em">🎲</span><div><h3>Truth or Dare</h3><p>From chill to ${settings.adult?'🔥 18+':'spicy (18+ in settings)'}</p></div></button>
    <div class="home-foot"><span class="stat-pill">✅ ${stats.correct.toLocaleString()} correct</span><span class="stat-pill">🎯 ${acc}%</span><span class="stat-pill">🔥 best ${stats.bestStreak}</span></div>
  `);
  document.getElementById('go-trivia').onclick = triviaSetup;
  document.getElementById('go-wyr').onclick = wyrSetup;
  document.getElementById('go-tod').onclick = todSetup;
}

// ================= TRIVIA =================
const tset = Object.assign({players:1, mode:'classic', cat:'science', count:10, crowns:6}, store.get('tset', {}));
function triviaSetup(){
  const modes = [
    ['classic','🎡','Classic','Spin the wheel, fill the meter, win crowns'],
    ['topic','📚','Topic Quiz','Pick one category'],
    ['survival','💀','Survival','Random mix — how long can you last?'],
  ];
  render(`${topBar('Trivia', true)}
    <div class="section-title">Players</div>
    <div class="seg" id="seg-p"><button data-v="1" class="${tset.players==1?'on':''}">👤 Solo</button><button data-v="2" class="${tset.players==2?'on':''}">👥 2 Players</button></div>
    <div class="section-title">Mode</div>
    <div class="opt-list" id="modes">${modes.map(m=>`<button class="opt ${tset.mode===m[0]?'on':''}" data-v="${m[0]}"><span class="em">${m[1]}</span><span><b>${m[2]}</b><small>${m[3]}</small></span></button>`).join('')}</div>
    <div id="mode-extra"></div>
    <button class="big-btn" id="start">Play</button>
  `);
  const extra = () => {
    let h='';
    if(tset.mode==='classic') h = `<div class="section-title">Crowns to win</div><div class="seg" id="seg-c">${[4,6,8].map(n=>`<button data-v="${n}" class="${tset.crowns==n?'on':''}">👑 ${n}</button>`).join('')}</div>`;
    if(tset.mode==='topic') h = `<div class="section-title">Category</div><div class="chips" id="cats">${Object.entries(CATS).map(([k,c])=>`<button class="chip ${tset.cat===k?'on':''}" style="--c:${c.c}" data-v="${k}">${c.em} ${c.name}</button>`).join('')}</div>
      <div class="section-title">Questions${tset.players==2?' (each)':''}</div><div class="seg" id="seg-n">${[10,20,50].map(n=>`<button data-v="${n}" class="${tset.count==n?'on':''}">${n}</button>`).join('')}</div>`;
    document.getElementById('mode-extra').innerHTML = h;
    bindSeg('seg-c', v=>tset.crowns=+v); bindSeg('seg-n', v=>tset.count=+v);
    const cats = document.getElementById('cats');
    if(cats) cats.onclick = e => { const b=e.target.closest('.chip'); if(!b) return; tset.cat=b.dataset.v; cats.querySelectorAll('.chip').forEach(x=>x.classList.toggle('on', x===b)); };
  };
  bindSeg('seg-p', v=>{ tset.players=+v; extra(); });
  document.getElementById('modes').onclick = e => { const b=e.target.closest('.opt'); if(!b) return; tset.mode=b.dataset.v; document.querySelectorAll('#modes .opt').forEach(x=>x.classList.toggle('on',x===b)); extra(); };
  extra();
  document.getElementById('start').onclick = () => { store.set('tset', tset); startTrivia(); };
}
function bindSeg(id, fn){
  const el = document.getElementById(id); if(!el) return;
  el.onclick = e => { const b=e.target.closest('button'); if(!b) return; el.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b)); fn(b.dataset.v); };
}

let G = null; // current trivia game
function startTrivia(){
  const names = tset.players==2 ? [settings.p1, settings.p2] : [settings.p1];
  G = {mode:tset.mode, players:names.map(n=>({name:n, score:0, crowns:[], meter:0, lives:3, streak:0, asked:0})), turn:0, streak:0, total:0, startedAt:Date.now()};
  if(G.mode==='classic') classicSpin();
  else nextTopicOrSurvival();
}
function playersBar(){
  if(!G) return '';
  return `<div class="players">${G.players.map((p,i)=>{
    let inner = '';
    if(G.mode==='classic'){
      inner = `<div class="crowns">${WHEEL.map(c=>`<span class="crown ${p.crowns.includes(c)?'got':''}" style="--c:${CATS[c].c}">${CATS[c].em}</span>`).join('')}</div>
        <div class="meter">${[0,1,2].map(k=>`<i class="${k<p.meter?'on':''}"></i>`).join('')}</div>`;
      if(G.players.length===1) inner += `<div class="muted" style="font-size:13px;font-weight:800;margin-top:4px">${'❤️'.repeat(p.lives)}${'🖤'.repeat(3-p.lives)}</div>`;
    } else if(G.mode==='survival'){
      inner = `<div class="sc">${p.score}</div>${G.players.length>1?`<div style="font-size:13px">${'❤️'.repeat(p.lives)}${'🖤'.repeat(Math.max(0,3-p.lives))}</div>`:''}`;
    } else inner = `<div class="sc">${p.score}<span class="muted" style="font-size:14px"> / ${p.asked}</span></div>`;
    return `<div class="pcard ${G.players.length>1 && i===G.turn?'turn':''}"><div class="nm">${esc(p.name)}</div>${inner}</div>`;
  }).join('')}</div>`;
}

// --- Classic: spin the wheel ---
let wheelAngle = 0;
function wheelSVG(){
  const n=WHEEL.length, r=100, seg=360/n;
  let paths='';
  WHEEL.forEach((c,i)=>{
    const a0=(i*seg-90-seg/2)*Math.PI/180, a1=((i+1)*seg-90-seg/2)*Math.PI/180;
    const x0=100+r*Math.cos(a0), y0=100+r*Math.sin(a0), x1=100+r*Math.cos(a1), y1=100+r*Math.sin(a1);
    const am=(i*seg-90)*Math.PI/180, tx=100+68*Math.cos(am), ty=100+68*Math.sin(am);
    paths += `<path d="M100,100 L${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1} Z" fill="${CATS[c].c}" stroke="#120f2b" stroke-width="2"/>
      <text x="${tx}" y="${ty}" font-size="22" text-anchor="middle" dominant-baseline="central">${CATS[c].em}</text>`;
  });
  return `<svg class="wheel" id="wheel" viewBox="0 0 200 200" style="transform:rotate(${wheelAngle}deg)">${paths}<circle cx="100" cy="100" r="99" fill="none" stroke="#fff" stroke-width="3"/></svg>`;
}
function classicSpin(){
  const p = G.players[G.turn];
  render(`${topBar('Classic', true)}${playersBar()}
    <p class="center muted" style="font-weight:800;margin:4px 0">${G.players.length>1?esc(p.name)+"'s turn · ":''}Tap SPIN</p>
    <div class="wheel-wrap"><div class="pointer"></div>${wheelSVG()}<button class="hub" id="spin">SPIN</button></div>
    <p class="center muted" style="margin-top:18px;font-weight:700;font-size:14px">3 correct answers in a row = a shot at a 👑 crown.<br>Collect ${tset.crowns} crowns to win.</p>
  `, confirmLeave(home));
  const btn = document.getElementById('spin');
  btn.onclick = () => {
    btn.disabled = true; beep('spin'); buzz(20);
    const i = Math.floor(Math.random()*WHEEL.length), seg = 360/WHEEL.length;
    const target = 360 - i*seg + (Math.random()-.5)*seg*0.6;
    wheelAngle = wheelAngle - (wheelAngle % 360) + 360*5 + target;
    document.getElementById('wheel').style.transform = `rotate(${wheelAngle}deg)`;
    setTimeout(()=>{ beep('tick'); askQuestion(WHEEL[i], {}); }, 3800);
  };
}
function crownPick(){
  const p = G.players[G.turn];
  const missing = WHEEL.filter(c=>!p.crowns.includes(c));
  render(`${topBar('Crown time! 👑', true)}${playersBar()}
    <p class="center" style="font-weight:800">Meter full! Pick a category. Get it right to win its crown.</p>
    <div class="opt-list">${missing.map(c=>`<button class="opt" data-v="${c}" style="border-color:${CATS[c].c}"><span class="em">${CATS[c].em}</span><b>${CATS[c].name}</b></button>`).join('')}</div>
  `, confirmLeave(home));
  document.querySelector('.opt-list').onclick = e => { const b=e.target.closest('.opt'); if(b) askQuestion(b.dataset.v, {crown:true}); };
}

// --- Topic & Survival ---
function nextTopicOrSurvival(){
  const p = G.players[G.turn];
  if(G.mode==='topic' && G.players.every(x=>x.asked>=tset.count)) return triviaResults();
  const cat = G.mode==='topic' ? tset.cat : pick(WHEEL);
  askQuestion(cat, {});
}

// --- Asking a question (shared) ---
async function askQuestion(cat, opts){
  let q;
  try{ q = await nextQuestion(cat); }
  catch(e){ render(`${topBar('Oops', true)}<p class="center">Couldn't load questions. Check your connection and try again.</p><button class="big-btn" id="retry">Retry</button>`); document.getElementById('retry').onclick=()=>askQuestion(cat,opts); return; }
  const p = G.players[G.turn], c = CATS[cat];
  const label = G.mode==='topic' ? `Q ${p.asked+1}/${tset.count}` : (G.players.length>1 ? esc(p.name) : '');
  render(`${topBar(opts.crown?'Crown question 👑':c.name, true)}${playersBar()}
    <div class="qhead"><span class="cat-tag" style="--c:${c.c}">${c.em} ${c.name}</span><span class="muted" style="font-weight:800">${label}</span></div>
    <div class="timer ${settings.timer?'':'hidden'}"><i></i></div>
    <div class="qcard pop ${opts.crown?'crownq':''}">${esc(q.q)}</div>
    <div class="answers">${q.options.map((o,i)=>`<button class="ans" data-i="${i}"><span class="k">${LETTERS[i]}</span><span>${esc(o)}</span></button>`).join('')}</div>
    <div class="feedback" id="fb"></div>
    <div id="after"></div>
  `, confirmLeave(home));
  let done = false;
  const finish = (chosen) => {
    if(done) return; done = true; stopTimer();
    const right = chosen === q.answer;
    document.querySelectorAll('.ans').forEach((b,i)=>{ b.disabled=true; if(i===q.answer) b.classList.add('right'); else if(i===chosen) b.classList.add('wrong'); else b.classList.add('dim'); });
    const fb = document.getElementById('fb');
    fb.textContent = right ? pick(['Correct! 🎉','Nailed it! 🔥','Big brain! 🧠','Yes! ✨']) : (chosen===-1 ? "⏰ Time's up!" : pick(['Nope! 😬','Wrong! 💥','So close… 🙈']));
    fb.className = 'feedback ' + (right?'good':'bad');
    beep(right?'good':'bad'); buzz(right?30:[60,40,60]);
    if(!right) document.querySelector('.qcard').classList.add('shake');
    // stats
    stats.answered++; if(right) stats.correct++;
    const pc = stats.perCat[cat] = stats.perCat[cat] || {a:0,c:0}; pc.a++; if(right) pc.c++;
    G.streak = right ? G.streak+1 : 0; stats.bestStreak = Math.max(stats.bestStreak, G.streak); saveStats();
    applyResult(cat, right, opts);
    document.getElementById('after').innerHTML = `<button class="big-btn alt" id="next">Next</button><button class="report" id="report">🚩 Report a bad question</button>`;
    document.getElementById('next').onclick = afterAnswer;
    document.getElementById('report').onclick = () => { flagged.add(q.id); store.set('flagged',[...flagged]); toast("Thanks! You won't see that one again."); document.getElementById('report').remove(); };
  };
  document.querySelector('.answers').onclick = e => { const b=e.target.closest('.ans'); if(b) finish(+b.dataset.i); };
  startTimer(settings.timer, ()=>finish(-1));
}

let pendingNext = null;
function applyResult(cat, right, opts){
  const p = G.players[G.turn], multi = G.players.length>1;
  p.asked++; G.total++;
  if(G.mode==='classic'){
    if(right){
      if(opts.crown){ p.crowns.push(cat); p.meter=0; }
      else p.meter = Math.min(3, p.meter+1);
      if(p.crowns.length >= tset.crowns) return pendingNext = () => triviaResults(G.turn);
      pendingNext = p.meter>=3 ? crownPick : classicSpin;
    } else {
      if(opts.crown) p.meter = 0;
      if(!multi){ p.lives--; if(p.lives<=0) return pendingNext = () => triviaResults(); pendingNext = classicSpin; }
      else { G.turn = (G.turn+1)%G.players.length; pendingNext = () => passScreen(classicSpin); }
    }
  } else if(G.mode==='topic'){
    if(right) p.score++;
    if(multi){ G.turn = (G.turn+1)%G.players.length; pendingNext = () => (G.players.every(x=>x.asked>=tset.count) ? triviaResults() : passScreen(nextTopicOrSurvival)); }
    else pendingNext = nextTopicOrSurvival;
  } else { // survival
    if(right) p.score++; else p.lives -= multi ? 1 : 3;
    if(!multi){ if(p.lives<=0){ stats.bestSurvival=Math.max(stats.bestSurvival,p.score); saveStats(); return pendingNext = () => triviaResults(); } pendingNext = nextTopicOrSurvival; }
    else {
      const alive = G.players.filter(x=>x.lives>0);
      if(alive.length<=1) return pendingNext = () => triviaResults(alive.length ? G.players.indexOf(alive[0]) : undefined);
      do { G.turn = (G.turn+1)%G.players.length; } while(G.players[G.turn].lives<=0);
      pendingNext = () => passScreen(nextTopicOrSurvival);
    }
  }
}
function afterAnswer(){ const f = pendingNext; pendingNext=null; f && f(); }
function passScreen(next){
  const p = G.players[G.turn];
  render(`${topBar('', true)}${playersBar()}<div class="pass"><span class="em">📱</span><h2>${esc(p.name)}'s turn</h2><p class="muted" style="font-weight:800">Pass the phone!</p><button class="big-btn" id="ready" style="max-width:320px">I'm ready</button></div>`, confirmLeave(home));
  document.getElementById('ready').onclick = next;
}
function triviaResults(winnerIdx){
  const multi = G.players.length>1;
  let em='🏆', title='', sub='', big='';
  if(G.mode==='classic'){
    const p = G.players[0];
    if(multi){ title = `${esc(G.players[winnerIdx].name)} wins!`; sub = `Collected ${tset.crowns} crowns 👑`; }
    else if(winnerIdx===0){ const m=Math.round((Date.now()-G.startedAt)/60000); title='You win!'; sub=`${tset.crowns} crowns in ${G.total} questions (${m} min)`; }
    else { em='💔'; title='Out of lives'; sub=`You got ${p.crowns.length} of ${tset.crowns} crowns`; }
  } else if(G.mode==='topic'){
    if(multi){ const [a,b]=G.players; title = a.score===b.score ? "It's a tie!" : `${esc((a.score>b.score?a:b).name)} wins!`; em = a.score===b.score?'🤝':'🏆'; }
    else { const p=G.players[0], pct=p.score/tset.count; big = `${p.score}/${tset.count}`; title = pct>=.9?'Genius!':pct>=.7?'Great job!':pct>=.5?'Not bad!':'Keep practicing!'; em = pct>=.7?'🏆':pct>=.5?'👍':'📚'; sub = CATS[tset.cat].name; }
  } else {
    if(multi){ title = winnerIdx!=null ? `${esc(G.players[winnerIdx].name)} survives!` : 'Everyone is out!'; }
    else { em='💀'; big = G.players[0].score; title='Streak over'; sub = `Best survival: ${stats.bestSurvival}`; }
  }
  if(multi || (G.mode==='classic' && winnerIdx===0) || em==='🏆') beep('win');
  const board = multi ? `<div class="board">${G.players.map(p=>`<div class="opt"><b>${esc(p.name)}</b><span class="display" style="font-size:20px">${G.mode==='classic'? p.crowns.length+' 👑' : p.score}</span></div>`).join('')}</div>` : '';
  render(`${topBar('Results', true)}<div class="result pop"><div class="em">${em}</div>${big!==''?`<div class="score-big">${big}</div>`:''}<h2>${title}</h2><p class="muted" style="font-weight:800">${sub}</p>${board}</div>
    <button class="big-btn" id="again">Play again</button><button class="ghost-btn" id="menu">Change mode</button>`, home);
  document.getElementById('again').onclick = startTrivia;
  document.getElementById('menu').onclick = triviaSetup;
  G = null;
}

// ================= WOULD YOU RATHER =================
const wset = Object.assign({mode:'solo', packs:['tricky','funny','deep','powers']}, store.get('wset', {}));
async function wyrSetup(){
  const packs = await loadJSON('data/wyr.json');
  const modes = [['solo','👤','Solo','Just pick and think about it'],['match','💞','Match','Both pick secretly — did you match?'],['guess','🔮','Guess','Guess what the other person picked']];
  render(`${topBar('Would You Rather', true)}
    <div class="section-title">Mode</div>
    <div class="opt-list" id="modes">${modes.map(m=>`<button class="opt ${wset.mode===m[0]?'on':''}" data-v="${m[0]}"><span class="em">${m[1]}</span><span><b>${m[2]}</b><small>${m[3]}</small></span></button>`).join('')}</div>
    <div class="section-title">Packs</div>
    <div class="chips" id="packs">${Object.entries(packs).map(([k,p])=>{ const locked = p.adult && !settings.adult; return `<button class="chip ${wset.packs.includes(k)&&!locked?'on':''} ${locked?'locked':''}" data-v="${k}" data-locked="${locked}">${p.emoji} ${p.name}${locked?' 🔒':''} <span class="muted">${p.items.length}</span></button>`; }).join('')}</div>
    <button class="big-btn" id="start">Play</button>
  `);
  document.getElementById('modes').onclick = e => { const b=e.target.closest('.opt'); if(!b) return; wset.mode=b.dataset.v; document.querySelectorAll('#modes .opt').forEach(x=>x.classList.toggle('on',x===b)); };
  document.getElementById('packs').onclick = e => {
    const b=e.target.closest('.chip'); if(!b) return;
    if(b.dataset.locked==='true') return toast('Turn on 18+ content in Settings ⚙️');
    const k=b.dataset.v; wset.packs = wset.packs.includes(k) ? wset.packs.filter(x=>x!==k) : [...wset.packs,k]; b.classList.toggle('on');
  };
  document.getElementById('start').onclick = () => {
    const active = wset.packs.filter(k=>packs[k] && (!packs[k].adult || settings.adult));
    if(!active.length) return toast('Pick at least one pack');
    store.set('wset', wset);
    const deck = shuffle(active.flatMap(k=>packs[k].items.map(it=>({pack:k, a:it[0], b:it[1]}))));
    W = {deck, i:0, mode:wset.mode, matches:0, rounds:0, score:[0,0], chooser:0};
    wyrRound();
  };
}
let W = null;
function wyrCard(item, extraTop){
  return `<div class="wyr-q">${extraTop||'Would you rather…'}</div>
  <div class="wyr"><button class="wyr-opt wyr-a" data-v="0">${esc(item.a)}</button><div class="or">OR</div><button class="wyr-opt wyr-b" data-v="1">${esc(item.b)}</button></div>`;
}
function wyrRound(){
  if(W.i >= W.deck.length){ W.deck = shuffle(W.deck); W.i = 0; toast('You went through every question — reshuffled!'); }
  const item = W.deck[W.i];
  const names = [settings.p1, settings.p2];
  const header = W.mode==='match' ? `<p class="center muted" style="font-weight:800;margin:0 0 8px">💞 Matches: ${W.matches}/${W.rounds}</p>`
               : W.mode==='guess' ? `<p class="center muted" style="font-weight:800;margin:0 0 8px">🔮 ${esc(names[0])} ${W.score[0]} · ${esc(names[1])} ${W.score[1]}</p>` : '';
  const leave = W.mode==='solo' ? null : confirmLeave(home);
  if(W.mode==='solo'){
    render(`${topBar('Would You Rather', true)}${wyrCard(item)}<div id="after" style="min-height:90px"></div>`, wyrSetup);
    bindWyr(v => { markPick(v); document.getElementById('after').innerHTML = `<button class="big-btn alt" id="next">Next</button>`; document.getElementById('next').onclick = () => { W.i++; wyrRound(); }; });
    return;
  }
  // 2-player: first picker chooses secretly
  const first = W.mode==='guess' ? W.chooser : 0, second = 1-first;
  const prompt1 = `${esc(names[first])}, pick secretly 🤫`;
  render(`${topBar('Would You Rather', true)}${header}${wyrCard(item, prompt1)}`, leave);
  bindWyr(v1 => {
    buzz(20);
    render(`${topBar('', true)}<div class="pass"><span class="em">🙈</span><h2>Pass to ${esc(names[second])}</h2><p class="muted" style="font-weight:800">${W.mode==='match'?'Now you pick — no peeking!':'Guess what they picked!'}</p><button class="big-btn" id="ready" style="max-width:320px">I'm ready</button></div>`, leave);
    document.getElementById('ready').onclick = () => {
      const prompt2 = W.mode==='match' ? `${esc(names[second])}, your pick` : `${esc(names[second])}: what did ${esc(names[first])} pick?`;
      render(`${topBar('Would You Rather', true)}${header}${wyrCard(item, prompt2)}<div id="after"></div>`, leave);
      bindWyr(v2 => {
        W.rounds++;
        const same = v1===v2;
        const opts = document.querySelectorAll('.wyr-opt');
        opts.forEach((o,i)=>{ o.disabled=true; const who=[]; if(i===v1) who.push(names[first]); if(W.mode==='match' && i===v2) who.push(names[second]); if(who.length){ o.classList.add('picked'); o.insertAdjacentHTML('beforeend',`<span class="who">${who.map(esc).join(' & ')} ✓</span>`);} else o.classList.add('faded'); });
        let msg;
        if(W.mode==='match'){ if(same) W.matches++; msg = same ? '💞 It\'s a match!' : '⚡ Split! Defend your choice.'; }
        else { if(same) W.score[second]++; msg = same ? `🔮 ${esc(names[second])} guessed right! +1` : `❌ Wrong! ${esc(names[first])} picked the other one.`; W.chooser = second; }
        beep(same?'good':'bad'); buzz(same?30:[50,30,50]);
        document.getElementById('after').innerHTML = `<div class="match-banner">${msg}</div><button class="big-btn alt" id="next">Next</button>`;
        document.getElementById('next').onclick = () => { W.i++; wyrRound(); };
      });
    };
  });
}
function bindWyr(fn){
  let used=false;
  document.querySelectorAll('.wyr-opt').forEach(b=>b.onclick=()=>{ if(used) return; used=true; fn(+b.dataset.v); });
}
function markPick(v){ document.querySelectorAll('.wyr-opt').forEach((o,i)=>{ o.disabled=true; o.classList.add(i===v?'picked':'faded'); }); buzz(20); }

// ================= TRUTH OR DARE =================
const dset = Object.assign({players:null, cats:['chill','funny','couples'], gradual:false}, store.get('dset', {}));
async function todSetup(){
  const data = await loadJSON('data/tod.json');
  if(!dset.players || !dset.players.length) dset.players = [settings.p1, settings.p2];
  const drawPlayers = () => {
    document.getElementById('plist').innerHTML = dset.players.map((n,i)=>`<div class="row"><input type="text" value="${esc(n)}" data-i="${i}" maxlength="18">${dset.players.length>2?`<button class="icon-btn" data-rm="${i}">✕</button>`:''}</div>`).join('')
      + (dset.players.length<8 ? `<button class="ghost-btn" id="addp" style="margin-top:0">+ Add player</button>` : '');
    const add = document.getElementById('addp'); if(add) add.onclick = () => { dset.players.push('Player '+(dset.players.length+1)); drawPlayers(); };
  };
  render(`${topBar('Truth or Dare', true)}
    <div class="section-title">Players</div><div class="plist" id="plist"></div>
    <div class="section-title">Categories</div>
    <div class="chips" id="cats">${TOD_ORDER.map(k=>{ const c=data[k], locked=c.adult&&!settings.adult; return `<button class="chip ${dset.cats.includes(k)&&!locked?'on':''} ${locked?'locked':''}" data-v="${k}" data-locked="${locked}">${c.emoji} ${c.name}${locked?' 🔒':''}</button>`; }).join('')}</div>
    ${settings.adult?'':'<p class="muted" style="font-size:13px;font-weight:700;margin:8px 2px 0">🔒 Flirty and 18+ unlock in Settings ⚙️</p>'}
    <div class="set-row" style="border:0;margin-top:8px"><div><b>🌡️ Heat up gradually</b><small>Start mild, get spicier each round</small></div><button class="switch ${dset.gradual?'on':''}" id="grad"></button></div>
    <button class="big-btn" id="start">Play</button>
  `);
  drawPlayers();
  const pl = document.getElementById('plist');
  pl.oninput = e => { if(e.target.dataset.i!=null) dset.players[+e.target.dataset.i] = e.target.value; };
  pl.onclick = e => { const b=e.target.closest('[data-rm]'); if(b){ dset.players.splice(+b.dataset.rm,1); drawPlayers(); } };
  document.getElementById('cats').onclick = e => {
    const b=e.target.closest('.chip'); if(!b) return;
    if(b.dataset.locked==='true') return toast('Turn on 18+ content in Settings ⚙️');
    const k=b.dataset.v; dset.cats = dset.cats.includes(k) ? dset.cats.filter(x=>x!==k) : [...dset.cats,k]; b.classList.toggle('on');
  };
  document.getElementById('grad').onclick = e => { dset.gradual=!dset.gradual; e.currentTarget.classList.toggle('on', dset.gradual); };
  document.getElementById('start').onclick = () => {
    dset.players = dset.players.map((n,i)=>n.trim()||('Player '+(i+1)));
    const cats = TOD_ORDER.filter(k=>dset.cats.includes(k) && (!data[k].adult || settings.adult));
    if(!cats.length) return toast('Pick at least one category');
    store.set('dset', dset);
    const pools = {}; cats.forEach(k=>pools[k] = {truth:shuffle(data[k].truth), dare:shuffle(data[k].dare)});
    T = {data, cats, pools, turn:0, count:0, adultOn: cats.some(k=>data[k].adult)};
    todTurn();
  };
}
let T = null;
function todLevel(){
  if(!dset.gradual || T.cats.length===1) return T.cats.length-1;
  const perLevel = Math.max(2, dset.players.length*2);
  return Math.min(T.cats.length-1, Math.floor(T.count/perLevel));
}
function todPickCat(){
  if(!dset.gradual) return pick(T.cats);
  const lvl = todLevel();
  return Math.random()<0.7 || lvl===0 ? T.cats[lvl] : T.cats[Math.floor(Math.random()*lvl)];
}
function todDraw(kind){
  const cat = todPickCat(); const pool = T.pools[cat];
  if(!pool[kind].length) pool[kind] = shuffle(T.data[cat][kind]);
  return {cat, kind, text: pool[kind].pop()};
}
function todTurn(){
  const name = dset.players[T.turn];
  const heat = dset.gradual ? `<div class="heat">Heat: ${T.cats.slice(0, todLevel()+1).map(k=>T.data[k].emoji).join(' ')}</div>` : '';
  render(`${topBar('Truth or Dare', true)}
    <p class="center muted" style="font-weight:800;margin:20px 0 0">Round ${Math.floor(T.count/dset.players.length)+1}</p>
    <div class="turn-name pop">${esc(name)}</div>${heat}
    <p class="center muted" style="font-weight:800">Truth or dare?</p>
    <div class="tod-btns"><button class="tod-btn t-truth" data-k="truth">Truth</button><button class="tod-btn t-dare" data-k="dare">Dare</button><button class="tod-btn t-rand" data-k="rand">🎲 Let fate decide</button></div>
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
  const meta = T.data[card.cat];
  beep('tick'); buzz(20);
  render(`${topBar('Truth or Dare', true)}
    <div class="turn-name" style="font-size:26px">${esc(name)}</div>
    <div class="tod-card pop"><div class="kind" style="color:${card.kind==='truth'?'#3b6cff':'#ff3d7f'}">${card.kind==='truth'?'🗣️ TRUTH':'🔥 DARE'}</div>
      <div class="txt">${esc(card.text)}</div>
      <div class="from">${meta.emoji} ${meta.name} · "me" = ${esc(asker)}</div></div>
    <button class="big-btn" id="done">Done ✓</button>
    <div class="row" style="margin-top:10px"><button class="ghost-btn" id="swap" style="margin:0">🔄 Swap card</button><button class="ghost-btn" id="skip" style="margin:0">🐔 Chicken out</button></div>
  `, confirmLeave(home));
  const next = () => { T.count++; T.turn = (T.turn+1)%dset.players.length; todTurn(); };
  document.getElementById('done').onclick = next;
  document.getElementById('swap').onclick = () => todShow(todDraw(card.kind));
  document.getElementById('skip').onclick = () => {
    const pen = pick(T.adultOn ? SKIP_PENALTIES.concat(SKIP_PENALTIES_ADULT) : SKIP_PENALTIES);
    askDialog('🐔 Chicken!', `Penalty: ${pen}`, 'Done', next, true);
  };
}

// ================= SETTINGS / DIALOGS =================
const modal = document.getElementById('modal');
function closeModal(){ modal.classList.add('hidden'); modal.classList.remove('center-modal'); modal.innerHTML=''; }
modal.addEventListener('click', e => { if(e.target===modal) closeModal(); });
function askDialog(title, body, okText, onOk, noCancel){
  modal.classList.remove('hidden'); modal.classList.add('center-modal');
  modal.innerHTML = `<div class="dialog pop"><h2 style="font-size:24px">${title}</h2><p style="font-weight:700;font-size:17px;line-height:1.4">${esc(body)}</p>
    <button class="big-btn" id="d-ok" style="margin-top:10px">${okText}</button>${noCancel?'':'<button class="ghost-btn" id="d-cancel">Cancel</button>'}</div>`;
  document.getElementById('d-ok').onclick = () => { closeModal(); onOk(); };
  const c = document.getElementById('d-cancel'); if(c) c.onclick = closeModal;
}
function openSettings(){
  modal.classList.remove('hidden','center-modal');
  const sw = (k) => `<button class="switch ${settings[k]?'on':''}" data-k="${k}"></button>`;
  modal.innerHTML = `<div class="sheet">
    <h2>Settings</h2>
    <div class="section-title">Player names</div>
    <div class="row"><input type="text" id="s-p1" value="${esc(settings.p1)}" maxlength="18"><input type="text" id="s-p2" value="${esc(settings.p2)}" maxlength="18"></div>
    <div class="section-title">Trivia timer</div>
    <div class="seg" id="s-timer">${[[0,'Off'],[15,'15s'],[20,'20s'],[30,'30s']].map(([v,l])=>`<button data-v="${v}" class="${settings.timer==v?'on':''}">${l}</button>`).join('')}</div>
    <div class="set-row"><div><b>🔊 Sound</b></div>${sw('sound')}</div>
    <div class="set-row"><div><b>📳 Vibration</b></div>${sw('vibrate')}</div>
    <div class="set-row"><div><b>🔞 18+ content</b><small>Unlocks Flirty & 18+ Truth or Dare and the Spicy Would You Rather pack</small></div>${sw('adult')}</div>
    <div class="set-row"><div><b>Reset trivia progress</b><small>Stats, seen questions & reported questions</small></div><button class="chip" id="s-reset">Reset</button></div>
    <button class="big-btn alt" id="s-close">Save</button>
    <p class="credits">Trivia questions from <a href="https://github.com/uberspot/OpenTriviaQA" target="_blank" rel="noopener">OpenTriviaQA</a>, licensed <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a> (cleaned and recategorized). Some questions are a few years old — use 🚩 to hide bad ones. Would You Rather and Truth or Dare content written for this app.</p>
  </div>`;
  bindSeg('s-timer', v=>settings.timer=+v);
  modal.querySelectorAll('.switch').forEach(s=>s.onclick=()=>{
    const k=s.dataset.k;
    if(k==='adult' && !settings.adult){
      askDialog('Are you 18 or older?', 'This unlocks explicit sexual content meant for consenting adults.', "Yes, I'm 18+", ()=>{ settings.adult=true; saveSettings(); openSettings(); });
      return;
    }
    settings[k]=!settings[k]; s.classList.toggle('on', settings[k]);
  });
  document.getElementById('s-reset').onclick = () => askDialog('Reset progress?', 'This clears your stats and question history.', 'Reset', ()=>{
    Object.keys(localStorage).filter(k=>k.startsWith('mg_deck_')||k==='mg_stats'||k==='mg_flagged').forEach(k=>localStorage.removeItem(k));
    Object.assign(stats,{answered:0,correct:0,bestStreak:0,bestSurvival:0,perCat:{}}); flagged=new Set(); toast('Progress reset'); home();
  });
  document.getElementById('s-close').onclick = () => {
    settings.p1 = document.getElementById('s-p1').value.trim() || 'Player 1';
    settings.p2 = document.getElementById('s-p2').value.trim() || 'Player 2';
    saveSettings(); closeModal();
    if(!G && !W && !T) home(); else toast('Saved');
  };
}

// ---------- boot ----------
if('serviceWorker' in navigator && location.protocol==='https:'){ navigator.serviceWorker.register('sw.js').catch(()=>{}); }
// clear game refs when going home so settings knows we're idle
const _home = home; home = function(){ G=null; W=null; T=null; _home(); };
home();
prefetchAll();
