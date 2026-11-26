// Almacenamiento local en IndexedDB.
const NOMBRE = 'gastos';
const VERSION = 1;
export const STORES = ['movimientos', 'categorias', 'fijos', 'ajustes'];
const AJUSTES_DEFECTO = { moneda: 'CLP', ultimoMedio: 'debito', ultimoRespaldo: null };

let conexion = null;

const promesa = (req) => new Promise((ok, mal) => {
  req.onsuccess = () => ok(req.result);
  req.onerror = () => mal(req.error);
});

const fin = (tx) => new Promise((ok, mal) => {
  tx.oncomplete = () => ok();
  tx.onerror = () => mal(tx.error);
  tx.onabort = () => mal(tx.error ?? new Error('Transacción cancelada'));
});

export function abrirDB() {
  if (conexion) return conexion;
  const req = indexedDB.open(NOMBRE, VERSION);
  req.onupgradeneeded = () => {
    const db = req.result;
    for (const s of ['movimientos', 'categorias', 'fijos']) {
      if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
    }
    if (!db.objectStoreNames.contains('ajustes')) db.createObjectStore('ajustes');
  };
  conexion = promesa(req);
  return conexion;
}

export function uid() {
  return crypto.randomUUID();
}

export async function listar(store) {
  const db = await abrirDB();
  const todos = await promesa(db.transaction(store).objectStore(store).getAll());
  if (store === 'categorias') todos.sort((a, b) => (a.orden ?? 999) - (b.orden ?? 999));
  if (store === 'movimientos') todos.sort((a, b) => b.fecha.localeCompare(a.fecha));
  return todos;
}

export async function guardar(store, obj) {
  const db = await abrirDB();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).put(obj);
  return fin(tx);
}

export async function borrar(store, id) {
  const db = await abrirDB();
  const tx = db.transaction(store, 'readwrite');
  tx.objectStore(store).delete(id);
  return fin(tx);
}

export async function leerAjustes() {
  const db = await abrirDB();
  const guardados = await promesa(db.transaction('ajustes').objectStore('ajustes').get('ajustes'));
  return { ...AJUSTES_DEFECTO, ...guardados };
}

export async function guardarAjustes(parcial) {
  const actuales = await leerAjustes();
  const db = await abrirDB();
  const tx = db.transaction('ajustes', 'readwrite');
  tx.objectStore('ajustes').put({ ...actuales, ...parcial }, 'ajustes');
  return fin(tx);
}

/** Reemplaza todos los datos en una sola transacción: si algo falla, no cambia nada. */
export async function reemplazarTodo({ movimientos, categorias, fijos, ajustes }) {
  const db = await abrirDB();
  const tx = db.transaction(STORES, 'readwrite');
  for (const s of STORES) tx.objectStore(s).clear();
  for (const m of movimientos) tx.objectStore('movimientos').put(m);
  for (const c of categorias) tx.objectStore('categorias').put(c);
  for (const f of fijos) tx.objectStore('fijos').put(f);
  tx.objectStore('ajustes').put({ ...AJUSTES_DEFECTO, ...ajustes }, 'ajustes');
  return fin(tx);
}
