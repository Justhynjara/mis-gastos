import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totalMes, totalesPorCategoria, saldoTarjeta, historialServicio,
  fijosPendientes, necesitaRespaldo } from '../js/logica.js';

let n = 0;
const g = (monto, categoriaId, fecha, extra = {}) => ({ id: String(++n), tipo: 'gasto', monto,
  categoriaId, medio: 'debito', fecha, nota: '', consumo: null, fijoId: null, ...extra });
const pago = (monto, fecha) => ({ id: String(++n), tipo: 'pago_tarjeta', monto, categoriaId: null,
  medio: 'debito', fecha, nota: '', consumo: null, fijoId: null });

test('totalMes ignora pagos de tarjeta y otros meses', () => {
  const movs = [g(30000, 'combustible', '2026-11-02'), g(20000, 'gym', '2026-11-05'),
    pago(50000, '2026-11-10'), g(9999, 'gym', '2026-10-31')];
  assert.equal(totalMes(movs, '2026-11'), 50000);
});

test('totalesPorCategoria ordena de mayor a menor', () => {
  const movs = [g(20000, 'gym', '2026-11-05'), g(10000, 'combustible', '2026-11-02'),
    g(20000, 'combustible', '2026-11-20'), pago(1000, '2026-11-10')];
  assert.deepEqual(totalesPorCategoria(movs, '2026-11'), [
    { categoriaId: 'combustible', total: 30000 }, { categoriaId: 'gym', total: 20000 }]);
});

test('saldoTarjeta suma crédito y resta pagos, puede quedar negativo', () => {
  const movs = [g(30000, 'combustible', '2026-11-02', { medio: 'credito' }),
    g(10000, 'comida', '2026-11-03', { medio: 'credito' }), g(5000, 'comida', '2026-11-03'),
    pago(25000, '2026-11-10')];
  assert.equal(saldoTarjeta(movs), 15000);
  assert.equal(saldoTarjeta([...movs, pago(20000, '2026-11-11')]), -5000);
});

test('historialServicio calcula variación y suma pagos del mes', () => {
  const movs = [g(20000, 'luz', '2026-10-15', { consumo: 100 }),
    g(15000, 'luz', '2026-11-10', { consumo: 60 }), g(10000, 'luz', '2026-11-20', { consumo: 40 })];
  const h = historialServicio(movs, 'luz', '2026-11', 3);
  assert.deepEqual(h.map((x) => x.mes), ['2026-09', '2026-10', '2026-11']);
  assert.equal(h[2].monto, 25000);
  assert.equal(h[2].consumo, 100);
  assert.equal(h[2].variacionPct, 25);
  assert.equal(h[1].variacionPct, null); // octubre: septiembre está en 0
  assert.equal(h[0].variacionPct, null); // sin mes anterior en datos
  assert.equal(h[0].consumo, null);
});

test('historialServicio redondea a 1 decimal', () => {
  const movs = [g(30000, 'agua', '2026-10-01'), g(20000, 'agua', '2026-11-01')];
  assert.equal(historialServicio(movs, 'agua', '2026-11', 2)[1].variacionPct, -33.3);
});

test('fijosPendientes excluye los pagados en el mes', () => {
  const fijos = [{ id: 'f1', nombre: 'Gym', categoriaId: 'gym', montoSugerido: 20000, medio: 'credito' },
    { id: 'f2', nombre: 'Netflix', categoriaId: 'streaming', montoSugerido: 8000, medio: 'credito' }];
  const movs = [g(20000, 'gym', '2026-11-05', { fijoId: 'f1' })];
  assert.deepEqual(fijosPendientes(fijos, movs, '2026-11').map((f) => f.id), ['f2']);
  assert.deepEqual(fijosPendientes(fijos, movs, '2026-12').map((f) => f.id), ['f1', 'f2']);
});

test('necesitaRespaldo', () => {
  assert.equal(necesitaRespaldo(null, '2026-11-26'), true);
  assert.equal(necesitaRespaldo('2026-11-13', '2026-11-26'), false);
  assert.equal(necesitaRespaldo('2026-11-11', '2026-11-26'), true);
});

import { gastoPorDia, proyeccionMes, diasDelMes } from '../js/logica.js';

test('diasDelMes', () => {
  assert.equal(diasDelMes('2026-02'), 28);
  assert.equal(diasDelMes('2028-02'), 29);
  assert.equal(diasDelMes('2026-11'), 30);
});

test('gastoPorDia suma por día e ignora pagos de tarjeta', () => {
  const movs = [g(1000, 'comida', '2026-11-01'), g(500, 'comida', '2026-11-01'),
    g(2000, 'gym', '2026-11-30'), pago(9999, '2026-11-02'), g(7, 'gym', '2026-10-01')];
  const dias = gastoPorDia(movs, '2026-11');
  assert.equal(dias.length, 30);
  assert.equal(dias[0], 1500);
  assert.equal(dias[1], 0);
  assert.equal(dias[29], 2000);
});

test('proyeccionMes extrapola el ritmo diario', () => {
  assert.equal(proyeccionMes(30000, 10, 30), 90000);
  assert.equal(proyeccionMes(0, 10, 30), 0);
  assert.equal(proyeccionMes(1000, 0, 30), 1000);
});

import { compararCategorias } from '../js/logica.js';

test('compararCategorias calcula variación por categoría vs mes anterior', () => {
  const movs = [
    g(18000, 'luz', '2026-10-10', { consumo: 100 }), g(24120, 'luz', '2026-11-10', { consumo: 120 }),
    g(30000, 'combustible', '2026-10-05'), g(15000, 'combustible', '2026-11-05'),
    g(12000, 'salud', '2026-11-02'),
    g(8000, 'gym', '2026-10-01'),
    pago(50000, '2026-11-15'),
  ];
  const r = compararCategorias(movs, '2026-11');
  const por = Object.fromEntries(r.map((x) => [x.categoriaId, x]));
  assert.deepEqual(por.luz, { categoriaId: 'luz', actual: 24120, anterior: 18000, diferencia: 6120,
    variacionPct: 34, consumoActual: 120, consumoAnterior: 100, variacionConsumoPct: 20 });
  assert.equal(por.combustible.variacionPct, -50);
  assert.equal(por.salud.variacionPct, null);
  assert.equal(por.salud.anterior, 0);
  assert.equal(por.gym.actual, 0);
  assert.equal(por.gym.variacionPct, -100);
  assert.equal(por.combustible.variacionConsumoPct, null);
  // ordenado por el tamaño del cambio en pesos
  assert.deepEqual(r.map((x) => x.categoriaId), ['combustible', 'salud', 'gym', 'luz']);
});
