/* Showdown — a Jeopardy!-style board game using real clues from past episodes.
   Clues are downloaded on first play from the public jwolle1/jeopardy_clue_dataset repo on GitHub
   (they are not stored in this repo) and kept on the phone for offline play. */
'use strict';

const SD_SEASONS = [28, 34, 39, 41];
const SD_BASE = 'https://raw.githubusercontent.com/jwolle1/jeopardy_clue_dataset/main/seasons/season';
const SD_CACHE = 'showdown-data-v1';
const SD_BAD = /seen here|heard here|shown here|clue crew|pictured|this image|this photo|this video|audio|<a |\bhere\b|\bseen\b on the monitor/i;
const SD_COLOR = '#5fa8ff';
const sdset = Object.assign({players:2, style:'voice', length:'quick'}, store.get('sdset', {}));
let SDG = null;       // current game
let SD_GAMES = null;  // parsed list of games

function sdClean(s){
  return String(s||'').replace(/\\/g,'').replace(/<[^>]+>/g,'')
    .replace(/^\((?:[^()]*?)(?:presents|delivers|reports|gives) the clue[^)]*\)\s*/i,'')
    .replace(/\s+/g,' ').trim();
}
async function sdSeasonText(n){
  const url = SD_BASE + n + '.tsv';
  let cache = null; try{ cache = await caches.open(SD_CACHE); }catch(e){}
  let res = cache ? await cache.match(url) : null;
  if(!res){
    res = await fetch(url);
    if(!res.ok) throw new Error('download failed');
    if(cache){ try{ await cache.put(url, res.clone()); }catch(e){} }
  }
  return res.text();
}
function sdParse(text, season){
  const lines = text.split('\n'), head = lines[0].split('\t').map(h=>h.trim()), ix = {};
  head.forEach((h,i)=>ix[h]=i);
  const games = {};
  for(let i=1;i<lines.length;i++){
    const f = lines[i].split('\t'); if(f.length < 8) continue;
    const r = {round:f[ix.round], v:+f[ix.clue_value]||0, dd:+f[ix.daily_double_value]||0, cat:sdClean(f[ix.category]),
               clue:sdClean(f[ix.answer]), resp:sdClean(f[ix.question]), note:sdClean(f[ix.comments]), date:f[ix.air_date]};
    const g = games[r.date] || (games[r.date] = {id:season+':'+r.date, date:r.date, rounds:{'1':{},'2':{}}, final:null});
    if(r.round==='3'){ if(r.clue && r.resp && !SD_BAD.test(r.clue)) g.final = r; continue; }
    if(!g.rounds[r.round]) continue;
    (g.rounds[r.round][r.cat] = g.rounds[r.round][r.cat] || []).push(r);
  }
  const out = [];
  for(const g of Object.values(games)){
    const board = (rd, base) => {
      const cats = [];
      for(const [name, cl] of Object.entries(g.rounds[rd])){
        if(cl.length!==5 || cl.some(c=>!c.clue || !c.resp || SD_BAD.test(c.clue))) continue;
        cl.sort((a,b)=>a.v-b.v);
        cats.push({name, note:cl[0].note, clues:cl.map((c,k)=>({clue:c.clue, resp:c.resp, dd:c.dd>0, v:base*(k+1)}))});
      }
      return cats.length>=5 ? cats.slice(0,6) : null;
    };
    const r1 = board('1',200), r2 = board('2',400);
    if(r1 && g.final) out.push({id:g.id, date:g.date, r1, r2, final:{cat:g.final.cat, clue:g.final.clue, resp:g.final.resp}});
  }
  return out;
}
async function sdLoad(onProgress){
  if(SD_GAMES) return SD_GAMES;
  const all = [];
  for(let i=0;i<SD_SEASONS.length;i++){
    onProgress && onProgress(i, SD_SEASONS.length);
    const t = await sdSeasonText(SD_SEASONS[i]);
    all.push(...sdParse(t, SD_SEASONS[i]));
  }
  onProgress && onProgress(SD_SEASONS.length, SD_SEASONS.length);
  return SD_GAMES = all;
}

// ---------- setup ----------
function showdownSetup(){
  setHeat(0);
  const styleOpts = [['voice','speaker','#f4bf5a','Say it out loud','Like the show: answer, then reveal and judge'],['choice','check','#5fd39a','Multiple choice','Pick from the answers in that category']];
  render(`${topBar('Showdown', true)}
    <p class="center hand" style="color:var(--gold);margin:0 0 4px">real clues from real episodes</p>
    <div class="section-title">Players</div>
    <div class="seg" id="sd-p"><button data-v="1" class="${sdset.players==1?'on':''}">${icon('person')} Solo</button><button data-v="2" class="${sdset.players==2?'on':''}">${icon('hearts')} 2 Players</button></div>
    <div class="section-title">How you answer</div>
    <div class="opt-list" id="sd-style">${styleOpts.map(m=>`<button class="opt ${sdset.style===m[0]?'on':''}" data-v="${m[0]}">${icon(m[1],'',m[2])}<span><b>${m[3]}</b><small>${m[4]}</small></span></button>`).join('')}</div>
    <div class="section-title">Game length</div>
    <div class="seg" id="sd-len"><button data-v="quick" class="${sdset.length==='quick'?'on':''}">Quick · 1 round</button><button data-v="full" class="${sdset.length==='full'?'on':''}">Full · 2 rounds</button></div>
    <p class="muted center" style="font-size:13px;font-weight:700;margin:10px 0 0">Both include a Daily Double and Final Showdown.</p>
    <button class="big-btn" id="start">${icon('sparkle')} Play</button>
    <p class="muted center" id="sd-status" style="font-size:13px;font-weight:700;margin-top:10px"></p>
  `);
  bindSeg('sd-p', v=>sdset.players=+v);
  bindSeg('sd-len', v=>sdset.length=v);
  $('sd-style').onclick = e => { const b=e.target.closest('.opt'); if(!b) return; beep('tap'); sdset.style=b.dataset.v; document.querySelectorAll('#sd-style .opt').forEach(x=>x.classList.toggle('on',x===b)); };
  $('start').onclick = async () => {
    store.set('sdset', sdset);
    const btn = $('start'), st = $('sd-status'); btn.disabled = true;
    try{
      const games = await sdLoad((i,n)=>{ if(i<n) st.textContent = `Getting the clues ready… ${Math.round(i/n*100)}% (first time only)`; });
      st.textContent = '';
      sdStart(games);
    }catch(e){
      btn.disabled = false;
      st.textContent = "Couldn't download the clues. Connect to the internet once and try again — after that it works offline.";
    }
  };
}

// ---------- game flow ----------
function sdStart(games){
  const played = new Set(store.get('sdPlayed', []));
  let pool = games.filter(g=>!played.has(g.id) && (sdset.length==='quick' || g.r2));
  if(!pool.length){ store.set('sdPlayed', []); pool = games.filter(g=>sdset.length==='quick' || g.r2); }
  const g = pick(pool);
  played.add(g.id); store.set('sdPlayed', [...played].slice(-2000));
  const names = sdset.players==2 ? [settings.p1, settings.p2] : [settings.p1];
  SDG = {game:g, round:1, board:g.r1, used:new Set(), players:names.map(n=>({name:n, score:0})), control:0,
         rounds: sdset.length==='quick' ? 1 : 2};
  sdBoard();
}
function sdScores(){
  return `<div class="players">${SDG.players.map((p,i)=>`<div class="pcard ${SDG.players.length>1&&i===SDG.control?'turn':''}"><div class="head"><span class="nm">${esc(p.name)}</span><span class="sc ${p.score<0?'neg':''}">$${p.score.toLocaleString()}</span></div></div>`).join('')}</div>`;
}
function sdBoard(){
  setHeat(0);
  const b = SDG.board, left = b.reduce((n,c,ci)=>n + c.clues.filter((_,k)=>!SDG.used.has(ci+':'+k)).length, 0);
  if(!left) return sdRoundEnd();
  const who = SDG.players.length>1 ? `<p class="center hand" style="color:var(--gold);margin:0 0 8px">${esc(SDG.players[SDG.control].name)}, pick a clue</p>` : '';
  render(`${topBar(SDG.round===1?'Showdown':'Double Showdown', true)}${sdScores()}${who}
    <div class="sd-board" style="--cols:${b.length}">
      ${b.map(c=>`<div class="sd-cat">${esc(c.name)}</div>`).join('')}
      ${[0,1,2,3,4].map(k=>b.map((c,ci)=>{ const used = SDG.used.has(ci+':'+k); return `<button class="sd-tile ${used?'used':''}" data-c="${ci}" data-k="${k}" ${used?'disabled':''}>${used?'':'$'+c.clues[k].v}</button>`; }).join('')).join('')}
    </div>
    <p class="muted center" style="font-size:12px;font-weight:700;margin-top:10px">${esc(sdAirLabel())}</p>
  `, confirmLeave(home));
  document.querySelector('.sd-board').onclick = e => { const t=e.target.closest('.sd-tile:not(.used)'); if(t){ beep('flip'); sdOpen(+t.dataset.c, +t.dataset.k); } };
}
function sdAirLabel(){ try{ return 'Clues from the episode that aired ' + new Date(SDG.game.date+'T12:00:00').toLocaleDateString(undefined,{year:'numeric',month:'long',day:'numeric'}); }catch(e){ return ''; } }

function sdOpen(ci, k){
  const cat = SDG.board[ci], c = cat.clues[k];
  SDG.used.add(ci+':'+k);
  if(c.dd) return sdDailyDouble(cat, c);
  sdClue(cat, c, c.v, null);
}
function sdClueHTML(cat, label, clue, extra){
  return `<div class="qhead"><span class="cat-tag" style="--c:${SD_COLOR}">${icon('board','',SD_COLOR)} ${esc(cat.name)}</span><span class="sd-val">${label}</span></div>
    ${cat.note?`<p class="muted" style="font-size:13px;font-weight:700;margin:-2px 2px 8px">${esc(cat.note)}</p>`:''}
    <div class="qcard sd-clue">${esc(clue)}</div>${extra||''}`;
}
// value: points at stake; only: index of the player who must answer (Daily Double), or null
function sdClue(cat, c, value, only){
  const multi = SDG.players.length>1;
  const tried = new Set();
  const label = only!=null ? `Daily Double · $${value.toLocaleString()}` : `$${value}`;
  const options = sdset.style==='choice' ? shuffle([...new Set(cat.clues.map(x=>x.resp))]) : null;
  let done = false;
  const finish = (results) => { // results: [{i, right}]
    if(done) return; done = true;
    results.forEach(r => { SDG.players[r.i].score += r.right ? value : -value; if(r.right) SDG.control = r.i; });
    const pb = document.querySelector('.players'); if(pb) pb.outerHTML = sdScores();
    document.querySelectorAll('#sd-act button').forEach(b=>b.disabled=true);
    const anyRight = results.some(r=>r.right);
    beep(anyRight?'good':'bad'); buzz(anyRight?30:[50,30,50]);
    const bar = document.createElement('div'); bar.id='result-bar'; bar.className='result-bar '+(anyRight?'good':'bad');
    bar.innerHTML = `<div class="rb"><div class="rb-top"><div><div class="feedback show ${anyRight?'good':'bad'}">${anyRight?pick(GOOD_LINES):(results.length?pick(BAD_LINES):'Nobody got it')}</div>
      <div class="answer-line">Answer: <b>${esc(c.resp)}</b></div></div></div>
      <button class="big-btn alt" id="next">Back to the board</button></div>`;
    document.body.appendChild(bar); document.querySelector('.screen').classList.add('has-bar');
    if(anyRight) burst(document.querySelector('.qcard'), ['#f4bf5a','#5fa8ff','#fff4ea'], 16);
    $('next').onclick = sdBoard;
  };
  const answerPhase = (i) => { // player i answers
    const who = multi ? `<p class="center hand" style="color:var(--gold);margin:12px 0 0">${esc(SDG.players[i].name)}, your answer?</p>` : '';
    if(options){
      $('sd-act').innerHTML = `${who}<div class="answers">${options.map((o,n)=>`<button class="ans" data-n="${n}"><span class="k">${LETTERS[n]}</span><span>${esc(o)}</span></button>`).join('')}</div>`;
      document.querySelector('#sd-act .answers').onclick = e => {
        const b = e.target.closest('.ans'); if(!b) return;
        const right = options[+b.dataset.n] === c.resp;
        document.querySelectorAll('#sd-act .ans').forEach((x,n)=>{ x.disabled=true; if(options[n]===c.resp && right) x.classList.add('right'); else if(x===b) x.classList.add('wrong'); else x.classList.add('dim'); });
        afterJudge(i, right);
      };
    } else {
      $('sd-act').innerHTML = `${who}<button class="big-btn" id="reveal" style="margin-top:14px">${icon('sparkle')} Reveal answer</button>`;
      $('reveal').onclick = () => {
        beep('flip');
        $('sd-act').innerHTML = `<div class="sd-answer pop">${esc(c.resp)}</div>
          <p class="center muted" style="font-weight:800;margin:8px 0 0">${multi?`Was ${esc(SDG.players[i].name)} right?`:'Did you get it?'}</p>
          <div class="row" style="margin-top:10px"><button class="ghost-btn sd-no" id="j-no" style="margin:0">${icon('close','','#ff5f6d')} Wrong</button><button class="ghost-btn sd-yes" id="j-yes" style="margin:0">${icon('check','','#5fd39a')} Right</button></div>`;
        $('j-yes').onclick = () => afterJudge(i, true, true);
        $('j-no').onclick = () => afterJudge(i, false, true);
      };
    }
  };
  const results = [];
  const afterJudge = (i, right, revealed) => {
    if(done || tried.has(i)) return;
    document.querySelectorAll('#sd-act button').forEach(b=>b.disabled=true);
    results.push({i, right}); tried.add(i);
    const others = SDG.players.map((_,n)=>n).filter(n=>!tried.has(n));
    if(right || only!=null || !multi || !others.length) return finish(results);
    // wrong in a 2-player game: the other player can steal (answer is not shown yet in choice mode)
    if(revealed){ return finish(results); } // in voice mode the answer was already revealed, so no steal
    $('sd-act').innerHTML = `<p class="center hand" style="color:var(--gold);margin:12px 0 0">${esc(SDG.players[others[0]].name)}, want to steal?</p>
      <div class="row" style="margin-top:10px"><button class="ghost-btn" id="s-pass" style="margin:0">Pass</button><button class="big-btn alt" id="s-go" style="margin:0">Steal it</button></div>`;
    $('s-pass').onclick = () => finish(results);
    $('s-go').onclick = () => answerPhase(others[0]);
  };
  render(`${topBar(SDG.round===1?'Showdown':'Double Showdown', true)}${sdScores()}${sdClueHTML(cat, label, c.clue)}<div id="sd-act"></div>`, confirmLeave(home));
  if(only!=null || !multi) return answerPhase(only!=null ? only : 0);
  // two players: buzzers
  $('sd-act').innerHTML = `<p class="center muted" style="font-weight:800;margin:14px 0 8px">First to buzz answers!</p>
    <div class="sd-buzzers">${SDG.players.map((p,i)=>`<button class="sd-buzz b${i}" data-i="${i}">${icon('bolt')}<span>${esc(p.name)}</span></button>`).join('')}</div>
    <button class="ghost-btn" id="nobody">Nobody knows</button>`;
  document.querySelector('.sd-buzzers').onclick = e => { const b=e.target.closest('.sd-buzz'); if(!b) return; beep('tap'); buzz(40); answerPhase(+b.dataset.i); };
  $('nobody').onclick = () => finish([]);
}

function sdMaxBet(i){ const roundMax = SDG.round===1 ? 1000 : 2000; return Math.max(SDG.players[i].score, roundMax); }
function sdWagerUI(max, label){
  const step = max>=2000 ? 100 : 50, start = Math.min(max, Math.max(step, Math.round(max/2/step)*step));
  return `<div class="sd-wager"><div class="sd-bet" id="bet">$${start.toLocaleString()}</div>
    <input type="range" id="bet-range" min="0" max="${max}" step="${step}" value="${start}" aria-label="${label}">
    <div class="row" style="justify-content:space-between;font-weight:800;color:var(--muted);font-size:13px"><span>$0</span><span>$${max.toLocaleString()}</span></div></div>`;
}
function sdBindWager(){ const r=$('bet-range'), b=$('bet'); r.oninput = () => b.textContent = '$'+(+r.value).toLocaleString(); return () => +r.value; }

function sdDailyDouble(cat, c){
  const i = SDG.control, p = SDG.players[i], max = sdMaxBet(i);
  beep('crown'); buzz([40,60,40]); confetti(['#5fa8ff','#f4bf5a','#fff4ea']);
  render(`${topBar('Daily Double!', true)}${sdScores()}
    <div class="sd-dd pop">${icon('star','xl','#f4bf5a')}<h2>Daily Double!</h2></div>
    <p class="center" style="font-weight:800">${SDG.players.length>1?esc(p.name)+', how':'How'} much do you want to bet on <b>${esc(cat.name)}</b>?</p>
    ${sdWagerUI(max,'Your bet')}
    <button class="big-btn" id="bet-go">Lock it in</button>`, confirmLeave(home));
  const get = sdBindWager();
  $('bet-go').onclick = () => sdClue(cat, c, get(), i);
}

function sdRoundEnd(){
  if(SDG.round < SDG.rounds && SDG.game.r2){
    SDG.round = 2; SDG.board = SDG.game.r2; SDG.used = new Set();
    // in Double round the player who's behind picks first
    SDG.control = SDG.players.reduce((lo,p,i,a)=>p.score < a[lo].score ? i : lo, 0);
    render(`${topBar('', true)}${sdScores()}<div class="pass">${icon('board','','#5fa8ff')}<h2>Double Showdown</h2><p class="hand" style="color:var(--gold)">all values doubled!</p><button class="big-btn" id="go" style="max-width:320px">Let's go</button></div>`, confirmLeave(home));
    $('go').onclick = sdBoard; return;
  }
  sdFinal();
}

// ---------- Final Showdown ----------
function sdFinal(){
  const F = SDG.game.final, bets = [];
  const eligible = SDG.players.map((p,i)=>i).filter(i=>SDG.players[i].score>0);
  if(!eligible.length) return sdEnd(F, []);
  let idx = 0;
  const askBet = () => {
    const i = eligible[idx], p = SDG.players[i];
    render(`${topBar('Final Showdown', true)}${sdScores()}
      <div class="sd-dd">${icon('trophy','xl','#f4bf5a')}<h2>Final Showdown</h2></div>
      <p class="center muted" style="font-weight:800;margin:0">The category is</p>
      <div class="sd-final-cat">${esc(F.cat)}</div>
      <p class="center" style="font-weight:800">${eligible.length>1?esc(p.name)+', bet secretly — ':''}How much will you risk?</p>
      ${sdWagerUI(p.score,'Final bet')}
      <button class="big-btn" id="bet-go">Lock it in</button>`, confirmLeave(home));
    const get = sdBindWager();
    $('bet-go').onclick = () => {
      bets[i] = get(); idx++;
      if(idx < eligible.length){
        render(`${topBar('', true)}<div class="pass">${icon('phone','','#ec5f86')}<h2>Pass to ${esc(SDG.players[eligible[idx]].name)}</h2><p class="hand" style="color:var(--gold)">no peeking at the bet!</p><button class="big-btn" id="ready" style="max-width:320px">I'm ready</button></div>`, confirmLeave(home));
        $('ready').onclick = askBet;
      } else showFinalClue();
    };
  };
  const showFinalClue = () => {
    beep('flip');
    render(`${topBar('Final Showdown', true)}${sdScores()}${sdClueHTML({name:F.cat}, 'Final', F.clue)}
      <p class="center muted" style="font-weight:800;margin:12px 0 0">${eligible.length>1?'Everyone think of your answer (or write it down).':'Think of your answer.'}</p>
      <button class="big-btn" id="reveal">${icon('sparkle')} Reveal answer</button>`, confirmLeave(home));
    $('reveal').onclick = () => {
      beep('flip');
      const judged = {};
      const judgeHTML = eligible.map(i=>`<div class="set-row"><b>${esc(SDG.players[i].name)} <span class="muted" style="font-weight:700">bet $${bets[i].toLocaleString()}</span></b>
        <div class="row"><button class="chip" data-i="${i}" data-r="0">${icon('close','','#ff5f6d')} Wrong</button><button class="chip" data-i="${i}" data-r="1">${icon('check','','#5fd39a')} Right</button></div></div>`).join('');
      document.querySelector('#reveal').outerHTML = `<div class="sd-answer pop">${esc(F.resp)}</div><div id="judge">${judgeHTML}</div><button class="big-btn" id="final-done" disabled>See results</button>`;
      $('judge').onclick = e => { const b=e.target.closest('.chip'); if(!b) return; beep('tap'); judged[b.dataset.i] = b.dataset.r==='1';
        b.parentElement.querySelectorAll('.chip').forEach(x=>x.classList.toggle('on', x===b));
        $('final-done').disabled = Object.keys(judged).length < eligible.length; };
      $('final-done').onclick = () => sdEnd(F, eligible.map(i=>({i, bet:bets[i], right:judged[i]})));
    };
  };
  askBet();
}
function sdEnd(F, res){
  res.forEach(r => SDG.players[r.i].score += r.right ? r.bet : -r.bet);
  const multi = SDG.players.length>1;
  const best = SDG.players.reduce((a,p)=>Math.max(a,p.score), -Infinity);
  const winners = SDG.players.filter(p=>p.score===best);
  let title, ic='trophy', col='#f4bf5a';
  if(multi) title = winners.length>1 ? "It's a tie!" : `${esc(winners[0].name)} wins!`;
  else { const s = SDG.players[0].score; title = s>0 ? `You won $${s.toLocaleString()}!` : 'Better luck next time'; if(s<=0){ ic='heartBroken'; col='#ec5f86'; } }
  if(multi && winners.length>1) ic='handshake';
  const bestSolo = store.get('sdBest', 0); if(!multi && SDG.players[0].score > bestSolo) store.set('sdBest', SDG.players[0].score);
  render(`${topBar('Results', true)}<div class="result">${icon(ic,'hero',col)}<h2>${title}</h2>
    <p class="muted" style="font-weight:800">Final answer: ${esc(F.resp)}</p>
    ${multi?`<div class="board stagger">${SDG.players.map(p=>`<div class="opt"><b>${esc(p.name)}</b><span class="v">$${p.score.toLocaleString()}</span></div>`).join('')}</div>`:`<p class="muted" style="font-weight:800">Best ever: $${Math.max(bestSolo, SDG.players[0].score).toLocaleString()}</p>`}</div>
    <button class="big-btn" id="again">${icon('reset')} New game</button><button class="ghost-btn" id="menu">Change settings</button>`, home);
  if(ic==='trophy'){ beep('win'); setTimeout(confetti, 250); }
  $('again').onclick = () => sdStart(SD_GAMES);
  $('menu').onclick = showdownSetup;
  SDG = null;
}

function sdReset(){ SDG = null; }
function sdActive(){ return !!SDG; }
