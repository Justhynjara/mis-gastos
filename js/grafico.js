// Gráfico de líneas simple en SVG (para luz y agua).
const NS = 'http://www.w3.org/2000/svg';

/**
 * datos: [{etiqueta, valor}] con valor numérico o null (mes sin dato).
 * Devuelve un <svg> con línea, puntos y etiquetas de eje X.
 */
export function lineas(datos, { ancho = 320, alto = 120, color = '#15303A' } = {}) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${ancho} ${alto}`);
  svg.setAttribute('class', 'grafico');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', datos.map((d) => `${d.etiqueta}: ${d.valor ?? 'sin dato'}`).join(', '));
  const pad = { x: 16, arriba: 12, abajo: 22 };
  const valores = datos.map((d) => d.valor).filter((v) => v != null);
  const max = Math.max(1, ...valores);
  const paso = datos.length > 1 ? (ancho - pad.x * 2) / (datos.length - 1) : 0;
  const x = (i) => pad.x + i * paso;
  const y = (v) => pad.arriba + (1 - v / max) * (alto - pad.arriba - pad.abajo);

  const base = document.createElementNS(NS, 'line');
  Object.entries({ x1: pad.x, x2: ancho - pad.x, y1: alto - pad.abajo, y2: alto - pad.abajo,
    stroke: '#D5DEDA' }).forEach(([k, v]) => base.setAttribute(k, v));
  svg.append(base);

  // Une solo puntos consecutivos con dato.
  let tramo = [];
  const cerrarTramo = () => {
    if (tramo.length > 1) {
      const p = document.createElementNS(NS, 'polyline');
      p.setAttribute('points', tramo.join(' '));
      Object.entries({ fill: 'none', stroke: color, 'stroke-width': 2.5, 'stroke-linejoin': 'round' })
        .forEach(([k, v]) => p.setAttribute(k, v));
      svg.append(p);
    }
    tramo = [];
  };
  datos.forEach((d, i) => {
    if (d.valor == null) { cerrarTramo(); return; }
    tramo.push(`${x(i)},${y(d.valor)}`);
  });
  cerrarTramo();

  datos.forEach((d, i) => {
    if (d.valor != null) {
      const c = document.createElementNS(NS, 'circle');
      Object.entries({ cx: x(i), cy: y(d.valor), r: i === datos.length - 1 ? 5 : 3.5, fill: color })
        .forEach(([k, v]) => c.setAttribute(k, v));
      svg.append(c);
    }
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', x(i));
    t.setAttribute('y', alto - 6);
    t.setAttribute('text-anchor', 'middle');
    t.textContent = d.etiqueta;
    svg.append(t);
  });
  return svg;
}
