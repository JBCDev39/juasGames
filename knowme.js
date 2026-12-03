/* How well do you know me? — one partner answers about themselves in secret, the other guesses. */
'use strict';
const KM_ORDER = ['basics','habits','personality','us','dreams','spicy'];
const KM_ICON = {basics:'heart', habits:'mug', personality:'sparkle', us:'hearts', dreams:'moon', spicy:'flame'};
const KM_COLOR = {basics:'#ff6f91', habits:'#f2a64a', personality:'#a585ff', us:'#ec5f86', dreams:'#5fc0cc', spicy:'#ff4f6e'};
const kmset = Object.assign({cats:['basics','habits','personality','us'], count:5}, store.get('kmset', {}));
let KM = null;
function kmReset(){ KM = null; }
function kmActive(){ return !!KM; }

async function knowMeSetup(){
  setHeat(0);
  const data = await loadJSON('data/knowme.json');
  render(`${topBar('Know Me', true)}
    <p class="center hand" style="color:var(--gold);margin:0 0 6px">how well do you really know each other?</p>
    <div class="km-vs"><span>${esc(settings.p1)}</span>${icon('hearts','','#ec5f86')}<span>${esc(settings.p2)}</span></div>
    <p class="muted center" style="font-size:13px;font-weight:700;margin:4px 0 0">Change names in Settings</p>
    <div class="section-title">Categories</div>
    <div class="chips" id="km-cats">${KM_ORDER.map(k=>{ const c=data[k], locked=c.adult&&!settings.adult, col=KM_COLOR[k]; return `<button class="chip ${kmset.cats.includes(k)&&!locked?'on':''} ${locked?'locked':''}" style="--c:${col}" data-v="${k}" data-locked="${locked}">${icon(locked?'lock':KM_ICON[k],'',col)} ${c.name} <span class="n">${c.items.length}</span></button>`; }).join('')}</div>
    <div class="section-title">Questions each</div>
    <div class="seg" id="km-n">${[5,10,15].map(n=>`<button data-v="${n}" class="${kmset.count==n?'on':''}">${n}</button>`).join('')}</div>
    <div class="km-how">
      <div>${icon('lock','','#f4bf5a')}<span>One of you answers about yourself, in secret</span></div>
      <div>${icon('phone','','#ec5f86')}<span>Hand the phone over</span></div>
      <div>${icon('orb','','#a585ff')}<span>The other guesses — 1 point if you match</span></div>
    </div>
    <button class="big-btn" id="start">${icon('hearts')} Play</button>
  `);
  bindSeg('km-n', v=>kmset.count=+v);
  $('km-cats').onclick = e => {
    const b=e.target.closest('.chip'); if(!b) return;
    if(b.dataset.locked==='true') return toast('Turn on 18+ content in Settings');
    beep('tap'); const k=b.dataset.v; kmset.cats = kmset.cats.includes(k) ? kmset.cats.filter(x=>x!==k) : [...kmset.cats,k]; b.classList.toggle('on');
  };
  $('start').onclick = () => {
    const cats = KM_ORDER.filter(k=>kmset.cats.includes(k) && (!data[k].adult || settings.adult));
    if(!cats.length) return toast('Pick at least one category');
    store.set('kmset', kmset);
    const deck = shuffle(cats.flatMap(k=>data[k].items.map(it=>Object.assign({cat:k}, it))));
    KM = {deck, i:0, names:[settings.p1, settings.p2], score:[0,0], asked:[0,0], subject:0, total:kmset.count*2, n:0};
    kmAsk(true);
  };
}
function kmText(s, subj){ const o = 1-subj; return esc(s).replace(/\{n\}/g, esc(KM.names[subj])).replace(/\{o\}/g, esc(KM.names[o])); }
function kmHeader(){
  return `<div class="players">${[0,1].map(i=>`<div class="pcard"><div class="head"><span class="nm">${esc(KM.names[i])}</span><span class="sc">${KM.score[i]}</span></div></div>`).join('')}</div>
    <p class="center muted" style="font-weight:800;font-size:13px;margin:-4px 0 8px">Question ${KM.n+1} of ${KM.total}</p>`;
}
function kmCard(q, subj, prompt){
  return `<div class="qhead"><span class="cat-tag" style="--c:${KM_COLOR[q.cat]}">${icon(KM_ICON[q.cat],'',KM_COLOR[q.cat])} About ${esc(KM.names[subj])}</span><span class="hand" style="color:var(--gold);font-size:22px">${prompt}</span></div>
    <div class="qcard">${kmText(q.q, subj)}</div>`;
}
// first: the subject already holds the phone (they guessed last), so no hand-off screen needed except at the very start
function kmAsk(first){
  if(KM.n >= KM.total) return kmEnd();
  if(KM.i >= KM.deck.length){ KM.deck = shuffle(KM.deck); KM.i = 0; }
  const q = KM.deck[KM.i++], subj = KM.subject, guesser = 1-subj;
  setHeat(q.cat==='spicy' ? 3 : 0);
  const answerScreen = () => {
    render(`${topBar('Know Me', true)}${kmHeader()}${kmCard(q, subj, 'answer secretly')}
      <p class="center" style="font-weight:800;margin:12px 0 0">${esc(KM.names[subj])}, what's the real answer?</p>
      <div id="km-act"></div>
      <button class="report" id="km-skip" style="margin-top:14px">${icon('swap','','#c4a5b8')} Skip this question</button>`, confirmLeave(home));
    $('km-skip').onclick = () => kmAsk(true);
    if(q.o){
      const opts = q.o.map(o=>kmText(o, subj));
      $('km-act').innerHTML = `<div class="answers">${opts.map((o,n)=>`<button class="ans" data-n="${n}"><span class="k">${LETTERS[n]}</span><span>${o}</span></button>`).join('')}</div>`;
      document.querySelector('#km-act .answers').onclick = e => { const b=e.target.closest('.ans'); if(!b) return; beep('tap'); buzz(20); handOff(+b.dataset.n); };
    } else {
      $('km-act').innerHTML = `<input type="text" id="km-in" maxlength="80" placeholder="Type your answer…" style="margin-top:12px" autocomplete="off">
        <button class="big-btn" id="km-lock">${icon('lock')} Lock it in</button>`;
      $('km-lock').onclick = () => { const v=$('km-in').value.trim(); if(!v) return toast('Type an answer first'); beep('tap'); handOff(v); };
    }
  };
  const handOff = (answer) => {
    render(`${topBar('', true)}<div class="pass">${icon('phone','','#ec5f86')}<h2>Pass to ${esc(KM.names[guesser])}</h2><p class="hand" style="color:var(--gold)">time to guess — no peeking, ${esc(KM.names[subj])}!</p><button class="big-btn" id="ready" style="max-width:320px">I'm ready</button></div>`, confirmLeave(home));
    $('ready').onclick = () => guessScreen(answer);
  };
  const guessScreen = (answer) => {
    render(`${topBar('Know Me', true)}${kmHeader()}${kmCard(q, subj, 'your guess')}
      <p class="center" style="font-weight:800;margin:12px 0 0">${esc(KM.names[guesser])}, what did ${esc(KM.names[subj])} say?</p>
      <div id="km-act"></div>`, confirmLeave(home));
    if(q.o){
      const opts = q.o.map(o=>kmText(o, subj));
      $('km-act').innerHTML = `<div class="answers">${opts.map((o,n)=>`<button class="ans" data-n="${n}"><span class="k">${LETTERS[n]}</span><span>${o}</span></button>`).join('')}</div>`;
      document.querySelector('#km-act .answers').onclick = e => {
        const b=e.target.closest('.ans'); if(!b) return;
        const g=+b.dataset.n, right = g===answer;
        document.querySelectorAll('#km-act .ans').forEach((x,n)=>{ x.disabled=true; if(n===answer) x.classList.add('right'); else if(n===g) x.classList.add('wrong'); else x.classList.add('dim'); });
        result(right, null);
      };
    } else {
      $('km-act').innerHTML = `<p class="center muted" style="font-weight:700;margin:8px 0 0">Say your guess out loud, then reveal.</p>
        <button class="big-btn" id="km-rev">${icon('sparkle')} Reveal ${esc(KM.names[subj])}'s answer</button>`;
      $('km-rev').onclick = () => {
        beep('flip');
        $('km-act').innerHTML = `<div class="sd-answer pop">${esc(answer)}</div>
          <p class="center muted" style="font-weight:800;margin:8px 0 0">${esc(KM.names[subj])}, was the guess close enough?</p>
          <div class="row" style="margin-top:10px"><button class="ghost-btn sd-no" id="km-no" style="margin:0">${icon('close','','#ff5f6d')} Nope</button><button class="ghost-btn sd-yes" id="km-yes" style="margin:0">${icon('check','','#5fd39a')} Got it</button></div>`;
        $('km-yes').onclick = () => result(true, answer);
        $('km-no').onclick = () => result(false, answer);
      };
    }
  };
  let done = false;
  const result = (right) => {
    if(done) return; done = true;
    document.querySelectorAll('#km-act button').forEach(b=>b.disabled=true);
    KM.asked[guesser]++; if(right) KM.score[guesser]++;
    KM.n++; KM.subject = guesser; // the guesser holds the phone, so they answer about themselves next
    const pb = document.querySelector('.players'); if(pb) pb.outerHTML = `<div class="players">${[0,1].map(i=>`<div class="pcard"><div class="head"><span class="nm">${esc(KM.names[i])}</span><span class="sc">${KM.score[i]}</span></div></div>`).join('')}</div>`;
    beep(right?'good':'bad'); buzz(right?30:[50,30,50]);
    if(right) burst(document.querySelector('.qcard'), ['#ec5f86','#ff9ab6','#f4bf5a','#fff4ea'], 20);
    const line = right ? pick(['You know them!','Mind reader!','Nailed it!','Soulmate energy!']) : pick(['Hmm… really?','Not even close!','We need to talk…','Ouch!']);
    const bar = document.createElement('div'); bar.id='result-bar'; bar.className='result-bar '+(right?'good':'bad');
    const last = KM.n >= KM.total;
    bar.innerHTML = `<div class="rb"><div class="rb-top"><div><div class="feedback show ${right?'good':'bad'}">${line}</div>
      <div class="answer-line">${last?'That was the last one!':`Next: ${esc(KM.names[KM.subject])} answers about themselves`}</div></div></div>
      <button class="big-btn alt" id="next">${last?'See results':'Next question'}</button></div>`;
    document.body.appendChild(bar); document.querySelector('.screen').classList.add('has-bar');
    $('next').onclick = () => kmAsk(false);
  };
  if(first && KM.n===0) {
    render(`${topBar('', true)}<div class="pass">${icon('lock','','#f4bf5a')}<h2>${esc(KM.names[subj])} goes first</h2><p class="hand" style="color:var(--gold)">answer about yourself — ${esc(KM.names[guesser])}, look away!</p><button class="big-btn" id="ready" style="max-width:320px">I'm ready</button></div>`, confirmLeave(home));
    $('ready').onclick = answerScreen;
  } else answerScreen();
}
function kmEnd(){
  const [a,b] = KM.names, [sa,sb] = KM.score, per = KM.total/2;
  const verdict = s => { const p=s/per; return p===1?'Perfect — scary good':p>=.8?'Basically telepathic':p>=.6?'Pretty solid':p>=.4?'Room to grow':'Who even are you?'; };
  const tot = (sa+sb)/KM.total;
  const title = tot>=.8 ? 'Soulmates confirmed' : tot>=.6 ? 'Great team!' : tot>=.4 ? 'Not bad, you two' : 'Time for a date night…';
  render(`${topBar('Results', true)}<div class="result">${icon(tot>=.6?'hearts':'heartBroken','hero','#ec5f86')}<h2>${title}</h2>
    <div class="board stagger">
      <div class="opt"><span><b>${esc(a)} knows ${esc(b)}</b><small>${verdict(sa)}</small></span><span class="v">${sa}/${per}</span></div>
      <div class="opt"><span><b>${esc(b)} knows ${esc(a)}</b><small>${verdict(sb)}</small></span><span class="v">${sb}/${per}</span></div>
    </div></div>
    <button class="big-btn" id="again">${icon('reset')} Play again</button><button class="ghost-btn" id="menu">Change categories</button>`, home);
  if(tot>=.6){ beep('win'); setTimeout(()=>confetti(['#ec5f86','#ff9ab6','#f4bf5a','#fff4ea']), 250); }
  $('again').onclick = () => { const deck=KM.deck; KM = {deck:shuffle(deck), i:0, names:[settings.p1, settings.p2], score:[0,0], asked:[0,0], subject:Math.random()<.5?0:1, total:kmset.count*2, n:0}; kmAsk(true); };
  $('menu').onclick = () => { KM=null; knowMeSetup(); };
}
