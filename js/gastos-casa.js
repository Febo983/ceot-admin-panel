// ═══════════════════════════════════════════════════════════════════
// gastos-casa.js — Módulo "Gastos Casa" · obra 14 de Julio 2067.
//
//   Dos tablas separadas, igual que en el Sheet:
//   1) APORTES DE CAPITAL — un renglón por profesional con Primer/Segundo/
//      Tercer aporte + Total, editable, espejo de la grilla "APORTES PARA
//      14 DE JULIO 2067" del Sheet. No se mezcla con el saldo del fondo.
//   2) LIBRO DE MOVIMIENTOS — el historial de gastos (+ inyecciones de
//      capital, a título informativo) importado del Sheet, para los
//      gráficos por rubro y para seguir cargando gastos nuevos con
//      autocompletado de proveedor/rubro/alias-CBU.
//
//   El "Saldo del fondo" se recalcula de cero, fila por fila, a partir de la
//   columna Importe del libro (gasto resta, aporte suma) — NO se copia de la
//   columna "Saldo Actual" del Sheet, que tiene correcciones manuales del
//   contador sin cargar como fila (jamás cierra sola). Arranca en
//   GC_APERTURA = $76.800.000, la plata con la que se fondeó la obra antes
//   del primer gasto (= la columna PRIMER APORTE de los 10 socios, ver
//   GC_APORTES_SEED — cierra exacto con el primer "Saldo Actual" del Sheet:
//   76.800.000 − 5.837.260 = 70.962.740). Cada fila guarda además el
//   "Saldo Actual" que tenía en el Sheet (sSheet), sólo de referencia, para
//   poder comparar visualmente dónde arrancó a desviarse la planilla.
//
//   Persistencia: localStorage (ceot_gastos_casa / ceot_gastos_casa_aportes /
//   ceot_gastos_casa_cfg) + syncPush/syncPull, igual que el resto de los
//   módulos editables. El Sheet queda de respaldo, no se toca desde acá.
//   Datos bajados del Google Sheet "liquidaciones CEOT actualizado"
//   (pestaña APORTES 14 DE JULIO 2067, gid 818194589) vía gviz el 2026-09-04.
// ═══════════════════════════════════════════════════════════════════

var GC_K         = "ceot_gastos_casa";           // [] movimientos del libro
var GC_K_APORTES = "ceot_gastos_casa_aportes";   // [] aportes de capital por profesional
var GC_K_CFG     = "ceot_gastos_casa_cfg";       // legado — sólo se limpia (ver gcResetSeed), ya no se lee ni se sincroniza
var _gcPulled = false;
var _gcCharts = {};
var _gcFiltroRubro = "";
var _gcFiltroTxt = "";

// ── Saldo real de "Casa 2067" — leído en vivo de la planilla, no recalculado ──
// Marcelo mantiene a mano, al final de la pestaña "Gastos CASA 14 de julio
// 2067" del Sheet, una fila "Total" (antes "Saldo al día de hoy") con el
// total real vigente en la columna Importe. Desde diciembre 2026 esa columna
// es la G: la F pasó a ser "5 TO APORTE" de la grilla de arriba. Ese valor puede incluir gastos/aportes
// que todavía no se cargaron como movimiento en el panel (`gcCalcular()`,
// que solo suma lo que está en el libro local) — por eso NO se recalcula acá,
// se trae tal cual está en la planilla. Mismo mecanismo gviz JSONP que ya usa
// gastos-obra.js (gpFetch) y sueldo-b.js, sin backend nuevo.
var GC2067_SHEET_ID = "1NjHxZTUy3hVinrhR09Cq22gjcMiHQuSG8P4sSIPJa98";
var GC2067_GID = "818194589";
var GC2067_COL_IMPORTE = 6; // columna G
var _gc2067CbSeq = 0;
// Fila del saldo: la última con importe y sin fecha ni concepto (o rotulada
// "saldo"). Así, un gasto cargado debajo no se muestra como si fuera el saldo.
// No se busca el rótulo "Total" de la columna E: gviz devuelve null los textos
// de una columna mayormente numérica.
function gc2067SaldoDeFilas(rows) {
  var val = function (c, i) { return c[i] && c[i].v != null ? c[i].v : ""; };
  for (var i = rows.length - 1; i >= 0; i--) {
    var c = (rows[i] && rows[i].c) || [], v = val(c, GC2067_COL_IMPORTE);
    if (v === "") continue;
    var rotulo = String(val(c, 0)) + String(val(c, 1));
    if (rotulo.trim() && !/saldo/i.test(rotulo)) continue;
    var n = typeof v === "number" ? v : gcNum(v);
    if (!isNaN(n)) return n;
  }
  return null;
}
// ── Traspaso de la obra al panel (pedido de Marcelo, 22/12/2026) ─────
// Hasta el traspaso, el saldo "real" de Casa 2067 se leía de la fila Total de
// la planilla y el libro se completaba con "Traer del Sheet". Desde el
// traspaso (gcTraspaso) la obra se lleva SOLO en el panel: el saldo sale del
// libro (gcCalcular) y la planilla queda como archivo, sin tocarla.
// GC_K_TRASPASO = {fecha, saldoSheet, saldoPanel, ajuste} (sincronizado).
var GC_K_TRASPASO = "ceot_gastos_casa_traspaso";
function gcTraspasoLeer() {
  try { var v = JSON.parse(localStorage.getItem(GC_K_TRASPASO) || "null"); return v && v.fecha ? v : null; } catch (e) { return null; }
}
// Saldo de Casa 2067 para el resto del panel: del libro si ya se pasó la obra
// al panel; si no, de la planilla como siempre. Antes de decidir trae del
// servidor la marca de traspaso y el libro (por si es otra PC), con un tope
// de 5 s para no colgarse si no hay sesión.
function gc2067Saldo(cb) {
  var listo = false;
  var decidir = function () {
    if (listo) return; listo = true;
    if (gcTraspasoLeer()) cb(gcCalcular().saldo, null, "panel");
    else gc2067FetchSaldo(function (v, err) { cb(v, err, "sheet"); });
  };
  if (typeof syncPull !== "function") return decidir();
  setTimeout(decidir, 5000);
  syncPull(GC_K_TRASPASO, null, null, function () {
    if (!gcTraspasoLeer()) return decidir();
    syncPull(GC_K, null, null, decidir);
  });
}
function gc2067FetchSaldo(cb) {
  var cbName = "__gc2067Cb" + (_gc2067CbSeq++);
  var done = false;
  var limpiar = function () {
    window[cbName] = function () {};
    var s = document.getElementById(cbName); if (s) s.remove();
  };
  var to = setTimeout(function () { if (!done) { done = true; limpiar(); cb(null, "timeout"); } }, 15000);
  window[cbName] = function (resp) {
    if (done) return;
    done = true; clearTimeout(to); limpiar();
    try {
      var rows = (resp && resp.table && resp.table.rows) || [];
      cb(gc2067SaldoDeFilas(rows));
    } catch (e) { cb(null, e.message); }
  };
  var script = document.createElement("script");
  script.id = cbName;
  script.onerror = function () { if (!done) { done = true; clearTimeout(to); limpiar(); cb(null, "error de red"); } };
  script.src = "https://docs.google.com/spreadsheets/d/" + GC2067_SHEET_ID +
    "/gviz/tq?gid=" + GC2067_GID + "&headers=0&tqx=out:json;responseHandler:" + cbName;
  document.head.appendChild(script);
}

// Saldo con el que arranca el fondo: la columna PRIMER APORTE de los 10
// socios (todos menos Garmendia), transferida antes del primer gasto del
// libro (16/03/2026).
var GC_APERTURA = 76800000;
var GC_APERTURA_FECHA = "2026-03-01";
// Último "Saldo Actual" que declaraba el Sheet (fila del 03/09/2026) — sólo
// como referencia para el cartel de abajo, ya no se usa para calcular nada.
var GC_SALDO_SHEET_FINAL = 35515331;
// 02/12/2026: 1450, no 1455 — es el que da el TOTAL del Sheet (12.680 × 1450 = 18.386.000;
// 18.386.000 + 3.740.000 + 4.599.000 = 26.725.000) y el que usa el resumen de Préstamos Casa.
var GC_TC_USD = 1450; // tipo de cambio usado para valuar el aporte en USD de Garmendia

// ── Rubros (orden fijo + color para torta/barras) ──────────────────
var GC_RUBROS = [
  "Mano de obra / albañilería", "Plomería", "Sanitarios / grifería / gas",
  "Cerámicos / pegamento", "Zinguería", "Techista", "Membrana / impermeabilización",
  "Herrería / hierros / acero", "Electricidad", "Aire acondicionado",
  "Durlock / placas", "Yesería", "Pintura", "Maderas", "Aberturas", "Alarma",
  "Jardinería", "Volquetes / contenedores", "Fletes", "Honorarios ingeniero",
  "Honorarios arquitecta", "Cableado Constitución 4901", "Otros"
];
var GC_RUBRO_COLOR = {
  "Mano de obra / albañilería": "#8c5a2b", "Plomería": "#2f7ea8",
  "Sanitarios / grifería / gas": "#4aa3b8", "Cerámicos / pegamento": "#c9933a",
  "Zinguería": "#7a8b99", "Techista": "#a0522d", "Membrana / impermeabilización": "#6b4f3a",
  "Herrería / hierros / acero": "#5c6b73", "Electricidad": "#d4a017",
  "Aire acondicionado": "#5b9aa0", "Durlock / placas": "#b0a58f", "Yesería": "#cfc3a8",
  "Pintura": "#b1483f", "Maderas": "#9c6b3f", "Aberturas": "#7d6b53", "Alarma": "#8a6d9c",
  "Jardinería": "#5a8f3d", "Volquetes / contenedores": "#8f7b5a", "Fletes": "#a98d5f",
  "Honorarios ingeniero": "#4f7f7a", "Honorarios arquitecta": "#4f6f8f",
  "Cableado Constitución 4901": "#6b6a5a", "Otros": "#9a8c78", "Aporte de capital": "#1f3a2e"
};

// ═══════ APORTES DE CAPITAL — espejo de la grilla "APORTES PARA 14 DE JULIO 2067" ═══════
// primer/segundo/tercer/cuarto/quinto en pesos (segundoCpsm = el 2º aporte se financió con un préstamo CPSM, ver PRESTAMOS_CASA en datos.js); Garmendia tiene primerUsd (dólares) en vez de primer.
// total NO se deriva solo — se toma tal cual la columna TOTAL del Sheet (a veces no
// cierra con la suma de las 3 columnas, ej. Deganutti $39.865.431 vs 10+20+10=40M;
// Trivellini $30.000.000 vs 10+20+5=35M) — el Sheet manda, se puede editar acá.
var GC_APORTES_SEED = [
  { k: "BRUNI",        n: "Bruni, Maximiliano E.",   primer: 10000000, segundo: 20000000, segundoCpsm: true,  tercer: 0,       cuarto: 0,        quinto: 0, total: 30000000 },
  { k: "CORELICH",     n: "Corelich, Daniel O.",     primer: 10000000, segundo: 20000000, segundoCpsm: true,  tercer: 5000000, cuarto: 2000000,  quinto: 0, total: 37000000 },
  { k: "DE LA COLINA", n: "De la Colina, Juan P.",   primer: 5000000,  segundo: 0,        segundoCpsm: false, tercer: 2000000, cuarto: 3000000,  quinto: 0, total: 10000000 },
  { k: "DEGANUTTI",    n: "Deganutti, Cristian G.",  primer: 10000000, segundo: 20000000, segundoCpsm: true,  tercer: 10000000, cuarto: 10034358, quinto: 0, total: 50034358 },
  { k: "LABAYEN",      n: "Labayen, Daniel G.",      primer: 10000000, segundo: 20000000, segundoCpsm: true,  tercer: 6000000, cuarto: 0,        quinto: 0, total: 36000000 },
  { k: "LEON",         n: "León, Joaquín E.",        primer: 5000000,  segundo: 15000000, segundoCpsm: true,  tercer: 0,       cuarto: 0,        quinto: 0, total: 20000000 },
  { k: "MAZZOLA",      n: "Mazzola, Maximiliano T.", primer: 5000000,  segundo: 18000000, segundoCpsm: true,  tercer: 0,       cuarto: 0,        quinto: 0, total: 23000000 },
  { k: "PERLASCO",     n: "Perlasco, Camilo N.",     primer: 6800000,  segundo: 0,        segundoCpsm: false, tercer: 0,       cuarto: 0,        quinto: 0, total: 6800000 },
  { k: "SOULE",        n: "Soule, Iván",             primer: 5000000,  segundo: 0,        segundoCpsm: false, tercer: 0,       cuarto: 0,        quinto: 0, total: 5000000 },
  { k: "TRIVELLINI",   n: "Trivellini, Amilcar",     primer: 10000000, segundo: 20000000, segundoCpsm: true,  tercer: 5000000, cuarto: 2000000,  quinto: 0, total: 37000000 },
  { k: "GARMENDIA",    n: "Garmendia, Valeria",      primerUsd: 12680, segundo: 3740000,  segundoCpsm: false, tercer: 4599000, cuarto: 0,        quinto: 0, total: 26725000 }
];

// ── Diccionario de autocompletado ─────────────────────────────────
// Base: la agenda de proveedores de la obra (OBRA_AGENDA_SEED, mismo 14 de
// Julio 2067) — trae rubro, alias y CBU ya cargados. Si ese seed no está,
// el módulo igual funciona, sólo sin sugerencias.
function gcDiccionario() {
  var base = (typeof OBRA_AGENDA_SEED !== "undefined" ? OBRA_AGENDA_SEED : []).map(function (s) {
    return { term: s.n, rubro: s.r || "Otros", metodo: "Transferencia", destino: s.d || s.a || "", cuit: s.c || "" };
  });
  base.push({ term: "inyeccion de capital", rubro: "Aporte de capital", metodo: "Transferencia", destino: "", cuit: "" });
  base.push({ term: "aporte capital", rubro: "Aporte de capital", metodo: "Transferencia", destino: "", cuit: "" });
  // Lo ya cargado en el propio libro (aprende de lo que fuiste tipeando).
  gcLeer().forEach(function (m) {
    if (m.c && !base.some(function (b) { return gcNorm(b.term) === gcNorm(m.c); })) {
      base.push({ term: m.c, rubro: m.rubro || "Otros", metodo: m.m || "Transferencia", destino: m.d || "", cuit: m.cuit || "" });
    }
  });
  return base;
}
function gcAutocompletar(concepto) {
  var t = gcNorm(concepto);
  if (!t) return null;
  var best = null, bestLen = 0;
  gcDiccionario().forEach(function (e) {
    var n = gcNorm(e.term);
    if (!n) return;
    var hit = (t.indexOf(n) !== -1 || n.indexOf(t) !== -1);
    if (hit && n.length > bestLen) { best = e; bestLen = n.length; }
  });
  return best;
}

// Agenda desplegable de proveedores de la obra (Proveedor · Alias/CBU, sin
// método) — reusa OBRA_AGENDA_SEED. La usa tanto "Gastos Casa" (para tener el
// alias/CBU a mano al cargar un movimiento) como la tarjeta "Licencia
// Marcelo" en Licencias (Honorarios) — para que quien lo reemplace sepa
// pagarle a los proveedores de la casa mientras él no está.
function gcAgendaProveedoresHtml() {
  var base = (typeof OBRA_AGENDA_SEED !== "undefined" ? OBRA_AGENDA_SEED : []);
  var filas = base.slice().sort(function (x, y) { return x.n.localeCompare(y.n, "es"); }).map(function (p) {
    var alias = p.a || "", cbu = p.d || "", val;
    if (alias && cbu && gcNorm(alias) !== gcNorm(cbu)) val = alias + " · CBU " + cbu;
    else val = alias || cbu || "—";
    return '<tr><td>' + gcEsc(p.n) + '</td><td style="font-family:monospace;font-size:.78rem">' + gcEsc(val) + '</td></tr>';
  }).join("");
  return '<details style="margin-top:20px">' +
      '<summary style="cursor:pointer;font-size:.8rem;font-weight:700;color:rgba(32,36,31,.65)">📇 Agenda de proveedores — Casa 14 de Julio 2067 (' + base.length + ')</summary>' +
      '<div style="font-size:.68rem;color:rgba(32,36,31,.45);margin:6px 0">Alias o CBU de cada proveedor de la obra, para transferir sin buscar en el chat.</div>' +
      '<div class="adm-table-wrap" style="margin-top:6px"><table class="adm-table"><thead><tr><th>Proveedor</th><th>Alias / CBU</th></tr></thead><tbody>' + filas + '</tbody></table></div>' +
    '</details>';
}

// ═══════ LIBRO DE MOVIMIENTOS — historial real bajado del Sheet ════
// f=fecha ISO · c=concepto · m=método · d=alias/CBU · fac=factura · imp=importe
// sSheet="Saldo Actual" que tenía esa fila en la planilla (solo de referencia,
// no se usa para calcular) · tipo="gasto"|"aporte" (aporte = inyección de
// capital histórica, informativo — el detalle real por profesional está en
// GC_APORTES_SEED de arriba). Rubro clasificado por palabras clave.
var GC_SEED = [
  { f: "2026-03-16", c: "GM Sanitarios Srl", m: "Transferencia", d: "0170235620000000471286", fac: "A0004-00020099", imp: 5837260, sSheet: 70962740, tipo: "gasto", rubro: "Sanitarios / grifería / gas" },
  { f: "2026-03-19", c: "Mano de obra Plomeria", m: "Transferencia", d: "Sur.idea.bozal", fac: "FC0001-000183", imp: 4230000, sSheet: 66732740, tipo: "gasto", rubro: "Plomería" },
  { f: "2026-03-25", c: "Lopez lucas (Jardineria)", m: "Transferencia", d: "Jardineria.sosa17", fac: "", imp: 545000, sSheet: 66187740, tipo: "gasto", rubro: "Jardinería" },
  { f: "2026-03-26", c: "March Ceram", m: "Transferencia", d: "CERAMICO.PEGAMENTO", fac: "", imp: 123470.67, sSheet: 66064269.33, tipo: "gasto", rubro: "Cerámicos / pegamento" },
  { f: "2026-03-27", c: "Bertello Luis", m: "Transferencia", d: "aforo.aleta.edad", fac: "", imp: 85000, sSheet: 65979269.33, tipo: "gasto", rubro: "Volquetes / contenedores" },
  { f: "2026-04-07", c: "Mano de obra Plomeria", m: "Transferencia", d: "lucas.273.ajeno.mp", fac: "FC0001-000184", imp: 3000000, sSheet: 62979269.33, tipo: "gasto", rubro: "Plomería" },
  { f: "2026-04-14", c: "Raptor Monocomando Bañera C/T CROMO HIDROMET", m: "Transferencia", d: "0110350020035000580450", fac: "FC A 0022-00019347", imp: 137175.57, sSheet: 62842093.33, tipo: "gasto", rubro: "Sanitarios / grifería / gas" },
  { f: "2026-04-14", c: "Honorarios Ingeniero", m: "Transferencia", d: "pedropronzati.mp", fac: "", imp: 300000, sSheet: 62542093.33, tipo: "gasto", rubro: "Honorarios ingeniero" },
  { f: "2026-04-17", c: "Instalacion Alarma", m: "Transferencia", d: "2850684130094215735601", fac: "", imp: 776462.61, sSheet: 61765630.72, tipo: "gasto", rubro: "Alarma" },
  { f: "2026-04-22", c: "Honorarios Plomeria", m: "Transferencia", d: "Sur.idea.bozal", fac: "", imp: 3000000, sSheet: 58279679.74, tipo: "gasto", rubro: "Plomería" },
  { f: "2026-04-27", c: "Honorarios Herrero", m: "Transferencia", d: "walter.annese75", fac: "", imp: 840000, sSheet: 51057999.74, tipo: "gasto", rubro: "Herrería / hierros / acero" },
  { f: "2026-04-27", c: "Materiales aire acondicionado", m: "Transferencia", d: "jony.aire", fac: "", imp: 416675, sSheet: 50641324.74, tipo: "gasto", rubro: "Aire acondicionado" },
  { f: "2026-04-27", c: "GM SANITARIOS SRL GM SANITARIOS", m: "Transferencia", d: "CC $ 0235-004712/8", fac: "", imp: 530925, sSheet: 50110399.74, tipo: "gasto", rubro: "Sanitarios / grifería / gas" },
  { f: "2026-04-30", c: "honorarios Aire acondicionado", m: "Transferencia", d: "jony.aire", fac: "", imp: 450000, sSheet: 57829679.74, tipo: "gasto", rubro: "Aire acondicionado" },
  { f: "2026-04-30", c: "Inyección de capital · Dra. Garmendia (Aberturas ANAYA 50%, no entra al fondo)", m: "Transferencia", d: "", fac: "", imp: 12680, mon: "USD", sSheet: null, tipo: "aporte", socio: "GARMENDIA", rubro: "Aporte de capital" },
  { f: "2026-04-30", c: "Aberturas ANAYA (20%)", m: "Transferencia", d: "0150865702000100676406", fac: "", imp: 5931680, sSheet: 51897999.74, tipo: "gasto", rubro: "Aberturas" },
  { f: "2026-06-02", c: "Toletum", m: "Transferencia", d: "0140466501619005138383", fac: "", imp: 2478536.99, sSheet: 37016840.38, tipo: "gasto", rubro: "Zinguería" },
  { f: "2026-06-02", c: "Alejandro Ruben Silva", m: "Transferencia", d: "0150524501000132432556", fac: "", imp: 1575000, sSheet: 35441840.38, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-06-04", c: "Daniel Gomez", m: "Transferencia", d: "0000003100024631570262", fac: "", imp: 600000, sSheet: 34841840.38, tipo: "gasto", rubro: "Durlock / placas" },
  { f: "2026-06-04", c: "Alejandro Ruben silva", m: "Transferencia", d: "ARPA.TANQUE.MAMA", fac: "", imp: 3025000, sSheet: 31816840.38, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-06-04", c: "Julio Diaz", m: "Transferencia", d: "sprinter99", fac: "", imp: 40000, sSheet: 31776840.38, tipo: "gasto", rubro: "Fletes" },
  { f: "2026-06-04", c: "MARCH CERAM SA", m: "Transferencia", d: "CERAMICO.PEGAMENTO", fac: "", imp: 751803.02, sSheet: 31025037.36, tipo: "gasto", rubro: "Cerámicos / pegamento" },
  { f: "2026-06-04", c: "PLASTIGAS", m: "Transferencia", d: "0140401601618900587649", fac: "", imp: 572551.63, sSheet: 30452485.73, tipo: "gasto", rubro: "Sanitarios / grifería / gas" },
  { f: "2026-06-04", c: "SERVISTEEL MAR DEL PLATA SRL", m: "Transferencia", d: "0720459720000000044604", fac: "", imp: 1571898.2, sSheet: 28880587.53, tipo: "gasto", rubro: "Herrería / hierros / acero" },
  { f: "2026-06-05", c: "Electricista", m: "Transferencia", d: "alejandro.1364", fac: "", imp: 1000000, sSheet: 27880587.53, tipo: "gasto", rubro: "Electricidad" },
  { f: "2026-06-09", c: "Plomeria honorarios", m: "Transferencia", d: "Jmg.flia", fac: "", imp: 1000000, sSheet: 26880587.53, tipo: "gasto", rubro: "Plomería" },
  { f: "2026-06-11", c: "Alejandro Ruben silva", m: "Transferencia", d: "ARPA.TANQUE.MAMA", fac: "", imp: 3025000, sSheet: 23855587.53, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-06-17", c: "MARCH CERAM SA", m: "Transferencia", d: "CERAMICO.PEGAMENTO", fac: "", imp: 1048597.11, sSheet: 22806990.42, tipo: "gasto", rubro: "Cerámicos / pegamento" },
  { f: "2026-06-17", c: "ASERRADERO JESKE SRL", m: "Transferencia", d: "0720212620000000481140", fac: "", imp: 196200, sSheet: 22610790.42, tipo: "gasto", rubro: "Maderas" },
  { f: "2026-06-17", c: "Julio Diaz", m: "Transferencia", d: "sprinter99", fac: "", imp: 40000, sSheet: 22570790.42, tipo: "gasto", rubro: "Fletes" },
  { f: "2026-06-17", c: "Bertello Luis (1 contenedor)", m: "Transferencia", d: "Aforo aleta.edad", fac: "", imp: 90000, sSheet: 22480790.42, tipo: "gasto", rubro: "Volquetes / contenedores" },
  { f: "2026-06-18", c: "TERMO ATLANTICA S A", m: "Transferencia", d: "0070166820000001810451", fac: "", imp: 15880161, sSheet: 6600629.42, tipo: "gasto", rubro: "Sanitarios / grifería / gas" },
  { f: "2026-06-18", c: "Alejandro Ruben silva", m: "Transferencia", d: "ARPA.TANQUE.MAMA", fac: "", imp: 3025000, sSheet: 3575629.42, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-06-23", c: "Federico Javier López", m: "transferencia", d: "EstiLop", fac: "", imp: 240000, sSheet: 3335629.42, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-06-23", c: "Bertello Luis", m: "transferencia", d: "Aforo aleta.edad", fac: "", imp: 90000, sSheet: 3245629.42, tipo: "gasto", rubro: "Volquetes / contenedores" },
  { f: "2026-06-25", c: "Alejandro Ruben silva", m: "Transferencia", d: "ARPA.TANQUE.MAMA", fac: "", imp: 3025000, sSheet: 220629.42, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-06-26", c: "Alejandro Ruben silva", m: "Transferencia", d: "ARPA.TANQUE.MAMA", fac: "Diferencia no abonada el 25", imp: 605000, sSheet: -384370.58, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-06-26", c: "Electricista", m: "Transferencia", d: "alejandro.1364", fac: "", imp: 1000000, sSheet: -1384370.58, tipo: "gasto", rubro: "Electricidad" },
  { f: "2026-06-29", c: "Inyección de capital · Dr. Deganutti", m: "Transferencia", d: "", fac: "", imp: 10000000, sSheet: 8616000, tipo: "aporte", socio: "DEGANUTTI", rubro: "Aporte de capital" },
  { f: "2026-07-02", c: "Alejandro Ruben silva", m: "Transferencia", d: "ARPA.TANQUE.MAMA", fac: "", imp: 4840000, sSheet: 3776000, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-07-06", c: "Aporte · Dra. Garmendia (restan $3.170.000)", m: "transferencia", d: "", fac: "", imp: 1000000, sSheet: 4170000, tipo: "aporte", socio: "GARMENDIA", rubro: "Aporte de capital" },
  { f: "2026-07-08", c: "Alejandro Ruben silva", m: "Transferencia", d: "ARPA.TANQUE.MAMA", fac: "", imp: 4840000, sSheet: -670000, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-07-08", c: "Inyección de capital · Dr. Corelich", m: "Transferencia", d: "", fac: "", imp: 19900000, sSheet: 19230000, tipo: "aporte", socio: "CORELICH", rubro: "Aporte de capital" },
  { f: "2026-07-13", c: "Bertello Luis", m: "transferencia", d: "Aforo aleta.edad", fac: "", imp: 270000, sSheet: 18960000, tipo: "gasto", rubro: "Volquetes / contenedores" },
  { f: "2026-07-15", c: "Alejandro Ruben silva", m: "transferencia", d: "ARPA.TANQUE.MAMA", fac: "", imp: 4840000, sSheet: 13850000, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-07-15", c: "Bertello Luis", m: "transferencia", d: "Aforo aleta.edad", fac: "", imp: 90000, sSheet: 13760000, tipo: "gasto", rubro: "Volquetes / contenedores" },
  { f: "2026-07-15", c: "Héctor Marcelo frías", m: "transferencia", d: "Bolsa.china.blonda", fac: "", imp: 3000000, sSheet: 10760000, tipo: "gasto", rubro: "Techista" },
  { f: "2026-07-16", c: "Inyección de capital · Dr. Bruni", m: "transferencia", d: "", fac: "", imp: 19369272.94, sSheet: 29369272.94, tipo: "aporte", socio: "BRUNI", rubro: "Aporte de capital" },
  { f: "2026-07-16", c: "Inyección de capital · Dr. Deganutti", m: "transferencia", d: "", fac: "", imp: 10000000, sSheet: 39000000, tipo: "aporte", socio: "DEGANUTTI", rubro: "Aporte de capital" },
  { f: "2026-07-17", c: "Inyección de capital · Dr. Labayen", m: "transferencia", d: "", fac: "", imp: 20000000, sSheet: 59000000, tipo: "aporte", socio: "LABAYEN", rubro: "Aporte de capital" },
  { f: "2026-07-23", c: "Constitucion 4901", m: "transferencia", d: "30718517733", fac: "", imp: 1790261.35, sSheet: 57209738.65, tipo: "gasto", rubro: "Cableado Constitución 4901" },
  { f: "2026-07-23", c: "Alejandro Ruben silva", m: "transferencia", d: "ARPA.TANQUE.MAMA", fac: "", imp: 7260000, sSheet: 49949738.65, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-07-23", c: "Silva Franco", m: "transferencia", d: "20388319705", fac: "", imp: 142600, sSheet: 49807138.65, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-07-24", c: "Bertello Luis", m: "transferencia", d: "Aforo aleta.edad", fac: "", imp: 90000, sSheet: 49717138.65, tipo: "gasto", rubro: "Volquetes / contenedores" },
  { f: "2026-07-24", c: "honorarios Aire acondicionado", m: "Transferencia", d: "jony.aire", fac: "", imp: 1000000, sSheet: 48717138.65, tipo: "gasto", rubro: "Aire acondicionado" },
  { f: "2026-07-24", c: "Aporte capital · Dra. Garmendia", m: "Transferencia", d: "", fac: "", imp: 1000000, sSheet: 49717138.65, tipo: "aporte", socio: "GARMENDIA", rubro: "Aporte de capital" },
  { f: "2026-07-29", c: "MARCH CERAM SA", m: "Transferencia", d: "CERAMICO.PEGAMENTO", fac: "", imp: 702155.27, sSheet: 49014983.38, tipo: "gasto", rubro: "Cerámicos / pegamento" },
  { f: "2026-07-29", c: "Alejandro Ruben silva", m: "transferencia", d: "ARPA.TANQUE.MAMA", fac: "", imp: 7260000, sSheet: 41754983.38, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-07-29", c: "Hierros FAULE", m: "transferencia", d: "Cobre.Banana.Grano", fac: "", imp: 1825137.79, sSheet: 39929845.59, tipo: "gasto", rubro: "Herrería / hierros / acero" },
  { f: "2026-07-30", c: "Marcos Cristobal Asensio (yesos)", m: "transferencia", d: "marcos.yeso.mp", fac: "", imp: 400000, sSheet: 39529845.59, tipo: "gasto", rubro: "Yesería" },
  { f: "2026-07-30", c: "MARCH CERAM SA", m: "Transferencia", d: "CERAMICO.PEGAMENTO", fac: "", imp: 111240.67, sSheet: 39418604.92, tipo: "gasto", rubro: "Cerámicos / pegamento" },
  { f: "2026-08-04", c: "cableado constitución 4901", m: "transferencia", d: "CC $ 0094-351474/7", fac: "", imp: 2100000, sSheet: 37318604.92, tipo: "gasto", rubro: "Cableado Constitución 4901" },
  { f: "2026-08-04", c: "MARCH CERAM SA", m: "Transferencia", d: "CERAMICO.PEGAMENTO", fac: "", imp: 106544.87, sSheet: 37212060.05, tipo: "gasto", rubro: "Cerámicos / pegamento" },
  { f: "2026-08-04", c: "materiales tech sider group", m: "Transferencia", d: "0070122420000005950717", fac: "", imp: 2714717, sSheet: 34497343.05, tipo: "gasto", rubro: "Herrería / hierros / acero" },
  { f: "2026-08-04", c: "Alejandro Ruben silva", m: "transferencia", d: "ARPA.TANQUE.MAMA", fac: "", imp: 6050000, sSheet: 28447343.05, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-08-04", c: "GH construcciones", m: "transferencia", d: "0720067020000001013522", fac: "", imp: 165294.47, sSheet: 28282045.58, tipo: "gasto", rubro: "Herrería / hierros / acero" },
  { f: "2026-08-04", c: "zingueria  Toletum srl", m: "transferencia", d: "0140466501619005138383", fac: "", imp: 858631, sSheet: 27423414.58, tipo: "gasto", rubro: "Zinguería" },
  { f: "2026-08-04", c: "Pérez Rivera  maderas", m: "transferencia", d: "0070084920000030433140", fac: "", imp: 282400, sSheet: 27141014.58, tipo: "gasto", rubro: "Maderas" },
  { f: "2026-08-05", c: "Electricista", m: "transferencia", d: "SICMAGALICIA", fac: "", imp: 2420000, sSheet: 24721014.58, tipo: "gasto", rubro: "Electricidad" },
  { f: "2026-08-11", c: "Toletum (zingueria)", m: "transferencia", d: "0140466501619005138383", fac: "", imp: 133670, sSheet: 24587344.58, tipo: "gasto", rubro: "Zinguería" },
  { f: "2026-08-11", c: "Bertello Luis ( contenedor)", m: "transferencia", d: "Aforo aleta.edad", fac: "", imp: 90000, sSheet: 24497344.58, tipo: "gasto", rubro: "Volquetes / contenedores" },
  { f: "2026-08-11", c: "Marcos Asensio (yesero)", m: "transferencia", d: "0000003100064311104471", fac: "", imp: 700000, sSheet: 23797344.58, tipo: "gasto", rubro: "Yesería" },
  { f: "2026-08-11", c: "Nuevo Frio (repuestos)", m: "transferencia", d: "CC $ 090-412829/3", fac: "", imp: 245760, sSheet: 23551584.58, tipo: "gasto", rubro: "Sanitarios / grifería / gas" },
  { f: "2026-08-13", c: "Alejandro Ruben silva", m: "transferencia", d: "ARPA.TANQUE.MAMA", fac: "", imp: 4840000, sSheet: 18711574.58, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-08-13", c: "Electricista", m: "transferencia", d: "SICMAGALICIA", fac: "", imp: 1850000, sSheet: 16861574.58, tipo: "gasto", rubro: "Electricidad" },
  { f: "2026-08-13", c: "zingueria  Toletum srl", m: "transferencia", d: "0140466501619005138383", fac: "", imp: 133670, sSheet: 16727904.58, tipo: "gasto", rubro: "Zinguería" },
  { f: "2026-08-13", c: "Techista: HECTOR MARCELO,FRIAS", m: "transferencia", d: "0140323503420072541219", fac: "", imp: 3000000, sSheet: 13727904.58, tipo: "gasto", rubro: "Techista" },
  { f: "2026-08-19", c: "GM SANITARIOS SRL GM SANITARIOS", m: "Transferencia", d: "CC $ 0235-004712/8", fac: "", imp: 3013800, sSheet: 10714104.58, tipo: "gasto", rubro: "Sanitarios / grifería / gas" },
  { f: "2026-08-20", c: "Alejandro Ruben silva", m: "transferencia", d: "ARPA.TANQUE.MAMA", fac: "", imp: 4000000, sSheet: 6714104.58, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-08-20", c: "Durlero", m: "transferencia", d: "daniel.gomez.id", fac: "", imp: 500000, sSheet: 6214104.58, tipo: "gasto", rubro: "Durlock / placas" },
  { f: "2026-08-20", c: "Techista: HECTOR MARCELO,FRIAS", m: "transferencia", d: "0140323503420072541219", fac: "", imp: 2500000, sSheet: 3704104.58, tipo: "gasto", rubro: "Techista" },
  { f: "2026-08-21", c: "MARCH CERAM SA", m: "Transferencia", d: "CERAMICO.PEGAMENTO", fac: "", imp: 147238.67, sSheet: 3566865.91, tipo: "gasto", rubro: "Cerámicos / pegamento" },
  { f: "2026-08-25", c: "Aporte capital · Dra. Garmendia", m: "Transferencia", d: "", fac: "", imp: 2170400, sSheet: 4313381.48, tipo: "aporte", socio: "GARMENDIA", rubro: "Aporte de capital" },
  { f: "2026-08-25", c: "Aporte capital · Dr. Trivellini", m: "Transferencia", d: "", fac: "", imp: 19865431, sSheet: 24178812.48, tipo: "aporte", socio: "TRIVELLINI", rubro: "Aporte de capital" },
  { f: "2026-08-27", c: "Marcos Cristobal Asensio (yesero)", m: "transferencia", d: "0000003100064311104471", fac: "", imp: 500000, sSheet: 23678812, tipo: "gasto", rubro: "Yesería" },
  { f: "2026-08-27", c: "MARCOS DANIEL,AGUIRRE (membrana)", m: "transferencia", d: "0140442903610552049689", fac: "", imp: 300000, sSheet: 23378812, tipo: "gasto", rubro: "Membrana / impermeabilización" },
  { f: "2026-08-27", c: "Pablo Daniel Gomez", m: "transferencia", d: "0000003100024631570262", fac: "", imp: 800000, sSheet: 22578812, tipo: "gasto", rubro: "Durlock / placas" },
  { f: "2026-08-27", c: "SILVA FRANCO EXEQUIEL", m: "transferencia", d: "0720459788000035986786", fac: "", imp: 1500000, sSheet: 21078812, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-08-27", c: "march", m: "Transferencia", d: "CERAMICO.PEGAMENTO", fac: "", imp: 363481.67, sSheet: 27715331, tipo: "gasto", rubro: "Cerámicos / pegamento" },
  { f: "2026-08-27", c: "Alejandro Ruben silva", m: "transferencia", d: "ARPA.TANQUE.MAMA", fac: "", imp: 2500000, sSheet: 18215331, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-09-02", c: "Inyección de capital · Labayen", m: "transferencia", d: "", fac: "", imp: 6000000, sSheet: 24215331, tipo: "aporte", socio: "LABAYEN", rubro: "Aporte de capital" },
  { f: "2026-09-02", c: "Inyección de capital · Corelich", m: "transferencia", d: "", fac: "", imp: 5000000, sSheet: 30515331, tipo: "aporte", socio: "CORELICH", rubro: "Aporte de capital" },
  { f: "2026-09-03", c: "Inyección de capital · Deganutti (de honorarios)", m: "transferencia", d: "", fac: "", imp: 10000000, sSheet: 34215331, tipo: "aporte", socio: "DEGANUTTI", rubro: "Aporte de capital" },
  { f: "2026-09-03", c: "Durlero", m: "transferencia", d: "daniel.gomez.id", fac: "", imp: 1500000, sSheet: 32715331, tipo: "gasto", rubro: "Durlock / placas" },
  { f: "2026-09-03", c: "Albañil Franco Silva", m: "transferencia", d: "construcciones.obras", fac: "", imp: 1500000, sSheet: 31215331, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-09-03", c: "Alejandro Ruben silva", m: "transferencia", d: "ARPA.TANQUE.MAMA", fac: "", imp: 2500000, sSheet: 28715331, tipo: "gasto", rubro: "Mano de obra / albañilería" },
  { f: "2026-09-03", c: "Electricista", m: "transferencia", d: "Alejandro.1364", fac: "", imp: 2000000, sSheet: 26715331, tipo: "gasto", rubro: "Electricidad" },
  { f: "2026-09-03", c: "Pintor", m: "transferencia", d: "Marcelo.parrado.04", fac: "", imp: 1200000, sSheet: 25515331, tipo: "gasto", rubro: "Pintura" },
  { f: "2026-09-03", c: "Inyección de capital · Trivellini", m: "transferencia", d: "", fac: "", imp: 5000000, sSheet: 35515331, tipo: "aporte", socio: "TRIVELLINI", rubro: "Aporte de capital" }
];

// ── helpers ───────────────────────────────────────────────────────
function gcUID() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function gcNorm(s) {
  return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, "").trim();
}
function gcEsc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function gcNum(s) {
  if (typeof s === "number") return isNaN(s) ? 0 : s;
  s = String(s == null ? "" : s).replace(/[^\d,.-]/g, "");
  if (s.indexOf(",") > -1 && s.indexOf(".") > -1) s = s.replace(/\./g, "").replace(",", ".");
  else if (s.indexOf(",") > -1) s = /,\d{1,2}$/.test(s) ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (s.indexOf(".") > -1 && !/\.\d{1,2}$/.test(s)) s = s.replace(/\./g, "");
  var n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}
function gcFmt(n) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 0 }).format(Math.round(n || 0));
}
function gcFmtPDF(n) { return "$ " + Math.round(n || 0).toLocaleString("es-AR"); }
function gcFechaAR(iso) {
  if (!iso || iso.indexOf("-") === -1) return iso || "";
  var p = iso.split("-");
  return p[2] + "/" + p[1] + "/" + p[0];
}

// ── libro de movimientos: leer/guardar ──────────────────────────────
function gcLeer() {
  // Sólo se confía en lo guardado si YA tiene el esquema nuevo (campo "hist" en
  // cada fila) — migra automáticamente cache/sync viejo de versiones
  // anteriores del módulo que no lo tenían.
  try {
    var v = JSON.parse(localStorage.getItem(GC_K));
    if (Array.isArray(v) && v.length && v.every(function (r) { return r && "hist" in r; })) return v;
  } catch (e) {}
  var seed = GC_SEED.map(function (r) {
    return {
      id: gcUID(), f: r.f, c: r.c, m: r.m || "Transferencia", d: r.d || "", fac: r.fac || "",
      imp: r.imp, mon: r.mon || "ARS", tipo: r.tipo || "gasto", socio: r.socio || "", rubro: r.rubro || "Otros",
      sSheet: (r.sSheet == null ? null : r.sSheet), hist: true
    };
  });
  gcGuardar(seed);
  return seed;
}
function gcGuardar(arr) {
  try { localStorage.setItem(GC_K, JSON.stringify(arr)); if (typeof syncPush === "function") syncPush(GC_K); } catch (e) {}
}

// ── aportes de capital: correcciones puntuales sobre lo ya guardado ──
// Lo guardado (localStorage + sync) manda sobre GC_APORTES_SEED, así que un
// cambio en el seed no llega solo. Cada corrección se aplica una única vez:
// sólo si la fila todavía tiene exactamente los valores viejos (si alguien ya
// lo editó a mano, no se toca). Devuelve true si cambió algo.
//  · 10/12/2026 — De la Colina aportó $3.000.000 más → 4º aporte 0 → 3.000.000,
//    total 7.000.000 → 10.000.000.
var GC_APORTES_CORRECCIONES = [
  { k: "DE LA COLINA", antes: { cuarto: 0, total: 7000000 }, despues: { cuarto: 3000000, total: 10000000 } }
];
function gcAportesCorregir(arr) {
  var cambio = false;
  GC_APORTES_CORRECCIONES.forEach(function (c) {
    arr.forEach(function (r) {
      if (r.k !== c.k) return;
      var coincide = Object.keys(c.antes).every(function (f) { return (Number(r[f]) || 0) === c.antes[f]; });
      if (!coincide) return;
      Object.keys(c.despues).forEach(function (f) { r[f] = c.despues[f]; });
      cambio = true;
    });
  });
  return cambio;
}

// ── aportes de capital: leer/guardar ────────────────────────────────
function gcAportesLeer() {
  try {
    var v = JSON.parse(localStorage.getItem(GC_K_APORTES));
    if (Array.isArray(v) && v.length && v.every(function (r) { return r && r.k && ("cuarto" in r); })) {
      if (gcAportesCorregir(v)) gcAportesGuardar(v);
      return v;
    }
  } catch (e) {}
  var seed = GC_APORTES_SEED.map(function (r) { return Object.assign({}, r); });
  gcAportesGuardar(seed);
  return seed;
}
function gcAportesGuardar(arr) {
  try { localStorage.setItem(GC_K_APORTES, JSON.stringify(arr)); if (typeof syncPush === "function") syncPush(GC_K_APORTES); } catch (e) {}
}

// ── cálculo del libro: rubros + saldo del fondo ─────────────────────
// Saldo recalculado de cero: arranca en GC_APERTURA ($76.800.000, constante
// fija — a propósito NO se guarda en localStorage/sync, así ningún cache
// viejo la puede pisar) y suma/resta el Importe de CADA fila en orden,
// aporte o gasto, histórico o nuevo, todo por igual. La única excepción es
// el aporte en USD de Garmendia: el propio Sheet lo anota "(no resta)"
// porque se pagó directo a un proveedor, nunca entró al fondo en pesos —
// no suma ni resta acá tampoco.
function gcCalcular() {
  var mov = gcLeer();
  var apertura = GC_APERTURA;
  var carry = apertura;
  var totGasto = 0;
  var porRubro = {};
  var filas = mov.map(function (m) {
    var imp = gcNum(m.imp);
    if (m.tipo === "gasto") {
      totGasto += imp;
      var rk = m.rubro || "Otros";
      porRubro[rk] = (porRubro[rk] || 0) + imp;
      carry -= imp;
    } else if (m.mon !== "USD") {
      carry += imp;
    }
    return { m: m, saldo: carry };
  });
  return {
    filas: filas, saldo: carry, apertura: apertura, totGasto: totGasto,
    porRubro: porRubro, n: mov.length
  };
}

// ── cálculo de aportes de capital ───────────────────────────────────
function gcCalcularAportes() {
  var filas = gcAportesLeer();
  var totPrimerArs = 0, totSegundo = 0, totTercer = 0, totCuarto = 0, totQuinto = 0, totCpsm = 0, totTotal = 0;
  filas.forEach(function (r) {
    if (r.primer) totPrimerArs += gcNum(r.primer);
    totSegundo += gcNum(r.segundo);
    totTercer += gcNum(r.tercer);
    totCuarto += gcNum(r.cuarto);
    totQuinto += gcNum(r.quinto);
    if (r.segundoCpsm) totCpsm += gcNum(r.segundo);
    totTotal += gcNum(r.total);
  });
  // Reparto del primer aporte de Garmendia (US$, valuado a GC_TC_USD) — pedido
  // de Marcelo, 02/12/2026: queda registrado tal cual en su fila, pero cuenta
  // como un ingreso a CEOT que se reparte en partes iguales entre los otros
  // 10 socios. A ella se le resta de su total y a cada uno de los demás se le
  // suma su parte. Se calcula acá (no se guarda), así el total editable del
  // Sheet no cambia; "Total con reparto" es el que vale por profesional.
  var g = filas.filter(function (r) { return r.k === "GARMENDIA"; })[0];
  var otros = filas.filter(function (r) { return r.k !== "GARMENDIA"; });
  var garmArs = g ? Math.round((Number(g.primerUsd) || 0) * GC_TC_USD) : 0;
  var parte = otros.length ? garmArs / otros.length : 0;
  var reparto = {}, totalAj = {};
  filas.forEach(function (r) {
    reparto[r.k] = r.k === "GARMENDIA" ? -garmArs : parte;
    totalAj[r.k] = gcNum(r.total) + reparto[r.k];
  });
  return { filas: filas, totPrimerArs: totPrimerArs, totSegundo: totSegundo, totTercer: totTercer, totCuarto: totCuarto, totQuinto: totQuinto, totCpsm: totCpsm, totTotal: totTotal,
    garmArs: garmArs, parteGarm: parte, nOtros: otros.length, reparto: reparto, totalAj: totalAj };
}

// ── comparación contra el "Saldo Actual" que declaraba el Sheet ─────
// Sólo informativo — ya no se usa para forzar nada. Si da positivo, la
// planilla tenía MENOS saldo del que da la cuenta limpia (gasto real que el
// contador descontó de la columna sin cargarlo como fila — ver la nota
// "REAL $2.142.981,48" de la fila del 21/08, evidencia de eso mismo).
function gcVsSheet(c) {
  return c.saldo - GC_SALDO_SHEET_FINAL;
}

// ═══════ RENDER ═══════════════════════════════════════════════════
function renderGastosCasa() {
  if (typeof cerrarAdmSidenav === "function") cerrarAdmSidenav();
  if (typeof admDesactivarSidebar === "function") admDesactivarSidebar();
  var b = document.getElementById("adm-sidenav-gastoscasa");
  if (b) b.className = "adm-sidenav-btn active";

  if (!_gcPulled && typeof syncPull === "function") {
    _gcPulled = true;
    syncPull(GC_K, function () { if (document.getElementById("gcRoot")) renderGastosCasa(); });
    syncPull(GC_K_APORTES, function () { if (document.getElementById("gcRoot")) renderGastosCasa(); });
    syncPull(GC_K_TRASPASO, function () { if (document.getElementById("gcRoot")) renderGastosCasa(); });
    // OJO: GC_K_CFG (apertura) a propósito no se sincroniza más — ver comentario en gcCalcular().
  }

  var c = gcCalcular();
  var ap = gcCalcularAportes();
  var tras = gcTraspasoLeer();
  var cont = document.getElementById("adm-content");
  if (!cont) return;

  // —— KPIs ——
  var vsSheet = gcVsSheet(c);
  var kpis =
    '<div class="adm-kpis" style="flex-wrap:wrap">' +
      gcKpi("Aportado (capital)", gcFmt(ap.totTotal), ap.filas.length + " profesionales, ya transferido", "#1f3a2e") +
      gcKpi("Gastado", gcFmt(c.totGasto), c.n + " movimientos", "#b13a2c") +
      gcKpi("Saldo del fondo", gcFmt(c.saldo), "apertura " + gcFmt(GC_APERTURA) + " + Importe de cada fila", c.saldo < 0 ? "#b13a2c" : "#1c78b0") +
      gcKpi("Rubros con gasto", String(Object.keys(c.porRubro).length), "de " + GC_RUBROS.length + " definidos", "#c9933a") +
    '</div>' +
    '<div style="font-size:.66rem;color:rgba(32,36,31,.5);background:rgba(28,120,176,.08);border:1px solid rgba(28,120,176,.2);border-radius:8px;padding:8px 10px;margin-bottom:14px;line-height:1.6">' +
      'ℹ️ El <b>Saldo del fondo</b> se recalcula de cero acá, fila por fila, sumando/restando la columna <b>Importe</b> — arranca en <b>' + gcFmt(GC_APERTURA) + '</b> (columna PRIMER APORTE de los 10 socios, antes del primer gasto del 16/03) y no usa la columna "Saldo Actual" del Sheet para nada.' +
      (Math.abs(vsSheet) > 1000
        ? ' Da <b>' + (vsSheet > 0 ? gcFmt(vsSheet) + ' más' : gcFmt(-vsSheet) + ' menos') + '</b> que el último "Saldo Actual" que tenía la planilla (' + gcFmt(GC_SALDO_SHEET_FINAL) + ' al ' + gcFechaAR("2026-09-03") + '), porque esa columna tiene correcciones que el contador metió directo sin cargarlas como fila (evidencia: su nota "REAL $2.142.981,48" en la fila del 21/08). Cada fila del libro de abajo muestra, chiquito y gris, el saldo que tenía en el Sheet — para ver a simple vista dónde empieza a desviarse.'
        : ' Coincide con el último "Saldo Actual" de la planilla.') +
    '</div>';

  // —— gráficos ——
  var graf =
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin-bottom:16px">' +
      '<div class="gc-panel"><div class="gc-panel-t">Gasto por rubro</div><div style="position:relative;height:260px"><canvas id="gcChartRubro"></canvas></div></div>' +
      '<div class="gc-panel"><div class="gc-panel-t">Aporte por profesional</div><div style="position:relative;height:260px"><canvas id="gcChartSocio"></canvas></div></div>' +
    '</div>';

  // —— tabla de aportes de capital (espejo de la grilla del Sheet) ——
  var filasAp = ap.filas.map(function (r) {
    var primerCell = (r.k === "GARMENDIA")
      ? '<input value="' + (r.primerUsd || 0) + '" onchange="gcAporteSet(\'' + r.k + '\',\'primerUsd\',this.value)" style="width:90px;text-align:right"> <span style="font-size:.62rem;color:#1c78b0;font-weight:700">US$</span>'
      : '<input value="' + gcNum(r.primer) + '" onchange="gcAporteSet(\'' + r.k + '\',\'primer\',this.value)" style="width:110px;text-align:right">';
    return '<tr>' +
      '<td>' + gcEsc(r.n) + '</td>' +
      '<td style="text-align:right">' + primerCell + '</td>' +
      '<td style="text-align:right"><input value="' + gcNum(r.segundo) + '" onchange="gcAporteSet(\'' + r.k + '\',\'segundo\',this.value)" style="width:110px;text-align:right"> ' +
        '<label title="El 2º aporte se financió con un préstamo CPSM" style="font-size:.6rem;font-weight:700;color:#1d6b62;cursor:pointer"><input type="checkbox"' + (r.segundoCpsm ? ' checked' : '') + ' onchange="gcAporteCpsm(\'' + r.k + '\',this.checked)"> CPSM</label></td>' +
      '<td style="text-align:right"><input value="' + gcNum(r.tercer) + '" onchange="gcAporteSet(\'' + r.k + '\',\'tercer\',this.value)" style="width:110px;text-align:right"></td>' +
      '<td style="text-align:right"><input value="' + gcNum(r.cuarto) + '" onchange="gcAporteSet(\'' + r.k + '\',\'cuarto\',this.value)" style="width:110px;text-align:right"></td>' +
      '<td style="text-align:right"><input value="' + gcNum(r.quinto) + '" onchange="gcAporteSet(\'' + r.k + '\',\'quinto\',this.value)" style="width:110px;text-align:right"></td>' +
      '<td style="text-align:right"><input value="' + gcNum(r.total) + '" onchange="gcAporteSet(\'' + r.k + '\',\'total\',this.value)" style="width:120px;text-align:right;font-weight:700"></td>' +
      '<td style="text-align:right;color:' + (ap.reparto[r.k] < 0 ? '#b13a2c' : '#1d6b62') + '">' + (ap.reparto[r.k] < 0 ? '− ' + gcFmt(-ap.reparto[r.k]) : '+ ' + gcFmt(ap.reparto[r.k])) + '</td>' +
      '<td style="text-align:right;font-weight:800">' + gcFmt(ap.totalAj[r.k]) + '</td>' +
      '</tr>';
  }).join("");
  var tablaAportes =
    '<div class="adm-sec-title" style="margin-top:6px">Aportes de capital</div>' +
    '<div style="font-size:.68rem;color:rgba(32,36,31,.45);margin-bottom:8px">Igual que la grilla "APORTES PARA 14 DE JULIO 2067" del Sheet — un renglón por profesional, editable. Garmendia aportó en dólares (US$ 12.680) + $3.740.000, valuado al ' + gcNum(GC_TC_USD).toLocaleString("es-AR") + ' del día. La marca CPSM indica que ese 2º aporte se financió con un préstamo CPSM (se devuelve por las cuotas del módulo Préstamos). Los demás aportes todavía no tienen criterio de devolución definido.</div>' +
    '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>' +
    '<th>Profesional</th><th style="text-align:right">Primer aporte</th><th style="text-align:right">Segundo aporte</th><th style="text-align:right">Tercer aporte</th><th style="text-align:right">4º aporte</th><th style="text-align:right">5º aporte</th><th style="text-align:right">Total</th><th style="text-align:right">Reparto 1º aporte Garmendia</th><th style="text-align:right">Total con reparto</th>' +
    '</tr></thead><tbody>' + filasAp + '</tbody><tfoot><tr class="adm-totals">' +
    '<td style="text-align:right;font-weight:800">Total general</td>' +
    '<td style="text-align:right;font-weight:800">' + gcFmt(ap.totPrimerArs) + ' + US$</td>' +
    '<td style="text-align:right;font-weight:800">' + gcFmt(ap.totSegundo) + '<div style="font-size:.6rem;font-weight:600;color:#1d6b62">CPSM ' + gcFmt(ap.totCpsm) + '</div></td>' +
    '<td style="text-align:right;font-weight:800">' + gcFmt(ap.totTercer) + '</td>' +
    '<td style="text-align:right;font-weight:800">' + gcFmt(ap.totCuarto) + '</td>' +
    '<td style="text-align:right;font-weight:800">' + gcFmt(ap.totQuinto) + '</td>' +
    '<td style="text-align:right;font-weight:800">' + gcFmt(ap.totTotal) + '</td>' +
    '<td style="text-align:right;font-weight:800">' + gcFmt(0) + '</td>' +
    '<td style="text-align:right;font-weight:800">' + gcFmt(ap.totTotal) + '</td>' +
    '</tr></tfoot></table></div>' +
    '<div style="font-size:.68rem;color:rgba(32,36,31,.5);margin-top:6px">Reparto del 1º aporte de Garmendia: US$ ' + (Number((ap.filas.filter(function (r) { return r.k === "GARMENDIA"; })[0] || {}).primerUsd) || 0).toLocaleString("es-AR") + ' × ' + gcNum(GC_TC_USD).toLocaleString("es-AR") + ' = ' + gcFmt(ap.garmArs) + ', ingreso a CEOT repartido en partes iguales entre los otros ' + ap.nOtros + ' socios (' + gcFmt(ap.parteGarm) + ' cada uno). Sigue registrado en su fila tal cual; no se le cuenta a ella.</div>';

  // —— agenda de proveedores (Proveedor · Alias/CBU, sin método) ——
  var agenda = gcAgendaProveedoresHtml();

  // —— pegar gastos pendientes → Sheet (directo, no pasa por el libro de acá) ——
  var pegarSheet = tras ? "" : gcPasteSheetHtml();

  // —— alta de movimiento ——
  var rubroOpts = GC_RUBROS.map(function (r) { return '<option value="' + gcEsc(r) + '">' + gcEsc(r) + '</option>'; }).join("");
  var socioOpts = '<option value="">— socio —</option>' + ap.filas.map(function (s) { return '<option value="' + s.k + '">' + gcEsc(s.n) + '</option>'; }).join("");
  var dicList = gcDiccionario().map(function (e) { return '<option value="' + gcEsc(e.term) + '">'; }).join("");
  var hoy = new Date().toISOString().slice(0, 10);
  var alta =
    '<div class="adm-sec-title" style="margin-top:20px">Nuevo movimiento</div>' +
    '<div style="font-size:.68rem;color:rgba(32,36,31,.45);margin-bottom:6px">Se suma al final del libro y mueve el saldo del fondo.</div>' +
    '<datalist id="gcDic">' + dicList + '</datalist>' +
    '<div class="gc-add">' +
      '<input type="date" id="gcAddF" value="' + hoy + '" title="Fecha">' +
      '<input id="gcAddC" list="gcDic" placeholder="Concepto / proveedor" oninput="gcAltaAuto()" style="min-width:190px">' +
      '<select id="gcAddRubro">' + rubroOpts + '</select>' +
      '<input id="gcAddM" placeholder="Método" value="Transferencia" style="max-width:120px">' +
      '<input id="gcAddD" placeholder="Alias o CBU" style="max-width:170px">' +
      '<input id="gcAddFac" placeholder="Factura" style="max-width:120px">' +
      '<select id="gcAddTipo" onchange="gcAltaTipo()"><option value="gasto">Gasto</option><option value="aporte">Aporte</option></select>' +
      '<select id="gcAddSocio" style="display:none">' + socioOpts + '</select>' +
      '<input id="gcAddImp" placeholder="Importe" inputmode="decimal" style="max-width:120px;text-align:right">' +
      '<button class="cpsm-calc-btn" onclick="gcAgregar()">+ Agregar</button>' +
    '</div>';

  // —— libro (editable) ——
  var chips = '<button class="gc-chip' + (_gcFiltroRubro === "" ? " on" : "") + '" onclick="gcFiltroRubro(\'\')">Todos</button>' +
    GC_RUBROS.concat(["Aporte de capital"]).filter(function (r) { return c.porRubro[r] || r === "Aporte de capital" || r === _gcFiltroRubro; })
      .map(function (r) {
        return '<button class="gc-chip' + (_gcFiltroRubro === r ? " on" : "") + '" onclick="gcFiltroRubro(\'' + gcEsc(r).replace(/'/g, "\\'") + '\')">' + gcEsc(r) + '</button>';
      }).join("");

  var rows = c.filas.filter(function (x) {
    if (_gcFiltroRubro) {
      if (_gcFiltroRubro === "Aporte de capital") { if (x.m.tipo !== "aporte") return false; }
      else if ((x.m.rubro || "Otros") !== _gcFiltroRubro || x.m.tipo !== "gasto") return false;
    }
    if (_gcFiltroTxt) {
      var hay = gcNorm(x.m.c + " " + x.m.d + " " + x.m.fac + " " + x.m.m).indexOf(gcNorm(_gcFiltroTxt)) !== -1;
      if (!hay) return false;
    }
    return true;
  }).map(function (x) { return gcFilaHtml(x); }).join("");

  var libro =
    '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:22px;flex-wrap:wrap">' +
      '<div class="adm-sec-title" style="margin:0">Libro de movimientos <span style="font-size:.7rem;font-weight:600;color:rgba(32,36,31,.4)">(' + c.n + ')</span></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        '<input id="gcBuscar" value="' + gcEsc(_gcFiltroTxt) + '" placeholder="Buscar…" oninput="gcBuscar(this.value)" style="font-size:.72rem;padding:4px 10px;border:1px solid rgba(32,36,31,.2);border-radius:7px">' +
        (tras ? '' : '<button class="gc-mini" onclick="gcTraerSheet()" title="Busca en la planilla los movimientos que todavía no están en el libro">⇣ Traer del Sheet</button>') +
        '<button class="gc-mini" onclick="gcExportExcel()">⬇ Excel</button>' +
        '<button class="gc-mini" onclick="gcExportPDF()">⬇ PDF</button>' +
        '<button class="gc-mini" onclick="gcResetSeed()" title="Volver a la importación original">↺ Reset</button>' +
      '</div>' +
    '</div>' +
    '<div id="gcTraerWrap"></div>' +
    '<div class="gc-chips">' + chips + '</div>' +
    '<div class="adm-table-wrap"><table class="adm-table gc-libro"><thead><tr>' +
    '<th>Fecha</th><th>Concepto</th><th>Rubro / Socio</th><th>Método</th><th>Alias / CBU</th><th>Factura</th><th style="text-align:right">Importe</th><th style="text-align:right">Saldo</th><th></th>' +
    '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
    '<div style="font-size:.66rem;color:rgba(32,36,31,.4);margin-top:8px">Los movimientos históricos (importados) muestran el saldo de la planilla en gris, de referencia — no se recalculan. Los que agregues vos desde hoy muestran el saldo real, en negro.</div>';

  cont.innerHTML =
    '<div id="gcRoot" style="padding:4px 2px 20px">' +
    '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">' +
      '<div class="adm-sec-title" style="margin:0">🏠 Gastos Casa — 14 de Julio 2067</div>' +
    '</div>' +
    (tras
      ? '<div style="font-size:.72rem;color:#1d6b62;background:rgba(29,107,98,.07);border:1px solid rgba(29,107,98,.25);border-radius:8px;padding:8px 10px;margin:6px 0 14px">✓ Desde el ' + gcFechaAR(tras.fecha.slice(0, 10)) + ' la obra se lleva <b>solo en el panel</b>: cargá acá cada gasto o aporte. El saldo sale de este libro (en Mi Panel también). La planilla quedó como archivo, no hace falta tocarla más.</div>'
      : '<div style="font-size:.68rem;color:rgba(32,36,31,.45);margin:2px 0 10px">Libro de la obra importado del Sheet. Desde acá se edita y se cargan los movimientos nuevos — el Sheet queda como respaldo.</div>' +
        '<div style="border:2px solid #1c2b3a;border-radius:10px;padding:10px 12px;margin:0 0 14px;background:#fffaf1;display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
          '<div style="flex:1;min-width:220px;font-size:.78rem"><b>Pasar la obra al panel.</b> Hoy los movimientos se cargan en la planilla y acá. Con este paso se traen los que falten, se comparan los saldos y desde ese momento se carga solo acá.</div>' +
          '<button class="cpsm-calc-btn" style="background:#1f3a2e;color:#fff" onclick="gcTraspasoIniciar()">Empezar →</button>' +
        '</div><div id="gcTraspasoWrap"></div>') +
    kpis + graf + tablaAportes + agenda + pegarSheet + alta + libro +
    '</div>';

  gcPintarCharts(c, ap);
}

function gcKpi(lbl, val, sub, col) {
  return '<div class="adm-kpi" style="border-left-color:' + col + '">' +
    '<div class="adm-kpi-lbl">' + lbl + '</div>' +
    '<div class="adm-kpi-val" style="color:' + col + '">' + val + '</div>' +
    '<div class="adm-kpi-sub">' + (sub || "") + '</div></div>';
}

function gcFilaHtml(x) {
  var m = x.m;
  var id = m.id;
  var esAporte = m.tipo === "aporte", esAjuste = m.tipo === "ajuste";
  var rubroOpts = GC_RUBROS.concat(esAporte ? ["Aporte de capital"] : []).map(function (r) {
    return '<option value="' + gcEsc(r) + '"' + ((m.rubro || "Otros") === r ? " selected" : "") + '>' + gcEsc(r) + '</option>';
  }).join("");
  var ap = gcAportesLeer();
  var socioCell = esAjuste ? '<span style="font-size:.66rem;color:rgba(32,36,31,.55)">Ajuste de cierre</span>' : esAporte
    ? '<select onchange="gcSet(\'' + id + '\',\'socio\',this.value)" style="font-size:.66rem">' +
        '<option value="">—</option>' +
        ap.map(function (s) { return '<option value="' + s.k + '"' + (m.socio === s.k ? " selected" : "") + '>' + gcEsc(s.k) + '</option>'; }).join("") +
      '</select>'
    : '<select onchange="gcSet(\'' + id + '\',\'rubro\',this.value)" style="font-size:.66rem">' + rubroOpts + '</select>';
  var impCol = esAjuste ? "rgba(32,36,31,.55)" : esAporte ? "#16a34a" : "#b13a2c";
  var signo = esAjuste ? "±" : esAporte ? "+" : "−";
  var saldoCol = x.saldo < 0 ? "#b13a2c" : "rgba(32,36,31,.85)";
  var saldoRef = (m.sSheet != null && Math.abs(m.sSheet - x.saldo) > 1000)
    ? '<div style="font-size:.6rem;color:rgba(32,36,31,.35);font-weight:400" title="Saldo Actual que tenía esta fila en el Sheet">pl. ' + gcFmt(m.sSheet) + '</div>' : '';
  return '<tr class="' + (esAporte ? "gc-r-aporte" : "") + '">' +
    '<td><input type="date" value="' + gcEsc(m.f) + '" onchange="gcSet(\'' + id + '\',\'f\',this.value)" style="font-size:.66rem"></td>' +
    '<td style="min-width:170px"><input value="' + gcEsc(m.c) + '" onchange="gcSet(\'' + id + '\',\'c\',this.value)"></td>' +
    '<td>' + socioCell + '</td>' +
    '<td><input value="' + gcEsc(m.m) + '" onchange="gcSet(\'' + id + '\',\'m\',this.value)" style="width:90px"></td>' +
    '<td><input value="' + gcEsc(m.d) + '" onchange="gcSet(\'' + id + '\',\'d\',this.value)" style="width:150px"></td>' +
    '<td><input value="' + gcEsc(m.fac) + '" onchange="gcSet(\'' + id + '\',\'fac\',this.value)" style="width:100px"></td>' +
    '<td style="text-align:right;white-space:nowrap"><span style="color:' + impCol + ';font-weight:700">' + signo + '</span> <input value="' + m.imp + '" onchange="gcSet(\'' + id + '\',\'imp\',this.value)" style="width:100px;text-align:right">' +
      (m.mon === "USD" ? ' <span style="font-size:.6rem;color:#1c78b0;font-weight:700" title="No mueve el saldo en pesos, ver nota del Sheet">US$ · no resta</span>' : '') + '</td>' +
    '<td style="text-align:right;font-weight:700;color:' + saldoCol + '">' + gcFmt(x.saldo) + saldoRef + '</td>' +
    '<td style="text-align:center"><button class="obra-x" title="Borrar" onclick="gcBorrar(\'' + id + '\')">✕</button></td>' +
    '</tr>';
}

// ── charts ────────────────────────────────────────────────────────
function gcPintarCharts(c, ap) {
  if (typeof Chart === "undefined") return;
  Object.keys(_gcCharts).forEach(function (k) { try { _gcCharts[k].destroy(); } catch (e) {} });
  _gcCharts = {};
  var dark = document.documentElement.getAttribute("data-theme") === "dark";
  var tick = dark ? "rgba(241,237,226,.7)" : "rgba(32,36,31,.65)";
  var grid = dark ? "rgba(241,237,226,.1)" : "rgba(32,36,31,.1)";

  var rk = Object.keys(c.porRubro).sort(function (a, b) { return c.porRubro[b] - c.porRubro[a]; });
  var cv1 = document.getElementById("gcChartRubro");
  if (cv1 && rk.length) {
    _gcCharts.rubro = new Chart(cv1, {
      type: "doughnut",
      data: {
        labels: rk,
        datasets: [{ data: rk.map(function (r) { return Math.round(c.porRubro[r]); }), backgroundColor: rk.map(function (r) { return GC_RUBRO_COLOR[r] || "#9a8c78"; }), borderWidth: 1, borderColor: dark ? "#241f18" : "#fbf8f0" }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { position: "right", labels: { color: tick, font: { size: 10 }, boxWidth: 10 } },
          tooltip: { callbacks: { label: function (ct) { var t = c.totGasto || 1; return " " + ct.label + ": " + gcFmt(ct.parsed) + " (" + (ct.parsed / t * 100).toFixed(1) + "%)"; } } }
        }
      }
    });
  }

  var cv2 = document.getElementById("gcChartSocio");
  if (cv2 && ap.filas.length) {
    var ordenado = ap.filas.slice().sort(function (a, b) { return ap.totalAj[b.k] - ap.totalAj[a.k]; });
    _gcCharts.socio = new Chart(cv2, {
      type: "bar",
      data: {
        labels: ordenado.map(function (s) { return s.k; }),
        datasets: [{ label: "Aporte total", data: ordenado.map(function (s) { return Math.round(ap.totalAj[s.k]); }), backgroundColor: "#1f3a2e", borderRadius: 3 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (ct) { return " " + gcFmt(ct.parsed.y); } } } },
        scales: {
          x: { ticks: { color: tick, font: { size: 9 } }, grid: { display: false } },
          y: { ticks: { color: tick, font: { size: 9 }, callback: function (v) { return "$" + (v / 1e6) + "M"; } }, grid: { color: grid } }
        }
      }
    });
  }
}

// ── pegar gastos pendientes (homebanking) → Sheet directo ────────────
// Pedido de Marcelo, 24/09/2026: pegar la tabla de "Transferencias
// pendientes de firma" (Fecha / Destinatario / Importe / Estado) copiada
// del homebanking y que se cargue sola en la pestaña "Gastos CASA 14 de
// julio 2067" del Sheet — mismo lugar/formato en que se cargaron a mano
// los primeros 5 gastos ese día. Va DIRECTO al Sheet (endpoint nuevo
// action=import&tipo=gastoscasa en clasp-liquidacion/Code.js, inserta las
// filas arriba de "SALDO HOY"); no toca el libro de movimientos de este
// panel, que es una fuente separada (ver comentario arriba del archivo).
var _gcPasteFilas = [];

function gcPasteSheetHtml() {
  return '<div class="adm-sec-title" style="margin-top:20px">📋 Pegar gastos pendientes → Sheet</div>' +
    '<div style="font-size:.68rem;color:rgba(32,36,31,.45);margin-bottom:6px">Pegá acá la tabla de transferencias pendientes copiada del homebanking ' +
    '(Fecha, Destinatario, Importe, y opcionalmente Estado) — se agrega directo a la pestaña "Gastos CASA 14 de julio 2067" del Sheet, arriba de "SALDO HOY". ' +
    'No es lo mismo que el libro de abajo (ese es aparte, de este panel).</div>' +
    '<textarea id="gcPasteBox" rows="4" placeholder="Pegá acá la tabla (Fecha, Destinatario, Importe, Estado)…" style="width:100%;font-family:inherit;font-size:.74rem;padding:8px;border:1px solid rgba(32,36,31,.2);border-radius:6px;resize:vertical"></textarea>' +
    '<div style="margin-top:6px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
      '<button class="cpsm-calc-btn" onclick="gcPastePreview()">Previsualizar</button>' +
      '<span id="gcPasteMsg" style="font-size:.72rem"></span>' +
    '</div>' +
    '<div id="gcPastePreviewWrap"></div>';
}

// Convierte "24-09-2026" o "24/09/2026" (con año de 2 o 4 dígitos) a "DD/MM/AAAA".
function gcPasteParseFecha(s) {
  var m = String(s || '').trim().match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (!m) return '';
  var dd = ('0' + m[1]).slice(-2), mm = ('0' + m[2]).slice(-2);
  var yyyy = m[3].length === 2 ? '20' + m[3] : m[3];
  return dd + '/' + mm + '/' + yyyy;
}

// "$ 4.826.040,00" / "4826040" / "2.844.874,85" -> 4826040 (number).
function gcPasteParseImporte(s) {
  var t = String(s || '').replace(/[^\d.,]/g, '');
  if (!t) return null;
  if (t.indexOf(',') !== -1) {
    t = t.replace(/\./g, '').replace(',', '.');
  } else {
    var partes = t.split('.');
    if (partes.length > 1 && partes[partes.length - 1].length === 3) t = partes.join('');
  }
  var n = parseFloat(t);
  return isNaN(n) ? null : n;
}

// Une lo que quede de una fila pegada (aparte de fecha/importe/estado) en el
// concepto — tolera que la tabla traiga columnas de íconos (+/🗑) sueltas,
// que se descartan por ser demasiado cortas para ser un nombre real.
function gcPasteParseLinea(linea) {
  var crudos = linea.split('\t').map(function (p) { return p.trim(); });
  if (crudos.length < 2) crudos = linea.split(/\s{2,}/).map(function (p) { return p.trim(); });
  var campos = crudos.filter(function (p) { return p !== ''; });
  if (!campos.length) return null;

  var fecha = '', importe = null, pendiente = false, resto = [];
  campos.forEach(function (c) {
    if (!fecha && gcPasteParseFecha(c)) { fecha = gcPasteParseFecha(c); return; }
    if (/pendiente/i.test(c)) { pendiente = true; return; }
    if (c.length <= 2) return; // ícono suelto (+, 🗑, ✓, etc.)
    if (importe === null && /\d/.test(c) && /^[\$\s]*[\d.,]+[\$\s]*$/.test(c)) {
      importe = gcPasteParseImporte(c);
      return;
    }
    resto.push(c);
  });
  if (!fecha || importe === null || !resto.length) return null;
  return { fecha: fecha, concepto: resto.join(' ') + (pendiente ? ' (pendiente de firma)' : ''), importe: importe };
}

function gcPastePreview() {
  var raw = (document.getElementById('gcPasteBox').value || '').trim();
  var msgEl = document.getElementById('gcPasteMsg');
  var wrap = document.getElementById('gcPastePreviewWrap');
  if (!raw) { msgEl.textContent = 'Pegá algo primero.'; msgEl.style.color = '#b13a2c'; wrap.innerHTML = ''; return; }

  var lineas = raw.split('\n').map(function (l) { return l.trim(); }).filter(function (l) { return l !== ''; });
  var filas = [], descartadas = 0;
  lineas.forEach(function (l) {
    var f = gcPasteParseLinea(l);
    if (f) filas.push(f); else descartadas++;
  });
  _gcPasteFilas = filas;

  if (!filas.length) {
    msgEl.textContent = 'No pude reconocer ninguna fila (esperaba fecha, destinatario e importe por línea).';
    msgEl.style.color = '#b13a2c';
    wrap.innerHTML = '';
    return;
  }

  var total = filas.reduce(function (s, f) { return s + f.importe; }, 0);
  msgEl.textContent = descartadas ? ('⚠ ' + descartadas + ' línea(s) no reconocida(s), se ignoraron.') : '';
  msgEl.style.color = '#92610f';
  wrap.innerHTML = '<div class="adm-table-wrap" style="margin-top:8px"><table class="adm-table"><thead><tr>' +
    '<th style="text-align:left">Fecha</th><th style="text-align:left">Concepto</th><th style="text-align:right">Importe</th>' +
    '</tr></thead><tbody>' +
    filas.map(function (f) {
      return '<tr><td>' + gcEsc(f.fecha) + '</td><td>' + gcEsc(f.concepto) + '</td><td style="text-align:right">' + gcFmt(f.importe) + '</td></tr>';
    }).join('') +
    '<tr style="background:rgba(32,36,31,.04);border-top:2px solid rgba(32,36,31,.15)"><td style="font-weight:800">TOTAL</td><td></td>' +
    '<td style="text-align:right;font-weight:800">' + gcFmt(total) + '</td></tr>' +
    '</tbody></table></div>' +
    '<button class="cpsm-calc-btn" style="margin-top:8px;background:#1f3a2e" onclick="gcPasteConfirmar()">✓ Cargar ' + filas.length + ' fila(s) en el Sheet</button>';
}

function gcPasteConfirmar() {
  if (!_gcPasteFilas.length) return;
  var msgEl = document.getElementById('gcPasteMsg');
  msgEl.textContent = 'Cargando en el Sheet…';
  msgEl.style.color = '#92610f';
  var url = LIQUIDACION_ENDPOINT + '?action=import&tipo=gastoscasa&filas=' + encodeURIComponent(JSON.stringify(_gcPasteFilas));
  fetch(authURL(url)).then(function (r) { return r.json(); }).then(function (data) {
    if (data.ok) {
      msgEl.textContent = '✓ ' + data.escritos + ' fila(s) cargada(s) en el Sheet, arriba de "SALDO HOY".';
      msgEl.style.color = '#16a34a';
      document.getElementById('gcPasteBox').value = '';
      document.getElementById('gcPastePreviewWrap').innerHTML = '';
      _gcPasteFilas = [];
    } else {
      msgEl.textContent = '✗ ' + (data.error || 'Error desconocido');
      msgEl.style.color = '#b13a2c';
    }
  }).catch(function (err) {
    msgEl.textContent = '✗ ' + err.message;
    msgEl.style.color = '#b13a2c';
  });
}

// ── Traer del Sheet (pedido de Marcelo, 08/12/2026) ──────────────────
// Lee la pestaña de la obra (CSV de gviz, mismo GC2067_SHEET_ID/GID) y
// propone sumar al libro los movimientos que todavía no están. Columnas:
// A fecha · B concepto · C método · D alias/CBU · E aporte · G gasto.
// Un movimiento del Sheet ya está en el libro si hay uno con la misma fecha,
// el mismo importe (no se mira el tipo: el 21/09 hay gastos que la planilla
// anotó en la columna de aportes; se cuentan, así dos gastos iguales el
// mismo día no se pisan). Sólo mira desde GC_TRAER_DESDE: lo anterior vino
// en la importación original y la planilla tiene correcciones a mano ahí.
// Alias/CBU NO se copian. Nada se guarda sin tocar "Sumar al libro".
var GC_TRAER_DESDE = "2026-09-04";
var _gcTraerFilas = [];
function gcSheetFilasCsv(texto) {
  var filas = [];
  texto.split(/\r?\n/).forEach(function (linea) {
    var cel = [], cur = "", q = false;
    for (var i = 0; i < linea.length; i++) {
      var ch = linea[i];
      if (q) { if (ch === '"' && linea[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
      else if (ch === '"') q = true; else if (ch === ",") { cel.push(cur); cur = ""; } else cur += ch;
    }
    cel.push(cur);
    var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((cel[0] || "").trim());
    if (!m) return;
    var f = m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2);
    var ap = gcNum(cel[4]), ga = gcNum(cel[GC2067_COL_IMPORTE]);
    if (!ap && !ga) return;
    filas.push({ f: f, c: (cel[1] || "").trim(), m: (cel[2] || "").trim(), imp: ap || ga, tipo: ap ? "aporte" : "gasto" });
  });
  return filas;
}
function gcSocioDeConcepto(c) {
  var t = gcNorm(c), hit = "";
  if (/(^| )dlc( |$)/.test(t)) return "DE LA COLINA"; // así lo anota la planilla
  GC_APORTES_SEED.forEach(function (a) {
    var k = gcNorm(a.k);
    if (!hit && (t.indexOf(k) !== -1 || (k.length > 6 && t.indexOf(k.slice(0, 6)) !== -1))) hit = a.k;
  });
  return hit;
}
function gcTraerSheet() {
  var wrap = document.getElementById("gcTraerWrap");
  if (!wrap) return;
  wrap.innerHTML = '<div style="font-size:.74rem;padding:8px 0">Leyendo la planilla…</div>';
  var url = "https://docs.google.com/spreadsheets/d/" + GC2067_SHEET_ID + "/gviz/tq?tqx=out:csv&headers=0&gid=" + GC2067_GID;
  fetch(url).then(function (r) { return r.text(); }).then(function (texto) {
    var sheet = gcSheetFilasCsv(texto).filter(function (x) { return x.f >= GC_TRAER_DESDE; });
    var usados = {};
    gcLeer().forEach(function (x) {
      var k = x.f + "|" + Math.round(x.imp);
      usados[k] = (usados[k] || 0) + 1;
    });
    _gcTraerFilas = sheet.filter(function (x) {
      var k = x.f + "|" + Math.round(x.imp);
      if (usados[k]) { usados[k]--; return false; }
      return true;
    }).map(function (x) {
      var auto = x.tipo === "gasto" && typeof gcAutocompletar === "function" ? gcAutocompletar(x.c) : null;
      return {
        id: gcUID(), f: x.f, c: x.c, m: x.m ? x.m.charAt(0).toUpperCase() + x.m.slice(1) : "Transferencia", d: "", fac: "",
        imp: x.imp, mon: "ARS", tipo: x.tipo, socio: x.tipo === "aporte" ? gcSocioDeConcepto(x.c) : "",
        rubro: x.tipo === "aporte" ? "Aporte de capital" : ((auto && auto.rubro) || "Otros"), sSheet: null, hist: false
      };
    });
    if (!_gcTraerFilas.length) {
      wrap.innerHTML = '<div style="font-size:.74rem;padding:8px 0;color:#16a34a">✓ El libro ya tiene todo lo que hay en la planilla (' + sheet.length + ' movimientos desde ' + gcFechaAR(GC_TRAER_DESDE) + ').</div>';
      return;
    }
    var totG = 0, totA = 0;
    _gcTraerFilas.forEach(function (x) { if (x.tipo === "aporte") totA += x.imp; else totG += x.imp; });
    wrap.innerHTML = '<div style="border:1px solid #1d6b62;border-radius:6px;padding:12px;margin:10px 0;background:rgba(29,107,98,.04)">' +
      '<div style="font-weight:700;font-size:.8rem;margin-bottom:6px">En la planilla hay ' + _gcTraerFilas.length + ' movimiento(s) que no están en el libro</div>' +
      '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>Fecha</th><th>Concepto</th><th>Rubro / Socio</th><th style="text-align:right">Importe</th></tr></thead><tbody>' +
      _gcTraerFilas.map(function (x) {
        return '<tr><td>' + gcFechaAR(x.f) + '</td><td>' + gcEsc(x.c) + '</td><td>' + gcEsc(x.tipo === "aporte" ? (x.socio || "¿socio?") : x.rubro) + '</td>' +
          '<td style="text-align:right;color:' + (x.tipo === "aporte" ? "#1d6b62" : "#b13a2c") + '">' + (x.tipo === "aporte" ? "+ " : "− ") + gcFmt(x.imp) + '</td></tr>';
      }).join("") +
      '</tbody></table></div>' +
      '<div style="font-size:.72rem;margin:6px 0">Gastos − ' + gcFmt(totG) + ' · Aportes + ' + gcFmt(totA) + '. El rubro se puede corregir después en el libro.</div>' +
      '<div style="display:flex;gap:8px"><button class="cpsm-calc-btn" style="background:#1f3a2e;color:#fff" onclick="gcTraerConfirmar()">✓ Sumar al libro</button>' +
      '<button class="cpsm-calc-btn" onclick="document.getElementById(\'gcTraerWrap\').innerHTML=\'\'">Cancelar</button></div></div>';
  }).catch(function (e) {
    wrap.innerHTML = '<div style="font-size:.74rem;padding:8px 0;color:#b13a2c">✗ No se pudo leer la planilla: ' + gcEsc(e.message) + '</div>';
  });
}
function gcTraerConfirmar() {
  if (!_gcTraerFilas.length) return;
  var arr = gcLeer().concat(_gcTraerFilas); // al final, igual que gcAgregar
  gcGuardar(arr);
  var n = _gcTraerFilas.length;
  _gcTraerFilas = [];
  renderGastosCasa();
  var w = document.getElementById("gcTraerWrap");
  if (w) w.innerHTML = '<div style="font-size:.74rem;padding:8px 0;color:#16a34a">✓ ' + n + ' movimiento(s) sumados al libro.</div>';
}

// ── Traspaso guiado (ver GC_K_TRASPASO arriba) ───────────────────────
// 1) Lee la planilla: movimientos que faltan en el libro (misma regla que
//    "Traer del Sheet") y el saldo de la fila Total. 2) Muestra el saldo del
//    panel (con lo que falta sumado) al lado del de la planilla. 3) Si no
//    coinciden, ofrece un "ajuste de cierre" por la diferencia (fila tipo
//    "ajuste", con signo, que no cuenta como gasto ni aporte). Nada se guarda
//    hasta "Pasar al panel".
var _gcTraspaso = null;
function gcTraspasoIniciar() {
  var wrap = document.getElementById("gcTraspasoWrap");
  if (!wrap) return;
  wrap.innerHTML = '<div style="font-size:.74rem;padding:8px 0">Leyendo la planilla…</div>';
  var url = "https://docs.google.com/spreadsheets/d/" + GC2067_SHEET_ID + "/gviz/tq?tqx=out:csv&headers=0&gid=" + GC2067_GID;
  fetch(url).then(function (r) { return r.text(); }).then(function (texto) {
    var saldoSheet = gcSaldoDeCsv(texto);
    if (saldoSheet == null) throw new Error("no encontré la fila Total (columna G) al final de la pestaña");
    var sheet = gcSheetFilasCsv(texto).filter(function (x) { return x.f >= GC_TRAER_DESDE; });
    var usados = {};
    gcLeer().forEach(function (x) { var k = x.f + "|" + Math.round(x.imp); usados[k] = (usados[k] || 0) + 1; });
    var faltan = sheet.filter(function (x) {
      var k = x.f + "|" + Math.round(x.imp);
      if (usados[k]) { usados[k]--; return false; }
      return true;
    }).map(function (x) {
      var auto = x.tipo === "gasto" && typeof gcAutocompletar === "function" ? gcAutocompletar(x.c) : null;
      return { id: gcUID(), f: x.f, c: x.c, m: x.m ? x.m.charAt(0).toUpperCase() + x.m.slice(1) : "Transferencia", d: "", fac: "",
        imp: x.imp, mon: "ARS", tipo: x.tipo, socio: x.tipo === "aporte" ? gcSocioDeConcepto(x.c) : "",
        rubro: x.tipo === "aporte" ? "Aporte de capital" : ((auto && auto.rubro) || "Otros"), sSheet: null, hist: false };
    });
    var saldoPanel = gcCalcular().saldo;
    faltan.forEach(function (x) { saldoPanel += x.tipo === "gasto" ? -gcNum(x.imp) : gcNum(x.imp); });
    var dif = Math.round((saldoSheet - saldoPanel) * 100) / 100;
    _gcTraspaso = { faltan: faltan, saldoSheet: saldoSheet, saldoPanel: saldoPanel, dif: dif };
    var fila = function (l, v, b) { return '<tr><td>' + l + '</td><td style="text-align:right;' + (b ? 'font-weight:800' : '') + '">' + v + '</td></tr>'; };
    wrap.innerHTML = '<div style="border:2px solid #1c2b3a;border-radius:10px;padding:12px;margin:0 0 14px;background:#fff">' +
      '<div style="font-weight:800;font-size:.85rem;margin-bottom:8px">Antes de pasar la obra al panel</div>' +
      (faltan.length
        ? '<div style="font-size:.74rem;margin-bottom:6px">Se van a sumar al libro <b>' + faltan.length + ' movimiento(s)</b> que están en la planilla y no acá:</div>' +
          '<div class="adm-table-wrap" style="max-height:220px;overflow:auto"><table class="adm-table"><tbody>' +
          faltan.map(function (x) { return '<tr><td>' + gcFechaAR(x.f) + '</td><td style="text-align:left">' + gcEsc(x.c) + '</td><td style="text-align:right;color:' + (x.tipo === "aporte" ? "#1d6b62" : "#b13a2c") + '">' + (x.tipo === "aporte" ? "+ " : "− ") + gcFmt(x.imp) + '</td></tr>'; }).join("") +
          '</tbody></table></div>'
        : '<div style="font-size:.74rem;margin-bottom:6px;color:#16a34a">✓ El libro ya tiene todos los movimientos de la planilla.</div>') +
      '<table class="adm-table" style="max-width:460px;margin-top:10px"><tbody>' +
        fila('Saldo según la planilla (fila Total)', gcFmt(saldoSheet), true) +
        fila('Saldo según el panel' + (faltan.length ? ' (con lo que falta)' : ''), gcFmt(saldoPanel), true) +
        fila('Diferencia', Math.abs(dif) < 1 ? '<span style="color:#16a34a">coinciden ✓</span>' : '<span style="color:#b13a2c">' + gcFmt(dif) + '</span>') +
      '</tbody></table>' +
      (Math.abs(dif) < 1 ? '' :
        '<div style="font-size:.72rem;margin:8px 0;line-height:1.5">No coinciden. Puede ser por correcciones que se hicieron a mano en la planilla sin cargarlas como fila. ' +
        '<label style="display:block;margin-top:6px;font-weight:700;cursor:pointer"><input type="checkbox" id="gcTrasAjuste" onchange="document.getElementById(\'gcTrasOk\').disabled=!this.checked"> Agregar un ajuste de cierre por ' + gcFmt(dif) + ' para que el panel arranque con el mismo saldo que la planilla (' + gcFmt(saldoSheet) + ')</label>' +
        '<span style="color:rgba(32,36,31,.55)">Para pasar la obra con saldos distintos hay que tildar el ajuste. Si la diferencia te parece grande o no sabés de dónde sale, mejor cancelá y revisalo antes: no se guarda nada.</span></div>') +
      '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><style>#gcTrasOk:disabled{opacity:.35;cursor:not-allowed}</style><button class="cpsm-calc-btn" id="gcTrasOk" style="background:#1f3a2e;color:#fff"' + (Math.abs(dif) < 1 ? '' : ' disabled') + ' onclick="gcTraspasoConfirmar()">✓ Pasar la obra al panel</button>' +
      '<button class="cpsm-calc-btn" onclick="document.getElementById(\'gcTraspasoWrap\').innerHTML=\'\'">Cancelar</button></div></div>';
  }).catch(function (e) {
    wrap.innerHTML = '<div style="font-size:.74rem;padding:8px 0;color:#b13a2c">✗ No se pudo leer la planilla: ' + gcEsc(e.message) + '. Probá de nuevo en un rato; no se cambió nada.</div>';
  });
}
// Fila Total del CSV: la última con importe en G y sin fecha ni concepto.
function gcSaldoDeCsv(texto) {
  var lineas = texto.split(/\r?\n/), out = null;
  lineas.forEach(function (l) {
    var cel = gcSheetCeldasCsv(l);
    var g = (cel[GC2067_COL_IMPORTE] || "").trim();
    if (!g) return;
    var rot = ((cel[0] || "") + (cel[1] || "")).trim();
    if (rot && !/saldo|total/i.test(rot)) return;
    var n = gcNum(g);
    if (!isNaN(n)) out = n;
  });
  return out;
}
function gcSheetCeldasCsv(linea) {
  var cel = [], cur = "", q = false;
  for (var i = 0; i < linea.length; i++) {
    var ch = linea[i];
    if (q) { if (ch === '"' && linea[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ",") { cel.push(cur); cur = ""; } else cur += ch;
  }
  cel.push(cur);
  return cel;
}
function gcTraspasoConfirmar() {
  var t = _gcTraspaso;
  if (!t) return;
  var arr = gcLeer().concat(t.faltan);
  var chk = document.getElementById("gcTrasAjuste");
  var ajuste = Math.abs(t.dif) >= 1 && chk && chk.checked ? t.dif : 0;
  var hoy = new Date();
  var hoyIso = hoy.getFullYear() + "-" + ("0" + (hoy.getMonth() + 1)).slice(-2) + "-" + ("0" + hoy.getDate()).slice(-2);
  if (ajuste) arr.push({ id: gcUID(), f: hoyIso, c: "Ajuste de cierre al pasar la obra al panel (diferencia con la planilla)", m: "—", d: "", fac: "",
    imp: ajuste, mon: "ARS", tipo: "ajuste", socio: "", rubro: "Otros", sSheet: t.saldoSheet, hist: false });
  gcGuardar(arr);
  try {
    localStorage.setItem(GC_K_TRASPASO, JSON.stringify({ fecha: new Date().toISOString(), saldoSheet: t.saldoSheet, saldoPanel: t.saldoPanel, ajuste: ajuste, sumados: t.faltan.length }));
    if (typeof syncPush === "function") syncPush(GC_K_TRASPASO);
  } catch (e) {}
  _gcTraspaso = null;
  renderGastosCasa();
}

// ── mutaciones: libro de movimientos ────────────────────────────────
function gcSet(id, campo, val) {
  var arr = gcLeer();
  for (var i = 0; i < arr.length; i++) {
    if (arr[i].id === id) {
      if (campo === "imp") arr[i].imp = gcNum(val);
      else if (campo === "tipo") { arr[i].tipo = val; if (val !== "aporte") arr[i].socio = ""; }
      else arr[i][campo] = val;
      break;
    }
  }
  gcGuardar(arr);
  if (campo === "imp" || campo === "tipo" || campo === "rubro" || campo === "socio" || campo === "f") renderGastosCasa();
}
function gcBorrar(id) {
  if (!confirm("¿Borrar este movimiento del libro?")) return;
  gcGuardar(gcLeer().filter(function (x) { return x.id !== id; }));
  renderGastosCasa();
}
function gcAgregar() {
  var f = document.getElementById("gcAddF").value || new Date().toISOString().slice(0, 10);
  var cpt = (document.getElementById("gcAddC").value || "").trim();
  var imp = gcNum(document.getElementById("gcAddImp").value);
  if (!cpt) { alert("Falta el concepto."); return; }
  if (!imp) { alert("Falta el importe."); return; }
  var tipo = document.getElementById("gcAddTipo").value;
  var arr = gcLeer();
  arr.push({
    id: gcUID(), f: f, c: cpt,
    m: (document.getElementById("gcAddM").value || "Transferencia").trim(),
    d: (document.getElementById("gcAddD").value || "").trim(),
    fac: (document.getElementById("gcAddFac").value || "").trim(),
    imp: imp, tipo: tipo,
    socio: tipo === "aporte" ? (document.getElementById("gcAddSocio").value || "") : "",
    rubro: tipo === "aporte" ? "Aporte de capital" : (document.getElementById("gcAddRubro").value || "Otros"),
    sSheet: null, hist: false
  });
  gcGuardar(arr);
  renderGastosCasa();
}
function gcAltaTipo() {
  var t = document.getElementById("gcAddTipo").value;
  document.getElementById("gcAddSocio").style.display = t === "aporte" ? "" : "none";
  document.getElementById("gcAddRubro").style.display = t === "aporte" ? "none" : "";
}
function gcAltaAuto() {
  var e = gcAutocompletar(document.getElementById("gcAddC").value);
  if (!e) return;
  var r = document.getElementById("gcAddRubro"), m = document.getElementById("gcAddM"), d = document.getElementById("gcAddD");
  if (r && e.rubro && GC_RUBROS.indexOf(e.rubro) !== -1) r.value = e.rubro;
  if (m && e.metodo && (!m.value || m.value === "Transferencia")) m.value = e.metodo;
  if (d && e.destino && !d.value) d.value = e.destino;
}
function gcFiltroRubro(r) { _gcFiltroRubro = r; renderGastosCasa(); }
function gcBuscar(v) {
  _gcFiltroTxt = v;
  var c = gcCalcular();
  var tb = document.querySelector(".gc-libro tbody");
  if (!tb) return;
  tb.innerHTML = c.filas.filter(function (x) {
    if (_gcFiltroRubro) {
      if (_gcFiltroRubro === "Aporte de capital") { if (x.m.tipo !== "aporte") return false; }
      else if ((x.m.rubro || "Otros") !== _gcFiltroRubro || x.m.tipo === "aporte") return false;
    }
    if (_gcFiltroTxt) return gcNorm(x.m.c + " " + x.m.d + " " + x.m.fac + " " + x.m.m).indexOf(gcNorm(_gcFiltroTxt)) !== -1;
    return true;
  }).map(function (x) { return gcFilaHtml(x); }).join("");
}
function gcResetSeed() {
  if (!confirm("Descarta TODO lo editado (libro y aportes) y vuelve a la importación original del Sheet. ¿Seguro?")) return;
  try { localStorage.removeItem(GC_K); localStorage.removeItem(GC_K_APORTES); localStorage.removeItem(GC_K_CFG); } catch (e) {}
  gcLeer(); gcAportesLeer();
  _gcFiltroRubro = ""; _gcFiltroTxt = "";
  renderGastosCasa();
}

// ── mutaciones: aportes de capital ──────────────────────────────────
function gcAporteSet(k, campo, val) {
  var arr = gcAportesLeer();
  for (var i = 0; i < arr.length; i++) {
    if (arr[i].k === k) {
      // Cambiar un aporte en pesos mueve el total por la diferencia (antes el
      // total se editaba a mano aparte). primerUsd no: el total lo tiene en pesos.
      var nuevo = gcNum(val);
      if (["primer", "segundo", "tercer", "cuarto", "quinto"].indexOf(campo) !== -1) {
        arr[i].total = gcNum(arr[i].total) + nuevo - gcNum(arr[i][campo]);
      }
      arr[i][campo] = nuevo;
      break;
    }
  }
  gcAportesGuardar(arr);
  renderGastosCasa();
}

function gcAporteCpsm(k, on) {
  var arr = gcAportesLeer();
  for (var i = 0; i < arr.length; i++) {
    if (arr[i].k === k) { arr[i].segundoCpsm = !!on; break; }
  }
  gcAportesGuardar(arr);
  renderGastosCasa();
}

// ── export Excel (SheetJS) ────────────────────────────────────────
function gcExportExcel() {
  if (typeof XLSX === "undefined") { alert("La librería de Excel aún se está cargando."); return; }
  var c = gcCalcular();
  var ap = gcCalcularAportes();
  var wb = XLSX.utils.book_new();

  var apSheet = [["Profesional", "Primer aporte", "Segundo aporte", "2º con CPSM", "Tercer aporte", "4º aporte", "5º aporte", "Total", "Reparto 1º aporte Garmendia", "Total con reparto"]];
  ap.filas.forEach(function (r) {
    apSheet.push([r.n, r.k === "GARMENDIA" ? ("US$ " + (r.primerUsd || 0)) : gcNum(r.primer), gcNum(r.segundo), r.segundoCpsm ? "SÍ" : "", gcNum(r.tercer), gcNum(r.cuarto), gcNum(r.quinto), gcNum(r.total), Math.round(ap.reparto[r.k]), Math.round(ap.totalAj[r.k])]);
  });
  apSheet.push(["TOTAL", "", ap.totSegundo, ap.totCpsm, ap.totTercer, ap.totCuarto, ap.totQuinto, ap.totTotal, 0, ap.totTotal]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(apSheet), "Aportes de capital");

  var mov = [["Fecha", "Concepto", "Tipo", "Socio", "Rubro", "Método", "Alias/CBU", "Factura", "Moneda", "Importe", "Saldo (recalculado)", "Saldo planilla (referencia)"]];
  c.filas.forEach(function (x) {
    var m = x.m;
    mov.push([gcFechaAR(m.f), m.c, m.tipo, m.socio || "", m.rubro || "", m.m || "", m.d || "", m.fac || "", m.mon || "ARS", gcNum(m.imp) * (m.tipo === "gasto" ? -1 : 1), Math.round(x.saldo), m.sSheet != null ? Math.round(m.sSheet) : ""]);
  });
  mov.push([]);
  mov.push(["", "", "", "", "", "", "", "Apertura (" + gcFechaAR(GC_APERTURA_FECHA) + ")", c.apertura]);
  mov.push(["", "", "", "", "", "", "", "Saldo del fondo (recalculado)", Math.round(c.saldo)]);
  mov.push(["", "", "", "", "", "", "", "Último \"Saldo Actual\" de la planilla (03/09/2026)", GC_SALDO_SHEET_FINAL]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(mov), "Movimientos");

  var rub = [["Rubro", "Total gastado", "% del gasto"]];
  Object.keys(c.porRubro).sort(function (a, b) { return c.porRubro[b] - c.porRubro[a]; }).forEach(function (r) {
    rub.push([r, Math.round(c.porRubro[r]), +(c.porRubro[r] / (c.totGasto || 1) * 100).toFixed(2)]);
  });
  rub.push(["TOTAL", Math.round(c.totGasto), 100]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rub), "Por rubro");

  XLSX.writeFile(wb, "GastosCasa_14deJulio2067_" + new Date().toISOString().slice(0, 10) + ".xlsx");
}

// ── export PDF (jsPDF, sin autotable) ─────────────────────────────
function gcExportPDF() {
  if (!window.jspdf) { alert("La librería PDF aún se está cargando."); return; }
  var jsPDF = window.jspdf.jsPDF;
  var doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  var c = gcCalcular();
  var ap = gcCalcularAportes();
  var W = 297, LM = 12, RM = 285;
  var hoy = new Date();
  var hoyStr = String(hoy.getDate()).padStart(2, "0") + "/" + String(hoy.getMonth() + 1).padStart(2, "0") + "/" + hoy.getFullYear();

  doc.setFillColor(31, 58, 46);
  doc.rect(LM, 10, RM - LM, 16, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold"); doc.setFontSize(12);
  doc.text("GASTOS CASA — 14 DE JULIO 2067", W / 2, 17, { align: "center" });
  doc.setFontSize(8);
  doc.text("Libro de la obra · emitido " + hoyStr, W / 2, 22.5, { align: "center" });
  doc.setTextColor(0, 0, 0);

  var y = 33;
  doc.setFont("helvetica", "bold"); doc.setFontSize(9);
  doc.text("Aportado (capital): " + gcFmtPDF(ap.totTotal), LM, y);
  doc.text("Gastado: " + gcFmtPDF(c.totGasto), LM + 95, y);
  doc.text("Saldo del fondo: " + gcFmtPDF(c.saldo), LM + 175, y);
  y += 8;

  // Aportes por socio
  doc.setFontSize(9); doc.text("APORTES DE CAPITAL", LM, y); y += 2;
  doc.setDrawColor(31, 58, 46); doc.line(LM, y, LM + 150, y); y += 5;
  doc.setFont("helvetica", "normal"); doc.setFontSize(8);
  ap.filas.forEach(function (s) {
    doc.text(s.n, LM, y);
    doc.text("1º " + (s.k === "GARMENDIA" ? ("US$" + (s.primerUsd || 0)) : gcFmtPDF(s.primer)), LM + 55, y);
    doc.text("2º " + gcFmtPDF(s.segundo), LM + 95, y);
    doc.text("3º " + gcFmtPDF(s.tercer), LM + 130, y);
    doc.text("4º " + gcFmtPDF(s.cuarto), LM + 155, y);
    if (gcNum(s.quinto)) doc.text("5º " + gcFmtPDF(s.quinto), LM + 177, y);
    if (s.segundoCpsm) doc.text("CPSM", LM + 125 - 12, y + 3);
    doc.setFont("helvetica", "bold");
    doc.text("Total " + gcFmtPDF(s.total), LM + 205, y);
    doc.setFont("helvetica", "normal");
    y += 5;
  });
  y += 3;

  // Por rubro
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.text("GASTO POR RUBRO", LM, y); y += 2;
  doc.line(LM, y, LM + 150, y); y += 5;
  doc.setFont("helvetica", "normal"); doc.setFontSize(8);
  Object.keys(c.porRubro).sort(function (a, b) { return c.porRubro[b] - c.porRubro[a]; }).forEach(function (r) {
    if (y > 195) { doc.addPage(); y = 20; }
    doc.text(r, LM, y);
    doc.text(gcFmtPDF(c.porRubro[r]), LM + 90, y, { align: "right" });
    doc.text((c.porRubro[r] / (c.totGasto || 1) * 100).toFixed(1) + "%", LM + 100, y);
    y += 5;
  });

  // Libro completo
  doc.addPage(); y = 18;
  var cF = LM, cC = LM + 20, cR = LM + 95, cD = LM + 140, cFac = LM + 195, cImp = LM + 245, cSal = RM;
  function head(yy) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); doc.setTextColor(0, 0, 0);
    doc.text("Fecha", cF, yy); doc.text("Concepto", cC, yy); doc.text("Rubro", cR, yy);
    doc.text("Alias/CBU", cD, yy); doc.text("Factura", cFac, yy);
    doc.text("Importe", cImp, yy, { align: "right" }); doc.text("Saldo", cSal, yy, { align: "right" });
    doc.setDrawColor(31, 58, 46); doc.line(LM, yy + 1.5, RM, yy + 1.5);
  }
  doc.setFont("helvetica", "bold"); doc.setFontSize(9);
  doc.text("LIBRO DE MOVIMIENTOS (" + c.n + ")", LM, y); y += 4;
  head(y); y += 5;
  doc.setFont("helvetica", "normal"); doc.setFontSize(7);
  c.filas.forEach(function (x) {
    if (y > 200) { doc.addPage(); y = 18; head(y); y += 5; doc.setFont("helvetica", "normal"); doc.setFontSize(7); }
    var m = x.m;
    doc.text(gcFechaAR(m.f), cF, y);
    doc.text(doc.splitTextToSize(m.c || "", 72)[0], cC, y);
    doc.text((m.tipo === "aporte" ? "Aporte" : m.tipo === "ajuste" ? "Ajuste de cierre" : (m.rubro || "")), cR, y);
    doc.text(doc.splitTextToSize(m.d || "", 52)[0], cD, y);
    doc.text(doc.splitTextToSize(m.fac || "", 46)[0], cFac, y);
    doc.setTextColor(m.tipo === "aporte" ? 22 : 177, m.tipo === "aporte" ? 163 : 58, m.tipo === "aporte" ? 74 : 44);
    doc.text((m.tipo === "aporte" || (m.tipo === "ajuste" && gcNum(m.imp) >= 0) ? "+ " : "− ") + (m.mon === "USD" ? "US$" + gcNum(m.imp).toLocaleString("es-AR") : gcFmtPDF(Math.abs(gcNum(m.imp)))), cImp, y, { align: "right" });
    doc.setTextColor(0, 0, 0);
    doc.text(gcFmtPDF(x.saldo), cSal, y, { align: "right" });
    y += 4.3;
  });

  doc.save("GastosCasa_14deJulio2067_" + hoy.toISOString().slice(0, 10) + ".pdf");
}
