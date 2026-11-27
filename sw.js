// Service worker: guarda los archivos de la app para que funcione sin internet.
// Estrategia "red primero con tiempo límite": con buena conexión trae la versión nueva (y la guarda);
// sin internet, o si internet no responde en ESPERA_MS (señal débil), abre al instante con la copia guardada.
const VERSION = 'gastos-v12';
// Cuánto esperar a internet antes de abrir con la copia guardada.
const ESPERA_MS = 1500;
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
    // Siempre se pide la versión nueva; cuando llega, se guarda para la próxima vez.
    const red = fetch(req, { cache: 'no-cache' }).then((resp) => {
      if (resp.ok) cache.put(req, resp.clone());
      return resp;
    });
    e.waitUntil(red.then(() => {}, () => {}));
    const guardada = await cache.match(req, { ignoreSearch: true });
    if (!guardada) return red.catch(() => Response.error());
    // Si hace poco internet estuvo lento, no se vuelve a esperar: copia al instante.
    if (Date.now() < redLentaHasta) return guardada;
    // Con copia guardada: si internet no responde en ESPERA_MS (señal débil) o falla, se usa la copia.
    const espera = new Promise((ok) => setTimeout(() => {
      redLentaHasta = Date.now() + RECORDAR_LENTA_MS;
      ok(guardada);
    }, ESPERA_MS));
    return Promise.race([red.catch(() => guardada), espera]);
  })());
});

// Los archivos de la app se cargan en cadena; sin esto, la espera se sumaría en cada eslabón.
const RECORDAR_LENTA_MS = 10000;
let redLentaHasta = 0;
