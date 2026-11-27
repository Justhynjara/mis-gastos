// Service worker: guarda los archivos de la app para que funcione sin internet.
// Estrategia "red primero": con internet siempre trae la versión nueva (y la guarda);
// sin internet usa la copia guardada. Así nunca queda pegada en una versión vieja.
const VERSION = 'gastos-v3';
const ARCHIVOS = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'icons/icono.svg', 'icons/icono-192.png', 'icons/icono-512.png',
  'js/app.js', 'js/db.js', 'js/semilla.js', 'js/logica.js', 'js/respaldo.js', 'js/ui.js', 'js/grafico.js',
  'js/vistas/anotar.js', 'js/vistas/resumen.js', 'js/vistas/cuentas.js', 'js/vistas/tarjeta.js', 'js/vistas/ajustes.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION)
    .then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((claves) => Promise.all(claves.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      const resp = await fetch(req, { cache: 'no-cache' });
      if (resp.ok) cache.put(req, resp.clone());
      return resp;
    } catch {
      return (await cache.match(req, { ignoreSearch: true })) ?? Response.error();
    }
  })());
});
