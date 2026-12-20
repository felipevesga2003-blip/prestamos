// Préstamos — service worker
// La app abre al instante desde la copia guardada y se actualiza en segundo plano.
// Los datos NO pasan por aquí: van directo a la hoja de Google (y la página guarda su propia copia cifrada).
const CACHE = 'prestamos-v1';
const SHELL = ['./', 'manifest.webmanifest', 'icons/logo-ui.png', 'icons/icon-192.png', 'icons/icon-32.png', 'icons/favicon.ico', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function avisar() {
  (await self.clients.matchAll({ type: 'window' })).forEach(c => c.postMessage('nueva-version'));
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Página: se sirve la copia guardada y se busca la nueva; si cambió, se avisa
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match('./');
      const red = fetch('./', { cache: 'no-cache' }).then(async res => {
        if (res.ok) {
          const nuevo = await res.clone().text();
          const viejo = cached ? await cached.clone().text() : null;
          await cache.put('./', res.clone());
          if (viejo && viejo !== nuevo) avisar();
        }
        return res;
      }).catch(() => null);
      if (cached) { e.waitUntil(red); return cached; }
      return (await red) || new Response('Sin conexión', { status: 503 });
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
