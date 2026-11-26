// Utilidades de interfaz compartidas por las vistas.
import { guardar, borrar } from './db.js';
import { parseMonto } from './logica.js';

let temporizador;

/** Muestra un aviso breve abajo de la pantalla. */
export function avisar(texto) {
  const el = document.getElementById('aviso');
  el.textContent = texto;
  el.classList.add('visible');
  clearTimeout(temporizador);
  temporizador = setTimeout(() => el.classList.remove('visible'), 1800);
}

/** Escapa texto del usuario antes de insertarlo como HTML. */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export const MEDIOS = [
  { id: 'efectivo', nombre: 'Efectivo' },
  { id: 'debito', nombre: 'Débito' },
  { id: 'credito', nombre: 'Crédito' },
];
export const nombreMedio = (id) => MEDIOS.find((m) => m.id === id)?.nombre ?? id;

/** Abre un <dialog> con el HTML dado y resuelve con el value del botón que lo cerró. */
export function dialogo(html, alAbrir) {
  return new Promise((ok) => {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog">${html}</form>`;
    document.body.append(d);
    d.addEventListener('close', () => { ok(d.returnValue || null); d.remove(); });
    alAbrir?.(d);
    d.showModal();
  });
}

/** Pide confirmación. Resuelve true si la persona acepta. */
export async function confirmar(texto, aceptar = 'Aceptar') {
  const r = await dialogo(`<p>${esc(texto)}</p>
    <div class="acciones"><button class="secundario" value="no">Cancelar</button>
    <button class="secundario peligro" value="si">${esc(aceptar)}</button></div>`);
  return r === 'si';
}

/** Editar o borrar un movimiento. Resuelve 'guardado', 'borrado' o null. */
export async function editarMovimiento(mov, categorias) {
  const esPago = mov.tipo === 'pago_tarjeta';
  const opcionesCat = categorias.map((c) =>
    `<option value="${esc(c.id)}" ${c.id === mov.categoriaId ? 'selected' : ''}>${esc(c.icono)} ${esc(c.nombre)}</option>`).join('');
  const opcionesMedio = MEDIOS.map((m) =>
    `<option value="${m.id}" ${m.id === mov.medio ? 'selected' : ''}>${m.nombre}</option>`).join('');
  let datos = null;
  const r = await dialogo(`
    <h2 style="margin-top:0">${esPago ? 'Pago de tarjeta' : 'Editar gasto'}</h2>
    <div class="opciones">
      <label>Monto <input name="monto" inputmode="numeric" value="${mov.monto}" required></label>
      ${esPago ? '' : `<label>Categoría <select name="categoriaId">${opcionesCat}</select></label>
      <label>Medio de pago <select name="medio">${opcionesMedio}</select></label>`}
      <label>Fecha <input name="fecha" type="date" value="${esc(mov.fecha)}" required></label>
      ${esPago ? '' : `<label>Consumo (opcional) <input name="consumo" inputmode="decimal" value="${mov.consumo ?? ''}"></label>`}
      <label>Nota <input name="nota" value="${esc(mov.nota)}"></label>
      <p class="peligro" id="error" hidden>Escribe un monto mayor a 0.</p>
    </div>
    <div class="acciones">
      <button class="secundario peligro" value="borrar" formnovalidate>Borrar</button>
      <button class="secundario" value="cancelar" formnovalidate>Cancelar</button>
      <button class="secundario" value="guardar">Guardar cambios</button>
    </div>`, (d) => {
    d.querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter?.value !== 'guardar') return;
      const f = new FormData(e.target);
      const monto = parseMonto(f.get('monto'));
      if (!monto) { e.preventDefault(); d.querySelector('#error').hidden = false; return; }
      const consumo = f.get('consumo') ? Number(String(f.get('consumo')).replace(',', '.')) : null;
      datos = { ...mov, monto, fecha: f.get('fecha'), nota: f.get('nota').trim(),
        ...(esPago ? {} : { categoriaId: f.get('categoriaId'), medio: f.get('medio'),
          consumo: Number.isFinite(consumo) ? consumo : null }) };
    });
  });
  if (r === 'guardar' && datos) { await guardar('movimientos', datos); return 'guardado'; }
  if (r === 'borrar' && await confirmar('¿Borrar este movimiento? No se puede deshacer.', 'Borrar')) {
    await borrar('movimientos', mov.id);
    return 'borrado';
  }
  return null;
}
