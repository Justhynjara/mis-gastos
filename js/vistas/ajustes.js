// Ajustes: categorías, gastos fijos, moneda y copia de seguridad.
import { listar, guardar, borrar, leerAjustes, guardarAjustes, reemplazarTodo, uid } from '../db.js';
import { formatMonto, parseMonto, hoyLocal } from '../logica.js';
import { exportar, importar } from '../respaldo.js';
import { esc, avisar, dialogo, confirmar, MEDIOS, nombreMedio, estiloCat, aplicarTema, temaActual,
  tarjetasDe, TARJETA_DEFECTO } from '../ui.js';

export async function render(cont) {
  const [movs, categorias, fijos, ajustes] = await Promise.all([
    listar('movimientos'), listar('categorias'), listar('fijos'), leerAjustes()]);
  const cat = (id) => categorias.find((c) => c.id === id) ?? { nombre: 'Sin categoría', icono: '📦' };
  const recargar = () => render(cont);

  const TEMAS = [['sistema', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']];
  cont.innerHTML = `<h1>Ajustes</h1>
    <h2>Apariencia</h2>
    <div class="segmento" id="tema" role="group" aria-label="Apariencia">
      ${TEMAS.map(([id, n]) => `<button data-tema="${id}" aria-pressed="${temaActual() === id}">${n}</button>`).join('')}
    </div>
    <p class="suave" style="font-size:.8rem;margin-top:6px">Automático sigue el modo claro u oscuro de tu celular.</p>
    <h2>Copia de seguridad</h2>
    <section class="panel">
      <p>Tus datos se guardan solo en este celular. Descarga una copia de vez en cuando para no perderlos si cambias de teléfono o borras el navegador.</p>
      <p class="suave">${ajustes.ultimoRespaldo ? `Última copia: ${esc(ajustes.ultimoRespaldo.split('-').reverse().join('-'))}` : 'Todavía no has descargado una copia.'}</p>
      <div class="acciones" style="justify-content:flex-start">
        <button class="secundario" id="exportar">Descargar copia</button>
        <label class="secundario" style="display:inline-block;color:inherit;font-size:1rem;cursor:pointer">
          Restaurar copia<input type="file" id="importar" accept=".json,application/json" hidden></label>
      </div>
    </section>

    <h2>Sueldo</h2>
    <form class="panel opciones" id="sueldo">
      <p class="suave" style="margin:0;font-size:.85rem">Cada mes aparecerá como pendiente en Anotar para que lo confirmes con un toque.</p>
      <div style="display:grid;grid-template-columns:1fr 110px;gap:10px">
        <label>Monto mensual <input name="monto" inputmode="numeric" value="${ajustes.sueldo?.monto || ''}" placeholder="$0"></label>
        <label>Día de pago <input name="dia" type="number" min="1" max="31" inputmode="numeric" value="${ajustes.sueldo?.dia || ''}" placeholder="30"></label>
      </div>
      <button class="secundario">Guardar sueldo</button>
    </form>

    <h2>Tarjetas de crédito</h2>
    <ul class="lista">${tarjetasDe(ajustes).map((t) => `<li><button class="fila" data-tarjeta="${esc(t.id)}" style="--c:#C9A45C">
      <span class="ico" aria-hidden="true">💳</span>
      <span class="txt">${esc(t.nombre)}<small>${movs.filter((m) => (m.tarjetaId || TARJETA_DEFECTO.id) === t.id && (m.medio === 'credito' || m.tipo === 'pago_tarjeta')).length} movimientos</small></span>
      </button></li>`).join('')}</ul>
    <p><button class="secundario" id="nueva-tarjeta">Agregar tarjeta</button></p>

    <h2>Gastos fijos mensuales</h2>
    ${fijos.length ? `<ul class="lista">${fijos.map((f) => `<li><button class="fila" data-fijo="${esc(f.id)}" ${estiloCat(f.categoriaId)}>
      <span class="ico" aria-hidden="true">${esc(cat(f.categoriaId).icono)}</span>
      <span class="txt">${esc(f.nombre)}<small>${nombreMedio(f.medio)}</small></span>
      <span class="num">${formatMonto(f.montoSugerido, ajustes.moneda)}</span></button></li>`).join('')}</ul>`
      : '<p class="vacio-lista">Agrega lo que pagas todos los meses (gym, streaming, Claude, luz, agua) para verlo como pendiente.</p>'}
    <p><button class="secundario" id="nuevo-fijo">Agregar gasto fijo</button></p>

    <h2>Categorías</h2>
    <ul class="lista">${categorias.map((c) => `<li><button class="fila" data-cat="${esc(c.id)}" ${estiloCat(c.id)}>
      <span class="ico" aria-hidden="true">${esc(c.icono)}</span>
      <span class="txt">${esc(c.nombre)}${c.servicio || c.presupuesto ? `<small>${[c.servicio ? `Cuenta básica${c.unidad ? ` (${esc(c.unidad)})` : ''}` : '', c.presupuesto ? `Presupuesto ${formatMonto(c.presupuesto, ajustes.moneda)}` : ''].filter(Boolean).join(' · ')}</small>` : ''}</span>
      </button></li>`).join('')}</ul>
    <p><button class="secundario" id="nueva-cat">Agregar categoría</button></p>

    <h2>Moneda</h2>
    <label>Código de moneda <input id="moneda" value="${esc(ajustes.moneda)}" maxlength="3" style="max-width:8rem"></label>`;

  const $ = (s) => cont.querySelector(s);

  $('#tema').addEventListener('click', (e) => {
    const t = e.target.closest('[data-tema]')?.dataset.tema;
    if (!t) return;
    aplicarTema(t);
    for (const b of cont.querySelectorAll('[data-tema]')) b.setAttribute('aria-pressed', String(b.dataset.tema === t));
  });

  $('#exportar').addEventListener('click', async () => {
    const hoy = hoyLocal();
    const texto = exportar({ movimientos: movs, categorias, fijos, ajustes: { ...ajustes, ultimoRespaldo: hoy } });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
    a.download = `gastos-respaldo-${hoy}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    await guardarAjustes({ ultimoRespaldo: hoy });
    document.querySelector('.pestanas a[data-ruta="ajustes"]')?.classList.remove('con-aviso');
    avisar('Copia descargada');
    recargar();
  });

  $('#importar').addEventListener('change', async (e) => {
    const archivo = e.target.files[0];
    e.target.value = '';
    if (!archivo) return;
    let datos;
    try {
      datos = importar(await archivo.text());
    } catch (err) {
      await dialogo(`<p class="peligro">${esc(err.message)}. Tus datos actuales no se modificaron.</p>
        <div class="acciones"><button class="secundario" value="ok">Entendido</button></div>`);
      return;
    }
    if (!await confirmar(`Esto reemplaza todos tus datos actuales por la copia (${datos.movimientos.length} movimientos).`, 'Restaurar')) return;
    try {
      await reemplazarTodo(datos);
      avisar('Copia restaurada');
    } catch {
      avisar('No se pudo restaurar la copia; tus datos no cambiaron');
    }
    recargar();
  });

  $('#sueldo').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const monto = parseMonto(f.get('monto'));
    const dia = Math.min(31, Math.max(1, parseInt(f.get('dia'), 10) || 1));
    await guardarAjustes({ sueldo: monto ? { monto, dia } : null });
    avisar(monto ? 'Sueldo guardado' : 'Sueldo quitado');
    recargar();
  });

  // Tarjetas de crédito (se guardan en ajustes.tarjetas)
  const editarTarjeta = async (t) => {
    const lista = tarjetasDe(ajustes).map((x) => ({ ...x }));
    const nueva = !t;
    let nombre = null;
    const r = await dialogo(`<h2 style="margin-top:0">${nueva ? 'Nueva tarjeta' : 'Editar tarjeta'}</h2>
      <div class="opciones">
        <label>Nombre <input name="nombre" value="${esc(t?.nombre ?? '')}" placeholder="Visa, Mastercard, CMR…" required maxlength="24"></label>
      </div>
      <div class="acciones">
        ${nueva ? '' : '<button class="secundario peligro" value="borrar" formnovalidate>Borrar</button>'}
        <button class="secundario" value="cancelar" formnovalidate>Cancelar</button>
        <button class="secundario" value="guardar">Guardar</button>
      </div>`, (d) => d.querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter?.value === 'guardar') nombre = new FormData(e.target).get('nombre').trim();
    }));
    if (r === 'guardar' && nombre) {
      if (nueva) lista.push({ id: uid(), nombre });
      else lista.find((x) => x.id === t.id).nombre = nombre;
      await guardarAjustes({ tarjetas: lista });
      avisar('Tarjeta guardada');
    }
    if (r === 'borrar') {
      const usos = movs.filter((m) => (m.tarjetaId || TARJETA_DEFECTO.id) === t.id && (m.medio === 'credito' || m.tipo === 'pago_tarjeta')).length;
      if (lista.length === 1) {
        await dialogo('<p>Necesitas al menos una tarjeta. Puedes renombrarla.</p><div class="acciones"><button class="secundario" value="ok">Entendido</button></div>');
      } else if (usos > 0) {
        await dialogo(`<p>No se puede borrar: ${usos} movimientos usan esta tarjeta. Puedes renombrarla en su lugar.</p>
          <div class="acciones"><button class="secundario" value="ok">Entendido</button></div>`);
      } else if (await confirmar(`¿Borrar la tarjeta "${t.nombre}"?`, 'Borrar')) {
        await guardarAjustes({ tarjetas: lista.filter((x) => x.id !== t.id) });
        avisar('Tarjeta borrada');
      }
    }
    recargar();
  };
  $('#nueva-tarjeta').addEventListener('click', () => editarTarjeta(null));
  cont.querySelectorAll('[data-tarjeta]').forEach((b) =>
    b.addEventListener('click', () => editarTarjeta(tarjetasDe(ajustes).find((t) => t.id === b.dataset.tarjeta))));

  // Gastos fijos
  const editarFijo = async (fijo) => {
    const nuevo = !fijo;
    fijo ??= { id: uid(), nombre: '', categoriaId: categorias[0]?.id, montoSugerido: 0, medio: ajustes.ultimoMedio };
    let datos = null;
    const r = await dialogo(`<h2 style="margin-top:0">${nuevo ? 'Nuevo gasto fijo' : 'Editar gasto fijo'}</h2>
      <div class="opciones">
        <label>Nombre <input name="nombre" value="${esc(fijo.nombre)}" placeholder="Netflix, Gym, Claude…" required maxlength="40"></label>
        <label>Categoría <select name="categoriaId">${categorias.map((c) =>
          `<option value="${esc(c.id)}" ${c.id === fijo.categoriaId ? 'selected' : ''}>${esc(c.icono)} ${esc(c.nombre)}</option>`).join('')}</select></label>
        <label>Monto habitual <input name="monto" inputmode="numeric" value="${fijo.montoSugerido || ''}" placeholder="Puedes ajustarlo al anotar"></label>
        <label>Medio de pago <select name="medio">${MEDIOS.map((m) =>
          `<option value="${m.id}" ${m.id === fijo.medio ? 'selected' : ''}>${m.nombre}</option>`).join('')}</select></label>
      </div>
      <div class="acciones">
        ${nuevo ? '' : '<button class="secundario peligro" value="borrar" formnovalidate>Borrar</button>'}
        <button class="secundario" value="cancelar" formnovalidate>Cancelar</button>
        <button class="secundario" value="guardar">Guardar</button>
      </div>`, (d) => d.querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter?.value !== 'guardar') return;
      const f = new FormData(e.target);
      datos = { ...fijo, nombre: f.get('nombre').trim(), categoriaId: f.get('categoriaId'),
        montoSugerido: parseMonto(f.get('monto')) ?? 0, medio: f.get('medio') };
    }));
    if (r === 'guardar' && datos?.nombre) { await guardar('fijos', datos); avisar('Gasto fijo guardado'); }
    if (r === 'borrar' && await confirmar(`¿Borrar el gasto fijo "${fijo.nombre}"? Los gastos ya anotados se mantienen.`, 'Borrar')) {
      await borrar('fijos', fijo.id); avisar('Gasto fijo borrado');
    }
    recargar();
  };
  $('#nuevo-fijo').addEventListener('click', () => editarFijo(null));
  cont.querySelectorAll('[data-fijo]').forEach((b) =>
    b.addEventListener('click', () => editarFijo(fijos.find((f) => f.id === b.dataset.fijo))));

  // Categorías
  const editarCat = async (c) => {
    const nueva = !c;
    c ??= { id: uid(), nombre: '', icono: '🏷️', servicio: false, unidad: null,
      orden: Math.max(-1, ...categorias.map((x) => x.orden ?? 0)) + 1 };
    let datos = null;
    const r = await dialogo(`<h2 style="margin-top:0">${nueva ? 'Nueva categoría' : 'Editar categoría'}</h2>
      <div class="opciones">
        <label>Nombre <input name="nombre" value="${esc(c.nombre)}" required maxlength="24"></label>
        <label>Ícono (un emoji) <input name="icono" value="${esc(c.icono)}" maxlength="4" required></label>
        <label style="display:flex;align-items:center;gap:8px;color:inherit"><input type="checkbox" name="servicio" ${c.servicio ? 'checked' : ''} style="width:auto">
          Es una cuenta básica (aparece en Cuentas)</label>
        <label>Unidad de consumo (opcional) <input name="unidad" value="${esc(c.unidad ?? '')}" placeholder="kWh, m³" maxlength="8"></label>
        <label>Presupuesto mensual (opcional) <input name="presupuesto" inputmode="numeric" value="${c.presupuesto || ''}" placeholder="Sin límite"></label>
        <p class="peligro" id="error" hidden></p>
      </div>
      <div class="acciones">
        ${nueva ? '' : '<button class="secundario peligro" value="borrar" formnovalidate>Borrar</button>'}
        <button class="secundario" value="cancelar" formnovalidate>Cancelar</button>
        <button class="secundario" value="guardar">Guardar</button>
      </div>`, (d) => d.querySelector('form').addEventListener('submit', (e) => {
      if (e.submitter?.value !== 'guardar') return;
      const f = new FormData(e.target);
      const servicio = f.get('servicio') === 'on';
      datos = { ...c, nombre: f.get('nombre').trim(), icono: f.get('icono').trim() || '🏷️',
        servicio, unidad: servicio ? (f.get('unidad').trim() || null) : null,
        presupuesto: parseMonto(f.get('presupuesto')) };
    }));
    if (r === 'guardar' && datos?.nombre) { await guardar('categorias', datos); avisar('Categoría guardada'); }
    if (r === 'borrar') {
      const usos = movs.filter((m) => m.categoriaId === c.id).length
        + fijos.filter((f) => f.categoriaId === c.id).length;
      if (usos > 0) {
        await dialogo(`<p>No se puede borrar: ${usos} ${usos === 1 ? 'movimiento o gasto fijo usa' : 'movimientos o gastos fijos usan'} esta categoría. Puedes renombrarla en su lugar.</p>
          <div class="acciones"><button class="secundario" value="ok">Entendido</button></div>`);
      } else if (await confirmar(`¿Borrar la categoría "${c.nombre}"?`, 'Borrar')) {
        await borrar('categorias', c.id); avisar('Categoría borrada');
      }
    }
    recargar();
  };
  $('#nueva-cat').addEventListener('click', () => editarCat(null));
  cont.querySelectorAll('[data-cat]').forEach((b) =>
    b.addEventListener('click', () => editarCat(categorias.find((c) => c.id === b.dataset.cat))));

  $('#moneda').addEventListener('change', async (e) => {
    const m = e.target.value.trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(m)) { await guardarAjustes({ moneda: m }); avisar('Moneda guardada'); }
    else { e.target.value = ajustes.moneda; avisar('Usa un código de 3 letras, por ejemplo CLP'); }
  });
}
