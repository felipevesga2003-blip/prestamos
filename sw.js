// Préstamos — service worker
// Con internet abre siempre la última versión publicada; sin internet, la copia guardada.
// Los datos NO pasan por aquí: van directo a la hoja de Google (y la página guarda su propia copia cifrada).
const CACHE = 'prestamos-v5';
const SHELL = ['./', 'manifest.webmanifest', 'icons/logo-white.png', 'icons/icon-192.png', 'icons/icon-32.png', 'icons/favicon.ico', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Página: primero la versión publicada (siempre al día); si no hay red o tarda, la copia guardada
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const red = fetch('./', { cache: 'no-cache' }).then(res => { if (res.ok) cache.put('./', res.clone()); return res; });
      const espera = new Promise(r => setTimeout(r, 2500, null));
      try {
        const res = await Promise.race([red, espera]);
        if (res) return res;
      } catch (x) {}
      const cached = await cache.match('./');
      if (cached) { e.waitUntil(red.catch(() => {})); return cached; }
      try { return await red; } catch (x) { return new Response('Sin conexión', { status: 503 }); }
    })());
    return;
  }

  // Fuentes y archivos propios: primero la copia guardada
  const propio = url.origin === location.origin;
  const fuente = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!propio && !fuente) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: propio });
    const red = fetch(req).then(res => { if (res.ok || res.type === 'opaque') cache.put(req, res.clone()); return res; }).catch(() => null);
    if (hit) { if (propio) e.waitUntil(red); return hit; }
    return (await red) || Response.error();
  })());
});
