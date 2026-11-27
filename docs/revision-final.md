# Final review: app de gastos (c21848a..a4f73a0)

Reviewer read every source file (js/, js/vistas/, sw.js, index.html, manifest, servidor.js, tests) in full, plus the spec, the plan and the ledger. `npm test` re-run: 14/14 pass. The review was done in one pass over the current files rather than commit by commit. The diff is only additions.

## Strengths

- The calculation logic is pure, small and tested (`js/logica.js`, `tests/calculos.test.js`). The plan's test cases are all there, plus useful extras: rounding to one decimal, summing two bills in one month, a negative card balance.
- **No double counting of card payments.** `pago_tarjeta` is excluded wherever totals are computed: `gastosDelMes` (logica.js:58) feeds `totalMes` and `totalesPorCategoria`, `historialServicio` filters `tipo !== 'gasto'` (logica.js:89), and `saldoTarjeta` is the only place payments count (logica.js:79-80). The Resumen list shows payments labelled "no cuenta como gasto" (resumen.js:40). The edit dialog keeps `tipo` and hides category and payment method for payments (ui.js:61-64, 79-81).
- User-typed text is escaped everywhere it goes through `innerHTML`: names, notes, icons, units and ids all go through `esc()`. `confirmar()` escapes its text (ui.js:43), and the unit label uses `textContent` (anotar.js:58).
- The import order is right. It parses and validates first (ajustes.js:63-69), then asks for confirmation with the number of movements, and only then calls `reemplazarTodo`, which does everything in one transaction across the 4 stores (db.js:75-84).
- `hoyLocal` uses local getters, and the 23:30 case is tested (tests/logica.test.js:19-21).
- `servidor.js` has a path-traversal guard. The shared UI helpers in `ui.js` avoid a circular import, as the ledger notes.

## Review Focus checks

| # | Focus | Result |
|---|---|---|
| 1 | Invalid amounts | **Pass.** `parseMonto` returns null for "", "0", "-5" and "abc", and reads "1.500" as 1500 (tested). Guardar is disabled while the amount is null (anotar.js:59). The edit dialog and the card payment form reject null. See Minor M1 for decimal input. |
| 2 | Expense saved at 23:30 | **Function passes, screen fails.** `hoyLocal` is correct, but the Anotar screen reads "today" once, when it renders, and keeps it. See Important I1. |
| 3 | Variation with no previous month or a previous month of 0 | **Pass.** `variacionPct` is null in both cases (logica.js:102-104) and is shown as "—" (cuentas.js:11). It can never be Infinity or NaN. A current month of 0 shows "sin registrar", following the ledger ruling. See M8. |
| 4 | Importing an invalid backup | **Pass.** It shows "Archivo de respaldo inválido. Tus datos actuales no se modificaron." and touches nothing. A write failure aborts the transaction. Validation has gaps (M3, M4) and there is a theoretical auto-commit path (M5). |
| 5 | Deleting a category that has movements | **Pass, with a deviation.** Deletion is blocked and the message counts movements **plus fixed expenses** together (ajustes.js:142-146). The deviation is sensible because it avoids orphaned fixed expenses, but the wording differs from the plan. See M11. |

## Issues

### Critical

None.

### Important

**I1. "Today" goes stale if the app stays open past midnight: expenses get yesterday's date, or last month's.**
- File: js/vistas/anotar.js:10-11, 32, 119, 126
- What's wrong: `hoy` and `mes` are computed once in `render()`. The date field starts as `hoy`, and line 126 resets it to the same stale `hoy` after each save. Nothing renders the screen again unless the URL hash changes.
- Failure scenario: an installed PWA on a phone is usually resumed from the background, not reloaded. The user opens the app at 21:00 on Oct 31, then at 09:00 on Nov 1 resumes it and records 25.000 of fuel. "Más opciones" is collapsed, so the date is not visible. The expense is saved as `2026-10-31` and counts toward October. The header still says "Gastado en octubre", the November pending fixed expenses don't show, and the November total is too low. This is exactly the wrong-day problem that Review Focus 2 is meant to prevent, coming in through a different path.
- Fix: track whether the user changed the date (an `input` listener on `#fecha` setting `fechaTocada = true`). On save, use `fechaTocada ? $('#fecha').value : hoyLocal()`. Also re-render the current view on `visibilitychange` when `hoyLocal()` differs from the date of the last render (in app.js, so Resumen and Tarjeta get it too).

**I2. Physical-keyboard digits are entered N times after visiting Anotar N times.**
- File: js/vistas/anotar.js:107-111 (with js/app.js:20-21)
- What's wrong: `render(cont)` attaches a `keydown` listener to `cont`, which is the persistent `#app` element. `mostrar()` reuses the same element on every navigation, so every visit to Anotar adds one more listener, and they are never removed. Each listener runs `cont.querySelector('[data-tecla="5"]').click()` on the **current** keypad.
- Failure scenario: on a computer, go Anotar → Mes → Anotar → Mes → Anotar and press "5". The amount shows 555 and three digits are added per key press. Typing "5000" gives a very large number that is easy to save by mistake. On other views, Backspace throws `TypeError: Cannot read properties of null` (line 110, the `.click()` call has no `?.`).
- Fix: attach the listener to an element that is recreated on each render (for example a wrapper `div` inside the template), or keep a module-level handler and remove it before adding it again. Also use `?.click()` on line 110.

**I3. The cache-first service worker can leave users stuck on an old version, or a mix of versions.**
- File: sw.js:2, 11, 20-23
- What's wrong:
  1. Every request is served from cache with no revalidation. A new version reaches users only if someone remembers to change `VERSION` by hand. If a deploy forgets, installed users keep the old app indefinitely, with no sign anything is wrong. The ledger ruling admits this problem in development, and it applies equally in production.
  2. `c.addAll(ARCHIVOS)` uses the default fetch cache mode, so the browser's HTTP cache can fill it. GitHub Pages, the likely host, sends `Cache-Control: max-age=600`. After a deploy with a new version, the new SW can store stale `app.js` or views alongside new files, and keep that mix until the next version change.
  3. `skipWaiting()` plus `clients.claim()` with lazy-loaded views (app.js:5-9): in an open session, a newly activated SW serves the next `import('./vistas/x.js')` from the new cache, while `db.js`, `logica.js` and `ui.js` stay as the old copies already loaded in memory. If the new view imports an export that doesn't exist yet, the import fails. `mostrar()` has no `catch`, so the tab silently does nothing.
- Fix: precache with `c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: 'reload' })))`. For updates, either use stale-while-revalidate for same-origin GETs, or keep cache-first and drop `skipWaiting()`, so the new version takes over on the next launch and can show a "Nueva versión, toca para actualizar" banner. Add a release checklist step, or a check in `npm test` that fails when files changed but `VERSION` did not, so the version bump can't be forgotten. Wrap `mostrar()` in try/catch and reload when a module fails to load.

**I4. Persistent storage is never requested, so the browser may evict all data.**
- File: js/app.js:24-36 (the call is missing)
- What's wrong: the data lives only in IndexedDB, and the spec names "que se pierdan los datos sin aviso" as a way the project fails. Without `navigator.storage.persist()`, the origin's storage is best-effort. Chrome can evict it under storage pressure, and Safari, before the app is added to the home screen, deletes script-written storage after 7 days without use. The backup reminder only helps if a backup was made.
- Failure scenario: a phone low on space evicts the site's data. The next launch runs `sembrarSiVacio()`, which silently seeds 11 categories, and every movement is gone with no warning.
- Fix: in `iniciar()`, `navigator.storage?.persist?.()`. Optionally show in Ajustes whether storage is persistent (`navigator.storage.persisted()`). Optionally store a "had data" marker in `localStorage` and warn if IndexedDB comes back empty while the marker exists.

### Minor

**M1. Decimals are read silently as thousands in free-text amount fields.** logica.js:5. In the edit dialog (ui.js:60), the card payment form (tarjeta.js:24) and the fixed expense form (ajustes.js:90), "12,5" becomes 125 and "1.234,50" becomes 123450. The Anotar keypad can't produce this. Fix: reject input with a `,`, or with `.` followed by something other than exactly 3 digits (`/^\d{1,3}(\.\d{3})*$|^\d+$/` after removing `$` and spaces).

**M2. The currency setting has no effect.** logica.js:13-19. `moneda` is only used as a cache key, and the output is always `$` with es-CL format, so setting `USD` in Ajustes (ajustes.js:157-161) changes nothing visible. The plan specified "es-CL con el prefijo $", so this is a plan problem rather than an implementation mistake. Fix: use `Intl.NumberFormat('es-CL', { style: 'currency', currency: moneda, maximumFractionDigits: 0 })`, or remove the setting.

**M3. Imported fields that are not validated reach `innerHTML` without escaping, which allows XSS.** Text the user types is always escaped, but these fields are not, and `importar` doesn't check them:
- `nombreMedio(m.medio)` at resumen.js:40 and `nombreMedio(f.medio)` at ajustes.js:28. `nombreMedio` returns the raw id when it doesn't recognise it.
- `mov.consumo` at ui.js:64.
- `fijo.montoSugerido` at ajustes.js:90.

A crafted backup file, for example one with `"medio":"<img src=x onerror=…>"`, would run script and could read all the financial data. The risk is low because the person has to import a file someone else made. Fix: `esc()` on those four interpolations, plus the validation in M4.

**M4. Import validation is too loose.** respaldo.js:17-33. It doesn't check `tipo` (must be `gasto` or `pago_tarjeta`), `medio`, `consumo` (number or null), or the category's `nombre` and `servicio`. A movement with `tipo: "Gasto"` is silently left out of every total. A category with `servicio: true` and no `nombre` crashes the Cuentas screen at cuentas.js:47 (`s.nombre.toLowerCase()`). `version` accepts any number. Fix: validate those fields and require `version === 1`.

**M5. `reemplazarTodo` can commit the `clear()` calls if a `put()` throws synchronously.** db.js:77-83. If a `put` throws a `DataError` (an invalid key) before `fin(tx)` is attached, the exception leaves the function, nothing aborts the transaction, and the queued `clear()` requests commit. That empties the database. The current validation (string ids) makes this unreachable today, but it is the one data-loss path in import. Fix: wrap the loop in `try { … } catch (e) { tx.abort(); throw e; }`.

**M6. Movements from the same day appear in random order.** db.js:42. The list is sorted only by `fecha`, so within a day the order follows the random UUIDs. Today's expenses don't appear newest first, as the plan requires for Resumen. Fix: add a `creado: Date.now()` field and sort by `fecha` and then `creado`.

**M7. The export marks the backup as done before knowing the file was saved.** ajustes.js:47-54. `ultimoRespaldo` is saved right after `a.click()`. In an iOS standalone PWA, downloading a blob through `a.download` is unreliable. If nothing is saved, the reminder is still silenced for 14 days. The blob URL is also revoked after 1 s. Fix: on iOS or in standalone mode, prefer `navigator.share({ files: [...] })`, and revoke the URL later. This wasn't verified on a real phone, so treat it as a verification gap.

**M8. Cuentas hides last month's comparison until this month's bill is recorded.** cuentas.js:30-39. The card only shows the current month, so for most of the month it reads "— sin registrar" even when the two most recent bills could be compared. Fix: when the current month is 0, show the last month with data and its variation, for example "octubre: ▲ 25%".

**M9. Silent failures.** app.js:19-21: `mostrar()` has no error handling, so a failed module import or IndexedDB error leaves the previous screen in place with no message. anotar.js:121-122: if `guardar` rejects, for example on a quota error, the button stays disabled and no error is shown. Fix: wrap both in try/catch and `avisar('No se pudo guardar')`.

**M10. A failed open is cached forever.** db.js:21, 30. `abrirDB` keeps a rejected promise, so a temporary open failure stays until the page reloads. There are also no `onblocked` or `onversionchange` handlers, which version 2 of the schema will need. Fix: clear `conexion` on rejection and add `db.onversionchange = () => db.close()`.

**M11. The category-delete message differs from the plan.** ajustes.js:145. It says "N movimientos o gastos fijos usan…". Counting fixed expenses is better than the plan, but the combined number is unclear. Fix: report the two counts separately ("3 movimientos y 1 gasto fijo"), and note this deviation in the ledger.

## Recommendations

- Add a check for I2 (render Anotar twice, press one key, and assert a single digit) and a manual step for I1 to the browser verification list.
- Before publishing, decide the service worker update policy from I3. It is the part hardest to fix afterwards, because users already running a cache-first SW only get a fix once the new `sw.js` is picked up.
- Fix I4 together with the I3 changes. Both are small.

## Declined to judge

- Publishing and hosting (GitHub Pages): the plan defers this.
- Card instalments and billing dates: out of scope in the spec.
- Sync across devices or to the cloud: out of scope in the spec (option B).
- Visual design and CSS details beyond what affects behavior: the UI was verified by hand at 375x812 and I did not re-check it.
- PNG icon contents and how they were generated: binary files, not reviewed.
- `formatMonto` output for imported non-numeric `montoSugerido` (prints "$NaN"): covered by M4.
- "Debes en la tarjeta $0" when the balance is exactly 0: cosmetic wording.
- Lost updates between concurrent `guardarAjustes` calls (read and write in separate transactions): not reachable through the UI.

## Assessment

**Ready to merge: With fixes.** The core money logic is correct and tested, and card payments are never counted twice. All 5 Review Focus items hold at the logic level. I1 (stale date after midnight) undermines Focus 2 in real phone use. I2 is a deterministic input bug on computers. I3 and I4 decide whether users get updates and keep their data. All four are small, contained fixes.
