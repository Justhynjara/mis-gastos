# App de gastos personales: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una app web instalable (PWA) para anotar gastos desde el celular en segundos y ver en qué se va el dinero, con cuentas básicas mes a mes y saldo de tarjeta sin duplicar.

**Architecture:** HTML + CSS + JavaScript (módulos ES) sin frameworks ni build. La lógica de cálculo es pura (`js/logica.js`, `js/respaldo.js`) y se prueba con `node --test`. Los datos se guardan en IndexedDB (`js/db.js`). Cada pantalla es un módulo en `js/vistas/` que dibuja el contenido en `#app`. Un service worker cachea los archivos para que funcione sin internet.

**Tech Stack:** HTML, CSS y JS (ESM), IndexedDB, Web App Manifest, Service Worker, Node 24 (`node --test`) para las pruebas, y un servidor estático local para probar (`npx serve`).

**Spec:** `docs/diseno-app-gastos.md`

## Global Constraints
- Todo el texto visible, en español.
- Montos en enteros (pesos sin decimales). Moneda por defecto `CLP`, configurable.
- Sin dependencias en tiempo de ejecución; sin paso de build.
- Fechas como texto local `YYYY-MM-DD` (nunca `toISOString()` para obtener "hoy", porque cambia de día según la zona horaria).
- Categorías iniciales: Combustible, Supermercado, Comida, Transporte, Gym, Streaming, Suscripciones, Luz, Agua, Salud, Otros. Luz (`kWh`) y Agua (`m³`) son servicios.
- Medios de pago: `efectivo`, `debito`, `credito`.
- El pago de tarjeta (`tipo: 'pago_tarjeta'`) nunca cuenta como gasto.
- Anotar un gasto: monto + categoría + Guardar; el medio de pago recuerda el último usado.

## Modelo de datos (compartido por todas las tareas)
```js
// Movimiento
{ id: string, tipo: 'gasto'|'pago_tarjeta', monto: number /*entero > 0*/,
  categoriaId: string|null /*null en pago_tarjeta*/, medio: 'efectivo'|'debito'|'credito',
  fecha: 'YYYY-MM-DD', nota: string, consumo: number|null, fijoId: string|null }
// Categoria
{ id: string, nombre: string, icono: string, servicio: boolean, unidad: string|null }
// Fijo (gasto fijo mensual)
{ id: string, nombre: string, categoriaId: string, montoSugerido: number, medio: string }
// Ajustes (un solo registro, clave 'ajustes')
{ moneda: 'CLP', ultimoMedio: 'debito', ultimoRespaldo: string|null /*YYYY-MM-DD*/ }
```

## Review Focus
1. Montos inválidos ("", "0", "-5", "abc", "1.500"): no se guardan; "1.500" y "1500" son 1500.
2. Gasto anotado a las 23:30: queda con la fecha local de ese día, no del día siguiente.
3. Variación en luz/agua cuando no hay mes anterior o el mes anterior es 0: se muestra "—" en vez de `Infinity` o `NaN`.
4. Importar un archivo de respaldo inválido: muestra un error y **no** borra los datos actuales.
5. Borrar una categoría que tiene movimientos: no se permite, y se avisa cuántos movimientos la usan.

---

### Task 1: Proyecto base y lógica de montos/fechas

**Files:**
- Create: `package.json`, `.gitignore`, `js/logica.js`, `tests/logica.test.js`

**Interfaces:**
- Produces: `parseMonto(texto: string) -> number|null`, `formatMonto(n: number, moneda='CLP') -> string`, `hoyLocal(d = new Date()) -> 'YYYY-MM-DD'`, `mesDe(fecha: string) -> 'YYYY-MM'`, `mesAnterior(mes: string) -> 'YYYY-MM'`

- [ ] **Step 1:** `git init`; `package.json` con `"type": "module"` y `"scripts": { "test": "node --test tests/", "start": "npx serve -l 5173 ." }`; `.gitignore` con `node_modules`.
- [ ] **Step 2: Write failing tests** in `tests/logica.test.js`:
```js
assert.equal(parseMonto('1500'), 1500);
assert.equal(parseMonto('1.500'), 1500);
assert.equal(parseMonto('$ 25.000'), 25000);
for (const m of ['', '0', '-5', 'abc']) assert.equal(parseMonto(m), null);
assert.equal(formatMonto(412300), '$412.300');
assert.equal(hoyLocal(new Date(2026, 10, 26, 23, 30)), '2026-11-26');
assert.equal(mesDe('2026-11-26'), '2026-11');
assert.equal(mesAnterior('2026-01'), '2025-12');
```
- [ ] **Step 3:** Run `npm test` → FAIL (módulo no existe).
- [ ] **Step 4:** Implementar en `js/logica.js`. `parseMonto` quita todo lo que no sea dígito o `-`, y devuelve `null` si el resultado no es un entero > 0. `formatMonto` usa `Intl.NumberFormat('es-CL')` con el prefijo `$`. `hoyLocal` usa `getFullYear/getMonth/getDate`.
- [ ] **Step 5:** Run `npm test` → PASS.
- [ ] **Step 6:** Commit `feat: proyecto base y utilidades de montos y fechas`.

### Task 2: Cálculos del mes, tarjeta, servicios y fijos

**Files:**
- Modify: `js/logica.js`
- Test: `tests/logica.test.js`

**Interfaces:**
- Consumes: `mesDe`, `mesAnterior` (Task 1)
- Produces:
  - `totalMes(movs, mes) -> number`: suma solo `tipo === 'gasto'` del mes.
  - `totalesPorCategoria(movs, mes) -> Array<{categoriaId, total}>`, ordenado de mayor a menor.
  - `saldoTarjeta(movs) -> number`: suma de gastos con `medio === 'credito'` menos los `pago_tarjeta` (puede quedar negativo).
  - `historialServicio(movs, categoriaId, hastaMes, nMeses = 6) -> Array<{mes, monto, consumo, variacionPct}>`, ordenado del mes más antiguo al más reciente. Suma los montos y consumos del mes. `variacionPct` es `null` si el mes anterior falta o tiene monto 0; si no, se redondea a 1 decimal.
  - `fijosPendientes(fijos, movs, mes) -> Fijo[]`: los fijos sin un movimiento con su `fijoId` en ese mes.
  - `necesitaRespaldo(ultimoRespaldo: string|null, hoy: string, dias = 14) -> boolean`

- [ ] **Step 1: Write failing tests** con un set de movimientos de ejemplo:
  - `totalMes` ignora `pago_tarjeta` y los movimientos de otros meses.
  - `totalesPorCategoria` en un caso con Combustible 30000 y Gym 20000 → `[{categoriaId:'combustible', total:30000}, {categoriaId:'gym', total:20000}]`.
  - `saldoTarjeta`: con crédito 30000 + 10000 y un pago de 25000 → `15000`; si el pago es mayor que lo gastado → negativo.
  - `historialServicio`: luz con oct 20000 y nov 25000 → nov `variacionPct === 25`; mes sin anterior → `null`; anterior 0 → `null`; dos pagos de luz en nov se suman.
  - `fijosPendientes`: Gym pagado en nov (con `fijoId`) no aparece en nov, pero sí en dic.
  - `necesitaRespaldo(null, …) === true`; con 13 días → `false`; con 15 días → `true`.
- [ ] **Step 2:** Run `npm test` → FAIL.
- [ ] **Step 3:** Implementar las funciones.
- [ ] **Step 4:** Run `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: cálculos de mes, tarjeta, servicios y fijos`.

### Task 3: Respaldo (exportar/importar)

**Files:**
- Create: `js/respaldo.js`, `tests/respaldo.test.js`

**Interfaces:**
- Produces: `exportar({movimientos, categorias, fijos, ajustes}) -> string` (JSON con `version: 1` y `exportado: 'YYYY-MM-DD'`); `importar(texto: string) -> {movimientos, categorias, fijos, ajustes}`, que lanza `Error('Archivo de respaldo inválido')` si el JSON no parsea, si falta `version`, si alguno de los arreglos no es un arreglo, o si un movimiento no tiene `id`, `monto` entero > 0 o `fecha` con formato `YYYY-MM-DD`.

- [ ] **Step 1: Write failing tests:** que exportar y luego importar devuelva los mismos datos; que `importar('no json')`, `importar('{}')` y un movimiento con `monto: -1` lancen errores.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementar. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: exportar e importar respaldo`.

### Task 4: Almacenamiento IndexedDB y datos iniciales

**Files:**
- Create: `js/db.js`, `js/semilla.js`

**Interfaces:**
- Produces (todo async): `abrirDB()`, `listar(store) -> any[]`, `guardar(store, obj)`, `borrar(store, id)`, `leerAjustes() -> Ajustes`, `guardarAjustes(parcial)`, `reemplazarTodo(datos)` (una sola transacción sobre los 4 stores; si falla, no cambia nada). Stores: `movimientos`, `categorias`, `fijos`, `ajustes`. BD `gastos`, versión 1.
- `semilla.js` exporta `CATEGORIAS_INICIALES` (las 11 de Global Constraints, con ids en minúsculas y sin tildes, por ejemplo `'combustible'`; iconos ⛽ 🛒 🍔 🚌 🏋️ 📺 🔁 ⚡ 💧 💊 📦) y `sembrarSiVacio()`.
- `uid() -> string` con `crypto.randomUUID()`.

- [ ] **Step 1:** Implementar. Como IndexedDB no existe en Node, esta tarea se verifica en el navegador.
- [ ] **Step 2: Verify:** crear un `index.html` mínimo que llame `sembrarSiVacio()` y muestre `listar('categorias').length`. Levantar con `npm start` y abrir `http://localhost:5173`. Debe mostrar `11`, y seguir en `11` al recargar.
- [ ] **Step 3:** Commit `feat: almacenamiento IndexedDB con categorías iniciales`.

### Task 5: Pantalla Anotar + navegación

**Files:**
- Create: `index.html`, `styles.css`, `js/app.js`, `js/vistas/anotar.js`

**Interfaces:**
- Consumes: `db.js`, `logica.js`
- Produces: `js/app.js` con un enrutador por hash (`#anotar`, `#resumen`, `#cuentas`, `#tarjeta`, `#ajustes`) y una barra inferior de 5 pestañas. Cada vista exporta `async render(contenedor: HTMLElement)`.

- [ ] **Step 1:** Implementar la pantalla Anotar, primero para móvil (viewport ~375px):
  - El total del mes arriba.
  - El monto grande, con un teclado propio (`7 8 9 / 4 5 6 / 1 2 3 / 0 000 ⌫`), sin abrir el teclado del sistema.
  - Botones de categoría en una grilla con desplazamiento.
  - Medio de pago en un control segmentado, con `ajustes.ultimoMedio` preseleccionado.
  - Un enlace "más opciones" que muestra la fecha (por defecto `hoyLocal()`), la nota y el consumo (solo en categorías de servicio, con su unidad).
  - Guardar se desactiva mientras `parseMonto` sea `null` o no haya categoría. Al guardar: limpia el monto, actualiza el total y muestra un aviso breve "Guardado".
  - Debajo, los fijos pendientes del mes. Al tocar uno se precarga su monto, categoría, medio y `fijoId`; el monto se puede ajustar antes de guardar.
- [ ] **Step 2: Verify** en el navegador, con el viewport móvil (375×812): anotar 25.000 en Combustible con crédito → aparece "Guardado", el total sube 25.000 y el medio queda en crédito al recargar. Con el monto vacío, Guardar está desactivado.
- [ ] **Step 3:** Commit `feat: pantalla para anotar gastos`.

### Task 6: Resumen del mes

**Files:**
- Create: `js/vistas/resumen.js`, `js/grafico.js`

**Interfaces:**
- Produces: en `js/grafico.js`, `barras(datos: Array<{etiqueta, valor}>, opciones) -> SVGElement` y `lineas(datos: Array<{etiqueta, valor}>) -> SVGElement`, en SVG simple y legible en tema claro.

- [ ] **Step 1:** Implementar la vista: selector de mes (‹ noviembre 2026 ›), el total, barras horizontales por categoría (`totalesPorCategoria`) y la lista de movimientos del mes, del más nuevo al más antiguo. Al tocar un movimiento se puede editar (monto, categoría, medio, fecha, nota) o borrar (con confirmación).
- [ ] **Step 2: Verify:** los gastos de la Task 5 aparecen. Al editar el monto se actualizan el total y las barras. Al ir al mes anterior se ve vacío o con sus datos.
- [ ] **Step 3:** Commit `feat: resumen del mes por categoría`.

### Task 7: Cuentas básicas y Tarjeta

**Files:**
- Create: `js/vistas/cuentas.js`, `js/vistas/tarjeta.js`

- [ ] **Step 1:** Cuentas: por cada categoría con `servicio: true`, una tarjeta con el monto del mes actual, la variación vs. el mes anterior (▲ en rojo / ▼ en verde / "—" si `variacionPct` es `null`), un gráfico de líneas de 6 meses (`historialServicio`), y el consumo con su unidad si existe.
- [ ] **Step 2:** Tarjeta: el `saldoTarjeta` (si es negativo, "a favor"), la lista de gastos con crédito del mes, y un formulario "Registrar pago de tarjeta" (monto + fecha) que guarda `{tipo:'pago_tarjeta', categoriaId:null, medio:'debito'}`.
- [ ] **Step 3: Verify:** anotar luz 20.000 en octubre (fecha en "más opciones") y 25.000 en noviembre → Cuentas muestra ▲ 25%. Con agua solo en noviembre → "—". Pagar 25.000 de tarjeta → el saldo baja y el total del mes en Resumen **no** cambia.
- [ ] **Step 4:** Commit `feat: cuentas básicas y tarjeta de crédito`.

### Task 8: Ajustes y respaldo

**Files:**
- Create: `js/vistas/ajustes.js`

- [ ] **Step 1:** Implementar:
  - Categorías: crear, renombrar, cambiar el icono, marcar como servicio con su unidad, y borrar. Borrar una categoría con movimientos se bloquea con el mensaje "No se puede borrar: N movimientos usan esta categoría".
  - Gastos fijos: crear, editar y borrar.
  - Moneda.
  - **Exportar**: descarga `gastos-respaldo-YYYY-MM-DD.json` y guarda `ultimoRespaldo`.
  - **Importar**: elegir un archivo, `importar()`, confirmar ("Esto reemplaza todos tus datos actuales"), y `reemplazarTodo()`. Si hay error, muestra el mensaje y no toca los datos.
  - En `app.js`, si `necesitaRespaldo(...)`, mostrar un aviso discreto en Anotar: "Hace tiempo que no respaldas tus datos" con un enlace a Ajustes.
- [ ] **Step 2: Verify:** exportar → borrar los datos del sitio en las herramientas del navegador → importar → los datos vuelven. Importar un `.json` inválido → aparece el error y los datos siguen. Borrar "Combustible" con gastos → se bloquea.
- [ ] **Step 3:** Commit `feat: ajustes, gastos fijos y respaldo`.

### Task 9: Instalable y sin internet (PWA)

**Files:**
- Create: `manifest.webmanifest`, `sw.js`, `icons/icono.svg`, `icons/icono-192.png`, `icons/icono-512.png`
- Modify: `index.html` (link al manifest, `theme-color`, registro del SW)

- [ ] **Step 1:** El manifest lleva `name: "Mis Gastos"`, `short_name: "Gastos"`, `display: "standalone"`, `start_url: "./"`, `lang: "es"`. El service worker usa la estrategia cache-first, con una lista de archivos y una versión `gastos-v1` (al cambiar la versión se borran los caches viejos).
- [ ] **Step 2: Verify:** en DevTools → Application, el manifest es válido sin errores y el SW está activo. En modo "Offline", recargar → la app carga y se puede anotar un gasto.
- [ ] **Step 3:** Run `npm test` → todo PASS. Commit `feat: app instalable y funcionamiento sin internet`.

Publicación (GitHub Pages u otra) queda fuera de este plan; se decide al final con el usuario.
