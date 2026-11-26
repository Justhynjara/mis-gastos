// Lógica pura de la app (sin DOM ni IndexedDB), probada con node --test.

/** Convierte texto como "1.500" o "$ 25.000" en un entero > 0, o null si no es válido. */
export function parseMonto(texto) {
  const limpio = String(texto ?? '').replace(/[^\d-]/g, '');
  if (!/^\d+$/.test(limpio)) return null;
  const n = Number(limpio);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

const formatos = new Map();
/** Formatea un monto entero, por ejemplo 412300 → "$412.300". */
export function formatMonto(n, moneda = 'CLP') {
  if (!formatos.has(moneda)) {
    formatos.set(moneda, new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 }));
  }
  const texto = formatos.get(moneda).format(Math.abs(n));
  return (n < 0 ? '-' : '') + '$' + texto;
}

const dos = (n) => String(n).padStart(2, '0');

/** Fecha local de hoy como 'YYYY-MM-DD' (no usa toISOString, que está en UTC). */
export function hoyLocal(d = new Date()) {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** 'YYYY-MM-DD' → 'YYYY-MM'. */
export function mesDe(fecha) {
  return fecha.slice(0, 7);
}

/** 'YYYY-MM' → mes anterior 'YYYY-MM'. */
export function mesAnterior(mes) {
  let [a, m] = mes.split('-').map(Number);
  m -= 1;
  if (m === 0) { m = 12; a -= 1; }
  return `${a}-${dos(m)}`;
}

/** 'YYYY-MM' → mes siguiente 'YYYY-MM'. */
export function mesSiguiente(mes) {
  let [a, m] = mes.split('-').map(Number);
  m += 1;
  if (m === 13) { m = 1; a += 1; }
  return `${a}-${dos(m)}`;
}

const NOMBRES_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
  'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** 'YYYY-MM' → 'noviembre 2026'. */
export function nombreMes(mes, conAnio = true) {
  const [a, m] = mes.split('-').map(Number);
  return conAnio ? `${NOMBRES_MES[m - 1]} ${a}` : NOMBRES_MES[m - 1];
}
