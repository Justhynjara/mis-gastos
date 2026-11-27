import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expandirCuotas, saldoPorTarjeta, cuotasPendientes, totalMes, saldoTarjeta } from '../js/logica.js';

let n = 0;
const g = (monto, fecha, extra = {}) => ({ id: 'm' + (++n), tipo: 'gasto', monto, categoriaId: 'otros',
  medio: 'credito', fecha, nota: 'TV', consumo: null, fijoId: null, ...extra });
const pago = (monto, fecha, tarjetaId) => ({ id: 'p' + (++n), tipo: 'pago_tarjeta', monto, categoriaId: null,
  medio: 'debito', fecha, nota: '', consumo: null, fijoId: null, tarjetaId });

test('expandirCuotas reparte la compra en meses, con el resto en la última cuota', () => {
  const tv = g(100000, '2026-11-26', { cuotas: 3, tarjetaId: 'visa' });
  const r = expandirCuotas([tv]);
  assert.deepEqual(r.map((m) => [m.fecha, m.monto, m.cuotaNum, m.cuotasTotal, m.origenId]), [
    ['2026-11-26', 33333, 1, 3, tv.id],
    ['2026-12-26', 33333, 2, 3, tv.id],
    ['2027-01-26', 33334, 3, 3, tv.id],
  ]);
  assert.equal(r.reduce((s, m) => s + m.monto, 0), 100000);
});

test('expandirCuotas ajusta el día al largo del mes y deja intactos los demás movimientos', () => {
  const r = expandirCuotas([g(2000, '2026-01-31', { cuotas: 2 }), g(500, '2026-01-10'), pago(100, '2026-01-12')]);
  assert.deepEqual(r.map((m) => m.fecha), ['2026-01-31', '2026-02-28', '2026-01-10', '2026-01-12']);
  assert.equal(r[2].cuotaNum, undefined);
});

test('totalMes con cuotas cuenta solo la cuota del mes', () => {
  const movs = expandirCuotas([g(300000, '2026-11-05', { cuotas: 6 }), g(10000, '2026-11-06')]);
  assert.equal(totalMes(movs, '2026-11'), 60000);
  assert.equal(totalMes(movs, '2026-12'), 50000);
  assert.equal(totalMes(movs, '2027-05'), 0);
});

test('la deuda de la tarjeta sube por el total de la compra', () => {
  const movs = [g(300000, '2026-11-05', { cuotas: 6, tarjetaId: 'visa' })];
  assert.equal(saldoTarjeta(movs), 300000);
});

test('saldoPorTarjeta separa por tarjeta; sin tarjetaId cuenta como principal', () => {
  const movs = [g(300000, '2026-11-05', { cuotas: 6, tarjetaId: 'visa' }), g(20000, '2026-11-06'),
    g(5000, '2026-11-07', { tarjetaId: 'cmr' }), pago(50000, '2026-11-20', 'visa'), pago(1000, '2026-11-21'),
    g(9999, '2026-11-08', { medio: 'debito' })];
  assert.deepEqual(saldoPorTarjeta(movs), { visa: 250000, principal: 19000, cmr: 5000 });
});

test('cuotasPendientes muestra lo que falta después del mes indicado', () => {
  const tv = g(300000, '2026-11-05', { cuotas: 6, tarjetaId: 'visa' });
  const [p] = cuotasPendientes([tv, g(1000, '2026-11-01')], '2026-11');
  assert.equal(p.mov.id, tv.id);
  assert.equal(p.pagadas, 1);
  assert.equal(p.restantes, 5);
  assert.equal(p.montoRestante, 250000);
  assert.equal(p.cuotaMonto, 50000);
  assert.deepEqual(cuotasPendientes([tv], '2027-04'), []);
  assert.deepEqual(cuotasPendientes([tv], '2026-10'), []);
});
