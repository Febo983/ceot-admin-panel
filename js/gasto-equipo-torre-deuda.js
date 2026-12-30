// ════════════════════════════════════════════════════════════════════════
// Torre de laparoscopía — lo que deben los dueños a los demás
// ────────────────────────────────────────────────────────────────────────
// Pedido de Marcelo, 14/12/2026: la clínica cobra la torre descontándola de
// la liquidación de la cuenta CEOT (9042, "Cobertura de egresos" del DLQ), y
// en CEOT se le descontó a la SOCIEDAD ENTERA: cada socio puso la misma
// parte. Pero el equipo es de los 3 dueños (Trivellini, Corelich,
// Deganutti): la tendrían que haber pagado solo ellos, en partes iguales.
//
// Cuenta, por cada liquidación con cuota (X = compra equipo + gasto torre):
//   - cada socio de ese mes puso X / (cantidad de socios);
//   - a cada dueño le tocaba X / 3.
//   Debe cada dueño = X/3 − lo que puso. A cada uno de los demás se le
//   devuelve lo que puso.
// Socios de cada mes: SOCIOS_IMP, salvo los que todavía no estaban
// (GEA_TD_ALTAS: liquidación desde la que cuenta cada uno).
// ════════════════════════════════════════════════════════════════════════

// Garmendia entró en agosto 2026 (ver GARMENDIA_ALTA en admin-home.js):
// cuenta desde la liquidación de agosto 2026.
var GEA_TD_ALTAS = { GARMENDIA: "2026-08" };

function geaTdSociosDe(ym) {
  var todos = (typeof SOCIOS_IMP !== "undefined") ? SOCIOS_IMP : ["BRUNI", "CORELICH", "DE LA COLINA", "DEGANUTTI", "LABAYEN", "LEON", "MAZZOLA", "PERLASCO", "SOULE", "TRIVELLINI", "GARMENDIA"];
  return todos.filter(function (k) { return !GEA_TD_ALTAS[k] || ym >= GEA_TD_ALTAS[k]; });
}

function geaTorreDeuda() {
  var dlq = geaLoad().dlq || {};
  var duenos = geaTorreSocios(), n = duenos.length || 1;
  var meses = Object.keys(dlq).sort().filter(function (ym) { return ((dlq[ym].compra || 0) + (dlq[ym].torre || 0)) > 0; });
  if (!meses.length) return null;
  var filas = [], pago = {}, tot = 0, yaCargados = [];
  meses.forEach(function (ym) {
    var X = (dlq[ym].compra || 0) + (dlq[ym].torre || 0), socios = geaTdSociosDe(ym), cada = X / socios.length;
    var pan = geaPanelTorre(ym), ya = !!(pan && pan.gasto > 0);
    if (ya) yaCargados.push(ym);
    var porProf = {}, du = 0, aj = 0;
    socios.forEach(function (k) {
      porProf[k] = cada; pago[k] = (pago[k] || 0) + cada;
      if (duenos.indexOf(k) >= 0) du += cada; else aj += cada;
    });
    tot += X;
    filas.push({ ym: ym, X: X, nSocios: socios.length, cada: cada, duenos: du, ajenos: aj, porProf: porProf, yaCargado: ya });
  });
  var deuda = {};
  duenos.forEach(function (k) { deuda[k] = tot / n - (pago[k] || 0); });
  var ajenos = Object.keys(pago).filter(function (k) { return duenos.indexOf(k) < 0; }).sort(function (a, b) { return pago[b] - pago[a] || (a < b ? -1 : 1); });
  var totAjenos = ajenos.reduce(function (s, k) { return s + pago[k]; }, 0);
  var totDeuda = duenos.reduce(function (s, k) { return s + deuda[k]; }, 0);
  return { socios: duenos, n: n, filas: filas, tot: tot, pago: pago, deuda: deuda, totDeuda: totDeuda,
    ajenos: ajenos, totAjenos: totAjenos, yaCargados: yaCargados };
}

function geaTdSociosTxt(R) {
  var ns = {}; R.filas.forEach(function (f) { ns[f.nSocios] = 1; });
  var l = Object.keys(ns).sort();
  if (l.length === 1) return l[0] + " socios";
  var desde = R.filas.filter(function (f) { return String(f.nSocios) === l[l.length - 1]; })[0];
  return l[0] + " socios, y " + l[l.length - 1] + " desde " + geaYmCorto(desde.ym) + ", cuando entró Garmendia";
}

function geaTorreDeudaHtml() {
  var R = geaTorreDeuda();
  if (!R) return "";
  var pct = function (a, b) { return b ? (a / b * 100).toFixed(1).replace(".", ",") + "%" : "—"; };
  var h = '<div style="margin-top:14px;border-top:2px solid #1f3a2e;padding-top:10px">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">'
    + '<div style="font-weight:800;font-size:.86rem">Lo que deben los dueños a los demás</div>'
    + '<button onclick="geaPdfTorre()" style="' + GEA_BTN + '">⬇ PDF de la torre</button></div>'
    + '<div style="font-size:.68rem;' + GEA_DIM + ';margin:3px 0 8px">La torre se descontó a la <b>sociedad</b>: cada socio puso la misma parte (la cuota dividida por ' + geaEsc(geaTdSociosTxt(R)) + '). '
    + 'Como el equipo es de <b>' + R.socios.map(geaNombre).join(", ") + '</b>, la tendrían que haber pagado solo ellos, un tercio cada uno. Esto es lo que le deben a cada uno de los demás.</div>';
  h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:8px">'
    + geaKpi("Descontado por la clínica", geaFmt(R.tot), R.filas.length + " liquidaciones · " + geaYmCorto(R.filas[0].ym) + " a " + geaYmCorto(R.filas[R.filas.length - 1].ym), "#1f3a2e")
    + geaKpi("Le tocaba a cada dueño", geaFmt(R.tot / R.n), "1/" + R.n + " cada uno")
    + geaKpi("Deben los dueños", geaFmt(R.totDeuda), "a los que no son dueños", "#b13a2c")
    + geaKpi("Puso cada socio", geaFmt(R.pago[R.socios[0]] || 0), "lo mismo cada uno" + (R.ajenos.some(function (k) { return Math.abs(R.pago[k] - R.pago[R.ajenos[0]]) > 1; }) ? " (menos Garmendia, que entró después)" : ""))
    + '</div>';
  if (R.yaCargados.length) h += '<div style="font-size:.68rem;color:#92610f;margin-bottom:8px">⚠ En ' + R.yaCargados.map(geaYmCorto).join(", ") + ' la torre también se cargó en «Otros gastos del mes» del importador: ese mes ya se les descontó a los dueños. Revisar antes de cobrar.</div>';

  var duo = R.socios.slice();
  h += '<div style="display:flex;gap:14px;flex-wrap:wrap">'
    + '<div style="flex:1 1 320px;min-width:0"><div style="font-weight:700;font-size:.76rem;margin-bottom:4px">Lo que debe cada dueño</div>'
    + '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th style="text-align:left">Dueño</th><th>Le tocaba</th><th>Ya puso</th><th>Debe</th></tr></thead><tbody>'
    + duo.map(function (k) { return '<tr><td style="text-align:left">' + geaNombre(k) + '</td><td class="ipt-num">' + geaFmt(R.tot / R.n) + '</td><td class="ipt-num">' + geaFmt(R.pago[k] || 0) + '</td><td class="ipt-num" style="font-weight:800;color:#b13a2c">' + geaFmt(R.deuda[k]) + '</td></tr>'; }).join("")
    + '<tr style="border-top:2px solid #1f3a2e;font-weight:800"><td style="text-align:left">Total</td><td class="ipt-num">' + geaFmt(R.tot) + '</td><td class="ipt-num">' + geaFmt(R.tot - R.totAjenos) + '</td><td class="ipt-num">' + geaFmt(R.totDeuda) + '</td></tr>'
    + '</tbody></table></div><div style="font-size:.64rem;' + GEA_DIM + ';margin-top:4px">Los tres deben lo mismo: cada uno puso lo mismo que cualquier socio.</div></div>'
    + '<div style="flex:1 1 320px;min-width:0"><div style="font-weight:700;font-size:.76rem;margin-bottom:4px">A quién se le devuelve</div>'
    + '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th style="text-align:left">Profesional</th><th>Puso de la torre</th><th>% del total</th></tr></thead><tbody>'
    + R.ajenos.map(function (k) { return '<tr><td style="text-align:left">' + geaNombre(k) + '</td><td class="ipt-num">' + geaFmt(R.pago[k]) + '</td><td class="ipt-num">' + pct(R.pago[k], R.totDeuda) + '</td></tr>'; }).join("")
    + '<tr style="border-top:2px solid #1f3a2e;font-weight:800"><td style="text-align:left">Total a devolver</td><td class="ipt-num">' + geaFmt(R.totAjenos) + '</td><td class="ipt-num">100%</td></tr>'
    + '</tbody></table></div></div></div>';

  h += '<details style="margin-top:8px"><summary style="cursor:pointer;font-weight:700;font-size:.74rem">Mes por mes</summary>'
    + '<div class="adm-table-wrap" style="overflow:auto;margin-top:6px"><table class="adm-table"><thead><tr><th style="text-align:left">Liquidación</th><th>Descontado</th><th>Socios</th><th>Puso cada socio</th><th>A cada dueño le tocaba</th><th>Debe cada dueño</th><th>Pusieron los no dueños</th></tr></thead><tbody>'
    + R.filas.map(function (f) {
        return '<tr><td style="text-align:left">' + geaYmCorto(f.ym) + (f.yaCargado ? ' <span style="color:#b13a2c" title="también cargado en Otros gastos del mes">⚠</span>' : '') + '</td>'
          + '<td class="ipt-num">' + geaFmt(f.X) + '</td><td class="ipt-num">' + f.nSocios + '</td><td class="ipt-num">' + geaFmt(f.cada) + '</td><td class="ipt-num">' + geaFmt(f.X / R.n) + '</td>'
          + '<td class="ipt-num" style="font-weight:700">' + geaFmt(f.X / R.n - f.cada) + '</td><td class="ipt-num">' + geaFmt(f.ajenos) + '</td></tr>';
      }).join("")
    + '<tr style="border-top:2px solid #1f3a2e;font-weight:800"><td style="text-align:left">Total</td><td class="ipt-num">' + geaFmt(R.tot) + '</td><td></td><td class="ipt-num">' + geaFmt(R.pago[R.socios[0]] || 0) + '</td><td class="ipt-num">' + geaFmt(R.tot / R.n) + '</td><td class="ipt-num">' + geaFmt(R.deuda[R.socios[0]]) + '</td><td class="ipt-num">' + geaFmt(R.totAjenos) + '</td></tr>'
    + '</tbody></table></div></details>'
    + '<div style="font-size:.64rem;' + GEA_DIM + ';margin-top:6px">No resta lo que los no dueños les pagan a los dueños en gastos de equipo (GAS. EQUIPO): eso es el uso del equipo, no su compra.</div>'
    + geaRtHtml(R)
    + '</div>';
  return h;
}

// Cuánto le devuelve cada dueño a cada uno de los demás: la deuda de cada dueño
// se reparte en proporción a lo que puso cada uno (si los dueños deben lo
// mismo, cada dueño le devuelve a cada uno un tercio de lo que puso).
// src = { paga: {dueño: total}, recibe: {socio: total} } (el plan, o lo calculado).
function geaTdDevolucion(src) {
  var m = {}, totPaga = 0;
  Object.keys(src.paga).forEach(function (d) { totPaga += src.paga[d]; });
  Object.keys(src.recibe).forEach(function (k) {
    m[k] = {};
    Object.keys(src.paga).forEach(function (d) { m[k][d] = totPaga ? src.recibe[k] * src.paga[d] / totPaga : 0; });
  });
  return m;
}
// Lo que hay que devolver según el panel (sin plan armado).
function geaTdCalculado(R) {
  var src = { paga: {}, recibe: {} };
  R.socios.forEach(function (d) { src.paga[d] = R.deuda[d]; });
  R.ajenos.forEach(function (k) { src.recibe[k] = R.pago[k]; });
  return src;
}

// ── Plan de reintegro (se guarda en datos.js: REINTEGRO_TORRE) ───────────
// Pedido de Marcelo, 15/12/2026: devolverles a los socios en cuotas, que se
// descuentan del neto de los dueños y se suman al de los demás (como un
// Préstamo Casa). Los montos a devolver se pueden corregir a mano antes de
// guardar (por ejemplo, si la planilla de la sociedad da otros números).
var geaRtForm = null;   // { recibe: {k: monto}, cuotas, desde } mientras se edita
function geaTorreRepintar() { if (document.getElementById("geaRoot")) renderGastoEquipoAnual(geaAnio); }
function geaRtNum(v) { return parseFloat(String(v == null ? "" : v).replace(/\$\s*/g, "").replace(/\./g, "").replace(",", ".").trim()) || 0; }
function geaRtDesdeDefault() {
  var ult = null;
  try { ult = localStorage.getItem("ceot_imp_ultimo_mes"); } catch (e) {}
  var sig = ult && typeof periodoSiguiente === "function" ? periodoSiguiente(ult) : null;
  return sig || (typeof periodoDeFecha === "function" ? periodoDeFecha() : PERIODOS_TODOS[0]);
}
function geaRtNuevo() {
  var R = geaTorreDeuda(), P = REINTEGRO_TORRE;
  geaRtForm = { recibe: {}, cuotas: P ? P.cuotas : 3, desde: P && !P.pausado ? P.desde : geaRtDesdeDefault(), duenos: R ? R.socios.slice() : GEA_DUENOS.slice() };
  if (P) Object.keys(P.recibe).forEach(function (k) { geaRtForm.recibe[k] = P.recibe[k]; });
  else if (R) R.ajenos.forEach(function (k) { geaRtForm.recibe[k] = Math.round(R.pago[k]); });
  if (P) geaRtForm.duenos = Object.keys(P.paga);
  geaTorreRepintar();
}
function geaRtCampo(k, v) { if (!geaRtForm) return; geaRtForm.recibe[k] = geaRtNum(v); geaTorreRepintar(); }
function geaRtSet(campo, v) { if (!geaRtForm) return; geaRtForm[campo] = campo === "cuotas" ? Math.max(1, Math.min(24, parseInt(v, 10) || 1)) : v; geaTorreRepintar(); }
function geaRtCancelar() { geaRtForm = null; geaTorreRepintar(); }
// Los dueños pagan en partes iguales el total a devolver.
function geaRtPlanDe(f) {
  var tot = 0, recibe = {}, paga = {};
  Object.keys(f.recibe).forEach(function (k) { if (f.recibe[k] > 0) { recibe[k] = f.recibe[k]; tot += f.recibe[k]; } });
  var n = f.duenos.length, base = Math.round(tot / n * 100) / 100;
  f.duenos.forEach(function (d, i) { paga[d] = i < n - 1 ? base : Math.round((tot - base * (n - 1)) * 100) / 100; });
  return { desde: f.desde, cuotas: f.cuotas, paga: paga, recibe: recibe, creado: new Date().toISOString(), pausado: false };
}
function geaRtGuardar() {
  if (!geaRtForm) return;
  var plan = geaRtPlanDe(geaRtForm);
  if (!Object.keys(plan.recibe).length) { alert("Cargá cuánto hay que devolverle al menos a un socio."); return; }
  if (!confirm("¿Guardar el plan? Desde " + periodoNombre(plan.desde) + ", en " + plan.cuotas + " cuota" + (plan.cuotas === 1 ? "" : "s")
    + ", se descuenta del neto de " + Object.keys(plan.paga).map(geaNombre).join(", ") + " y se suma al neto de los demás.")) return;
  reintegroTorreGuardar(plan);
  geaRtForm = null;
  geaTorreRepintar();
}
// En pausa: el plan queda guardado pero no se descuenta ni se suma nada. Se
// reanuda guardándolo de nuevo, eligiendo desde qué mes.
function geaRtPausar() {
  if (!REINTEGRO_TORRE || !confirm("¿Poner en pausa el plan? No se borra, pero deja de descontarse y de sumarse en los netos de todos los meses del plan.")) return;
  reintegroTorreGuardar(Object.assign({}, REINTEGRO_TORRE, { pausado: true }));
  geaTorreRepintar();
}
function geaRtBorrar() {
  if (!confirm("¿Borrar el plan de reintegro? Deja de descontarse y de sumarse en los netos de todos los meses del plan.")) return;
  reintegroTorreGuardar(null);
  geaTorreRepintar();
}
// Tabla de cuotas del plan: una fila por socio, una columna por cuota.
// Devuelve { cols: [{t, pid}], filas: [{k, paga, celdas:[n], total}] }.
function geaRtTabla(plan) {
  var cuotas = reintegroTorreCuotas(plan);
  var filas = Object.keys(plan.paga).map(function (k) { return { k: k, paga: true }; })
    .concat(Object.keys(plan.recibe).sort().map(function (k) { return { k: k, paga: false }; }));
  filas.forEach(function (f) {
    f.celdas = cuotas.map(function (c) { return Math.abs(c.montos[f.k] || 0); });
    f.total = f.paga ? plan.paga[f.k] : plan.recibe[f.k];
  });
  return { cuotas: cuotas, filas: filas };
}
function geaRtEstado(pid) {
  var hoy = typeof periodoDeFecha === "function" ? periodoDeFecha() : null;
  var a = PERIODOS_TODOS.indexOf(pid), b = PERIODOS_TODOS.indexOf(hoy);
  return a < 0 || b < 0 ? "" : a < b ? "pasada" : a === b ? "este mes" : "";
}
function geaRtHtml(R) {
  var P = REINTEGRO_TORRE, f = geaRtForm, h = '<div id="geaRtBox" style="margin-top:12px;border:1px solid #1f3a2e;border-radius:10px;padding:10px">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><div style="font-weight:800;font-size:.82rem">Plan de reintegro</div>';
  if (!f && P) h += '<div style="display:flex;gap:6px"><button onclick="geaRtNuevo()" style="' + GEA_BTN + '">' + (P.pausado ? 'Reanudar' : 'Editar') + '</button>' + (P.pausado ? '' : '<button onclick="geaRtPausar()" style="' + GEA_BTN + '">Poner en pausa</button>') + '<button onclick="geaRtBorrar()" style="' + GEA_BTN + ';color:#b13a2c">Borrar plan</button></div>';
  h += '</div>';
  if (!f && !P) {
    return h + '<div style="font-size:.7rem;' + GEA_DIM + ';margin:4px 0 8px">Los dueños les devuelven a los demás socios en cuotas mensuales: se descuenta del neto de cada dueño y se suma al neto de cada socio (como el Préstamo Casa: después de IIBB, CPSM y retención). Sale en el portal de cada uno como «Reintegro torre».</div>'
      + '<button onclick="geaRtNuevo()" style="' + GEA_BTN + ';background:#1f3a2e;color:#fff;border-color:#1f3a2e">Armar plan de reintegro</button></div>';
  }
  if (f) {
    var plan = geaRtPlanDe(f), tot = 0;
    Object.keys(plan.recibe).forEach(function (k) { tot += plan.recibe[k]; });
    var calc = R ? R.totAjenos : 0;
    h += '<div style="font-size:.7rem;' + GEA_DIM + ';margin:4px 0 8px">Cuánto se le devuelve a cada socio en total. Viene con lo que calculó el panel; si la cuenta de la sociedad da otros números, corregilos acá. '
      + 'El total lo pagan ' + f.duenos.map(geaNombre).join(", ") + ' en partes iguales.</div>'
      + '<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start">'
      + '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th style="text-align:left">Se le devuelve a</th><th>Total</th></tr></thead><tbody>'
      + Object.keys(f.recibe).sort().map(function (k) {
          return '<tr><td style="text-align:left">' + geaNombre(k) + '</td><td><input type="text" inputmode="decimal" value="' + geaMil(f.recibe[k]) + '" onchange="geaRtCampo(\'' + k + '\', this.value)" style="width:120px;text-align:right;padding:4px 6px;border:1px solid #d1d5db;border-radius:6px;font-family:inherit"></td></tr>';
        }).join("")
      + '<tr style="border-top:2px solid #1f3a2e;font-weight:800"><td style="text-align:left">Total</td><td class="ipt-num">' + geaFmt(tot) + '</td></tr></tbody></table></div>'
      + '<div style="font-size:.72rem;display:flex;flex-direction:column;gap:8px">'
      + '<label>Cuotas <input type="number" min="1" max="24" value="' + f.cuotas + '" onchange="geaRtSet(\'cuotas\', this.value)" style="width:60px;padding:4px 6px;border:1px solid #d1d5db;border-radius:6px;font-family:inherit"></label>'
      + '<label>Primera cuota en el mes de <select onchange="geaRtSet(\'desde\', this.value)" style="' + GEA_BTN + '">'
      + PERIODOS_TODOS.map(function (p) { return '<option value="' + p + '"' + (p === f.desde ? " selected" : "") + '>' + geaEsc(periodoNombre(p)) + '</option>'; }).join("") + '</select></label>'
      + '<div>Cada dueño paga <b>' + geaFmt(tot / f.duenos.length) + '</b> en total, <b>' + geaFmt(tot / f.duenos.length / f.cuotas) + '</b> por mes.</div>'
      + (calc && Math.abs(calc - tot) > 1 ? '<div style="color:#92610f">⚠ El panel calcula ' + geaFmt(calc) + ' para devolver (diferencia ' + geaFmt(tot - calc) + ').</div>' : '')
      + '<div style="display:flex;gap:6px"><button onclick="geaRtGuardar()" style="' + GEA_BTN + ';background:#1f3a2e;color:#fff;border-color:#1f3a2e">Guardar plan</button><button onclick="geaRtCancelar()" style="' + GEA_BTN + '">Cancelar</button></div>'
      + '</div></div>';
    return h + '</div>';
  }
  // Plan guardado
  var T = geaRtTabla(P), totR = 0;
  Object.keys(P.recibe).forEach(function (k) { totR += P.recibe[k]; });
  var ult = T.cuotas[T.cuotas.length - 1];
  if (P.pausado) h += '<div style="font-size:.74rem;font-weight:700;color:#92610f;background:rgba(146,97,15,.1);border-radius:8px;padding:7px 10px;margin:6px 0">⏸ En pausa: no se descuenta ni se suma nada en ningún mes. Para retomarlo, tocá Reanudar y elegí desde qué mes.</div>';
  h += '<div style="font-size:.7rem;' + GEA_DIM + ';margin:4px 0 8px">' + geaFmt(totR) + ' en ' + P.cuotas + ' cuota' + (P.cuotas === 1 ? '' : 's') + (P.pausado ? '' : ', de ' + periodoNombre(P.desde)
    + (ult && ult.pid && P.cuotas > 1 ? ' a ' + periodoNombre(ult.pid) : '')) + '. ' + (P.pausado ? 'Cuando se reanude, se' : 'Se') + ' descuenta del neto de los dueños y se suma al de los demás: en el portal de cada uno sale como «Reintegro torre».'
    + (R && Math.abs(R.totAjenos - totR) > 1 ? ' <span style="color:#92610f">⚠ El panel hoy calcula ' + geaFmt(R.totAjenos) + ' para devolver.</span>' : '') + '</div>'
    + '<div class="adm-table-wrap" style="overflow:auto"><table class="adm-table"><thead><tr><th style="text-align:left">Socio</th>'
    + T.cuotas.map(function (c) { var e = c.pid && !P.pausado ? geaRtEstado(c.pid) : ""; return '<th>Cuota ' + c.n + '<div style="font-weight:400;font-size:.6rem">' + (c.pid && !P.pausado ? geaEsc(periodoNombre(c.pid)) : '—') + (e ? ' · ' + e : '') + '</div></th>'; }).join("")
    + '<th>Total</th></tr></thead><tbody>'
    + T.filas.map(function (r) {
        var col = r.paga ? '#b13a2c' : '#16a34a', sg = r.paga ? '− ' : '+ ';
        return '<tr' + (r.paga ? ' style="background:rgba(177,58,44,.05)"' : '') + '><td style="text-align:left">' + geaNombre(r.k) + ' <span style="font-size:.6rem;' + GEA_DIM + '">' + (r.paga ? 'paga' : 'recibe') + '</span></td>'
          + r.celdas.map(function (v) { return '<td class="ipt-num" style="color:' + col + '">' + sg + geaFmt(v) + '</td>'; }).join("")
          + '<td class="ipt-num" style="font-weight:800;color:' + col + '">' + sg + geaFmt(r.total) + '</td></tr>';
      }).join("")
    + '</tbody></table></div></div>';
  return h;
}

// ── PDF de la torre ──────────────────────────────────────────────────────
// Pedido de Marcelo, 15/12/2026: un PDF solo de la torre, en tres partes:
// cómo se pagó, cómo se debería haber pagado y cómo se va a devolver.
// A4 vertical, con los mismos helpers de tabla que el informe anual.
function geaPdfTorre() {
  if (!window.jspdf) { alert("La librería PDF aún se está cargando. Esperá un segundo y volvé a intentar."); return; }
  var R = geaTorreDeuda();
  if (!R || !R.filas.length) { alert("Todavía no hay cuotas de la torre cargadas: subí los PDF Detalle de liquidación (DLQ9042P…)."); return; }
  var dlq = geaLoad().dlq || {};
  var T = geaTorreDatos(geaCalcAnio(geaAnio || new Date().getFullYear()));
  var doc = new window.jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  var PW = doc.internal.pageSize.getWidth(), PH = doc.internal.pageSize.getHeight();
  var LM = 12, RM = PW - 12, AW = RM - LM, y;
  var VERDE = [22, 107, 58], OCRE = [146, 97, 15], ROJO = [177, 58, 44], GRIS = [110, 110, 100], TINTA = [31, 58, 46];
  var M = function (n) { return geaMil(n); };
  var hoy = new Date();
  var fechaTxt = ("0" + hoy.getDate()).slice(-2) + "/" + ("0" + (hoy.getMonth() + 1)).slice(-2) + "/" + hoy.getFullYear();
  var nuevaHoja = function () { doc.addPage(); y = 16; };
  var titulo = function (t, need) {
    if (y + (need || 18) > PH - 14) nuevaHoja();
    doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(TINTA[0], TINTA[1], TINTA[2]);
    doc.text(geaPdfTxt(t), LM, y); y += 2;
    doc.setDrawColor(TINTA[0], TINTA[1], TINTA[2]); doc.setLineWidth(0.3); doc.line(LM, y, RM, y); y += 5;
    doc.setTextColor(0, 0, 0);
  };
  var sub = function (t, need) {
    if (y + (need || 14) > PH - 14) nuevaHoja();
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.6); doc.setTextColor(TINTA[0], TINTA[1], TINTA[2]);
    doc.text(geaPdfTxt(t), LM, y); y += 3.6;
    doc.setTextColor(0, 0, 0);
  };
  var parrafo = function (t, fs, col) {
    doc.setFont("helvetica", "normal"); doc.setFontSize(fs || 8);
    var c0 = col || GRIS; doc.setTextColor(c0[0], c0[1], c0[2]);
    var ls = doc.splitTextToSize(geaPdfTxt(t), AW);
    if (y + ls.length * 3.6 > PH - 14) nuevaHoja();
    doc.text(ls, LM, y); y += ls.length * ((fs || 8) * 0.42) + 2;
    doc.setTextColor(0, 0, 0);
  };
  var kpis = function (lista) {
    var n = lista.length, gap = 3, w = (AW - gap * (n - 1)) / n;
    if (y + 22 > PH - 14) nuevaHoja();
    lista.forEach(function (k, i) {
      var x = LM + i * (w + gap);
      doc.setFillColor(244, 242, 236); doc.setDrawColor(210, 205, 190); doc.setLineWidth(0.2);
      doc.roundedRect(x, y, w, 18, 1.5, 1.5, "FD");
      doc.setFont("helvetica", "normal"); doc.setFontSize(6.2); doc.setTextColor(90, 90, 90);
      doc.text(doc.splitTextToSize(geaPdfTxt(k[0]).toUpperCase(), w - 5)[0], x + 2.5, y + 4.6);
      var col = k[3] || TINTA;
      doc.setFont("helvetica", "bold"); doc.setFontSize(11.5); doc.setTextColor(col[0], col[1], col[2]);
      doc.text(geaPdfTxt(k[1]), x + 2.5, y + 10.8);
      doc.setFont("helvetica", "normal"); doc.setFontSize(6); doc.setTextColor(90, 90, 90);
      doc.text(doc.splitTextToSize(geaPdfTxt(k[2] || ""), w - 5)[0], x + 2.5, y + 15);
    });
    doc.setTextColor(0, 0, 0);
    y += 23;
  };
  var tabla = function (cols, filas, need) {
    var W = cols.reduce(function (s, c) { return s + c.w; }, 0);
    if (W > AW) cols = cols.map(function (c) { var r = {}; for (var k in c) r[k] = c[k]; r.w = c.w * AW / W; return r; });
    if (y + (need || 30) > PH - 14) nuevaHoja();
    y = geaPdfTabla(doc, LM, y, cols, filas, { rh: 5.6, fs: 7.4 }) + 5;
  };
  var duenosTxt = R.socios.map(geaNombre).join(", ").replace(/, ([^,]*)$/, " y $1");
  var primera = R.filas[0].ym, ultima = R.filas[R.filas.length - 1].ym;
  var iguales = R.socios.every(function (k) { return Math.abs(R.deuda[k] - R.deuda[R.socios[0]]) < 1; });

  // ── Encabezado ──
  doc.setFillColor(TINTA[0], TINTA[1], TINTA[2]); doc.rect(0, 0, PW, 14, "F");
  doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(12);
  doc.text(geaPdfTxt("CEOT  ·  Torre de laparoscopía (Storz)"), LM, 9.2);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8);
  doc.text("Generado el " + fechaTxt, RM, 9.2, { align: "right" });
  doc.setTextColor(0, 0, 0);
  y = 22;
  parrafo("La torre es de " + duenosTxt + ". La Clínica Colón la cobra descontándola de la liquidación de la cuenta CEOT (9042): \"Compra Equipo Laparoscopía\" es la cuota y \"Gastos Torre Laparoscopía\" un gasto fijo, los dos en \"Cobertura de egresos\" del Detalle de liquidación. "
    + "Liquidaciones con cuota: " + geaYmNombre(primera) + (primera !== ultima ? " a " + geaYmNombre(ultima) : "") + " (" + R.filas.length + ").", 8.2);
  kpis([
    ["Descontado por la clínica", "$ " + M(R.tot), R.filas.length + " liquidaciones"],
    ["Pusieron los dueños", "$ " + M(R.tot - R.totAjenos), Math.round((R.tot - R.totAjenos) / R.tot * 100) + "% del total"],
    ["Pusieron los demás socios", "$ " + M(R.totAjenos), Math.round(R.totAjenos / R.tot * 100) + "% del total", OCRE],
    ["Tienen que devolver los dueños", "$ " + M(R.totDeuda), "$ " + M(R.totDeuda / R.n) + " cada uno" + (iguales ? "" : " (promedio)"), ROJO]
  ]);

  // ── 1. Cómo se pagó ──
  titulo("1. Cómo se pagó", 60);
  parrafo("La clínica descuenta la torre de la cuenta CEOT, que es de toda la sociedad. Por eso se le descontó a todos los socios por igual: cada mes, cada socio puso la cuota dividida por "
    + geaTdSociosTxt(R) + ". Los dueños pusieron lo mismo que cualquier otro socio.");
  tabla([{ t: "Liquidación", w: 22, al: "l" }, { t: "Cuota compra", w: 26 }, { t: "Gasto torre", w: 22 }, { t: "Total descontado", w: 28 }, { t: "Socios", w: 14 },
    { t: "Puso cada socio", w: 26 }, { t: "Pusieron los dueños", w: 30 }, { t: "Pusieron los demás", w: 30 }],
    R.filas.map(function (f) {
      var x = dlq[f.ym] || {};
      return { c: [geaYmCorto(f.ym), x.compra ? M(x.compra) : "-", x.torre ? M(x.torre) : "-", M(f.X), String(f.nSocios), M(f.cada), M(f.duenos), M(f.ajenos)] };
    }).concat([{ c: ["TOTAL", M(R.filas.reduce(function (s, f) { return s + ((dlq[f.ym] || {}).compra || 0); }, 0)), M(R.filas.reduce(function (s, f) { return s + ((dlq[f.ym] || {}).torre || 0); }, 0)),
      M(R.tot), "", "", M(R.tot - R.totAjenos), M(R.totAjenos)], b: true, linea: true }]), 40);
  if (T && T.huecos.length) parrafo("! Sin cuota descontada en " + T.huecos.map(geaYmCorto).join(", ") + " (o falta subir ese PDF): conviene preguntarle a la clínica si esa cuota se cobra más adelante.", 7.6, OCRE);
  if (T && T.tot.exp) parrafo("Las expensas ($ " + M(T.tot.exp) + " en total) también las descuenta la clínica en ese bloque, pero no son de la torre: no están en estas cuentas.", 7.2);
  sub("Lo que puso cada socio en total", 40);
  var todos = R.socios.concat(R.ajenos);
  tabla([{ t: "Socio", w: 60, al: "l" }, { t: "", w: 30, al: "l" }, { t: "Puso de la torre", w: 40 }, { t: "% del total", w: 28 }],
    todos.map(function (k) {
      var d = R.socios.indexOf(k) >= 0;
      return { c: [geaNombre(k), d ? "dueño" : "", M(R.pago[k] || 0), ((R.pago[k] || 0) / R.tot * 100).toFixed(1).replace(".", ",") + "%"], fill: d ? [232, 236, 228] : null };
    }).concat([{ c: ["Total", "", M(R.tot), "100%"], b: true, linea: true }]), 30);

  // ── 2. Cómo se debería haber pagado ──
  titulo("2. Cómo se debería haber pagado", 60);
  parrafo("El equipo es de " + duenosTxt + ": la torre la tendrían que haber pagado solo ellos, en partes iguales (1/" + R.n + " cada uno). Los demás socios no tendrían que haber puesto nada.");
  tabla([{ t: "Dueño", w: 50, al: "l" }, { t: "Le tocaba pagar", w: 40 }, { t: "Pagó", w: 40 }, { t: "Le falta pagar", w: 40 }],
    R.socios.map(function (k) {
      return { c: [geaNombre(k), M(R.tot / R.n), M(R.pago[k] || 0), M(R.deuda[k])], col: [null, null, null, ROJO] };
    }).concat([{ c: ["Total", M(R.tot), M(R.tot - R.totAjenos), M(R.totDeuda)], b: true, linea: true }]), 30);
  sub("Mes por mes", 40);
  tabla([{ t: "Liquidación", w: 24, al: "l" }, { t: "Total descontado", w: 30 }, { t: "Le tocaba a cada dueño", w: 36 }, { t: "Puso cada dueño", w: 30 }, { t: "Le faltó a cada dueño", w: 34 }, { t: "Pusieron de más los demás", w: 36 }],
    R.filas.map(function (f) { return { c: [geaYmCorto(f.ym), M(f.X), M(f.X / R.n), M(f.cada), M(f.X / R.n - f.cada), M(f.ajenos)] }; })
      .concat([{ c: ["Total", M(R.tot), M(R.tot / R.n), M(R.pago[R.socios[0]] || 0), M(R.deuda[R.socios[0]]), M(R.totAjenos)], b: true, linea: true }]), 40);

  // ── 3. Cómo se va a devolver ──
  var P = REINTEGRO_TORRE, src = P ? { paga: P.paga, recibe: P.recibe } : geaTdCalculado(R);
  var dev = geaTdDevolucion(src), duenosP = Object.keys(src.paga), recibenP = Object.keys(src.recibe).sort();
  var totRec = 0; recibenP.forEach(function (k) { totRec += src.recibe[k]; });
  var totPag = 0; duenosP.forEach(function (d) { totPag += src.paga[d]; });
  var igualesP = duenosP.every(function (d) { return Math.abs(src.paga[d] - src.paga[duenosP[0]]) < 1; });
  titulo("3. Cómo se va a devolver", 70);
  parrafo("Cada uno de los demás socios recupera lo que puso, y lo pagan los dueños: "
    + (igualesP ? "cada dueño le devuelve a cada uno un tercio." : "cada dueño, en proporción a lo que le falta pagar.")
    + " Así, al final, cada dueño termina pagando su parte de la torre y los demás, nada.");
  if (P && Math.abs(totRec - R.totAjenos) > 1) parrafo("! El plan se armó con $ " + M(totRec) + " para devolver; con los Detalle de liquidación cargados en el panel da $ " + M(R.totAjenos) + " (diferencia $ " + M(totRec - R.totAjenos) + ").", 7.6, OCRE);
  var colsD = [{ t: "Le devuelven a", w: 44, al: "l" }, { t: "Total", w: 28 }]
    .concat(duenosP.map(function (d) { return { t: "Paga " + geaNombre(d), w: 33 }; }));
  var totD = {}; duenosP.forEach(function (d) { totD[d] = 0; });
  var filasD = recibenP.map(function (k) {
    return { c: [geaNombre(k), M(src.recibe[k])].concat(duenosP.map(function (d) { totD[d] += dev[k][d]; return M(dev[k][d]); })) };
  });
  filasD.push({ c: ["Total", M(totRec)].concat(duenosP.map(function (d) { return M(totD[d]); })), b: true, linea: true });
  tabla(colsD, filasD, 60);
  if (P) {
    var TP = geaRtTabla(P), ultP = TP.cuotas[TP.cuotas.length - 1];
    sub("Plan de cuotas: " + P.cuotas + " cuota" + (P.cuotas === 1 ? "" : "s") + (P.pausado ? " (en pausa, sin fecha de inicio)" : ", de " + periodoNombre(P.desde) + (P.cuotas > 1 && ultP.pid ? " a " + periodoNombre(ultP.pid) : "")), 26 + (TP.filas.length + 1) * 5.6);
    if (P.pausado) parrafo("Por ahora no se descuenta ni se suma nada.", 7.6, OCRE);
    parrafo((P.pausado ? "Cuando se reanude, cada" : "Cada") + " mes se descuenta del neto de cada dueño y se suma al neto de cada socio, después de IIBB, CPSM y retención (como el Préstamo Casa). En el portal de cada uno sale como \"Reintegro torre\".", 7.4);
    var wN = 44, wT = 28, wC = Math.min(30, (AW - wN - wT) / TP.cuotas.length);
    tabla([{ t: "Socio", w: wN, al: "l" }].concat(TP.cuotas.map(function (c) { return { t: c.pid && !P.pausado ? periodoNombre(c.pid) : "Cuota " + c.n, w: wC }; })).concat([{ t: "Total", w: wT }]),
      TP.filas.map(function (r) {
        var sg = r.paga ? "- " : "+ ", col = r.paga ? ROJO : VERDE, cc = [null];
        TP.cuotas.forEach(function () { cc.push(col); }); cc.push(col);
        return { c: [geaNombre(r.k) + (r.paga ? " (paga)" : "")].concat(r.celdas.map(function (v) { return sg + M(v); })).concat([sg + M(r.total)]), col: cc, fill: r.paga ? [246, 232, 228] : null };
      }), 50);
  } else {
    sub("Lo que paga cada dueño", 30);
    tabla([{ t: "Dueño", w: 50, al: "l" }, { t: "Paga en total", w: 40 }, { t: "A cuántos socios", w: 34 }],
      duenosP.map(function (d) { return { c: [geaNombre(d), M(src.paga[d]), String(recibenP.length)], col: [null, ROJO, null] }; })
        .concat([{ c: ["Total", M(totPag), ""], b: true, linea: true }]), 26);
    parrafo("Todavía no se armó el plan de cuotas (Gasto de Equipos > informe anual > la torre > Plan de reintegro).", 7.4, OCRE);
  }
  sub("De acá en adelante", 20);
  parrafo("Para que la sociedad no siga pagando la torre, cada mes la cuota se carga en \"Otros gastos del mes\" del importador, repartida solo entre " + duenosTxt + ". "
    + "Mientras tanto, cada liquidación nueva con cuota que la clínica descuente a la sociedad suma a lo que hay que devolver.");
  if (R.yaCargados.length) parrafo("! En " + R.yaCargados.map(geaYmCorto).join(", ") + " la torre también se cargó en \"Otros gastos del mes\" del importador: esos meses ya se les descontó a los dueños. Revisar antes de devolver, para no cobrarla dos veces.", 7.6, OCRE);

  // ── A tener en cuenta ──
  titulo("A tener en cuenta", 30);
  [
    "No se resta lo que los demás socios les pagan a los dueños como gasto de equipo (GAS. EQUIPO) cuando usan la torre: eso es el uso del equipo, no su compra.",
    "El precio total de la torre, la cantidad de cuotas y si hubo un anticipo no figuran en los PDF de la clínica: sin esos datos no se puede calcular cuánto falta pagar de la torre.",
    "Los montos salen de los Detalle de liquidación (DLQ9042P) que se subieron al panel. Si falta alguno, la cuota de ese mes no está en las cuentas."
  ].forEach(function (t) { parrafo("• " + t, 7.6); });

  // ── Pie ──
  var np = doc.internal.getNumberOfPages();
  for (var i = 1; i <= np; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(130, 130, 120);
    doc.text(geaPdfTxt("CEOT · Torre de laparoscopía · informe interno"), LM, PH - 7);
    doc.text("Página " + i + " de " + np, RM, PH - 7, { align: "right" });
  }
  doc.save("Torre de laparoscopia.pdf");
}
