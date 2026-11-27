// Arranque y navegación por hash (#anotar, #resumen, #cuentas, #tarjeta, #ajustes).
import { sembrarSiVacio } from './semilla.js';
import { hoyLocal } from './logica.js';
import { aplicarTema } from './ui.js';

aplicarTema();

const VISTAS = {
  anotar: () => import('./vistas/anotar.js'),
  resumen: () => import('./vistas/resumen.js'),
  cuentas: () => import('./vistas/cuentas.js'),
  tarjeta: () => import('./vistas/tarjeta.js'),
  ajustes: () => import('./vistas/ajustes.js'),
};

const app = document.getElementById('app');
async function mostrar() {
  const ruta = location.hash.slice(1) in VISTAS ? location.hash.slice(1) : 'anotar';
  for (const a of document.querySelectorAll('.pestanas a')) {
    if (a.dataset.ruta === ruta) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const vista = await VISTAS[ruta]();
  // Cada pantalla dibuja en su propio contenedor: si una pantalla anterior termina de
  // redibujarse tarde, lo hace en un contenedor que ya no está en la página.
  const cont = document.createElement('div');
  app.replaceChildren(cont);
  await vista.render(cont);
}

async function iniciar() {
  try {
    await sembrarSiVacio();
  } catch (e) {
    app.innerHTML = '<p class="peligro">No se pudo abrir el almacenamiento del navegador. Revisa que no estés en modo incógnito.</p>';
    return;
  }
  addEventListener('hashchange', mostrar);
  await mostrar();
  // Al volver a la app (por ejemplo al día siguiente), redibujar para que "hoy" y los totales estén al día.
  let diaVisto = hoyLocal();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && hoyLocal() !== diaVisto && !document.querySelector('dialog[open]')) {
      diaVisto = hoyLocal();
      mostrar();
    }
  });
  // Pide al navegador que no borre los datos por falta de espacio.
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

iniciar();
