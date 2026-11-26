// Resumen del mes: total, barras por categoría y lista de movimientos.
import { listar, leerAjustes } from '../db.js';
import { formatMonto, hoyLocal, mesDe, mesAnterior, mesSiguiente, nombreMes,
  totalMes, totalesPorCategoria } from '../logica.js';
import { esc, nombreMedio, editarMovimiento, avisar } from '../ui.js';

let mesVisto = null;

export async function render(cont) {
  const [movs, categorias, ajustes] = await Promise.all([
    listar('movimientos'), listar('categorias'), leerAjustes()]);
  const mesActual = mesDe(hoyLocal());
  mesVisto ??= mesActual;
  const mes = mesVisto;
  const cat = (id) => categorias.find((c) => c.id === id) ?? { nombre: 'Sin categoría', icono: '📦' };
  const totales = totalesPorCategoria(movs, mes);
  const max = totales[0]?.total ?? 1;
  const delMes = movs.filter((m) => mesDe(m.fecha) === mes);

  cont.innerHTML = `
    <div class="mes-nav">
      <button id="ant" aria-label="Mes anterior">‹</button>
      <h1>${nombreMes(mes)}</h1>
      <button id="sig" aria-label="Mes siguiente" ${mes >= mesActual ? 'disabled style="visibility:hidden"' : ''}>›</button>
    </div>
    <div class="gran-total">${formatMonto(totalMes(movs, mes), ajustes.moneda)}</div>
    ${totales.length === 0 ? '<p class="vacio-lista">No hay gastos en este mes. Anota uno en la pestaña Anotar.</p>'
      : totales.map((t) => `<div class="barra">
        <span aria-hidden="true">${esc(cat(t.categoriaId).icono)}</span>
        <span>${esc(cat(t.categoriaId).nombre)}</span>
        <span class="num">${formatMonto(t.total, ajustes.moneda)}</span>
        <span class="riel" aria-hidden="true"><i style="width:${Math.max(2, (t.total / max) * 100)}%"></i></span>
      </div>`).join('')}
    ${delMes.length ? `<h2>Movimientos</h2><ul class="lista">${delMes.map((m) => {
      const esPago = m.tipo === 'pago_tarjeta';
      const c = esPago ? { nombre: 'Pago de tarjeta', icono: '💳' } : cat(m.categoriaId);
      const [, , d] = m.fecha.split('-');
      return `<li><button class="fila" data-id="${esc(m.id)}" aria-label="Editar ${esc(c.nombre)}">
        <span class="ico" aria-hidden="true">${esc(c.icono)}</span>
        <span class="txt">${esc(m.nota || c.nombre)}<small>${Number(d)} · ${esPago ? 'no cuenta como gasto' : nombreMedio(m.medio)}</small></span>
        <span class="num ${esPago ? 'suave' : ''}">${formatMonto(m.monto, ajustes.moneda)}</span></button></li>`;
    }).join('')}</ul>` : ''}`;

  cont.querySelector('#ant').addEventListener('click', () => { mesVisto = mesAnterior(mes); render(cont); });
  cont.querySelector('#sig').addEventListener('click', () => { mesVisto = mesSiguiente(mes); render(cont); });
  cont.querySelector('.lista')?.addEventListener('click', async (e) => {
    const mov = movs.find((m) => m.id === e.target.closest('[data-id]')?.dataset.id);
    if (!mov) return;
    const r = await editarMovimiento(mov, categorias);
    if (r) { avisar(r === 'borrado' ? 'Borrado' : 'Cambios guardados'); render(cont); }
  });
}
