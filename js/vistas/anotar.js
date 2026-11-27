// Pantalla principal: anotar un gasto en pocos toques.
import { listar, guardar, leerAjustes, guardarAjustes, uid } from '../db.js';
import { parseMonto, formatMonto, hoyLocal, mesDe, totalMes, fijosPendientes,
  necesitaRespaldo, nombreMes, saldoTarjeta, gastoPorDia, mesAnterior, expandirCuotas, balanceMes,
  sueldoPendiente, estadoPresupuestos } from '../logica.js';
import { avisar, esc, MEDIOS, estiloCat, tarjetasDe, formularioIngreso } from '../ui.js';

let tecladoFisico = null;

export async function render(cont) {
  const [movs, categorias, fijos, ajustes] = await Promise.all([
    listar('movimientos'), listar('categorias'), listar('fijos'), leerAjustes()]);
  const hoy = hoyLocal();
  const mes = mesDe(hoy);

  const tarjetas = tarjetasDe(ajustes);
  const tarjetaInicial = tarjetas.some((t) => t.id === ajustes.ultimaTarjeta) ? ajustes.ultimaTarjeta : tarjetas[0].id;
  const estado = { digitos: '', categoriaId: null, medio: ajustes.ultimoMedio, fijoId: null,
    tarjetaId: tarjetaInicial, cuotas: 1 };
  const movsV = () => expandirCuotas(movs);

  cont.innerHTML = `
    <header class="saludo"><b>${saludo()}</b><span>${fechaLarga()}</span></header>
    <section class="hero" aria-label="Resumen del mes">
      <div class="hero-cab"><span>Gastado en ${nombreMes(mes, false)}</span><button class="mas-ingreso" id="mas-ingreso">＋ Ingreso</button></div>
      <div class="hero-fila"><div class="hero-total" id="total"></div><div class="hero-barras" id="barras" aria-hidden="true"></div></div>
      <div class="hero-pie"><span id="tarjeta-mini"></span>${Number(hoy.slice(8)) <= 7 && totalMes(movs, mesAnterior(mes)) > 0
        ? `<a href="#resumen" data-mes="${mesAnterior(mes)}" class="resumen-listo">Resumen de ${nombreMes(mesAnterior(mes), false)} ›</a>`
        : '<a href="#resumen">Ver detalle ›</a>'}</div>
    </section>
    <div class="monto vacio" id="monto" aria-live="polite">$0</div>
    <div class="monto-sub" id="monto-sub">Elige una categoría</div>
    <div class="categorias" role="group" aria-label="Categoría">
      ${categorias.map((c) => `<button class="cat" data-cat="${esc(c.id)}" aria-pressed="false" ${estiloCat(c.id)}>
        <span class="ico" aria-hidden="true">${esc(c.icono)}</span>${esc(c.nombre)}</button>`).join('')}
    </div>
    <div class="segmento" role="group" aria-label="Medio de pago">
      ${MEDIOS.map((m) => `<button data-medio="${m.id}">${m.nombre}</button>`).join('')}
    </div>
    <div class="fila-opciones">
      <button class="enlace" id="mas" aria-expanded="false">Más opciones</button>
      <span class="credito-opc" id="credito-opc" hidden>
        ${tarjetas.length > 1 ? `<select class="pildora" id="tarjeta" aria-label="Tarjeta">${tarjetas.map((t) => `<option value="${esc(t.id)}">${esc(t.nombre)}</option>`).join('')}</select>` : ''}
        <select class="pildora" id="cuotas" aria-label="Cuotas">
          ${[1, 2, 3, 4, 6, 10, 12, 18, 24, 36, 48].map((n) => `<option value="${n}">${n === 1 ? 'Sin cuotas' : `${n} cuotas`}</option>`).join('')}
        </select>
      </span>
    </div>
    <div class="opciones" id="opciones" hidden>
      <label>Fecha <input type="date" id="fecha" value="${hoy}" max="9999-12-31"></label>
      <label id="consumo-l" hidden><span id="consumo-t">Consumo</span> <input id="consumo" inputmode="decimal"></label>
      <label>Nota <input id="nota" maxlength="120"></label>
    </div>
    <div class="teclado" aria-label="Teclado numérico">
      ${['7', '8', '9', '4', '5', '6', '1', '2', '3', '000', '0', '⌫']
        .map((k) => `<button data-tecla="${k}" aria-label="${k === '⌫' ? 'Borrar' : k}">${k}</button>`).join('')}
    </div>
    <button class="principal" id="guardar" disabled>Guardar</button>
    <h2>Fijos pendientes este mes</h2>
    <div id="pendientes" class="pendientes"></div>`;

  const $ = (s) => cont.querySelector(s);

  // Recordatorio de respaldo: un punto dorado en la pestaña Ajustes.
  document.querySelector('.pestanas a[data-ruta="ajustes"]')
    ?.classList.toggle('con-aviso', necesitaRespaldo(ajustes.ultimoRespaldo, hoy) && movs.length > 0);

  $('#cuotas').addEventListener('change', (e) => { estado.cuotas = Number(e.target.value); pintar(); });
  $('#tarjeta')?.addEventListener('change', (e) => { estado.tarjetaId = e.target.value; pintar(); });

  cont.querySelector('.resumen-listo')?.addEventListener('click', (e) => {
    sessionStorage.setItem('mesResumen', e.currentTarget.dataset.mes);
  });

  function pintar() {
    const monto = parseMonto(estado.digitos);
    $('#monto').textContent = formatMonto(monto ?? 0, ajustes.moneda);
    $('#monto').classList.toggle('vacio', !monto);
    $('#monto').classList.toggle('largo', $('#monto').textContent.length > 9);
    for (const b of cont.querySelectorAll('[data-cat]')) {
      b.setAttribute('aria-pressed', String(b.dataset.cat === estado.categoriaId));
    }
    for (const b of cont.querySelectorAll('[data-medio]')) {
      b.setAttribute('aria-pressed', String(b.dataset.medio === estado.medio));
    }
    const cat = categorias.find((c) => c.id === estado.categoriaId);
    const medio = MEDIOS.find((m) => m.id === estado.medio)?.nombre ?? '';
    const esCredito = estado.medio === 'credito';
    $('#credito-opc').hidden = !esCredito;
    if ($('#tarjeta')) $('#tarjeta').value = estado.tarjetaId;
    $('#cuotas').value = String(estado.cuotas);
    let sub = cat ? `${cat.nombre} · ${medio}` : 'Elige una categoría';
    if (cat && esCredito && estado.cuotas > 1 && monto) {
      sub += ` · ${estado.cuotas} cuotas de ${formatMonto(Math.floor(monto / estado.cuotas), ajustes.moneda)}`;
    }
    $('#monto-sub').classList.remove('alerta');
    const pres = cat && estadoPresupuestos(movsV(), [cat], mes)[0];
    if (pres) {
      const restante = pres.restante - (monto ?? 0);
      if (restante >= 0) sub += ` · quedan ${formatMonto(restante, ajustes.moneda)}`;
      else { sub += ` · te pasas por ${formatMonto(-restante, ajustes.moneda)}`; $('#monto-sub').classList.add('alerta'); }
    }
    $('#monto-sub').textContent = sub;
    $('#consumo-l').hidden = !cat?.servicio;
    $('#consumo-t').textContent = `Consumo${cat?.unidad ? ` (${cat.unidad})` : ''}`;
    $('#guardar').disabled = !monto || !estado.categoriaId;
  }

  function pintarTotales() {
    animarMonto($('#total'), totalMes(movsV(), mes), ajustes.moneda);
    const dias = gastoPorDia(movsV(), mes);
    const maxDia = Math.max(1, ...dias);
    const diaHoy = Number(hoy.slice(8));
    $('#barras').innerHTML = dias.map((v, i) => {
      const clase = i + 1 === diaHoy ? 'hoy' : i + 1 > diaHoy ? 'futuro' : '';
      const alto = v ? Math.max(14, (v / maxDia) * 100) : 7;
      return `<i class="${clase}" style="height:${alto}%"></i>`;
    }).join('');
    const saldo = saldoTarjeta(movs);
    const bal = balanceMes(movsV(), mes);
    if ($('#tarjeta-mini')) {
      $('#tarjeta-mini').innerHTML = bal.ingresos > 0
        ? (bal.balance >= 0 ? `Te quedan <b>${formatMonto(bal.balance, ajustes.moneda)}</b>` : `Gastaste <b>${formatMonto(-bal.balance, ajustes.moneda)}</b> de más`)
        : saldo > 0 ? `Tarjeta: <b>${formatMonto(saldo, ajustes.moneda)}</b>` : 'Tarjeta al día';
    }
    const pend = fijosPendientes(fijos, movs, mes);
    const sueldo = sueldoPendiente(ajustes.sueldo, movs, mes);
    const chipSueldo = sueldo ? `<button class="pendiente ingreso" data-sueldo style="--c:#1F7A5C">
          <span class="ico" aria-hidden="true">💼</span>
          <span class="txt">Sueldo<small class="num">+${formatMonto(sueldo.monto, ajustes.moneda)}</small></span></button>` : '';
    $('#pendientes').innerHTML = pend.length === 0 && !sueldo
      ? `<p class="suave">${fijos.length ? 'Todos los fijos de este mes están anotados.' : 'Agrega en Ajustes lo que pagas cada mes (gym, streaming, luz…) y aparecerá aquí.'}</p>`
      : chipSueldo + pend.map((f) => {
        const c = categorias.find((x) => x.id === f.categoriaId);
        return `<button class="pendiente" data-fijo="${esc(f.id)}" ${estiloCat(f.categoriaId)}>
          <span class="ico" aria-hidden="true">${esc(c?.icono ?? '📦')}</span>
          <span class="txt">${esc(f.nombre)}<small class="num">${formatMonto(f.montoSugerido, ajustes.moneda)}</small></span></button>`;
      }).join('');
  }

  cont.querySelector('.teclado').addEventListener('click', (e) => {
    const k = e.target.closest('[data-tecla]')?.dataset.tecla;
    if (!k) return;
    if (k === '⌫') estado.digitos = estado.digitos.slice(0, -1);
    else if (estado.digitos.length < 10 && !(estado.digitos === '' && k.startsWith('0'))) estado.digitos += k;
    pintar();
  });
  cont.querySelector('.categorias').addEventListener('click', (e) => {
    const id = e.target.closest('[data-cat]')?.dataset.cat;
    if (id) { estado.categoriaId = id; estado.fijoId = null; pintar(); }
  });
  cont.querySelector('.segmento').addEventListener('click', (e) => {
    const id = e.target.closest('[data-medio]')?.dataset.medio;
    if (id) { estado.medio = id; pintar(); }
  });
  $('#mas').addEventListener('click', () => {
    const abierto = $('#opciones').hidden;
    $('#opciones').hidden = !abierto;
    $('#mas').setAttribute('aria-expanded', String(abierto));
  });
  $('#mas-ingreso').addEventListener('click', async () => {
    if (await formularioIngreso({ fecha: hoyLocal() }) === 'guardado') { avisar('Ingreso agregado'); render(cont); }
  });
  $('#pendientes').addEventListener('click', async (e) => {
    if (e.target.closest('[data-sueldo]')) {
      const s = sueldoPendiente(ajustes.sueldo, movs, mes);
      const fecha = hoy < s.fecha ? hoy : s.fecha;
      if (await formularioIngreso({ monto: s.monto, origen: 'sueldo', medio: 'transferencia', fecha,
        nota: `Sueldo de ${nombreMes(mes, false)}` }) === 'guardado') { avisar('Sueldo registrado'); render(cont); }
      return;
    }
    const f = fijos.find((x) => x.id === e.target.closest('[data-fijo]')?.dataset.fijo);
    if (!f) return;
    Object.assign(estado, { digitos: String(f.montoSugerido || ''), categoriaId: f.categoriaId,
      medio: f.medio || estado.medio, fijoId: f.id });
    $('#nota').value = f.nombre;
    pintar();
    $('#monto').scrollIntoView({ behavior: 'smooth', block: 'center' });
  });

  // Teclado físico en el computador. Un solo listener vivo: se quita al cambiar de pantalla.
  tecladoFisico?.abort();
  tecladoFisico = new AbortController();
  const { signal } = tecladoFisico;
  document.addEventListener('keydown', (e) => {
    if (e.target.matches?.('input, select, textarea') || document.querySelector('dialog[open]')) return;
    if (/^\d$/.test(e.key)) cont.querySelector(`[data-tecla="${e.key}"]`)?.click();
    else if (e.key === 'Backspace') cont.querySelector('[data-tecla="⌫"]')?.click();
  }, { signal });
  addEventListener('hashchange', () => tecladoFisico?.abort(), { once: true, signal });

  $('#guardar').addEventListener('click', async () => {
    const monto = parseMonto(estado.digitos);
    if (!monto || !estado.categoriaId) return;
    const consumoTxt = $('#consumo').value.replace(',', '.').trim();
    const consumo = consumoTxt && !$('#consumo-l').hidden ? Number(consumoTxt) : null;
    // Si la persona no eligió otra fecha, se usa el día de AHORA (la app puede quedar abierta pasada la medianoche).
    const elegida = $('#fecha').value;
    const fecha = elegida && elegida !== hoy ? elegida : hoyLocal();
    const credito = estado.medio === 'credito';
    const mov = { id: uid(), tipo: 'gasto', monto, categoriaId: estado.categoriaId, medio: estado.medio,
      tarjetaId: credito ? estado.tarjetaId : null, cuotas: credito ? estado.cuotas : 1,
      fecha, nota: $('#nota').value.trim(),
      consumo: Number.isFinite(consumo) ? consumo : null, fijoId: estado.fijoId };
    $('#guardar').disabled = true;
    await guardar('movimientos', mov);
    await guardarAjustes({ ultimoMedio: estado.medio, ...(credito ? { ultimaTarjeta: estado.tarjetaId } : {}) });
    navigator.vibrate?.(12);
    movs.push(mov);
    const cat = categorias.find((c) => c.id === mov.categoriaId);
    const pres = estadoPresupuestos(movsV(), [cat], mesDe(fecha))[0];
    avisar(pres?.excedido
      ? `Guardado. Te pasaste del presupuesto de ${cat.nombre} por ${formatMonto(-pres.restante, ajustes.moneda)}`
      : `Guardado: ${formatMonto(monto, ajustes.moneda)}`);
    if (hoyLocal() !== hoy) { render(cont); return; } // cambió el día o el mes: redibujar todo
    Object.assign(estado, { digitos: '', categoriaId: null, fijoId: null, cuotas: 1 });
    $('#nota').value = ''; $('#consumo').value = ''; $('#fecha').value = hoy;
    pintar(); pintarTotales();
  });

  pintar();
  pintarTotales();
  cont.focus();
}

function saludo(h = new Date().getHours()) {
  return h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
}

function fechaLarga(d = new Date()) {
  return d.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
}

let ultimoTotal = null;
/** Cuenta hacia arriba hasta el monto (salvo que el celular pida reducir movimiento). */
function animarMonto(el, valor, moneda) {
  const desde = ultimoTotal ?? 0;
  ultimoTotal = valor;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || desde === valor) {
    el.textContent = formatMonto(valor, moneda);
    return;
  }
  const inicio = performance.now();
  const dur = desde === 0 ? 700 : 350;
  const paso = (t) => {
    const p = Math.min(1, (t - inicio) / dur);
    const e = 1 - Math.pow(1 - p, 3);
    el.textContent = formatMonto(Math.round(desde + (valor - desde) * e), moneda);
    if (p < 1) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}
