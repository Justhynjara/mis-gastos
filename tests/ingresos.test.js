import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totalIngresos, balanceMes, sueldoPendiente, estadoPresupuestos, totalMes, saldoTarjeta,
  totalesPorCategoria } from '../js/logica.js';

let n = 0;
const g = (monto, categoriaId, fecha, extra = {}) => ({ id: 'g' + (++n), tipo: 'gasto', monto, categoriaId,
  medio: 'debito', fecha, nota: '', consumo: null, fijoId: null, ...extra });
const ing = (monto, fecha, origen = 'extra', medio = 'transferencia') => ({ id: 'i' + (++n), tipo: 'ingreso',
  monto, categoriaId: null, medio, origen, fecha, nota: '', consumo: null, fijoId: null });

test('los ingresos no cuentan como gasto ni tocan la tarjeta', () => {
  const movs = [g(10000, 'comida', '2026-11-03'), ing(800000, '2026-11-01', 'sueldo'), ing(50000, '2026-11-15', 'extra', 'efectivo')];
  assert.equal(totalMes(movs, '2026-11'), 10000);
  assert.equal(saldoTarjeta(movs), 0);
  assert.deepEqual(totalesPorCategoria(movs, '2026-11'), [{ categoriaId: 'comida', total: 10000 }]);
});

test('totalIngresos separa sueldo y extras del mes', () => {
  const movs = [ing(800000, '2026-11-01', 'sueldo'), ing(50000, '2026-11-15', 'extra', 'efectivo'),
    ing(30000, '2026-11-20'), ing(999, '2026-10-30', 'sueldo')];
  assert.deepEqual(totalIngresos(movs, '2026-11'), { total: 880000, sueldo: 800000, extras: 80000 });
});

test('balanceMes: ingresos menos gastos y porcentaje ahorrado', () => {
  const movs = [ing(1000000, '2026-11-01', 'sueldo'), g(250000, 'comida', '2026-11-05')];
  assert.deepEqual(balanceMes(movs, '2026-11'), { ingresos: 1000000, gastos: 250000, balance: 750000, ahorroPct: 75 });
  assert.equal(balanceMes([g(5000, 'comida', '2026-11-05')], '2026-11').ahorroPct, null);
});

test('sueldoPendiente: solo si está configurado y no se registró este mes', () => {
  const sueldo = { monto: 800000, dia: 30 };
  assert.deepEqual(sueldoPendiente(sueldo, [], '2026-11'), { monto: 800000, fecha: '2026-11-30' });
  assert.equal(sueldoPendiente(sueldo, [ing(810000, '2026-11-29', 'sueldo')], '2026-11'), null);
  assert.equal(sueldoPendiente(null, [], '2026-11'), null);
  assert.equal(sueldoPendiente({ monto: 0, dia: 5 }, [], '2026-11'), null);
  // el día se ajusta al largo del mes
  assert.equal(sueldoPendiente({ monto: 1, dia: 31 }, [], '2026-02').fecha, '2026-02-28');
});

test('estadoPresupuestos compara lo gastado con el presupuesto de cada categoría', () => {
  const categorias = [{ id: 'comida', presupuesto: 100000 }, { id: 'gym', presupuesto: 20000 },
    { id: 'otros', presupuesto: null }];
  const movs = [g(80000, 'comida', '2026-11-03'), g(25000, 'gym', '2026-11-04'), g(5000, 'otros', '2026-11-04')];
  assert.deepEqual(estadoPresupuestos(movs, categorias, '2026-11'), [
    { categoriaId: 'comida', presupuesto: 100000, gastado: 80000, restante: 20000, pct: 80, excedido: false },
    { categoriaId: 'gym', presupuesto: 20000, gastado: 25000, restante: -5000, pct: 125, excedido: true },
  ]);
});
