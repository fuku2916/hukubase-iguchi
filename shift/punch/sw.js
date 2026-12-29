const NAME = 'iguchi_shift_punch',
  FILES = ['./', 'marbles.js', 'punch.js', 'manifest.json', '../config.js', '../icon-shift.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(NAME).then(c => c.addAll(FILES.map(f => new Request(f, {
    cache: 'reload'
  })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(NAME),
      ctl = new AbortController(),
      t = setTimeout(() => ctl.abort(), 4000);
    try {
      const r = await fetch(e.request.url, {
        cache: 'no-cache',
        signal: ctl.signal
      });
      if (r.ok) await c.put(e.request.url.split('?')[0], r.clone());
      return r;
    } catch (x) {
      return (await c.match(e.request.url.split('?')[0])) || Response.error();
    } finally {
      clearTimeout(t);
    }
  })());
});
