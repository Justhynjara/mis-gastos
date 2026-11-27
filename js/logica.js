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

const gastosDelMes = (movs, mes) => movs.filter((m) => m.tipo === 'gasto' && mesDe(m.fecha) === mes);

/** Suma de gastos del mes (los pagos de tarjeta no cuentan). */
export function totalMes(movs, mes) {
  return gastosDelMes(movs, mes).reduce((s, m) => s + m.monto, 0);
}

/** [{categoriaId, total}] del mes, de mayor a menor. */
export function totalesPorCategoria(movs, mes) {
  const totales = new Map();
  for (const m of gastosDelMes(movs, mes)) {
    totales.set(m.categoriaId, (totales.get(m.categoriaId) ?? 0) + m.monto);
  }
  return [...totales].map(([categoriaId, total]) => ({ categoriaId, total }))
    .sort((a, b) => b.total - a.total);
}

/** Gastado con tarjeta de crédito menos lo pagado. Negativo = saldo a favor. */
export function saldoTarjeta(movs) {
  let saldo = 0;
  for (const m of movs) {
    if (m.tipo === 'gasto' && m.medio === 'credito') saldo += m.monto;
    else if (m.tipo === 'pago_tarjeta') saldo -= m.monto;
  }
  return saldo;
}

/** Últimos nMeses de un servicio (más antiguo primero), con variación vs. mes anterior. */
export function historialServicio(movs, categoriaId, hastaMes, nMeses = 6) {
  const porMes = new Map();
  for (const m of movs) {
    if (m.tipo !== 'gasto' || m.categoriaId !== categoriaId) continue;
    const mes = mesDe(m.fecha);
    const e = porMes.get(mes) ?? { monto: 0, consumo: null };
    e.monto += m.monto;
    if (typeof m.consumo === 'number') e.consumo = (e.consumo ?? 0) + m.consumo;
    porMes.set(mes, e);
  }
  const meses = [];
  let mes = hastaMes;
  for (let i = 0; i < nMeses; i++) { meses.unshift(mes); mes = mesAnterior(mes); }
  return meses.map((mes) => {
    const actual = porMes.get(mes) ?? { monto: 0, consumo: null };
    const previo = porMes.get(mesAnterior(mes));
    const variacionPct = previo && previo.monto > 0
      ? Math.round(((actual.monto - previo.monto) / previo.monto) * 1000) / 10
      : null;
    return { mes, monto: actual.monto, consumo: actual.consumo, variacionPct };
  });
}

/** Gastos fijos que todavía no tienen un movimiento asociado en el mes. */
export function fijosPendientes(fijos, movs, mes) {
  const pagados = new Set(movs.filter((m) => m.fijoId && mesDe(m.fecha) === mes).map((m) => m.fijoId));
  return fijos.filter((f) => !pagados.has(f.id));
}

const diaUTC = (fecha) => { const [a, m, d] = fecha.split('-').map(Number); return Date.UTC(a, m - 1, d); };

/** true si nunca se respaldó o pasaron más de `dias` días desde el último respaldo. */
export function necesitaRespaldo(ultimoRespaldo, hoy, dias = 14) {
  if (!ultimoRespaldo) return true;
  return (diaUTC(hoy) - diaUTC(ultimoRespaldo)) / 86400000 > dias;
}

/** Cantidad de días del mes 'YYYY-MM'. */
export function diasDelMes(mes) {
  const [a, m] = mes.split('-').map(Number);
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

/** Arreglo con el gasto de cada día del mes (índice 0 = día 1). Los pagos de tarjeta no cuentan. */
export function gastoPorDia(movs, mes) {
  const dias = new Array(diasDelMes(mes)).fill(0);
  for (const m of gastosDelMes(movs, mes)) dias[Number(m.fecha.slice(8)) - 1] += m.monto;
  return dias;
}

/** Cuánto se gastaría en el mes si se sigue al ritmo actual. */
export function proyeccionMes(total, diaActual, diasMes) {
  if (diaActual <= 0) return total;
  return Math.round((total / diaActual) * diasMes);
}

const pctEntero = (actual, anterior) =>
  anterior > 0 ? Math.round(((actual - anterior) / anterior) * 100) : null;

/**
 * Compara cada categoría del mes con el mes anterior.
 * Devuelve [{categoriaId, actual, anterior, diferencia, variacionPct, consumoActual,
 * consumoAnterior, variacionConsumoPct}], ordenado por el tamaño del cambio en pesos.
 * variacionPct es null si el mes anterior no tuvo gasto en esa categoría.
 */
export function compararCategorias(movs, mes) {
  const previo = mesAnterior(mes);
  const datos = new Map();
  for (const m of movs) {
    if (m.tipo !== 'gasto') continue;
    const mm = mesDe(m.fecha);
    if (mm !== mes && mm !== previo) continue;
    const d = datos.get(m.categoriaId) ?? { actual: 0, anterior: 0, consumoActual: null, consumoAnterior: null };
    const clave = mm === mes ? 'actual' : 'anterior';
    d[clave] += m.monto;
    if (typeof m.consumo === 'number') {
      const c = mm === mes ? 'consumoActual' : 'consumoAnterior';
      d[c] = (d[c] ?? 0) + m.consumo;
    }
    datos.set(m.categoriaId, d);
  }
  return [...datos].map(([categoriaId, d]) => ({
    categoriaId,
    actual: d.actual,
    anterior: d.anterior,
    diferencia: d.actual - d.anterior,
    variacionPct: pctEntero(d.actual, d.anterior),
    consumoActual: d.consumoActual,
    consumoAnterior: d.consumoAnterior,
    variacionConsumoPct: d.consumoActual != null && d.consumoAnterior
      ? pctEntero(d.consumoActual, d.consumoAnterior) : null,
  })).sort((a, b) => Math.abs(b.diferencia) - Math.abs(a.diferencia));
}

// ---------- Tarjetas y cuotas ----------
export const TARJETA_PRINCIPAL = 'principal';
const indiceMes = (mes) => { const [a, m] = mes.split('-').map(Number); return a * 12 + (m - 1); };
const mesDesdeIndice = (i) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;
const nCuotas = (m) => (m.tipo === 'gasto' && m.medio === 'credito' && Number.isInteger(m.cuotas) && m.cuotas > 1 ? m.cuotas : 1);

/** Monto de cada cuota: partes iguales y la diferencia en la última. */
function montosCuotas(monto, n) {
  const base = Math.floor(monto / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? monto - base * (n - 1) : base));
}

/**
 * Convierte cada compra en cuotas en un movimiento por mes (la primera cuota en el mes de la compra).
 * Los demás movimientos quedan iguales. Úsalo antes de calcular totales mensuales.
 */
export function expandirCuotas(movs) {
  const res = [];
  for (const m of movs) {
    const n = nCuotas(m);
    if (n === 1) { res.push(m); continue; }
    const inicio = indiceMes(mesDe(m.fecha));
    const dia = Number(m.fecha.slice(8));
    montosCuotas(m.monto, n).forEach((monto, k) => {
      const mes = mesDesdeIndice(inicio + k);
      const d = String(Math.min(dia, diasDelMes(mes))).padStart(2, '0');
      res.push({ ...m, id: `${m.id}#${k + 1}`, origenId: m.id, monto, fecha: `${mes}-${d}`,
        cuotaNum: k + 1, cuotasTotal: n });
    });
  }
  return res;
}

/** Deuda por tarjeta: {tarjetaId: saldo}. Lo anotado sin tarjeta cuenta como la principal. */
export function saldoPorTarjeta(movs) {
  const saldos = {};
  for (const m of movs) {
    const t = m.tarjetaId || TARJETA_PRINCIPAL;
    if (m.tipo === 'gasto' && m.medio === 'credito') saldos[t] = (saldos[t] ?? 0) + m.monto;
    else if (m.tipo === 'pago_tarjeta') saldos[t] = (saldos[t] ?? 0) - m.monto;
  }
  return saldos;
}

/** Compras en cuotas que aún tienen cuotas después del mes dado. */
export function cuotasPendientes(movs, mes) {
  const actual = indiceMes(mes);
  const res = [];
  for (const m of movs) {
    const n = nCuotas(m);
    if (n === 1) continue;
    const pagadas = actual - indiceMes(mesDe(m.fecha)) + 1;
    if (pagadas < 1 || pagadas >= n) continue;
    const montos = montosCuotas(m.monto, n);
    res.push({ mov: m, pagadas, restantes: n - pagadas, cuotaMonto: montos[pagadas],
      montoRestante: montos.slice(pagadas).reduce((s, x) => s + x, 0) });
  }
  return res;
}

// ---------- Ingresos y presupuestos ----------

/** Ingresos del mes: {total, sueldo, extras}. */
export function totalIngresos(movs, mes) {
  let sueldo = 0; let extras = 0;
  for (const m of movs) {
    if (m.tipo !== 'ingreso' || mesDe(m.fecha) !== mes) continue;
    if (m.origen === 'sueldo') sueldo += m.monto; else extras += m.monto;
  }
  return { total: sueldo + extras, sueldo, extras };
}

/** Balance del mes: ingresos − gastos. ahorroPct es null si no hubo ingresos. */
export function balanceMes(movs, mes) {
  const ingresos = totalIngresos(movs, mes).total;
  const gastos = totalMes(movs, mes);
  const balance = ingresos - gastos;
  return { ingresos, gastos, balance, ahorroPct: ingresos > 0 ? Math.round((balance / ingresos) * 100) : null };
}

/** Sueldo configurado ({monto, dia}) que aún no se registró en el mes, o null. */
export function sueldoPendiente(sueldo, movs, mes) {
  if (!sueldo || !(sueldo.monto > 0)) return null;
  if (movs.some((m) => m.tipo === 'ingreso' && m.origen === 'sueldo' && mesDe(m.fecha) === mes)) return null;
  const dia = Math.min(Math.max(1, sueldo.dia || 1), diasDelMes(mes));
  return { monto: sueldo.monto, fecha: `${mes}-${String(dia).padStart(2, '0')}` };
}

/** Para cada categoría con presupuesto: cuánto se gastó, cuánto queda y el porcentaje usado. */
export function estadoPresupuestos(movs, categorias, mes) {
  const totales = new Map(totalesPorCategoria(movs, mes).map((t) => [t.categoriaId, t.total]));
  return categorias.filter((c) => c.presupuesto > 0).map((c) => {
    const gastado = totales.get(c.id) ?? 0;
    return { categoriaId: c.id, presupuesto: c.presupuesto, gastado, restante: c.presupuesto - gastado,
      pct: Math.round((gastado / c.presupuesto) * 100), excedido: gastado > c.presupuesto };
  });
}
