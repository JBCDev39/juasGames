// Bump VERSION whenever you change the app so phones pick up the update.
const VERSION = 'mg-v2';
const SHELL = ['./','index.html','style.css','app.js','icons.js','manifest.json','data/wyr.json','data/tod.json','icons/icon-192.png','fonts/fraunces-latin-full-normal.woff2','fonts/fraunces-latin-full-italic.woff2','fonts/nunito-latin-wght-normal.woff2','fonts/caveat-latin-700-normal.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const isCode = url.origin === location.origin && /\.(html|css|js|json)$|\/$/.test(url.pathname) && !url.pathname.includes('/data/trivia/');
  if (isCode) { // network first for app code, so updates show up; cache as fallback
    e.respondWith(fetch(e.request).then(r => { const cp = r.clone(); caches.open(VERSION).then(c => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
  } else { // cache first for question files, fonts, icons
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok || r.type === 'opaque') { const cp = r.clone(); caches.open(VERSION).then(c => c.put(e.request, cp)); } return r; })));
  }
});
