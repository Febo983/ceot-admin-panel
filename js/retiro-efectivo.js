// ═══════════════════════════════════════════════════════════════════
// retiro-efectivo.js — Retiro de efectivo de fin de mes (Casa).
// Pedido de Marcelo, 14/12/2026.
//
// La última semana de cada mes Marcelo saca del banco todo lo que se paga en
// billetes el mes siguiente. El retiro de fin de MES cubre el bloque del MES
// SIGUIENTE de la planilla "Gastos y Pagos" (fin de diciembre → bloque
// "enero 2027": Sueldo B de diciembre + servicios de enero):
//
//   + Sueldo B de cada persona (del bloque; si todavía no está cargado, se
//     estima con la planilla de horarios igual que Aguinaldo: horas × tarifa
//     + facturación o mensualidad).
//   + Aguinaldo B (en junio y diciembre, del módulo Aguinaldo).
//   + Servicios con método "Efectivo" y "Pago fácil" del bloque (si falta el
//     importe, el último conocido del mismo rubro, marcado como estimado).
//   + Fondo caja chica (del bloque o el último conocido).
//   − Efectivo que dejaron Fisser / Guilera (Gastos A en billetes): filas
//     "EFECTIVO FISSER" / "EFECTIVO GUILERA" en el bloque del mes en curso
//     (gpParse → porMes[id].recibido).
//
// Además lista todo lo que falta completar en la planilla (bloques sin crear,
// importes y métodos vacíos, Sueldo B estimado) y guarda el retiro hecho
// (fecha y monto) en localStorage["ceot_retiros"], sincronizado. El panel no
// escribe en la planilla: deja la fila lista para copiar y pegar.
// Usa gastos-obra.js (GP_DATA, gpFetch, gpGrupoPago…), sueldo-b.js,
// presentacion.js (premYm*) y aguinaldo.js (horarios, aguCalc). Va después.
// ═══════════════════════════════════════════════════════════════════

var RET_KEY = "ceot_retiros";
var retData = null;
var retYmActual = null;
var retSyncIniciado = false;
var retPushTimer = null;
var RET_REDONDEO = 10000;   // se redondea hacia arriba a billetes de $10.000

var RET_BTN = "padding:6px 11px;border-radius:8px;border:1px solid var(--co-line,#d9d0b8);background:var(--co-card,#fbf8f0);color:var(--co-ink,#20241f);font-size:0.72rem;font-weight:600;cursor:pointer;font-family:inherit";
var RET_DIM = "color:var(--co-ink-dim,#6b6a5a)";
var RET_CARD = "margin-top:12px;background:var(--co-card,#fbf8f0);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;padding:12px";

/* ---------- ESTADO + SYNC ---------- */
function retLoad() {
  if (retData) return retData;
  try { retData = JSON.parse(localStorage.getItem(RET_KEY) || "null"); } catch (e) { retData = null; }
  if (!retData || typeof retData !== "object") retData = {};
  if (!retData.porMes) retData.porMes = {};
  return retData;
}
function retSave() {
  retLoad().ts = Date.now();
  try { localStorage.setItem(RET_KEY, JSON.stringify(retData)); } catch (e) {}
  clearTimeout(retPushTimer);
  retPushTimer = setTimeout(function () { if (typeof syncPush === "function") syncPush(RET_KEY); }, 800);
}
function retSyncIniciar() {
  if (retSyncIniciado || typeof syncPull !== "function") return;
  retSyncIniciado = true;
  syncPull(RET_KEY, function () {
    var srv = null;
    try { srv = JSON.parse(localStorage.getItem(RET_KEY)); } catch (e) {}
    if (retData && srv && (retData.ts || 0) > (srv.ts || 0)) {
      try { localStorage.setItem(RET_KEY, JSON.stringify(retData)); } catch (e) {}
      syncPush(RET_KEY);
      return;
    }
    retData = null;
    if (document.getElementById("retRoot")) renderRetiroEfectivo(retYmActual);
  }, function () {
    if (localStorage.getItem(RET_KEY)) syncPush(RET_KEY);
  });
}

/* ---------- DATOS DE LA PLANILLA ---------- */
function retHoyYm() {
  var d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}
function retAsegurarGp() {
  if (GP_DATA) return true;
  if (typeof aguGpAsegurar === "function") aguGpAsegurar();
  return false;
}
function retReintentar() {
  aguGpPedido = false; aguGpError = ""; GP_DATA = null;
  renderRetiroEfectivo(retYmActual);
}
function retBloque(ym) { return (GP_DATA && GP_DATA.porMes[premYmId(ym)]) || null; }
function retBloqueReal(ym) { var b = retBloque(ym); return !!(b && !b.proyectado); }
function retImp(f) { return f.importe != null ? f.importe : (f.ref != null ? f.ref : null); }

// Último valor conocido de la caja chica, del bloque ym hacia atrás.
function retCajaChica(ym) {
  var x = ym;
  for (var i = 0; i < 18; i++) {
    var b = retBloque(x);
    if (b && b.sec && b.sec.cajaChica != null) return { monto: b.sec.cajaChica, ym: x };
    x = premYmPrev(x);
  }
  return null;
}

// Sueldo B a pagar con el bloque "cubre" (lo trabajado en "trab").
function retSueldosB(cubre, trab) {
  var b = retBloque(cubre);
  var filas = [];
  if (b && !b.proyectado && (b.emp || []).some(function (e) { return e.sb > 0; })) {
    b.emp.forEach(function (e) { if (e.sb > 0) filas.push({ nombre: gpLimpio(e.nombre), monto: e.sb, fuente: "planilla" }); });
    return { filas: filas, estimado: false };
  }
  // Estimado con horarios: quién cobra B hoy = último bloque con B.
  aguHorasAsegurar(trab);
  var ult = aguUltimoBloque(premYmPrev(cubre));
  var activos = {}, keys = [];
  (ult ? aguBloque(ult) || [] : []).forEach(function (x) {
    keys.push(aguKey(x.nombre));
    if (x.sb > 0) activos[aguKey(x.nombre)] = true;
  });
  var nombres = {};
  (ult ? aguBloque(ult) || [] : []).forEach(function (x) { nombres[aguKey(x.nombre)] = x.nombre; });
  (typeof SB_PERSONAL !== "undefined" ? SB_PERSONAL : []).forEach(function (sp) {
    var k = aguSbKey(sp, keys);
    var e = aguEstimar(sp, trab, !!activos[k]);
    if (e.monto) filas.push({ nombre: nombres[k] || aguSbNombre(sp), monto: e.monto, fuente: "horarios", horas: e.horas });
  });
  return { filas: filas, estimado: true, cargando: !aguHoras.hasOwnProperty(trab), fallo: aguHoras.hasOwnProperty(trab) && !aguHoras[trab] };
}

// Cosas incompletas de un bloque real de la planilla.
function retIncompletos(ym, out) {
  var b = retBloque(ym), nom = premYmNombre(ym);
  if (!b || b.proyectado) { out.push({ tipo: "bloque", txt: "Falta crear el bloque <b>" + nom + "</b> en la planilla." }); return; }
  b.filas.forEach(function (f) {
    var m = String(f.metodo || "").trim();
    if (gpEsDebitoAut(m) || /sin deuda|^[—-]$/i.test(m) || /sin deuda/i.test(f.detalle || "")) return;
    var r = gpLimpio(f.rubro);
    if (!m) out.push({ tipo: "metodo", txt: nom + ": <b>" + premEsc(r) + "</b> sin método de pago." });
    else if (/pendiente|espera|tr[aá]mite/i.test(m)) out.push({ tipo: "pendiente", txt: nom + ": <b>" + premEsc(r) + "</b> figura " + premEsc(gpLimpio(m)) + "." });
    else if (f.importe == null) out.push({ tipo: "importe", txt: nom + ": <b>" + premEsc(r) + "</b> sin importe" + (f.ref != null ? " (último: " + fmt(f.ref) + ")" : "") + "." });
  });
  if (b.sec && b.sec.cajaChica == null) out.push({ tipo: "caja", txt: nom + ": falta el <b>Fondo caja chica</b>." });
  if (!(b.emp || []).some(function (e) { return e.sb > 0; })) out.push({ tipo: "sueldob", txt: nom + ": falta cargar el <b>Sueldo B</b> (se estima con la planilla de horarios)." });
}

/* ---------- CÁLCULO ---------- */
// ym = mes en que se va al banco (fin de mes); cubre = bloque del mes siguiente.
function retCalc(ym) {
  var cubre = aguYmNext(ym);
  var b = retBloque(cubre);
  var c = { ym: ym, cubre: cubre, bloqueReal: retBloqueReal(cubre), efectivo: [], pagofacil: [], estimados: 0 };
  (b ? b.filas : []).forEach(function (f) {
    var g = gpGrupoPago(f.metodo);
    if (g !== "efectivo" && g !== "pagofacil") return;
    var im = retImp(f);
    var it = { rubro: gpLimpio(f.rubro), detalle: gpLimpio(f.detalle), monto: im || 0, estimado: f.importe == null, sinDato: im == null, refMes: f.refMes };
    if (it.estimado) c.estimados++;
    c[g].push(it);
  });
  c.sb = retSueldosB(cubre, ym);
  c.caja = retCajaChica(cubre);
  // Aguinaldo B: el retiro de fin de junio / diciembre lo incluye.
  var mm = ym.slice(5);
  c.agu = null;
  if ((mm === "06" || mm === "12") && typeof aguCalc === "function") {
    var a = aguCalc(ym);
    c.agu = { monto: a.totAguB, n: a.filas.filter(function (r) { return r.aguB > 0; }).length,
      estimado: a.meses.some(function (x) { return !x.cargado; }) };
  }
  var b0 = retBloque(ym);
  c.recibido = (b0 && !b0.proyectado) ? (b0.recibido || []) : [];
  var suma = function (l) { return l.reduce(function (s, x) { return s + (x.monto || 0); }, 0); };
  c.tot = {
    sueldoB: suma(c.sb.filas),
    agu: c.agu ? c.agu.monto : 0,
    efectivo: suma(c.efectivo),
    pagofacil: suma(c.pagofacil),
    caja: c.caja ? c.caja.monto : 0,
    recibido: suma(c.recibido)
  };
  c.total = c.tot.sueldoB + c.tot.agu + c.tot.efectivo + c.tot.pagofacil + c.tot.caja - c.tot.recibido;
  c.redondeado = Math.ceil(Math.max(0, c.total) / RET_REDONDEO) * RET_REDONDEO;
  // Pendientes de la planilla: el bloque del mes, el que se cubre y el anterior.
  c.incompletos = [];
  [premYmPrev(ym), ym, cubre].forEach(function (x) { retIncompletos(x, c.incompletos); });
  return c;
}

/* ---------- RENDER ---------- */
function renderRetiroEfectivo(ym) {
  if (typeof cerrarAdmSidenav === "function") cerrarAdmSidenav();
  if (typeof admDesactivarSidebar === "function") admDesactivarSidebar();
  retSyncIniciar();
  if (!ym) ym = retYmActual || retHoyYm();
  retYmActual = ym;
  var cont = document.getElementById("adm-content");
  var h = '<div id="retRoot">';
  var opts = [];
  for (var i = -3; i <= 2; i++) {
    var x = retHoyYm();
    for (var k = 0; k < Math.abs(i); k++) x = i < 0 ? premYmPrev(x) : aguYmNext(x);
    opts.push(x);
  }
  if (opts.indexOf(ym) === -1) opts.push(ym);
  opts.sort();
  h += '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;flex-wrap:wrap">'
    + '<div class="adm-sec-title" style="margin:0;border:none;padding:0;color:var(--co-ink,#20241f);opacity:.9">💵 Retiro de efectivo</div>'
    + '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">'
    +   '<select onchange="renderRetiroEfectivo(this.value)" style="' + RET_BTN + '">'
    +     opts.map(function (o) { return '<option value="' + o + '"' + (o === ym ? " selected" : "") + '>Fin de ' + premYmNombre(o) + '</option>'; }).join("")
    +   '</select>'
    +   '<button onclick="retRefrescar()" style="' + RET_BTN + '">↻ Actualizar planilla</button>'
    + '</div></div>';

  if (!retAsegurarGp()) {
    h += (aguGpError
      ? '<div style="padding:10px;border-radius:8px;background:rgba(220,38,38,.10);color:#b13a2c;font-size:0.76rem">⚠ ' + premEsc(aguGpError) + ' <button onclick="retReintentar()" style="' + RET_BTN + '">Reintentar</button></div>'
      : '<div style="font-size:0.8rem;' + RET_DIM + ';padding:20px 4px">⏳ Leyendo Gastos y Pagos…</div>') + '</div>';
    cont.innerHTML = h;
    return;
  }

  var c = retCalc(ym);
  h += '<div style="font-size:0.72rem;' + RET_DIM + ';margin-bottom:10px">Lo que se saca la última semana de <b>' + premYmNombre(ym)
    + '</b> para pagar en billetes con el bloque <b>' + premYmNombre(c.cubre) + '</b> de Gastos y Pagos: Sueldo B de ' + premYmNombre(ym)
    + ', servicios en Efectivo y Pago fácil, caja chica' + (c.agu ? ' y aguinaldo B' : '') + ', menos el efectivo que dejaron Fisser / Guilera en ' + premYmNombre(ym) + '.</div>';

  // KPIs
  var reg = retLoad().porMes[ym];
  h += '<div class="adm-kpis" style="flex-wrap:wrap">'
    + presKpi("A retirar", fmt(c.redondeado), "exacto " + fmt(Math.round(c.total)) + " · redondeado a $" + RET_REDONDEO.toLocaleString("es-AR"), "#16a34a")
    + presKpi("Datos estimados", String(c.estimados + (c.sb.estimado ? 1 : 0) + (c.agu && c.agu.estimado ? 1 : 0)),
        c.incompletos.length ? c.incompletos.length + " cosas para completar en la planilla" : "planilla completa", c.incompletos.length ? "#c9933a" : "#16a34a")
    + presKpi("Retiro registrado", reg ? fmt(reg.monto) : "—", reg ? "el " + reg.fecha + (reg.monto !== c.redondeado ? " · dif. " + fmt(reg.monto - c.redondeado) : "") : "todavía no", "#1c78b0")
    + '</div>';

  // Resumen
  var lin = function (lbl, monto, nota, signo) {
    return '<tr><td style="padding:5px 4px">' + lbl + (nota ? ' <span style="font-size:0.66rem;' + RET_DIM + '">' + nota + '</span>' : '') + '</td>'
      + '<td style="padding:5px 4px;text-align:right;font-weight:600' + (signo === "-" ? ';color:#b13a2c' : '') + '">' + (signo === "-" ? "− " : "") + fmt(Math.round(monto)) + '</td></tr>';
  };
  var est = function (cond) { return cond ? '· <span style="color:#c9933a">estimado</span>' : ''; };
  h += '<div style="' + RET_CARD + '"><table style="width:100%;border-collapse:collapse;font-size:0.82rem">'
    + lin("Sueldo B (" + c.sb.filas.length + " personas)", c.tot.sueldoB, est(c.sb.estimado))
    + (c.agu ? lin("Aguinaldo B (" + c.agu.n + " personas)", c.tot.agu, est(c.agu.estimado) + ' <a href="javascript:void(0)" onclick="renderAguinaldo(\'' + ym + '\')">ver</a>') : "")
    + lin("Servicios en efectivo (" + c.efectivo.length + ")", c.tot.efectivo, est(c.efectivo.some(function (x) { return x.estimado; })))
    + lin("Servicios en Pago fácil (" + c.pagofacil.length + ")", c.tot.pagofacil, est(c.pagofacil.some(function (x) { return x.estimado; })))
    + lin("Fondo caja chica", c.tot.caja, c.caja && premYmId(c.caja.ym) !== premYmId(c.cubre) ? "· de " + premYmNombre(c.caja.ym) : "")
    + (c.recibido.length ? lin("Efectivo que dejaron " + c.recibido.map(function (r) { return premEsc(r.quien); }).join(", "), c.tot.recibido, "", "-")
        : '<tr><td style="padding:5px 4px;' + RET_DIM + '" colspan="2">Fisser / Guilera no dejaron efectivo en ' + premYmNombre(ym) + ' (si lo hacen: fila <b>EFECTIVO FISSER</b> o <b>EFECTIVO GUILERA</b> con el monto en el bloque ' + premYmNombre(ym) + ').</td></tr>')
    + '<tr><td style="padding:8px 4px;border-top:2px solid var(--co-ink,#20241f);font-weight:800">TOTAL A RETIRAR</td>'
    + '<td style="padding:8px 4px;border-top:2px solid var(--co-ink,#20241f);text-align:right;font-weight:800;font-size:1rem;color:#16a34a">' + fmt(c.redondeado) + '</td></tr>'
    + '</table>'
    + '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">'
    +   '<button onclick="retRegistrar()" style="' + RET_BTN + ';background:#16a34a;color:#fff;border-color:#16a34a">' + (reg ? '✎ Cambiar retiro registrado' : '✓ Registrar retiro hecho') + '</button>'
    +   (reg ? '<button onclick="retCopiarFila()" style="' + RET_BTN + '">📋 Copiar fila para la planilla</button><button onclick="retBorrar()" style="' + RET_BTN + ';color:#b13a2c">Borrar registro</button>' : '')
    + '</div></div>';

  // Incompletos de la planilla
  h += '<div style="' + RET_CARD + '"><div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.4px;' + RET_DIM + ';margin-bottom:6px">'
    + 'Para completar en la planilla' + (c.incompletos.length ? ' (' + c.incompletos.length + ')' : '') + '</div>';
  if (!c.incompletos.length) h += '<div style="font-size:0.76rem;color:#16a34a">✓ Todo completo en ' + [premYmPrev(ym), ym, c.cubre].map(premYmNombre).join(", ") + '.</div>';
  else h += '<ul style="margin:0;padding-left:18px;font-size:0.76rem;line-height:1.55">' + c.incompletos.map(function (x) { return '<li>' + x.txt + '</li>'; }).join("") + '</ul>'
    + '<div style="font-size:0.66rem;' + RET_DIM + ';margin-top:6px">Cargalo en la planilla y tocá "↻ Actualizar planilla": el cálculo se rehace solo. '
    + '<a href="https://docs.google.com/spreadsheets/d/' + GP_SHEET_ID + '/edit#gid=' + GP_GID + '" target="_blank" rel="noopener">Abrir Gastos y Pagos</a></div>';
  h += '</div>';

  // Detalle
  h += retDetalleHtml(c);
  h += '</div>';
  cont.innerHTML = h;
  if (window.lucide) lucide.createIcons();
}

function retDetalleHtml(c) {
  var tdS = "padding:4px 6px;border-bottom:1px solid var(--co-line,#d9d0b8);font-size:0.74rem";
  var tdN = tdS + ";text-align:right;white-space:nowrap";
  var tabla = function (titulo, filas, fn) {
    if (!filas.length) return "";
    return '<div style="font-size:0.7rem;font-weight:700;margin:10px 0 4px">' + titulo + '</div><table style="width:100%;border-collapse:collapse">' + filas.map(fn).join("") + '</table>';
  };
  var h = '<div style="' + RET_CARD + '"><div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.4px;' + RET_DIM + '">Detalle</div>';
  if (c.sb.cargando) h += '<div style="font-size:0.72rem;' + RET_DIM + ';margin-top:6px">⏳ Leyendo la planilla de horarios de ' + premYmNombre(c.ym) + '…</div>';
  if (c.sb.fallo) h += '<div style="font-size:0.72rem;color:#b13a2c;margin-top:6px">⚠ No se pudo leer la planilla de horarios de ' + premYmNombre(c.ym) + ': el Sueldo B estimado puede faltar.</div>';
  h += tabla("Sueldo B " + (c.sb.estimado ? "(estimado con horarios de " + premYmNombre(c.ym) + " — " + premYmNombre(c.cubre) + " todavía sin Sueldo B en la planilla)" : "(bloque " + premYmNombre(c.cubre) + ")"), c.sb.filas, function (x) {
    return '<tr><td style="' + tdS + '">' + premEsc(x.nombre) + (x.horas ? ' <span style="' + RET_DIM + '">' + x.horas + ' h</span>' : '') + '</td><td style="' + tdN + '">' + fmt(x.monto) + '</td></tr>';
  });
  var serv = function (x) {
    return '<tr><td style="' + tdS + '">' + premEsc(x.rubro) + ' <span style="' + RET_DIM + '">' + premEsc(x.detalle) + '</span></td><td style="' + tdN + (x.estimado ? ';color:#c9933a' : '') + '">'
      + (x.sinDato ? '<span style="color:#b13a2c">sin importe</span>' : fmt(x.monto) + (x.estimado ? ' <span style="font-size:0.62rem">(último: ' + (x.refMes ? periodoNombre(x.refMes) : '—') + ')</span>' : '')) + '</td></tr>';
  };
  h += tabla("Servicios en efectivo", c.efectivo, serv);
  h += tabla("Servicios en Pago fácil", c.pagofacil, serv);
  if (c.recibido.length) h += tabla("Efectivo recibido de médicos (" + premYmNombre(c.ym) + ")", c.recibido, function (x) {
    return '<tr><td style="' + tdS + '">' + premEsc(x.quien) + '</td><td style="' + tdN + ';color:#b13a2c">− ' + fmt(x.monto) + '</td></tr>';
  });
  if (!c.bloqueReal) h += '<div style="font-size:0.7rem;color:#c9933a;margin-top:8px">El bloque ' + premYmNombre(c.cubre) + ' todavía no está en la planilla: se usan los rubros y métodos del último bloque y sus últimos importes conocidos.</div>';
  return h + '</div>';
}

/* ---------- ACCIONES ---------- */
function retRefrescar() {
  GP_DATA = null; aguGpPedido = false; aguGpError = "";
  renderRetiroEfectivo(retYmActual);
}
function retRegistrar() {
  var c = retCalc(retYmActual), reg = retLoad().porMes[retYmActual];
  var v = prompt("¿Cuánto retiraste? (calculado: " + fmt(c.redondeado) + ")", reg ? reg.monto : c.redondeado);
  if (v == null) return;
  var n = gpNum(v);
  if (n == null || n <= 0) { alert("Monto inválido."); return; }
  var hoy = new Date();
  var f = prompt("Fecha del retiro (dd/mm/aaaa)", reg ? reg.fecha : hoy.toLocaleDateString("es-AR"));
  if (f == null) return;
  retLoad().porMes[retYmActual] = { monto: n, fecha: f.trim(), calculado: c.redondeado, cubre: c.cubre };
  retSave();
  renderRetiroEfectivo(retYmActual);
}
function retBorrar() {
  if (!confirm("¿Borrar el retiro registrado de " + premYmNombre(retYmActual) + "?")) return;
  delete retLoad().porMes[retYmActual];
  retSave();
  renderRetiroEfectivo(retYmActual);
}
// Fila para pegar en el bloque del mes de la planilla (columnas N a Q).
function retCopiarFila() {
  var reg = retLoad().porMes[retYmActual];
  if (!reg) return;
  var txt = "RETIRO EFECTIVO " + reg.fecha + "\t\t\t" + Math.round(reg.monto);
  var ok = function () { alert("Copiado. Pegalo en la columna N del bloque " + premYmNombre(retYmActual) + " de Gastos y Pagos (queda: RETIRO EFECTIVO " + reg.fecha + " … " + fmt(reg.monto) + " en la columna Q)."); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, function () { prompt("Copiá esta fila:", txt); });
  else prompt("Copiá esta fila:", txt);
}

/* ---------- AVISO EN "TAREAS DE HOY" ---------- */
// Desde el día 20: recordar el retiro de fin de mes si no está registrado.
function retAvisoTareas() {
  var hoy = new Date();
  if (hoy.getDate() < 20) return null;
  var ym = retHoyYm();
  if (retLoad().porMes[ym]) return null;
  var txt = "Retiro de efectivo de fin de " + premYmNombre(ym);
  if (GP_DATA) {
    try {
      var c = retCalc(ym);
      txt += ": " + fmt(c.redondeado) + (c.incompletos.length ? " · " + c.incompletos.length + " cosas para completar en la planilla" : "");
    } catch (e) {}
  }
  return { ico: "💵", txt: txt, fn: "renderRetiroEfectivo()", lbl: "Ver" };
}
