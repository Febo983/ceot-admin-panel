// ═══════════════════════════════════════════════════════════════════
// gastos-pagos.js — módulo "Gastos y Pagos" (servicios, alquiler,
// honorarios, sueldos A/B, cargas, caja chica) de cada mes.
//
// Hasta el 21/12/2026 era un espejo de solo lectura de la planilla
// "GASTOS Y PAGOS CEOT" (pestaña Gasto Mensuales). Pedido de Marcelo: dejar
// la planilla en desuso y cargar todo acá. Ahora los datos viven en el panel
// (localStorage + syncPush/syncPull, clave ceot_gastos_pagos) y la planilla
// se lee UNA sola vez, con el botón "Pasar los datos al panel" (gpsImportar).
// Mientras no se haga esa importación, se sigue leyendo la planilla como antes.
//
// Lo que leen los demás módulos no cambió: gpFetch(cb) arma GP_DATA con la
// misma forma de siempre — { meses:[id], porMes:{ id: { filas:[{rubro,
// detalle, importe, metodo, estado, ref, refMes}], total, emp:[{nombre,sa,sb,
// tot}], sec:{sueldoA, sueldoB, sueldoTot, cajaChica, cargas, sindicatos,
// divMonto, divPorProf}, recibido:[{quien,monto}], proyectado?, base? } } }.
// Lo usan Retiro de efectivo, Aguinaldo, Presentación/premios, el inicio del
// panel (caja chica) y Gastos Casa. Las filas traen además id, fecha (de
// pago), comp (N° de comprobante / link) y nota, que solo usa este módulo.
//
// Para que la carga no se atrase (Marcelo, 21/12/2026: "me cuelgo en cargar
// los importes"): se edita directo en la tabla, "=" copia el último importe,
// "Completar débitos desde el BBVA" toma los débitos automáticos del resumen
// importado en Conciliación (retDebitos, js/retiro-efectivo.js), arriba se
// ve qué meses tienen importes sin cargar, y "Excel para el estudio" baja el
// detalle de los meses que pida el estudio contable.
// ═══════════════════════════════════════════════════════════════════

var GP_SHEET_ID = "1BjKNOWI4TpijG_56XFbSVz1u5QNWVQE53SD5gA1LPAc";
var GP_GID = "822642804";
var GP_DATA = null;
var _gpCbSeq = 0;
var _gpMesAct = null;

function gpNum(s) {
  if (s == null) return null;
  s = String(s).replace(/[^\d.,-]/g, "");
  if (!s) return null;
  var hasC = s.indexOf(",") !== -1, hasD = s.indexOf(".") !== -1;
  if (hasC && hasD) {
    if (s.lastIndexOf(",") > s.lastIndexOf(".")) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (hasC) {
    var af = s.length - s.lastIndexOf(",") - 1;
    s = af <= 2 ? s.replace(",", ".") : s.replace(/,/g, "");
  } else if (hasD) {
    var parts = s.split("."), g3 = parts.slice(1).every(function (p) { return p.length === 3; });
    if (g3) s = s.replace(/\./g, "");
  }
  var n = parseFloat(s);
  return isNaN(n) ? null : n;
}
// Desde enero 2027 (24/12/2026) cargar el importe ya no es "pagado": lo es
// cuando tiene fecha de pago (botón "Pagué", débitos y transferencias del BBVA).
// Los meses anteriores quedan como estaban: se cargaban sin fecha.
var GP_PAGO_DESDE = "enero2027";
function gpPidePago(mes) { return !!mes && gpMesOrden(mes) >= gpMesOrden(GP_PAGO_DESDE); }
function gpEstado(metodo, importe, fecha, mes) {
  if (importe == null) return "sindato";
  var m = (metodo || "").toLowerCase(), nuevo = gpPidePago(mes);
  if (nuevo && fecha) return "pagado";
  if (/pendiente|espera|tr[aá]mite/.test(m)) return "pendiente";
  if (!nuevo) return "pagado";
  return gpEsDebitoAut(metodo) ? "debito" : "apagar";
}
// Débito automático: en el sheet figura como "🏦Adherido a Deb.Aut" (también
// acepta "débito automático" / "deb. aut." escrito a mano).
function gpEsDebitoAut(metodo) {
  return /d[eé]b(ito)?\.?\s*aut/i.test(metodo || "");
}
// Saca emojis y símbolos del texto del sheet para el Excel ("🏪 Pago fácil" → "Pago fácil").
function gpLimpio(s) {
  return String(s || "").replace(/[^\p{L}\p{N}\s.,:;\/()°#%$+-]/gu, "").replace(/\s+/g, " ").trim();
}
// Cómo se paga cada gasto, según el Método de Pago del mes:
//   efectivo  → "💵 Efectivo" / "⚠️ Efectivo"
//   pagofacil → "🏪 Pago fácil" (y "🏪 Ripsa", que es otra boca de cobro igual)
//   transf    → "🏦 Transferencia BBVA", "📲 Transferencia MP", "🏦 Brubank", "📲 Mercado Pago"
//   null      → débito automático, tarjeta, pendiente, etc. (no entra al listado)
var GP_GRUPOS = [
  { k: "efectivo",  lbl: "Efectivo" },
  { k: "pagofacil", lbl: "Pago fácil" },
  { k: "transf",    lbl: "Transferencias" }
];
function gpGrupoPago(metodo) {
  var m = (metodo || "").toLowerCase();
  if (gpEsDebitoAut(m)) return null;
  if (/efectivo/.test(m)) return "efectivo";
  if (/pago\s*f[aá]cil|ripsa/.test(m)) return "pagofacil";
  if (/transfer|brubank|mercado\s*pago/.test(m)) return "transf";
  return null;
}
// Listado del mes a pagar a mano, agrupado. Se usa a principio de cada mes.
function gpAPagar(mes) {
  var d = GP_DATA && GP_DATA.porMes[mes];
  var g = { efectivo: [], pagofacil: [], transf: [], otros: [] };
  if (!d) return g;
  d.filas.forEach(function (f) {
    if (gpEsDebitoAut(f.metodo)) return;
    if (f.importe == null && f.ref == null && !gpGrupoPago(f.metodo)) return;
    (g[gpGrupoPago(f.metodo)] || g.otros).push(f);
  });
  return g;
}
// Lo mismo, sin lo que ya se pagó. (Retiro de efectivo usa gpAPagar: necesita todo.)
function gpPorPagar(mes) {
  var g = gpAPagar(mes);
  if (gpPidePago(mes)) Object.keys(g).forEach(function (k) { g[k] = g[k].filter(function (f) { return f.estado !== "pagado"; }); });
  return g;
}
// Importe a usar en el listado: el real, o si falta el último conocido (estimado).
function gpImp(f) { return f.importe != null ? f.importe : (f.ref != null ? f.ref : null); }
function gpSuma(arr) { return arr.reduce(function (a, f) { return a + (gpImp(f) || 0); }, 0); }
function gpHayEstim(arr) { return arr.some(function (f) { return f.importe == null; }); }
function gpNotaImp(f) {
  if (f.importe != null) return "";
  return f.ref != null ? "estimado (último: " + periodoNombre(f.refMes) + ")" : "sin importe";
}
// Listado a pagar del mes en PDF (A4): Efectivo, Pago fácil y Transferencias,
// con subtotales, total y un casillero "Pagado" para tildar a mano.
function gpPdfMoneda(n) {
  return "$ " + Number(n).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function gpExportarAPagar(mes) {
  mes = mes || _gpMesAct;
  if (!GP_DATA || !mes) return;
  if (!window.jspdf) { alert("La librería PDF aún se está cargando. Esperá un segundo y volvé a intentar."); return; }
  var g = gpPorPagar(mes), d = GP_DATA.porMes[mes];
  var doc = new window.jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  var LM = 14, RM = 196, y = 18, hayEstim = false, total = 0;
  var X = { rubro: LM, det: 72, met: 128, imp: 180, chk: 186 };
  var corta = function (t, w) { return doc.splitTextToSize(String(t || ""), w)[0] || ""; };
  var salto = function (h) { if (y + h > 282) { doc.addPage(); y = 18; } };

  doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.setTextColor(31, 58, 46);
  doc.text("CEOT - Servicios a pagar", LM, y);
  doc.setFontSize(11); doc.setTextColor(60);
  doc.text(periodoNombre(mes), RM, y, { align: "right" });
  y += 6;
  doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(120);
  doc.text("Sin débitos automáticos. Generado el " + new Date().toLocaleDateString("es-AR") + ".", LM, y);
  if (d.proyectado) {
    y += 4.5;
    doc.setTextColor(160, 110, 0);
    doc.text("Mes todavía no empezado: rubros y métodos de " + periodoNombre(d.base) + ", importes estimados.", LM, y);
  }
  y += 4;
  doc.setDrawColor(31, 58, 46); doc.setLineWidth(0.5); doc.line(LM, y, RM, y);
  y += 7;

  GP_GRUPOS.forEach(function (gr) {
    var filas = g[gr.k];
    if (!filas.length) return;
    salto(20);
    doc.setFillColor(232, 238, 234); doc.rect(LM, y - 4.5, RM - LM, 6.5, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(31, 58, 46);
    doc.text(gr.lbl.toUpperCase() + "  (" + filas.length + ")", LM + 2, y);
    y += 6;
    doc.setFontSize(7); doc.setTextColor(120);
    doc.text("RUBRO", X.rubro, y); doc.text(gr.k === "transf" ? "DESTINATARIO / REFERENCIA" : "DETALLE / N° DE CUENTA", X.det, y);
    doc.text("MÉTODO", X.met, y); doc.text("IMPORTE", X.imp, y, { align: "right" }); doc.text("PAGADO", RM, y, { align: "right" });
    y += 1.5; doc.setDrawColor(200); doc.setLineWidth(0.2); doc.line(LM, y, RM, y); y += 4.5;
    filas.forEach(function (f) {
      salto(7);
      var im = gpImp(f), est = f.importe == null;
      if (est) hayEstim = true;
      doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(30);
      doc.text(corta(gpLimpio(f.rubro), X.det - X.rubro - 3), X.rubro, y);
      doc.setFontSize(8); doc.setTextColor(90);
      doc.text(corta(gpLimpio(f.detalle), X.met - X.det - 3), X.det, y);
      doc.text(corta(gpLimpio(f.metodo), 30), X.met, y);
      doc.setFontSize(9);
      if (im == null) { doc.setTextColor(150); doc.text("-", X.imp, y, { align: "right" }); }
      else if (est) { doc.setFont("helvetica", "italic"); doc.setTextColor(120); doc.text(gpPdfMoneda(im) + " *", X.imp, y, { align: "right" }); }
      else { doc.setFont("helvetica", "bold"); doc.setTextColor(30); doc.text(gpPdfMoneda(im), X.imp, y, { align: "right" }); }
      doc.setDrawColor(150); doc.setLineWidth(0.3); doc.rect(RM - 4.5, y - 3.3, 3.8, 3.8);
      y += 2; doc.setDrawColor(235); doc.setLineWidth(0.1); doc.line(LM, y, RM, y); y += 4.5;
    });
    var st = gpSuma(filas); total += st;
    doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(31, 58, 46);
    doc.text("Subtotal " + gr.lbl, X.imp - 34, y, { align: "right" }); doc.text(gpPdfMoneda(st) + (gpHayEstim(filas) ? " *" : ""), X.imp, y, { align: "right" });
    y += 9;
  });

  salto(14);
  doc.setDrawColor(31, 58, 46); doc.setLineWidth(0.5); doc.line(LM, y - 4, RM, y - 4);
  doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(31, 58, 46);
  doc.text("TOTAL A PAGAR", LM, y + 1); doc.text(gpPdfMoneda(total) + (hayEstim ? " *" : ""), X.imp, y + 1, { align: "right" });
  if (hayEstim) {
    y += 7;
    doc.setFont("helvetica", "italic"); doc.setFontSize(7.5); doc.setTextColor(120);
    doc.text("* Importe estimado: todavía no está cargado, se usa el último importe conocido de ese gasto.", LM, y);
  }
  doc.save("Servicios_a_pagar_" + mes + ".pdf");
}
// Meses que se arman en el panel más allá del último bloque del sheet.
var GP_MESES_EXTRA = 12;
// 1) Extiende un año: después del último bloque del sheet agrega los meses
//    siguientes (hasta GP_MESES_EXTRA) con los mismos rubros, detalle y método
//    del último mes cargado, sin importe (proyectado:true). Cuando se cargue el
//    bloque en el sheet, el del sheet reemplaza al proyectado.
// 2) A cada gasto sin importe le pone f.ref = último importe conocido del
//    mismo rubro en un mes anterior (f.refMes = de qué mes), para poder armar
//    el listado a pagar a principio de mes antes de tener las facturas.
function gpCompletar(data) {
  var meses = data.meses, porMes = data.porMes;
  if (meses.length) {
    var base = meses[meses.length - 1], info = periodoInfo(base);
    if (info) {
      var anio = info.anio, idx = info.idx;
      for (var k = 0; k < GP_MESES_EXTRA; k++) {
        idx++; if (idx > 11) { idx = 0; anio++; }
        var id = MESES_NOMBRES[idx] + (anio === PERIODOS_ANIO_BASE ? "" : String(anio));
        if (porMes[id]) continue;
        porMes[id] = {
          filas: porMes[base].filas.map(function (f) {
            return { rubro: f.rubro, detalle: f.detalle, importe: null, metodo: f.metodo, estado: "sindato" };
          }),
          total: null, emp: [], sec: {}, recibido: [], proyectado: true, base: base
        };
        meses.push(id);
      }
    }
  }
  var ultimo = {};
  meses.forEach(function (m) {
    porMes[m].filas.forEach(function (f) {
      var key = gpLimpio(f.rubro).toLowerCase();
      if (ultimo[key]) { f.prev = ultimo[key].imp; f.prevMes = ultimo[key].mes; }
      if (f.importe != null) ultimo[key] = { imp: f.importe, mes: m };
      else if (ultimo[key]) { f.ref = ultimo[key].imp; f.refMes = ultimo[key].mes; }
    });
  });
  return data;
}
function gpParseBloques(rows) {
  var MESES_RE = /^(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\s+(20\d\d|\d\d)\b/i;
  var meses = [], porMes = {}, cur = null;
  rows.forEach(function (r) {
    var c = r.c || [];
    var v = function (i) { return (c[i] && c[i].v != null ? c[i].v : "").toString().trim(); };
    var a = v(0);
    var mm = a.match(MESES_RE);
    if (mm) {
      var anioB = mm[2].length === 2 ? 2000 + parseInt(mm[2], 10) : parseInt(mm[2], 10);
      cur = mm[1].toLowerCase() + (anioB === PERIODOS_ANIO_BASE ? "" : String(anioB));   // mismo formato de id que el registro de períodos
      if (!porMes[cur]) { porMes[cur] = { filas: [], total: null, emp: [], sec: {}, recibido: [] }; meses.push(cur); }
      return;
    }
    if (!cur) return;
    var S = porMes[cur].sec;

    // ── Efectivo que deja un médico (Gastos A en billetes; Fisser / Guilera) ──
    // Convención (Marcelo, 14/12/2026): una fila en el bloque del mes en que lo
    // dejan, del lado derecho "EFECTIVO FISSER" en N y el monto en Q, o del
    // lado izquierdo "Efectivo Guilera" en el RUBRO y el monto en Importe (L).
    // No entra en servicios ni en empleados: lo usa "Retiro de efectivo".
    var esRecibido = function (t) { return /fisser|guilera/i.test(t) && /efectivo|dej[oó]|recib|entreg/i.test(t); };
    if (a && esRecibido(a)) {
      var mr = gpNum(v(11));
      if (mr != null) porMes[cur].recibido.push({ quien: gpLimpio(a), monto: mr });
      a = "";
    }
    if (v(13) && esRecibido(v(13))) {
      var mr2 = [16, 15, 14, 17].map(function (i) { return gpNum(v(i)); }).filter(function (n) { return n != null; })[0];
      if (mr2 != null) porMes[cur].recibido.push({ quien: gpLimpio(v(13)), monto: mr2 });
      return;
    }

    // ── Lado izquierdo: gastos (servicios / alquiler / honorarios) ──
    if (a && a !== "RUBRO") {
      if (a.indexOf("TOTAL GASTOS A") !== -1) {
        porMes[cur].total = gpNum(v(11));
      } else {
        var imp = gpNum(v(11)), met = v(10);
        if (imp != null || met) {
          porMes[cur].filas.push({ rubro: a, detalle: v(1), importe: imp, metodo: met, estado: gpEstado(met, imp) });
        }
      }
    }

    // ── Lado derecho: sueldos y otras secciones (cols N–Q ≈ idx 13–16) ──
    var d13 = v(13), up = d13.toUpperCase();
    var n14 = gpNum(v(14)), n15 = gpNum(v(15)), n16 = gpNum(v(16));
    if (d13) {
      if (up.indexOf("TOTAL POR CONCEPTO") === 0) { S.sueldoA = n14; S.sueldoB = n15; if (n16 != null) S.sueldoTot = n16; }
      else if (up.indexOf("FONDO CAJA CHICA") === 0) { S.cajaChica = (n16 != null ? n16 : n15); }
      else if (up.indexOf("CARGAS SOCIALES") === 0) { S.cargas = n16; }
      else if (up.indexOf("SINDICATOS") === 0) { S.sindicatos = n16; }
      else if (/\/\s*13\s*=?/.test(d13)) {
        var x = d13.match(/([\d.,]+)\s*\/\s*13\s*=?\s*([\d.,]+)/);
        if (x) { S.divMonto = gpNum(x[1]); S.divPorProf = gpNum(x[2]); }
      } else if (!/EMPLEADOS|SUELDO|TOTAL|GERLING|DETALLE/.test(up) && (n14 != null || n15 != null)) {
        porMes[cur].emp.push({ nombre: d13, sa: n14, sb: n15, tot: (n16 != null ? n16 : (((n14 || 0) + (n15 || 0)) || null)) });
      }
    }
    if (v(15).toUpperCase().indexOf("TOTAL FINAL") === 0) { var tf = gpNum(v(16)); if (tf != null) S.sueldoTot = tf; }
  });
  return { meses: meses, porMes: porMes };
}
function gpParse(rows) { return gpCompletar(gpParseBloques(rows)); }
// Lee la planilla vieja (solo para la importación única, ver gpsImportar).
// cb(bloques sin completar | null, error).
function gpFetchPlanilla(cb) {
  var cbName = "__gpCb" + (_gpCbSeq++);
  var done = false;
  var limpiar = function () {
    window[cbName] = function () {};
    var s = document.getElementById(cbName); if (s) s.remove();
  };
  var to = setTimeout(function () { if (!done) { done = true; limpiar(); cb(null, "timeout"); } }, 15000);
  window[cbName] = function (resp) {
    if (done) return;
    done = true; clearTimeout(to); limpiar();
    try { cb(gpParseBloques((resp && resp.table && resp.table.rows) || [])); }
    catch (e) { cb(null, e.message); }
  };
  var script = document.createElement("script");
  script.id = cbName;
  script.onerror = function () { if (!done) { done = true; clearTimeout(to); limpiar(); cb(null, "error de red"); } };
  script.src = "https://docs.google.com/spreadsheets/d/" + GP_SHEET_ID +
    "/gviz/tq?gid=" + GP_GID + "&headers=0&tqx=out:json;responseHandler:" + cbName;
  document.head.appendChild(script);
}

// ══════ DATOS EN EL PANEL ═══════════════════════════════════════════
var GPS_KEY = "ceot_gastos_pagos";
var _gpsPulled = false;
var _gpsAlDia = false;   // ya se leyó el guardado compartido en esta sesión
var _gpsPushT = null;
var _gpSoloFalta = false;

function gpEsc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function gpMesOrden(id) { var i = periodoInfo(id); return i ? i.anio * 12 + i.idx : 0; }
function gpMesYm(id) { var i = periodoInfo(id); return i ? i.anio + "-" + ("0" + (i.idx + 1)).slice(-2) : ""; }
function gpCap(id) { var i = periodoInfo(id); return i ? i.labelLargo : String(id); }
function gpsNid() { return "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function gpNumONull(v) { return (v === "" || v == null || isNaN(v)) ? null : Number(v); }
// "Sin deuda" / "—": no falta cargar nada.
function gpSinDeuda(f) { return /sin deuda|^[—-]$/i.test(String(f.metodo || "").trim()) || /sin deuda/i.test(f.detalle || ""); }
function gpFalta(f) { return f.importe == null && !gpSinDeuda(f); }

function gpsLeer() {
  try {
    var s = JSON.parse(localStorage.getItem(GPS_KEY) || "null");
    if (!s || !s.meses) return null;
    if (!s.corrido) { gpsCorrerStore(s); localStorage.setItem(GPS_KEY, JSON.stringify(s)); if (typeof syncPush === "function") setTimeout(function () { syncPush(GPS_KEY); }, 0); }
    return s;
  } catch (e) { return null; }
}

// ── Corrimiento de un mes (Marcelo, 21/12/2026) ──────────────────────
// La planilla nombraba cada bloque por el mes ANTERIOR al de pago: lo que
// figuraba como "noviembre 2026" (servicios y sueldos de noviembre) se pagó
// en diciembre. En el panel cada bloque lleva el nombre del mes en que se
// paga (bloque "diciembre" = servicios de diciembre + sueldos de noviembre),
// que es lo que ya esperaban Premios, Aguinaldo y Retiro de efectivo. Por eso
// los bloques que vinieron de la planilla se corren un mes adelante, una sola
// vez (store.corrido). Antes se guarda una copia (GPS_BACKUP_KEY) para poder
// deshacerlo (gpsDeshacerCorrimiento).
var GPS_BACKUP_KEY = "ceot_gastos_pagos_antes_corrimiento";
function gpMesSig(id) {
  var i = periodoInfo(id); if (!i) return null;
  var idx = i.idx + 1, anio = i.anio;
  if (idx > 11) { idx = 0; anio++; }
  return MESES_NOMBRES[idx] + (anio === PERIODOS_ANIO_BASE ? "" : String(anio));
}
// Bloques {meses, porMes} leídos de la planilla → con el nombre corrido.
function gpCorrerBloques(bl) {
  var porMes = {};
  var meses = bl.meses.map(function (id) { var n = gpMesSig(id) || id; porMes[n] = bl.porMes[id]; return n; });
  return { meses: meses, porMes: porMes };
}
function gpsCorrerStore(st) {
  try { localStorage.setItem(GPS_BACKUP_KEY, JSON.stringify(st)); if (typeof syncPush === "function") setTimeout(function () { syncPush(GPS_BACKUP_KEY); }, 0); } catch (e) {}
  var deLaPlanilla = function (m) { return m && Object.prototype.hasOwnProperty.call(m, "totalPlanilla"); };
  var nuevos = {};
  // Los meses creados en el panel (no vienen de la planilla) quedan donde están.
  Object.keys(st.meses).forEach(function (id) { if (!deLaPlanilla(st.meses[id])) nuevos[id] = st.meses[id]; });
  Object.keys(st.meses).forEach(function (id) {
    var m = st.meses[id];
    if (!deLaPlanilla(m)) return;
    var n = gpMesSig(id) || id, ya = nuevos[n];
    if (ya && !deLaPlanilla(ya)) {
      // Choca con un mes empezado en el panel: lo cargado ahí completa lo que
      // el bloque corrido tenga vacío (mismo gasto / misma persona).
      (ya.filas || []).forEach(function (f) {
        if (f.importe == null && !f.fecha && !f.comp) return;
        var g = (m.filas || []).filter(function (x) { return gpLimpio(x.rubro).toLowerCase() === gpLimpio(f.rubro).toLowerCase(); })[0];
        if (!g) m.filas.push(f);
        else ["importe", "fecha", "comp", "nota", "banco"].forEach(function (k) { if ((g[k] == null || g[k] === "") && f[k] != null && f[k] !== "") g[k] = f[k]; });
      });
      (ya.emp || []).forEach(function (e) {
        var g = (m.emp || []).filter(function (x) { return gpLimpio(x.nombre).toLowerCase() === gpLimpio(e.nombre).toLowerCase(); })[0];
        if (!g) { if (e.sa != null || e.sb != null) (m.emp = m.emp || []).push(e); }
        else { if (g.sa == null) g.sa = e.sa; if (g.sb == null) g.sb = e.sb; }
      });
      Object.keys(ya.sec || {}).forEach(function (k) { m.sec = m.sec || {}; if (m.sec[k] == null) m.sec[k] = ya.sec[k]; });
      (ya.recibido || []).forEach(function (r) { (m.recibido = m.recibido || []).push(r); });
    }
    nuevos[n] = m;
  });
  st.meses = nuevos;
  st.corrido = new Date().toISOString();
  return st;
}
function gpsDeshacerCorrimiento() {
  var raw = localStorage.getItem(GPS_BACKUP_KEY);
  if (!raw) { alert("No hay copia de antes del corrimiento en esta PC."); return; }
  if (!confirm("¿Volver los meses como estaban antes de correrlos?\nSe pierde lo que hayas cargado después del corrimiento.")) return;
  var st = JSON.parse(raw);
  st.corrido = "deshecho";
  gpsGuardar(st);
  gpRender(_gpMesAct);
}
function gpsGuardar(st) {
  st.act = new Date().toISOString();
  localStorage.setItem(GPS_KEY, JSON.stringify(st));
  clearTimeout(_gpsPushT);
  _gpsPushT = setTimeout(function () { if (typeof syncPush === "function") syncPush(GPS_KEY); }, 700);
  GP_DATA = gpDesdeStore(st);
}
// Store → GP_DATA (misma forma que armaba gpParse desde la planilla).
function gpDesdeStore(st) {
  var ids = Object.keys(st.meses).filter(function (id) { return !!periodoInfo(id); })
    .sort(function (a, b) { return gpMesOrden(a) - gpMesOrden(b); });
  var porMes = {};
  ids.forEach(function (id) {
    var m = st.meses[id];
    var filas = (m.filas || []).map(function (f) {
      var imp = gpNumONull(f.importe);
      return { id: f.id, rubro: f.rubro || "", detalle: f.detalle || "", importe: imp, metodo: f.metodo || "",
               fecha: f.fecha || "", comp: f.comp || "", nota: f.nota || "", banco: f.banco || "", fijo: !!f.fijo, estado: gpEstado(f.metodo, imp, f.fecha, id) };
    });
    var emp = (m.emp || []).map(function (e) {
      var sa = gpNumONull(e.sa), sb = gpNumONull(e.sb);
      return { nombre: e.nombre || "", sa: sa, sb: sb, tot: (sa != null || sb != null) ? (sa || 0) + (sb || 0) : null };
    });
    var sec = {};
    Object.keys(m.sec || {}).forEach(function (k) { sec[k] = m.sec[k]; });
    if (emp.some(function (e) { return e.sa != null || e.sb != null; })) {
      var sA = 0, sB = 0, hayB = false;
      emp.forEach(function (e) { sA += e.sa || 0; if (e.sb != null) { sB += e.sb; hayB = true; } });
      sec.sueldoA = sA; sec.sueldoB = hayB ? sB : null; sec.sueldoTot = sA + sB;
    }
    if (sec.divMonto != null && sec.divPorProf == null) sec.divPorProf = Math.round(sec.divMonto / 13 * 100) / 100;
    var con = filas.filter(function (f) { return f.importe != null; });
    porMes[id] = {
      filas: filas,
      total: con.length ? Math.round(con.reduce(function (a, f) { return a + f.importe; }, 0) * 100) / 100 : null,
      totalPlanilla: m.totalPlanilla != null ? m.totalPlanilla : null,
      emp: emp, sec: sec, recibido: (m.recibido || []).map(function (r) { return { quien: r.quien, monto: gpNumONull(r.monto) }; })
    };
  });
  var data = gpCompletar({ meses: ids, porMes: porMes });
  data.origen = "panel";
  data.importado = st.importado || null;
  return data;
}
// Bloques leídos de la planilla → store (importación única).
function gpsDesdeBloques(bl) {
  var st = { v: 1, importado: new Date().toISOString(), corrido: "al importar", meses: {} };
  bl = gpCorrerBloques(bl);
  bl.meses.forEach(function (id) {
    var b = bl.porMes[id];
    st.meses[id] = {
      filas: b.filas.map(function (f) {
        return { id: gpsNid(), rubro: f.rubro, detalle: f.detalle || "", importe: f.importe, metodo: f.metodo || "", fecha: "", comp: "", nota: "" };
      }),
      emp: (b.emp || []).map(function (e) { return { nombre: e.nombre, sa: e.sa, sb: e.sb }; }),
      sec: JSON.parse(JSON.stringify(b.sec || {})),
      recibido: (b.recibido || []).slice(),
      totalPlanilla: b.total
    };
  });
  return st;
}

// Trae el guardado compartido una vez por sesión. alTerminar se llama cuando
// la lectura terminó (haya o no datos).
function gpsPull(alTerminar) {
  if (typeof syncPull !== "function" || _gpsPulled) { if (alTerminar) alTerminar(); return; }
  _gpsPulled = true;
  syncPull(GPS_KEY, function () {
    var s = gpsLeer();
    if (s) { GP_DATA = gpDesdeStore(s); gpsRepintar(); }
  }, null, function () {
    _gpsAlDia = true;
    if (alTerminar) alTerminar();
    if (typeof gastosATraerTotal === "function") gastosATraerTotal();
  });
}
function gpsRepintar() { if (document.getElementById("gpBody") && GP_DATA) gpRender(_gpMesAct); }

// ── Total de Gastos A a dividir ÷ 13 (Marcelo, 23/12/2026) ───────────
// Se descuenta de los cheques de un mes para pagar los gastos del mes
// siguiente, así que se calcula ANTES de tener las facturas: lo que no está
// cargado va estimado, siempre para arriba.
//   servicios/alquiler/honorarios → último importe de cada uno, y el total
//                                   redondeado a los $ 100.000 de arriba
//   sueldos A     → de los recibos (js/recibos-sueldo.js). NO se estima: sin
//                   ellos el total no pasa solo a "Gastos A"
//   sueldo B      → horas de la planilla de horarios × tarifa + facturación
//   cargas        → % de los sueldos A: el del último mes (cargas ÷ sueldos A),
//                   redondeado a los $ 100.000 de arriba. Las del aguinaldo
//                   (boletas de enero y julio) se descuentan junto con el
//                   aguinaldo: solo se suman si se saca el tilde (sec.cargasAguSumar)
//   sindicatos    → $ 500.000 ("suelen sumar entre 400.000 y 500.000")
//   caja chica    → la última cargada, o $ 600.000
//   otros gastos  → sec.extra
// Un total puesto a mano (sec.divMonto) manda sobre la suma. El aguinaldo NO
// entra: se paga y se les descuenta aparte a los profesionales, igual que sus cargas.
var GP_SINDICATOS_EST = 500000;
var GP_CAJA_CHICA_EST = 600000;
var GP_REDONDEO_EST = 100000;
function gpArriba(n) { return Math.ceil(Math.round(n) / GP_REDONDEO_EST) * GP_REDONDEO_EST; }
function gpEmpClave(n) { return gpLimpio(n).toLowerCase(); }
// Meses reales anteriores, del más nuevo al más viejo.
function gpMesesPrevios(mes) {
  return GP_DATA.meses.filter(function (m) { return gpMesOrden(m) < gpMesOrden(mes) && !GP_DATA.porMes[m].proyectado; })
    .sort(function (a, b) { return gpMesOrden(b) - gpMesOrden(a); });
}
// Personas del último mes anterior con algún sueldo en el campo ("sa" / "sb").
function gpEmpPrevios(mes, campo) {
  var m = gpMesesPrevios(mes).filter(function (x) { return (GP_DATA.porMes[x].emp || []).some(function (e) { return e[campo] > 0; }); })[0];
  return m ? GP_DATA.porMes[m].emp : [];
}
// Sueldo B que se paga en "mes" (lo trabajado el mes anterior) según la
// planilla de horarios: { filas:[{nombre, monto, horas}], total, cargando, fallo }.
// Mismo cálculo que Aguinaldo y Retiro de efectivo (aguEstimar).
function gpSueldoBEst(mes) {
  if (typeof aguHorasAsegurar !== "function" || typeof SB_PERSONAL === "undefined") return { filas: [], total: 0, cargando: false, fallo: true };
  var trab = premYmPrev(gpMesYm(mes));
  aguHorasAsegurar(trab);
  if (!aguHoras.hasOwnProperty(trab)) return { filas: [], total: 0, cargando: true, fallo: false };
  if (!aguHoras[trab]) return { filas: [], total: 0, cargando: false, fallo: true };
  var nombres = {}, activos = {};
  ((GP_DATA.porMes[mes] || {}).emp || []).concat(gpEmpPrevios(mes, "sb")).forEach(function (e) {
    var k = aguKey(gpLimpio(e.nombre));
    if (!nombres[k]) nombres[k] = gpLimpio(e.nombre);
  });
  gpEmpPrevios(mes, "sb").forEach(function (e) { if (e.sb > 0) activos[aguKey(gpLimpio(e.nombre))] = true; });
  var filas = [];
  SB_PERSONAL.forEach(function (sp) {
    var k = aguSbKey(sp, Object.keys(nombres)), e = aguEstimar(sp, trab, !!activos[k]);
    if (e.monto) filas.push({ nombre: nombres[k] || aguSbNombre(sp), monto: e.monto, horas: e.horas });
  });
  return { filas: filas, total: filas.reduce(function (a, f) { return a + f.monto; }, 0), cargando: false, fallo: false };
}
// La llama aguHorasAsegurar cuando termina de leer la planilla de horarios.
function gpHorasListas() {
  gpsRepintar();
  if (typeof gastosATraerTotal === "function") gastosATraerTotal();
}
// Pasa el Sueldo B calculado a la tabla de sueldos (0 a quien no tiene).
function gpTraerSueldoB(mes) {
  var r = gpSueldoBEst(mes);
  if (r.cargando || r.fallo || !r.filas.length) { alert(r.cargando ? "Todavía se está leyendo la planilla de horarios. Probá en unos segundos." : "No se pudo calcular el Sueldo B con la planilla de horarios."); return; }
  if ((GP_DATA.porMes[mes].emp || []).some(function (e) { return e.sb != null; }) &&
      !confirm("Ya hay Sueldo B cargado en " + gpCap(mes) + ".\n\n¿Reemplazarlo por el de la planilla de horarios (" + fmt(r.total) + ")?")) return;
  gpsEditar(mes, function (m) {
    m.emp = m.emp || [];
    var por = {};
    r.filas.forEach(function (f) { por[gpEmpClave(f.nombre)] = f; });
    m.emp.forEach(function (e) { var f = por[gpEmpClave(e.nombre)]; e.sb = f ? f.monto : 0; if (f) f.ya = true; });
    r.filas.forEach(function (f) { if (!f.ya) m.emp.push({ nombre: f.nombre, sa: null, sb: f.monto }); });
  });
}

// Los bloques de enero y julio pagan también las cargas del aguinaldo.
function gpMesConAguinaldo(mes) { return /-(01|07)$/.test(gpMesYm(mes)); }
// Cargas ÷ Sueldos A del último mes que tenga los dos (sin contar los que
// traen el aguinaldo): { pct, mes } o null. Fuera de 30–80 % es que a ese mes
// le falta cargar algo, y no se usa.
function gpCargasPct(mes) {
  var l = gpMesesPrevios(mes);
  for (var i = 0; i < l.length; i++) {
    var s = GP_DATA.porMes[l[i]].sec || {};
    if (gpMesConAguinaldo(l[i]) || !(s.cargas > 0) || !(s.sueldoA > 0)) continue;
    var p = s.cargas / s.sueldoA;
    if (p >= 0.3 && p <= 0.8) return { pct: p, mes: l[i] };
  }
  return null;
}
// Aguinaldo A (neto) que se pagó antes del bloque "mes": los recibos del
// módulo Aguinaldo y, a quien no lo tenga, medio sueldo.
function gpAguinaldoA(mes) {
  var emp = GP_DATA.porMes[mes].emp || [], prev = {}, r = { monto: 0, conRecibo: 0, sinRecibo: 0 };
  gpEmpPrevios(mes, "sa").forEach(function (e) { prev[gpEmpClave(e.nombre)] = e.sa; });
  if (!emp.length) emp = gpEmpPrevios(mes, "sa");
  if (typeof aguSyncIniciar === "function") aguSyncIniciar();
  var sem = typeof aguLoad === "function" ? aguLoad().semestres[premYmPrev(gpMesYm(mes))] || {} : {};
  emp.forEach(function (e) {
    var k = aguKey(gpLimpio(e.nombre)), man = (sem.netoManual || {})[k], recs = (sem.recibos || {})[k] || [];
    var neto = man != null ? man : recs.reduce(function (a, x) { return a + (x.neto || 0); }, 0);
    if (neto > 0) { r.monto += neto; r.conRecibo++; return; }
    var sa = e.sa != null ? e.sa : prev[gpEmpClave(e.nombre)];
    if (sa > 0) { r.monto += sa / 2; r.sinRecibo++; }
  });
  return r;
}

// Tilde "ya descontadas" (Marcelo, 23/12/2026: las cargas del aguinaldo se les
// descuentan a los profesionales junto con el aguinaldo). Viene tildado.
function gpSetCargasAgu(mes, yaDescontadas) {
  gpsEditar(mes, function (m) { m.sec = m.sec || {}; if (yaDescontadas) delete m.sec.cargasAguSumar; else m.sec.cargasAguSumar = true; });
}

// Devuelve { partes:[{k,lbl,val,estim,nota}], suma, manual, total, faltan,
// estimado, listo } o null si el mes no existe. "faltan" = lo que impide que
// el total pase solo; "estimado" = hay algún valor que no es definitivo.
function gpTotalDividir(mes) {
  var d = GP_DATA && GP_DATA.porMes[mes];
  if (!d) return null;
  var sc = d.sec || {}, faltan = [], partes = [];
  var previos = gpMesesPrevios(mes);
  var ultimo = function (campo, saltear) {
    for (var i = 0; i < previos.length; i++) { if (saltear && saltear(previos[i])) continue; var v = (GP_DATA.porMes[previos[i]].sec || {})[campo]; if (v != null) return v; }
    return null;
  };
  var parte = function (k, lbl, val, estim, nota) { partes.push({ k: k, lbl: lbl, val: val || 0, estim: !!estim, nota: nota || "" }); };

  // Servicios, alquiler y honorarios
  var sinImp = d.filas.filter(gpFalta), sinRef = sinImp.filter(function (f) { return f.ref == null; });
  var serv = d.filas.reduce(function (a, f) { return a + (f.importe != null ? f.importe : (gpFalta(f) ? (f.ref || 0) : 0)); }, 0);
  parte("servicios", "Servicios y honorarios", sinImp.length ? gpArriba(serv) : serv, sinImp.length,
    sinImp.length ? "último importe, redondeado para arriba" + (sinRef.length ? "; sin ningún dato: " + sinRef.map(function (f) { return gpLimpio(f.rubro); }).join(", ") : "") : "");

  // Sueldo A
  var emp = d.emp || [], hayA = emp.some(function (e) { return e.sa != null; });
  var prevA = {}, sumaPrevA = 0;
  gpEmpPrevios(mes, "sa").forEach(function (e) { if (e.sa > 0) { prevA[gpEmpClave(e.nombre)] = e.sa; sumaPrevA += e.sa; } });
  if (hayA) {
    var sA = 0, sinA = [];
    emp.forEach(function (e) {
      if (e.sa != null) { sA += e.sa; return; }
      var pa = prevA[gpEmpClave(e.nombre)];
      if (pa) { sA += pa; sinA.push(gpLimpio(e.nombre)); }
    });
    parte("sueldoA", "Sueldos A", sA, sinA.length, sinA.length ? "sin recibo, va el mes pasado: " + sinA.join(", ") : "");
    if (sinA.length) faltan.push("Sueldo A de " + sinA.join(", "));
  } else if (!emp.length && sc.sueldoA != null) parte("sueldoA", "Sueldos A", sc.sueldoA);
  else {
    parte("sueldoA", "Sueldos A", sumaPrevA, true, "los del mes pasado");
    faltan.push("los recibos de sueldo");
  }

  // Sueldo B
  if (emp.some(function (e) { return e.sb != null; })) parte("sueldoB", "Sueldos B", emp.reduce(function (a, e) { return a + (e.sb || 0); }, 0));
  else if (!emp.length && sc.sueldoB != null) parte("sueldoB", "Sueldos B", sc.sueldoB);
  else {
    var sb = gpSueldoBEst(mes);
    if (sb.cargando || sb.fallo) {
      parte("sueldoB", "Sueldos B", gpEmpPrevios(mes, "sb").reduce(function (a, e) { return a + (e.sb || 0); }, 0), true, sb.cargando ? "leyendo la planilla de horarios…" : "no se pudo leer la planilla de horarios: va el mes pasado");
      faltan.push("el Sueldo B");
    } else parte("sueldoB", "Sueldos B", sb.total, true, "horas de la planilla de horarios");
  }

  // Cargas, sindicatos y caja chica
  if (sc.cargas != null) parte("cargas", "Cargas sociales", sc.cargas);
  else {
    var uc = ultimo("cargas", gpMesConAguinaldo), cp = gpCargasPct(mes);
    var sA0 = partes.filter(function (x) { return x.k === "sueldoA"; })[0].val;
    if (cp && sA0 > 0) parte("cargas", "Cargas sociales", gpArriba(sA0 * cp.pct), true, Math.round(cp.pct * 100) + " % de los Sueldos A, como en " + periodoNombre(cp.mes));
    else {
      parte("cargas", "Cargas sociales", uc != null ? gpArriba(uc) : 0, true, uc != null ? "las del último mes" : "");
      if (uc == null) faltan.push("las cargas sociales");
    }
    if (gpMesConAguinaldo(mes) && sc.cargasAguSumar) {
      var ag = gpAguinaldoA(mes);
      if (ag.monto > 0) parte("cargasAgu", "Cargas sociales del aguinaldo", gpArriba(ag.monto * (cp ? cp.pct : 0.5)), true,
        Math.round((cp ? cp.pct : 0.5) * 100) + " % de " + fmt(Math.round(ag.monto)) + (ag.sinRecibo ? (ag.conRecibo ? "; sin recibo va medio sueldo" : ", medio sueldo de cada uno") : ""));
    }
  }
  parte("sindicatos", "Sindicatos", sc.sindicatos != null ? sc.sindicatos : GP_SINDICATOS_EST, sc.sindicatos == null);
  var ucc = ultimo("cajaChica");
  parte("cajaChica", "Fondo caja chica", sc.cajaChica != null ? sc.cajaChica : (ucc != null ? ucc : GP_CAJA_CHICA_EST), sc.cajaChica == null);
  if (sc.extra) parte("extra", "Otros gastos del mes", sc.extra);

  // Sin centavos: es lo que se escribe en la calculadora.
  var suma = Math.round(partes.reduce(function (a, x) { return a + x.val; }, 0));
  var manual = sc.divMonto != null ? Math.round(sc.divMonto) : null;
  return {
    partes: partes, suma: suma, manual: manual, total: manual != null ? manual : suma, faltan: faltan,
    estimado: manual == null && partes.some(function (x) { return x.estim; }),
    listo: manual != null || !faltan.length
  };
}
function gpPartesHtml(t) {
  return t.partes.map(function (x) {
    return '<div style="display:flex;justify-content:space-between;gap:10px"><span>' + x.lbl + (x.nota ? ' <span style="opacity:.65">(' + gpEsc(x.nota) + ')</span>' : '') + '</span><span style="white-space:nowrap">' + (x.estim ? '≈ ' : '') + fmt(Math.round(x.val)) + '</span></div>';
  }).join('');
}

// Punto de entrada para todos los módulos (misma firma de siempre).
function gpFetch(cb) {
  var st = gpsLeer();
  if (st) {
    GP_DATA = gpDesdeStore(st);
    setTimeout(function () { cb(GP_DATA); }, 0);
    gpsPull();
    return;
  }
  // En esta PC no hay nada: primero el guardado compartido; si tampoco hay
  // (todavía no se importó), la planilla como antes.
  var listo = false;
  var seguir = function () {
    if (listo) return;
    listo = true;
    var s2 = gpsLeer();
    if (s2) { GP_DATA = gpDesdeStore(s2); cb(GP_DATA); return; }
    gpFetchPlanilla(function (bl, err) {
      if (!bl) { cb(null, err); return; }
      GP_DATA = gpCompletar(gpCorrerBloques(bl));
      GP_DATA.origen = "planilla";
      cb(GP_DATA);
    });
  };
  setTimeout(seguir, 8000);
  gpsPull(seguir);
}

function gpsImportar(btn) {
  if (gpsLeer() && !confirm("Ya hay datos cargados en el panel. Si importás de nuevo la planilla, se PIERDE todo lo que cargaste acá desde la importación anterior.\n\n¿Importar igual?")) return;
  if (btn) { btn.disabled = true; btn.textContent = "⏳ Leyendo la planilla…"; }
  gpFetchPlanilla(function (bl, err) {
    if (btn) { btn.disabled = false; btn.textContent = "Pasar los datos al panel"; }
    if (!bl || !bl.meses.length) { alert("No se pudo leer la planilla (" + (err || "sin meses") + ")."); return; }
    var st = gpsDesdeBloques(bl);
    gpsGuardar(st);
    if (typeof syncPush === "function") { clearTimeout(_gpsPushT); syncPush(GPS_KEY); }
    var ms = Object.keys(st.meses).sort(function (a, b) { return gpMesOrden(a) - gpMesOrden(b); });
    alert("Listo: " + ms.length + " meses (" + gpCap(ms[0]) + " a " + gpCap(ms[ms.length - 1]) + ") pasaron al panel.\nDesde ahora se carga acá; la planilla queda como archivo.");
    gpRender(_gpMesAct);
  });
}

// ── Edición ──────────────────────────────────────────────────────────
// Crea el mes en el store copiando rubros, detalle y método del último mes
// cargado (sin importes) y los nombres del personal.
function gpsCrearMes(st, mes) {
  if (st.meses[mes]) return st.meses[mes];
  var prev = Object.keys(st.meses).filter(function (id) { return gpMesOrden(id) < gpMesOrden(mes); })
    .sort(function (a, b) { return gpMesOrden(b) - gpMesOrden(a); })[0];
  var b = prev ? st.meses[prev] : { filas: [], emp: [], sec: {} };
  st.meses[mes] = {
    filas: (b.filas || []).map(function (f) { return { id: gpsNid(), rubro: f.rubro, detalle: f.detalle || "", importe: null, metodo: f.metodo || "", fecha: "", comp: "", nota: "", fijo: !!f.fijo }; }),
    emp: (b.emp || []).map(function (e) { return { nombre: e.nombre, sa: null, sb: null }; }),
    sec: {}, recibido: []
  };
  return st.meses[mes];
}
function gpEmpezarMes(mes) {
  var st = gpsLeer(); if (!st) return;
  gpsCrearMes(st, mes);
  gpsGuardar(st);
  gpRender(mes);
}
// Aplica fn al mes del store, guarda y repinta (después de que el foco pasó
// al campo siguiente, para no perderlo).
function gpsEditar(mes, fn) {
  var st = gpsLeer(); if (!st) return;
  var m = gpsCrearMes(st, mes);
  if (fn(m) === false) return;
  gpsGuardar(st);
  setTimeout(function () {
    var a = document.activeElement, id = a && a.id;
    gpRender(mes);
    if (id && document.getElementById(id)) { try { document.getElementById(id).focus(); } catch (e) {} }
  }, 0);
}
function gpFila(m, fid) { return (m.filas || []).filter(function (f) { return f.id === fid; })[0]; }
function gpSetFila(mes, fid, campo, el) {
  var v = el.value;
  gpsEditar(mes, function (m) {
    var f = gpFila(m, fid); if (!f) return false;
    if (campo === "importe") f.importe = gpNum(v);
    else f[campo] = String(v || "").trim();
  });
}
function gpUsarRef(mes, fid, monto) { gpsEditar(mes, function (m) { var f = gpFila(m, fid); if (!f) return false; f.importe = monto; }); }
// Gastos fijos (📌): se marcan una vez, la marca pasa a los meses siguientes y
// un solo botón les copia el último importe a todos.
function gpFijo(mes, fid) { gpsEditar(mes, function (m) { var f = gpFila(m, fid); if (!f) return false; f.fijo = !f.fijo; }); }
function gpFijosListos(mes) {
  return GP_DATA.porMes[mes].filas.filter(function (f) { return f.fijo && gpFalta(f) && f.ref != null; });
}
function gpCopiarFijos(mes) {
  var l = gpFijosListos(mes);
  gpsEditar(mes, function (m) { l.forEach(function (r) { var f = gpFila(m, r.id); if (f && f.importe == null) f.importe = r.ref; }); });
}
function gpHoy() { var h = new Date(); return h.getFullYear() + "-" + ("0" + (h.getMonth() + 1)).slice(-2) + "-" + ("0" + h.getDate()).slice(-2); }
function gpPague(mes, fid, si) { gpsEditar(mes, function (m) { var f = gpFila(m, fid); if (!f) return false; f.fecha = si ? gpHoy() : ""; }); }
// Cuánto cambió contra el último importe anterior. raro: conviene mirarlo.
function gpVariacion(f) {
  if (f.importe == null || !(f.prev > 0)) return null;
  var r = f.importe / f.prev, p = Math.round((r - 1) * 100);
  return { pct: p, cero: r >= 5 || r <= 0.2, raro: r >= 1.5 || r <= 0.65 };
}
// Secciones plegables: recuerdan si estaban abiertas aunque se repinte.
var _gpAbierto = {};
function gpDet(k, titulo, cuerpo, abierto) {
  var op = _gpAbierto[k] != null ? _gpAbierto[k] : !!abierto;
  return '<details style="margin-top:12px"' + (op ? ' open' : '') + '><summary onclick="_gpAbierto[\'' + k + '\']=!this.parentNode.open" style="cursor:pointer;font-size:.78rem;font-weight:700;color:rgba(32,36,31,.65)">' + titulo + '</summary>' + cuerpo + '</details>';
}
function gpAgregarRubro(mes) {
  var n = prompt("Nombre del gasto nuevo (ej: «⚡ EDEA - Consultorio 3»):");
  if (!n || !n.trim()) return;
  gpsEditar(mes, function (m) { m.filas.push({ id: gpsNid(), rubro: n.trim(), detalle: "", importe: null, metodo: "", fecha: "", comp: "", nota: "" }); });
}
function gpBorrarFila(mes, fid) {
  var st = gpsLeer(), f = st && st.meses[mes] && gpFila(st.meses[mes], fid);
  if (!f || !confirm("¿Sacar «" + gpLimpio(f.rubro) + "» de " + gpCap(mes) + "?\n(Los otros meses no cambian.)")) return;
  gpsEditar(mes, function (m) { m.filas = m.filas.filter(function (x) { return x.id !== fid; }); });
}
function gpSetEmp(mes, i, campo, el) {
  var v = el.value;
  gpsEditar(mes, function (m) {
    var e = m.emp[i]; if (!e) return false;
    if (campo === "nombre") e.nombre = String(v || "").trim(); else e[campo] = gpNum(v);
  });
}
function gpAgregarEmp(mes) {
  var n = prompt("Nombre de la persona:");
  if (!n || !n.trim()) return;
  gpsEditar(mes, function (m) { (m.emp = m.emp || []).push({ nombre: n.trim(), sa: null, sb: null }); });
}
function gpBorrarEmp(mes, i) {
  var st = gpsLeer(), e = st && st.meses[mes] && st.meses[mes].emp[i];
  if (!e || !confirm("¿Sacar a " + e.nombre + " de los sueldos de " + gpCap(mes) + "?")) return;
  gpsEditar(mes, function (m) { m.emp.splice(i, 1); });
}
function gpSetSec(mes, campo, el) {
  var v = gpNum(el.value);
  gpsEditar(mes, function (m) { m.sec = m.sec || {}; if (v == null) delete m.sec[campo]; else m.sec[campo] = v; });
}
function gpAgregarRec(mes) {
  var q = prompt("¿Quién dejó el efectivo? (ej: «Efectivo Fisser»)", "Efectivo ");
  if (!q || !q.trim()) return;
  var mo = gpNum(prompt("Monto:") || "");
  if (mo == null) return;
  gpsEditar(mes, function (m) { (m.recibido = m.recibido || []).push({ quien: q.trim(), monto: mo }); });
}
function gpBorrarRec(mes, i) { gpsEditar(mes, function (m) { m.recibido.splice(i, 1); }); }

// ── Débitos y transferencias desde el resumen BBVA (Conciliación) ────
// Débitos automáticos: los une retDebitos (js/retiro-efectivo.js).
// Transferencias (pedido de Marcelo, 21/12/2026): las salidas del BBVA del
// mes que no son débitos, impuestos, comisiones ni movimientos propios. La
// primera vez se elige a mano qué transferencia es cada gasto; el panel
// recuerda el CUIT (o el nombre) de ese destinatario por gasto
// (store.transfMap) y los meses siguientes la encuentra solo.
function gpDebitosBBVA(mes) {
  if (typeof retDebitos !== "function") return null;
  try { return retDebitos(gpMesYm(mes)); } catch (e) { return null; }
}
function gpYmMas(ym, d) {
  var p = ym.split("-"), y = +p[0], m = +p[1] - 1 + d;
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  return y + "-" + ("0" + (m + 1)).slice(-2);
}
function gpNormTxt(t) {
  return String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}
function gpRubroKey(r) { return gpNormTxt(gpLimpio(r)); }
// Salidas del BBVA con fecha en el mes. null si no hay resumen importado.
function gpBancoSalidas(mes) {
  if (typeof concMovsMes !== "function" || typeof concIdx !== "function") return null;
  var ym = gpMesYm(mes), idx = concIdx();
  if (idx.bbva.indexOf(ym) === -1 && idx.bbva.indexOf(gpYmMas(ym, 1)) === -1) return null;
  var out = [], vistos = {};
  [gpYmMas(ym, -1), ym, gpYmMas(ym, 1)].forEach(function (m) {
    if (idx.bbva.indexOf(m) === -1) return;
    concMovsMes(m).forEach(function (mv) {
      if (!(mv.imp < 0) || String(mv.f).slice(0, 7) !== ym || /DEBITO DIRECTO/.test(mv.c)) return;
      var cat = typeof concCatAuto === "function" ? concCatAuto(mv) : "";
      if (/^(imp|banco|pf|propias|sueldos|efectivo|servicios)$/.test(cat)) return;
      var fir = mv.f + "|" + mv.c + "|" + mv.imp;
      if (vistos[fir]) return;
      vistos[fir] = 1;
      out.push({ id: mv.id, f: mv.f, imp: -mv.imp, cuit: mv.cuit || "", nom: mv.nom || "", c: mv.c,
                 key: mv.cuit ? "c:" + mv.cuit : (mv.nom ? "n:" + gpNormTxt(mv.nom) : "") });
    });
  });
  return out;
}
function gpMovTxt(mv) {
  return mv.f.slice(8) + "/" + mv.f.slice(5, 7) + " · " + (mv.nom || mv.c).slice(0, 38) + (mv.cuit && !mv.nom ? "" : "") + " · " + gpPdfMoneda(mv.imp);
}
// { sinResumen, porFila:{fid:mov}, libres:[mov] } para los gastos por
// transferencia sin importe.
function gpTransfBBVA(mes) {
  var movs = gpBancoSalidas(mes);
  var res = { sinResumen: movs == null, porFila: {}, libres: [] };
  if (!movs) return res;
  var st = gpsLeer(), sm = st && st.meses[mes], mapa = (st && st.transfMap) || {};
  var usado = {};
  ((sm && sm.filas) || []).forEach(function (f) { if (f.banco) usado[f.banco] = 1; });
  var d = GP_DATA && GP_DATA.porMes[mes];
  ((d && d.filas) || []).forEach(function (f) {
    if (f.importe != null || gpGrupoPago(f.metodo) !== "transf") return;
    var k = mapa[gpRubroKey(f.rubro)];
    if (!k) return;
    var c = movs.filter(function (m) { return !usado[m.id] && m.key === k; });
    if (!c.length) return;
    var ref = f.ref;
    if (ref != null) c.sort(function (a, b) { return Math.abs(a.imp - ref) - Math.abs(b.imp - ref); });
    res.porFila[f.id] = c[0]; usado[c[0].id] = 1;
  });
  res.libres = movs.filter(function (m) { return !usado[m.id]; });
  return res;
}
function gpElegirTransf(mes, fid, movId) {
  if (!movId) return;
  var mv = (gpBancoSalidas(mes) || []).filter(function (m) { return m.id === movId; })[0];
  if (!mv) return;
  var st = gpsLeer(); if (!st) return;
  var m = st.meses[mes], f = m && gpFila(m, fid);
  if (!f) return;
  f.importe = mv.imp; f.fecha = mv.f; f.banco = mv.id;
  if (mv.key) { st.transfMap = st.transfMap || {}; st.transfMap[gpRubroKey(f.rubro)] = mv.key; }
  gpsGuardar(st);
  gpRender(mes);
}
function gpCompletarBBVA(mes) {
  var deb = gpDebitosBBVA(mes), tr = gpTransfBBVA(mes);
  if ((!deb || deb.sinResumen) && tr.sinResumen) { alert("Todavía no está importado el resumen BBVA de " + gpCap(mes) + ". Importalo en Conciliación (⬆ Importar mes) y volvé a tocar este botón."); return; }
  var nD = 0, nT = 0;
  gpsEditar(mes, function (m) {
    if (deb && !deb.sinResumen) deb.filas.forEach(function (r) {
      if (!r.mov || r.f.importe != null) return;
      var f = gpFila(m, r.f.id); if (!f) return;
      f.importe = r.mov.imp; if (!f.fecha) f.fecha = r.mov.f; nD++;
    });
    Object.keys(tr.porFila).forEach(function (fid) {
      var f = gpFila(m, fid), mv = tr.porFila[fid]; if (!f || f.importe != null) return;
      f.importe = mv.imp; f.fecha = mv.f; f.banco = mv.id; nT++;
    });
    if (!nD && !nT) return false;
  });
  var sinMov = deb && !deb.sinResumen ? deb.filas.filter(function (r) { return !r.mov && r.f.importe == null && !gpSinDeuda(r.f); }).length : 0;
  var tSin = GP_DATA.porMes[mes].filas.filter(function (f) { return gpFalta(f) && gpGrupoPago(f.metodo) === "transf"; }).length - nT;
  var msg = (nD || nT) ? "Listo: " + (nD ? nD + " débito(s) automático(s)" : "") + (nD && nT ? " y " : "") + (nT ? nT + " transferencia(s)" : "") + " completados con importe y fecha del BBVA."
                       : "No hay nada nuevo para completar solo.";
  if (tSin > 0) msg += "\n\n" + tSin + " transferencia(s) sin reconocer: elegí en cada una, debajo del importe, cuál es en «🏦 elegir del BBVA». El mes que viene se completan solas.";
  if (sinMov) msg += "\n\n" + sinMov + " débito(s) no aparecen en el resumen: asignalos en Retiro de efectivo → Débitos automáticos.";
  setTimeout(function () { alert(msg); }, 50);
}

// ── Aviso diario en "Tareas de hoy" (pedido de Marcelo, 21/12/2026: "que
// me molestes para tenerlo al día"). Meses ya terminados con importes sin
// cargar, más el mes en curso desde el 20; y si el mes en curso no empezó,
// desde el día 3.
function gpAvisoTareas() {
  var st = gpsLeer();
  if (!st) { gpsPull(); return null; }
  var d = gpDesdeStore(st), hoy = new Date();
  var cur = MESES_NOMBRES[hoy.getMonth()] + (hoy.getFullYear() === PERIODOS_ANIO_BASE ? "" : String(hoy.getFullYear()));
  var oCur = gpMesOrden(cur), partes = [], tot = 0, viejo = false;
  d.meses.filter(function (m) { return !d.porMes[m].proyectado; }).slice(-6).forEach(function (m) {
    var o = gpMesOrden(m);
    if (o > oCur || (o === oCur && hoy.getDate() < 20)) return;
    var n = d.porMes[m].filas.filter(gpFalta).length;
    if (!n) return;
    tot += n; partes.push(gpCap(m) + " " + n);
    if (o <= oCur - 2) viejo = true;
  });
  var noEmp = !st.meses[cur] && hoy.getDate() >= 3;
  if (!tot && !noEmp) return null;
  var txt = "Gastos mensuales: " + (tot ? "faltan " + tot + " importe" + (tot === 1 ? "" : "s") + " (" + partes.join(" · ") + ")" : "")
    + (noEmp ? (tot ? "; " : "") + "falta empezar " + gpCap(cur) : "");
  return { ico: viejo ? "🔴" : "🟡", txt: txt, fn: "renderGastosPagos()", lbl: "Cargar" };
}

// ══════ PANTALLA ════════════════════════════════════════════════════
var GP_METODOS_BASE = ["💵 Efectivo", "🏪 Pago fácil", "🏦 Transferencia BBVA", "📲 Mercado Pago", "🏦 Brubank", "🏦Adherido a Deb.Aut", "💳 TC FC CEOT", "⏳ Pendiente", "Sin deuda"];

function renderGastosPagos() {
  cerrarAdmSidenav();
  admDesactivarSidebar();
  var b = document.getElementById("adm-sidenav-gastospagos");
  if (b) b.className = "adm-sidenav-btn active";
  admSubtabs("gastos", "gastospagos");
  document.getElementById("adm-content").innerHTML =
    '<style>.gp-in{width:100%;box-sizing:border-box;border:1px solid transparent;background:transparent;font:inherit;padding:3px 5px;border-radius:5px;color:inherit}' +
    '.gp-in:hover{border-color:rgba(32,36,31,.15)}.gp-in:focus{border-color:#1f3a2e;background:#fff;outline:none}' +
    '.gp-in.falta{background:rgba(217,160,40,.12);border-color:rgba(217,160,40,.45)}.gp-num{text-align:right}' +
    '.gp-btn{border:1px solid rgba(32,36,31,.2);background:#fff;border-radius:7px;padding:4px 11px;font-size:.72rem;font-weight:700;cursor:pointer;font-family:inherit;color:rgba(32,36,31,.7)}' +
    '.gp-btn.pri{background:#1f3a2e;border-color:#1f3a2e;color:#fff}.gp-btn:disabled{opacity:.45;cursor:default}' +
    '.gp-x{border:0;background:none;cursor:pointer;color:rgba(32,36,31,.3);font-size:.85rem;padding:0 4px}.gp-x:hover{color:#b13a2c}' +
    '.gp-card{background:rgba(32,36,31,.03);border:1px solid rgba(32,36,31,.1);border-radius:8px;padding:10px 12px;font-size:.78rem}</style>' +
    '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px">' +
      '<div class="adm-sec-title" style="margin:0">Gastos y Pagos</div>' +
      '<button class="gp-btn pri" onclick="document.getElementById(\'recPdfInput\').click()" style="margin-left:auto;flex-shrink:0">📄 Importar recibos de sueldo</button>' +
      '<button class="gp-btn" onclick="rfAbrir()" style="flex-shrink:0">✍ Firmar recibos</button>' +
      '<input type="file" id="recPdfInput" accept="application/pdf" multiple style="display:none" onchange="recImportar(this.files)">' +
      '<button id="gpRefreshBtn" class="gp-btn" onclick="gpRefrescar(this)" style="flex-shrink:0">↻ Actualizar</button>' +
    '</div>' +
    '<div id="gpBody" style="font-size:.8rem;color:rgba(32,36,31,.5);padding:20px 4px">⏳ Cargando…</div>';
  if (GP_DATA) { gpRender(); return; }
  gpTraer();
}
function gpTraer() {
  gpFetch(function (data, err) {
    var body = document.getElementById("gpBody");
    var btn = document.getElementById("gpRefreshBtn");
    if (btn) { btn.disabled = false; btn.textContent = "↻ Actualizar"; }
    if (!body) return;
    if (!data) {
      body.innerHTML = '<div style="color:#b13a2c">No se pudieron traer los datos (' + gpEsc(err || "?") + '). <button class="gp-btn" onclick="gpRefrescar(this)">Reintentar</button></div>';
      return;
    }
    gpRender();
  });
}
function gpRefrescar(btn) {
  if (btn) { btn.disabled = true; btn.textContent = "⏳ …"; }
  GP_DATA = null; _gpsPulled = false;
  gpTraer();
}
function gpSoloFalta(on) { _gpSoloFalta = !!on; gpRender(_gpMesAct); }

function gpTotalDividirHtml(mes) {
  var t = gpTotalDividir(mes);
  if (!t) return '';
  var ap = t.estimado ? '≈ ' : '';
  var fila = function (l, v) { return '<div style="display:flex;justify-content:space-between;gap:10px"><span>' + l + '</span><span>' + v + '</span></div>'; };
  return '<div id="gpTotalDiv" style="margin:8px 0;padding:8px 10px;border-radius:8px;background:rgba(31,58,46,.07);color:#1f3a2e;font-weight:700">' +
    '<div style="font-weight:400;font-size:.72rem;padding-bottom:6px;margin-bottom:6px;border-bottom:1px solid rgba(31,58,46,.2)">' + gpPartesHtml(t) + '</div>' +
    fila('Total a dividir ÷ 13' + (t.manual != null ? ' (puesto a mano)' : ''), ap + fmt(t.total)) +
    fila('Por profesional', ap + fmt(Math.round(t.total / 13))) +
    '<div style="font-weight:400;font-size:.7rem;color:rgba(32,36,31,.6);margin-top:4px">' +
      (t.manual != null ? (t.manual !== t.suma ? 'La suma automática da ' + fmt(t.suma) + '. Borrá el importe a mano para usarla.' : '')
        : (t.faltan.length ? '<b style="color:#8a5a00">Falta cargar ' + gpEsc(t.faltan.join(', ')) + '.</b> Después pasa solo al reparto.'
          : '✓ Pasa solo al reparto.' + (t.estimado ? ' Lo marcado con ≈ es estimado.' : ''))) +
      ' <a href="javascript:void(0)" onclick="gastosTabReparto()" style="color:#1f3a2e;font-weight:700">Ir al reparto →</a></div></div>';
}
function gpRender(mes) {
  if (!GP_DATA) return;
  var body = document.getElementById("gpBody");
  if (!body) return;
  var meses = GP_DATA.meses;
  var edit = GP_DATA.origen === "panel";
  if (!meses.length) { body.innerHTML = "Sin meses cargados."; return; }
  if (!mes || meses.indexOf(mes) === -1) {
    mes = _gpMesAct;
    if (!mes || meses.indexOf(mes) === -1) {
      var hoy = new Date();
      var idHoy = MESES_NOMBRES[hoy.getMonth()] + (hoy.getFullYear() === PERIODOS_ANIO_BASE ? "" : String(hoy.getFullYear()));
      mes = meses.indexOf(idHoy) !== -1 ? idHoy : meses[meses.length - 1];
    }
  }
  _gpMesAct = mes;
  var d = GP_DATA.porMes[mes];
  var reales = meses.filter(function (m) { return !GP_DATA.porMes[m].proyectado; });

  // ── Meses con importes sin cargar (últimos 6 reales) ──
  var faltan = reales.slice(-6).map(function (m) {
    return { m: m, n: GP_DATA.porMes[m].filas.filter(gpFalta).length };
  }).filter(function (x) { return x.n > 0; });

  var chips = meses.map(function (m) {
    var on = m === mes, pm = GP_DATA.porMes[m];
    var nf = pm.proyectado ? 0 : pm.filas.filter(gpFalta).length;
    return '<button onclick="gpRender(\'' + m + '\')" style="flex-shrink:0;font-size:.72rem;padding:4px 12px;border-radius:20px;border:1px ' + (pm.proyectado ? 'dashed ' : 'solid ') +
      (on ? '#1f3a2e' : 'rgba(32,36,31,.15)') + ';background:' + (on ? '#1f3a2e' : (pm.proyectado ? 'transparent' : 'rgba(32,36,31,.05)')) +
      ';color:' + (on ? '#fff' : 'rgba(32,36,31,.55)') + ';font-weight:600;cursor:pointer;font-family:inherit">' + gpCap(m) +
      (nf ? ' <span style="color:' + (on ? '#ffd27a' : '#b7791f') + '">·' + nf + '</span>' : '') + '</button>';
  }).join("");

  var h = '';
  if (!edit) {
    h += '<div style="background:rgba(217,160,40,.1);border:1px solid rgba(217,160,40,.45);border-radius:8px;padding:10px 12px;margin-bottom:12px;font-size:.78rem;color:#20241f">' +
      '<b>Todavía se está leyendo la planilla de Google</b> (solo lectura). Pasá los datos al panel una sola vez y desde ahí se carga todo acá; la planilla queda como archivo y no se vuelve a usar.' +
      '<div style="margin-top:8px"><button class="gp-btn pri" onclick="gpsImportar(this)">Pasar los datos al panel</button></div></div>';
  } else if (faltan.length) {
    h += '<div style="background:rgba(217,160,40,.08);border:1px solid rgba(217,160,40,.35);border-radius:8px;padding:7px 12px;margin-bottom:10px;font-size:.76rem;color:#20241f">' +
      '<b>Falta cargar:</b> ' + faltan.map(function (x) {
        return '<a href="javascript:void(0)" onclick="gpRender(\'' + x.m + '\')" style="color:#8a5a00;font-weight:700">' + gpCap(x.m) + ' (' + x.n + ')</a>';
      }).join(' · ') + '</div>';
  }
  h += '<div class="adm-sf-wrap" id="gpChipsWrap" style="margin-bottom:12px"><div id="gpChipsScroll" style="display:flex;gap:6px;overflow-x:auto;scrollbar-width:none">' + chips + '</div></div>';

  if (d.proyectado) {
    h += '<div class="gp-card" style="margin-bottom:12px;background:rgba(31,58,46,.05)"><b>' + gpCap(mes) + '</b> todavía no empezó. ' +
      (edit ? 'Se arma con los mismos gastos, detalle y método de pago de <b>' + gpCap(d.base) + '</b>, sin importes.' +
              '<div style="margin-top:8px"><button class="gp-btn pri" onclick="gpEmpezarMes(\'' + mes + '\')">Empezar ' + gpCap(mes) + '</button></div>'
            : 'Abajo, los gastos de ' + gpCap(d.base) + ' con el último importe conocido (estimado).') + '</div>';
  }

  // ── Avance de carga + débitos BBVA ──
  var real = !d.proyectado;
  var nFalta = real ? d.filas.filter(gpFalta).length : 0;
  var nCarg = d.filas.filter(function (f) { return f.importe != null; }).length;
  var nTot = d.filas.filter(function (f) { return !gpSinDeuda(f) || f.importe != null; }).length;
  if (real && edit) {
    var bbSin = d.filas.filter(function (f) { return gpFalta(f) && (gpEsDebitoAut(f.metodo) || gpGrupoPago(f.metodo) === "transf"); }).length;
    var debMsg = '';
    if (bbSin) {
      var deb = gpDebitosBBVA(mes), trb = gpTransfBBVA(mes);
      var sinRes = (!deb || deb.sinResumen) && trb.sinResumen;
      var listos = (deb && !deb.sinResumen ? deb.filas.filter(function (r) { return r.mov && r.f.importe == null; }).length : 0) + Object.keys(trb.porFila).length;
      debMsg = '<button class="gp-btn' + (listos ? ' pri' : '') + '" onclick="gpCompletarBBVA(\'' + mes + '\')">🏦 Completar desde el BBVA' + (listos ? ' (' + listos + ')' : '') + '</button>' +
        (sinRes ? ' <span style="font-size:.7rem;color:rgba(32,36,31,.5)">— falta importar el resumen BBVA de ' + gpCap(mes) + ' en <a href="javascript:void(0)" onclick="renderConciliacion()">Conciliación</a></span>'
                : ' <span style="font-size:.7rem;color:rgba(32,36,31,.5)">débitos automáticos y transferencias</span>');
    }
    var fij = gpFijosListos(mes).length;
    if (fij) debMsg = '<button class="gp-btn pri" onclick="gpCopiarFijos(\'' + mes + '\')">📌 Copiar ' + fij + (fij === 1 ? ' gasto fijo' : ' gastos fijos') + '</button> ' + debMsg;
    var raros = d.filas.filter(function (f) { var v = gpVariacion(f); return v && v.raro; });
    if (raros.length) debMsg += '<div style="font-size:.74rem;color:#8a5a00;margin-top:6px"><b>⚠ Para revisar, cambiaron mucho:</b> ' + raros.map(function (f) {
      var v = gpVariacion(f); return gpEsc(gpLimpio(f.rubro)) + ' (' + (v.pct > 0 ? '+' : '−') + Math.abs(v.pct) + ' %)'; }).join(' · ') + '</div>';
    var tr = gpTotalDividir(mes), pub = typeof gastosAPubAvisosHtml === "function" && periodoAnterior(mes) ? gastosAPubAvisosHtml(periodoAnterior(mes)) : '';
    var resumen = tr ? '<div id="gpResumen" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:8px;padding-top:8px;border-top:1px solid rgba(32,36,31,.1)">' +
      '<span>Total a dividir <b>' + (tr.estimado ? '≈ ' : '') + fmt(tr.total) + '</b> · por profesional <b>' + (tr.estimado ? '≈ ' : '') + fmt(Math.round(tr.total / 13)) + '</b></span>' +
      '<button class="gp-btn" onclick="gastosTabReparto()">Ir al reparto →</button></div>' + pub : '';
    var pct = nTot ? Math.round(nCarg / nTot * 100) : 100;
    h += '<div class="gp-card" style="margin-bottom:12px">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">' +
        '<span><b>' + gpCap(mes) + ':</b> ' + nCarg + ' de ' + nTot + ' importes cargados' + (nFalta ? ' · <b style="color:#b7791f">faltan ' + nFalta + '</b>' : ' · <b style="color:#16a34a">✓ completo</b>') + '</span>' +
        '<label style="font-size:.72rem;cursor:pointer;color:rgba(32,36,31,.65)"><input type="checkbox" ' + (_gpSoloFalta ? 'checked ' : '') + 'onchange="gpSoloFalta(this.checked)" style="vertical-align:-2px"> Ver solo lo que falta</label>' +
      '</div>' +
      '<div style="height:5px;background:rgba(32,36,31,.08);border-radius:3px;margin:7px 0 ' + (debMsg ? '8px' : '0') + '"><div style="height:100%;width:' + pct + '%;background:' + (nFalta ? '#d9a028' : '#16a34a') + ';border-radius:3px"></div></div>' +
      debMsg + resumen + '</div>';
  }

  // ── A pagar (efectivo / pago fácil / transferencias) ──
  var gAP = gpPorPagar(mes), pidePago = real && gpPidePago(mes);
  var nPag = pidePago ? d.filas.filter(function (f) { return f.estado === "pagado" && !gpEsDebitoAut(f.metodo); }).length : 0;
  var nAP = gAP.efectivo.length + gAP.pagofacil.length + gAP.transf.length;
  var nDeb = d.filas.filter(function (f) { return gpEsDebitoAut(f.metodo); }).length;
  h += '<div style="background:rgba(31,58,46,.06);border:1px solid rgba(31,58,46,.18);border-radius:8px;padding:8px 12px;margin-bottom:12px;font-size:.76rem">' +
    '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">' +
      '<span><b>' + (pidePago ? 'Falta pagar ' : 'A pagar ') + gpCap(mes) + ':</b> ' + (nPag && !nAP ? '✓ nada, está todo pagado ' : '') + GP_GRUPOS.map(function (gr) {
        return gr.lbl + ' <b>' + (gpHayEstim(gAP[gr.k]) ? '≈ ' : '') + fmt(gpSuma(gAP[gr.k])) + '</b> (' + gAP[gr.k].length + ')';
      }).join(' · ') +
      (nPag ? ' <span style="color:#16a34a">· ' + nPag + ' ya pagado' + (nPag === 1 ? '' : 's') + '</span>' : '') +
      (nDeb ? ' <span style="color:rgba(32,36,31,.5)">· ' + nDeb + ' por débito automático, no incluidos</span>' : '') + '</span>' +
      '<button class="gp-btn pri" onclick="gpExportarAPagar(\'' + mes + '\')"' + (nAP ? '' : ' disabled') + '>⬇ Listado a pagar (PDF)</button>' +
    '</div></div>';

  // ── Tabla de gastos ──
  var stColor = { pagado: "#16a34a", pendiente: "#b13a2c", sindato: "rgba(32,36,31,.35)", apagar: "#8a5a00", debito: "rgba(32,36,31,.5)" };
  var stLbl = { pagado: "Pagado", pendiente: "Pendiente", sindato: "Sin dato", apagar: "A pagar", debito: "Débito aut." };
  var puedeEditar = edit && real;
  var fmtN = function (n) { return n == null ? "" : Number(n).toLocaleString("es-AR", { maximumFractionDigits: 2 }); };
  var filasVer = d.filas.filter(function (f) { return !(_gpSoloFalta && real && !gpFalta(f)); });
  var trRow = puedeEditar ? gpTransfBBVA(mes) : null;
  var bbvaSel = function (f) {
    if (!trRow || trRow.sinResumen || f.importe != null || gpGrupoPago(f.metodo) !== "transf") return '';
    var sug = trRow.porFila[f.id];
    if (sug) return '<div style="font-size:.66rem;color:#1f3a2e;text-align:right">🏦 BBVA ' + gpEsc(gpMovTxt(sug)) + '</div>';
    if (!trRow.libres.length) return '';
    return '<select onchange="gpElegirTransf(\'' + mes + '\',\'' + f.id + '\',this.value)" style="width:100%;font-size:.66rem;font-family:inherit;margin-top:2px;color:#1f3a2e">' +
      '<option value="">🏦 elegir del BBVA…</option>' + trRow.libres.map(function (m) { return '<option value="' + gpEsc(m.id) + '">' + gpEsc(gpMovTxt(m)) + '</option>'; }).join("") + '</select>';
  };
  var rows = filasVer.map(function (f) {
    var deb = gpEsDebitoAut(f.metodo), sd = gpSinDeuda(f), falta = real && gpFalta(f);
    var st = sd && f.importe == null ? '<span style="color:rgba(32,36,31,.4)">Sin deuda</span>' : '<span style="color:' + stColor[f.estado] + '">' + stLbl[f.estado] + '</span>';
    if (!puedeEditar) {
      var imp = f.importe != null ? fmt(f.importe) : (f.ref != null ? '<i style="font-weight:400;color:rgba(32,36,31,.55)" title="Estimado: último importe (' + periodoNombre(f.refMes) + ')">≈ ' + fmt(f.ref) + '</i>' : '—');
      return '<tr' + (deb ? ' style="opacity:.6"' : '') + '><td>' + gpEsc(f.rubro) + '</td><td style="color:rgba(32,36,31,.5);font-size:.72rem">' + gpEsc(f.detalle) + '</td>' +
        '<td style="text-align:right;font-weight:700">' + imp + '</td><td style="font-size:.72rem;color:rgba(32,36,31,.6)">' + gpEsc(f.metodo) + '</td>' +
        '<td style="font-size:.72rem">' + gpEsc(f.fecha) + '</td><td style="font-size:.72rem">' + gpEsc(f.comp) + '</td>' +
        '<td style="text-align:center;font-size:.68rem;font-weight:700">' + st + '</td><td></td></tr>';
    }
    var on = function (campo) { return ' id="gpi_' + f.id + '_' + campo + '" onchange="gpSetFila(\'' + mes + '\',\'' + f.id + '\',\'' + campo + '\',this)"'; };
    var refBtn = (f.importe == null && f.ref != null)
      ? '<button class="gp-x" style="color:#1f3a2e;font-size:.68rem;white-space:nowrap" title="Usar el último importe (' + periodoNombre(f.refMes) + ')" onclick="gpUsarRef(\'' + mes + '\',\'' + f.id + '\',' + f.ref + ')">= ' + fmt(f.ref) + '</button>' : '';
    if (pidePago && f.importe != null) {
      if (f.estado === "pagado") st += ' <button class="gp-x" title="Deshacer: todavía no lo pagué" onclick="gpPague(\'' + mes + '\',\'' + f.id + '\',false)">↩</button>';
      else if (f.estado !== "debito") st = '<button class="gp-btn" style="padding:3px 9px;font-size:.68rem" title="Marca el pago con la fecha de hoy" onclick="gpPague(\'' + mes + '\',\'' + f.id + '\',true)">Pagué</button>';
    }
    var va = gpVariacion(f), vaHtml = va && (va.raro || Math.abs(va.pct) >= 10)
      ? '<div title="' + periodoNombre(f.prevMes) + ': ' + fmt(f.prev) + '" style="font-size:.66rem;text-align:right;' + (va.raro ? 'color:#b13a2c;font-weight:700' : 'color:rgba(32,36,31,.5)') + '">' +
        (va.raro ? '⚠ ' : '') + (va.pct > 0 ? '+' : '−') + Math.abs(va.pct) + ' % vs. ' + periodoNombre(f.prevMes) + (va.cero ? ' · ¿un cero de más o de menos?' : '') + '</div>' : '';
    var compLink = /^https?:\/\//.test(f.comp || "") ? ' <a href="' + gpEsc(f.comp) + '" target="_blank" title="Abrir comprobante" style="text-decoration:none">🔗</a>' : '';
    return '<tr' + (deb ? ' title="Débito automático — no entra en el listado a pagar"' : '') + '>' +
      '<td style="min-width:150px"><input class="gp-in" value="' + gpEsc(f.rubro) + '"' + on("rubro") + '></td>' +
      '<td style="min-width:120px"><input class="gp-in" style="font-size:.72rem;color:rgba(32,36,31,.6)" value="' + gpEsc(f.detalle) + '"' + on("detalle") + '></td>' +
      '<td style="min-width:150px"><input class="gp-in gp-num' + (falta ? ' falta' : '') + '" inputmode="decimal" style="font-weight:700" placeholder="' + (f.ref != null ? '≈ ' + fmtN(f.ref) : '') + '" value="' + fmtN(f.importe) + '"' + on("importe") + '>' + refBtn + bbvaSel(f) + vaHtml + '</td>' +
      '<td style="min-width:130px"><input class="gp-in" list="gpMetodos" style="font-size:.72rem" value="' + gpEsc(f.metodo) + '"' + on("metodo") + '></td>' +
      '<td style="min-width:120px"><input class="gp-in" type="date" style="font-size:.72rem" value="' + gpEsc(f.fecha) + '"' + on("fecha") + '></td>' +
      '<td style="min-width:110px;white-space:nowrap"><input class="gp-in" style="font-size:.72rem;width:calc(100% - 20px)" placeholder="N° factura o link" value="' + gpEsc(f.comp) + '"' + on("comp") + '>' + compLink + '</td>' +
      '<td style="text-align:center;font-size:.68rem;font-weight:700">' + st + '</td>' +
      '<td style="white-space:nowrap"><button class="gp-x" aria-pressed="' + !!f.fijo + '" style="' + (f.fijo ? 'opacity:1' : 'opacity:.3;filter:grayscale(1)') + '" title="' + (f.fijo ? 'Gasto fijo: se copia con «Copiar gastos fijos». Tocá para desmarcarlo' : 'Marcar como gasto fijo (mismo importe todos los meses)') + '" onclick="gpFijo(\'' + mes + '\',\'' + f.id + '\')">📌</button>' +
      '<button class="gp-x" title="Sacar este gasto de ' + gpCap(mes) + '" onclick="gpBorrarFila(\'' + mes + '\',\'' + f.id + '\')">✕</button></td></tr>';
  }).join("");
  var metodos = {};
  GP_METODOS_BASE.forEach(function (x) { metodos[x] = 1; });
  meses.forEach(function (m) { GP_DATA.porMes[m].filas.forEach(function (f) { if (f.metodo) metodos[f.metodo] = 1; }); });
  h += '<datalist id="gpMetodos">' + Object.keys(metodos).map(function (x) { return '<option value="' + gpEsc(x) + '">'; }).join("") + '</datalist>' +
    '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>' +
    '<th>Gasto</th><th>Detalle / N° cuenta</th><th style="text-align:right">Importe</th><th>Método de pago</th><th>Fecha de pago</th><th>Comprobante</th><th style="text-align:center">Estado</th><th></th>' +
    '</tr></thead><tbody>' + (rows || '<tr><td colspan="8" style="color:rgba(32,36,31,.5)">' + (_gpSoloFalta ? '✓ No falta cargar nada.' : 'Sin gastos.') + '</td></tr>') + '</tbody></table></div>';
  h += '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;font-size:.72rem;color:rgba(32,36,31,.55);margin-top:8px">' +
    '<span>' + (puedeEditar ? '<button class="gp-btn" onclick="gpAgregarRubro(\'' + mes + '\')">＋ Agregar gasto</button> ' : '') +
      '<span style="margin-left:4px">Se guarda solo al salir de cada casillero.</span></span>' +
    '<span><b>Total servicios y honorarios ' + gpCap(mes) + ': ' + (d.total != null ? fmt(d.total) : '—') + '</b>' +
      (d.totalPlanilla != null && d.total != null && Math.abs(d.totalPlanilla - d.total) >= 1 ? ' <span title="Total que figuraba en la planilla">(planilla: ' + fmt(d.totalPlanilla) + ')</span>' : '') + '</span></div>';

  // ── Totales del mes ──
  var sc = d.sec || {};
  var sueldoTot = sc.sueldoTot != null ? sc.sueldoTot : (((sc.sueldoA || 0) + (sc.sueldoB || 0)) || null);
  var lin = function (lbl, val) {
    return '<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0;border-bottom:1px solid rgba(32,36,31,.07)"><span style="color:rgba(32,36,31,.7)">' + lbl + '</span><span style="font-weight:700">' + (val != null ? fmt(val) : '—') + '</span></div>';
  };
  var linEd = function (lbl, campo) {
    if (!puedeEditar) return lin(lbl, sc[campo]);
    return '<div style="display:flex;justify-content:space-between;align-items:center;padding:2px 0;border-bottom:1px solid rgba(32,36,31,.07)"><span style="color:rgba(32,36,31,.7)">' + lbl + '</span>' +
      '<input class="gp-in gp-num" id="gps_' + campo + '" inputmode="decimal" placeholder="— cargar" style="font-weight:700;width:140px" value="' + fmtN(sc[campo]) + '" onchange="gpSetSec(\'' + mes + '\',\'' + campo + '\',this)"></div>';
  };
  h += '<div style="margin-top:18px"><div class="adm-sec-title" style="font-size:.8rem">Totales del mes</div><div class="gp-card">' +
    lin('Servicios · honorarios', d.total) +
    lin('Sueldos empleados, sin aguinaldo' + ((sc.sueldoA != null || sc.sueldoB != null) ? ' (A ' + fmt(sc.sueldoA || 0) + (sc.sueldoB ? ' + B ' + fmt(sc.sueldoB) : ', B sin cargar') + ')' : ''), sueldoTot) +
    linEd('Cargas sociales' + (gpMesConAguinaldo(mes) ? (sc.cargasAguSumar ? ' (la boleta completa, con el aguinaldo)' : ' (sin la parte del aguinaldo)') : ''), 'cargas') + linEd('Sindicatos', 'sindicatos') + linEd('Fondo caja chica', 'cajaChica') +
    linEd('Otros gastos del mes (arreglos, etc.)', 'extra') +
    (gpMesConAguinaldo(mes) && puedeEditar ? '<label style="display:block;font-size:.74rem;margin-top:6px;cursor:pointer"><input type="checkbox" id="gpCargasAgu"' + (sc.cargasAguSumar ? '' : ' checked') + ' onchange="gpSetCargasAgu(\'' + mes + '\',this.checked)"> Las cargas del aguinaldo ya se les descontaron a los profesionales (no se suman)</label>' : '') +
    gpTotalDividirHtml(mes) + linEd('Corregir el total a mano (opcional)', 'divMonto') +
    '<div id="gpEfectivo">' + (typeof retResumenHtml === "function" ? retResumenHtml(mes) : '') + '</div>' +
    '</div></div>';

  // ── Sueldos ──
  var emp = d.emp || [];
  if (emp.length || puedeEditar) {
    var empRows = emp.map(function (e, i) {
      if (!puedeEditar) return '<tr><td>' + gpEsc(e.nombre) + '</td><td style="text-align:right">' + (e.sa != null ? fmt(e.sa) : '—') + '</td><td style="text-align:right">' + (e.sb != null ? fmt(e.sb) : '—') + '</td><td style="text-align:right;font-weight:700">' + (e.tot != null ? fmt(e.tot) : '—') + '</td><td></td></tr>';
      var on = function (c) { return ' id="gpe_' + i + '_' + c + '" onchange="gpSetEmp(\'' + mes + '\',' + i + ',\'' + c + '\',this)"'; };
      return '<tr><td><input class="gp-in" value="' + gpEsc(e.nombre) + '"' + on("nombre") + '></td>' +
        '<td><input class="gp-in gp-num" inputmode="decimal" placeholder="—" value="' + fmtN(e.sa) + '"' + on("sa") + '></td>' +
        '<td><input class="gp-in gp-num" inputmode="decimal" placeholder="—" value="' + fmtN(e.sb) + '"' + on("sb") + '></td>' +
        '<td style="text-align:right;font-weight:700">' + (e.tot != null ? fmt(e.tot) : '—') + '</td>' +
        '<td><button class="gp-x" onclick="gpBorrarEmp(\'' + mes + '\',' + i + ')">✕</button></td></tr>';
    }).join("");
    var nSinSueldo = emp.filter(function (e) { return e.sa == null && e.sb == null; }).length;
    h += gpDet('sueldos', 'Sueldos (' + emp.length + ')' + (real && nSinSueldo ? ' — <span style="color:#b7791f">' + nSinSueldo + ' sin cargar</span>' : ''),
      '<div class="adm-table-wrap" style="margin-top:8px"><table class="adm-table"><thead><tr><th>Empleado</th><th style="text-align:right">Sueldo A</th><th style="text-align:right">Sueldo B</th><th style="text-align:right">Total</th><th></th></tr></thead><tbody>' + empRows + '</tbody></table></div>' +
      (puedeEditar ? '<button class="gp-btn" style="margin-top:6px" onclick="gpAgregarEmp(\'' + mes + '\')">＋ Agregar persona</button>' +
        ' <button class="gp-btn" style="margin-top:6px" onclick="gpTraerSueldoB(\'' + mes + '\')">⏱ Traer Sueldo B de la planilla de horarios</button>' : ''), puedeEditar && nSinSueldo);
  }

  // ── Efectivo que dejaron médicos (lo usa Retiro de efectivo) ──
  var rec = d.recibido || [];
  if (rec.length || puedeEditar) {
    var recTot = rec.reduce(function (a, r) { return a + (r.monto || 0); }, 0);
    h += gpDet('recibido', 'Efectivo que dejaron médicos (' + rec.length + ')' + (recTot ? ' — ' + fmt(recTot) : ''), '<div class="gp-card" style="margin-top:6px">' +
      (rec.length ? rec.map(function (r, i) {
        return '<div style="display:flex;justify-content:space-between;align-items:center;padding:3px 0">' + gpEsc(r.quien) + '<span><b>' + (r.monto != null ? fmt(r.monto) : '—') + '</b>' +
          (puedeEditar ? ' <button class="gp-x" onclick="gpBorrarRec(\'' + mes + '\',' + i + ')">✕</button>' : '') + '</span></div>';
      }).join("") : '<span style="color:rgba(32,36,31,.5)">Nada este mes.</span>') +
      (puedeEditar ? '<div style="margin-top:6px"><button class="gp-btn" onclick="gpAgregarRec(\'' + mes + '\')">＋ Agregar</button></div>' : '') + '</div>');
  }

  // ── Excel para el estudio ──
  var opts = function (sel) {
    return reales.map(function (m) { return '<option value="' + m + '"' + (m === sel ? ' selected' : '') + '>' + gpCap(m) + '</option>'; }).join("");
  };
  var hasta = real ? mes : reales[reales.length - 1];
  h += gpDet('estudio', 'Excel para el estudio contable', '<div class="gp-card" style="margin-top:6px">' +
    'Detalle de los gastos (importe, método, fecha de pago y comprobante), sueldos y resumen por mes, en Excel.' +
    '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:8px">Desde <select id="gpExDesde" style="font-family:inherit">' + opts(hasta) + '</select>' +
    ' hasta <select id="gpExHasta" style="font-family:inherit">' + opts(hasta) + '</select>' +
    ' <button class="gp-btn pri" onclick="gpExcelEstudio()">⬇ Excel para el estudio</button></div></div>');

  h += gpDet('opciones', 'Origen de los datos e importación', '<div style="font-size:.72rem;color:rgba(32,36,31,.55);margin-top:6px">' +
    (edit ? 'Los datos están guardados en el panel y se sincronizan entre las PCs.' + (GP_DATA.importado ? ' Importados de la planilla el ' + new Date(GP_DATA.importado).toLocaleDateString("es-AR") + '; la planilla ya no se usa.' : '') +
            ' Cada mes lleva el nombre del mes en que se paga (la planilla los nombraba un mes antes).' +
            (localStorage.getItem(GPS_BACKUP_KEY) ? ' <a href="javascript:void(0)" onclick="gpsDeshacerCorrimiento()" style="color:rgba(32,36,31,.4)">Deshacer el corrimiento de meses</a> ·' : '') +
            ' <a href="javascript:void(0)" onclick="gpsImportar(null)" style="color:rgba(32,36,31,.4)">Volver a importar la planilla</a>'
          : 'Fuente: planilla «GASTOS Y PAGOS CEOT» (solo lectura).') + '</div>');

  body.innerHTML = h;
  if (typeof coInitScrollFade === "function") coInitScrollFade("gpChipsScroll", "gpChipsWrap");
}

// ── Excel para el estudio ────────────────────────────────────────────
function gpExcelEstudio() {
  if (typeof XLSX === "undefined") { alert("La librería de Excel todavía se está cargando. Probá en un segundo."); return; }
  var de = document.getElementById("gpExDesde"), ha = document.getElementById("gpExHasta");
  var a = de ? de.value : _gpMesAct, b = ha ? ha.value : _gpMesAct;
  if (gpMesOrden(a) > gpMesOrden(b)) { var t = a; a = b; b = t; }
  var sel = GP_DATA.meses.filter(function (m) { return !GP_DATA.porMes[m].proyectado && gpMesOrden(m) >= gpMesOrden(a) && gpMesOrden(m) <= gpMesOrden(b); });
  if (!sel.length) { alert("No hay meses cargados en ese rango."); return; }
  var gastos = [["Mes", "Gasto", "Detalle / N° de cuenta", "Importe", "Método de pago", "Fecha de pago", "Comprobante", "Estado"]];
  var sueldos = [["Mes", "Empleado", "Sueldo A", "Sueldo B", "Total"]];
  var resumen = [["Mes", "Gastos A (servicios, honorarios)", "Sueldos A", "Sueldos B", "Cargas sociales", "Sindicatos", "Fondo caja chica", "Otros gastos", "Gastos sin importe"]];
  var faltan = 0;
  sel.forEach(function (m) {
    var d = GP_DATA.porMes[m], nom = gpCap(m), sc = d.sec || {};
    d.filas.forEach(function (f) {
      var falta = gpFalta(f); if (falta) faltan++;
      var fe = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f.fecha || "");
      gastos.push([nom, gpLimpio(f.rubro), gpLimpio(f.detalle), f.importe, gpLimpio(f.metodo), fe ? fe[3] + "/" + fe[2] + "/" + fe[1] : "", f.comp || "",
        gpSinDeuda(f) && f.importe == null ? "Sin deuda" : (falta ? "FALTA CARGAR" : ({ pagado: "Pagado", pendiente: "Pendiente", sindato: "", apagar: "A pagar", debito: "Débito automático" })[f.estado])]);
    });
    (d.emp || []).forEach(function (e) { sueldos.push([nom, gpLimpio(e.nombre), e.sa, e.sb, e.tot]); });
    resumen.push([nom, d.total, sc.sueldoA, sc.sueldoB, sc.cargas, sc.sindicatos, sc.cajaChica, sc.extra, d.filas.filter(gpFalta).length]);
  });
  var wb = XLSX.utils.book_new();
  var hoja = function (aoa, anchos, nombre) {
    var ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = anchos.map(function (w) { return { wch: w }; });
    var rg = XLSX.utils.decode_range(ws["!ref"]);
    for (var r = 1; r <= rg.e.r; r++) for (var c = 0; c <= rg.e.c; c++) {
      var cell = ws[XLSX.utils.encode_cell({ r: r, c: c })];
      if (cell && cell.t === "n") cell.z = "#,##0.00";
    }
    XLSX.utils.book_append_sheet(wb, ws, nombre);
  };
  hoja(resumen, [12, 22, 14, 14, 14, 12, 14, 14, 10], "Resumen");
  hoja(gastos, [12, 32, 26, 14, 22, 12, 24, 14], "Gastos");
  hoja(sueldos, [12, 28, 14, 14, 14], "Sueldos");
  var rango = sel.length === 1 ? sel[0] : sel[0] + "_a_" + sel[sel.length - 1];
  XLSX.writeFile(wb, "CEOT_gastos_" + rango + ".xlsx");
  if (faltan) setTimeout(function () { alert("Ojo: en el Excel hay " + faltan + " gasto(s) marcados «FALTA CARGAR» (sin importe)."); }, 300);
}
