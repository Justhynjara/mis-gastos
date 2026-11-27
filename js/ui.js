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

// Color propio de cada categoría (las iniciales tienen uno fijo; las nuevas, uno derivado de su id).
const COLORES = {
  combustible: '#D9822B', supermercado: '#2F9E6E', comida: '#E0533D', transporte: '#3A78D8',
  gym: '#7A5AE0', streaming: '#C2417A', suscripciones: '#14A0B5', luz: '#E2A400',
  agua: '#2E8FE6', salud: '#2BA889', otros: '#7C8597',
};
const PALETA = ['#D9822B', '#2F9E6E', '#E0533D', '#3A78D8', '#7A5AE0', '#C2417A', '#14A0B5', '#8A6B3E'];
export function colorCategoria(id) {
  if (COLORES[id]) return COLORES[id];
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETA[h % PALETA.length];
}
/** Atributo style con la variable --c del color de la categoría. */
export const estiloCat = (id) => `style="--c:${colorCategoria(id)}"`;

/** Abre un <dialog> con el HTML dado y resuelve con el value del botón que lo cerró. */
export function dialogo(html, alAbrir) {
  return new Promise((ok) => {
    const d = document.createElement('dialog');
    d.innerHTML = `<form method="dialog">${html}</form>`;
    document.body.append(d);
    let hecho = false;
    const terminar = (valor) => {
      if (hecho) return;
      hecho = true;
      if (d.open) d.close();
      d.remove();
      ok(valor || null);
    };
    alAbrir?.(d);
    // Se resuelve al enviar el formulario (no solo con el evento 'close', que algunos
    // navegadores no disparan de forma confiable). Corre después de los demás listeners,
    // así respeta un preventDefault por datos inválidos.
    d.querySelector('form').addEventListener('submit', (e) => {
      queueMicrotask(() => { if (!e.defaultPrevented) terminar(e.submitter?.value ?? d.returnValue); });
    });
    d.addEventListener('cancel', () => terminar(null));
    d.addEventListener('close', () => terminar(d.returnValue));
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
export async function editarMovimiento(mov, categorias, tarjetas = [TARJETA_DEFECTO]) {
  const esPago = mov.tipo === 'pago_tarjeta';
  const opcionesCat = categorias.map((c) =>
    `<option value="${esc(c.id)}" ${c.id === mov.categoriaId ? 'selected' : ''}>${esc(c.icono)} ${esc(c.nombre)}</option>`).join('');
  const opcionesMedio = MEDIOS.map((m) =>
    `<option value="${m.id}" ${m.id === mov.medio ? 'selected' : ''}>${m.nombre}</option>`).join('');
  const opcionesTarjeta = tarjetas.map((t) =>
    `<option value="${esc(t.id)}" ${t.id === (mov.tarjetaId || TARJETA_DEFECTO.id) ? 'selected' : ''}>${esc(t.nombre)}</option>`).join('');
  let datos = null;
  const r = await dialogo(`
    <h2 style="margin-top:0">${esPago ? 'Pago de tarjeta' : 'Editar gasto'}</h2>
    <div class="opciones">
      <label>Monto <input name="monto" inputmode="numeric" value="${mov.monto}" required></label>
      ${esPago ? '' : `<label>Categoría <select name="categoriaId">${opcionesCat}</select></label>
      <label>Medio de pago <select name="medio">${opcionesMedio}</select></label>`}
      <div class="solo-credito" ${esPago || mov.medio === 'credito' ? '' : 'hidden'} style="display:grid;gap:12px">
        <label>Tarjeta <select name="tarjetaId">${opcionesTarjeta}</select></label>
        ${esPago ? '' : `<label>Cuotas <input name="cuotas" type="number" min="1" max="48" inputmode="numeric" value="${mov.cuotas || 1}"></label>`}
      </div>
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
    d.querySelector('[name=medio]')?.addEventListener('change', (e) => {
      d.querySelector('.solo-credito').hidden = e.target.value !== 'credito';
    });
    d.querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter?.value !== 'guardar') return;
      const f = new FormData(e.target);
      const monto = parseMonto(f.get('monto'));
      if (!monto) { e.preventDefault(); d.querySelector('#error').hidden = false; return; }
      const consumo = f.get('consumo') ? Number(String(f.get('consumo')).replace(',', '.')) : null;
      const medio = esPago ? mov.medio : f.get('medio');
      const cuotas = Math.min(48, Math.max(1, parseInt(f.get('cuotas'), 10) || 1));
      datos = { ...mov, monto, fecha: f.get('fecha'), nota: f.get('nota').trim(),
        tarjetaId: esPago || medio === 'credito' ? f.get('tarjetaId') : null,
        ...(esPago ? {} : { categoriaId: f.get('categoriaId'), medio,
          cuotas: medio === 'credito' ? cuotas : 1,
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

// ---------- Tema claro / oscuro ----------
const consultaOscuro = matchMedia('(prefers-color-scheme: dark)');
let temaElegido = localStorage.getItem('tema') || 'sistema';

/** Aplica el tema: 'sistema' (sigue al celular), 'claro' u 'oscuro'. */
export function aplicarTema(tema = temaElegido) {
  temaElegido = tema;
  localStorage.setItem('tema', tema);
  const oscuro = tema === 'oscuro' || (tema === 'sistema' && consultaOscuro.matches);
  document.documentElement.dataset.tema = oscuro ? 'oscuro' : 'claro';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oscuro ? '#0D1524' : '#ECEEF2');
}
export const temaActual = () => temaElegido;
consultaOscuro.addEventListener('change', () => { if (temaElegido === 'sistema') aplicarTema('sistema'); });

// ---------- Tarjetas de crédito ----------
export const TARJETA_DEFECTO = { id: 'principal', nombre: 'Tarjeta principal' };
/** Lista de tarjetas guardadas en ajustes (siempre hay al menos la principal). */
export function tarjetasDe(ajustes) {
  return ajustes.tarjetas?.length ? ajustes.tarjetas : [TARJETA_DEFECTO];
}
export function nombreTarjeta(ajustes, id) {
  const lista = tarjetasDe(ajustes);
  return (lista.find((t) => t.id === (id || TARJETA_DEFECTO.id)) ?? lista[0]).nombre;
}

// ---------- Ingresos ----------
export const ORIGENES = [{ id: 'sueldo', nombre: 'Sueldo' }, { id: 'extra', nombre: 'Ingreso extra' }];
export const MEDIOS_INGRESO = [{ id: 'transferencia', nombre: 'Transferencia' }, { id: 'efectivo', nombre: 'Efectivo' }];

/**
 * Formulario para registrar (o editar) un ingreso. inicial puede traer monto, origen, medio, fecha, nota, id.
 * Resuelve 'guardado', 'borrado' o null.
 */
export async function formularioIngreso(inicial = {}) {
  const editando = Boolean(inicial.id);
  const v = { monto: '', origen: 'extra', medio: 'transferencia', fecha: inicial.fecha, nota: '', ...inicial };
  let datos = null;
  const opc = (lista, sel) => lista.map((o) => `<option value="${o.id}" ${o.id === sel ? 'selected' : ''}>${o.nombre}</option>`).join('');
  const r = await dialogo(`<h2 style="margin-top:0">${editando ? 'Editar ingreso' : 'Nuevo ingreso'}</h2>
    <div class="opciones">
      <label>Monto <input name="monto" inputmode="numeric" value="${v.monto || ''}" placeholder="$0" required></label>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <label>Tipo <select name="origen">${opc(ORIGENES, v.origen)}</select></label>
        <label>Cómo llegó <select name="medio">${opc(MEDIOS_INGRESO, v.medio)}</select></label>
      </div>
      <label>Fecha <input name="fecha" type="date" value="${esc(v.fecha)}" required></label>
      <label>Nota (opcional) <input name="nota" value="${esc(v.nota)}" placeholder="Bono, venta, devolución…" maxlength="80"></label>
      <p class="peligro" id="error" hidden>Escribe un monto mayor a 0.</p>
    </div>
    <div class="acciones">
      ${editando ? '<button class="secundario peligro" value="borrar" formnovalidate>Borrar</button>' : ''}
      <button class="secundario" value="cancelar" formnovalidate>Cancelar</button>
      <button class="secundario" value="guardar">${editando ? 'Guardar cambios' : 'Agregar ingreso'}</button>
    </div>`, (d) => d.querySelector('form').addEventListener('submit', (e) => {
    if (e.submitter?.value !== 'guardar') return;
    const f = new FormData(e.target);
    const monto = parseMonto(f.get('monto'));
    if (!monto) { e.preventDefault(); d.querySelector('#error').hidden = false; return; }
    datos = { id: v.id || crypto.randomUUID(), tipo: 'ingreso', monto, categoriaId: null,
      origen: f.get('origen'), medio: f.get('medio'), fecha: f.get('fecha'), nota: f.get('nota').trim(),
      consumo: null, fijoId: null };
  }));
  if (r === 'guardar' && datos) { await guardar('movimientos', datos); return 'guardado'; }
  if (r === 'borrar' && await confirmar('¿Borrar este ingreso? No se puede deshacer.', 'Borrar')) {
    await borrar('movimientos', v.id);
    return 'borrado';
  }
  return null;
}
