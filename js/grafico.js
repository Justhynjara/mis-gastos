// Gráficos simples en SVG: anillo (gasto por categoría) y área (luz, agua).
const NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

/** Anillo: datos [{valor, color, etiqueta}]. Devuelve un <svg> cuadrado. */
export function anillo(datos, { tam = 220, grosor = 22, separacion = 2.5 } = {}) {
  const svg = el('svg', { viewBox: `0 0 ${tam} ${tam}`, role: 'img',
    'aria-label': datos.map((d) => d.etiqueta).join(', ') });
  const r = (tam - grosor) / 2;
  const c = tam / 2;
  const circ = 2 * Math.PI * r;
  const total = datos.reduce((s, d) => s + d.valor, 0);
  svg.append(el('circle', { cx: c, cy: c, r, fill: 'none', style: 'stroke:var(--hundido)', 'stroke-width': grosor }));
  if (total <= 0) return svg;
  let acumulado = 0;
  const hueco = datos.length > 1 ? separacion : 0;
  for (const d of datos) {
    const largo = (d.valor / total) * circ;
    const visible = Math.max(largo - hueco, 0.5);
    svg.append(el('circle', {
      cx: c, cy: c, r, fill: 'none', stroke: d.color, 'stroke-width': grosor,
      'stroke-dasharray': `${visible} ${circ - visible}`,
      'stroke-dashoffset': -acumulado,
      transform: `rotate(-90 ${c} ${c})`,
      'stroke-linecap': datos.length > 1 ? 'butt' : 'round',
    }));
    acumulado += largo;
  }
  return svg;
}

/**
 * Área con línea: datos [{etiqueta, valor}] con valor numérico o null (mes sin dato).
 * El último punto se destaca.
 */
export function area(datos, { ancho = 320, alto = 110, color = '#14213D' } = {}) {
  const id = 'g' + Math.random().toString(36).slice(2, 8);
  const svg = el('svg', { viewBox: `0 0 ${ancho} ${alto}`, class: 'grafico', role: 'img',
    'aria-label': datos.map((d) => `${d.etiqueta}: ${d.valor ?? 'sin dato'}`).join(', ') });
  const defs = el('defs');
  const grad = el('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 });
  grad.append(el('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': .22 }),
    el('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': 0 }));
  defs.append(grad);
  svg.append(defs);

  const pad = { x: 14, arriba: 14, abajo: 22 };
  const valores = datos.map((d) => d.valor).filter((v) => v != null);
  const max = Math.max(1, ...valores) * 1.08;
  const paso = datos.length > 1 ? (ancho - pad.x * 2) / (datos.length - 1) : 0;
  const x = (i) => pad.x + i * paso;
  const y = (v) => pad.arriba + (1 - v / max) * (alto - pad.arriba - pad.abajo);
  const base = alto - pad.abajo;

  // Tramos de puntos consecutivos con dato.
  const tramos = [];
  let actual = [];
  datos.forEach((d, i) => {
    if (d.valor == null) { if (actual.length) tramos.push(actual); actual = []; return; }
    actual.push([x(i), y(d.valor)]);
  });
  if (actual.length) tramos.push(actual);

  for (const t of tramos) {
    if (t.length < 2) continue;
    const linea = t.map(([px, py], i) => `${i ? 'L' : 'M'}${px},${py}`).join(' ');
    svg.append(el('path', { d: `${linea} L${t[t.length - 1][0]},${base} L${t[0][0]},${base} Z`, fill: `url(#${id})` }));
    svg.append(el('path', { d: linea, fill: 'none', stroke: color, 'stroke-width': 2.2,
      'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  }

  datos.forEach((d, i) => {
    const ultimo = i === datos.length - 1;
    if (d.valor != null) {
      if (ultimo) svg.append(el('circle', { cx: x(i), cy: y(d.valor), r: 7, fill: color, 'fill-opacity': .15 }));
      svg.append(el('circle', { cx: x(i), cy: y(d.valor), r: ultimo ? 4 : 2.8,
        fill: color, style: ultimo ? '' : 'fill:var(--superficie)', stroke: color, 'stroke-width': 1.8 }));
    }
    const t = el('text', { x: x(i), y: alto - 5, 'text-anchor': 'middle' });
    if (ultimo) t.setAttribute('style', 'fill:var(--tinta);font-weight:650');
    t.textContent = d.etiqueta;
    svg.append(t);
  });
  return svg;
}
