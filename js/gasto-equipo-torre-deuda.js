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
    + '<button onclick="geaPdfTorreDeudaSolo()" style="' + GEA_BTN + '">⬇ PDF de esta cuenta</button></div>'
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
    + '</div>';
  return h;
}

// PDF: sección dentro del informe anual (después de la tabla de la torre).
// o = { titulo(t, need), parrafo(t, fs, col), kpis(lista), tabla(cols, filas, need), OCRE, ROJO }
function geaPdfTorreDeuda(o) {
  var R = geaTorreDeuda();
  if (!R || !R.filas.length) return;
  var M = function (n) { return geaMil(n); };
  o.titulo("Lo que deben los dueños a los demás", 60);
  o.parrafo("La torre se descontó a la sociedad: cada socio puso la misma parte (la cuota dividida por " + geaTdSociosTxt(R) + "). Como el equipo es de " + R.socios.map(geaNombre).join(", ") + ", la tendrían que haber pagado solo ellos, un tercio cada uno.");
  o.kpis([
    ["Descontado por la clínica", "$ " + M(R.tot), R.filas.length + " liquidaciones"],
    ["Le tocaba a cada dueño", "$ " + M(R.tot / R.n), "1/" + R.n + " cada uno"],
    ["Deben los dueños", "$ " + M(R.totDeuda), "a los que no son dueños", o.ROJO],
    ["Puso cada socio", "$ " + M(R.pago[R.socios[0]] || 0), "lo mismo cada uno"]
  ]);
  if (R.yaCargados.length) o.parrafo("! En " + R.yaCargados.map(geaYmCorto).join(", ") + " la torre también se cargó en Otros gastos del mes: ya se les descontó a los dueños. Revisar.", 7.4, o.OCRE);
  o.tabla([{ t: "Dueño", w: 50, al: "l" }, { t: "Le tocaba", w: 40 }, { t: "Ya puso", w: 40 }, { t: "Debe", w: 40 }],
    R.socios.map(function (k) { return { c: [geaNombre(k), M(R.tot / R.n), M(R.pago[k] || 0), M(R.deuda[k])] }; })
      .concat([{ c: ["Total", M(R.tot), M(R.tot - R.totAjenos), M(R.totDeuda)], b: true, linea: true }]), 30);
  o.tabla([{ t: "A quién se le devuelve", w: 60, al: "l" }, { t: "Puso de la torre", w: 40 }, { t: "% del total", w: 28 }],
    R.ajenos.map(function (k) { return { c: [geaNombre(k), M(R.pago[k]), (R.pago[k] / R.totDeuda * 100).toFixed(1) + "%"] }; })
      .concat([{ c: ["Total a devolver", M(R.totAjenos), "100%"], b: true, linea: true }]), 60);
  o.tabla([{ t: "Liquidación", w: 26, al: "l" }, { t: "Descontado", w: 30 }, { t: "Socios", w: 16 }, { t: "Puso cada socio", w: 30 }, { t: "Le tocaba a cada dueño", w: 38 }, { t: "Debe cada dueño", w: 32 }, { t: "Pusieron los no dueños", w: 38 }],
    R.filas.map(function (f) { return { c: [geaYmCorto(f.ym), M(f.X), String(f.nSocios), M(f.cada), M(f.X / R.n), M(f.X / R.n - f.cada), M(f.ajenos)] }; })
      .concat([{ c: ["Total", M(R.tot), "", M(R.pago[R.socios[0]] || 0), M(R.tot / R.n), M(R.deuda[R.socios[0]]), M(R.totAjenos)], b: true, linea: true }]), 70);
  o.parrafo("No resta lo que los no dueños les pagan a los dueños en gastos de equipo (GAS. EQUIPO): eso es el uso del equipo, no su compra.", 7);
}

// PDF suelto, solo con esta cuenta (botón "⬇ PDF de esta cuenta"). A4
// vertical; reusa geaPdfTorreDeuda con sus propios encabezado y helpers.
function geaPdfTorreDeudaSolo() {
  if (!window.jspdf) { alert("La librería PDF aún se está cargando. Esperá un segundo y volvé a intentar."); return; }
  var R = geaTorreDeuda();
  if (!R || !R.filas.length) { alert("Todavía no hay cuotas de la torre cargadas: subí los PDF Detalle de liquidación (DLQ9042P…)."); return; }
  var doc = new window.jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  var PW = doc.internal.pageSize.getWidth(), PH = doc.internal.pageSize.getHeight();
  var LM = 12, RM = PW - 12, AW = RM - LM, y;
  var OCRE = [146, 97, 15], ROJO = [177, 58, 44], GRIS = [110, 110, 100];
  var hoy = new Date();
  var fechaTxt = ("0" + hoy.getDate()).slice(-2) + "/" + ("0" + (hoy.getMonth() + 1)).slice(-2) + "/" + hoy.getFullYear();
  var nuevaHoja = function () { doc.addPage(); y = 16; };
  var o = {
    OCRE: OCRE, ROJO: ROJO,
    titulo: function (t, need) {
      if (y + (need || 18) > PH - 14) nuevaHoja();
      doc.setFont("helvetica", "bold"); doc.setFontSize(10.5); doc.setTextColor(31, 58, 46);
      doc.text(geaPdfTxt(t), LM, y); y += 2;
      doc.setDrawColor(31, 58, 46); doc.setLineWidth(0.3); doc.line(LM, y, RM, y); y += 5;
      doc.setTextColor(0, 0, 0);
    },
    parrafo: function (t, fs, col) {
      doc.setFont("helvetica", "normal"); doc.setFontSize(fs || 8);
      var c0 = col || GRIS; doc.setTextColor(c0[0], c0[1], c0[2]);
      var ls = doc.splitTextToSize(geaPdfTxt(t), AW);
      if (y + ls.length * 3.6 > PH - 14) nuevaHoja();
      doc.text(ls, LM, y); y += ls.length * ((fs || 8) * 0.42) + 2;
      doc.setTextColor(0, 0, 0);
    },
    kpis: function (lista) {
      var n = lista.length, gap = 3, w = (AW - gap * (n - 1)) / n;
      lista.forEach(function (k, i) {
        var x = LM + i * (w + gap);
        doc.setFillColor(244, 242, 236); doc.setDrawColor(210, 205, 190); doc.setLineWidth(0.2);
        doc.roundedRect(x, y, w, 18, 1.5, 1.5, "FD");
        doc.setFont("helvetica", "normal"); doc.setFontSize(6.2); doc.setTextColor(90, 90, 90);
        doc.text(doc.splitTextToSize(geaPdfTxt(k[0]).toUpperCase(), w - 5)[0], x + 2.5, y + 4.6);
        var col = k[3] || [31, 58, 46];
        doc.setFont("helvetica", "bold"); doc.setFontSize(11.5); doc.setTextColor(col[0], col[1], col[2]);
        doc.text(geaPdfTxt(k[1]), x + 2.5, y + 10.8);
        doc.setFont("helvetica", "normal"); doc.setFontSize(6); doc.setTextColor(90, 90, 90);
        doc.text(doc.splitTextToSize(geaPdfTxt(k[2] || ""), w - 5)[0], x + 2.5, y + 15);
      });
      doc.setTextColor(0, 0, 0);
      y += 23;
    },
    tabla: function (cols, filas, need) {
      var W = cols.reduce(function (s, c) { return s + c.w; }, 0);
      if (W > AW) cols = cols.map(function (c) { var r = {}; for (var k in c) r[k] = c[k]; r.w = c.w * AW / W; return r; });
      if (y + (need || 30) > PH - 14) nuevaHoja();
      y = geaPdfTabla(doc, LM, y, cols, filas, { rh: 5.6, fs: 7.6 }) + 5;
    }
  };
  // Encabezado
  doc.setFillColor(31, 58, 46); doc.rect(0, 0, PW, 14, "F");
  doc.setTextColor(255, 255, 255); doc.setFont("helvetica", "bold"); doc.setFontSize(12);
  doc.text(geaPdfTxt("CEOT  ·  Torre de laparoscopía: lo que deben los dueños"), LM, 9.2);
  doc.setFont("helvetica", "normal"); doc.setFontSize(8);
  doc.text(fechaTxt, RM, 9.2, { align: "right" });
  doc.setTextColor(0, 0, 0);
  y = 22;
  o.parrafo("La Clínica Colón cobró la torre (compra del equipo de laparoscopía Storz más el gasto fijo de la torre) descontándola de la liquidación de la cuenta CEOT (9042). Liquidaciones: "
    + geaYmNombre(R.filas[0].ym) + " a " + geaYmNombre(R.filas[R.filas.length - 1].ym) + ".", 8.2);
  geaPdfTorreDeuda(o);
  var huecos = (typeof geaTorreDatos === "function" && typeof geaCalcAnio === "function") ? (geaTorreDatos(geaCalcAnio(geaAnio || hoy.getFullYear())) || { huecos: [] }).huecos : [];
  if (huecos && huecos.length) o.parrafo("! Sin cuota descontada en " + huecos.map(geaYmCorto).join(", ") + ": conviene preguntarle a la clínica si esa cuota se cobra más adelante.", 7.6, OCRE);
  // Pie de página
  var np = doc.internal.getNumberOfPages();
  for (var i = 1; i <= np; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(130, 130, 120);
    doc.text(geaPdfTxt("CEOT · Torre de laparoscopía · informe interno"), LM, PH - 7);
    doc.text("Página " + i + " de " + np, RM, PH - 7, { align: "right" });
  }
  doc.save("Torre - lo que deben los duenos.pdf");
}
