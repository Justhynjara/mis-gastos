// Resumen del mes: anillo por categoría, ranking y lista de movimientos.
import { listar, leerAjustes } from '../db.js';
import { formatMonto, hoyLocal, mesDe, mesAnterior, mesSiguiente, nombreMes,
  totalMes, totalesPorCategoria, diasDelMes, proyeccionMes, compararCategorias, expandirCuotas } from '../logica.js';
import { esc, nombreMedio, editarMovimiento, avisar, colorCategoria, estiloCat, tarjetasDe, nombreTarjeta } from '../ui.js';
import { anillo } from '../grafico.js';

let mesVisto = null;

export async function render(cont) {
  const [movsRaw, categorias, ajustes] = await Promise.all([
    listar('movimientos'), listar('categorias'), leerAjustes()]);
  // Las compras en cuotas cuentan una cuota por mes.
  const movs = expandirCuotas(movsRaw).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const mesActual = mesDe(hoyLocal());
  const pedido = sessionStorage.getItem('mesResumen');
  if (pedido) { mesVisto = pedido; sessionStorage.removeItem('mesResumen'); }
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
    ${resumenMensual(movs, mes, esActual, cat, fm)}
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
        <span class="txt">${esc(m.nota || c.nombre)}<small>${d} de ${nombreMes(mes, false)} · ${esPago ? `pago ${esc(nombreTarjeta(ajustes, m.tarjetaId))}, no es gasto` : m.medio === 'credito' ? esc(nombreTarjeta(ajustes, m.tarjetaId)) + (m.cuotasTotal ? ` · cuota ${m.cuotaNum}/${m.cuotasTotal}` : '') : nombreMedio(m.medio)}</small></span>
        <span class="num ${esPago ? 'suave' : ''}">${esPago ? '' : '−'}${fm(m.monto)}</span></button></li>`;
    }).join('')}</ul>` : ''}`;

  cont.querySelector('#dona').prepend(anillo(totales.map((t) => ({
    valor: t.total, color: colorCategoria(t.categoriaId), etiqueta: `${cat(t.categoriaId).nombre}: ${fm(t.total)}`,
  }))));

  cont.querySelector('#ant').addEventListener('click', () => { mesVisto = mesAnterior(mes); render(cont); });
  cont.querySelector('#sig').addEventListener('click', () => { mesVisto = mesSiguiente(mes); render(cont); });
  cont.querySelector('#movs')?.addEventListener('click', async (e) => {
    const virtual = movs.find((m) => m.id === e.target.closest('[data-id]')?.dataset.id);
    const mov = virtual && movsRaw.find((m) => m.id === (virtual.origenId ?? virtual.id));
    if (!mov) return;
    const r = await editarMovimiento(mov, categorias, tarjetasDe(ajustes));
    if (r) { avisar(r === 'borrado' ? 'Borrado' : 'Cambios guardados'); render(cont); }
  });
}

const fmtNum = (n) => new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 }).format(n);

/** Frases del tipo "Luz subió 34%" comparando cada categoría con el mes anterior. */
function resumenMensual(movs, mes, esActual, cat, fm) {
  const previo = mesAnterior(mes);
  const nPrevio = nombreMes(previo, false);
  const cambios = compararCategorias(movs, mes).filter((c) => c.diferencia !== 0 || c.actual > 0);
  const huboPrevio = cambios.some((c) => c.anterior > 0);

  const cabecera = `<div class="resumen-cab">
      <div><b>Resumen de ${nombreMes(mes, false)}</b><small>Comparado con ${nPrevio}${esActual ? ' · mes en curso' : ''}</small></div>
    </div>`;

  if (!huboPrevio) {
    return `<section class="panel resumen-mes">${cabecera}
      <p class="suave" style="margin:10px 0 0">Cuando tengas gastos en dos meses seguidos, aquí verás qué subió y qué bajó.</p></section>`;
  }

  const filas = cambios.map((c) => {
    const { nombre, icono, unidad } = cat(c.categoriaId);
    let frase; let etiqueta; let detalle;
    if (c.variacionPct === null) {
      frase = `<b>${esc(nombre)}</b> es nuevo este mes`;
      etiqueta = '<span class="etiqueta neutra">Nuevo</span>';
      detalle = `${fm(c.actual)} · en ${nPrevio} no tuviste gastos aquí`;
    } else if (c.actual === 0) {
      frase = esActual ? `<b>${esc(nombre)}</b>: aún sin gastos` : `<b>${esc(nombre)}</b>: sin gastos este mes`;
      etiqueta = '<span class="etiqueta neutra">—</span>';
      detalle = `En ${nPrevio}: ${fm(c.anterior)}`;
    } else if (c.variacionPct === 0) {
      frase = `<b>${esc(nombre)}</b> se mantuvo igual`;
      etiqueta = '<span class="etiqueta neutra">0%</span>';
      detalle = fm(c.actual);
    } else {
      const sube = c.variacionPct > 0;
      frase = `<b>${esc(nombre)}</b> ${sube ? 'subió' : 'bajó'} un ${Math.abs(c.variacionPct)}%`;
      etiqueta = `<span class="etiqueta ${sube ? 'sube' : 'baja'}">${sube ? '▲' : '▼'} ${Math.abs(c.variacionPct)}%</span>`;
      detalle = `${fm(c.anterior)} → ${fm(c.actual)} (${sube ? '+' : '−'}${fm(Math.abs(c.diferencia))})`;
    }
    let extra = '';
    if (c.variacionConsumoPct !== null) {
      const u = unidad ? ` ${esc(unidad)}` : '';
      extra = `<span class="consumo">Consumo: ${fmtNum(c.consumoAnterior)} → ${fmtNum(c.consumoActual)}${u} (${c.variacionConsumoPct > 0 ? '+' : ''}${c.variacionConsumoPct}%)</span>`;
      if (c.variacionPct !== null && c.variacionPct - c.variacionConsumoPct >= 5) {
        extra += '<span class="consumo alerta">Pagaste más de lo que subió tu consumo: puede que haya subido la tarifa.</span>';
      }
    }
    return `<li ${estiloCat(c.categoriaId)}>
      <span class="ico" aria-hidden="true">${esc(icono)}</span>
      <span class="txt">${frase}<small>${detalle}</small>${extra}</span>
      ${etiqueta}</li>`;
  }).join('');

  return `<section class="panel resumen-mes">${cabecera}<ul class="cambios">${filas}</ul></section>`;
}
