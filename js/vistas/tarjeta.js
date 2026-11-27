// Tarjetas de crédito: deuda por tarjeta, compras en cuotas y registrar pagos.
import { listar, guardar, leerAjustes, uid } from '../db.js';
import { formatMonto, parseMonto, hoyLocal, mesDe, mesSiguiente, nombreMes, saldoPorTarjeta,
  expandirCuotas, cuotasPendientes, TARJETA_PRINCIPAL } from '../logica.js';
import { esc, avisar, estiloCat, tarjetasDe, nombreTarjeta } from '../ui.js';

export async function render(cont) {
  const [movs, categorias, ajustes] = await Promise.all([
    listar('movimientos'), listar('categorias'), leerAjustes()]);
  const hoy = hoyLocal();
  const mes = mesDe(hoy);
  const fm = (n) => formatMonto(n, ajustes.moneda);
  const cat = (id) => categorias.find((c) => c.id === id) ?? { nombre: 'Sin categoría', icono: '📦' };
  const tarjetas = tarjetasDe(ajustes);
  const saldos = saldoPorTarjeta(movs);
  // Tarjetas con saldo pero borradas de Ajustes se muestran igual, para no esconder deuda.
  const ids = [...new Set([...tarjetas.map((t) => t.id), ...Object.keys(saldos).filter((k) => saldos[k] !== 0)])];
  const deudaTotal = ids.reduce((s, id) => s + Math.max(0, saldos[id] ?? 0), 0);

  const expandidos = expandirCuotas(movs);
  const conTarjeta = expandidos.filter((m) => m.tipo === 'gasto' && m.medio === 'credito' && mesDe(m.fecha) === mes)
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const cuotasMes = conTarjeta.filter((m) => m.cuotasTotal).reduce((s, m) => s + m.monto, 0);
  const pendientes = cuotasPendientes(movs, mes);
  const proximoMes = mesSiguiente(mes);
  const cuotasProximo = pendientes.reduce((s, p) => s + p.cuotaMonto, 0);
  const pagos = movs.filter((m) => m.tipo === 'pago_tarjeta').slice(0, 5);

  const tarjetaVisual = (id, i) => {
    const saldo = saldos[id] ?? 0;
    return `<section class="tc tc-${i % 3}" aria-label="Saldo de ${esc(nombreTarjeta(ajustes, id))}">
      <div class="tc-cab"><span class="tc-chip" aria-hidden="true"></span><span>${esc(nombreTarjeta(ajustes, id))}</span></div>
      <div class="tc-saldo">
        <small>${saldo < 0 ? 'Saldo a favor' : saldo === 0 ? 'Estás al día' : 'Por pagar'}</small>
        <span class="num">${fm(Math.abs(saldo))}</span>
      </div>
      <div class="tc-pie"><span>•••• ••••</span><span>Crédito</span></div>
    </section>`;
  };

  cont.innerHTML = `<h1>Tarjetas de crédito</h1>
    <div class="tc-carrusel ${ids.length === 1 ? 'una' : ''}">${ids.map(tarjetaVisual).join('')}</div>

    <div class="stats" style="margin-top:14px">
      <div class="stat"><small>Deuda total</small><span class="num">${fm(deudaTotal)}</span><span class="det">${ids.length} ${ids.length === 1 ? 'tarjeta' : 'tarjetas'}</span></div>
      <div class="stat"><small>Cuotas de ${nombreMes(mes, false)}</small><span class="num">${fm(cuotasMes)}</span><span class="det">en tu gasto</span></div>
      <div class="stat"><small>Cuotas de ${nombreMes(proximoMes, false)}</small><span class="num">${fm(cuotasProximo)}</span><span class="det">comprometidas</span></div>
    </div>

    ${pendientes.length ? `<h2>Compras en cuotas</h2><ul class="lista cuotas-lista">${pendientes.map((p) => {
      const m = p.mov;
      const pct = Math.round((p.pagadas / m.cuotas) * 100);
      return `<li><div class="item" ${estiloCat(m.categoriaId)}>
        <span class="ico" aria-hidden="true">${esc(cat(m.categoriaId).icono)}</span>
        <span class="txt">${esc(m.nota || cat(m.categoriaId).nombre)}
          <small>${esc(nombreTarjeta(ajustes, m.tarjetaId))} · cuota ${p.pagadas} de ${m.cuotas} · faltan ${fm(p.montoRestante)}</small>
          <span class="progreso" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></span>
        </span>
        <span class="num">${fm(p.cuotaMonto)}<small class="suave" style="display:block;font-size:.7rem;font-weight:500;text-align:right">al mes</small></span>
      </div></li>`;
    }).join('')}</ul>` : ''}

    <form class="panel opciones" id="pago" style="margin-top:18px">
      <h2 style="margin:0">Registrar pago de tarjeta</h2>
      ${ids.length > 1 ? `<label>Tarjeta <select name="tarjetaId">${ids.map((id) =>
        `<option value="${esc(id)}">${esc(nombreTarjeta(ajustes, id))} (${fm(Math.max(0, saldos[id] ?? 0))})</option>`).join('')}</select></label>`
        : `<input type="hidden" name="tarjetaId" value="${esc(ids[0] ?? TARJETA_PRINCIPAL)}">`}
      <label>Monto pagado <input name="monto" inputmode="numeric" placeholder="${deudaTotal > 0 ? fm(saldos[ids[0]] > 0 ? saldos[ids[0]] : 0) : '$0'}" required></label>
      <label>Fecha <input name="fecha" type="date" value="${hoy}" required></label>
      <p class="peligro" id="error" hidden>Escribe un monto mayor a 0.</p>
      <button class="principal">Registrar pago</button>
      <p class="suave" style="margin:0;font-size:.8rem">Registrar un pago descuenta la deuda de la tarjeta. No cuenta como gasto, porque cada compra ya se contó en su mes.</p>
    </form>

    <h2>Con tarjeta en ${nombreMes(mes, false)}</h2>
    ${conTarjeta.length ? `<ul class="lista">${conTarjeta.map((m) => `<li><div class="item" ${estiloCat(m.categoriaId)}>
      <span class="ico" aria-hidden="true">${esc(cat(m.categoriaId).icono)}</span>
      <span class="txt">${esc(m.nota || cat(m.categoriaId).nombre)}<small>${Number(m.fecha.slice(8))} de ${nombreMes(mes, false)} · ${esc(nombreTarjeta(ajustes, m.tarjetaId))}${m.cuotasTotal ? ` · cuota ${m.cuotaNum}/${m.cuotasTotal}` : ''}</small></span>
      <span class="num">${fm(m.monto)}</span></div></li>`).join('')}</ul>`
      : '<p class="vacio-lista">Aún no hay gastos con crédito este mes.</p>'}
    ${pagos.length ? `<h2>Últimos pagos</h2><ul class="lista">${pagos.map((m) => `<li><div class="item" style="--c:#1F7A5C">
      <span class="ico" aria-hidden="true">💳</span>
      <span class="txt">Pago ${esc(nombreTarjeta(ajustes, m.tarjetaId))}<small>${esc(m.fecha.split('-').reverse().join('-'))}</small></span>
      <span class="num" style="color:var(--verde)">+${fm(m.monto)}</span></div></li>`).join('')}</ul>` : ''}`;

  const form = cont.querySelector('#pago');
  const sel = form.querySelector('select[name=tarjetaId]');
  sel?.addEventListener('change', () => {
    const s = saldos[sel.value] ?? 0;
    form.monto.placeholder = s > 0 ? fm(s) : '$0';
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const monto = parseMonto(f.get('monto'));
    if (!monto) { cont.querySelector('#error').hidden = false; return; }
    await guardar('movimientos', { id: uid(), tipo: 'pago_tarjeta', monto, categoriaId: null,
      medio: 'debito', fecha: f.get('fecha') || hoy, nota: '', consumo: null, fijoId: null,
      tarjetaId: f.get('tarjetaId') || TARJETA_PRINCIPAL });
    avisar(`Pago registrado: ${fm(monto)}`);
    render(cont);
  });
}
