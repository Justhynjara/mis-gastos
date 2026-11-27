// Cuentas básicas (luz, agua…): historial de 6 meses y variación vs. mes anterior.
import { listar, leerAjustes } from '../db.js';
import { formatMonto, hoyLocal, mesDe, historialServicio, nombreMes, expandirCuotas } from '../logica.js';
import { esc, colorCategoria, estiloCat } from '../ui.js';
import { area } from '../grafico.js';

const fmtNum = (n) => new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 }).format(n);

function variacion(h) {
  if (h.monto === 0) return '<span class="etiqueta neutra">Sin registrar</span>';
  if (h.variacionPct === null) return '<span class="etiqueta neutra">Primer mes</span>';
  if (h.variacionPct === 0) return '<span class="etiqueta neutra">Igual</span>';
  const sube = h.variacionPct > 0;
  return `<span class="etiqueta ${sube ? 'sube' : 'baja'}">${sube ? '▲' : '▼'} ${fmtNum(Math.abs(h.variacionPct))}%</span>`;
}

export async function render(cont) {
  const [movsRaw, categorias, ajustes] = await Promise.all([
    listar('movimientos'), listar('categorias'), leerAjustes()]);
  const movs = expandirCuotas(movsRaw);
  const mes = mesDe(hoyLocal());
  const servicios = categorias.filter((c) => c.servicio);

  cont.innerHTML = `<h1>Cuentas básicas</h1>
    ${servicios.length === 0 ? '<p class="vacio-lista">Marca una categoría como cuenta básica en Ajustes para seguirla aquí.</p>' : ''}
    <div id="paneles"></div>`;
  const paneles = cont.querySelector('#paneles');

  for (const s of servicios) {
    const hist = historialServicio(movs, s.id, mes, 6);
    const ult = hist[hist.length - 1];
    const panel = document.createElement('section');
    panel.className = 'panel';
    panel.innerHTML = `
      <div class="panel-cab" ${estiloCat(s.id)}>
        <span class="ico" aria-hidden="true">${esc(s.icono)}</span>
        <span class="titulo"><b>${esc(s.nombre)}</b><small>${ult.consumo != null
          ? `${fmtNum(ult.consumo)} ${esc(s.unidad ?? '')} en ${nombreMes(mes, false)}` : nombreMes(mes)}</small></span>
        <span style="text-align:right"><span class="num">${ult.monto ? formatMonto(ult.monto, ajustes.moneda) : '—'}</span><br>${variacion(ult)}</span>
      </div>`;
    if (hist.some((h) => h.monto > 0)) {
      panel.append(area(hist.map((h) => ({
        etiqueta: nombreMes(h.mes, false).slice(0, 3),
        valor: h.monto > 0 ? h.monto : null,
      })), { color: colorCategoria(s.id) }));
    } else {
      panel.insertAdjacentHTML('beforeend', `<p class="suave" style="margin:12px 0 0">Cuando pagues tu cuenta de ${esc(s.nombre.toLowerCase())}, anótala en Anotar y aquí verás cómo cambia mes a mes.</p>`);
    }
    paneles.append(panel);
  }
}
