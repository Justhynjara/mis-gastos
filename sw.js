// Service worker: guarda los archivos de la app para que funcione sin internet.
const VERSION = 'gastos-v1';
const ARCHIVOS = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'icons/icono.svg', 'icons/icono-192.png', 'icons/icono-512.png',
  'js/app.js', 'js/db.js', 'js/semilla.js', 'js/logica.js', 'js/respaldo.js', 'js/ui.js', 'js/grafico.js',
  'js/vistas/anotar.js', 'js/vistas/resumen.js', 'js/vistas/cuentas.js', 'js/vistas/tarjeta.js', 'js/vistas/ajustes.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((claves) => Promise.all(claves.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true })
    .then((r) => r ?? fetch(e.request)));
});
