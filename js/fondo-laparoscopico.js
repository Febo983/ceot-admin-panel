// ══════ FONDO DE GASTOS LAPAROSCÓPICOS ═══════════════════════════════
// Pedido de Marcelo, 14/12/2026: "a partir de algún momento, los honorarios de
// gastos de equipo de los profesionales NO dueños van a pasar a un fondo (para
// gastos laparoscópicos) y no repartirse entre dueños".
//
// Hasta ahora el importador (billingDesdeRegistros) suma el GAS. EQUIPO neto de
// los que no son dueños, en tercios, a la facturación de Trivellini, Corelich y
// Deganutti, y los cheques se reparten según esa facturación. Con el fondo
// activo, desde el período elegido:
//   · ese GAS. EQUIPO NO se suma a los dueños;
//   · en el reparto de cada cheque (OSDE y Colón) la parte proporcional a ese
//     importe se separa ANTES de repartir: no se le paga a nadie y queda
//     registrada acá como ingreso del fondo (en plata neta, la misma cuenta
//     que el resto de los profesionales: cheque × 0,96 × facturación / total).
//   · lo de ART sigue igual (45/45/10), y lo propio de cada dueño es suyo.
// El fondo se usa para gastos laparoscópicos: cada gasto se registra con
// fecha, monto y motivo; el saldo es ingresos − gastos. Nada se borra
// (un gasto se anula y queda en el historial), igual que el Fondo CEOT.
//
// Una sola clave sincronizada (localStorage + Sheet), "ceot_fondo_lap":
//   { cfg: { desde: id de período ("enero2027") o "" = apagado, ts, hist: [{desde, cuando}] },
//     periodos: { idPeriodo: { mesColon, billOsde, billDif, porProf, osde, colon, chequesColon, actualizado } },
//     gastos: [{ id, fecha, monto, motivo, anulado, creado, actualizado }] }
// El idPeriodo es el "Mes a importar" del importador (pestaña de Diferidos/OSDE).

var FLAP_KEY = "ceot_fondo_lap";
var flapData = null, flapPulled = false;

function flapVacio() { return { cfg: { desde: "", ts: 0, hist: [] }, periodos: {}, gastos: [] }; }
function flapNormalizar(x) {
  var d = (x && typeof x === "object") ? x : {};
  if (!d.cfg) d.cfg = { desde: "", ts: 0, hist: [] };
  if (!d.cfg.hist) d.cfg.hist = [];
  if (!d.periodos) d.periodos = {};
  if (!d.gastos) d.gastos = [];
  return d;
}
// Une dos copias sin perder nada: config por ts, períodos por "actualizado",
// gastos por id (gana el "actualizado" más nuevo, ej. una anulación).
function flapMerge(a, b) {
  a = flapNormalizar(a); b = flapNormalizar(b);
  var out = flapVacio();
  out.cfg = (b.cfg.ts || 0) > (a.cfg.ts || 0) ? b.cfg : a.cfg;
  [a.periodos, b.periodos].forEach(function (ps) {
    Object.keys(ps).forEach(function (p) {
      var x = out.periodos[p], y = ps[p];
      if (!x || String(y.actualizado || "") > String(x.actualizado || "")) out.periodos[p] = y;
    });
  });
  var porId = {}, orden = [];
  a.gastos.concat(b.gastos).forEach(function (g) {
    if (!g || !g.id) return;
    if (!porId[g.id]) { porId[g.id] = g; orden.push(g.id); return; }
    if (String(g.actualizado || "") > String(porId[g.id].actualizado || "")) porId[g.id] = g;
  });
  out.gastos = orden.map(function (id) { return porId[id]; });
  return out;
}
function flapCargar(onDone) {
  var local = null;
  try { local = JSON.parse(localStorage.getItem(FLAP_KEY) || "null"); } catch (e) {}
  flapData = flapMerge(flapData, local);
  if (!flapPulled && typeof syncPull === "function") {
    flapPulled = true;
    syncPull(FLAP_KEY, function () {
      var srv = null;
      try { srv = JSON.parse(localStorage.getItem(FLAP_KEY) || "null"); } catch (e) {}
      var antes = JSON.stringify(flapData);
      flapData = flapMerge(flapData, srv);
      var unido = JSON.stringify(flapData);
      // Lo que tenía esta PC y el Sheet no: se vuelve a subir.
      if (unido !== JSON.stringify(flapNormalizar(srv))) { try { localStorage.setItem(FLAP_KEY, unido); } catch (e) {} syncPush(FLAP_KEY); }
      if (unido !== antes && onDone) onDone();
    });
  }
  return flapData;
}
function flapGuardar() {
  try { localStorage.setItem(FLAP_KEY, JSON.stringify(flapData)); } catch (e) {}
  if (typeof syncPush === "function") syncPush(FLAP_KEY);
}

// ── Configuración ──
function flapDesde() { return flapCargar().cfg.desde || ""; }
// ¿El fondo se aplica a la liquidación que se carga en este período?
function flapActivo(periodoId) {
  var desde = flapDesde();
  if (!desde || !periodoId || typeof PERIODOS_TODOS === "undefined") return false;
  var i = PERIODOS_TODOS.indexOf(periodoId), j = PERIODOS_TODOS.indexOf(desde);
  return i >= 0 && j >= 0 && i >= j;
}
function flapSetDesde(desde) {
  var d = flapCargar();
  d.cfg = { desde: desde || "", ts: Date.now(), hist: (d.cfg.hist || []).concat([{ desde: desde || "", cuando: new Date().toISOString() }]) };
  flapGuardar();
}

// ── Ingresos (los escribe el importador al grabar en el Sheet) ──
// campo: "osde" o "colon"; datos: { mesColon, billOsde, billDif, porProf, osde | colon, chequesColon }
function flapGuardarIngreso(periodoId, datos) {
  if (!periodoId) return;
  var d = flapCargar();
  var e = Object.assign({}, d.periodos[periodoId] || {}, datos, { actualizado: new Date().toISOString() });
  d.periodos[periodoId] = e;
  flapGuardar();
}
function flapIngresado() {
  var d = flapCargar();
  return Object.keys(d.periodos).reduce(function (s, p) { var e = d.periodos[p]; return s + (e.osde || 0) + (e.colon || 0); }, 0);
}
function flapGastado() {
  return flapCargar().gastos.reduce(function (s, g) { return s + (g.anulado ? 0 : (g.monto || 0)); }, 0);
}

// ── Gastos pagados con el fondo ──
function flapAgregarGasto() {
  var f = document.getElementById("flapGFecha"), m = document.getElementById("flapGMonto"), mo = document.getElementById("flapGMotivo");
  var monto = typeof parsearMontoImp === "function" ? parsearMontoImp(m.value) : parseFloat(String(m.value).replace(/\./g, "").replace(",", "."));
  if (!(monto > 0)) { alert("Poné el monto del gasto."); return; }
  if (!mo.value.trim()) { alert("Poné en qué se gastó (motivo)."); return; }
  var ahora = new Date().toISOString();
  flapCargar().gastos.push({ id: "flg_" + Date.now(), fecha: f.value, monto: Math.round(monto * 100) / 100, motivo: mo.value.trim(), creado: ahora, actualizado: ahora });
  flapGuardar();
  flapRepintar();
}
function flapAnularGasto(id, anular) {
  if (anular && !confirm("¿Anular este gasto? Deja de restar del saldo, pero queda en el historial.")) return;
  flapCargar().gastos.forEach(function (g) { if (g.id === id) { g.anulado = !!anular; g.actualizado = new Date().toISOString(); } });
  flapGuardar();
  flapRepintar();
}
function flapRepintar() { if (document.getElementById("geaRoot") && typeof renderGastoEquipoAnual === "function") renderGastoEquipoAnual(geaAnio); }

// ── Activar / desactivar desde la pantalla ──
function flapActivarDesdeForm() {
  var sel = document.getElementById("flapDesdeSel");
  if (!sel || !sel.value) return;
  var nom = typeof periodoNombre === "function" ? periodoNombre(sel.value) : sel.value;
  if (!confirm("Desde la liquidación que se carga en " + nom + ", el gasto de equipo de los profesionales que NO son dueños va al Fondo de gastos laparoscópicos y deja de repartirse entre Trivellini, Corelich y Deganutti.\n\nLo que ya está cargado en el Sheet no cambia. Si reimportás un mes desde " + nom + " en adelante, se recalcula con el fondo.\n\n¿Activar?")) return;
  flapSetDesde(sel.value);
  flapRepintar();
}
function flapDesactivar() {
  if (!confirm("¿Desactivar el fondo? Las próximas liquidaciones vuelven a repartir el gasto de equipo de los no dueños entre los 3 dueños. Lo que ya ingresó al fondo queda registrado.")) return;
  flapSetDesde("");
  flapRepintar();
}

function flapFmt(n) { return (typeof fmtImp === "function") ? fmtImp(n) : "$ " + Math.round(n || 0).toLocaleString("es-AR"); }
function flapEsc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

// Sección para la pantalla de Gastos de equipo (anual).
function flapSeccionHtml() {
  var d = flapCargar(function () { flapRepintar(); });
  var desde = d.cfg.desde || "";
  var card = "margin-top:12px;background:var(--co-card,#fbf8f0);border:2px solid " + (desde ? "#16a34a" : "var(--co-line,#d9d0b8)") + ";border-radius:10px;padding:12px";
  var dim = "color:var(--co-ink-dim,#6b6a5a)";
  var btn = "padding:6px 11px;border-radius:8px;border:1px solid var(--co-line,#d9d0b8);background:var(--co-card,#fbf8f0);font-size:.72rem;font-weight:700;cursor:pointer;font-family:inherit";
  var nom = function (id) { return typeof periodoNombre === "function" ? periodoNombre(id) : id; };
  var h = '<div style="' + card + '"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">'
    + '<div style="font-weight:800;font-size:.85rem">🩺 Fondo de gastos laparoscópicos</div>'
    + (desde ? '<span style="background:#16a34a;color:#fff;border-radius:999px;padding:3px 10px;font-size:.68rem;font-weight:800">ACTIVO desde ' + flapEsc(nom(desde)) + '</span>'
             : '<span style="background:rgba(32,36,31,.1);border-radius:999px;padding:3px 10px;font-size:.68rem;font-weight:800">APAGADO — hoy se reparte entre los 3 dueños</span>')
    + '</div>'
    + '<div style="font-size:.7rem;' + dim + ';margin:6px 0 8px">Cuando está activo, el gasto de equipo que cobran los profesionales que <b>no son dueños</b> deja de repartirse entre Trivellini, Corelich y Deganutti: '
    + 'al importar la liquidación, su parte de los cheques (OSDE y Colón) se separa antes del reparto, no se le paga a nadie y entra a este fondo. Lo propio de cada dueño y lo de ART (45/45/10) siguen igual. '
    + 'Se aplica a las liquidaciones que se carguen en el mes elegido (el "Mes a importar" del importador) o después; lo que ya está cargado no cambia.</div>';
  var opts = (typeof PERIODOS_TODOS !== "undefined" ? PERIODOS_TODOS : []).map(function (id) {
    return '<option value="' + id + '"' + (id === desde ? " selected" : "") + '>' + flapEsc(nom(id)) + '</option>';
  }).join("");
  h += '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;font-size:.72rem">'
    + '<span>' + (desde ? 'Cambiar desde:' : 'Activar desde la liquidación que se carga en:') + '</span>'
    + '<select id="flapDesdeSel" style="' + btn + ';font-weight:600">' + opts + '</select>'
    + '<button onclick="flapActivarDesdeForm()" style="' + btn + ';background:#1f3a2e;color:#fff;border-color:#1f3a2e">' + (desde ? 'Cambiar' : 'Activar el fondo') + '</button>'
    + (desde ? '<button onclick="flapDesactivar()" style="' + btn + ';color:#b13a2c">Desactivar</button>' : '')
    + '</div>';

  var periodos = Object.keys(d.periodos).filter(function (p) { var e = d.periodos[p]; return (e.osde || 0) || (e.colon || 0) || (e.billDif || 0) || (e.billOsde || 0); })
    .sort(function (a, b) { return PERIODOS_TODOS.indexOf(a) - PERIODOS_TODOS.indexOf(b); });
  if (!desde && !periodos.length && !d.gastos.length) return h + '</div>';

  var ing = flapIngresado(), gas = flapGastado(), saldo = ing - gas;
  var kpi = function (l, v, col) { return '<div style="flex:1;min-width:140px;padding:8px 10px;background:rgba(32,36,31,.05);border-radius:8px"><div style="font-size:.62rem;' + dim + ';text-transform:uppercase">' + l + '</div><div style="font-size:1.05rem;font-weight:800;color:' + (col || "inherit") + '">' + v + '</div></div>'; };
  h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px">' + kpi("Saldo del fondo", flapFmt(saldo), saldo >= 0 ? "#1f3a2e" : "#b13a2c") + kpi("Ingresado", flapFmt(ing)) + kpi("Gastado", gas ? "− " + flapFmt(gas) : flapFmt(0), "#b13a2c") + '</div>';

  // Ingresos por período
  h += '<div style="font-weight:800;font-size:.76rem;margin-top:12px">Ingresos por liquidación</div>';
  if (!periodos.length) h += '<div style="font-size:.7rem;' + dim + ';font-style:italic">Todavía no entró nada: se completa solo al cargar en el Sheet la primera liquidación desde ' + flapEsc(nom(desde)) + '.</div>';
  else {
    var acum = 0;
    h += '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th style="text-align:left">Mes (pestaña)</th><th>Facturado no dueños</th><th>Del cheque OSDE</th><th>De los cheques Colón</th><th>Total</th><th>Acumulado</th><th style="text-align:left">Quiénes</th></tr></thead><tbody>'
      + periodos.map(function (p) {
          var e = d.periodos[p], t = (e.osde || 0) + (e.colon || 0); acum += t;
          var quien = Object.keys(e.porProf || {}).sort(function (a, b) { return e.porProf[b] - e.porProf[a]; }).map(function (k) { return k + " " + flapFmt(e.porProf[k]); }).join(" · ");
          return '<tr><td style="text-align:left">' + flapEsc(nom(p)) + '</td><td class="ipt-num">' + flapFmt((e.billOsde || 0) + (e.billDif || 0)) + '</td>'
            + '<td class="ipt-num">' + (e.osde != null ? flapFmt(e.osde) : '<span style="' + dim + '">falta cargar OSDE</span>') + '</td>'
            + '<td class="ipt-num">' + (e.colon != null ? flapFmt(e.colon) : '<span style="' + dim + '">faltan los cheques</span>') + '</td>'
            + '<td class="ipt-num" style="font-weight:800">' + flapFmt(t) + '</td><td class="ipt-num" style="font-weight:800;color:#1f3a2e">' + flapFmt(acum) + '</td>'
            + '<td style="text-align:left;font-size:.64rem;' + dim + '">' + flapEsc(quien) + '</td></tr>';
        }).join("") + '</tbody></table></div>';
  }

  // Gastos
  var hoy = new Date().toISOString().slice(0, 10);
  var inp = "padding:6px 8px;border:1px solid rgba(32,36,31,.2);border-radius:6px;font-family:inherit;font-size:.75rem";
  h += '<div style="font-weight:800;font-size:.76rem;margin-top:12px">Gastos pagados con el fondo</div>'
    + '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:6px 0">'
    + '<input type="date" id="flapGFecha" value="' + hoy + '" style="' + inp + '">'
    + '<input type="text" inputmode="decimal" id="flapGMonto" placeholder="Monto $" style="' + inp + ';width:120px;text-align:right">'
    + '<input type="text" id="flapGMotivo" placeholder="Motivo (ej. arreglo de óptica, cuota de la torre)" style="' + inp + ';flex:1;min-width:220px">'
    + '<button onclick="flapAgregarGasto()" style="' + btn + ';background:#1f3a2e;color:#fff;border-color:#1f3a2e">Registrar gasto</button></div>';
  var gastos = d.gastos.slice().sort(function (a, b) { return String(b.fecha).localeCompare(String(a.fecha)); });
  if (gastos.length) {
    h += '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th style="text-align:left">Fecha</th><th style="text-align:left">Motivo</th><th>Monto</th><th></th></tr></thead><tbody>'
      + gastos.map(function (g) {
          var f = String(g.fecha || "").split("-").reverse().join("/");
          return '<tr' + (g.anulado ? ' style="opacity:.45;text-decoration:line-through"' : '') + '><td style="text-align:left">' + flapEsc(f) + '</td><td style="text-align:left">' + flapEsc(g.motivo) + '</td>'
            + '<td class="ipt-num">' + flapFmt(g.monto) + '</td><td><a href="javascript:void(0)" onclick="flapAnularGasto(\'' + g.id + '\',' + (!g.anulado) + ')" style="font-size:.66rem;color:' + (g.anulado ? '#1f3a2e' : '#b13a2c') + '">' + (g.anulado ? 'reactivar' : 'anular') + '</a></td></tr>';
        }).join("") + '</tbody></table></div>';
  }
  return h + '</div>';
}
