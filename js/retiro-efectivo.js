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
//   + Aguinaldo B (en junio y diciembre, del módulo Aguinaldo), salvo que ya
//     esté pagado: en diciembre se da por pagado (vence el 18, antes de este
//     retiro — Marcelo, 23/12/2026) y se puede cambiar con el tilde.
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
    retRepintar();
  }, function () {
    if (localStorage.getItem(RET_KEY)) syncPush(RET_KEY);
  });
}

// Repinta el efectivo donde se esté viendo (acá, Gastos mensuales o Gastos A).
function retRepintar() {
  if (document.getElementById("retRoot")) renderRetiroEfectivo(retYmActual);
  if (typeof gpsRepintar === "function") gpsRepintar();
  if (typeof gastosATraerTotal === "function") gastosATraerTotal();
}
function retAguPagado(ym) {
  var p = (retLoad().aguPagado || {})[ym];
  return p != null ? p : ym.slice(5) === "12";
}
function retSetAguPagado(ym, v) {
  var d = retLoad();
  (d.aguPagado = d.aguPagado || {})[ym] = !!v;
  retSave();
  retRepintar();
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
  // Estimado con horarios: el mismo cálculo que el total de Gastos A, para que
  // las dos pantallas den siempre el mismo Sueldo B.
  var r = gpSueldoBEst(premYmId(cubre));
  r.filas.forEach(function (f) { filas.push({ nombre: f.nombre, monto: f.monto, fuente: "horarios", horas: f.horas }); });
  return { filas: filas, estimado: true, cargando: r.cargando, fallo: r.fallo };
}

/* ---------- DÉBITOS AUTOMÁTICOS DESDE EL RESUMEN DEL BBVA ---------- */
// Pedido de Marcelo 14/12/2026: los servicios adheridos a débito automático
// figuran en la planilla con "-" de importe; el importe real sale del resumen
// del BBVA que se importa en Conciliación (conc_mov_*, con el nombre de
// "Débitos automáticos" en cada DEBITO DIRECTO). Cada fila de la planilla se
// une con su débito: 1) lo asignado a mano (se recuerda por el texto del
// débito: empresa + servicio), 2) el N° de cuenta del DETALLE dentro del
// débito, 3) la empresa (EDEA, OSSE…) si hay una sola fila y un solo débito.
var RET_DEB_EMPRESAS = ["edea", "osse", "camuzzi", "san cristobal", "sancor", "telefonica", "movistar", "fibertel", "personal", "claro", "telecom", "abl", "arba"];
function retDebEmpresa(t) {
  t = " " + premNorm(t) + " ";
  for (var i = 0; i < RET_DEB_EMPRESAS.length; i++) if (t.indexOf(" " + RET_DEB_EMPRESAS[i] + " ") !== -1) return RET_DEB_EMPRESAS[i];
  return "";
}
function retDebConc() { return typeof concMovsMes === "function" && typeof concIdx === "function"; }
// Débitos directos del BBVA con fecha en ym (de los resúmenes ym-1, ym y ym+1).
function retDebMovs(ym) {
  if (!retDebConc()) return null;
  var idx = concIdx();
  if (idx.bbva.indexOf(ym) === -1 && idx.bbva.indexOf(aguYmNext(ym)) === -1) return null;
  var out = [], vistos = {};
  [premYmPrev(ym), ym, aguYmNext(ym)].forEach(function (m) {
    if (idx.bbva.indexOf(m) === -1) return;
    concMovsMes(m).forEach(function (mv) {
      if (!(mv.imp < 0) || !/DEBITO DIRECTO/.test(mv.c) || String(mv.f).slice(0, 7) !== ym) return;
      var fir = mv.f + "|" + mv.c + "|" + mv.imp;
      if (vistos[fir]) return;
      vistos[fir] = 1;
      var txt = (mv.nom || "") + " " + mv.c;
      out.push({ id: mv.id, f: mv.f, imp: -mv.imp, nom: mv.nom || "", c: mv.c, dig: txt.replace(/\D/g, ""), empresa: retDebEmpresa(txt), firma: premNorm(mv.nom || mv.c) });
    });
  });
  return out;
}
function retDebMapa() { var d = retLoad(); if (!d.debMap) d.debMap = {}; return d.debMap; }
function retDebKey(f) { return premNorm(gpLimpio(f.rubro)); }
// { filas:[{ f, key, mov, como }], libres:[movs sin fila], sinResumen }
function retDebitos(ym) {
  var b = retBloque(ym);
  var rows = (b && !b.proyectado ? b.filas : []).filter(function (f) { return gpEsDebitoAut(f.metodo); });
  var movs = retDebMovs(ym);
  var res = { filas: rows.map(function (f) { return { f: f, key: retDebKey(f), mov: null, como: "" }; }), libres: [], sinResumen: movs == null };
  if (!movs) return res;
  var usado = {}, mapa = retDebMapa();
  var asignar = function (r, mv, como) { r.mov = mv; r.como = como; usado[mv.id] = 1; };
  res.filas.forEach(function (r) {                       // 1) a mano
    var fir = mapa[r.key];
    if (!fir) return;
    var mv = movs.filter(function (m) { return !usado[m.id] && m.firma === fir; })[0];
    if (mv) asignar(r, mv, "manual");
  });
  res.filas.forEach(function (r) {                       // 2) N° de cuenta
    if (r.mov) return;
    var d = String(r.f.detalle || "").replace(/\D/g, "").replace(/^0+/, "");
    if (d.length < 5) return;
    var c = movs.filter(function (m) { return !usado[m.id] && m.dig.indexOf(d) !== -1; });
    if (c.length === 1) asignar(r, c[0], "cuenta");
  });
  res.filas.forEach(function (r) {                       // 3) empresa única
    if (r.mov) return;
    var e = retDebEmpresa(r.f.rubro + " " + (r.f.detalle || ""));
    if (!e) return;
    var hermanas = res.filas.filter(function (x) { return !x.mov && retDebEmpresa(x.f.rubro + " " + (x.f.detalle || "")) === e; });
    var c = movs.filter(function (m) { return !usado[m.id] && m.empresa === e; });
    if (hermanas.length === 1 && c.length === 1) asignar(r, c[0], "empresa");
  });
  res.libres = movs.filter(function (m) { return !usado[m.id]; });
  return res;
}
function retDebAsignar(ym, key, movId) {
  var mapa = retDebMapa();
  if (!movId) delete mapa[key];
  else {
    var mv = (retDebMovs(ym) || []).filter(function (m) { return m.id === movId; })[0];
    if (mv) mapa[key] = mv.firma;
  }
  retSave();
  renderRetiroEfectivo(retYmActual);
}
function retImpTxt(n) { return Number(n).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

// Cosas incompletas de un bloque real de la planilla.
function retIncompletos(ym, out) {
  var b = retBloque(ym), nom = premYmNombre(ym);
  if (!b || b.proyectado) { out.push({ tipo: "bloque", txt: "Falta crear el bloque <b>" + nom + "</b> en la planilla." }); return; }
  // Débitos automáticos sin importe → del resumen del BBVA.
  var deb = retDebitos(ym), sinImp = deb.filas.filter(function (r) { return r.f.importe == null && !/sin deuda/i.test(r.f.detalle || ""); });
  if (sinImp.length && deb.sinResumen)
    out.push({ tipo: "debito", txt: nom + ": " + sinImp.length + " débito(s) automático(s) sin importe — importá el resumen BBVA de " + nom + " en <a href=\"javascript:void(0)\" onclick=\"renderConciliacion()\">Conciliación</a> y se completan solos." });
  else sinImp.forEach(function (r) {
    if (r.mov) out.push({ tipo: "debito", txt: nom + ": <b>" + premEsc(gpLimpio(r.f.rubro)) + "</b> — cargá <b>" + retImpTxt(r.mov.imp) + "</b> (débito BBVA del " + r.mov.f.slice(8) + "/" + r.mov.f.slice(5, 7) + ")." });
    else out.push({ tipo: "debito", txt: nom + ": <b>" + premEsc(gpLimpio(r.f.rubro)) + "</b> (débito automático) no aparece en el resumen BBVA — asignalo abajo en Débitos automáticos." });
  });
  deb.filas.forEach(function (r) {
    if (r.mov && r.f.importe != null && Math.round(r.f.importe * 100) !== Math.round(r.mov.imp * 100))
      out.push({ tipo: "debito", txt: nom + ": <b>" + premEsc(gpLimpio(r.f.rubro)) + "</b> dice " + fmt(r.f.importe) + " pero el BBVA debitó <b>" + retImpTxt(r.mov.imp) + "</b>." });
  });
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
  c.caja = retCajaChica(cubre) || { monto: GP_CAJA_CHICA_EST, ym: cubre };
  // Aguinaldo B: el retiro de fin de junio / diciembre lo incluye.
  var mm = ym.slice(5);
  c.agu = null;
  c.aguMes = mm === "06" || mm === "12";
  c.aguPagado = c.aguMes && retAguPagado(ym);
  if (c.aguMes && !c.aguPagado && typeof aguCalc === "function") {
    if (typeof aguGpAsegurar === "function") aguGpAsegurar();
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

/* ---------- RESUMEN PARA GASTOS MENSUALES Y GASTOS A ---------- */
// Cuánto efectivo hace falta para pagar el bloque "mes" (id del panel). Es el
// mismo número de esta pantalla: ya está DENTRO del total a dividir, no se
// suma aparte (Marcelo, 23/12/2026).
function retAguTilde(c) {
  return !c.aguMes ? '' : '<label style="display:block;margin-top:4px;cursor:pointer"><input type="checkbox"' + (c.aguPagado ? ' checked' : '') + ' onchange="retSetAguPagado(\'' + c.ym + '\',this.checked)"> El aguinaldo B ya está pagado (no se suma al retiro)</label>';
}
function retResumenHtml(mes) {
  if (!GP_DATA || !GP_DATA.porMes[mes]) return "";
  retSyncIniciar();
  var c = retCalc(premYmPrev(gpMesYm(mes))), reg = retLoad().porMes[c.ym];
  var est = c.estimados || c.sb.estimado || (c.agu && c.agu.estimado);
  var fila = function (l, v, menos) { return '<div style="display:flex;justify-content:space-between;gap:10px"><span>' + l + '</span><span style="white-space:nowrap">' + (menos ? '− ' : '') + fmt(Math.round(v)) + '</span></div>'; };
  return '<div style="margin:8px 0;padding:8px 10px;border-radius:8px;background:rgba(22,163,74,.08);color:#1f3a2e;font-size:.72rem">' +
    '<div style="display:flex;justify-content:space-between;gap:10px;font-weight:700;font-size:.82rem"><span>💵 Efectivo que necesitás para ' + periodoNombre(mes) + '</span><span style="white-space:nowrap">' + (est ? '≈ ' : '') + fmt(c.redondeado) + '</span></div>' +
    '<div style="opacity:.7;margin:2px 0 6px">Se retira a fin de ' + premYmNombre(c.ym) + '. Ya está incluido en el total a dividir' + (c.agu ? ' (menos el aguinaldo)' : '') + ': no se suma aparte.</div>' +
    fila('Sueldo B', c.tot.sueldoB) + (c.agu ? fila('Aguinaldo B', c.tot.agu) : '') +
    fila('Gastos en efectivo (' + c.efectivo.length + ')', c.tot.efectivo) + fila('Gastos por Pago fácil (' + c.pagofacil.length + ')', c.tot.pagofacil) +
    fila('Caja chica', c.tot.caja) + (c.tot.recibido ? fila('Efectivo que dejaron médicos', c.tot.recibido, true) : '') +
    (c.sb.cargando ? '<div style="color:#8a5a00">⏳ Leyendo la planilla de horarios…</div>' : c.sb.fallo ? '<div style="color:#8a5a00">⚠ No se pudo leer la planilla de horarios: falta sumar el Sueldo B.</div>' : '') +
    retAguTilde(c) +
    '<div style="margin-top:4px">' + (reg ? '✓ Retiro registrado: <b>' + fmt(reg.monto) + '</b> el ' + premEsc(reg.fecha) + ' · ' : '') +
    '<a href="javascript:void(0)" onclick="renderRetiroEfectivo(\'' + c.ym + '\')" style="color:#1f3a2e;font-weight:700">Ver detalle y registrar el retiro →</a></div></div>';
}

/* ---------- RENDER ---------- */
function renderRetiroEfectivo(ym) {
  if (typeof cerrarAdmSidenav === "function") cerrarAdmSidenav();
  if (typeof admDesactivarSidebar === "function") admDesactivarSidebar();
  retSyncIniciar();
  if (typeof concPull === "function") { concPull(CONC_IDX_KEY); concPullMeses(); }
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
    + (c.aguMes ? '<div style="font-size:.74rem">' + retAguTilde(c) + '</div>' : '')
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

  h += retDebitosHtml(premYmPrev(ym)) + retDebitosHtml(ym);

  // Detalle
  h += retDetalleHtml(c);
  h += '</div>';
  cont.innerHTML = h;
  if (window.lucide) lucide.createIcons();
}

// Tabla de débitos automáticos de un mes: planilla ↔ resumen del BBVA.
function retDebitosHtml(ym) {
  var b = retBloque(ym);
  if (!b || b.proyectado) return "";
  var deb = retDebitos(ym);
  if (!deb.filas.length && !deb.libres.length) return "";
  var tdS = "padding:4px 6px;border-bottom:1px solid var(--co-line,#d9d0b8);font-size:0.74rem;vertical-align:top";
  var h = '<div style="' + RET_CARD + '"><div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.4px;' + RET_DIM + ';margin-bottom:6px">Débitos automáticos de ' + premYmNombre(ym) + ' (resumen BBVA)</div>';
  if (deb.sinResumen) return h + '<div style="font-size:0.74rem;' + RET_DIM + '">Todavía no se importó el resumen BBVA de ' + premYmNombre(ym) + '. Cuando llegue, importalo en <a href="javascript:void(0)" onclick="renderConciliacion()">Conciliación</a> (⬆ Importar mes) y acá aparecen los importes debitados.</div></div>';
  var opts = function (r) {
    var lista = deb.libres.slice();
    if (r.mov) lista.unshift(r.mov);
    return '<select onchange="retDebAsignar(\'' + ym + '\',\'' + r.key.replace(/'/g, "") + '\',this.value)" style="font-size:0.68rem;max-width:260px;font-family:inherit">'
      + '<option value="">' + (r.mov ? '— quitar asignación —' : '— elegir el débito —') + '</option>'
      + lista.map(function (m) { return '<option value="' + m.id + '"' + (r.mov && r.mov.id === m.id ? ' selected' : '') + '>' + m.f.slice(8) + '/' + m.f.slice(5, 7) + ' · ' + premEsc((m.nom || m.c).slice(0, 40)) + ' · ' + retImpTxt(m.imp) + '</option>'; }).join("")
      + '</select>';
  };
  h += '<table style="width:100%;border-collapse:collapse"><tr>'
    + ['Planilla', 'Débito BBVA', 'Importe', ''].map(function (t) { return '<th style="' + tdS + ';text-align:left;font-size:0.6rem;text-transform:uppercase;' + RET_DIM + '">' + t + '</th>'; }).join("") + '</tr>';
  deb.filas.forEach(function (r) {
    var est, col;
    if (!r.mov) { est = /sin deuda/i.test(r.f.detalle || "") ? "sin deuda" : "no encontrado"; col = "#c9933a"; }
    else if (r.f.importe == null) { est = "falta cargar en la planilla"; col = "#c9933a"; }
    else if (Math.round(r.f.importe * 100) === Math.round(r.mov.imp * 100)) { est = "✓ coincide"; col = "#16a34a"; }
    else { est = "planilla " + fmt(r.f.importe); col = "#b13a2c"; }
    h += '<tr><td style="' + tdS + '"><b>' + premEsc(gpLimpio(r.f.rubro)) + '</b> <span style="' + RET_DIM + '">' + premEsc(gpLimpio(r.f.detalle)) + '</span></td>'
      + '<td style="' + tdS + '">' + (r.mov ? r.mov.f.slice(8) + '/' + r.mov.f.slice(5, 7) + ' · ' + premEsc((r.mov.nom || r.mov.c).slice(0, 50)) + (r.como !== "manual" ? ' <span style="font-size:0.6rem;' + RET_DIM + '">(por ' + (r.como === "cuenta" ? "N° de cuenta" : "empresa") + ')</span>' : '') + '<br>' : '') + opts(r) + '</td>'
      + '<td style="' + tdS + ';text-align:right;white-space:nowrap;font-weight:700">' + (r.mov ? retImpTxt(r.mov.imp) : '—') + '</td>'
      + '<td style="' + tdS + ';color:' + col + ';white-space:nowrap">' + est + '</td></tr>';
  });
  h += '</table>';
  if (deb.libres.length) h += '<div style="font-size:0.7rem;margin-top:8px;' + RET_DIM + '">Débitos del BBVA sin fila en la planilla: '
    + deb.libres.map(function (m) { return premEsc((m.nom || m.c).slice(0, 40)) + ' ' + retImpTxt(m.imp); }).join(" · ") + '</div>';
  return h + '</div>';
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
