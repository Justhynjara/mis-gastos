import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportar, importar } from '../js/respaldo.js';

const datos = {
  movimientos: [{ id: 'a', tipo: 'gasto', monto: 1500, categoriaId: 'comida', medio: 'debito',
    fecha: '2026-11-26', nota: '', consumo: null, fijoId: null }],
  categorias: [{ id: 'comida', nombre: 'Comida', icono: '🍔', servicio: false, unidad: null }],
  fijos: [],
  ajustes: { moneda: 'CLP', ultimoMedio: 'debito', ultimoRespaldo: null },
};

test('exportar e importar conservan los datos', () => {
  const texto = exportar(datos);
  const json = JSON.parse(texto);
  assert.equal(json.version, 1);
  assert.match(json.exportado, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(importar(texto), datos);
});

test('importar rechaza archivos inválidos', () => {
  const malo = (obj) => JSON.stringify({ version: 1, ...datos, ...obj });
  for (const t of ['no json', '{}', 'null', malo({ fijos: 'x' }),
    malo({ movimientos: [{ ...datos.movimientos[0], monto: -1 }] }),
    malo({ movimientos: [{ ...datos.movimientos[0], fecha: '26/11/2026' }] }),
    malo({ movimientos: [{ ...datos.movimientos[0], id: undefined }] })]) {
    assert.throws(() => importar(t), /Archivo de respaldo inválido/, t);
  }
});
