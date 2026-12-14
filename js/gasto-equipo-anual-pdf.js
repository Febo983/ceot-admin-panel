// ══════ GASTOS DE EQUIPO — INFORME ANUAL: PDF + INSTRUCTIVO ═════════════
// Pedido de Marcelo, 14/12/2026: poder exportar el informe anual de gastos de
// equipo (gasto-equipo-anual.js) a PDF y tener un instructivo de cómo se lee.
// El instructivo es uno solo (GEA_INSTRUCTIVO): se ve en la pantalla con el
// botón "Cómo se lee" y va como última hoja del PDF.
// PDF con jsPDF dibujado a mano (sin autotable), como el resto del panel:
// A4 apaisado para que entren los 12 meses de la tabla por profesional.

var GEA_INSTRUCTIVO = [
  { t: "De dónde salen los números", p: [
    "De las liquidaciones de la Clínica Colón. Cada mes es el mes de la LIQUIDACIÓN (el del nombre del archivo): la de octubre sale alrededor del 20 de noviembre y factura, sobre todo, prestaciones de septiembre.",
    "Gasto de equipo neto = lo cobrado como GAS. EQUIPO menos los DEB. GASTOS (lo que la obra social debitó). Son solo gastos de equipo: los honorarios aparecen únicamente en \"Facturación de los dueños\".",
    "Dueños de equipo: Trivellini, Corelich y Deganutti. \"No dueños\" son todos los demás que cobraron gasto de equipo (Mazzola, Perlasco, etc.)."
  ] },
  { t: "Qué falta subir", p: [
    "Una fila por mes y tres archivos: Profesionales (la liquidación con todos los médicos), ART (cuenta 9008) y Detalle clínica (el PDF DLQ9042P, de donde salen las cuotas de la torre).",
    "✓ = está cargado. \"falta\" = no se subió. \"solo por médico\" = no está el archivo de profesionales, se sumaron los de cada médico y puede quedar incompleto.",
    "Para completar un mes se sube solo el archivo que falta con \"Subir archivos\": se suma a lo que ya estaba, no borra nada. Un mes incompleto hace que los totales den MENOS de lo real."
  ] },
  { t: "Los cuatro recuadros de arriba", p: [
    "Gasto de equipo del año: todo lo que entró (no dueños + dueños + ART).",
    "De los que no son dueños: lo que generaron los médicos que no son dueños del equipo, y qué porcentaje del total es.",
    "De los dueños (propio): lo que generó cada dueño con sus propias cirugías.",
    "ART: lo de la cuenta ART. Ese archivo no dice qué médico operó, por eso va en una fila aparte y se reparte 45% Deganutti, 45% Trivellini y 10% Corelich."
  ] },
  { t: "Resumen visual (gráficos)", p: [
    "Mismos colores en todos los gráficos, según de dónde viene la plata: azul = gasto de equipo propio de los dueños, naranja = el de los que no son dueños, verde = ART.",
    "¿Cuánto se facturó cada mes?: una barra por mes de liquidación, con el total arriba. Un * al lado del mes quiere decir que le falta un archivo y da menos de lo real.",
    "¿Qué porcentaje es de dueños y de no dueños?: cada barra es el 100% del mes, partido en los tres colores; a la derecha, el % de los que no son dueños. La fila \"Año\" es el total del año.",
    "¿A quién se le liquidó?: lo que le tocó a cada dueño en el año (lo propio + su parte de ART + su tercio de lo de los no dueños) y, si está activo, lo que fue al Fondo laparoscópico. Es lo facturado, no la plata de los cheques.",
    "¿Quién lo facturó?: el gasto de equipo de cada profesional en el año y qué parte del total es. En pantalla, pasando el mouse por una barra se ven los importes exactos."
  ] },
  { t: "Tabla por profesional y mes", p: [
    "Cada fila es un médico y cada columna un mes de liquidación; los importes son netos de débitos. \"—\" quiere decir que ese mes no tuvo gasto de equipo.",
    "Primero van los que no son dueños con su subtotal (\"No dueños\"), después los dueños (\"Dueños\"), la fila de ART y el TOTAL del mes.",
    "Artrosc. = cuántas artroscopías cobraron gasto de equipo en el año. Débitos = cuánto le debitaron de gasto de equipo en el año (en rojo).",
    "Un mes alto o bajo no siempre es actividad de ese mes: la clínica a veces liquida juntas prestaciones de varios meses."
  ] },
  { t: "A dónde va", p: [
    "Lo propio de cada dueño es suyo. Lo de ART se reparte 45 / 45 / 10. Lo de los que no son dueños se reparte en 3 partes iguales entre los dueños (así se hace hoy).",
    "Desde el mes en que se active el Fondo de gastos laparoscópicos, lo de los que no son dueños deja de repartirse y va al fondo: la tabla lo muestra en la fila del fondo y dice desde qué mes.",
    "El botón \"Simular: todo el año al fondo\" muestra cómo quedaría si todo el año hubiera ido al fondo. Cambia solo esta cuenta, no la liquidación.",
    "Abajo figura el promedio por mes que aportan los que no son dueños."
  ] },
  { t: "Fondo de gastos laparoscópicos", p: [
    "Se activa en la sección del fondo eligiendo desde qué mes: es el \"Mes a importar\" del importador (la pestaña donde se cargan Diferidos y OSDE). Se aplica a ese mes y a los siguientes; lo que ya estaba cargado no cambia.",
    "Con el fondo activo, al importar la liquidación el gasto de equipo de los no dueños ya no se suma a Trivellini, Corelich y Deganutti. En el reparto de cada cheque (OSDE y Colón) esa parte se separa antes de repartir y no se le paga a nadie: por eso el TOTAL de los cheques repartidos da menos que los cheques.",
    "Lo que entra al fondo se registra solo al cargar en el Sheet: OSDE y Colón por separado (columnas \"Del cheque OSDE\" y \"De los cheques Colón\"). \"Facturado no dueños\" es lo que figura en la liquidación; lo que entra es la parte proporcional de los cheques, ya con el 4% descontado.",
    "Los gastos que se paguen con el fondo (arreglos, instrumental, cuotas) se registran con fecha, monto y motivo. Saldo = ingresado - gastado. Un gasto no se borra: se anula y queda en el historial.",
    "Lo propio de cada dueño y lo de ART (45/45/10) no cambian."
  ] },
  { t: "La torre", p: [
    "Sale del PDF \"Detalle de liquidación\" de la cuenta CEOT: la clínica descuenta cada mes la cuota (\"Compra Equipo Laparoscopía\") y un gasto fijo de $ 30.000 (\"Gastos Torre Laparoscopía\").",
    "Cada dueño = el total dividido entre los 3 dueños: es lo que le toca a cada uno, porque el equipo es de ellos.",
    "Lo que deben los dueños a los demás: la clínica descuenta la torre de la cuenta CEOT, así que el cheque llega más chico y la pagan todos, cada uno según lo que facturó ese mes (el 96% del cheque se reparte y el 4% es de la caja CEOT). Debe cada dueño = lo que le toca menos lo que ya puso con su parte del cheque. Se le devuelve a cada no dueño lo que puso, y a la caja CEOT su 4%.",
    "Si a un mes le falta el archivo de profesionales, lo que puso cada uno se estima con el promedio de los meses vecinos (dice \"est.\"). Si en un mes la torre también se cargó en \"Otros gastos del mes\", ese mes ya se les descontó a los dueños: aparece con ⚠ para revisar.",
    "Cargado en el panel = lo que se cargó como gasto Storz en el reparto de ese mes. En verde con ✓: coincide con lo que descontó la clínica. En rojo: no coincide, hay que revisar ese mes. \"no cargado\": ese mes no se cargó en el historial.",
    "Expensas: también las descuenta la clínica en ese mismo bloque, pero no son de la torre; se muestran solo para referencia.",
    "\"Lo de los no dueños cubre\" = el promedio mensual de los no dueños dividido la última cuota. Si da 100% o más, esa plata alcanzaría para pagar la cuota todos los meses.",
    "El precio total, la cantidad de cuotas y el anticipo no figuran en los PDF de la clínica: sin esos datos no se puede calcular cuánto falta pagar."
  ] },
  { t: "Facturación de los dueños", p: [
    "Lo que facturó cada dueño en el año por la cuenta CEOT (9042): honorarios netos de débitos más su gasto de equipo propio. No incluye ART ni otras cuentas."
  ] },
  { t: "Control de artroscopías", p: [
    "En la liquidación, una artroscopía (120940 simple o 120941 compleja) aparece SOLO si se cobró el gasto de equipo. Para saber si alguna no lo cobró hay que compararla con lo que se operó: por eso se sube el Excel mensual de quirófano (TRAUMATO).",
    "Cada artroscopía de quirófano se busca en las liquidaciones del mes de la cirugía y de los 4 meses siguientes.",
    "✓ (verde): la encontró; dice en qué liquidación y por cuánto. \"Sin gasto de equipo\" (rojo): no aparece en ninguna de esas liquidaciones, hay que revisarla con facturación. \"Pendiente\": todavía falta liquidar o subir alguno de los meses siguientes; hay que volver a mirarla más adelante.",
    "Los nombres de los pacientes se ven solo mientras el Excel está abierto: no se guardan en el panel."
  ] }
];

function geaInstructivoHtml() {
  return '<div style="' + GEA_CARD + ';border-color:#1f3a2e"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px">'
    + '<div style="font-weight:800;font-size:.88rem">📖 Cómo se lee este informe</div>'
    + '<button onclick="geaToggleInstructivo()" style="' + GEA_BTN + '">Cerrar</button></div>'
    + GEA_INSTRUCTIVO.map(function (s, i) {
        return '<div style="margin-top:10px"><div style="font-weight:800;font-size:.76rem;color:#1f3a2e">' + (i + 1) + '. ' + geaEsc(s.t) + '</div>'
          + '<ul style="margin:4px 0 0 18px;padding:0;font-size:.72rem;line-height:1.45">' + s.p.map(function (x) { return '<li style="margin-bottom:3px">' + geaEsc(x) + '</li>'; }).join("") + '</ul></div>';
      }).join("") + '</div>';
}
var geaVerInstructivo = false;
function geaToggleInstructivo() { geaVerInstructivo = !geaVerInstructivo; renderGastoEquipoAnual(geaAnio); }

// ── PDF ─────────────────────────────────────────────────────────────────
// Helvetica de jsPDF no tiene ✓, ⚠, −, →: se reemplazan.
function geaPdfTxt(s) {
  return String(s == null ? "" : s).replace(/✓/g, "OK").replace(/⚠\s*/g, "! ").replace(/[−–]/g, "-").replace(/→/g, "->").replace(/[“”]/g, '"').replace(/…/g, "...");
}
function geaMil(n) { return Math.round(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "."); }

// Tabla simple. cols: [{t, w, al:"l"|"r"}]; filas: [{c:[...], b, fill:[r,g,b], col:[[r,g,b]|null por celda]}].
// Devuelve la Y final; corta página y repite el encabezado si no entra.
function geaPdfTabla(doc, x0, y, cols, filas, o) {
  o = o || {};
  var rh = o.rh || 5.2, fs = o.fs || 7, H = doc.internal.pageSize.getHeight();
  var W = cols.reduce(function (s, c) { return s + c.w; }, 0);
  var head = function () {
    doc.setFillColor(31, 58, 46); doc.rect(x0, y, W, rh + 0.6, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(fs - 0.6); doc.setTextColor(255, 255, 255);
    var x = x0;
    cols.forEach(function (c) {
      var t = geaPdfTxt(c.t);
      if (c.al === "l") doc.text(t, x + 1.4, y + rh - 1.3); else doc.text(t, x + c.w - 1.4, y + rh - 1.3, { align: "right" });
      x += c.w;
    });
    y += rh + 0.6;
    doc.setTextColor(0, 0, 0);
  };
  head();
  filas.forEach(function (f, i) {
    if (y + rh > H - 12) { doc.addPage(); y = 14; head(); }
    if (f.fill) { doc.setFillColor(f.fill[0], f.fill[1], f.fill[2]); doc.rect(x0, y, W, rh, "F"); }
    else if (i % 2 === 1) { doc.setFillColor(248, 247, 242); doc.rect(x0, y, W, rh, "F"); }
    if (f.linea) { doc.setDrawColor(31, 58, 46); doc.setLineWidth(0.4); doc.line(x0, y, x0 + W, y); }
    doc.setFont("helvetica", f.b ? "bold" : "normal"); doc.setFontSize(fs);
    var x = x0;
    cols.forEach(function (c, ci) {
      var t = geaPdfTxt(f.c[ci]), col = f.col && f.col[ci];
      if (col) doc.setTextColor(col[0], col[1], col[2]); else doc.setTextColor(0, 0, 0);
      var maxW = c.w - 2.4;
      while (t.length > 3 && doc.getTextWidth(t) > maxW) t = t.slice(0, -2);
      if (c.al === "l") doc.text(t, x + 1.4, y + rh - 1.5); else doc.text(t, x + c.w - 1.4, y + rh - 1.5, { align: "right" });
      x += c.w;
    });
    y += rh;
  });
  doc.setTextColor(0, 0, 0);
  return y;
}

function geaPdf() {
  if (!window.jspdf) { alert("La librería PDF aún se está cargando. Esperá un segundo y volvé a intentar."); return; }
  var anio = geaAnio || new Date().getFullYear();
  var c = geaCalcAnio(anio), d = geaLoad(), T = geaTorreDatos(c);
  var doc = new window.jspdf.jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  var PW = doc.internal.pageSize.getWidth(), PH = doc.internal.pageSize.getHeight();
  var LM = 10, RM = PW - 10, AW = RM - LM, y;
  var VERDE = [22, 107, 58], ROJO = [177, 58, 44], OCRE = [146, 97, 15], GRIS = [110, 110, 100];
  var hoy = new Date();
  var fechaTxt = ("0" + hoy.getDate()).slice(-2) + "/" + ("0" + (hoy.getMonth() + 1)).slice(-2) + "/" + hoy.getFullYear();

  // need = alto que tiene que entrar en la hoja (título + tabla chica) para no partirla.
  var titulo = function (t, need) {
    if (y + (need || 18) > PH - 12) { doc.addPage(); y = 14; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(31, 58, 46);
    doc.text(geaPdfTxt(t), LM, y); y += 2;
    doc.setDrawColor(31, 58, 46); doc.setLineWidth(0.3); doc.line(LM, y, RM, y); y += 4;
    doc.setTextColor(0, 0, 0);
  };
  var parrafo = function (t, fs, col) {
    doc.setFont("helvetica", "normal"); doc.setFontSize(fs || 7.6);
    var c0 = col || GRIS; doc.setTextColor(c0[0], c0[1], c0[2]);
    var ls = doc.splitTextToSize(geaPdfTxt(t), AW);
    if (y + ls.length * 3.4 > PH - 12) { doc.addPage(); y = 14; }
    doc.text(ls, LM, y); y += ls.length * ((fs || 7.6) * 0.42) + 1.5;
    doc.setTextColor(0, 0, 0);
  };
  var kpis = function (lista) {
    var n = lista.length, gap = 4, w = (AW - gap * (n - 1)) / n;
    lista.forEach(function (k, i) {
      var x = LM + i * (w + gap);
      doc.setFillColor(244, 242, 236); doc.setDrawColor(210, 205, 190); doc.setLineWidth(0.2);
      doc.roundedRect(x, y, w, 17, 1.5, 1.5, "FD");
      doc.setFont("helvetica", "normal"); doc.setFontSize(6.8); doc.setTextColor(90, 90, 90);
      doc.text(geaPdfTxt(k[0]).toUpperCase(), x + 3, y + 4.6);
      var col = k[3] || [31, 58, 46];
      doc.setFont("helvetica", "bold"); doc.setFontSize(12.5); doc.setTextColor(col[0], col[1], col[2]);
      doc.text(geaPdfTxt(k[1]), x + 3, y + 10.6);
      doc.setFont("helvetica", "normal"); doc.setFontSize(6.6); doc.setTextColor(90, 90, 90);
      doc.text(geaPdfTxt(k[2] || ""), x + 3, y + 14.6);
    });
    doc.setTextColor(0, 0, 0);
    y += 21;
  };

  // ── Encabezado ──
  doc.setFillColor(31, 58, 46); doc.rect(0, 0, PW, 13, "F");
  doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(12);
  doc.text("CEOT  ·  Gastos de equipo — informe anual " + anio, LM, 8.6);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8);
  doc.text("Generado el " + fechaTxt, RM, 8.6, { align: "right" });
  doc.setTextColor(0, 0, 0);
  y = 19;
  var rango = c.meses.length ? geaYmNombre(c.meses[0]) + (c.meses.length > 1 ? " a " + geaYmNombre(c.meses[c.meses.length - 1]) : "") : "sin liquidaciones cargadas";
  parrafo("Liquidaciones de la Clínica Colón: " + rango + " (" + c.meses.length + " liquidaciones). Importes netos de débitos (GAS. EQUIPO - DEB. GASTOS), por mes de liquidación. Dueños de equipo: Trivellini, Corelich y Deganutti. La última hoja explica cómo se lee el informe.", 7.8);

  var incompletos = c.estado.filter(function (e) { return e.esperado && (e.prof !== "completo" || !e.art); });
  if (incompletos.length) {
    parrafo("! Meses incompletos (los totales pueden dar menos de lo real): " + incompletos.map(function (e) {
      var f = [];
      if (!e.prof) f.push("falta profesionales"); else if (e.prof !== "completo") f.push("solo archivos por médico");
      if (!e.art) f.push("falta ART");
      return geaYmNombre(e.ym) + " (" + f.join(", ") + ")";
    }).join("; ") + ".", 7.6, OCRE);
  }

  if (c.meses.length) {
    kpis([
      ["Gasto de equipo " + anio, "$ " + geaMil(c.tot.total), c.meses.length + " liquidaciones"],
      ["De los que no son dueños", "$ " + geaMil(c.tot.ajenos), c.tot.total ? Math.round(c.tot.ajenos / c.tot.total * 100) + "% del total" : ""],
      ["De los dueños (propio)", "$ " + geaMil(c.tot.propios), "Trivellini · Corelich · Deganutti"],
      ["ART", "$ " + geaMil(c.tot.art), "se reparte 45 / 45 / 10"]
    ]);

    // ── Resumen visual (gasto-equipo-anual-viz.js) ──
    if (typeof geaPdfGraficos === "function") {
      geaPdfGraficos(doc, c, { LM: LM, AW: AW, PH: PH, titulo: titulo, getY: function () { return y; }, setY: function (v) { y = v; } });
    }

    // ── Tabla por profesional × mes ──
    titulo("Gasto de equipo por profesional y mes (neto, en $)", 40);
    var wNom = 30, wTot = 24, wArt = 13, wDeb = 20;
    var wMes = (AW - wNom - wTot - wArt - wDeb) / c.meses.length;
    var cols = [{ t: "Profesional", w: wNom, al: "l" }].concat(c.meses.map(function (ym) { return { t: geaYmCorto(ym), w: wMes }; }))
      .concat([{ t: "Total", w: wTot }, { t: "Artrosc.", w: wArt }, { t: "Débitos", w: wDeb }]);
    var celdas = function (porMes) { return c.meses.map(function (ym) { var v = porMes[ym] || 0; return v ? geaMil(v) : "-"; }); };
    var sumaPor = function (fs) { var pm = {}, t = 0; c.meses.forEach(function (ym) { pm[ym] = 0; fs.forEach(function (f) { pm[ym] += f.porMes[ym] || 0; }); t += pm[ym]; }); return { pm: pm, t: t }; };
    var filaProf = function (f) {
      var col = []; col[c.meses.length + 3] = f.deb ? ROJO : null;
      return { c: [geaNombre(f.prof)].concat(celdas(f.porMes)).concat([geaMil(f.total), f.artros ? String(f.artros) : "-", f.deb ? geaMil(f.deb) : "-"]), col: col };
    };
    var ajenos = c.filas.filter(function (f) { return !f.dueno; }), duenos = c.filas.filter(function (f) { return f.dueno; });
    var sa = sumaPor(ajenos), sd = sumaPor(duenos);
    var totMes = {}; c.meses.forEach(function (ym) { totMes[ym] = (c.art.porMes[ym] || 0) + (sa.pm[ym] || 0) + (sd.pm[ym] || 0); });
    var filas = ajenos.map(filaProf)
      .concat([{ c: ["No dueños"].concat(celdas(sa.pm)).concat([geaMil(sa.t), "", ""]), b: true, fill: [232, 236, 228] }])
      .concat(duenos.map(filaProf))
      .concat([{ c: ["Dueños"].concat(celdas(sd.pm)).concat([geaMil(sd.t), "", ""]), b: true, fill: [232, 236, 228] }])
      .concat([{ c: ["ART (cuenta 9008)"].concat(celdas(c.art.porMes)).concat([geaMil(c.art.total), "", ""]) }])
      .concat([{ c: ["TOTAL"].concat(celdas(totMes)).concat([geaMil(c.tot.total), "", ""]), b: true, linea: true }]);
    y = geaPdfTabla(doc, LM, y, cols, filas, { fs: c.meses.length > 10 ? 6.4 : 6.9 }) + 6;

    // ── A dónde va ──
    var desdeF = typeof flapDesde === "function" ? flapDesde() : "";
    titulo("A dónde va" + (c.simular ? " (simulación: todo el año al fondo)" : ""), 42);
    parrafo("Lo propio de cada dueño es suyo; lo de ART se reparte 45% Deganutti, 45% Trivellini, 10% Corelich; lo de los que no son dueños "
      + (c.simular ? "va todo al Fondo de gastos laparoscópicos (simulación)."
        : c.fondoMeses.length ? "va al Fondo de gastos laparoscópicos en " + c.fondoMeses.map(geaYmCorto).join(", ") + " (activo desde la pestaña " + periodoNombre(desdeF) + ") y se reparte en 3 partes iguales en el resto."
        : "se reparte en 3 partes iguales" + (desdeF ? " (el fondo está activo desde " + periodoNombre(desdeF) + ")." : " (el fondo de gastos laparoscópicos está apagado)."))
      + " Promedio mensual de lo que aportan los que no son dueños: $ " + geaMil(c.tot.ajenos / c.meses.length) + ".");
    var colsD = [{ t: "Dueño", w: 60, al: "l" }, { t: "Propio", w: 45 }, { t: "ART", w: 45 }, { t: "De los que no son dueños", w: 55 }, { t: "Total " + anio, w: 50 }];
    var filasD = GEA_DUENOS.map(function (k) {
      var x = c.destino[k];
      return { c: [geaNombre(k), geaMil(x.propio), geaMil(x.art), x.ajenos ? geaMil(x.ajenos) : "-", geaMil(x.total)] };
    });
    if (c.fondo) filasD.push({ c: ["Fondo gastos laparoscópicos" + (c.simular ? " (sim.)" : ""), "", "", geaMil(c.fondo), geaMil(c.fondo)], b: true, fill: [228, 240, 230] });
    y = geaPdfTabla(doc, LM, y, colsD, filasD) + 6;

    // ── Fondo de gastos laparoscópicos (lo que entró de verdad) ──
    if (typeof flapCargar === "function") {
      var F = flapCargar(), fp = Object.keys(F.periodos).filter(function (p) { var e = F.periodos[p]; return (e.osde || 0) || (e.colon || 0); })
        .sort(function (a, b) { return PERIODOS_TODOS.indexOf(a) - PERIODOS_TODOS.indexOf(b); });
      if (F.cfg.desde || fp.length || F.gastos.length) {
        titulo("Fondo de gastos laparoscópicos", 40);
        var ing = flapIngresado(), gas = flapGastado();
        parrafo((F.cfg.desde ? "Activo desde la liquidación que se carga en " + periodoNombre(F.cfg.desde) + ". " : "Apagado (las liquidaciones nuevas reparten entre los 3 dueños). ")
          + "Ingresado: $ " + geaMil(ing) + " · Gastado: $ " + geaMil(gas) + " · Saldo: $ " + geaMil(ing - gas) + ".", 7.8, [31, 58, 46]);
        if (fp.length) {
          var acum = 0;
          y = geaPdfTabla(doc, LM, y, [{ t: "Mes (pestaña)", w: 35, al: "l" }, { t: "Facturado no dueños", w: 38 }, { t: "Del cheque OSDE", w: 34 }, { t: "De los cheques Colón", w: 38 }, { t: "Total", w: 32 }, { t: "Acumulado", w: 32 }],
            fp.map(function (p) { var e = F.periodos[p], t = (e.osde || 0) + (e.colon || 0); acum += t;
              return { c: [periodoNombre(p), geaMil((e.billOsde || 0) + (e.billDif || 0)), geaMil(e.osde || 0), geaMil(e.colon || 0), geaMil(t), geaMil(acum)] }; })) + 4;
        }
        var gs = F.gastos.filter(function (g) { return !g.anulado; });
        if (gs.length) {
          y = geaPdfTabla(doc, LM, y, [{ t: "Fecha", w: 25, al: "l" }, { t: "Gasto pagado con el fondo", w: 150, al: "l" }, { t: "Monto", w: 34 }],
            gs.map(function (g) { return { c: [String(g.fecha || "").split("-").reverse().join("/"), g.motivo, geaMil(g.monto)] }; })) + 4;
        }
        y += 2;
      }
    }

    // ── Facturación de los dueños ──
    titulo("Facturación de los dueños de equipo en " + anio + " (cuenta CEOT 9042)", 32);
    y = geaPdfTabla(doc, LM, y, [{ t: "Dueño", w: 50, al: "l" }, { t: "Honorarios (neto de débitos)", w: 60 }, { t: "Gasto de equipo propio", w: 55 }, { t: "Total facturado", w: 55 }],
      GEA_DUENOS.map(function (k) { var x = c.destino[k]; return { c: [geaNombre(k), geaMil(c.hon[k]), geaMil(x.propio), geaMil(c.hon[k] + x.propio)] }; })) + 6;
  }

  // ── La torre ──
  if (T) {
    if (y > PH - 70) { doc.addPage(); y = 14; }
    titulo("La torre (compra equipo de laparoscopía, Storz)");
    parrafo(GEA_TORRE_COMO.replace("{SOCIOS}", T.socios.map(geaNombre).join(", ")));
    var kt = [
      ["Pagado de la torre", "$ " + geaMil(T.pagado), T.cuotas.length + " cuotas" + (T.primera ? " · " + geaYmCorto(T.primera) + " a " + geaYmCorto(T.ultima) : "")],
      ["Le toca a cada dueño", "$ " + geaMil(T.pagado / T.n), "1/" + T.n + " cada uno"]
    ];
    if (T.cuotaUlt) kt.push(["Última cuota (" + geaYmCorto(T.ultima) + ")", "$ " + geaMil(T.cuotaUlt), "cuota + gasto torre"]);
    if (T.cuotaUlt && T.promAjenos) kt.push(["Lo de los no dueños cubre", Math.round(T.cubre * 100) + "% de la cuota", "aportan $ " + geaMil(T.promAjenos) + " por mes en " + anio, T.cubre >= 1 ? VERDE : OCRE]);
    kpis(kt);
    if (T.huecos.length) parrafo("! Sin cuota descontada en " + T.huecos.map(geaYmCorto).join(", ") + ". Conviene preguntarle a la clínica si esa cuota se cobra más adelante.", 7.6, OCRE);
    var colsT = [{ t: "Liquidación", w: 22, al: "l" }, { t: "Cuota (compra equipo)", w: 34 }, { t: "Gasto torre", w: 24 }, { t: "Total torre", w: 28 }, { t: "Cada dueño (/" + T.n + ")", w: 28 },
      { t: "Cargado en el panel", w: 32 }, { t: "Expensas (no es torre)", w: 32 }, { t: "Notas", w: AW - 200, al: "l" }];
    var filasT = T.filas.map(function (f) {
      var pan = !f.pan ? "-" : f.pan.gasto === null ? "no cargado" : geaMil(f.pan.gasto) + (f.panOk ? " OK" : "");
      var col = []; col[5] = f.panOk ? VERDE : (f.pan && f.pan.gasto !== null ? ROJO : GRIS); col[6] = GRIS; col[7] = GRIS;
      return { c: [geaYmCorto(f.ym), f.x.compra ? geaMil(f.x.compra) : "-", f.x.torre ? geaMil(f.x.torre) : "-", f.t ? geaMil(f.t) : "-", f.t ? geaMil(f.t / T.n) : "-", pan,
        f.x.expensas ? geaMil(f.x.expensas) : "-", f.notas.join(" · ")], col: col };
    });
    filasT.push({ c: ["TOTAL", geaMil(T.tot.compra), geaMil(T.tot.torre), geaMil(T.pagado), geaMil(T.pagado / T.n), "", geaMil(T.tot.exp), ""], b: true, linea: true });
    y = geaPdfTabla(doc, LM, y, colsT, filasT) + 3;
    parrafo("El precio total de la torre, la cantidad de cuotas y si hubo un anticipo no figuran en los PDF de la clínica: con esos datos se puede calcular cuánto falta.", 7);
    y += 3;
    // Lo que deben los dueños (gasto-equipo-torre-deuda.js)
    if (typeof geaPdfTorreDeuda === "function") {
      geaPdfTorreDeuda({ titulo: titulo, parrafo: parrafo, kpis: kpis, AW: AW, OCRE: OCRE, ROJO: ROJO,
        tabla: function (cols, filas, need) { if (y + (need || 30) > PH - 12) { doc.addPage(); y = 14; } y = geaPdfTabla(doc, LM, y, cols, filas) + 4; } });
    }
  }

  // ── Control de artroscopías (solo si el Excel de quirófano está abierto) ──
  if (typeof geaTraumato !== "undefined" && geaTraumato.length) {
    var res = geaCruzar(geaTraumato), cnt = { ok: 0, sin: 0, pendiente: 0 };
    res.forEach(function (r) { cnt[r.estado]++; });
    if (y > PH - 60) { doc.addPage(); y = 14; }
    titulo("Control: ¿cada artroscopía cobró su gasto de equipo?");
    parrafo("Excel de quirófano: " + geaTraumato.map(function (t) { return t.nombre; }).join(", ") + ". Cada artroscopía hecha se buscó en las liquidaciones de ese mes y los 4 siguientes.");
    kpis([["Artroscopías hechas", String(res.length), ""], ["Cobraron gasto de equipo", String(cnt.ok), "", VERDE],
      ["Sin gasto de equipo", String(cnt.sin), "revisar con facturación", cnt.sin ? ROJO : null], ["Pendientes", String(cnt.pendiente), "falta liquidar o cargar el mes", OCRE]]);
    var revisar = res.filter(function (r) { return r.estado !== "ok"; })
      .sort(function (a, b) { return (a.estado === "sin" ? 0 : 1) - (b.estado === "sin" ? 0 : 1) || String(a.g.fecha).localeCompare(String(b.g.fecha)); });
    if (revisar.length) {
      y = geaPdfTabla(doc, LM, y, [{ t: "Fecha", w: 22, al: "l" }, { t: "Paciente", w: 60, al: "l" }, { t: "Profesional", w: 45, al: "l" }, { t: "Cobertura", w: 40, al: "l" },
        { t: "Prestación", w: AW - 197, al: "l" }, { t: "Estado", w: 30, al: "l" }],
        revisar.map(function (r) {
          var col = []; col[5] = r.estado === "sin" ? ROJO : OCRE;
          return { c: [r.g.fecha, r.g.pac, r.g.prof, r.g.inst, r.artro.join(" · "), r.estado === "sin" ? "Sin gasto de equipo" : "Pendiente"], col: col };
        })) + 6;
    } else parrafo("Todas las artroscopías del Excel cobraron su gasto de equipo.", 7.8, VERDE);
  }

  // ── Instructivo ──
  doc.addPage(); y = 14;
  titulo("Cómo se lee este informe");
  GEA_INSTRUCTIVO.forEach(function (s, i) {
    if (y > PH - 24) { doc.addPage(); y = 14; }
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.6); doc.setTextColor(31, 58, 46);
    doc.text(geaPdfTxt((i + 1) + ". " + s.t), LM, y); y += 4.2;
    doc.setTextColor(40, 40, 40);
    s.p.forEach(function (t) {
      doc.setFont("helvetica", "normal"); doc.setFontSize(7.8);
      var ls = doc.splitTextToSize(geaPdfTxt(t), AW - 6);
      if (y + ls.length * 3.3 > PH - 12) { doc.addPage(); y = 14; }
      doc.text("•", LM + 1.5, y);
      doc.text(ls, LM + 5, y);
      y += ls.length * 3.3 + 1.2;
    });
    y += 2;
  });

  // ── Pie con número de página ──
  var np = doc.internal.getNumberOfPages();
  for (var pg = 1; pg <= np; pg++) {
    doc.setPage(pg);
    doc.setFont("helvetica", "normal"); doc.setFontSize(6.8); doc.setTextColor(130, 130, 120);
    doc.text("CEOT · Gastos de equipo " + anio + " · informe administrativo interno", LM, PH - 5);
    doc.text("Página " + pg + " de " + np, RM, PH - 5, { align: "right" });
  }
  doc.save("Gastos de equipo " + anio + ".pdf");
}
