// Copia de seguridad: convierte todos los datos a JSON y de vuelta, validando antes de aceptar.
import { hoyLocal } from './logica.js';

const VERSION = 1;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Datos de la app → texto JSON para descargar. */
export function exportar({ movimientos, categorias, fijos, ajustes }) {
  return JSON.stringify({ version: VERSION, exportado: hoyLocal(),
    movimientos, categorias, fijos, ajustes }, null, 2);
}

function invalido() {
  return new Error('Archivo de respaldo inválido');
}

function movimientoValido(m) {
  return m && typeof m === 'object' && typeof m.id === 'string' && m.id !== ''
    && Number.isSafeInteger(m.monto) && m.monto > 0
    && typeof m.fecha === 'string' && FECHA.test(m.fecha);
}

/** Texto JSON → datos de la app. Lanza un error si el archivo no es un respaldo válido. */
export function importar(texto) {
  let json;
  try { json = JSON.parse(texto); } catch { throw invalido(); }
  if (!json || typeof json !== 'object' || typeof json.version !== 'number') throw invalido();
  const { movimientos, categorias, fijos, ajustes } = json;
  if (![movimientos, categorias, fijos].every(Array.isArray)) throw invalido();
  if (!movimientos.every(movimientoValido)) throw invalido();
  if (!categorias.every((c) => c && typeof c.id === 'string')) throw invalido();
  if (!fijos.every((f) => f && typeof f.id === 'string')) throw invalido();
  if (!ajustes || typeof ajustes !== 'object') throw invalido();
  return { movimientos, categorias, fijos, ajustes };
}
