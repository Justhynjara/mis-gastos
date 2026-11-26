// Cuentas básicas (luz, agua…): historial de 6 meses y variación vs. mes anterior.
import { listar, leerAjustes } from '../db.js';
import { formatMonto, hoyLocal, mesDe, historialServicio, nombreMes } from '../logica.js';
import { esc } from '../ui.js';
import { lineas } from '../grafico.js';

const fmtConsumo = (n) => new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 }).format(n);

function variacion(h) {
  if (h.monto === 0) return '<span class="suave">sin registrar</span>';
  if (h.variacionPct === null) return '<span class="suave">—</span>';
  if (h.variacionPct === 0) return '<span class="suave">igual que el mes anterior</span>';
  const sube = h.variacionPct > 0;
  return `<span class="${sube ? 'sube' : 'baja'}">${sube ? '▲' : '▼'} ${fmtConsumo(Math.abs(h.variacionPct))}%</span>`;
}

export async function render(cont) {
  const [movs, categorias, ajustes] = await Promise.all([
    listar('movimientos'), listar('categorias'), leerAjustes()]);
  const mes = mesDe(hoyLocal());
  const servicios = categorias.filter((c) => c.servicio);

  cont.innerHTML = `<h1>Cuentas básicas</h1>
    <p class="suave">Compara lo que pagas cada mes con el mes anterior.</p>
    ${servicios.length === 0 ? '<p class="vacio-lista">Marca una categoría como servicio en Ajustes para seguirla aquí.</p>' : ''}
    <div id="paneles"></div>`;
  const paneles = cont.querySelector('#paneles');

  for (const s of servicios) {
    const hist = historialServicio(movs, s.id, mes, 6);
    const ult = hist[hist.length - 1];
    const panel = document.createElement('section');
    panel.className = 'panel';
    panel.innerHTML = `
      <div class="panel-cab">
        <h2 style="margin:0">${esc(s.icono)} ${esc(s.nombre)}</h2>
        <span class="num">${ult.monto ? formatMonto(ult.monto, ajustes.moneda) : '—'}</span>
      </div>
      <p style="margin:2px 0 0">${variacion(ult)} <span class="suave">en ${nombreMes(mes, false)}</span></p>
      ${ult.consumo != null ? `<p class="suave" style="margin:0">Consumo: ${fmtConsumo(ult.consumo)} ${esc(s.unidad ?? '')}</p>` : ''}`;
    if (hist.some((h) => h.monto > 0)) {
      panel.append(lineas(hist.map((h) => ({
        etiqueta: nombreMes(h.mes, false).slice(0, 3),
        valor: h.monto > 0 ? h.monto : null,
      }))));
    } else {
      panel.insertAdjacentHTML('beforeend', `<p class="suave" style="margin:8px 0 0">Anota tu cuenta de ${esc(s.nombre.toLowerCase())} en Anotar para empezar.</p>`);
    }
    paneles.append(panel);
  }
}
