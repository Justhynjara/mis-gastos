# App de gastos personales: diseño

Fecha: 2026-11-26

## Para qué es
Una app personal, de una sola persona, para saber en qué se va el dinero. Se usa **desde el celular, en el momento de pagar**, así que anotar un gasto tiene que tomar pocos segundos. Con el tiempo debe mostrar en qué categorías se gasta y cómo evolucionan las cuentas básicas (luz, agua) de un mes a otro.

## Objetivos
- Anotar un gasto en menos de ~5 segundos: monto, categoría, medio de pago, y listo (fecha = hoy por defecto, nota opcional).
- Ver el gasto del mes agrupado por categoría (combustible, gym, streaming, suscripciones como Claude, supermercado, etc.).
- **Cuentas básicas (luz, agua):** registrar cada mes el monto y, opcionalmente, el consumo (kWh, m³), y ver si sube o baja comparado con los meses anteriores (gráfico + % vs. mes anterior).
- **Gastos fijos mensuales** (gym, streaming, Claude, luz, agua): aparecen como "pendientes este mes" y se marcan como pagados con un toque (se puede ajustar el monto).
- **Tarjeta de crédito sin duplicar:** cada gasto lleva su medio de pago (efectivo / débito / tarjeta de crédito). Lo pagado con tarjeta cuenta en su categoría y suma al "saldo de tarjeta". El *pago de la tarjeta* se registra aparte: baja el saldo y **no** cuenta como gasto.
- Funciona sin internet y se instala en la pantalla de inicio del celular.

## Fuera de alcance (por ahora)
- Sincronizar con la nube, iniciar sesión, usarla en varios dispositivos (eso sería la opción B, más adelante).
- Conectarse al banco o importar estados de cuenta.
- Varios usuarios, presupuestos compartidos, ingresos o inversiones.

## Lo que haría que fracase aunque "funcione"
- Que anotar sea lento o requiera muchos toques (dejaría de usarse).
- Que los pagos de tarjeta se cuenten dos veces.
- Que se pierdan los datos sin aviso.

## Restricciones
- Uso personal, gratis, sin servidores propios.
- Los datos viven en el celular (almacenamiento del navegador).

## Enfoques considerados
- **A. App web instalable con datos locales**: **elegida.** Es simple, gratis y funciona sin internet. Riesgo: los datos se pierden si se borra el navegador o se cambia de teléfono → se mitiga con exportar/importar una copia de seguridad.
- B. App web + base de datos en la nube con inicio de sesión: tiene respaldo y funciona en varios dispositivos, pero es más compleja. Queda como mejora futura, y el diseño permite migrar a ella.
- C. Formulario de Google + Sheets: descartada porque anotar es lento y los gráficos entre meses quedan toscos.

## Pantallas
1. **Inicio / anotar**: teclado numérico grande para el monto, fila de categorías como botones, selector de medio de pago (recuerda el último usado), botón Guardar. Debajo: total del mes y lista de fijos pendientes.
2. **Resumen del mes**: total, gráfico por categoría, lista de movimientos (editar o borrar), y selector de mes.
3. **Cuentas básicas**: por cada servicio (luz, agua…), el historial de montos y consumo con un gráfico de los últimos meses y la variación vs. el mes anterior.
4. **Tarjeta**: saldo actual, gastos con tarjeta del período, registrar pago.
5. **Ajustes**: editar categorías y gastos fijos, moneda, exportar/importar copia de seguridad, y un recordatorio de respaldo si pasó mucho tiempo desde el último.

```
┌──────────────────────┐
│  Noviembre: $412.300 │
│                      │
│      $ 25.000        │
│  [7][8][9]           │
│  [4][5][6]           │
│  [1][2][3]           │
│  [0][000][⌫]         │
│ ⛽ 🛒 🍔 🏋 📺 ⚡ …  │
│ (Efectivo)(Débito)(TC)│
│     [  Guardar  ]    │
│ Pendientes: Gym, Luz │
└──────────────────────┘
```

## Decisiones que tomé yo (se pueden cambiar)
- Tecnología: HTML + CSS + JavaScript sin frameworks, con datos en IndexedDB, y un manifest + service worker para instalarla y usarla sin internet.
- Moneda: pesos sin decimales por defecto, configurable.
- Categorías iniciales: Combustible, Supermercado, Comida, Transporte, Gym, Streaming, Suscripciones, Luz, Agua, Salud, Otros (todas editables).
- Copia de seguridad: archivo JSON descargable / importable.
- Saldo de tarjeta: un solo saldo acumulado (sin manejar cuotas ni fechas de corte en esta versión).

## Pendiente de decidir
- **Dónde se publica**: para instalarla en el celular necesita estar en una dirección https. Lo más simple es GitHub Pages (gratis, requiere una cuenta de GitHub). Se decide al momento de publicar; mientras tanto se puede probar en el computador.
