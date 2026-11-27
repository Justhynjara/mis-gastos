// Tarjeta de crédito: saldo, gastos del mes con tarjeta y registrar pago.
import { listar, guardar, leerAjustes, uid } from '../db.js';
import { formatMonto, parseMonto, hoyLocal, mesDe, saldoTarjeta, nombreMes } from '../logica.js';
import { esc, avisar, estiloCat } from '../ui.js';

export async function render(cont) {
  const [movs, categorias, ajustes] = await Promise.all([
    listar('movimientos'), listar('categorias'), leerAjustes()]);
  const hoy = hoyLocal();
  const mes = mesDe(hoy);
  const saldo = saldoTarjeta(movs);
  const conTarjeta = movs.filter((m) => m.tipo === 'gasto' && m.medio === 'credito' && mesDe(m.fecha) === mes);
  const totalTarjetaMes = conTarjeta.reduce((s, m) => s + m.monto, 0);
  const pagos = movs.filter((m) => m.tipo === 'pago_tarjeta').slice(0, 5);
  const cat = (id) => categorias.find((c) => c.id === id) ?? { nombre: 'Sin categoría', icono: '📦' };
  const fm = (n) => formatMonto(n, ajustes.moneda);

  cont.innerHTML = `<h1>Tarjeta de crédito</h1>
    <section class="tc" aria-label="Saldo de la tarjeta">
      <div class="tc-cab"><span class="tc-chip" aria-hidden="true"></span><span>Crédito</span></div>
      <div class="tc-saldo">
        <small>${saldo < 0 ? 'Saldo a favor' : saldo === 0 ? 'Estás al día' : 'Por pagar'}</small>
        <span class="num">${fm(Math.abs(saldo))}</span>
      </div>
      <div class="tc-pie"><span>•••• •••• ••••</span><span>${nombreMes(mes, false)}: ${fm(totalTarjetaMes)}</span></div>
    </section>
    <p class="suave" style="margin:14px 2px 0;font-size:.85rem">Lo que pagas con crédito suma aquí. Registrar un pago lo descuenta, sin contarlo como gasto.</p>

    <form class="panel opciones" id="pago" style="margin-top:18px">
      <h2 style="margin:0">Registrar pago de tarjeta</h2>
      <label>Monto pagado <input name="monto" inputmode="numeric" placeholder="${saldo > 0 ? fm(saldo) : '$0'}" required></label>
      <label>Fecha <input name="fecha" type="date" value="${hoy}" required></label>
      <p class="peligro" id="error" hidden>Escribe un monto mayor a 0.</p>
      <button class="principal">Registrar pago</button>
    </form>

    <h2>Con tarjeta en ${nombreMes(mes, false)}</h2>
    ${conTarjeta.length ? `<ul class="lista">${conTarjeta.map((m) => `<li><div class="item" ${estiloCat(m.categoriaId)}>
      <span class="ico" aria-hidden="true">${esc(cat(m.categoriaId).icono)}</span>
      <span class="txt">${esc(m.nota || cat(m.categoriaId).nombre)}<small>${Number(m.fecha.slice(8))} de ${nombreMes(mes, false)}</small></span>
      <span class="num">${fm(m.monto)}</span></div></li>`).join('')}</ul>`
      : '<p class="vacio-lista">Aún no hay gastos con crédito este mes.</p>'}
    ${pagos.length ? `<h2>Últimos pagos</h2><ul class="lista">${pagos.map((m) => `<li><div class="item" style="--c:#1F7A5C">
      <span class="ico" aria-hidden="true">💳</span>
      <span class="txt">Pago de tarjeta<small>${esc(m.fecha.split('-').reverse().join('-'))}</small></span>
      <span class="num" style="color:var(--verde)">+${fm(m.monto)}</span></div></li>`).join('')}</ul>` : ''}`;

  cont.querySelector('#pago').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const monto = parseMonto(f.get('monto'));
    if (!monto) { cont.querySelector('#error').hidden = false; return; }
    await guardar('movimientos', { id: uid(), tipo: 'pago_tarjeta', monto, categoriaId: null,
      medio: 'debito', fecha: f.get('fecha') || hoy, nota: '', consumo: null, fijoId: null });
    avisar(`Pago registrado: ${fm(monto)}`);
    render(cont);
  });
}
