// Mind Games service worker.
// When you change the app: bump VERSION here AND the CHANGES list in app.js.
// A new version installs quietly and waits; the app shows "New version ready → Update".
// Showdown clues are kept in their own 'showdown-…' cache, which survives updates.
const VERSION = 'mg-v10';
const SHELL = ['./','index.html','style.css','app.js','icons.js','showdown.js','knowme.js','data/knowme.json','couple.js','otdb.js','data/couple.json','manifest.json','data/wyr.json','data/tod.json','icons/icon-192.png',
  'fonts/fraunces-latin-full-normal.woff2','fonts/fraunces-latin-full-italic.woff2','fonts/nunito-latin-wght-normal.woff2','fonts/caveat-latin-700-normal.woff2'];

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL))); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && !k.startsWith('showdown-')).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('message', e => { if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  // Everything (app code and question files) is served from this version's cache first,
  // so the app works offline and only changes when the person taps "Update".
  e.respondWith(caches.open(VERSION).then(c => c.match(e.request, {ignoreSearch: true}).then(hit => hit || fetch(e.request).then(r => {
    if (r.ok) c.put(e.request, r.clone());
    return r;
  }))));
});
