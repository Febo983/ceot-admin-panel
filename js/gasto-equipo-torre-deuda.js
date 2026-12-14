// ════════════════════════════════════════════════════════════════════════
// Torre de laparoscopía — lo que deben los dueños a los demás
// ────────────────────────────────────────────────────────────────────────
// Pedido de Marcelo, 14/12/2026: la clínica cobra la torre descontándola de
// la liquidación de la cuenta CEOT (9042, "Cobertura de egresos" del DLQ).
// Así el cheque de Colón llega más chico y la torre la pagan TODOS, cada uno
// según lo que facturó ese mes. Pero el equipo es de los 3 dueños
// (Trivellini, Corelich, Deganutti): la tendrían que haber pagado solo ellos,
// en partes iguales. Esto calcula cuánto debe cada dueño y a quién.
//
// Cuenta, por cada liquidación con cuota (X = compra equipo + gasto torre):
//   - lo que puso cada profesional = X × 0,96 × su parte del reparto Colón
//     (facturación Diferidos, igual que calcularDistribucionFinal);
//   - lo que puso la caja CEOT = X × 0,04 (lo que retiene CEOT del cheque);
//   - a cada dueño le tocaba X / 3.
//   Debe cada dueño = X/3 − lo que puso. Se devuelve a cada no dueño lo que
//   puso, y a la caja CEOT su 4 %.
//
// La parte del reparto de cada mes (rep) se calcula al subir el archivo de
// profesionales (geaArmarMeses → geaRepartoColon), con billingDesdeRegistros
// del importador; no se guardan registros ni pacientes, solo los porcentajes.
// Si a un mes le falta el archivo, se estima con el promedio de los meses
// vecinos que lo tienen (se marca "estimado").
// ════════════════════════════════════════════════════════════════════════

var GEA_TD_CEOT = 0.04;   // lo que retiene CEOT de cada cheque (ver calcularDistribucionFinal: × 0,96)

var GEA_TD_OBS = { HON: "HONORARIOS", GE: "GAS.EQUIPO", DEBHON: "DEB.HONORARIOS", DEBGE: "DEB.GASTOS", COSEG: "COSEGURO" };

// Parte de cada profesional en el reparto de los cheques Colón (suma 1).
function geaRepartoColon(regs) {
  if (typeof billingDesdeRegistros !== "function" || !regs || !regs.length) return null;
  var registros = regs.filter(function (r) { return r.prof !== GEA_ART && GEA_TD_OBS[r.tipo]; }).map(function (r) {
    return { importe: r.imp, os: String(r.os || ""), obs: GEA_TD_OBS[r.tipo], profNombre: r.prof, rol: r.rol || "",
      factura: r.fact || "", pacienteDni: r.dni || "", pacienteNombre: r.pac || "" };
  });
  var bill;
  try { bill = billingDesdeRegistros(registros, { fondoGasEq: false }); } catch (e) { return null; }
  var tot = 0, rep = {};
  Object.keys(bill.difBill).forEach(function (k) { if (bill.difBill[k] > 0) tot += bill.difBill[k]; });
  if (!(tot > 0)) return null;
  Object.keys(bill.difBill).forEach(function (k) { if (bill.difBill[k] > 0) rep[k] = Math.round(bill.difBill[k] / tot * 1e6) / 1e6; });
  return rep;
}

function geaTorreDeuda() {
  var d = geaLoad(), dlq = d.dlq || {};
  var socios = geaTorreSocios(), n = socios.length || 1;
  var meses = Object.keys(dlq).sort().filter(function (ym) { return ((dlq[ym].compra || 0) + (dlq[ym].torre || 0)) > 0; });
  if (!meses.length) return null;
  var repDe = function (ym) { var m = d.meses[ym], p = m ? geaPartes(m).prof : null; return p && p.cobertura === "completo" && p.rep ? p.rep : null; };
  var conRep = Object.keys(d.meses).sort().filter(function (ym) { return !!repDe(ym); });
  var filas = [], pago = {}, caja = 0, tot = 0, estimados = [], sinDatos = [], yaCargados = [];
  meses.forEach(function (ym) {
    var X = (dlq[ym].compra || 0) + (dlq[ym].torre || 0), rep = repDe(ym), est = false;
    if (!rep) {
      // Promedio del mes anterior y el siguiente que tengan reparto.
      var ant = conRep.filter(function (k) { return k < ym; }).pop(), sig = conRep.filter(function (k) { return k > ym; })[0];
      var vecinos = [ant, sig].filter(Boolean);
      if (!vecinos.length) { sinDatos.push(ym); return; }
      rep = {};
      vecinos.forEach(function (k) { var r = repDe(k); Object.keys(r).forEach(function (p) { rep[p] = (rep[p] || 0) + r[p] / vecinos.length; }); });
      est = true; estimados.push(ym);
    }
    // Que sume exactamente 1 (los porcentajes guardados vienen redondeados).
    var sr = 0; Object.keys(rep).forEach(function (k) { sr += rep[k]; });
    if (sr > 0) { var rn = {}; Object.keys(rep).forEach(function (k) { rn[k] = rep[k] / sr; }); rep = rn; }
    var pan = geaPanelTorre(ym);
    if (pan && pan.gasto > 0) yaCargados.push(ym);
    var porProf = {}, du = 0, aj = 0;
    Object.keys(rep).forEach(function (k) {
      var v = X * (1 - GEA_TD_CEOT) * rep[k];
      porProf[k] = v; pago[k] = (pago[k] || 0) + v;
      if (socios.indexOf(k) >= 0) du += v; else aj += v;
    });
    var cj = X * GEA_TD_CEOT;
    caja += cj; tot += X;
    filas.push({ ym: ym, X: X, duenos: du, ajenos: aj, caja: cj, porProf: porProf, estimado: est, yaCargado: !!(pan && pan.gasto > 0) });
  });
  if (!filas.length) return { sinDatos: sinDatos, filas: [] };
  var deuda = {};
  socios.forEach(function (k) { deuda[k] = tot / n - (pago[k] || 0); });
  var ajenos = Object.keys(pago).filter(function (k) { return socios.indexOf(k) < 0; }).sort(function (a, b) { return pago[b] - pago[a]; });
  var totAjenos = ajenos.reduce(function (s, k) { return s + pago[k]; }, 0);
  var totDeuda = socios.reduce(function (s, k) { return s + deuda[k]; }, 0);
  return { socios: socios, n: n, filas: filas, tot: tot, pago: pago, caja: caja, deuda: deuda, totDeuda: totDeuda,
    ajenos: ajenos, totAjenos: totAjenos, estimados: estimados, sinDatos: sinDatos, yaCargados: yaCargados };
}

function geaTorreDeudaHtml() {
  var R = geaTorreDeuda();
  if (!R) return "";
  var h = '<div style="margin-top:14px;border-top:2px solid #1f3a2e;padding-top:10px">'
    + '<div style="font-weight:800;font-size:.86rem">Lo que deben los dueños a los demás</div>'
    + '<div style="font-size:.68rem;' + GEA_DIM + ';margin:3px 0 8px">La clínica descontó la torre de la cuenta CEOT: el cheque de Colón llegó más chico y la pagaron <b>todos</b>, cada uno según lo que facturó ese mes (el 96 % del cheque se reparte; el 4 % es de la caja CEOT). '
    + 'Como el equipo es de <b>' + R.socios.map(geaNombre).join(", ") + '</b>, la tendrían que haber pagado solo ellos, en partes iguales. Esto es lo que le deben a cada uno.</div>';
  if (!R.filas.length) return h + '<div style="font-size:.72rem">Falta subir los archivos de profesionales de los meses con cuota para poder calcularlo.</div></div>';
  var pct = function (a, b) { return b ? (a / b * 100).toFixed(1).replace(".", ",") + "%" : "—"; };
  h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:8px">'
    + geaKpi("Descontado por la clínica", geaFmt(R.tot), R.filas.length + " liquidaciones · " + geaYmCorto(R.filas[0].ym) + " a " + geaYmCorto(R.filas[R.filas.length - 1].ym), "#1f3a2e")
    + geaKpi("Le tocaba a cada dueño", geaFmt(R.tot / R.n), "1/" + R.n + " cada uno")
    + geaKpi("Deben los dueños", geaFmt(R.totDeuda), "a los no dueños y a la caja CEOT", "#b13a2c")
    + geaKpi("Pusieron los no dueños", geaFmt(R.totAjenos), Math.round(R.totAjenos / R.tot * 100) + "% de lo descontado")
    + '</div>';
  var avisos = [];
  if (R.estimados.length) avisos.push("Estimado (falta el archivo de profesionales; se usó el promedio de los meses vecinos): " + R.estimados.map(geaYmCorto).join(", ") + ".");
  if (R.sinDatos.length) avisos.push("Sin datos para repartir (no entra en la cuenta): " + R.sinDatos.map(geaYmCorto).join(", ") + ".");
  if (R.yaCargados.length) avisos.push("En " + R.yaCargados.map(geaYmCorto).join(", ") + " la torre también se cargó en «Otros gastos del mes» del importador: ese mes ya se les descontó a los dueños. Revisar antes de cobrar.");
  if (avisos.length) h += '<div style="font-size:.68rem;color:#92610f;margin-bottom:8px">⚠ ' + avisos.map(geaEsc).join("<br>⚠ ") + '</div>';

  var duo = R.socios.slice().sort(function (a, b) { return R.deuda[b] - R.deuda[a]; });
  h += '<div style="display:flex;gap:14px;flex-wrap:wrap">'
    + '<div style="flex:1 1 320px;min-width:0"><div style="font-weight:700;font-size:.76rem;margin-bottom:4px">Lo que debe cada dueño</div>'
    + '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th style="text-align:left">Dueño</th><th>Le tocaba</th><th>Ya puso</th><th>Debe</th></tr></thead><tbody>'
    + duo.map(function (k) { return '<tr><td style="text-align:left">' + geaNombre(k) + '</td><td class="ipt-num">' + geaFmt(R.tot / R.n) + '</td><td class="ipt-num">' + geaFmt(R.pago[k] || 0) + '</td><td class="ipt-num" style="font-weight:800;color:#b13a2c">' + geaFmt(R.deuda[k]) + '</td></tr>'; }).join("")
    + '<tr style="border-top:2px solid #1f3a2e;font-weight:800"><td style="text-align:left">Total</td><td class="ipt-num">' + geaFmt(R.tot) + '</td><td class="ipt-num">' + geaFmt(R.socios.reduce(function (s, k) { return s + (R.pago[k] || 0); }, 0)) + '</td><td class="ipt-num">' + geaFmt(R.totDeuda) + '</td></tr>'
    + '</tbody></table></div><div style="font-size:.64rem;' + GEA_DIM + ';margin-top:4px">«Ya puso» es su parte del cheque: el que más factura ya puso más.</div></div>'
    + '<div style="flex:1 1 320px;min-width:0"><div style="font-weight:700;font-size:.76rem;margin-bottom:4px">A quién se le devuelve</div>'
    + '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th style="text-align:left">Profesional</th><th>Puso de la torre</th><th>% del total</th></tr></thead><tbody>'
    + R.ajenos.map(function (k) { return '<tr><td style="text-align:left">' + geaNombre(k) + '</td><td class="ipt-num">' + geaFmt(R.pago[k]) + '</td><td class="ipt-num">' + pct(R.pago[k], R.totDeuda) + '</td></tr>'; }).join("")
    + '<tr style="background:rgba(32,36,31,.05)"><td style="text-align:left"><b>Total no dueños</b></td><td class="ipt-num"><b>' + geaFmt(R.totAjenos) + '</b></td><td class="ipt-num">' + pct(R.totAjenos, R.totDeuda) + '</td></tr>'
    + '<tr><td style="text-align:left">Caja CEOT (4 %)</td><td class="ipt-num">' + geaFmt(R.caja) + '</td><td class="ipt-num">' + pct(R.caja, R.totDeuda) + '</td></tr>'
    + '<tr style="border-top:2px solid #1f3a2e;font-weight:800"><td style="text-align:left">Total a devolver</td><td class="ipt-num">' + geaFmt(R.totDeuda) + '</td><td class="ipt-num">100%</td></tr>'
    + '</tbody></table></div></div></div>';

  // Mes por mes y detalle por profesional (plegados)
  var orden = R.socios.concat(R.ajenos);
  h += '<details style="margin-top:8px"><summary style="cursor:pointer;font-weight:700;font-size:.74rem">Mes por mes</summary>'
    + '<div class="adm-table-wrap" style="overflow:auto;margin-top:6px"><table class="adm-table"><thead><tr><th style="text-align:left">Liquidación</th><th>Descontado</th><th>Pusieron los dueños</th><th>Pusieron los no dueños</th><th>Caja CEOT (4 %)</th><th>% no dueños</th></tr></thead><tbody>'
    + R.filas.map(function (f) {
        return '<tr><td style="text-align:left">' + geaYmCorto(f.ym) + (f.estimado ? ' <span style="color:#92610f">(est.)</span>' : '') + (f.yaCargado ? ' <span style="color:#b13a2c" title="también cargado en Otros gastos del mes">⚠</span>' : '') + '</td>'
          + '<td class="ipt-num">' + geaFmt(f.X) + '</td><td class="ipt-num">' + geaFmt(f.duenos) + '</td><td class="ipt-num">' + geaFmt(f.ajenos) + '</td><td class="ipt-num">' + geaFmt(f.caja) + '</td><td class="ipt-num">' + Math.round(f.ajenos / f.X * 100) + '%</td></tr>';
      }).join("")
    + '<tr style="border-top:2px solid #1f3a2e;font-weight:800"><td style="text-align:left">Total</td><td class="ipt-num">' + geaFmt(R.tot) + '</td><td class="ipt-num">' + geaFmt(R.tot - R.totAjenos - R.caja) + '</td><td class="ipt-num">' + geaFmt(R.totAjenos) + '</td><td class="ipt-num">' + geaFmt(R.caja) + '</td><td class="ipt-num">' + Math.round(R.totAjenos / R.tot * 100) + '%</td></tr>'
    + '</tbody></table></div></details>'
    + '<details style="margin-top:6px"><summary style="cursor:pointer;font-weight:700;font-size:.74rem">Lo que puso cada profesional por mes</summary>'
    + '<div class="adm-table-wrap" style="overflow:auto;margin-top:6px"><table class="adm-table"><thead><tr><th style="text-align:left">Profesional</th>' + R.filas.map(function (f) { return '<th>' + geaYmCorto(f.ym) + (f.estimado ? '*' : '') + '</th>'; }).join("") + '<th>Total</th></tr></thead><tbody>'
    + orden.map(function (k) {
        return '<tr' + (R.socios.indexOf(k) >= 0 ? ' style="background:rgba(32,36,31,.05)"' : '') + '><td style="text-align:left;white-space:nowrap">' + geaNombre(k) + (R.socios.indexOf(k) >= 0 ? ' (dueño)' : '') + '</td>'
          + R.filas.map(function (f) { var v = f.porProf[k] || 0; return '<td class="ipt-num">' + (v ? geaFmt(v) : '—') + '</td>'; }).join("")
          + '<td class="ipt-num" style="font-weight:800">' + geaFmt(R.pago[k] || 0) + '</td></tr>';
      }).join("")
    + '<tr><td style="text-align:left">Caja CEOT (4 %)</td>' + R.filas.map(function (f) { return '<td class="ipt-num">' + geaFmt(f.caja) + '</td>'; }).join("") + '<td class="ipt-num" style="font-weight:800">' + geaFmt(R.caja) + '</td></tr>'
    + '</tbody></table></div>' + (R.estimados.length ? '<div style="font-size:.64rem;color:#92610f;margin-top:4px">* estimado</div>' : '') + '</details>'
    + '<div style="font-size:.64rem;' + GEA_DIM + ';margin-top:6px">No resta lo que los no dueños les pagan a los dueños en gastos de equipo (GAS. EQUIPO): eso es el uso del equipo, no su compra.</div>'
    + '</div>';
  return h;
}

// PDF: sección dentro del informe anual (después de la tabla de la torre).
// o = { titulo(t, need), parrafo(t, fs, col), kpis(lista), tabla(cols, filas), AW, OCRE, ROJO }
function geaPdfTorreDeuda(o) {
  var R = geaTorreDeuda();
  if (!R || !R.filas.length) return;
  var M = function (n) { return geaMil(n); };
  o.titulo("Lo que deben los dueños a los demás (la torre se pagó con la cuenta CEOT)", 60);
  o.parrafo("La clínica descontó la torre de la cuenta CEOT: el cheque de Colón llegó más chico y la pagaron todos, cada uno según lo que facturó ese mes (el 96% del cheque se reparte; el 4% es de la caja CEOT). Como el equipo es de " + R.socios.map(geaNombre).join(", ") + ", la tendrían que haber pagado solo ellos, en partes iguales.");
  o.kpis([
    ["Descontado por la clínica", "$ " + M(R.tot), R.filas.length + " liquidaciones"],
    ["Le tocaba a cada dueño", "$ " + M(R.tot / R.n), "1/" + R.n + " cada uno"],
    ["Deben los dueños", "$ " + M(R.totDeuda), "a los no dueños y a la caja CEOT", o.ROJO],
    ["Pusieron los no dueños", "$ " + M(R.totAjenos), Math.round(R.totAjenos / R.tot * 100) + "% de lo descontado"]
  ]);
  var av = [];
  if (R.estimados.length) av.push("Estimado (falta el archivo de profesionales; promedio de los meses vecinos): " + R.estimados.map(geaYmCorto).join(", ") + ".");
  if (R.sinDatos.length) av.push("Sin datos para repartir (no entra en la cuenta): " + R.sinDatos.map(geaYmCorto).join(", ") + ".");
  if (R.yaCargados.length) av.push("En " + R.yaCargados.map(geaYmCorto).join(", ") + " la torre también se cargó en Otros gastos del mes: ya se les descontó a los dueños. Revisar.");
  if (av.length) o.parrafo("! " + av.join(" "), 7.4, o.OCRE);
  var duo = R.socios.slice().sort(function (a, b) { return R.deuda[b] - R.deuda[a]; });
  o.tabla([{ t: "Dueño", w: 50, al: "l" }, { t: "Le tocaba", w: 40 }, { t: "Ya puso (su parte del cheque)", w: 52 }, { t: "Debe", w: 40 }],
    duo.map(function (k) { return { c: [geaNombre(k), M(R.tot / R.n), M(R.pago[k] || 0), M(R.deuda[k])] }; })
      .concat([{ c: ["Total", M(R.tot), M(R.tot - R.totAjenos - R.caja), M(R.totDeuda)], b: true, linea: true }]), 40);
  o.tabla([{ t: "A quién se le devuelve", w: 70, al: "l" }, { t: "Puso de la torre", w: 40 }, { t: "% del total", w: 28 }],
    R.ajenos.map(function (k) { return { c: [geaNombre(k), M(R.pago[k]), (R.pago[k] / R.totDeuda * 100).toFixed(1) + "%"] }; })
      .concat([{ c: ["Total no dueños", M(R.totAjenos), (R.totAjenos / R.totDeuda * 100).toFixed(1) + "%"], b: true },
        { c: ["Caja CEOT (4%)", M(R.caja), (R.caja / R.totDeuda * 100).toFixed(1) + "%"] },
        { c: ["Total a devolver", M(R.totDeuda), "100%"], b: true, linea: true }]), 70);
  o.tabla([{ t: "Liquidación", w: 30, al: "l" }, { t: "Descontado", w: 32 }, { t: "Pusieron los dueños", w: 36 }, { t: "Pusieron los no dueños", w: 38 }, { t: "Caja CEOT (4%)", w: 30 }, { t: "% no dueños", w: 24 }],
    R.filas.map(function (f) { return { c: [geaYmCorto(f.ym) + (f.estimado ? " (est.)" : ""), M(f.X), M(f.duenos), M(f.ajenos), M(f.caja), Math.round(f.ajenos / f.X * 100) + "%"] }; })
      .concat([{ c: ["Total", M(R.tot), M(R.tot - R.totAjenos - R.caja), M(R.totAjenos), M(R.caja), Math.round(R.totAjenos / R.tot * 100) + "%"], b: true, linea: true }]), 60);
  o.parrafo("No resta lo que los no dueños les pagan a los dueños en gastos de equipo (GAS. EQUIPO): eso es el uso del equipo, no su compra.", 7);
}
