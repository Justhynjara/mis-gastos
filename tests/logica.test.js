import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMonto, formatMonto, hoyLocal, mesDe, mesAnterior } from '../js/logica.js';

test('parseMonto acepta formatos con puntos y símbolo', () => {
  assert.equal(parseMonto('1500'), 1500);
  assert.equal(parseMonto('1.500'), 1500);
  assert.equal(parseMonto('$ 25.000'), 25000);
});

test('parseMonto rechaza montos inválidos', () => {
  for (const m of ['', '0', '-5', 'abc']) assert.equal(parseMonto(m), null, m);
});

test('formatMonto usa separador de miles chileno', () => {
  assert.equal(formatMonto(412300), '$412.300');
});

test('hoyLocal usa la fecha local aunque sea tarde', () => {
  assert.equal(hoyLocal(new Date(2026, 10, 26, 23, 30)), '2026-11-26');
});

test('mesDe y mesAnterior', () => {
  assert.equal(mesDe('2026-11-26'), '2026-11');
  assert.equal(mesAnterior('2026-01'), '2025-12');
  assert.equal(mesAnterior('2026-11'), '2026-10');
});
