// Service worker: offline shell + notifications
const CACHE = 'us-v2';
const SHELL = ['./', 'index.html', 'style.css', 'config.js', 'i18n.js', 'icons.js', 'app.js', 'chat.js', 'calls.js', 'extras.js', 'games.js', 'manifest.webmanifest', 'icons/icon-192.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });

// network first, so new versions arrive by themselves; cache when offline
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});

self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch (x) { d = { title: 'Us', body: e.data ? e.data.text() : '' }; }
  const isCall = d.type === 'call' || d.type === 'video';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cl) => {
    // skip message notifications if the app is open on screen
    if (!isCall && cl.some((c) => c.visibilityState === 'visible')) return;
    return self.registration.showNotification(d.title || 'Us', { body: d.body || '', tag: d.tag || d.type, renotify: true, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { type: d.type } });
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const t = (e.notification.data || {}).type;
  const tab = t === 'call' || t === 'video' || t === 'missed' ? 'calls' : t === 'letter' ? 'letters' : t === 'moon' || t === 'moonboth' ? 'moon' : t === 'game' ? 'games' : 'chat';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cl) => {
    for (const c of cl) { c.postMessage({ open: tab }); return c.focus(); }
    return self.clients.openWindow('./#' + tab);
  }));
});
