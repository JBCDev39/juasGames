/* Couple party games: Who's More Likely To… and Never Have I Ever (couples edition). */
'use strict';
const CP_COLORS = {cute:'#ff6f91', funny:'#f4c95a', chaos:'#f2a64a', spicy:'#ff4f6e', mild:'#7fd1a8', couples:'#ec5f86'};
const CP_ICONS = {cute:'heart', funny:'laugh', chaos:'bolt', spicy:'flame', mild:'mug', couples:'hearts'};
const lkset = Object.assign({cats:['cute','funny','chaos'], count:10}, store.get('lkset', {}));
const nhset = Object.assign({cats:['mild','couples'], count:15, sip:false}, store.get('nhset', {}));
let CP = null;
function cpReset(){ CP = null; }
function cpActive(){ return !!CP; }

function cpSetup(kind){
  setHeat(0);
  loadJSON('data/couple.json').then(all => {
    const data = all[kind], S = kind==='likely' ? lkset : nhset, title = kind==='likely' ? "Who's More Likely" : 'Never Have I Ever';
    render(`${topBar(title, true)}
      <p class="center hand" style="color:var(--gold);margin:0 0 6px">${kind==='likely'?'count to three, then point at who it is':'admit it if you have — then spill the story'}</p>
      <div class="km-vs"><span>${esc(settings.p1)}</span>${icon(kind==='likely'?'target':'glass','',kind==='likely'?'#f4bf5a':'#f2a64a')}<span>${esc(settings.p2)}</span></div>
      <div class="section-title">Categories</div>
      <div class="chips" id="cp-cats">${Object.entries(data).map(([k,c])=>{ const locked=c.adult&&!settings.adult, col=CP_COLORS[k]; return `<button class="chip ${S.cats.includes(k)&&!locked?'on':''} ${locked?'locked':''}" style="--c:${col}" data-v="${k}" data-locked="${locked}">${icon(locked?'lock':CP_ICONS[k],'',col)} ${c.name} <span class="n">${c.items.length}</span></button>`; }).join('')}</div>
      <div class="section-title">How many cards</div>
      <div class="seg" id="cp-n">${[10,15,25].map(n=>`<button data-v="${n}" class="${S.count==n?'on':''}">${n}</button>`).join('')}</div>
      ${kind==='nhie'?`<div class="set-row" style="border:0;margin-top:6px"><div class="lbl">${icon('glass','','#f2a64a')}<div><b>Sip mode</b><small>Take a sip if you have (water counts!)</small></div></div><button class="switch ${S.sip?'on':''}" id="cp-sip" aria-label="Sip mode"></button></div>`:''}
      <button class="big-btn" id="start">${icon('sparkle')} Play</button>`);
    bindSeg('cp-n', v=>S.count=+v);
    $('cp-cats').onclick = e => { const b=e.target.closest('.chip'); if(!b) return;
      if(b.dataset.locked==='true') return toast('Turn on 18+ content in Settings');
      beep('tap'); const k=b.dataset.v; S.cats = S.cats.includes(k) ? S.cats.filter(x=>x!==k) : [...S.cats,k]; b.classList.toggle('on'); };
    const sip = $('cp-sip'); if(sip) sip.onclick = () => { S.sip=!S.sip; sip.classList.toggle('on',S.sip); beep('tap'); };
    $('start').onclick = () => {
      const cats = Object.keys(data).filter(k=>S.cats.includes(k) && (!data[k].adult || settings.adult));
      if(!cats.length) return toast('Pick at least one category');
      store.set(kind==='likely'?'lkset':'nhset', S);
      const deck = shuffle(cats.flatMap(k=>data[k].items.map(t=>({cat:k, t})))).slice(0, S.count);
      CP = {kind, deck, i:0, names:[settings.p1, settings.p2], agree:0, votes:[0,0], had:[0,0], both:0, picks:[[],[]]};
      kind==='likely' ? lkCard() : nhCard();
    };
  });
}
function cpTag(c, label){ return `<div class="qhead"><span class="cat-tag" style="--c:${CP_COLORS[c.cat]}">${icon(CP_ICONS[c.cat],'',CP_COLORS[c.cat])} ${label}</span><span class="muted" style="font-weight:800">${CP.i+1} / ${CP.deck.length}</span></div>`; }

// ---------- Who's More Likely To ----------
function lkCard(){
  if(CP.i >= CP.deck.length) return lkEnd();
  const c = CP.deck[CP.i]; setHeat(c.cat==='spicy'?3:0);
  render(`${topBar("Who's More Likely", true)}${cpTag(c, "Who's more likely…")}
    <div class="qcard lk-card">${esc(c.t.replace(/^Who's more likely to /,'… to '))}</div>
    <div id="cp-act"><button class="big-btn" id="count">${icon('target')} 3, 2, 1… point!</button></div>`, confirmLeave(home));
  $('count').onclick = () => {
    const act = $('cp-act'); let n = 3;
    const tick = () => {
      if(n>0){ act.innerHTML = `<div class="lk-count pop">${n}</div>`; beep('tick'); buzz(15); n--; setTimeout(tick, 650); }
      else { act.innerHTML = `<div class="lk-count go pop">Point!</div>`; beep('flip'); buzz(40); setTimeout(choose, 900); }
    };
    tick();
  };
  const choose = () => {
    $('cp-act').innerHTML = `<p class="center muted" style="font-weight:800;margin:10px 0 8px">Who did you both point at?</p>
      <div class="sd-buzzers"><button class="sd-buzz b0" data-v="0">${icon('person')}<span>${esc(CP.names[0])}</span></button><button class="sd-buzz b1" data-v="1">${icon('person')}<span>${esc(CP.names[1])}</span></button></div>
      <button class="ghost-btn" id="lk-split">${icon('bolt','','#f4bf5a')} We disagreed!</button>`;
    document.querySelector('#cp-act .sd-buzzers').onclick = e => { const b=e.target.closest('.sd-buzz'); if(!b) return; const v=+b.dataset.v;
      CP.agree++; CP.votes[v]++; CP.picks[v].push(c.t); beep('good'); burst(b, ['#f4bf5a','#ec5f86','#fff4ea'], 14); next(`${esc(CP.names[v])} it is!`); };
    $('lk-split').onclick = () => { beep('bad'); next('Split decision — defend yourselves!'); };
  };
  const next = msg => {
    document.querySelectorAll('#cp-act button').forEach(b=>b.disabled=true);
    const bar = document.createElement('div'); bar.id='result-bar'; bar.className='result-bar good';
    bar.innerHTML = `<div class="rb"><div class="rb-top"><div class="feedback show good" style="font-size:28px">${msg}</div></div><button class="big-btn alt" id="next">${CP.i+1>=CP.deck.length?'See results':'Next card'}</button></div>`;
    document.body.appendChild(bar); document.querySelector('.screen').classList.add('has-bar');
    $('next').onclick = () => { CP.i++; lkCard(); };
  };
}
function lkEnd(){
  const [a,b] = CP.names, [va,vb] = CP.votes, n = CP.deck.length;
  const list = (i) => CP.picks[i].length ? `<ul class="lk-list">${CP.picks[i].slice(0,5).map(t=>`<li>${esc(t.replace(/^Who's more likely /,'').replace(/\?$/,''))}</li>`).join('')}</ul>` : '';
  render(`${topBar('Results', true)}<div class="result">${icon('target','hero','#f4bf5a')}<h2>You agreed on ${CP.agree} of ${n}</h2>
    <p class="muted" style="font-weight:800">${CP.agree/n>=.7?'You two are on the same page.':CP.agree/n>=.4?'Mostly in sync… mostly.':'Lots to talk about!'}</p>
    <div class="board stagger"><div class="opt"><span><b>${esc(a)}</b><small>picked ${va} time${va==1?'':'s'}</small>${list(0)}</span></div>
    <div class="opt"><span><b>${esc(b)}</b><small>picked ${vb} time${vb==1?'':'s'}</small>${list(1)}</span></div></div></div>
    <button class="big-btn" id="again">${icon('reset')} Play again</button><button class="ghost-btn" id="menu">Change categories</button>`, home);
  beep('win'); setTimeout(()=>confetti(), 250);
  $('again').onclick = () => cpSetup('likely') ; $('menu').onclick = () => cpSetup('likely');
  CP = null;
}

// ---------- Never Have I Ever ----------
function nhCard(){
  if(CP.i >= CP.deck.length) return nhEnd();
  const c = CP.deck[CP.i], sel = [false,false]; setHeat(c.cat==='spicy'?3:0);
  render(`${topBar('Never Have I Ever', true)}${cpTag(c, CP.kind==='nhie'?'Never have I ever…':'')}
    <div class="qcard lk-card">${esc(c.t.replace(/^Never have I ever /,'… '))}</div>
    <p class="center muted" style="font-weight:800;margin:14px 0 8px">Tap your name if you HAVE${nhset.sip?' (and take a sip)':''}</p>
    <div class="nh-btns">${CP.names.map((n,i)=>`<button class="nh-btn" data-i="${i}">${icon('check')}<span>${esc(n)}</span><small>I have</small></button>`).join('')}</div>
    <button class="big-btn alt" id="next">${CP.i+1>=CP.deck.length?'See results':'Next card'}</button>`, confirmLeave(home));
  document.querySelector('.nh-btns').onclick = e => { const b=e.target.closest('.nh-btn'); if(!b) return; const i=+b.dataset.i; sel[i]=!sel[i]; b.classList.toggle('on', sel[i]); beep(sel[i]?'flip':'tap'); buzz(15);
    if(sel[i]) burst(b, ['#f2a64a','#f4bf5a','#fff4ea'], 10); };
  $('next').onclick = () => {
    sel.forEach((s,i)=>{ if(s) CP.had[i]++; }); if(sel[0]&&sel[1]) CP.both++;
    if(sel.some(Boolean) && !$('nh-story')){
      const who = sel[0]&&sel[1] ? 'Both of you' : esc(CP.names[sel[0]?0:1]);
      $('next').insertAdjacentHTML('beforebegin', `<p class="center hand" id="nh-story" style="color:var(--gold);font-size:26px;margin:12px 0 0">${who} — tell the story!</p>`);
      $('next').textContent = 'Story told, next!'; $('next').onclick = () => { CP.i++; nhCard(); }; return;
    }
    CP.i++; nhCard();
  };
}
function nhEnd(){
  const [a,b] = CP.names, [ha,hb] = CP.had, n = CP.deck.length;
  const title = ha===hb ? 'Equally wild!' : `${esc(ha>hb?a:b)} has lived a little more`;
  render(`${topBar('Results', true)}<div class="result">${icon('glass','hero','#f2a64a')}<h2>${title}</h2>
    <p class="muted" style="font-weight:800">You've both done ${CP.both} of these ${n} things</p>
    <div class="board stagger"><div class="opt"><b>${esc(a)}</b><span class="v">${ha}/${n}</span></div><div class="opt"><b>${esc(b)}</b><span class="v">${hb}/${n}</span></div></div></div>
    <button class="big-btn" id="again">${icon('reset')} Play again</button><button class="ghost-btn" id="menu">Change categories</button>`, home);
  beep('win'); setTimeout(()=>confetti(['#f2a64a','#f4bf5a','#ec5f86','#fff4ea']), 250);
  $('again').onclick = () => cpSetup('nhie'); $('menu').onclick = () => cpSetup('nhie');
  CP = null;
}
