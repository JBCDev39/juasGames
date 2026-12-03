/* Open Trivia Database (opentdb.com, CC BY-SA 4.0): downloads fresh questions in the background,
   one batch every few seconds while the app is open, and keeps them on the phone.
   They're mixed into regular trivia and carry an easy / medium / hard tag. */
'use strict';
const OTDB_MAP = {'General Knowledge':'general','Entertainment: Books':'art','Entertainment: Film':'screen','Entertainment: Music':'music',
  'Entertainment: Musicals & Theatres':'art','Entertainment: Television':'screen','Entertainment: Video Games':'screen','Entertainment: Board Games':'sports',
  'Science & Nature':'science','Science: Computers':'science','Science: Mathematics':'science','Mythology':'history','Sports':'sports','Geography':'geography',
  'History':'history','Art':'art','Animals':'science','Vehicles':'general','Entertainment: Comics':'screen','Science: Gadgets':'science',
  'Entertainment: Japanese Anime & Manga':'screen','Entertainment: Cartoon & Animations':'screen'}; // Politics & Celebrities skipped (they go stale)
const OTDB_KEY = 'otdb_v1';
let OTDB = null;
function otdbData(){ if(!OTDB) OTDB = store.get(OTDB_KEY, {token:null, done:false, q:{}, n:0}); return OTDB; }
function otdbSave(){ try{ store.set(OTDB_KEY, OTDB); }catch(e){ /* storage full: keep what we have */ OTDB.done = true; } }
function otdbCount(cat){ const d=otdbData(); return cat ? (d.q[cat]||[]).length : d.n; }
const otdbDec = s => { try{ return decodeURIComponent(s); }catch(e){ return s; } };
async function otdbStep(){
  const d = otdbData(); if(d.done || !navigator.onLine) return false;
  try{
    if(!d.token){ const t = await (await fetch('https://opentdb.com/api_token.php?command=request')).json(); if(t.response_code!==0) return false; d.token = t.token; otdbSave(); }
    const r = await (await fetch(`https://opentdb.com/api.php?amount=50&token=${d.token}&encode=url3986`)).json();
    if(r.response_code===4){ d.done = true; otdbSave(); return false; }          // everything downloaded
    if(r.response_code===3){ d.token = null; otdbSave(); return true; }           // token expired: get a new one
    if(r.response_code===5) return true;                                          // too fast: try again later
    if(r.response_code!==0) return false;
    for(const x of r.results){
      const cat = OTDB_MAP[otdbDec(x.category)]; if(!cat) continue;
      const qText = otdbDec(x.question), right = otdbDec(x.correct_answer), wrong = x.incorrect_answers.map(otdbDec);
      if(/which of the following|all of the above|none of the above/i.test(qText) && wrong.length<3) continue;
      const tf = x.type==='boolean';
      const o = tf ? ['True','False'] : [right, ...wrong];
      const a = tf ? (right==='True'?0:1) : 0;
      (d.q[cat] = d.q[cat] || []).push({q:qText, o, a, d:{easy:1,medium:2,hard:3}[x.difficulty]||2});
      d.n++;
    }
    otdbSave(); return true;
  }catch(e){ return false; }
}
function otdbSync(){
  let fails = 0;
  const loop = async () => {
    if(otdbData().done) return;
    if(document.visibilityState === 'visible'){ const ok = await otdbStep(); fails = ok ? 0 : fails+1; if(fails>=3) return; }
    setTimeout(loop, 6000);
  };
  setTimeout(loop, 4000);
}
function otdbPick(cat){
  const d = otdbData(), list = d.q[cat] || []; if(!list.length) return null;
  const key = 'otdbseen_'+cat, seen = new Set(store.get(key, []));
  if(seen.size >= list.length) seen.clear();
  let i, guard = 0;
  do { i = Math.floor(Math.random()*list.length); } while((seen.has(i) || flagged.has('otdb:'+cat+':'+i)) && ++guard < 60);
  seen.add(i); store.set(key, [...seen]);
  const x = list[i], tf = x.o.length===2 && x.o[0]==='True';
  const order = tf ? [0,1] : shuffle(x.o.map((_,k)=>k));
  return {cat, id:'otdb:'+cat+':'+i, q:x.q, options:order.map(k=>x.o[k]), answer:order.indexOf(x.a), diff:x.d};
}

otdbSync();
