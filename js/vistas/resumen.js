// Resumen del mes: anillo por categoría, ranking y lista de movimientos.
import { listar, leerAjustes } from '../db.js';
import { formatMonto, hoyLocal, mesDe, mesAnterior, mesSiguiente, nombreMes,
  totalMes, totalesPorCategoria, diasDelMes, proyeccionMes } from '../logica.js';
import { esc, nombreMedio, editarMovimiento, avisar, colorCategoria, estiloCat } from '../ui.js';
import { anillo } from '../grafico.js';

let mesVisto = null;

export async function render(cont) {
  const [movs, categorias, ajustes] = await Promise.all([
    listar('movimientos'), listar('categorias'), leerAjustes()]);
  const mesActual = mesDe(hoyLocal());
  mesVisto ??= mesActual;
  const mes = mesVisto;
  const cat = (id) => categorias.find((c) => c.id === id) ?? { nombre: 'Sin categoría', icono: '📦' };
  const totales = totalesPorCategoria(movs, mes);
  const total = totalMes(movs, mes);
  const delMes = movs.filter((m) => mesDe(m.fecha) === mes);
  const previo = totalMes(movs, mesAnterior(mes));
  const fm = (n) => formatMonto(n, ajustes.moneda);

  let comparacion = '';
  if (previo > 0 && total > 0) {
    const pct = Math.round(((total - previo) / previo) * 100);
    comparacion = pct === 0 ? 'igual que el mes anterior'
      : `${Math.abs(pct)}% ${pct > 0 ? 'más' : 'menos'} que ${nombreMes(mesAnterior(mes), false)}`;
  }

  // Estadísticas: promedio diario, proyección (solo mes en curso) y gasto más alto.
  const esActual = mes === mesActual;
  const diasTranscurridos = esActual ? Number(hoyLocal().slice(8)) : diasDelMes(mes);
  const gastos = delMes.filter((m) => m.tipo === 'gasto');
  const mayor = gastos.reduce((a, b) => (b.monto > (a?.monto ?? 0) ? b : a), null);
  const stats = total > 0 ? `<div class="stats">
      <div class="stat"><small>Promedio diario</small><span class="num">${fm(Math.round(total / diasTranscurridos))}</span><span class="det">${diasTranscurridos} días</span></div>
      <div class="stat"><small>${esActual ? 'Al ritmo actual' : 'Días con gastos'}</small><span class="num">${esActual
        ? fm(proyeccionMes(total, diasTranscurridos, diasDelMes(mes)))
        : new Set(gastos.map((m) => m.fecha)).size}</span><span class="det">${esActual ? 'cerrarías el mes' : `de ${diasDelMes(mes)}`}</span></div>
      <div class="stat"><small>Gasto más alto</small><span class="num">${fm(mayor.monto)}</span><span class="det">${esc(mayor.nota || cat(mayor.categoriaId).nombre)}</span></div>
    </div>` : '';

  cont.innerHTML = `
    <div class="mes-nav">
      <button id="ant" aria-label="Mes anterior">‹</button>
      <h1>${nombreMes(mes)}</h1>
      <button id="sig" aria-label="Mes siguiente" ${mes >= mesActual ? 'disabled style="visibility:hidden"' : ''}>›</button>
    </div>
    <div class="dona-caja" id="dona">
      <div class="dona-centro"><span class="num">${fm(total)}</span><small>${comparacion || 'gastado este mes'}</small></div>
    </div>
    ${stats}
    ${totales.length === 0 ? '<p class="vacio-lista">No hay gastos en este mes. Anota uno en la pestaña Anotar.</p>'
      : `<ul class="lista">${totales.map((t) => `<li><div class="item" ${estiloCat(t.categoriaId)}>
        <span class="ico" aria-hidden="true">${esc(cat(t.categoriaId).icono)}</span>
        <span class="txt">${esc(cat(t.categoriaId).nombre)}</span>
        <span class="pct">${Math.round((t.total / total) * 100)}%</span>
        <span class="num">${fm(t.total)}</span></div></li>`).join('')}</ul>`}
    ${delMes.length ? `<h2>Movimientos</h2><ul class="lista" id="movs">${delMes.map((m) => {
      const esPago = m.tipo === 'pago_tarjeta';
      const c = esPago ? { nombre: 'Pago de tarjeta', icono: '💳' } : cat(m.categoriaId);
      const d = Number(m.fecha.slice(8));
      return `<li><button class="fila" data-id="${esc(m.id)}" aria-label="Editar ${esc(c.nombre)}" ${esPago ? 'style="--c:#6B7385"' : estiloCat(m.categoriaId)}>
        <span class="ico" aria-hidden="true">${esc(c.icono)}</span>
        <span class="txt">${esc(m.nota || c.nombre)}<small>${d} de ${nombreMes(mes, false)} · ${esPago ? 'no cuenta como gasto' : nombreMedio(m.medio)}</small></span>
        <span class="num ${esPago ? 'suave' : ''}">${esPago ? '' : '−'}${fm(m.monto)}</span></button></li>`;
    }).join('')}</ul>` : ''}`;

  cont.querySelector('#dona').prepend(anillo(totales.map((t) => ({
    valor: t.total, color: colorCategoria(t.categoriaId), etiqueta: `${cat(t.categoriaId).nombre}: ${fm(t.total)}`,
  }))));

  cont.querySelector('#ant').addEventListener('click', () => { mesVisto = mesAnterior(mes); render(cont); });
  cont.querySelector('#sig').addEventListener('click', () => { mesVisto = mesSiguiente(mes); render(cont); });
  cont.querySelector('#movs')?.addEventListener('click', async (e) => {
    const mov = movs.find((m) => m.id === e.target.closest('[data-id]')?.dataset.id);
    if (!mov) return;
    const r = await editarMovimiento(mov, categorias);
    if (r) { avisar(r === 'borrado' ? 'Borrado' : 'Cambios guardados'); render(cont); }
  });
}
