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
    + '</div>';
  return h;
}

// Cuánto le devuelve cada dueño a cada uno de los demás: la deuda de cada dueño
// se reparte en proporción a lo que puso cada uno (si los dueños deben lo
// mismo, cada dueño le devuelve a cada uno un tercio de lo que puso).
function geaTdDevolucion(R) {
  var m = {};
  R.ajenos.forEach(function (k) {
    m[k] = {};
    R.socios.forEach(function (d) { m[k][d] = R.totAjenos ? R.deuda[d] * R.pago[k] / R.totAjenos : 0; });
  });
  return m;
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
  var dev = geaTdDevolucion(R);
  titulo("3. Cómo se va a devolver", 70);
  parrafo("Cada uno de los demás socios recupera todo lo que puso, y lo pagan los dueños: "
    + (iguales ? "cada dueño le devuelve a cada uno un tercio de lo que puso." : "cada dueño, en proporción a lo que le falta pagar.")
    + " Así, al final, cada dueño termina pagando 1/" + R.n + " de la torre ($ " + M(R.tot / R.n) + ") y los demás, nada.");
  var colsD = [{ t: "Le devuelven a", w: 44, al: "l" }, { t: "Puso", w: 28 }]
    .concat(R.socios.map(function (d) { return { t: "Paga " + geaNombre(d), w: 33 }; })).concat([{ t: "Recibe", w: 28 }]);
  var totD = {}; R.socios.forEach(function (d) { totD[d] = 0; });
  var filasD = R.ajenos.map(function (k) {
    var rec = 0;
    var celdas = R.socios.map(function (d) { var v = dev[k][d]; totD[d] += v; rec += v; return M(v); });
    return { c: [geaNombre(k), M(R.pago[k])].concat(celdas).concat([M(rec)]) };
  });
  filasD.push({ c: ["Total", M(R.totAjenos)].concat(R.socios.map(function (d) { return M(totD[d]); })).concat([M(R.totDeuda)]), b: true, linea: true });
  tabla(colsD, filasD, 60);
  sub("Lo que paga cada dueño", 30);
  tabla([{ t: "Dueño", w: 50, al: "l" }, { t: "Paga en total", w: 40 }, { t: "A cuántos socios", w: 34 }],
    R.socios.map(function (d) { return { c: [geaNombre(d), M(R.deuda[d]), String(R.ajenos.length)], col: [null, ROJO, null] }; })
      .concat([{ c: ["Total", M(R.totDeuda), ""], b: true, linea: true }]), 26);
  sub("De acá en adelante", 20);
  parrafo("Para que la sociedad no siga pagando la torre, cada mes la cuota se carga en \"Otros gastos del mes\" del importador, repartida solo entre " + duenosTxt + ". "
    + "Mientras tanto, cada liquidación nueva con cuota que la clínica descuente a la sociedad suma a lo que hay que devolver: este PDF se actualiza con cada Detalle de liquidación que se sube.");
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
