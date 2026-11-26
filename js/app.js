// Arranque y navegación por hash (#anotar, #resumen, #cuentas, #tarjeta, #ajustes).
import { sembrarSiVacio } from './semilla.js';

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
  app.innerHTML = '';
  await vista.render(app);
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
  if ('serviceWorker' in navigator && location.hostname !== 'localhost') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

iniciar();
