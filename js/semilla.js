// Categorías con las que parte la app (todas editables en Ajustes).
import { listar, guardar } from './db.js';

let orden = 0;
const c = (id, nombre, icono, unidad = null) =>
  ({ id, nombre, icono, servicio: unidad !== null, unidad, orden: orden++ });

export const CATEGORIAS_INICIALES = [
  c('combustible', 'Combustible', '⛽'),
  c('supermercado', 'Supermercado', '🛒'),
  c('comida', 'Comida', '🍔'),
  c('transporte', 'Transporte', '🚌'),
  c('gym', 'Gym', '🏋️'),
  c('streaming', 'Streaming', '📺'),
  c('suscripciones', 'Suscripciones', '🔁'),
  c('luz', 'Luz', '⚡', 'kWh'),
  c('agua', 'Agua', '💧', 'm³'),
  c('salud', 'Salud', '💊'),
  c('otros', 'Otros', '📦'),
];

export async function sembrarSiVacio() {
  if ((await listar('categorias')).length > 0) return;
  for (const cat of CATEGORIAS_INICIALES) await guardar('categorias', cat);
}
