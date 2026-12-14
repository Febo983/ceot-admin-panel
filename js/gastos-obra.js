// ═══════════════════════════════════════════════════════════════════
// gastos-obra.js — extraído de index.html.
// Gastos y Pagos (espejo sheet, solo lectura) + Pagos de obra (cola/
// agenda de proveedores con CUIT-CBU + historial) + Licencias y
// asistencias. Solo definiciones.
// ═══════════════════════════════════════════════════════════════════

// ══════ GASTOS Y PAGOS — espejo de la pestaña "GASTOS MENSUALES" ══════
// Solo lectura. Trae el detalle del sheet "Gastos y Pagos CEOT"
// (1BjKNOWI...) tab GASTOS MENSUALES (gid 822642804) vía gviz JSONP — SIN
// backend nuevo. Layout del sheet: bloques por mes de liquidación ("abril
// 2026", "mayo 2026"...); en cada bloque las columnas K/L (idx 10/11)
// tienen el Método de Pago y el Importe vigentes del mes (las columnas
// NOV..FEB de la izquierda quedaron congeladas en feb, no se usan). El
// estado se DEDUCE del método: "Pendiente"/"en espera"/"en trámite" →
// pendiente; sin importe → sin dato; cualquier método real → pagado.
// N° de factura: Marcelo lo va a agregar más adelante (hoy no está en el sheet).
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
function gpEstado(metodo, importe) {
  if (importe == null) return "sindato";
  var m = (metodo || "").toLowerCase();
  if (/pendiente|espera|tr[aá]mite/.test(m)) return "pendiente";
  return "pagado";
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
  var g = gpAPagar(mes), d = GP_DATA.porMes[mes];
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
    doc.text("Mes todavía no cargado en el sheet: rubros y métodos de " + periodoNombre(d.base) + ", importes estimados.", LM, y);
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
    doc.text("* Importe estimado: todavía no está cargado en el sheet, se usa el último importe conocido de ese gasto.", LM, y);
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
      if (f.importe != null) ultimo[key] = { imp: f.importe, mes: m };
      else if (ultimo[key]) { f.ref = ultimo[key].imp; f.refMes = ultimo[key].mes; }
    });
  });
  return data;
}
function gpParse(rows) {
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
  return gpCompletar({ meses: meses, porMes: porMes });
}
function gpFetch(cb) {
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
    try { GP_DATA = gpParse((resp && resp.table && resp.table.rows) || []); cb(GP_DATA); }
    catch (e) { cb(null, e.message); }
  };
  var script = document.createElement("script");
  script.id = cbName;
  script.onerror = function () { if (!done) { done = true; clearTimeout(to); limpiar(); cb(null, "error de red"); } };
  script.src = "https://docs.google.com/spreadsheets/d/" + GP_SHEET_ID +
    "/gviz/tq?gid=" + GP_GID + "&headers=0&tqx=out:json;responseHandler:" + cbName;
  document.head.appendChild(script);
}
// ══════ PAGOS DE OBRA ═══════════════════════════════════════
// Armador de lote para transferencias a proveedores de la obra de los
// consultorios nuevos. 3 partes: cola de la semana (lo que se paga el jueves),
// agenda de proveedores (nombre/rubro/Alias-o-CBU/CUIT, editable) e historial
// de lo ya pagado. Exporta un CSV genérico (Proveedor,Alias/CBU,CUIT,Importe,
// Concepto) para cargar a mano en BBVA. Todo en localStorage + syncPush/
// syncPull (claves ceot_obra_agenda / ceot_obra_cola / ceot_obra_hist), sin
// backend nuevo. La agenda se siembra la primera vez con los proveedores
// sacados del histórico de la obra "Casa 14 de julio 2067".

// El módulo "Pagos de obra" (pantalla + cola/agenda editable propia) se sacó
// del panel el 04/09/2026 — Marcelo confirmó que ya no lo usa. Se dejó ESTA
// constante (OBRA_AGENDA_SEED) porque "Gastos Casa" (js/gastos-casa.js) la
// lee directo como base de la lista de proveedores — no borrar sin revisar
// esa dependencia primero. El resto del módulo viejo (obraLeer/obraAgenda/
// obraSeedMerge/renderObraPagos y toda la cola de pagos con su propia
// agenda editable en ceot_obra_agenda/ceot_obra_cola/ceot_obra_hist) se
// borró — no queda ninguna función que lea/escriba esas 3 claves.
var OBRA_AGENDA_SEED = /*__SEED__*/[
  {n:"Alejandro Ruben silva",r:"Mano de obra / albañilería",a:"ARPA.TANQUE.MAMA",d:"0150524501000132432556",c:"20-24371550-5"},
  {n:"MARCH CERAM SA",r:"Cerámicos / pegamento",a:"CERAMICO.PEGAMENTO",d:"0170090920000042939571",c:"30-71449662-6"},
  {n:"Bertello Luis (1 contenedor)",r:"Volquetes / contenedores",a:"aforo.aleta.edad",d:"aforo.aleta.edad",c:""},
  {n:"zingueria Toletum srl",r:"Zinguería",a:"0140466501619005138383",d:"0140466501619005138383",c:"30-71617563-0"},
  {n:"Materiales aire acondicionado",r:"Aire acondicionado",a:"jony.aire",d:"0000003100084945618270",c:"23-23776118-9"},
  {n:"Honorarios Plomeria",r:"Plomería (mano de obra)",a:"Sur.idea.bozal",d:"0170090940000049793817",c:"23-35233273-9"},
  {n:"Techista: HECTOR MARCELO,FRIAS",r:"Techista",a:"0140323503420072541219",d:"0140323503420072541219",c:"20-17593486-4"},
  {n:"Electricista",r:"Electricidad",a:"SICMAGALICIA",d:"0070078820000016183982",c:"30-70974779-3"},
  {n:"GM SANITARIOS SRL GM SANITARIOS",r:"Sanitarios / grifería / gas",a:"CC $ 0235-004712/8",d:"0170235620000000471286",c:"30-69261774-2"},
  {n:"Electricista",r:"Electricidad",a:"alejandro.1364",d:"0000003100053122363908",c:""},
  {n:"Pablo Daniel Gomez",r:"Durlock / placas",a:"0000003100024631570262",d:"Daniel.gomez.l.d",c:"20-33188990-4"},
  {n:"Marcos Cristobal Asensio (yesero)",r:"Yesería",a:"0000003100064311104471",d:"0000003100064311104471",c:""},
  {n:"Julio Diaz",r:"Fletes",a:"sprinter99",d:"sprinter99",c:"20-13267855-4"},
  {n:"TERMO ATLANTICA S A",r:"Sanitarios / grifería / gas",a:"0070166820000001810451",d:"0070166820000001810451",c:""},
  {n:"Aberturas ANAYA (20%)",r:"Aberturas",a:"0150865702000100676406",d:"0150865702000100676406",c:""},
  {n:"GM Sanitarios Srl",r:"Sanitarios / grifería / gas",a:"0170235620000000471286",d:"0170235620000000471286",c:"30-69261774-2"},
  {n:"Mano de obra Plomeria",r:"Plomería (mano de obra)",a:"lucas.273.ajeno.mp",d:"0170090940000049793817",c:"23-35233273-9"},
  {n:"Héctor Marcelo frías",r:"Techista",a:"Bolsa.china.blonda",d:"0140323503420072541219",c:"20-17593486-4"},
  {n:"materiales tech sider group",r:"Herrería / hierros / acero",a:"0070122420000005950717",d:"0070122420000005950717",c:""},
  {n:"cableado constitución 4901",r:"Cableado Constitución 4901",a:"CC $ 0094-351474/7",d:"CC $ 0094-351474/7",c:""},
  {n:"Hierros FAULE",r:"Herrería / hierros / acero",a:"Cobre.Banana.Grano",d:"0140401601618905093303",c:"30-70971605-7"},
  {n:"Constitucion 4901",r:"Cableado Constitución 4901",a:"30718517733",d:"30718517733",c:""},
  {n:"Alejandro Ruben Silva",r:"Mano de obra / albañilería",a:"0150524501000132432556",d:"0150524501000132432556",c:""},
  {n:"SERVISTEEL MAR DEL PLATA SRL",r:"Herrería / hierros / acero",a:"0720459720000000044604",d:"0720459720000000044604",c:""},
  {n:"SILVA FRANCO EXEQUIEL",r:"Mano de obra / albañilería",a:"0720459788000035986786",d:"0720459788000035986786",c:"20-38831970-5"},
  {n:"Plomeria honorarios",r:"Plomería (mano de obra)",a:"Jmg.flia",d:"Jmg.flia",c:"23-28454510-9"},
  {n:"Honorarios Herrero",r:"Herrería / hierros / acero",a:"walter.annese75",d:"0000003100049304533753",c:""},
  {n:"Instalacion Alarma",r:"Alarma",a:"2850684130094215735601",d:"2850684130094215735601",c:""},
  {n:"PLASTIGAS",r:"Sanitarios / grifería / gas",a:"0140401601618900587649",d:"0140401601618900587649",c:""},
  {n:"Lopez lucas (Jardineria)",r:"Jardinería",a:"Jardineria.sosa17",d:"Jardineria.sosa17",c:""},
  {n:"Durlero",r:"Durlock / placas",a:"daniel.gomez.id",d:"Daniel.gomez.l.d",c:"20-33188990-4"},
  {n:"Marcos Cristobal Asensio (yesos)",r:"Yesería",a:"marcos.yeso.mp",d:"0000003100064311104471",c:""},
  {n:"Honorarios Ingeniero",r:"Honorarios ingeniero",a:"pedropronzati.mp",d:"pedropronzati.mp",c:"20-17029892-7"},
  {n:"MARCOS DANIEL,AGUIRRE (membrana)",r:"Membrana / impermeabilización",a:"0140442903610552049689",d:"MEMBRANASMARDELPLATA",c:"20-22902403-6"},
  {n:"Pérez Rivera maderas",r:"Maderas",a:"0070084920000030433140",d:"0070084920000030433140",c:""},
  {n:"Nuevo Frio (repuestos)",r:"Sanitarios / grifería / gas",a:"CC $ 090-412829/3",d:"CC $ 090-412829/3",c:""},
  {n:"Federico Javier López",r:"Mano de obra",a:"EstiLop",d:"EstiLop",c:"20-31299437-3"},
  {n:"ASERRADERO JESKE SRL",r:"Maderas",a:"0720212620000000481140",d:"0720212620000000481140",c:""},
  {n:"GH construcciones",r:"Herrería / hierros / acero",a:"0720067020000001013522",d:"0720067020000001013522",c:""},
  {n:"Silva Franco",r:"Mano de obra / albañilería",a:"20388319705",d:"0720459788000035986786",c:"20-38831970-5"},
  {n:"Raptor Monocomando Bañera C/T CROMO HIDROMET",r:"Sanitarios / grifería / gas",a:"0110350020035000580450",d:"0110350020035000580450",c:""},
  {n:"Maria Eugenia Matos (arquitecta)",r:"Honorarios arquitecta",a:"",d:"0720722088000036031072",c:"27-35410043-1"},
  {n:"Pintor",r:"Pintura",a:"Marcelo.parrado.04",d:"Marcelo.parrado.04",c:""},
  {n:"Albañil Franco Silva",r:"Mano de obra / albañilería",a:"construcciones.obras",d:"construcciones.obras",c:""}
];

function renderGastosPagos() {
  cerrarAdmSidenav();
  admDesactivarSidebar();
  var b = document.getElementById("adm-sidenav-gastospagos");
  if (b) b.className = "adm-sidenav-btn active";
  document.getElementById("adm-content").innerHTML =
    '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px">' +
      '<div class="adm-sec-title" style="margin:0">Gastos y Pagos</div>' +
      '<button id="gpRefreshBtn" onclick="gpRefrescar(this)" style="flex-shrink:0;border:1px solid rgba(32,36,31,.2);background:#fff;border-radius:7px;padding:4px 12px;font-size:.72rem;font-weight:700;cursor:pointer;font-family:inherit;color:rgba(32,36,31,.65)">↻ Actualizar</button>' +
    '</div>' +
    '<div id="gpBody" style="font-size:.8rem;color:rgba(32,36,31,.5);padding:20px 4px">⏳ Trayendo el detalle del sheet…</div>';
  if (GP_DATA) { gpRender(); return; }
  gpTraer();
}
// Trae (o re-trae) el sheet y pinta el body. gpRefrescar fuerza el re-fetch
// descartando el cache; el botón "↻ Actualizar" lo usa para no tener que F5.
function gpTraer() {
  gpFetch(function (data, err) {
    var body = document.getElementById("gpBody");
    var btn = document.getElementById("gpRefreshBtn");
    if (btn) { btn.disabled = false; btn.textContent = "↻ Actualizar"; }
    if (!body) return;
    if (!data) {
      body.innerHTML = '<div style="color:#b13a2c">No se pudo traer el sheet (' + (err || "?") + '). ' +
        '<button onclick="gpRefrescar(this)" style="border:1px solid rgba(32,36,31,.2);background:#fff;border-radius:6px;padding:3px 10px;cursor:pointer;font-family:inherit">Reintentar</button></div>';
      return;
    }
    gpRender();
  });
}
function gpRefrescar(btn) {
  if (btn) { btn.disabled = true; btn.textContent = "⏳ …"; }
  GP_DATA = null;
  gpTraer();
}
function gpRender(mes) {
  if (!GP_DATA) return;
  var body = document.getElementById("gpBody");
  if (!body) return;
  var meses = GP_DATA.meses;
  if (!meses.length) { body.innerHTML = "Sin bloques de mes en el sheet."; return; }
  if (!mes) {
    mes = _gpMesAct;
    if (!mes || meses.indexOf(mes) === -1) {
      // Por defecto el mes en curso (a principio de mes es el que hay que pagar).
      var hoy = new Date();
      var idHoy = MESES_NOMBRES[hoy.getMonth()] + (hoy.getFullYear() === PERIODOS_ANIO_BASE ? "" : String(hoy.getFullYear()));
      mes = meses[meses.length - 1];
      if (meses.indexOf(idHoy) !== -1) mes = idHoy;
      else
      for (var i = meses.length - 1; i >= 0; i--) {
        if (GP_DATA.porMes[meses[i]].filas.some(function (f) { return f.importe != null; })) { mes = meses[i]; break; }
      }
    }
  }
  _gpMesAct = mes;
  var cap = function (s) { var i = periodoInfo(s); return i ? i.labelLargo : s.charAt(0).toUpperCase() + s.slice(1); };
  var chips = meses.map(function (m) {
    var on = m === mes;
    return '<button onclick="gpRender(\'' + m + '\')" style="flex-shrink:0;font-size:.72rem;padding:4px 12px;border-radius:20px;border:1px solid ' +
      (on ? '#1f3a2e' : 'rgba(32,36,31,.15)') + ';background:' + (on ? '#1f3a2e' : 'rgba(32,36,31,.05)') +
      ';color:' + (on ? '#fff' : 'rgba(32,36,31,.55)') + ';font-weight:600;cursor:pointer;font-family:inherit">' + cap(m) + '</button>';
  }).join("");
  var d = GP_DATA.porMes[mes];
  var stColor = { pagado: "#16a34a", pendiente: "#b13a2c", sindato: "rgba(32,36,31,.35)" };
  var stBg = { pagado: "rgba(22,163,74,.07)", pendiente: "rgba(177,58,44,.07)", sindato: "transparent" };
  var stLbl = { pagado: "Pagado", pendiente: "Pendiente", sindato: "Sin dato" };
  var nPend = d.filas.filter(function (f) { return f.estado === "pendiente"; }).length;
  var nSd = d.filas.filter(function (f) { return f.estado === "sindato"; }).length;
  var gAP = gpAPagar(mes);
  var nAP = gAP.efectivo.length + gAP.pagofacil.length + gAP.transf.length;
  var nDeb = d.filas.filter(function (f) { return gpEsDebitoAut(f.metodo); }).length;
  var fmtImp = function (f) {
    if (f.importe != null) return fmt(f.importe);
    if (f.ref != null) return '<span style="font-style:italic;font-weight:400;color:rgba(32,36,31,.55)" title="Estimado: último importe (' + periodoNombre(f.refMes) + ')">≈ ' + fmt(f.ref) + '</span>';
    return '—';
  };
  var rows = d.filas.map(function (f) {
    var deb = gpEsDebitoAut(f.metodo);
    return '<tr style="background:' + stBg[f.estado] + (deb ? ';opacity:.55' : '') + '"' + (deb ? ' title="Débito automático — no entra en el listado a pagar"' : '') + '>' +
      '<td>' + f.rubro + '</td>' +
      '<td style="color:rgba(32,36,31,.5);font-size:.72rem">' + (f.detalle || "") + '</td>' +
      '<td style="text-align:right;font-weight:700">' + fmtImp(f) + '</td>' +
      '<td style="font-size:.72rem;color:rgba(32,36,31,.6)">' + (f.metodo || "") + '</td>' +
      '<td style="text-align:center;font-size:.68rem;font-weight:700;color:' + stColor[f.estado] + '">' + stLbl[f.estado] + '</td>' +
      '</tr>';
  }).join("");
  // ── Totales del mes (todas las secciones del bloque) ──
  var sc = d.sec || {};
  var sueldoTot = sc.sueldoTot != null ? sc.sueldoTot : (((sc.sueldoA || 0) + (sc.sueldoB || 0)) || null);
  var lin = function (lbl, val) {
    return '<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid rgba(32,36,31,.07)">' +
      '<span style="color:rgba(32,36,31,.7)">' + lbl + '</span><span style="font-weight:700">' + (val != null ? fmt(val) : '—') + '</span></div>';
  };
  var totalesHtml =
    '<div style="margin-top:18px"><div class="adm-sec-title" style="font-size:.8rem">Totales del mes</div>' +
    '<div style="background:rgba(32,36,31,.03);border:1px solid rgba(32,36,31,.1);border-radius:8px;padding:10px 12px;font-size:.78rem">' +
    lin('Gastos A (servicios · alquiler · honorarios)', d.total) +
    lin('Sueldos empleados' + ((sc.sueldoA != null || sc.sueldoB != null) ? ' (A ' + fmt(sc.sueldoA || 0) + ' + B ' + fmt(sc.sueldoB || 0) + ')' : ''), sueldoTot) +
    lin('Cargas sociales', sc.cargas) +
    lin('Sindicatos', sc.sindicatos) +
    lin('Fondo caja chica', sc.cajaChica) +
    (sc.divMonto != null
      ? '<div style="display:flex;justify-content:space-between;padding:8px 0 2px;margin-top:4px;border-top:2px solid rgba(32,36,31,.2);font-weight:700"><span>Total mensual ÷ 13</span><span>' + fmt(sc.divMonto) + '</span></div>' +
        '<div style="display:flex;justify-content:space-between;font-size:.82rem;color:#1f3a2e;font-weight:700"><span>Por profesional</span><span>' + (sc.divPorProf != null ? fmt(sc.divPorProf) : '—') + '</span></div>'
      : '') +
    '</div></div>';
  var empHtml = '';
  if (d.emp && d.emp.length) {
    empHtml = '<details style="margin-top:14px"><summary style="cursor:pointer;font-size:.78rem;font-weight:700;color:rgba(32,36,31,.65)">Detalle de sueldos (' + d.emp.length + ')</summary>' +
      '<div class="adm-table-wrap" style="margin-top:8px"><table class="adm-table"><thead><tr><th>Empleado</th><th style="text-align:right">Sueldo A</th><th style="text-align:right">Sueldo B</th><th style="text-align:right">Total</th></tr></thead><tbody>' +
      d.emp.map(function (e) {
        return '<tr><td>' + e.nombre + '</td><td style="text-align:right">' + (e.sa != null ? fmt(e.sa) : '—') + '</td><td style="text-align:right">' + (e.sb != null ? fmt(e.sb) : '—') + '</td><td style="text-align:right;font-weight:700">' + (e.tot != null ? fmt(e.tot) : '—') + '</td></tr>';
      }).join('') +
      '</tbody></table></div></details>';
  }

  body.innerHTML =
    '<div style="font-size:.68rem;color:rgba(32,36,31,.45);margin-bottom:8px">Espejo de la pestaña <b>GASTOS MENSUALES</b> del sheet Gastos y Pagos CEOT. Solo lectura — se edita en el sheet. El estado sale del Método de Pago.</div>' +
    '<div class="adm-sf-wrap" id="gpChipsWrap" style="margin-bottom:12px"><div id="gpChipsScroll" style="display:flex;gap:6px;overflow-x:auto;scrollbar-width:none">' + chips + '</div></div>' +
    (d.proyectado
      ? '<div style="background:rgba(217,160,40,.1);border:1px solid rgba(217,160,40,.4);border-radius:8px;padding:7px 12px;margin-bottom:10px;font-size:.74rem">Este mes todavía no está en el sheet: se muestran los rubros y métodos de <b>' + cap(d.base) + '</b> (el último cargado) con los importes estimados. Cuando agregues el bloque <b>' + cap(mes) + '</b> en el sheet, se usa ese.</div>'
      : '') +
    '<div style="background:rgba(31,58,46,.06);border:1px solid rgba(31,58,46,.18);border-radius:8px;padding:8px 12px;margin-bottom:12px;font-size:.76rem">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">' +
        '<span><b>A pagar ' + cap(mes) + ':</b> ' + GP_GRUPOS.map(function (gr) {
          return gr.lbl + ' <b>' + (gpHayEstim(gAP[gr.k]) ? '≈ ' : '') + fmt(gpSuma(gAP[gr.k])) + '</b> (' + gAP[gr.k].length + ')';
        }).join(' · ') +
        (nDeb ? ' <span style="color:rgba(32,36,31,.5)">· ' + nDeb + ' por débito automático, no incluidos</span>' : '') +
        (gAP.otros.length ? ' <span style="color:rgba(32,36,31,.5)">· ' + gAP.otros.length + ' con otro método (' + gAP.otros.map(function (f) { return gpLimpio(f.metodo) || '—'; }).join(', ') + '), no incluidos</span>' : '') + '</span>' +
        '<button onclick="gpExportarAPagar(\'' + mes + '\')"' + (nAP ? '' : ' disabled') + ' style="border:1px solid #1f3a2e;background:#1f3a2e;color:#fff;border-radius:7px;padding:5px 12px;font-size:.72rem;font-weight:700;cursor:pointer;font-family:inherit">⬇ Descargar listado a pagar (PDF)</button>' +
      '</div>' +
      (gAP.transf.length
        ? '<div style="margin-top:8px;font-weight:700;color:#1f3a2e">Transferencias a hacer (' + gAP.transf.length + ')</div>' +
          '<table class="adm-table" style="margin-top:4px"><tbody>' + gAP.transf.map(function (f) {
            return '<tr><td>' + gpLimpio(f.rubro) + '</td><td style="font-size:.72rem;color:rgba(32,36,31,.6)">' + gpLimpio(f.detalle) + '</td><td style="font-size:.72rem">' + gpLimpio(f.metodo) + '</td><td style="text-align:right;font-weight:700">' + fmtImp(f) + '</td></tr>';
          }).join('') +
          '<tr><td colspan="3" style="font-weight:700">Total transferencias</td><td style="text-align:right;font-weight:700">' + (gpHayEstim(gAP.transf) ? '≈ ' : '') + fmt(gpSuma(gAP.transf)) + '</td></tr></tbody></table>'
        : '') +
    '</div>' +
    '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>' +
    '<th>Rubro</th><th>Detalle</th><th style="text-align:right">Importe</th><th>Método</th><th style="text-align:center">Estado</th>' +
    '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
    '<div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:.72rem;color:rgba(32,36,31,.5);margin-top:10px">' +
    '<span>' + d.filas.length + ' gastos' + (nPend ? ' · <span style="color:#b13a2c">' + nPend + ' pendiente' + (nPend > 1 ? 's' : '') + '</span>' : '') + (nSd ? ' · ' + nSd + ' sin dato' : '') + '</span>' +
    '<span><b>Total Gastos A ' + cap(mes) + ': ' + (d.total != null ? fmt(d.total) : "—") + '</b></span>' +
    '</div>' +
    totalesHtml + empHtml;
  coInitScrollFade("gpChipsScroll", "gpChipsWrap");
}

// ══════ FACTURAS (solo CEM) ═══════════════════════════════════
// Pedido de Marcelo, 08/12/2026: las de Clínica Colón ya llegan solas al
// Buzón (sección Liquidación Clínica, "Factura al profesional"), así que acá
// quedan solo las de CEM, que él emite a mano en ARCA. La lista vieja
// (FACTURAS_DATA.cem, del Apps Script) se sigue mostrando; las nuevas se
// agregan acá con mes + link al PDF (Drive, etc.) y se sincronizan entre PCs.
var FAC_CEM_K = "ceot_facturas_cem";
var FAC_MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
var FAC_EN = { january:0, february:1, march:2, april:3, may:4, june:5, july:6, august:7, september:8, october:9, november:10, december:11 };
function facCemCargar() { try { return JSON.parse(localStorage.getItem(FAC_CEM_K) || "[]") || []; } catch (e) { return []; } }
function facCemGuardarLista(l) {
  try { localStorage.setItem(FAC_CEM_K, JSON.stringify(l)); } catch (e) {}
  if (typeof syncPush === "function") syncPush(FAC_CEM_K);
}
function facEsc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
// "June 2026" (lo que manda el Apps Script) → "2026-06"
function facPerViejo(txt) {
  var m = String(txt || "").trim().toLowerCase().match(/^([a-z]+)\s+(\d{4})$/);
  if (!m || FAC_EN[m[1]] == null) return "";
  return m[2] + "-" + ("0" + (FAC_EN[m[1]] + 1)).slice(-2);
}
function facPerLbl(per) { var p = String(per).split("-"); return p.length === 2 ? FAC_MESES[+p[1] - 1].charAt(0).toUpperCase() + FAC_MESES[+p[1] - 1].slice(1) + " " + p[0] : per; }
function facCemAgregar() {
  var per = (document.getElementById("facCemMes") || {}).value || "";
  var link = ((document.getElementById("facCemLink") || {}).value || "").trim();
  if (!/^\d{4}-\d{2}$/.test(per)) { alert("Elegí el mes de la factura."); return; }
  if (!/^https?:\/\//i.test(link)) { alert("Pegá el link al PDF (tiene que empezar con https://)."); return; }
  var l = facCemCargar().filter(function (f) { return f.per !== per; });
  l.push({ per: per, link: link, t: new Date().toISOString() });
  facCemGuardarLista(l);
  renderFacturas();
}
function facCemBorrar(per) {
  if (!confirm("¿Borrar la factura CEM de " + facPerLbl(per) + "? (solo el link, el PDF no se toca)")) return;
  facCemGuardarLista(facCemCargar().filter(function (f) { return f.per !== per; }));
  renderFacturas();
}

var _facPulled = false;
function renderFacturas() {
  cerrarAdmSidenav();
  admDesactivarSidebar();
  PERIODOS_TODOS.forEach(function(p) {
    var t = document.getElementById("adm-tab-" + p);
    if (t) t.className = "adm-tab";
  });
  var sf = document.getElementById("adm-sidenav-facturas");
  if (sf) sf.className = "adm-sidenav-btn active";
  if (!_facPulled && typeof syncPull === "function") {
    _facPulled = true;
    syncPull(FAC_CEM_K, function () { if (sf && sf.classList.contains("active")) renderFacturas(); });
  }

  // Unión: lo nuevo (cargado acá) manda sobre lo viejo del Apps Script si es el mismo mes.
  var porPer = {};
  (FACTURAS_DATA.cem || []).forEach(function (f) {
    var per = facPerViejo(f.periodo); if (!per) return;
    porPer[per] = { per: per, link: f.link, viejo: true };
  });
  facCemCargar().forEach(function (f) { porPer[f.per] = { per: f.per, link: f.link, viejo: false }; });
  var lista = Object.keys(porPer).sort().reverse().map(function (k) { return porPer[k]; });

  var hoy = new Date(), ant = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  var perDef = ant.getFullYear() + "-" + ("0" + (ant.getMonth() + 1)).slice(-2);
  var inp = "padding:6px 9px;border:1px solid rgba(32,36,31,.2);border-radius:7px;font-size:.8rem;font-family:inherit;background:var(--iv1);color:var(--ink)";

  var h = '<div class="adm-sec-title">🏨 Facturas CEM</div>'
    + '<div style="font-size:.74rem;color:rgba(32,36,31,.55);margin:4px 0 12px">Las que CEOT le emite a CEM en ARCA. Cuánto facturar lo muestra el portal del Centro Médico: Facturación → Facturas Pendientes Honorarios. Las de Clínica Colón están en el Buzón (Liquidación Clínica).</div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px">'
    +   '<input type="month" id="facCemMes" value="' + perDef + '" style="' + inp + '">'
    +   '<input type="url" id="facCemLink" placeholder="Link al PDF (Drive, etc.)" style="' + inp + ';flex:1;min-width:220px">'
    +   '<button onclick="facCemAgregar()" style="padding:6px 14px;border:1px solid #1f3a2e;background:#1f3a2e;color:#fff;border-radius:7px;font-size:.78rem;font-weight:700;cursor:pointer;font-family:inherit">Guardar</button>'
    + '</div>';
  if (!lista.length) h += '<div style="padding:10px;color:rgba(32,36,31,.4);font-size:0.82rem">Sin facturas cargadas.</div>';
  else {
    h += '<div style="display:flex;flex-direction:column;gap:6px">';
    lista.forEach(function (f) {
      h += '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;background:var(--iv1);border-left:3px solid var(--iv3)">'
        + '<span style="font-size:0.88rem;font-weight:600;color:var(--ink)">' + facPerLbl(f.per) + '</span>'
        + '<span style="display:flex;gap:6px;align-items:center">'
        +   (/^https?:\/\//i.test(f.link || "") ? '<a href="' + facEsc(f.link) + '" target="_blank" rel="noopener" style="font-size:0.75rem;padding:3px 10px;background:rgba(32,36,31,.08);border:1px solid rgba(32,36,31,.15);text-decoration:none;color:var(--ink)">📄 Ver PDF</a>' : '<span style="font-size:0.75rem;color:#d1d5db">Sin PDF</span>')
        +   (f.viejo ? '' : '<button onclick="facCemBorrar(\'' + f.per + '\')" title="Borrar" style="font-size:.72rem;padding:3px 8px;border:1px solid rgba(177,58,44,.35);background:transparent;color:#b13a2c;border-radius:6px;cursor:pointer">✕</button>')
        + '</span></div>';
    });
    h += '</div>';
  }
  document.getElementById("adm-content").innerHTML = h;
}

// ══════ LICENCIAS Y ASISTENCIAS ════════════════════════════════
// Fuente: planilla "2026 Horarios secretarias" vía Apps Script ya deployado
// (licencias-secretarias.gs) — clasifica licencias por color de celda.
var LIC_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwAt8sO7iFOQPUL63rahqErTG1unGLJOqtGq9WmWMvjcZN991arZrak8JR7GoU2mRg0Gw/exec';
var LIC_TYPE_STYLE = {
  feriado:    { bg:'rgba(177,58,44,.10)',  fill:'rgba(177,58,44,.16)',  fg:'#b13a2c', lbl:'Feriado' },
  licencia:   { bg:'rgba(146,97,15,.10)',  fill:'rgba(146,97,15,.16)',  fg:'#92610f', lbl:'Licencia' },
  vacaciones: { bg:'rgba(22,163,74,.10)',  fill:'rgba(22,163,74,.16)',  fg:'#16a34a', lbl:'Vacaciones' },
  cumple:     { bg:'rgba(109,40,217,.10)', fill:'rgba(109,40,217,.16)', fg:'#6d28d9', lbl:'Cumpleaños' },
  mudanza:    { bg:'rgba(29,78,216,.10)',  fill:'rgba(29,78,216,.16)',  fg:'#1d4ed8', lbl:'Mudanza' }
};
var licEventsByDate = null;
var licMes  = new Date().getMonth();
var licAnio = new Date().getFullYear();

function licPad(n) { return String(n).padStart(2, '0'); }
function licISO(y, m, d) { return y + '-' + licPad(m + 1) + '-' + licPad(d); }

function licCargarDatos(forceRefresh, cb) {
  if (licEventsByDate && !forceRefresh) { cb(); return; }
  var body = document.getElementById('licBody');
  var cbName = '_licJsonp' + Date.now();
  var done = false;

  function limpiar() {
    clearTimeout(timeout);
    delete window[cbName];
    var s = document.getElementById('_licJsonpScript');
    if (s) s.remove();
  }
  function mostrarError(msg) {
    if (body) body.innerHTML = '<div style="padding:24px;text-align:center;color:#b13a2c;font-size:.85rem">' + msg +
      '<br><button onclick="licCargarDatos(true, renderLicenciasBody)" style="margin-top:10px;padding:6px 14px;border:1px solid #1f3a2e;border-radius:7px;background:#fff;cursor:pointer;font-family:inherit">Reintentar</button></div>';
  }

  var timeout = setTimeout(function() {
    if (done) return; done = true;
    limpiar();
    mostrarError('Tiempo de espera agotado — la primera consulta del día puede tardar ~20 segundos. Reintentá.');
  }, 30000);

  window[cbName] = function(data) {
    if (done) return; done = true;
    limpiar();
    if (data.status !== 'ok') { mostrarError(data.message || 'Error al cargar los datos.'); return; }
    licEventsByDate = {};
    (data.events || []).forEach(function(ev) {
      (licEventsByDate[ev.date] = licEventsByDate[ev.date] || []).push(ev);
    });
    cb();
  };

  var script = document.createElement('script');
  script.id = '_licJsonpScript';
  script.onerror = function() {
    if (done) return; done = true;
    limpiar();
    mostrarError('No se pudo conectar con el servidor.');
  };
  script.src = LIC_ENDPOINT + '?callback=' + cbName + (forceRefresh ? '&refresh=1' : '');
  document.head.appendChild(script);
}

function licCambiarMes(delta) {
  licMes += delta;
  if (licMes < 0) { licMes = 11; licAnio--; }
  if (licMes > 11) { licMes = 0; licAnio++; }
  renderLicenciasBody();
}

function renderLicenciasBody() {
  var MESES_LARGO = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  var DIAS = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
  var hoy = new Date();
  var hoyISO = licISO(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());

  var firstDow = new Date(licAnio, licMes, 1).getDay();
  var offset = (firstDow + 6) % 7;
  var dim = new Date(licAnio, licMes + 1, 0).getDate();

  var legend = Object.keys(LIC_TYPE_STYLE).map(function(t) {
    var s = LIC_TYPE_STYLE[t];
    return '<span style="display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:99px;font-size:.68rem;font-weight:600;background:' +
      s.bg + ';color:' + s.fg + '"><span style="width:7px;height:7px;border-radius:50%;background:' + s.fg + '"></span>' + s.lbl + '</span>';
  }).join(' ');

  var grid = DIAS.map(function(d, i) {
    return '<div style="padding:6px 2px;text-align:center;font-size:.65rem;font-weight:700;color:var(--co-ink-dim,#6b6a5a);background:var(--co-accent-soft,#eef2ea);' +
      (i >= 5 ? 'opacity:.6' : '') + '">' + d + '</div>';
  }).join('');

  for (var i = 0; i < offset; i++) grid += '<div style="background:rgba(32,36,31,.02)"></div>';

  for (var d = 1; d <= dim; d++) {
    var iso = licISO(licAnio, licMes, d);
    var isToday = iso === hoyISO;
    var leaves = (licEventsByDate && licEventsByDate[iso]) || [];

    // Agrupa por tipo — un día puede tener gente de tipos distintos (ej.
    // alguien de licencia y alguien de mudanza el mismo día). Cada tipo
    // presente pinta una banda propia dentro de la celda, así el color
    // sigue significando lo mismo aunque el día sea mixto.
    var porTipo = {};
    var ordenTipos = [];
    leaves.forEach(function(l) {
      if (!porTipo[l.type]) { porTipo[l.type] = []; ordenTipos.push(l.type); }
      porTipo[l.type].push(String(l.employee || l.initials || '').trim());
    });

    var bandas = ordenTipos.map(function(t) {
      var s = LIC_TYPE_STYLE[t] || { fill: 'rgba(107,106,90,.14)', fg: '#6b6a5a' };
      var lista = porTipo[t];
      // Un feriado (u otro tipo que aplique a mucha gente el mismo día) no
      // necesita repetir cada nombre — alcanza con ver algunos y cuántos más,
      // si no la celda se estira sin aportar nada nuevo a simple vista.
      var mostrar = lista.length > 3 ? lista.slice(0, 2) : lista;
      var nombres = mostrar.map(function(n) {
        return '<div style="line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + n + '</div>';
      }).join('');
      if (lista.length > 3) {
        nombres += '<div style="line-height:1.3;opacity:.75">+' + (lista.length - 2) + ' más</div>';
      }
      return '<div style="flex:1;min-height:0;background:' + s.fill + ';color:' + s.fg +
        ';padding:3px 6px;font-size:.68rem;font-weight:600" title="' + lista.join(', ').replace(/"/g, '') + '">' + nombres + '</div>';
    }).join('');

    grid += '<div style="min-height:76px;display:flex;flex-direction:column;background:var(--co-card,#fbf8f0);' +
        (isToday ? 'outline:2px solid #1f3a2e;outline-offset:-2px;' : '') + '">'
      + '<div style="font-size:.68rem;font-weight:600;color:' + (isToday ? '#1f3a2e' : 'var(--co-ink-dim,#6b6a5a)') + ';padding:5px 6px 3px">' + d + '</div>'
      + '<div style="flex:1;display:flex;flex-direction:column;gap:1px">' + bandas + '</div>'
      + '</div>';
  }

  var html = '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:10px">'
    + '<div style="display:flex;align-items:center;gap:8px">'
    +   '<button onclick="licCambiarMes(-1)" style="width:30px;height:30px;border-radius:7px;border:1px solid var(--co-line,#d9d0b8);background:var(--co-card,#fbf8f0);cursor:pointer;font-size:1rem">‹</button>'
    +   '<span style="font-weight:700;min-width:150px;text-align:center">' + MESES_LARGO[licMes] + ' ' + licAnio + '</span>'
    +   '<button onclick="licCambiarMes(1)" style="width:30px;height:30px;border-radius:7px;border:1px solid var(--co-line,#d9d0b8);background:var(--co-card,#fbf8f0);cursor:pointer;font-size:1rem">›</button>'
    + '</div>'
    + '<button onclick="licCargarDatos(true, renderLicenciasBody)" style="font-size:.72rem;padding:5px 12px;border-radius:7px;border:1px solid var(--co-line,#d9d0b8);background:var(--co-card,#fbf8f0);cursor:pointer">⟳ Actualizar</button>'
    + '</div>'
    + '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px">' + legend + '</div>'
    + '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:1px;background:var(--co-line,#d9d0b8);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;overflow:hidden">' + grid + '</div>';

  document.getElementById('licBody').innerHTML = html;
}

function renderLicencias() {
  cerrarAdmSidenav();
  admDesactivarSidebar();
  admSubtabs("licencias", "licencias");
  PERIODOS_TODOS.forEach(function(p) {
    var t = document.getElementById("adm-tab-" + p);
    if (t) t.className = "adm-tab";
  });
  var sl = document.getElementById("adm-sidenav-licencias");
  if (sl) sl.className = "adm-sidenav-btn active";

  document.getElementById("adm-content").innerHTML =
    '<div class="adm-sec-title">Licencias y ausencias del personal</div>' +
    '<div id="licBody" style="padding:8px 0"><div style="padding:30px;text-align:center;color:var(--co-ink-dim,#6b6a5a);font-size:.85rem">Cargando…</div></div>';

  licCargarDatos(false, renderLicenciasBody);
}

