// ═══════════════════════════════════════════════════════════════════
// presentacion.js — extraído de index.html.
// Pantalla Presentación (dashboard mes a mes) + módulo Premios por
// Desempeño + carga de datos de cirugías (CSV) + charts. Solo definiciones.
// ═══════════════════════════════════════════════════════════════════

// ══════ PRESENTACIÓN (dashboard mes a mes) ═════════════════════════

var presChartInstances = {};

var PRES_GA_SIG = PERIODO_SIG;
function presGastosATotal(mes) {
  var v = GASTOS_A[PRES_GA_SIG[mes]];
  return (v === undefined || v === null) ? null : v;
}

function presCalcMes(mes) {
  var rs = DOCTORES.map(function(d) { return calcularNetoLocal(mes, d); }).filter(function(c) { return c; });
  if (!rs.length) return null;
  var t = { bruto:0, cm:0, neto:0, iibb:0, cpsm:0, ga:0, aporte:0, prestamo:0, prestamoCredito:0 };
  rs.forEach(function(c) {
    t.bruto  += (c.bruto       || 0);
    t.cm     += (c.cm          || 0);
    t.neto   += (c.neto        || 0);
    t.iibb   += (c.iibb        || 0);
    t.cpsm   += (c.cpsm        || 0);
    t.ga     += (c.ga          || 0);
    t.aporte += (c.aporteCeot  || 0);
    if (c.prestamoCasa > 0) t.prestamo += c.prestamoCasa;
    else if (c.prestamoCasa < 0) t.prestamoCredito += -c.prestamoCasa;
  });
  t.brutoTotal    = t.bruto + t.cm;
  t.prestamoNeto  = t.prestamo - t.prestamoCredito;
  t.desc          = t.iibb + t.cpsm + t.ga + t.aporte + t.prestamoNeto;
  t.n             = rs.length;
  t.gastosATotal  = presGastosATotal(mes);
  return t;
}

function presKpi(lbl, val, sub, color) {
  return '<div class="adm-kpi" style="border-left-color:' + color + '">'
    + '<div class="adm-kpi-lbl">' + lbl + '</div>'
    + '<div class="adm-kpi-val">' + val + '</div>'
    + (sub ? '<div class="adm-kpi-sub">' + sub + '</div>' : '')
    + '</div>';
}

function presChartCard(titulo, canvasId, heightPx) {
  heightPx = heightPx || 230;
  return '<div style="background:var(--co-card,#fbf8f0);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;padding:14px">'
    + '<div style="font-size:0.72rem;font-weight:700;color:var(--co-ink-dim,#6b6a5a);text-transform:uppercase;letter-spacing:.4px;margin-bottom:10px">' + titulo + '</div>'
    + '<div style="position:relative;height:' + heightPx + 'px"><canvas id="' + canvasId + '"></canvas></div>'
    + '</div>';
}

// ── Cirugías por profesional (fuente: Historial CX, mismo Sheet que historial-cx-ceot.netlify.app) ──

var PRES_MES_NUM = {enero:"01",febrero:"02",marzo:"03",abril:"04",mayo:"05",junio:"06",julio:"07",agosto:"08",septiembre:"09",octubre:"10",noviembre:"11",diciembre:"12"};
var PRES_CX_SID   = "1F4vkoxgKU9GJP_7lDYoZtXTh6hhbXV6cP53fFs5EWGU";
var PRES_CX_PROXY = "https://corsproxy.io/?";
var PRES_CX_DOCS  = ["BRUNI","CORELICH","DEGANUTTI","LABAYEN","TRIVELLINI","GARMENDIA","SOULE","LEON","MAZZOLA","FISSER","GUILERA","DE LA COLINA","PERLASCO"];
var PRES_CX_MESES = {ENERO:1,FEBRERO:2,MARZO:3,ABRIL:4,MAYO:5,JUNIO:6,JULIO:7,AGOSTO:8,SEPTIEMBRE:9,OCTUBRE:10,NOVIEMBRE:11,DICIEMBRE:12};

var presMesActual = null;
var presCxRows    = null;
var presCxLoading = null;

function presCxGet(url) {
  return fetch(url, {cache:"no-cache"}).then(function(r) {
    if (r.ok) return r.text();
    throw new Error("http " + r.status);
  }).catch(function() {
    return fetch(PRES_CX_PROXY + encodeURIComponent(url), {cache:"no-cache"}).then(function(r2) {
      if (!r2.ok) throw new Error("HTTP " + r2.status);
      return r2.text();
    });
  });
}

function presCxParseLine(l) {
  var r = [], f = "", q = false;
  for (var i = 0; i < l.length; i++) {
    var c = l[i];
    if (c === '"') { if (q && l[i+1] === '"') { f += '"'; i++; } else q = !q; }
    else if (c === "," && !q) { r.push(f.trim()); f = ""; }
    else f += c;
  }
  r.push(f.trim());
  return r;
}

function presCxParseCSV(txt) {
  if (txt.charCodeAt(0) === 0xFEFF) txt = txt.slice(1);
  return txt.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").filter(function(l) { return l.trim(); }).map(presCxParseLine);
}

function presCxNrm(s) { return (s || "").toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim(); }

function presCxParseSectionDate(row) {
  var text = presCxNrm((row[0] || "") + " " + (row[1] || ""));
  var m = text.match(/CIRUG[IÍ]?AS?\s+(\d{1,2})\s+DE\s+([A-Z]+)/);
  if (!m) return null;
  var mon = PRES_CX_MESES[m[2]];
  if (!mon) return null;
  return "2026-" + String(mon).padStart(2, "0") + "-" + String(parseInt(m[1], 10)).padStart(2, "0");
}

function presCxNormDoc(name) {
  if (!name) return "Sin asignar";
  if (name.indexOf("/") !== -1) name = name.split("/")[0].trim();
  var n = presCxNrm(name);
  for (var i = 0; i < PRES_CX_DOCS.length; i++) {
    var d = PRES_CX_DOCS[i];
    if (n === presCxNrm(d)) return d;
    if (n.indexOf(presCxNrm(d)) !== -1) return d;
    var parts = d.split(" ");
    for (var j = 0; j < parts.length; j++) {
      var p = parts[j];
      if (p.length >= 4 && n.indexOf(presCxNrm(p).slice(0, 4)) === 0) return d;
    }
  }
  var AM = {CORE:"CORELICH",CORI:"CORELICH",LABA:"LABAYEN",DEGA:"DEGANUTTI",TRIV:"TRIVELLINI",GARM:"GARMENDIA",PERL:"PERLASCO",PIRL:"PERLASCO",BRUN:"BRUNI",MAZZ:"MAZZOLA",MAZA:"MAZZOLA",GUIL:"GUILERA",COLI:"DE LA COLINA",DELA:"DE LA COLINA","DE L":"DE LA COLINA",DLC:"DE LA COLINA",FISS:"FISSER",SOUL:"SOULE",LEON:"LEON"};
  for (var k in AM) { if (n.indexOf(k) === 0 || n.indexOf(" " + k) !== -1) return AM[k]; }
  return "Sin asignar";
}

function presCxDiscoverGids() {
  return presCxGet("https://docs.google.com/spreadsheets/d/" + PRES_CX_SID + "/htmlview").then(function(html) {
    var hits = html.match(/[?&#]gid=(\d+)/g) || [];
    var gids = [];
    hits.forEach(function(h) {
      var g = h.match(/(\d+)/)[1];
      if (gids.indexOf(g) === -1) gids.push(g);
    });
    if (gids.indexOf("") === -1) gids.unshift("");
    return gids;
  }).catch(function() { return [""]; });
}

function presCxParseTab(txt, outArr) {
  var csvRows = presCxParseCSV(txt);
  var ci = null, secDate = null, secBuf = [];
  function flushSection() {
    if (!secBuf.length || !ci) { secBuf = []; return; }
    secBuf.forEach(function(r) {
      var hs = (r[ci.hs] || "").trim();
      if (!hs) return;
      var rawMed = (r[ci.med] || "").trim();
      if (!rawMed || presCxNrm(rawMed) === "MEDICO") return;
      outArr.push({ med: presCxNormDoc(rawMed), pac: (r[ci.pac] || "").trim(), fecha: secDate });
    });
    secBuf = [];
  }
  csvRows.forEach(function(row) {
    if (!row.some(function(c) { return c; })) return;
    var sd = presCxParseSectionDate(row);
    if (sd !== null) { flushSection(); secDate = sd; return; }
    var upper = row.map(function(c) { return (c || "").toUpperCase().trim(); });
    if (upper.indexOf("HS") !== -1 && upper.indexOf("MEDICO") !== -1) {
      ci = { hs: upper.indexOf("HS"), med: upper.indexOf("MEDICO"), pac: upper.indexOf("PACIENTE") };
      return;
    }
    if (!ci) return;
    secBuf.push(row);
  });
  flushSection();
}

function presCxLoadData() {
  if (presCxRows) return Promise.resolve(presCxRows);
  if (presCxLoading) return presCxLoading;
  var allRows = [];
  presCxLoading = presCxDiscoverGids().then(function(gids) {
    var BATCH = 6;
    function fetchBatch(i) {
      if (i >= gids.length) return Promise.resolve();
      var slice = gids.slice(i, i + BATCH);
      var reqs = slice.map(function(gid) {
        var url = "https://docs.google.com/spreadsheets/d/" + PRES_CX_SID + "/export?format=csv" + (gid ? "&gid=" + gid : "");
        return presCxGet(url).catch(function() { return null; });
      });
      return Promise.all(reqs).then(function(texts) {
        texts.forEach(function(txt) { if (txt) presCxParseTab(txt, allRows); });
        return fetchBatch(i + BATCH);
      });
    }
    return fetchBatch(0);
  }).then(function() {
    var seen = {}, dedup = [];
    allRows.forEach(function(r) {
      var k = r.fecha + "|" + r.med + "|" + (r.pac || "").toUpperCase();
      if (seen[k]) return;
      seen[k] = true;
      dedup.push(r);
    });
    presCxRows = dedup;
    presCxLoading = null;
    return presCxRows;
  }).catch(function(err) {
    console.error("CX load error", err);
    presCxRows = [];
    presCxLoading = null;
    return presCxRows;
  });
  return presCxLoading;
}

function presChartCardCx() {
  return '<div style="background:var(--co-card,#fbf8f0);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;padding:14px">'
    + '<div style="font-size:0.72rem;font-weight:700;color:var(--co-ink-dim,#6b6a5a);text-transform:uppercase;letter-spacing:.4px;margin-bottom:10px">Cirugías por profesional (mes)</div>'
    + '<div style="position:relative;height:230px">'
    + '<canvas id="presChartCx"></canvas>'
    + '<div id="presChartCxLoading" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:0 10px;color:rgba(32,36,31,.4);font-size:0.72rem">Cargando cirugías…</div>'
    + '</div></div>';
}

function presRenderCxCard(mes) {
  var canvas = document.getElementById("presChartCx");
  var loadingEl = document.getElementById("presChartCxLoading");
  if (!canvas || !presCxRows) return;
  var infMes = periodoInfo(mes);
  var ym = infMes.anio + "-" + PRES_MES_NUM[infMes.nombre];
  var counts = {};
  presCxRows.forEach(function(r) {
    if (!r.fecha || r.fecha.indexOf(ym) !== 0) return;
    counts[r.med] = (counts[r.med] || 0) + 1;
  });
  var entries = Object.keys(counts).map(function(k) { return [k, counts[k]]; }).sort(function(a, b) { return b[1] - a[1]; });

  if (presChartInstances.presChartCx) { presChartInstances.presChartCx.destroy(); delete presChartInstances.presChartCx; }

  if (!entries.length) {
    if (loadingEl) { loadingEl.textContent = "Sin cirugías registradas para este mes."; loadingEl.style.display = "flex"; }
    return;
  }
  if (loadingEl) loadingEl.style.display = "none";

  var wrap = canvas.parentElement;
  if (wrap) wrap.style.height = Math.max(230, entries.length * 32) + "px";

  var dark = document.documentElement.getAttribute("data-theme") === "dark";
  var gridColor = dark ? "rgba(241,237,226,.08)" : "rgba(32,36,31,.08)";
  presChartInstances.presChartCx = new Chart(canvas, {
    type: "bar",
    data: {
      labels: entries.map(function(e) { return e[0]; }),
      datasets: [{ label:"Cirugías", data: entries.map(function(e) { return e[1]; }), backgroundColor:"#1c78b0", borderRadius:4 }]
    },
    options: {
      indexAxis:"y", responsive:true, maintainAspectRatio:false,
      plugins: { legend:{display:false}, tooltip:{ callbacks:{ label:function(ctx) { return ctx.parsed.x + " cirugías"; } } } },
      scales: { x:{ grid:{color:gridColor}, ticks:{stepSize:1} }, y:{ grid:{display:false}, ticks:{ autoSkip:false } } }
    }
  });
}

/* ══════════════════ PREMIOS POR DESEMPEÑO ══════════════════
   Liquidación de premios al personal. Se cobra 2 veces al año (abril y
   octubre); cada liquidación evalúa los 6 meses previos (abril: oct–mar;
   octubre: abr–sep).
   Estado en localStorage["ceot_premios"], sincronizado entre PCs con
   syncPush/syncPull (la versión con "ts" más nuevo gana).
   Criterios de las secretarias (pedido de Marcelo, 14/12/2026):
     · Turnos dados 35%            → automático desde Estadísticas
     · Atención en ventanilla 35%  → automático desde Estadísticas
     · Encuesta pacientes 30%      → automático desde la planilla de Google
                                     Forms (mín. 5 respuestas; si no, su peso
                                     se reparte entre los otros dos)
   Puntaje automático de un mes = cantidad ÷ la mejor del mes entre las que
   cobran premio × 100; el del criterio es el promedio de los meses cargados.
   No se recorta nada: la sección "Respaldo estadístico" muestra todas las
   cantidades (también las de quien no cobra premio) para justificar.
   Julieta: solo Encuesta 100%. Marcelo: premio fijo (50% del sueldo base
   cargado), que sale del fondo antes de repartir entre las secretarias.
   Reusa facTextoAPaginas() (pdf.js ya cargado) para importar sueldos. */

var PREM_LS_KEY = "ceot_premios";
var PREM_AV_COLORS = ["#c9933a", "#4f8ef7", "#1d9e75", "#d85a30", "#7f77dd", "#b1483f", "#2563eb", "#0891b2"];
var PREM_ROSTER_VER = 2;

var PREM_VARS_DEFAULT = [
  { campo: "turnos",     label: "Turnos dados",           pct: 35 },
  { campo: "ventanilla", label: "Atención en ventanilla", pct: 35 },
  { campo: "encuestas",  label: "Encuesta pacientes",     pct: 30 }
];
// Criterios que se calculan solos: campo → tipo de Estadísticas (EST_IMPORT / EST_SEED_SEC).
var PREM_AUTO_CAMPOS = {
  turnos:     { tipo: "turnos",     titulo: "Asignación de turnos",   unidad: "turnos" },
  ventanilla: { tipo: "ventanilla", titulo: "Atención en ventanilla", unidad: "atenciones" }
};

// Encuesta de pacientes (Google Forms → planilla "Encuestas por secretaria").
// Se lee en vivo por gviz JSONP (la planilla está compartida por link), igual
// que Gastos Casa / CPSM. Columnas: A marca temporal · C secretaria · D nota
// 1-5 · E observación. Puntaje = promedio de estrellas ÷ 5 × 100, juntando
// todas las respuestas de los 6 meses. Con menos de config.encMin respuestas
// no cuenta y su peso se reparte entre los otros criterios (si no hay otros,
// como Julieta, se carga a mano).
var PREM_ENC_SHEET_ID = "19ITME1mzL2eIYX4YIudIGwP7yeGBDP93XM6Y2gfperw";
var PREM_ENC_CACHE_KEY = "ceot_premios_encuestas";
var premEnc = null;          // { filas: [{ ym, f, sec, nota, obs }], ts }
var premEncError = "";
var premEncPedido = false;

var PREM_VARS_JULIETA = [{ campo: "encuestas", label: "Encuesta pacientes", pct: 100 }];

var PREM_ROSTER_DEFAULT = [
  { id: "julieta",   nombre: "Julieta",   ini: "JU", vars: PREM_VARS_JULIETA },
  { id: "laura",     nombre: "Laura",     ini: "LA", vars: null },
  { id: "daniela",   nombre: "Daniela",   ini: "DA", vars: null },
  { id: "elizabeth", nombre: "Elizabeth", ini: "EL", vars: null },
  { id: "paula",     nombre: "Paula",     ini: "PA", vars: null },
  { id: "josefina",  nombre: "Josefina",  ini: "JO", vars: null },
  { id: "marcelo",   nombre: "Marcelo",   ini: "MA", vars: null, tipo: "fijo", fijoPct: 50 }
];

var PREM_CONFIG_DEFAULT = {
  fondoModo: "pct", fondoPct: 100, fondoMonto: 0,
  umbralA: 85, umbralB: 70,
  topeA: 120, topeB: 100, topeC: 80,
  redondeo: 1000,
  encMin: 5
};

var PREM_MES_CORTO = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

var premData = null;
var premPeriodoActual = null;
var premChartInstances = {};
var premSyncIniciado = false;
var premEstIniciado = false;
var premPushTimer = null;

var PREM_BTN = "padding:6px 11px;border-radius:8px;border:1px solid var(--co-line,#d9d0b8);background:var(--co-card,#fbf8f0);color:var(--co-ink,#20241f);font-size:0.72rem;font-weight:600;cursor:pointer;font-family:inherit";
var PREM_INP = "padding:5px 7px;border:1px solid var(--co-line,#d9d0b8);border-radius:6px;font-size:0.8rem;font-family:inherit;background:var(--co-card,#fbf8f0);color:var(--co-ink,#20241f);box-sizing:border-box";
var PREM_DIM = "color:var(--co-ink-dim,#6b6a5a)";

function premLoad() {
  if (premData) return premData;
  var raw = null;
  try { raw = localStorage.getItem(PREM_LS_KEY); } catch (e) {}
  if (raw) { try { premData = JSON.parse(raw); } catch (e) { premData = null; } }
  if (!premData) premData = {};
  if (!premData.config) premData.config = {};
  Object.keys(PREM_CONFIG_DEFAULT).forEach(function (k) {
    if (premData.config[k] == null) premData.config[k] = PREM_CONFIG_DEFAULT[k];
  });
  if (!Array.isArray(premData.roster) || !premData.roster.length) {
    premData.roster = JSON.parse(JSON.stringify(PREM_ROSTER_DEFAULT));
    premData.rosterVer = PREM_ROSTER_VER;
  }
  if (!premData.roster.some(function (e) { return e.id === "marcelo"; })) {
    premData.roster.push({ id: "marcelo", nombre: "Marcelo", ini: "MA", vars: null, tipo: "fijo", fijoPct: 50 });
  }
  // v2 (dic-2026): se saca "Ideas y ejecución", entra "Atención en ventanilla",
  // Julieta pasa a Encuesta 100% y Marcelo a premio fijo.
  if ((premData.rosterVer || 1) < 2) {
    premData.roster.forEach(function (e) {
      if (e.id === "julieta") e.vars = JSON.parse(JSON.stringify(PREM_VARS_JULIETA));
      else if (e.id === "marcelo") { e.vars = null; e.tipo = "fijo"; if (e.fijoPct == null) e.fijoPct = 50; }
      else e.vars = null;
    });
    premData.rosterVer = 2;
  }
  if (!premData.periodos) premData.periodos = {};
  return premData;
}

function premSave() {
  premLoad().ts = Date.now();
  try { localStorage.setItem(PREM_LS_KEY, JSON.stringify(premData)); } catch (e) {}
  // Un envío por ráfaga (los sliders disparan muchos oninput seguidos).
  clearTimeout(premPushTimer);
  premPushTimer = setTimeout(function () {
    if (typeof syncPush === "function") syncPush(PREM_LS_KEY);
  }, 800);
}

// Trae lo guardado en el servidor la primera vez que se abre Premios. Si lo
// local es más nuevo (ts) se conserva y se sube; si el servidor está vacío,
// se sube lo local.
function premSyncIniciar() {
  if (premSyncIniciado || typeof syncPull !== "function") return;
  premSyncIniciado = true;
  syncPull(PREM_LS_KEY, function () {
    var srv = null;
    try { srv = JSON.parse(localStorage.getItem(PREM_LS_KEY)); } catch (e) {}
    if (premData && srv && (premData.ts || 0) > (srv.ts || 0)) {
      try { localStorage.setItem(PREM_LS_KEY, JSON.stringify(premData)); } catch (e) {}
      syncPush(PREM_LS_KEY);
      return;
    }
    premData = null;
    if (document.getElementById("premRoot")) renderPremios(premPeriodoActual);
  }, function () {
    var loc = null;
    try { loc = localStorage.getItem(PREM_LS_KEY); } catch (e) {}
    if (loc) syncPush(PREM_LS_KEY);
  });
}

// Se asegura de que EST_IMPORT (turnos/ventanilla importados) esté leído.
function premEstAsegurar() {
  if (premEstIniciado || typeof estCargar !== "function") return;
  premEstIniciado = true;
  estCargar(function () {
    if (document.getElementById("premRoot")) renderPremios(premPeriodoActual);
  });
}

function premVars(emp) { return (emp.vars && emp.vars.length) ? emp.vars : PREM_VARS_DEFAULT; }
function premEsFijo(emp) { return emp.tipo === "fijo"; }
function premEstKey(emp) { return emp.estKey || String(emp.id || "").toUpperCase(); }

function premNorm(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}
function premEsc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function premN(n) { return (n == null || isNaN(n)) ? "—" : Math.round(n).toLocaleString("es-AR"); }
function premHoyYm() {
  var now = new Date();
  return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
}
function premYmLabel(ym) {
  var p = ym.split("-");
  return PREM_MES_CORTO[parseInt(p[1], 10) - 1] + " " + p[0].slice(2);
}

function premPeriodosDisponibles() {
  var d = premLoad();
  var set = {};
  Object.keys(d.periodos).forEach(function (k) { set[k] = 1; });
  var y = new Date().getFullYear();
  [(y - 1) + "-10", y + "-04", y + "-10", (y + 1) + "-04"].forEach(function (k) { set[k] = 1; });
  return Object.keys(set).sort();
}

// Por defecto se abre la liquidación que se está juntando: la del mes en
// curso si es abril/octubre, si no la próxima.
function premPeriodoDefault() {
  var disp = premPeriodosDisponibles();
  var cur = premHoyYm();
  var cand = disp.filter(function (k) { return k >= cur; });
  return cand.length ? cand[0] : disp[disp.length - 1];
}

function premPeriodoLabel(pk) {
  var p = pk.split("-");
  var meses = ["", "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  var m = meses[parseInt(p[1], 10)] || p[1];
  return m.charAt(0).toUpperCase() + m.slice(1) + " " + p[0];
}

// Los 6 meses ("AAAA-MM") que evalúa la liquidación pk, del más viejo al más nuevo.
function premVentana(pk) {
  var p = pk.split("-"), y = parseInt(p[0], 10), m = parseInt(p[1], 10), out = [];
  for (var k = 6; k >= 1; k--) {
    var mm = m - k, yy = y;
    while (mm <= 0) { mm += 12; yy--; }
    out.push(yy + "-" + String(mm).padStart(2, "0"));
  }
  return out;
}
function premVentanaLabel(pk) {
  var v = premVentana(pk);
  return premYmLabel(v[0]) + " a " + premYmLabel(v[5]);
}

function premPeriodoObj(pk) {
  var d = premLoad();
  if (!d.periodos[pk]) d.periodos[pk] = { emp: {} };
  if (!d.periodos[pk].emp) d.periodos[pk].emp = {};
  return d.periodos[pk];
}

function premEmpState(pk, empId) {
  var po = premPeriodoObj(pk);
  if (!po.emp[empId]) po.emp[empId] = { sueldo: 0, crit: {}, asistOk: true };
  var st = po.emp[empId];
  if (st.crit == null) st.crit = {};
  if (st.asistOk == null) st.asistOk = true;
  return st;
}

/* ---------- DATOS AUTOMÁTICOS (Estadísticas) ---------- */
// Para un criterio automático y una liquidación: mes a mes, lo que hizo cada
// una (todas, cobren o no premio) y la mejor del mes entre las que cobran.
function premAutoDetalle(pk, campo) {
  var A = PREM_AUTO_CAMPOS[campo];
  var d = premLoad();
  var elig = d.roster.filter(function (e) {
    return !premEsFijo(e) && premVars(e).some(function (v) { return v.campo === campo; });
  });
  var hoy = premHoyYm();
  var meses = premVentana(pk).map(function (ym) {
    var mes = (typeof estSecMes === "function") ? estSecMes(A.tipo, ym) : null;
    if (!mes) return { ym: ym, cargado: false, futuro: ym >= hoy };
    var por = mes.porSec || {};
    var max = 0, maxEmp = null;
    elig.forEach(function (e) {
      var n = por[premEstKey(e)] || 0;
      if (n > max) { max = n; maxEmp = e; }
    });
    return { ym: ym, cargado: true, futuro: false, por: por, total: mes.total, max: max, maxEmp: maxEmp };
  });
  return { campo: campo, A: A, elig: elig, meses: meses };
}

// Puntaje mes a mes de una empleada + promedio de los meses cargados.
function premAutoEmp(det, emp) {
  var key = premEstKey(emp);
  var filas = det.meses.map(function (m) {
    if (!m.cargado) return { ym: m.ym, cargado: false, futuro: m.futuro };
    var cant = m.por[key] || 0;
    return { ym: m.ym, cargado: true, cant: cant, max: m.max, maxEmp: m.maxEmp, pts: m.max > 0 ? cant / m.max * 100 : null };
  });
  var vals = filas.filter(function (f) { return f.cargado && f.pts != null; }).map(function (f) { return f.pts; });
  return { filas: filas, prom: vals.length ? vals.reduce(function (a, b) { return a + b; }, 0) / vals.length : null, n: vals.length };
}

// Meses de la ventana sin importar en Estadísticas: "falta" (ya terminó) o
// "pendiente" (todavía no terminó).
function premFaltantes(pk) {
  var falta = [], pend = {};
  Object.keys(PREM_AUTO_CAMPOS).forEach(function (campo) {
    premAutoDetalle(pk, campo).meses.forEach(function (m) {
      if (m.cargado) return;
      if (m.futuro) pend[m.ym] = 1;
      else falta.push({ campo: campo, ym: m.ym });
    });
  });
  return { falta: falta, pend: Object.keys(pend).sort() };
}

/* ---------- SUELDOS (planilla "Gastos y Pagos CEOT") ---------- */
// La base del premio es Sueldo A + Sueldo B de la empleada en el bloque del
// mes del premio (ej. bloque "abril 2027" = sueldos de marzo). Si ese bloque
// todavía no está o trae 0 para ella, se usa el último bloque anterior con
// sueldo y se avisa. Se lee con gpFetch() (js/gastos-obra.js, gviz JSONP) y
// queda una copia local. Lo que se escribe a mano (o se importa del PDF) manda.
var PREM_SUELDOS_CACHE_KEY = "ceot_premios_sueldos";
var premSueldos = null;      // { ts, porMes: { "abril2027": [{ nombre, sa, sb }] } }
var premSueldosError = "";
var premSueldosPedido = false;

function premSueldosLeerCache() {
  if (premSueldos) return premSueldos;
  try {
    var o = JSON.parse(localStorage.getItem(PREM_SUELDOS_CACHE_KEY) || "null");
    if (o && o.porMes) premSueldos = o;
  } catch (e) {}
  return premSueldos;
}

function premSueldosAsegurar() {
  premSueldosLeerCache();
  if (premSueldosPedido || typeof gpFetch !== "function") return;
  premSueldosPedido = true;
  gpFetch(function (data, err) {
    if (!data) premSueldosError = "no se pudo leer la planilla Gastos y Pagos" + (err ? " (" + err + ")" : "");
    else {
      var porMes = {};
      data.meses.forEach(function (id) {
        porMes[id] = ((data.porMes[id] || {}).emp || []).map(function (e) {
          return { nombre: (typeof gpLimpio === "function" ? gpLimpio(e.nombre) : String(e.nombre)), sa: e.sa || 0, sb: e.sb || 0 };
        });
      });
      premSueldos = { ts: Date.now(), porMes: porMes };
      premSueldosError = "";
      try { localStorage.setItem(PREM_SUELDOS_CACHE_KEY, JSON.stringify(premSueldos)); } catch (e) {}
    }
    if (document.getElementById("premRoot")) renderPremios(premPeriodoActual);
  });
}

// "2027-04" → id de bloque de Gastos y Pagos ("abril2027"; los de 2026 van sin año).
function premYmId(ym) {
  var p = ym.split("-"), y = parseInt(p[0], 10), m = parseInt(p[1], 10);
  var base = (typeof PERIODOS_ANIO_BASE !== "undefined") ? PERIODOS_ANIO_BASE : 2026;
  return PREM_MESES_LARGO[m - 1] + (y === base ? "" : String(y));
}
function premYmPrev(ym) {
  var p = ym.split("-"), y = parseInt(p[0], 10), m = parseInt(p[1], 10) - 1;
  if (m === 0) { m = 12; y--; }
  return y + "-" + String(m).padStart(2, "0");
}
function premYmNombre(ym) {
  var p = ym.split("-");
  return PREM_MESES_LARGO[parseInt(p[1], 10) - 1] + " " + p[0];
}
var PREM_MESES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// Un bloque cuenta como cargado si alguien tiene sueldo (la planilla ya trae
// armados los bloques de meses futuros, vacíos).
function premBloqueCargado(ym) {
  var S = premSueldosLeerCache(), lista = S && S.porMes[premYmId(ym)];
  return !!(lista && lista.some(function (x) { return (x.sa + x.sb) > 0; }));
}

// Sueldo de la planilla para pk. delBloque=false → se usó un bloque anterior
// (motivo: "sin-bloque" si el del premio no está, "cero" si ahí figura en 0).
function premSueldoPlanilla(pk, emp) {
  var S = premSueldosLeerCache();
  if (!S) return null;
  var key = premNorm(emp.nombre), ym = pk, motivo = null;
  for (var i = 0; i < 12; i++) {
    var lista = S.porMes[premYmId(ym)];
    var e = lista ? lista.filter(function (x) { return premNorm(x.nombre).split(" ")[0] === key; })[0] : null;
    if (e && (e.sa + e.sb) > 0) return { monto: e.sa + e.sb, sa: e.sa, sb: e.sb, ym: ym, nombre: e.nombre, delBloque: i === 0, motivo: motivo };
    if (i === 0) motivo = premBloqueCargado(ym) ? "cero" : "sin-bloque";
    ym = premYmPrev(ym);
  }
  return null;
}

// Sueldo efectivo: a mano si se escribió (o vino del PDF), si no de la planilla.
// Datos viejos sin sueldoModo: si tenían un sueldo cargado, se respeta como manual.
function premSueldoInfo(pk, emp, st) {
  var plan = premSueldoPlanilla(pk, emp);
  var manual = st.sueldoModo === "manual" || (st.sueldoModo == null && (st.sueldo || 0) > 0);
  if (manual) return { monto: st.sueldo || 0, manual: true, plan: plan };
  return { monto: plan ? plan.monto : 0, manual: false, plan: plan };
}

function premSueldoHintHtml(pk, info) {
  var p = info.plan, h = "";
  var bloque = function (ym) { return premYmNombre(ym); };
  if (info.manual) {
    h = '✎ cargado a mano' + (p ? ' · planilla: ' + fmt(p.monto) : '')
      + ' <a href="javascript:void(0)" onclick="premSueldoAuto(this.dataset.emp)" data-emp="__EMP__" style="color:#1c78b0">↺ usar planilla</a>';
  } else if (p) {
    h = '📄 Gastos y Pagos · ' + bloque(p.ym) + ': A ' + fmt(p.sa) + ' + B ' + fmt(p.sb);
    if (!p.delBloque) h += '<br><span style="color:#8a5a12">⚠ ' + (p.motivo === "cero" ? 'en el bloque ' + bloque(pk) + ' figura en 0' : 'el bloque ' + bloque(pk) + ' todavía no está cargado') + ': se usa ' + bloque(p.ym) + '</span>';
  } else if (premSueldosLeerCache()) h = '<span style="color:#b13a2c">⚠ no figura en Gastos y Pagos: cargalo a mano</span>';
  else h = premSueldosError ? '<span style="color:#b13a2c">⚠ ' + premEsc(premSueldosError) + '</span>' : 'Leyendo Gastos y Pagos…';
  return h;
}

function premSueldoAuto(empId) {
  var st = premEmpState(premPeriodoActual, empId);
  st.sueldoModo = "auto";
  premSave(); renderPremios(premPeriodoActual);
}

/* ---------- ENCUESTA DE PACIENTES (planilla de Google Forms) ---------- */
function premEncLeerCache() {
  if (premEnc) return premEnc;
  try {
    var o = JSON.parse(localStorage.getItem(PREM_ENC_CACHE_KEY) || "null");
    if (o && Array.isArray(o.filas)) premEnc = o;
  } catch (e) {}
  return premEnc;
}

// Trae las respuestas de la planilla (una vez por sesión al abrir Premios).
function premEncCargar(onDone) {
  premEncLeerCache();
  var cb = "_premEncCb" + Date.now();
  var sc = document.createElement("script");
  var timer = null;
  var limpiar = function () { clearTimeout(timer); window[cb] = function () {}; if (sc.parentNode) sc.remove(); };
  var fallo = function (msg) { limpiar(); premEncError = msg; if (onDone) onDone(); };
  timer = setTimeout(function () { fallo("la planilla no respondió"); }, 20000);
  window[cb] = function (resp) {
    limpiar();
    try {
      if (!resp || resp.status === "error" || !resp.table) throw new Error((resp && resp.errors && resp.errors[0] && resp.errors[0].detailed_message) || "respuesta inválida");
      var filas = [];
      resp.table.rows.forEach(function (r) {
        var c = r.c || [];
        var fv = c[0] && c[0].v, m = /Date\((\d+),(\d+),(\d+)/.exec(String(fv || ""));
        var nota = c[2] && c[2].v;
        if (!m || nota == null || isNaN(nota)) return;
        filas.push({
          ym: m[1] + "-" + String(parseInt(m[2], 10) + 1).padStart(2, "0"),
          f: (c[0].f || "").split(" ")[0],
          sec: String((c[1] && c[1].v) || "").trim(),
          nota: Number(nota),
          obs: String((c[3] && c[3].v) || "").trim()
        });
      });
      premEnc = { filas: filas, ts: Date.now() };
      premEncError = "";
      try { localStorage.setItem(PREM_ENC_CACHE_KEY, JSON.stringify(premEnc)); } catch (e) {}
    } catch (e) { premEncError = "no se pudo leer la planilla (" + e.message + ")"; }
    if (onDone) onDone();
  };
  sc.onerror = function () { fallo("no se pudo leer la planilla"); };
  sc.src = "https://docs.google.com/spreadsheets/d/" + PREM_ENC_SHEET_ID + "/gviz/tq?tqx=responseHandler:" + cb
    + "&tq=" + encodeURIComponent("select A,C,D,E");
  document.head.appendChild(sc);
}

function premEncAsegurar() {
  premEncLeerCache();
  if (premEncPedido) return;
  premEncPedido = true;
  premEncCargar(function () {
    if (document.getElementById("premRoot")) renderPremios(premPeriodoActual);
  });
}

// "Julieta (consultorio externo …)" → "julieta"
function premEncKey(sec) { return premNorm(String(sec || "").split(/[\s(]/)[0]); }

// Todas las respuestas de la ventana de pk, agrupadas por secretaria.
function premEncDetalle(pk) {
  var vent = premVentana(pk), enVent = {};
  vent.forEach(function (ym) { enVent[ym] = 1; });
  var porKey = {}, sinSec = { n: 0, suma: 0 }, bajas = [];
  ((premEncLeerCache() || {}).filas || []).forEach(function (f) {
    if (!enVent[f.ym]) return;
    var k = premEncKey(f.sec);
    if (!k) { sinSec.n++; sinSec.suma += f.nota; }
    else {
      var o = porKey[k] || (porKey[k] = { key: k, label: k.charAt(0).toUpperCase() + k.slice(1), n: 0, suma: 0, dist: [0, 0, 0, 0, 0, 0], porMes: {} });
      o.n++; o.suma += f.nota;
      o.dist[Math.max(1, Math.min(5, Math.round(f.nota)))]++;
      var pm = o.porMes[f.ym] || (o.porMes[f.ym] = { n: 0, suma: 0 });
      pm.n++; pm.suma += f.nota;
    }
    if (f.nota < 5) bajas.push(f);
  });
  return { porKey: porKey, sinSec: sinSec, bajas: bajas, meses: vent, hayDatos: !!premEnc, min: premLoad().config.encMin || 1 };
}

function premEncEmp(pk, emp, det) {
  det = det || premEncDetalle(pk);
  var o = det.porKey[premNorm(emp.nombre)] || { n: 0, suma: 0, dist: [0, 0, 0, 0, 0, 0], porMes: {} };
  var prom = o.n ? o.suma / o.n : null;
  return { n: o.n, prom: prom, pts: prom != null ? prom / 5 * 100 : null, dist: o.dist, porMes: o.porMes, suficiente: o.n >= det.min, min: det.min };
}

// Las que se evalúan por encuesta y no llegan al mínimo de respuestas.
function premEncInsuficientes(pk) {
  var det = premEncDetalle(pk);
  return premLoad().roster.filter(function (e) {
    return !premEsFijo(e) && premVars(e).some(function (v) { return v.campo === "encuestas"; })
      && premCritModo(premEmpState(pk, e.id), "encuestas") === "auto";
  }).map(function (e) { return { emp: e, n: premEncEmp(pk, e, det).n }; })
    .filter(function (x) { return x.n < det.min; });
}

function premCampoAuto(campo) { return !!PREM_AUTO_CAMPOS[campo] || campo === "encuestas"; }

function premCritModo(st, campo) {
  var c = st.crit[campo];
  if (c && c.modo) return c.modo;
  return premCampoAuto(campo) ? "auto" : "directo";
}

// Valor efectivo de un criterio (0-100).
function premCritVal(st, campo, emp, pk) {
  var modo = premCritModo(st, campo);
  var c = st.crit[campo];
  if (modo === "auto") {
    if (!emp) return 0;
    if (campo === "encuestas") {
      var e = premEncEmp(pk || premPeriodoActual, emp);
      return e.pts != null ? e.pts : 0;
    }
    if (!PREM_AUTO_CAMPOS[campo]) return 0;
    var a = premAutoEmp(premAutoDetalle(pk || premPeriodoActual, campo), emp);
    return a.prom != null ? a.prom : 0;
  }
  if (modo === "meses" && c && Array.isArray(c.meses)) {
    var vals = c.meses.filter(function (v) { return v !== "" && v != null && !isNaN(v); }).map(Number);
    if (vals.length) return vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
  }
  return (c && c.val != null ? c.val : 50);
}

// Criterios de una empleada para pk, con el peso efectivo (pctEf): lo que no
// se pudo medir (encuesta con menos del mínimo de respuestas) no cuenta y su
// peso se reparte en proporción entre los demás. Si no queda ningún criterio
// medido (Julieta sin encuestas) se usa el puntaje cargado a mano.
function premCritsEmp(emp, st, pk) {
  var crits = premVars(emp).map(function (v) {
    var o = { v: v, modo: premCritModo(st, v.campo), val: premCritVal(st, v.campo, emp, pk), cuenta: true, enc: null, manual: false };
    if (o.modo === "auto" && v.campo === "encuestas") {
      o.enc = premEncEmp(pk, emp);
      if (!o.enc.suficiente) o.cuenta = false;
    }
    return o;
  });
  var sumPct = function () { return crits.reduce(function (s, o) { return s + (o.cuenta ? o.v.pct : 0); }, 0); };
  var pct = sumPct();
  if (pct === 0) {
    crits.forEach(function (o) {
      if (!o.enc) return;
      var c = st.crit[o.v.campo];
      o.cuenta = true; o.manual = true;
      o.val = (c && c.manual != null) ? c.manual : 0;
    });
    pct = sumPct();
  }
  crits.forEach(function (o) { o.pctEf = (o.cuenta && pct) ? o.v.pct / pct * 100 : 0; });
  return crits;
}

function premCritSufijo(cr, emp, pk) {
  if (cr.modo === "auto" && cr.enc) {
    if (cr.manual) return ' <span style="color:#b13a2c">(a mano · ' + cr.enc.n + ' resp.)</span>';
    if (!cr.cuenta) return ' <span style="' + PREM_DIM + '">(no cuenta · ' + cr.enc.n + ' resp.)</span>';
    return ' <span style="color:#1c78b0">(auto · ' + cr.enc.n + ' resp. · ' + cr.enc.prom.toFixed(2).replace(".", ",") + '★)</span>';
  }
  if (cr.modo === "auto") {
    var a = premAutoEmp(premAutoDetalle(pk, cr.v.campo), emp);
    return ' <span style="color:#1c78b0">(auto · ' + a.n + ' de 6 meses)</span>';
  }
  if (cr.modo === "meses") return ' <span style="color:#c9933a">(prom. 6m)</span>';
  return "";
}
function premCritValTxt(cr) { return cr.cuenta ? cr.val.toFixed(0) + "%" : "—"; }
function premCritPctHtml(cr) {
  var ef = Math.round(cr.pctEf * 10) / 10;
  if (ef === cr.v.pct) return '<b style="color:var(--co-ink,#20241f)">' + cr.v.pct + '%</b>';
  return '<s>' + cr.v.pct + '%</s> <b style="color:var(--co-ink,#20241f)">' + String(ef).replace(".", ",") + '%</b>';
}

function premRound(n, step) {
  step = step || 1;
  return Math.round(n / step) * step;
}

function premCalc(pk) {
  var d = premLoad();
  var cfg = d.config;
  var res = d.roster.map(function (emp) {
    var st = premEmpState(pk, emp.id);
    var sInfo = premSueldoInfo(pk, emp, st);
    var sueldo = sInfo.monto;
    if (premEsFijo(emp)) {
      var pctF = emp.fijoPct != null ? emp.fijoPct : 50;
      var montoF = premRound(sueldo * pctF / 100, cfg.redondeo);
      return { emp: emp, st: st, fijo: true, fijoPct: pctF, score: null, level: "F", topePct: 0, teorico: montoF, final: montoF, sueldo: sueldo, sInfo: sInfo, asistOk: true, crits: [] };
    }
    var crits = premCritsEmp(emp, st, pk);
    var score = crits.reduce(function (sum, c) { return sum + (c.cuenta ? c.val * (c.pctEf / 100) : 0); }, 0);
    var level = score >= cfg.umbralA ? "A" : score >= cfg.umbralB ? "B" : "C";
    var topePct = (level === "A" ? cfg.topeA : level === "B" ? cfg.topeB : cfg.topeC) / 100;
    var teorico = st.asistOk ? (score / 100) * topePct * sueldo : 0;
    return { emp: emp, st: st, fijo: false, score: score, level: level, topePct: topePct, teorico: teorico, sueldo: sueldo, sInfo: sInfo, asistOk: st.asistOk, crits: crits };
  });
  var totalSueldos = res.reduce(function (a, r) { return a + r.sueldo; }, 0);
  var fondo = cfg.fondoModo === "monto" ? (cfg.fondoMonto || 0) : totalSueldos * (cfg.fondoPct || 0) / 100;
  // El premio fijo sale primero del fondo; lo que queda se reparte por desempeño.
  var totalFijo = res.reduce(function (a, r) { return a + (r.fijo ? r.final : 0); }, 0);
  var fondoVar = Math.max(0, fondo - totalFijo);
  var totalTeorico = res.reduce(function (a, r) { return a + (r.fijo ? 0 : r.teorico); }, 0);
  var factor = totalTeorico === 0 ? 1 : Math.min(1, fondoVar / totalTeorico);
  res.forEach(function (r) { if (!r.fijo) r.final = premRound(r.teorico * factor, cfg.redondeo); });
  var totalPagar = res.reduce(function (a, r) { return a + r.final; }, 0);
  return { res: res, totalSueldos: totalSueldos, fondo: fondo, totalFijo: totalFijo, fondoVar: fondoVar, totalTeorico: totalTeorico, factor: factor, totalPagar: totalPagar, cfg: cfg };
}

/* ---------- RENDER (estructura completa; se llama al abrir / cambiar período) ---------- */
function renderPremios(pk) {
  cerrarAdmSidenav();
  admDesactivarSidebar();
  premSyncIniciar();
  premEstAsegurar();
  premEncAsegurar();
  premSueldosAsegurar();
  var d = premLoad();
  var disp = premPeriodosDisponibles();
  if (!pk) pk = premPeriodoActual || premPeriodoDefault();
  if (disp.indexOf(pk) === -1) pk = premPeriodoDefault();
  premPeriodoActual = pk;
  var c = premCalc(pk);
  var cont = document.getElementById("adm-content");

  var optHtml = disp.map(function (k) {
    return '<option value="' + k + '"' + (k === pk ? " selected" : "") + '>' + premPeriodoLabel(k) + '</option>';
  }).join("");

  var html = '<div id="premRoot">';
  html += '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;flex-wrap:wrap">'
    + '<div class="adm-sec-title" style="margin:0;border:none;padding:0;color:var(--co-ink,#20241f);opacity:.9">🏆 Premios por Desempeño</div>'
    + '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">'
    +   '<select onchange="renderPremios(this.value)" style="' + PREM_BTN + '">' + optHtml + '</select>'
    +   '<button onclick="premToggleConfig()" style="' + PREM_BTN + '">⚙ Configuración</button>'
    +   '<button onclick="document.getElementById(\'premPdfInput\').click()" style="' + PREM_BTN + '">📄 Importar sueldos (PDF)</button>'
    +   '<button onclick="premExportarCSV()" style="' + PREM_BTN + '">⬇ CSV</button>'
    +   '<button onclick="premImprimirRecibos()" style="' + PREM_BTN + '">🖨 Recibos</button>'
    +   '<input type="file" id="premPdfInput" accept="application/pdf" style="display:none" onchange="premPdfImportar(this.files[0])">'
    + '</div>'
    + '</div>';

  html += '<div style="font-size:0.72rem;' + PREM_DIM + ';margin-bottom:12px">'
    + 'Liquidación de <b>' + premPeriodoLabel(pk) + '</b> — evalúa <b>' + premVentanaLabel(pk) + '</b>. '
    + 'Turnos y ventanilla salen solos de Estadísticas y la encuesta de la planilla de pacientes (ver respaldo abajo). '
    + 'El sueldo base es Sueldo A + B del bloque ' + premYmNombre(pk) + ' de Gastos y Pagos. '
    + 'El premio fijo de Marcelo sale del fondo antes de repartir.</div>';

  html += premFaltantesHtml(pk);
  html += premConfigPanelHtml(c.cfg);
  html += '<div id="premKpis">' + premKpisHtml(c) + '</div>';

  html += '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:12px;margin-top:6px">';
  d.roster.forEach(function (emp, i) { html += premCardHtml(pk, emp, i, c.res[i]); });
  html += '</div>';

  html += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin-top:14px">'
    + presChartCard("Premio final por empleada", "premChartRanking", Math.max(230, d.roster.length * 30))
    + presChartCard("Reparto del fondo", "premChartReparto")
    + '</div>';

  html += '<div id="premTabla">' + premTablaHtml(pk, c) + '</div>';
  html += premRespaldoHtml(pk);
  html += '</div>';

  cont.innerHTML = html;
  premInitCharts(c);
  if (window.lucide) lucide.createIcons();
}

function premFaltantesHtml(pk) {
  var f = premFaltantes(pk);
  var h = "";
  if (f.falta.length) {
    var porCampo = {};
    f.falta.forEach(function (x) { (porCampo[x.campo] = porCampo[x.campo] || []).push(premYmLabel(x.ym)); });
    var txt = Object.keys(porCampo).map(function (campo) {
      return '<b>' + PREM_AUTO_CAMPOS[campo].titulo + '</b>: ' + porCampo[campo].join(", ");
    }).join(" · ");
    h += '<div style="padding:8px 10px;margin-bottom:10px;border-radius:8px;background:rgba(201,147,58,.14);color:#8a5a12;font-size:0.74rem;display:flex;gap:10px;align-items:center;flex-wrap:wrap">'
      + '<span style="flex:1;min-width:220px">⚠ Falta importar en Estadísticas — ' + txt + '. Mientras tanto el promedio usa solo los meses cargados.</span>'
      + '<button style="' + PREM_BTN + '" onclick="renderEstadisticasCeot(\'' + f.falta[0].campo + '\')">Ir a Estadísticas →</button>'
      + '</div>';
  }
  var ins = premEncInsuficientes(pk);
  if (premEncError) {
    h += '<div style="padding:8px 10px;margin-bottom:10px;border-radius:8px;background:rgba(220,38,38,.10);color:#b13a2c;font-size:0.74rem">⚠ Encuesta de pacientes: ' + premEsc(premEncError)
      + (premEnc ? ' — se usan los datos leídos el ' + new Date(premEnc.ts).toLocaleString("es-AR") : '') + '.</div>';
  }
  if (premEnc && ins.length) {
    h += '<div style="padding:8px 10px;margin-bottom:10px;border-radius:8px;background:rgba(28,120,176,.10);color:#1c4f73;font-size:0.74rem">📋 Encuesta de pacientes con menos de ' + premLoad().config.encMin + ' respuestas en el período (no cuenta; su peso se reparte): '
      + ins.map(function (x) { return '<b>' + x.emp.nombre + '</b> (' + x.n + (premVars(x.emp).length === 1 ? ' — se carga a mano' : '') + ')'; }).join(", ")
      + '. Si querés que cuente, hay que juntar más encuestas antes de la liquidación.</div>';
  }
  if (f.pend.length) {
    h += '<div style="margin-bottom:10px;font-size:0.72rem;' + PREM_DIM + '">Meses que todavía no terminaron (se suman cuando importes su Excel): '
      + f.pend.map(premYmLabel).join(", ") + '.</div>';
  }
  return h;
}

/* ---------- REFRESH LIVIANO (no toca inputs, sólo recalcula y repinta lo derivado) ---------- */
function premRefreshLive() {
  var pk = premPeriodoActual;
  var d = premLoad();
  var c = premCalc(pk);
  var k = document.getElementById("premKpis");
  if (k) k.innerHTML = premKpisHtml(c);
  var t = document.getElementById("premTabla");
  if (t) t.innerHTML = premTablaHtml(pk, c);
  d.roster.forEach(function (emp, i) {
    var r = c.res[i];
    var badge = document.getElementById("premBadge_" + emp.id);
    if (badge) badge.outerHTML = premBadgeHtml(emp.id, r);
    var foot = document.getElementById("premFoot_" + emp.id);
    if (foot) foot.innerHTML = premFootInner(r);
    var sh = document.getElementById("premSueldoHint_" + emp.id);
    if (sh) sh.innerHTML = premSueldoHintHtml(pk, r.sInfo).replace("__EMP__", emp.id);
    r.crits.forEach(function (cr) {
      var cv = document.getElementById("premCV_" + emp.id + "_" + cr.v.campo);
      if (cv) cv.innerHTML = premCritValTxt(cr) + premCritSufijo(cr, emp, pk);
      var cp = document.getElementById("premPct_" + emp.id + "_" + cr.v.campo);
      if (cp) cp.innerHTML = premCritPctHtml(cr);
      var sl = document.getElementById("premSlider_" + emp.id + "_" + cr.v.campo);
      if (sl && cr.modo !== "directo") sl.value = Math.round(cr.val);
    });
  });
  premInitCharts(c);
}

function premKpisHtml(c) {
  var factorPct = c.factor * 100;
  var fondoSub = (c.cfg.fondoModo === "monto" ? "monto fijo" : c.cfg.fondoPct + "% de la nómina")
    + (c.totalFijo ? " · quedan " + fmt(c.fondoVar) + " para desempeño" : "");
  return '<div class="adm-kpis" style="flex-wrap:wrap">'
    + presKpi("Fondo disponible", fmt(c.fondo), fondoSub, "#1f3a2e")
    + presKpi("Premio fijo", fmt(c.totalFijo), "sale del fondo", "#7f77dd")
    + presKpi("Teórico desempeño", fmt(c.totalTeorico), "", "#c9933a")
    + presKpi("Total a pagar", fmt(c.totalPagar), "redondeo $" + c.cfg.redondeo, "#16a34a")
    + presKpi("Sueldos base", fmt(c.totalSueldos), c.res.filter(function (r) { return r.sueldo > 0; }).length + " con sueldo", "#1c78b0")
    + presKpi("Factor prorrateo", factorPct.toFixed(1) + "%", c.factor < 1 ? "el teórico supera el fondo" : "se paga sin ajuste", c.factor < 1 ? "#dc2626" : "#16a34a")
    + '</div>';
}

function premConfigPanelHtml(cfg) {
  var L = function (txt, inner) { return '<label style="font-size:0.72rem;display:flex;flex-direction:column;gap:3px">' + txt + inner + '</label>'; };
  return '<div id="premConfigPanel" style="display:none;background:var(--co-card,#fbf8f0);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;padding:14px;margin-bottom:14px">'
    + '<div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.4px;' + PREM_DIM + ';margin-bottom:10px">Configuración (afecta a todos los períodos)</div>'
    + '<div style="display:flex;gap:16px;flex-wrap:wrap;align-items:flex-end">'
    + L("Fondo", '<select id="premCfgFondoModo" onchange="premCfgAplicar()" style="' + PREM_INP + '"><option value="pct"' + (cfg.fondoModo === "pct" ? " selected" : "") + '>% de la nómina</option><option value="monto"' + (cfg.fondoModo === "monto" ? " selected" : "") + '>Monto fijo $</option></select>')
    + L("% nómina", '<input type="number" id="premCfgFondoPct" value="' + cfg.fondoPct + '" min="0" step="5" style="' + PREM_INP + ';width:80px" oninput="premCfgAplicar()">')
    + L("Monto fijo $", '<input type="number" id="premCfgFondoMonto" value="' + cfg.fondoMonto + '" min="0" step="10000" style="' + PREM_INP + ';width:130px" oninput="premCfgAplicar()">')
    + L("Umbral A ≥", '<input type="number" id="premCfgUmbralA" value="' + cfg.umbralA + '" min="0" max="100" style="' + PREM_INP + ';width:70px" oninput="premCfgAplicar()">')
    + L("Umbral B ≥", '<input type="number" id="premCfgUmbralB" value="' + cfg.umbralB + '" min="0" max="100" style="' + PREM_INP + ';width:70px" oninput="premCfgAplicar()">')
    + L("Tope A %", '<input type="number" id="premCfgTopeA" value="' + cfg.topeA + '" min="0" step="5" style="' + PREM_INP + ';width:70px" oninput="premCfgAplicar()">')
    + L("Tope B %", '<input type="number" id="premCfgTopeB" value="' + cfg.topeB + '" min="0" step="5" style="' + PREM_INP + ';width:70px" oninput="premCfgAplicar()">')
    + L("Tope C %", '<input type="number" id="premCfgTopeC" value="' + cfg.topeC + '" min="0" step="5" style="' + PREM_INP + ';width:70px" oninput="premCfgAplicar()">')
    + L("Redondeo $", '<input type="number" id="premCfgRedondeo" value="' + cfg.redondeo + '" min="1" step="100" style="' + PREM_INP + ';width:90px" oninput="premCfgAplicar()">')
    + L("Mín. respuestas encuesta", '<input type="number" id="premCfgEncMin" value="' + cfg.encMin + '" min="1" step="1" style="' + PREM_INP + ';width:90px" onchange="premCfgAplicar(true)">')
    + '</div></div>';
}

function premToggleConfig() {
  var p = document.getElementById("premConfigPanel");
  if (p) p.style.display = p.style.display === "none" ? "block" : "none";
}

function premCfgAplicar(repintar) {
  var d = premLoad();
  var g = function (id) { return document.getElementById(id); };
  d.config.fondoModo = g("premCfgFondoModo").value;
  d.config.fondoPct = parseFloat(g("premCfgFondoPct").value) || 0;
  d.config.fondoMonto = parseFloat(g("premCfgFondoMonto").value) || 0;
  d.config.umbralA = parseFloat(g("premCfgUmbralA").value) || 0;
  d.config.umbralB = parseFloat(g("premCfgUmbralB").value) || 0;
  d.config.topeA = parseFloat(g("premCfgTopeA").value) || 0;
  d.config.topeB = parseFloat(g("premCfgTopeB").value) || 0;
  d.config.topeC = parseFloat(g("premCfgTopeC").value) || 0;
  d.config.redondeo = parseFloat(g("premCfgRedondeo").value) || 1;
  d.config.encMin = Math.max(1, parseInt(g("premCfgEncMin").value, 10) || 1);
  premSave();
  if (repintar) { renderPremios(premPeriodoActual); premToggleConfig(); }
  else premRefreshLive();
}

function premBadgeHtml(empId, r) {
  var inner;
  if (r.sueldo <= 0) inner = '<span style="font-size:0.62rem;' + PREM_DIM + '">—</span>';
  else if (r.fijo) inner = '<span style="font-size:0.62rem;font-weight:700;padding:2px 7px;border-radius:20px;background:rgba(127,119,221,.18);color:#5b52c7">Fijo ' + r.fijoPct + '%</span>';
  else if (!r.asistOk) inner = '<span style="font-size:0.62rem;font-weight:700;padding:2px 7px;border-radius:20px;background:rgba(220,38,38,.15);color:#dc2626">Sin premio</span>';
  else {
    var bg = r.level === "A" ? "rgba(245,166,35,.18);color:#b26b00" : r.level === "B" ? "rgba(79,142,247,.18);color:#2563eb" : "rgba(100,116,139,.18);color:#475569";
    inner = '<span style="font-size:0.62rem;font-weight:700;padding:2px 7px;border-radius:20px;background:' + bg + '">Nivel ' + r.level + '</span>';
  }
  return '<span id="premBadge_' + empId + '">' + inner + '</span>';
}

function premFootInner(r) {
  if (r.fijo) {
    return '<span style="font-size:0.64rem;' + PREM_DIM + '">Premio fijo · ' + r.fijoPct + '% del sueldo</span>'
      + '<span style="font-size:0.64rem;' + PREM_DIM + '"><b style="color:#16a34a;font-size:0.92rem">' + fmt(r.final) + '</b></span>';
  }
  return '<span style="font-size:0.64rem;' + PREM_DIM + '">Puntaje <b style="color:var(--co-ink,#20241f);font-size:0.82rem">' + r.score.toFixed(1) + '%</b></span>'
    + '<span style="font-size:0.64rem;' + PREM_DIM + '">teórico ' + fmt(r.teorico) + ' &nbsp; <b style="color:#16a34a;font-size:0.92rem">' + fmt(r.final) + '</b></span>';
}

function premCardHtml(pk, emp, i, r) {
  var color = PREM_AV_COLORS[i % PREM_AV_COLORS.length];
  var st = r.st;

  var h = '<div style="background:var(--co-card,#fbf8f0);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;padding:12px">'
    + '<div style="display:flex;align-items:center;gap:9px;margin-bottom:10px">'
    +   '<div style="width:30px;height:30px;border-radius:50%;background:' + color + ';color:#fff;font-size:0.72rem;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0">' + emp.ini + '</div>'
    +   '<span style="font-weight:700;font-size:0.9rem;flex:1">' + emp.nombre + '</span>'
    +   premBadgeHtml(emp.id, r)
    +   '<button title="Imprimir recibo (PDF)" style="' + PREM_BTN + ';padding:2px 7px;font-size:0.7rem" onclick="premImprimirRecibos(\'' + emp.id + '\')">🖨</button>'
    + '</div>';

  h += '<label style="font-size:0.64rem;font-weight:600;text-transform:uppercase;letter-spacing:.3px;' + PREM_DIM + ';display:block;margin-bottom:3px">Sueldo base A + B (AR$)</label>'
    + '<input type="number" min="0" step="1000" value="' + (r.sueldo || "") + '" placeholder="0" style="' + PREM_INP + ';width:100%;margin-bottom:3px" '
    + 'oninput="premSetSueldo(\'' + emp.id + '\', this.value)">'
    + '<div id="premSueldoHint_' + emp.id + '" style="font-size:0.6rem;line-height:1.35;' + PREM_DIM + ';margin-bottom:8px">' + premSueldoHintHtml(pk, r.sInfo).replace("__EMP__", emp.id) + '</div>';

  if (r.fijo) {
    h += '<div style="font-size:0.72rem;display:flex;align-items:center;gap:6px;margin-bottom:6px">Premio fijo: '
      + '<input type="number" min="0" max="200" step="5" value="' + r.fijoPct + '" style="' + PREM_INP + ';width:64px;padding:3px 5px" oninput="premSetFijoPct(\'' + emp.id + '\', this.value)">'
      + '% del sueldo base</div>'
      + '<div style="font-size:0.66rem;' + PREM_DIM + ';margin-bottom:6px">No depende de ningún criterio. Sale del fondo antes de repartir entre las secretarias.</div>';
  } else {
    r.crits.forEach(function (cr) { h += premCritHtml(pk, emp, st, cr); });
    h += '<label style="display:flex;align-items:center;gap:6px;font-size:0.68rem;margin:8px 0 6px;cursor:pointer">'
      + '<input type="checkbox" ' + (st.asistOk ? "checked" : "") + ' onchange="premSetAsist(\'' + emp.id + '\', this.checked)"> Asistencia regular / sin sanción grave</label>';
  }

  h += '<div id="premFoot_' + emp.id + '" style="border-top:1px solid var(--co-line,#d9d0b8);margin-top:8px;padding-top:8px;display:flex;justify-content:space-between;align-items:baseline">'
    + premFootInner(r) + '</div>';

  h += '</div>';
  return h;
}

function premCritHtml(pk, emp, st, cr) {
  var v = cr.v, modo = cr.modo;
  var esAuto = premCampoAuto(v.campo);
  var opts = (esAuto ? [["auto", v.campo === "encuestas" ? "Auto (planilla)" : "Auto (Estadísticas)"]] : []).concat([["meses", "6 meses a mano"], ["directo", "Valor directo"]]);
  var sel = '<select style="' + PREM_INP + ';padding:2px 4px;font-size:0.62rem" onchange="premSetModo(\'' + emp.id + '\',\'' + v.campo + '\',this.value)">'
    + opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === modo ? " selected" : "") + '>' + o[1] + '</option>'; }).join("")
    + '</select>';

  var h = '<div style="margin-bottom:8px">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:0.66rem;' + PREM_DIM + ';margin-bottom:3px">'
    +   '<span>' + v.label + ' <span id="premPct_' + emp.id + '_' + v.campo + '">' + premCritPctHtml(cr) + '</span></span>'
    +   '<span id="premCV_' + emp.id + '_' + v.campo + '">' + premCritValTxt(cr) + premCritSufijo(cr, emp, pk) + '</span>'
    + '</div>'
    + '<div style="display:flex;align-items:center;gap:6px">';
  if (modo === "auto" && cr.enc) {
    h += '<div style="flex:1">' + premEncCardHtml(emp, cr) + '</div>';
  } else if (modo === "auto") {
    h += '<div style="flex:1">' + premAutoChipsHtml(pk, emp, v.campo) + '</div>';
  } else {
    h += '<input type="range" id="premSlider_' + emp.id + '_' + v.campo + '" min="0" max="100" value="' + Math.round(cr.val) + '" ' + (modo === "meses" ? "disabled" : "") + ' style="flex:1" oninput="premSetCrit(\'' + emp.id + '\',\'' + v.campo + '\',this.value)">';
  }
  h += sel + '</div>';
  if (cr.manual) {
    h += '<div style="display:flex;align-items:center;gap:6px;margin-top:4px">'
      + '<input type="range" min="0" max="100" value="' + Math.round(cr.val) + '" style="flex:1" oninput="premSetCritManual(\'' + emp.id + '\',\'' + v.campo + '\',this.value)">'
      + '<span style="font-size:0.62rem;color:#b13a2c">a mano</span></div>';
  }
  if (modo === "meses") h += premMesesHtml(pk, emp.id, v.campo, st);
  h += '</div>';
  return h;
}

// Los 6 meses del criterio automático, con el puntaje de cada uno. El title
// de cada chip muestra la cuenta completa (cantidad ÷ mejor del mes).
function premAutoChipsHtml(pk, emp, campo) {
  var det = premAutoDetalle(pk, campo);
  var a = premAutoEmp(det, emp);
  var unidad = det.A.unidad;
  return '<div style="display:flex;gap:3px;flex-wrap:wrap">' + a.filas.map(function (f) {
    var lbl = premYmLabel(f.ym), txt, bg, col, tip;
    if (!f.cargado) {
      txt = f.futuro ? "pend." : "falta";
      bg = f.futuro ? "rgba(100,116,139,.12)" : "rgba(220,38,38,.12)";
      col = f.futuro ? "#64748b" : "#b13a2c";
      tip = f.futuro ? "El mes todavía no terminó" : "Falta importar este mes en Estadísticas";
    } else {
      txt = f.pts != null ? Math.round(f.pts) : "—";
      bg = "rgba(28,120,176,.10)"; col = "var(--co-ink,#20241f)";
      tip = premN(f.cant) + " " + unidad + " ÷ " + premN(f.max) + (f.maxEmp ? " (" + f.maxEmp.nombre + ")" : "") + " × 100";
    }
    return '<span title="' + premEsc(tip) + '" style="font-size:0.6rem;padding:2px 5px;border-radius:5px;background:' + bg + ';color:' + col + ';white-space:nowrap">'
      + '<span style="' + PREM_DIM + '">' + lbl + '</span> <b>' + txt + '</b></span>';
  }).join("") + '</div>';
}

// Resumen de la encuesta en la tarjeta: respuestas, promedio y por nota.
function premEncCardHtml(emp, cr) {
  var e = cr.enc;
  if (!premEnc) return '<div style="font-size:0.64rem;' + PREM_DIM + '">' + (premEncError ? "⚠ " + premEsc(premEncError) : "Leyendo la planilla de encuestas…") + '</div>';
  var dist = [5, 4, 3, 2, 1].filter(function (k) { return e.dist[k]; }).map(function (k) { return k + "★ " + e.dist[k]; }).join(" · ");
  var h = '<div style="font-size:0.64rem;line-height:1.35">'
    + '<b>' + e.n + '</b> respuesta' + (e.n === 1 ? "" : "s") + (e.prom != null ? ' · prom. <b>' + e.prom.toFixed(2).replace(".", ",") + '★</b>' : "")
    + (dist ? ' <span style="' + PREM_DIM + '">(' + dist + ')</span>' : "") + '</div>';
  if (cr.manual) h += '<div style="font-size:0.62rem;color:#b13a2c">Menos de ' + e.min + ' respuestas y no hay otro criterio: cargá el puntaje a mano.</div>';
  else if (!cr.cuenta) h += '<div style="font-size:0.62rem;' + PREM_DIM + '">Menos de ' + e.min + ' respuestas: no cuenta; su ' + cr.v.pct + '% se reparte entre los otros criterios.</div>';
  return h;
}

function premMesesHtml(pk, empId, campo, st) {
  var c = st.crit[campo] || {};
  var meses = c.meses || ["", "", "", "", "", ""];
  var vent = premVentana(pk);
  var s = '<div id="premMeses_' + empId + '_' + campo + '" style="display:flex;gap:3px;margin-top:4px;flex-wrap:wrap">';
  for (var k = 0; k < 6; k++) {
    s += '<input type="number" min="0" max="100" placeholder="' + premYmLabel(vent[k]) + '" title="' + premYmLabel(vent[k]) + '" value="' + (meses[k] != null ? meses[k] : "") + '" '
      + 'style="' + PREM_INP + ';width:48px;padding:3px 4px;font-size:0.68rem" '
      + 'oninput="premSetMes(\'' + empId + '\',\'' + campo + '\',' + k + ',this.value)">';
  }
  s += '</div>';
  return s;
}

/* ---------- MUTACIONES ---------- */
function premSetSueldo(empId, val) {
  var st = premEmpState(premPeriodoActual, empId);
  st.sueldo = parseFloat(val) || 0;
  st.sueldoModo = "manual";
  premSave(); premRefreshLive();
}
function premSetFijoPct(empId, val) {
  var emp = premLoad().roster.filter(function (e) { return e.id === empId; })[0];
  if (!emp) return;
  emp.fijoPct = parseFloat(val) || 0;
  premSave(); premRefreshLive();
}
function premSetCrit(empId, campo, val) {
  premEmpState(premPeriodoActual, empId).crit[campo] = { modo: "directo", val: parseFloat(val) || 0 };
  premSave(); premRefreshLive();
}
// Puntaje a mano para cuando la encuesta automática no alcanza el mínimo y no
// hay otro criterio (Julieta). Sigue en modo auto: si llegan respuestas, se usan.
function premSetCritManual(empId, campo, val) {
  var st = premEmpState(premPeriodoActual, empId);
  st.crit[campo] = { modo: "auto", manual: parseFloat(val) || 0 };
  premSave(); premRefreshLive();
}
function premSetMes(empId, campo, idx, val) {
  var st = premEmpState(premPeriodoActual, empId);
  var c = st.crit[campo];
  if (!c || c.modo !== "meses") c = { modo: "meses", meses: ["", "", "", "", "", ""] };
  c.meses[idx] = (val === "" ? "" : (parseFloat(val) || 0));
  st.crit[campo] = c;
  premSave(); premRefreshLive();
}
// Cambia cómo se carga un criterio. Al pasar de "auto" a "6 meses a mano" se
// precargan los puntajes calculados, para corregir solo el mes que haga falta.
function premSetModo(empId, campo, modo) {
  var pk = premPeriodoActual;
  var emp = premLoad().roster.filter(function (e) { return e.id === empId; })[0];
  var st = premEmpState(pk, empId);
  var prevModo = premCritModo(st, campo);
  var actual = premCritVal(st, campo, emp, pk);
  if (modo === "auto") st.crit[campo] = { modo: "auto" };
  else if (modo === "meses") {
    var meses = ["", "", "", "", "", ""];
    if (prevModo === "auto" && campo === "encuestas") {
      var pm = premEncEmp(pk, emp).porMes;
      premVentana(pk).forEach(function (ym, k) {
        if (pm[ym] && pm[ym].n) meses[k] = Math.round(pm[ym].suma / pm[ym].n / 5 * 100);
      });
    } else if (prevModo === "auto" && PREM_AUTO_CAMPOS[campo]) {
      premAutoEmp(premAutoDetalle(pk, campo), emp).filas.forEach(function (f, k) {
        if (f.cargado && f.pts != null) meses[k] = Math.round(f.pts);
      });
    } else if (st.crit[campo] && Array.isArray(st.crit[campo].meses)) meses = st.crit[campo].meses;
    st.crit[campo] = { modo: "meses", meses: meses };
  } else st.crit[campo] = { modo: "directo", val: Math.round(actual) };
  premSave(); renderPremios(pk);
}
// Compatibilidad: el botón "6m" de versiones anteriores.
function premToggleMeses(empId, campo) {
  var st = premEmpState(premPeriodoActual, empId);
  premSetModo(empId, campo, premCritModo(st, campo) === "meses" ? "directo" : "meses");
}
function premSetAsist(empId, ok) {
  premEmpState(premPeriodoActual, empId).asistOk = !!ok;
  premSave(); premRefreshLive();
}

/* ---------- TABLA ---------- */
function premTablaHtml(pk, c) {
  var thS = "text-align:left;padding:6px 8px;font-size:0.62rem;text-transform:uppercase;letter-spacing:.3px;" + PREM_DIM + ";border-bottom:1px solid var(--co-line,#d9d0b8)";
  var tdS = "padding:6px 8px;font-size:0.76rem;border-bottom:1px solid var(--co-line,#d9d0b8)";
  var h = '<div style="margin-top:16px;background:var(--co-card,#fbf8f0);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;padding:12px;overflow-x:auto">'
    + '<div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.4px;' + PREM_DIM + ';margin-bottom:8px">Liquidación · ' + premPeriodoLabel(pk) + '</div>'
    + '<table style="width:100%;border-collapse:collapse;min-width:620px">'
    + '<tr><th style="' + thS + '">Empleada</th><th style="' + thS + '">Sueldo</th><th style="' + thS + '">Puntaje</th><th style="' + thS + '">Nivel</th><th style="' + thS + '">Tope</th><th style="' + thS + '">Teórico</th><th style="' + thS + '">Premio final</th><th style="' + thS + '">% s/sueldo</th></tr>';
  c.res.forEach(function (r) {
    var con = r.sueldo > 0;
    var pct = con ? (r.final / r.sueldo * 100).toFixed(1) + "%" : "—";
    var nivel = !con ? "—" : r.fijo ? "Fijo" : (r.asistOk ? "Nivel " + r.level : "Sin premio");
    var tope = !con ? "—" : r.fijo ? r.fijoPct + "% sueldo" : (r.asistOk ? Math.round(r.topePct * 100) + "%" : "—");
    h += '<tr>'
      + '<td style="' + tdS + '">' + r.emp.nombre + '</td>'
      + '<td style="' + tdS + '">' + (con ? fmt(r.sueldo) : "—") + '</td>'
      + '<td style="' + tdS + '">' + (con && !r.fijo ? r.score.toFixed(1) + "%" : "—") + '</td>'
      + '<td style="' + tdS + '">' + nivel + '</td>'
      + '<td style="' + tdS + '">' + tope + '</td>'
      + '<td style="' + tdS + '">' + (con ? fmt(r.teorico) : "—") + '</td>'
      + '<td style="' + tdS + ';color:#16a34a;font-weight:600">' + (con ? fmt(r.final) : "—") + '</td>'
      + '<td style="' + tdS + '">' + pct + '</td>'
      + '</tr>';
  });
  var totPct = c.totalSueldos > 0 ? (c.totalPagar / c.totalSueldos * 100).toFixed(1) + "%" : "—";
  h += '<tr>'
    + '<td style="' + tdS + ';font-weight:700">TOTAL</td>'
    + '<td style="' + tdS + ';font-weight:700">' + fmt(c.totalSueldos) + '</td>'
    + '<td style="' + tdS + '" colspan="3"></td>'
    + '<td style="' + tdS + ';font-weight:700">' + fmt(c.totalTeorico + c.totalFijo) + '</td>'
    + '<td style="' + tdS + ';font-weight:700;color:#16a34a">' + fmt(c.totalPagar) + '</td>'
    + '<td style="' + tdS + '">' + totPct + '</td>'
    + '</tr>';
  h += '</table></div>';
  return h;
}

/* ---------- RESPALDO ESTADÍSTICO ---------- */
// Todas las filas de un criterio automático: primero las que cobran premio
// (roster), después el resto que aparece en Estadísticas (Evelina, Suplencia,
// Médicos, etc.), que se muestran pero no cuentan para la referencia.
function premRespaldoFilas(det) {
  var vistos = {}, filas = [];
  det.elig.forEach(function (e) {
    var key = premEstKey(e);
    vistos[key] = 1;
    filas.push({ key: key, label: e.nombre, emp: e, elig: true });
  });
  var otros = {};
  det.meses.forEach(function (m) {
    if (!m.cargado) return;
    Object.keys(m.por).forEach(function (k) { if (!vistos[k]) otros[k] = (otros[k] || 0) + (m.por[k] || 0); });
  });
  // Quien está en Premios pero no se evalúa por este criterio (Julieta, Marcelo).
  var noEval = {};
  premLoad().roster.forEach(function (e) { if (det.elig.indexOf(e) === -1) noEval[premEstKey(e)] = e.nombre; });
  Object.keys(otros).sort(function (a, b) { return otros[b] - otros[a]; }).forEach(function (k) {
    var label = noEval[k] || ((typeof estSecLabel === "function") ? estSecLabel(k) : premEsc(k));
    filas.push({ key: k, label: label, elig: false, nota: noEval[k] ? "no se evalúa por este criterio" : "no cobra premio" });
  });
  return filas;
}

function premRespaldoTablaHtml(pk, campo) {
  var det = premAutoDetalle(pk, campo);
  var filas = premRespaldoFilas(det);
  var thS = "padding:5px 7px;font-size:0.62rem;text-transform:uppercase;letter-spacing:.3px;" + PREM_DIM + ";border-bottom:1px solid var(--co-line,#d9d0b8);text-align:right;white-space:nowrap";
  var tdS = "padding:4px 7px;font-size:0.74rem;border-bottom:1px solid var(--co-line,#d9d0b8);text-align:right;white-space:nowrap";
  var fijo = "position:sticky;left:0;background:var(--co-card,#fbf8f0);text-align:left";

  var h = '<table style="width:100%;border-collapse:collapse;min-width:720px"><tr>'
    + '<th style="' + thS + ';' + fijo + '">Secretaria</th>';
  det.meses.forEach(function (m) {
    h += '<th style="' + thS + '">' + premYmLabel(m.ym) + (m.cargado ? "" : '<br><span style="text-transform:none;color:' + (m.futuro ? "#64748b" : "#b13a2c") + '">' + (m.futuro ? "pendiente" : "falta") + '</span>') + '</th>';
  });
  h += '<th style="' + thS + '">Total</th><th style="' + thS + '">Puntaje (prom.)</th></tr>';

  filas.forEach(function (f) {
    var tot = 0, a = f.elig ? premAutoEmp(det, f.emp) : null;
    var row = '<td style="' + tdS + ';' + fijo + ';font-weight:600' + (f.elig ? "" : ";opacity:.6") + '">' + f.label
      + (f.elig ? "" : ' <span style="font-weight:400;font-size:0.62rem;' + PREM_DIM + '">· ' + f.nota + '</span>') + '</td>';
    det.meses.forEach(function (m, k) {
      if (!m.cargado) { row += '<td style="' + tdS + ';' + PREM_DIM + '">—</td>'; return; }
      var cant = m.por[f.key] || 0;
      tot += cant;
      var ptsTxt = "";
      if (f.elig) {
        var p = a.filas[k].pts;
        var esMax = m.maxEmp && m.maxEmp === f.emp;
        ptsTxt = '<div style="font-size:0.62rem;color:' + (esMax ? "#16a34a" : "#1c78b0") + ';font-weight:' + (esMax ? 700 : 400) + '">' + (p != null ? p.toFixed(1) + " pts" : "—") + '</div>';
      }
      row += '<td style="' + tdS + (f.elig ? "" : ";opacity:.6") + '">' + premN(cant) + ptsTxt + '</td>';
    });
    row += '<td style="' + tdS + ';font-weight:700' + (f.elig ? "" : ";opacity:.6") + '">' + premN(tot) + '</td>'
      + '<td style="' + tdS + ';font-weight:700;color:#1c78b0">' + (f.elig ? (a.prom != null ? a.prom.toFixed(1) : "—") : "") + '</td>';
    h += '<tr>' + row + '</tr>';
  });

  var ref = '<td style="' + tdS + ';' + fijo + ';font-weight:700;background:rgba(22,163,74,.08)">Referencia = 100<br><span style="font-weight:400;font-size:0.62rem;' + PREM_DIM + '">mejor del mes entre las que cobran</span></td>';
  var totM = '<td style="' + tdS + ';' + fijo + ';font-weight:700">Total del mes (todos)</td>';
  var gran = 0;
  det.meses.forEach(function (m) {
    ref += '<td style="' + tdS + ';background:rgba(22,163,74,.08)">' + (m.cargado ? '<b>' + premN(m.max) + '</b><div style="font-size:0.62rem;color:#16a34a">' + (m.maxEmp ? m.maxEmp.nombre : "—") + '</div>' : "—") + '</td>';
    totM += '<td style="' + tdS + ';font-weight:700">' + (m.cargado ? premN(m.total) : "—") + '</td>';
    if (m.cargado) gran += m.total || 0;
  });
  ref += '<td style="' + tdS + ';background:rgba(22,163,74,.08)"></td><td style="' + tdS + ';background:rgba(22,163,74,.08)"></td>';
  totM += '<td style="' + tdS + ';font-weight:700">' + premN(gran) + '</td><td style="' + tdS + '"></td>';
  h += '<tr>' + ref + '</tr><tr>' + totM + '</tr></table>';
  return h;
}

function premRespaldoHtml(pk) {
  var h = '<div style="margin-top:16px;background:var(--co-card,#fbf8f0);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;padding:12px">'
    + '<div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.4px;' + PREM_DIM + ';margin-bottom:4px">Respaldo estadístico · ' + premVentanaLabel(pk) + '</div>'
    + '<div style="font-size:0.72rem;' + PREM_DIM + ';margin-bottom:10px">Cantidades tal cual salen de Estadísticas (Asignación de turnos y Atención en ventanilla), sin recortar a nadie. '
    + '<b>Puntaje del mes</b> = cantidad ÷ la mejor del mes entre las que cobran premio × 100. '
    + '<b>Puntaje del criterio</b> = promedio de los meses cargados. Las filas grises no cobran premio y no cuentan para la referencia. '
    + 'Si una empleada está en "6 meses a mano" o "Valor directo", su premio usa lo cargado a mano y no esta tabla.</div>';
  h += premSueldosRespaldoHtml(pk);
  Object.keys(PREM_AUTO_CAMPOS).forEach(function (campo) {
    var A = PREM_AUTO_CAMPOS[campo];
    h += '<div style="font-size:0.78rem;font-weight:700;margin:12px 0 6px">' + A.titulo + ' <span style="font-weight:400;font-size:0.7rem;' + PREM_DIM + '">(' + A.unidad + ')</span></div>'
      + '<div style="overflow-x:auto">' + premRespaldoTablaHtml(pk, campo) + '</div>';
  });
  h += premEncRespaldoHtml(pk);
  h += '</div>';
  return h;
}

function premSueldosRespaldoHtml(pk) {
  var c = premCalc(pk);
  var thS = "padding:5px 7px;font-size:0.62rem;text-transform:uppercase;letter-spacing:.3px;" + PREM_DIM + ";border-bottom:1px solid var(--co-line,#d9d0b8);text-align:right;white-space:nowrap";
  var tdS = "padding:4px 7px;font-size:0.74rem;border-bottom:1px solid var(--co-line,#d9d0b8);text-align:right;white-space:nowrap";
  var S = premSueldosLeerCache();
  var h = '<div style="font-size:0.78rem;font-weight:700;margin:4px 0 4px">Sueldo base</div>'
    + '<div style="font-size:0.7rem;' + PREM_DIM + ';margin-bottom:6px">Fuente: <a href="https://docs.google.com/spreadsheets/d/' + (typeof GP_SHEET_ID !== "undefined" ? GP_SHEET_ID : "") + '/edit" target="_blank" rel="noopener">planilla "Gastos y Pagos CEOT"</a>'
    + (S ? ', leída el ' + new Date(S.ts).toLocaleString("es-AR") : ' (todavía no se pudo leer)')
    + '. Base = Sueldo A + Sueldo B del bloque ' + premYmNombre(pk) + '; si ahí no está o figura en 0, el último bloque anterior con sueldo.</div>'
    + '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;min-width:620px"><tr>'
    + '<th style="' + thS + ';text-align:left">Empleada</th><th style="' + thS + ';text-align:left">Bloque usado</th><th style="' + thS + '">Sueldo A</th><th style="' + thS + '">Sueldo B</th><th style="' + thS + '">Base del premio</th><th style="' + thS + ';text-align:left">Origen</th></tr>';
  c.res.forEach(function (r) {
    var i = r.sInfo, p = i.plan;
    h += '<tr><td style="' + tdS + ';text-align:left;font-weight:600">' + r.emp.nombre + '</td>'
      + '<td style="' + tdS + ';text-align:left">' + (p ? premYmNombre(p.ym) + (p.delBloque ? '' : ' <span style="color:#8a5a12">(' + (p.motivo === "cero" ? premYmNombre(pk) + ' en 0' : premYmNombre(pk) + ' sin cargar') + ')</span>') : '—') + '</td>'
      + '<td style="' + tdS + '">' + (p ? fmt(p.sa) : '—') + '</td>'
      + '<td style="' + tdS + '">' + (p ? fmt(p.sb) : '—') + '</td>'
      + '<td style="' + tdS + ';font-weight:700">' + (r.sueldo ? fmt(r.sueldo) : '—') + '</td>'
      + '<td style="' + tdS + ';text-align:left;font-size:0.68rem">' + (i.manual ? '<span style="color:#c9933a">a mano</span>' : (p ? '<span style="color:#16a34a">planilla</span>' : '<span style="color:#b13a2c">sin dato</span>')) + '</td></tr>';
  });
  return h + '</table></div>';
}

// Filas de la encuesta: primero las que se evalúan por encuesta, después
// cualquier otro nombre que aparezca en la planilla.
function premEncFilas(pk, det) {
  var filas = [], vistos = {};
  premLoad().roster.forEach(function (e) {
    if (premEsFijo(e) || !premVars(e).some(function (v) { return v.campo === "encuestas"; })) return;
    var k = premNorm(e.nombre);
    vistos[k] = 1;
    filas.push({ key: k, label: e.nombre, emp: e, elig: true });
  });
  Object.keys(det.porKey).forEach(function (k) {
    if (!vistos[k]) filas.push({ key: k, label: det.porKey[k].label, elig: false });
  });
  return filas;
}

function premEncRespaldoHtml(pk) {
  var det = premEncDetalle(pk);
  var thS = "padding:5px 7px;font-size:0.62rem;text-transform:uppercase;letter-spacing:.3px;" + PREM_DIM + ";border-bottom:1px solid var(--co-line,#d9d0b8);text-align:right;white-space:nowrap";
  var tdS = "padding:4px 7px;font-size:0.74rem;border-bottom:1px solid var(--co-line,#d9d0b8);text-align:right;white-space:nowrap";
  var fijo = "position:sticky;left:0;background:var(--co-card,#fbf8f0);text-align:left";
  var star = function (x) { return x.toFixed(2).replace(".", ",") + "★"; };

  var h = '<div style="font-size:0.78rem;font-weight:700;margin:16px 0 4px">Encuesta de pacientes <span style="font-weight:400;font-size:0.7rem;' + PREM_DIM + '">(nota 1 a 5)</span></div>'
    + '<div style="font-size:0.7rem;' + PREM_DIM + ';margin-bottom:6px">Fuente: <a href="https://docs.google.com/spreadsheets/d/' + PREM_ENC_SHEET_ID + '/edit" target="_blank" rel="noopener">planilla "Encuestas por secretaria"</a>'
    + (premEnc ? ', leída el ' + new Date(premEnc.ts).toLocaleString("es-AR") : ' (todavía no se pudo leer)') + '. '
    + 'Puntaje = promedio de estrellas ÷ 5 × 100, con todas las respuestas del período juntas. Con menos de ' + det.min + ' respuestas no cuenta.</div>';
  if (!premEnc) return h + '<div style="font-size:0.74rem;' + PREM_DIM + '">' + (premEncError ? "⚠ " + premEsc(premEncError) : "Leyendo la planilla…") + '</div>';

  h += '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;min-width:820px"><tr><th style="' + thS + ';' + fijo + '">Secretaria</th>';
  det.meses.forEach(function (ym) { h += '<th style="' + thS + '">' + premYmLabel(ym) + '</th>'; });
  h += '<th style="' + thS + '">Resp.</th>';
  [5, 4, 3, 2, 1].forEach(function (k) { h += '<th style="' + thS + '">' + k + '★</th>'; });
  h += '<th style="' + thS + '">Prom.</th><th style="' + thS + '">Puntaje</th><th style="' + thS + ';text-align:left">Estado</th></tr>';

  var filas = premEncFilas(pk, det);
  filas.forEach(function (f) {
    var o = det.porKey[f.key] || { n: 0, suma: 0, dist: [0, 0, 0, 0, 0, 0], porMes: {} };
    var op = f.elig ? "" : ";opacity:.6";
    var row = '<td style="' + tdS + ';' + fijo + ';font-weight:600' + op + '">' + premEsc(f.label)
      + (f.elig ? "" : ' <span style="font-weight:400;font-size:0.62rem;' + PREM_DIM + '">· no se evalúa por encuesta</span>') + '</td>';
    det.meses.forEach(function (ym) {
      var pm = o.porMes[ym];
      row += '<td style="' + tdS + op + '">' + (pm ? pm.n + '<div style="font-size:0.62rem;color:#1c78b0">' + star(pm.suma / pm.n) + '</div>' : '<span style="' + PREM_DIM + '">—</span>') + '</td>';
    });
    row += '<td style="' + tdS + ';font-weight:700' + op + '">' + o.n + '</td>';
    [5, 4, 3, 2, 1].forEach(function (k) { row += '<td style="' + tdS + op + (k < 5 && o.dist[k] ? ';color:#b13a2c;font-weight:700' : '') + '">' + (o.dist[k] || "·") + '</td>'; });
    var prom = o.n ? o.suma / o.n : null;
    row += '<td style="' + tdS + op + '">' + (prom != null ? star(prom) : "—") + '</td>'
      + '<td style="' + tdS + ';font-weight:700;color:#1c78b0' + op + '">' + (prom != null ? (prom / 5 * 100).toFixed(1) : "—") + '</td>';
    var estado = "";
    if (f.elig) {
      var cr = premCritsEmp(f.emp, premEmpState(pk, f.emp.id), pk).filter(function (c) { return c.v.campo === "encuestas"; })[0];
      if (cr.modo !== "auto") estado = '<span style="color:#c9933a">cargada a mano (no usa la planilla)</span>';
      else if (cr.manual) estado = '<span style="color:#b13a2c">menos de ' + det.min + ': a mano</span>';
      else if (!cr.cuenta) estado = '<span style="' + PREM_DIM + '">menos de ' + det.min + ': no cuenta</span>';
      else estado = '<span style="color:#16a34a">cuenta</span>';
    }
    row += '<td style="' + tdS + ';text-align:left;font-size:0.68rem">' + estado + '</td>';
    h += '<tr>' + row + '</tr>';
  });
  if (det.sinSec.n) {
    h += '<tr><td style="' + tdS + ';' + fijo + ';opacity:.6" colspan="' + (det.meses.length + 1) + '">Sin secretaria elegida <span style="font-size:0.62rem;' + PREM_DIM + '">· no se asignan a nadie</span></td>'
      + '<td style="' + tdS + ';opacity:.6">' + det.sinSec.n + '</td><td colspan="8"></td></tr>';
  }
  h += '</table></div>';

  h += '<div style="font-size:0.72rem;font-weight:700;margin:12px 0 4px">Respuestas con nota menor a 5 en el período (' + det.bajas.length + ')</div>';
  if (!det.bajas.length) h += '<div style="font-size:0.72rem;' + PREM_DIM + '">Ninguna: todas las respuestas del período son 5★.</div>';
  else {
    h += '<div style="display:flex;flex-direction:column;gap:4px">' + det.bajas.map(function (b) {
      return '<div style="font-size:0.72rem;padding:5px 8px;border-radius:6px;background:rgba(220,38,38,.06)">'
        + '<b>' + premEsc(b.f) + '</b> · ' + premEsc(premEncKey(b.sec) ? premEncKey(b.sec).charAt(0).toUpperCase() + premEncKey(b.sec).slice(1) : "sin secretaria")
        + ' · <b style="color:#b13a2c">' + b.nota + '★</b> — ' + (b.obs ? '“' + premEsc(b.obs) + '”' : '<i style="' + PREM_DIM + '">sin comentario</i>') + '</div>';
    }).join("") + '</div>';
  }
  return h;
}

/* ---------- CHARTS ---------- */
function premInitCharts(c) {
  ["premChartRanking", "premChartReparto"].forEach(function (id) {
    if (premChartInstances[id]) { premChartInstances[id].destroy(); delete premChartInstances[id]; }
  });
  if (!window.Chart) return;
  var dark = document.documentElement.getAttribute("data-theme") === "dark";
  var gridColor = dark ? "rgba(241,237,226,.08)" : "rgba(32,36,31,.08)";
  Chart.defaults.color = dark ? "rgba(241,237,226,.75)" : "#20241f";

  var conSueldo = c.res.filter(function (r) { return r.sueldo > 0; });

  var rk = document.getElementById("premChartRanking");
  if (rk) {
    premChartInstances.premChartRanking = new Chart(rk, {
      type: "bar",
      data: {
        labels: conSueldo.map(function (r) { return r.emp.nombre; }),
        datasets: [{ label: "Premio final", data: conSueldo.map(function (r) { return r.final; }), backgroundColor: conSueldo.map(function (r) { return r.fijo ? "#7f77dd" : "#16a34a"; }), borderRadius: 4 }]
      },
      options: {
        indexAxis: "y", responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (x) { return fmt(x.parsed.x); } } } },
        scales: { x: { grid: { color: gridColor }, ticks: { callback: function (v) { return fmt(v); } } }, y: { grid: { display: false }, ticks: { autoSkip: false } } }
      }
    });
  }

  var rp = document.getElementById("premChartReparto");
  if (rp) {
    var conPremio = conSueldo.filter(function (r) { return r.final > 0; });
    premChartInstances.premChartReparto = new Chart(rp, {
      type: "doughnut",
      data: {
        labels: conPremio.map(function (r) { return r.emp.nombre; }),
        datasets: [{ data: conPremio.map(function (r) { return r.final; }), backgroundColor: conPremio.map(function (r) { return PREM_AV_COLORS[c.res.indexOf(r) % PREM_AV_COLORS.length]; }) }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "right", labels: { boxWidth: 10, font: { size: 10 } } }, tooltip: { callbacks: { label: function (x) { return x.label + ": " + fmt(x.parsed); } } } }
      }
    });
  }
}

/* ---------- EXPORT CSV ---------- */
function premCsvCelda(v) {
  var s = String(v == null ? "" : v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function premExportarCSV() {
  var pk = premPeriodoActual;
  var c = premCalc(pk);
  var rows = [["Empleada", "Sueldo neto", "Detalle criterios", "Puntaje", "Nivel", "Tope %", "Teorico", "Premio final", "% s/sueldo"]];
  c.res.forEach(function (r) {
    var detalle = r.fijo ? "Premio fijo " + r.fijoPct + "% del sueldo base" : r.crits.map(function (cr) {
      var modo = cr.manual ? "a mano (pocas encuestas)" : cr.modo === "auto" ? "auto" + (cr.enc ? ", " + cr.enc.n + " resp." : "") : cr.modo === "meses" ? "6m a mano" : "directo";
      if (!cr.cuenta) return cr.v.label + ": no cuenta (" + cr.enc.n + " resp.)";
      return cr.v.label + " (" + Math.round(cr.pctEf * 10) / 10 + "%): " + cr.val.toFixed(1) + " [" + modo + "]";
    }).join(" | ");
    rows.push([
      r.emp.nombre, r.sueldo, detalle,
      r.fijo ? "" : r.score.toFixed(1) + "%",
      r.fijo ? "Fijo" : (r.asistOk ? "Nivel " + r.level : "Sin premio"),
      r.fijo ? r.fijoPct : (r.asistOk ? Math.round(r.topePct * 100) : 0),
      r.teorico.toFixed(2), r.final.toFixed(2),
      r.sueldo > 0 ? (r.final / r.sueldo * 100).toFixed(1) + "%" : "-"
    ]);
  });
  rows.push(["TOTAL", c.totalSueldos.toFixed(2), "", "", "", "", (c.totalTeorico + c.totalFijo).toFixed(2), c.totalPagar.toFixed(2), ""]);
  rows.push(["Fondo", c.fondo.toFixed(2), "Premio fijo (sale del fondo): " + c.totalFijo.toFixed(2) + " | Factor prorrateo: " + (c.factor * 100).toFixed(1) + "%"]);

  // Respaldo: todas las cantidades mes a mes, con el puntaje de cada mes.
  Object.keys(PREM_AUTO_CAMPOS).forEach(function (campo) {
    var det = premAutoDetalle(pk, campo);
    rows.push([]);
    rows.push(["Respaldo: " + det.A.titulo + " (" + det.A.unidad + ") - puntaje = cantidad / mejor del mes entre las que cobran x 100"]);
    rows.push(["Secretaria"].concat(det.meses.map(function (m) { return premYmLabel(m.ym) + (m.cargado ? "" : (m.futuro ? " (pendiente)" : " (falta)")); })).concat(["Total", "Puntaje prom."]));
    premRespaldoFilas(det).forEach(function (f) {
      var a = f.elig ? premAutoEmp(det, f.emp) : null, tot = 0;
      var celdas = det.meses.map(function (m, k) {
        if (!m.cargado) return "";
        var cant = m.por[f.key] || 0; tot += cant;
        return f.elig && a.filas[k].pts != null ? cant + " (" + a.filas[k].pts.toFixed(1) + " pts)" : String(cant);
      });
      rows.push([String(f.label).replace(/<[^>]*>/g, "") + (f.elig ? "" : " (" + f.nota + ")")].concat(celdas).concat([tot, f.elig && a.prom != null ? a.prom.toFixed(1) : ""]));
    });
    rows.push(["Referencia = 100"].concat(det.meses.map(function (m) { return m.cargado ? m.max + (m.maxEmp ? " (" + m.maxEmp.nombre + ")" : "") : ""; })));
    rows.push(["Total del mes (todos)"].concat(det.meses.map(function (m) { return m.cargado ? m.total : ""; })));
  });

  // Respaldo del sueldo base.
  rows.push([]);
  rows.push(["Respaldo: sueldo base = Sueldo A + Sueldo B (planilla Gastos y Pagos, bloque " + premYmNombre(pk) + ")"]);
  rows.push(["Empleada", "Bloque usado", "Sueldo A", "Sueldo B", "Base", "Origen"]);
  c.res.forEach(function (r) {
    var p = r.sInfo.plan;
    rows.push([r.emp.nombre, p ? premYmNombre(p.ym) : "", p ? p.sa : "", p ? p.sb : "", r.sueldo, r.sInfo.manual ? "a mano" : (p ? "planilla" : "sin dato")]);
  });

  // Respaldo de la encuesta.
  var ed = premEncDetalle(pk);
  rows.push([]);
  rows.push(["Respaldo: Encuesta de pacientes (nota 1 a 5) - puntaje = promedio / 5 x 100; con menos de " + ed.min + " respuestas no cuenta"]);
  rows.push(["Secretaria"].concat(ed.meses.map(function (ym) { return premYmLabel(ym) + " (resp.)"; })).concat(["Respuestas", "5", "4", "3", "2", "1", "Promedio", "Puntaje"]));
  premEncFilas(pk, ed).forEach(function (f) {
    var o = ed.porKey[f.key] || { n: 0, suma: 0, dist: [0, 0, 0, 0, 0, 0], porMes: {} };
    rows.push([f.label + (f.elig ? "" : " (no se evalúa por encuesta)")]
      .concat(ed.meses.map(function (ym) { return o.porMes[ym] ? o.porMes[ym].n : 0; }))
      .concat([o.n, o.dist[5], o.dist[4], o.dist[3], o.dist[2], o.dist[1], o.n ? (o.suma / o.n).toFixed(2) : "", o.n ? (o.suma / o.n / 5 * 100).toFixed(1) : ""]));
  });
  if (ed.sinSec.n) rows.push(["Sin secretaria elegida"].concat(ed.meses.map(function () { return ""; })).concat([ed.sinSec.n]));
  rows.push([]);
  rows.push(["Respuestas con nota menor a 5", "Fecha", "Secretaria", "Nota", "Comentario"]);
  ed.bajas.forEach(function (b) { rows.push(["", b.f, premEncKey(b.sec) || "sin secretaria", b.nota, b.obs]); });

  var csv = rows.map(function (r) { return r.map(premCsvCelda).join(","); }).join("\n");
  var a = document.createElement("a");
  a.href = "data:text/csv;charset=utf-8," + encodeURIComponent("﻿" + csv);
  a.download = "CEOT_Premios_" + pk + ".csv";
  a.click();
}

/* ---------- RECIBOS ---------- */
// Cada recibo lleva el detalle con que se calculó: criterios, puntaje mes a
// mes de turnos y ventanilla (cantidad y referencia) y el premio.
function premImprimirRecibos(empId) {
  var pk = premPeriodoActual;
  var c = premCalc(pk);
  var css = '.pr{font-family:"Segoe UI",Arial,sans-serif;color:#111;padding:1.4cm 2cm;width:21cm;box-sizing:border-box;page-break-after:always}'
    + '.pr:last-child{page-break-after:avoid}'
    + '.pr h1{font-size:13pt;text-align:center;border-bottom:2px solid #111;padding-bottom:6px;margin:0 0 4px}'
    + '.pr h2{font-size:10pt;margin:14px 0 4px}'
    + '.pr .sub{text-align:center;font-size:9pt;color:#555;margin-bottom:14px}'
    + '.pr table{width:100%;border-collapse:collapse;font-size:10pt}'
    + '.pr td,.pr th{padding:5px 8px;border:1px solid #ccc}'
    + '.pr th{background:#f2f2f2;font-size:8.5pt;text-align:left}'
    + '.pr .det td,.pr .det th{font-size:8.5pt;padding:3px 6px;text-align:right}'
    + '.pr .det td:first-child,.pr .det th:first-child{text-align:left}'
    + '.pr .nota{font-size:8pt;color:#555;margin-top:4px}'
    + '.pr .tot td{font-weight:700;font-size:12pt;border-top:2px solid #111}'
    + '.pr .firma{margin-top:50px;display:flex;justify-content:space-around;font-size:9pt;text-align:center}';
  var body = "";
  c.res.forEach(function (r) {
    if (r.sueldo <= 0 || (empId && r.emp.id !== empId)) return;
    var h = '<div class="pr"><h1>CEOT · Premio por Desempeño</h1>'
      + '<div class="sub">Clínica de Traumatología Colón — ' + premPeriodoLabel(pk) + ' · evalúa ' + premVentanaLabel(pk) + '</div>'
      + '<table>'
      + '<tr><td>Empleada</td><td>' + r.emp.nombre + '</td></tr>'
      + '<tr><td>Sueldo de referencia' + (!r.sInfo.manual && r.sInfo.plan ? ' (Sueldo A ' + fmt(r.sInfo.plan.sa) + ' + Sueldo B ' + fmt(r.sInfo.plan.sb) + ', ' + premYmNombre(r.sInfo.plan.ym) + ')' : '') + '</td><td>' + fmt(r.sueldo) + '</td></tr>';
    if (r.fijo) {
      h += '<tr><td>Premio fijo</td><td>' + r.fijoPct + '% del sueldo base</td></tr>';
    } else {
      r.crits.forEach(function (cr) {
        var pesa = Math.round(cr.pctEf * 10) / 10;
        if (!cr.cuenta) {
          h += '<tr><td>' + cr.v.label + ' — ' + cr.enc.n + ' respuesta' + (cr.enc.n === 1 ? '' : 's') + ' (mínimo ' + cr.enc.min + ')</td><td>no cuenta: su peso pasa a los otros criterios</td></tr>';
          return;
        }
        var modo = cr.manual ? "cargado a mano (menos de " + cr.enc.min + " encuestas)"
          : cr.modo === "auto" ? (cr.enc ? cr.enc.n + " encuestas, promedio " + cr.enc.prom.toFixed(2).replace(".", ",") + "★" : "según Estadísticas")
          : "cargado a mano";
        h += '<tr><td>' + cr.v.label + ' (pesa ' + String(pesa).replace(".", ",") + '%) — ' + modo + '</td><td>' + cr.val.toFixed(1) + ' pts</td></tr>';
      });
      h += '<tr><td>Puntaje total</td><td>' + r.score.toFixed(1) + '%</td></tr>'
        + '<tr><td>Nivel</td><td>' + (r.asistOk ? "Nivel " + r.level + " (tope " + Math.round(r.topePct * 100) + "% del sueldo)" : "Sin premio (asistencia / sanción)") + '</td></tr>';
      if (c.factor < 1) h += '<tr><td>Ajuste por fondo disponible</td><td>' + (c.factor * 100).toFixed(1) + '%</td></tr>';
    }
    h += '<tr class="tot"><td>PREMIO A COBRAR</td><td>' + fmt(r.final) + '</td></tr></table>';

    var autos = r.crits.filter(function (cr) { return cr.modo === "auto" && !cr.enc; });
    if (autos.length) {
      var dets = autos.map(function (cr) { return { cr: cr, det: premAutoDetalle(pk, cr.v.campo) }; });
      h += '<h2>Detalle mes a mes</h2><table class="det"><tr><th>Mes</th>';
      dets.forEach(function (x) { h += '<th>' + x.cr.v.label + '<br>cantidad / mejor del mes</th><th>pts</th>'; });
      h += '</tr>';
      premVentana(pk).forEach(function (ym, k) {
        h += '<tr><td>' + premYmLabel(ym) + '</td>';
        dets.forEach(function (x) {
          var f = premAutoEmp(x.det, r.emp).filas[k];
          if (!f.cargado) h += '<td>' + (f.futuro ? "pendiente" : "sin datos") + '</td><td>—</td>';
          else h += '<td>' + premN(f.cant) + ' / ' + premN(f.max) + '</td><td>' + (f.pts != null ? f.pts.toFixed(1) : "—") + '</td>';
        });
        h += '</tr>';
      });
      h += '</table><div class="nota">Puntaje del mes = cantidad ÷ la mejor del mes entre las secretarias que cobran premio × 100. El puntaje del criterio es el promedio de los meses con datos. Fuente: Estadísticas CEOT.</div>';
    }
    h += '<div class="firma"><div>_______________________<br>Firma empleada</div><div>_______________________<br>Firma CEOT</div></div>'
      + '</div>';
    body += h;
  });
  if (!body) { alert("No hay empleadas con sueldo cargado."); return; }
  var w = window.open("", "_blank", "width=900,height=700");
  w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Recibos Premios ' + pk + '</title><style>' + css + '</style></head><body>' + body + '<' + 'script>window.onload=function(){window.print()}<' + '/script></body></html>');
  w.document.close();
}

/* ---------- AVISO EN "TAREAS DE HOY" ---------- */
// En marzo/abril y septiembre/octubre: avisa qué meses faltan importar en
// Estadísticas para la liquidación que viene, y en el mes de liquidación
// recuerda cargar los sueldos.
function premAvisoTareas() {
  var now = new Date(), m = now.getMonth() + 1, y = now.getFullYear();
  if ([3, 4, 9, 10].indexOf(m) === -1) return null;
  var pk = y + "-" + (m <= 4 ? "04" : "10");
  premEstAsegurar();
  var f = premFaltantes(pk);
  var fn = "renderPremios('" + pk + "')";
  var partes = [];
  if (f.falta.length) {
    var meses = {};
    f.falta.forEach(function (x) { meses[x.ym] = 1; });
    partes.push("falta importar en Estadísticas (turnos/ventanilla) " + Object.keys(meses).sort().map(premYmLabel).join(", "));
  }
  if (premEncLeerCache()) {
    var ins = premEncInsuficientes(pk);
    if (ins.length) partes.push("encuestas de pacientes con menos de " + premLoad().config.encMin + " respuestas: " + ins.map(function (x) { return x.emp.nombre + " (" + x.n + ")"; }).join(", "));
  }
  if (partes.length) return { ico: "🏆", txt: "Premios " + premPeriodoLabel(pk) + ": " + partes.join(" · "), fn: fn, lbl: "Ver" };
  if (m === 4 || m === 10) {
    var S = premSueldosLeerCache();
    if (S && !premBloqueCargado(pk)) return { ico: "🏆", txt: "Premios " + premPeriodoLabel(pk) + ": todavía no está el bloque " + premYmNombre(pk) + " de sueldos en Gastos y Pagos (se usa el anterior)", fn: fn, lbl: "Ver" };
    var hay = premLoad().roster.some(function (e) { return premSueldoInfo(pk, e, premEmpState(pk, e.id)).monto > 0; });
    if (!hay) return { ico: "🏆", txt: "Premios " + premPeriodoLabel(pk) + ": las estadísticas están completas, falta cargar los sueldos y liquidar", fn: fn, lbl: "Ver" };
  }
  return null;
}

/* ---------- IMPORT PDF ---------- */
async function premPdfImportar(file) {
  if (!file) return;
  if (!window.pdfjsLib) { alert("pdf.js no está disponible."); return; }
  var lineas;
  try { lineas = await facTextoAPaginas(file); }
  catch (e) { alert("No se pudo leer el PDF: " + e.message); return; }

  var d = premLoad();
  var reMonto = /\$?\s*\d{1,3}(?:\.\d{3})+(?:,\d{2})?|\$?\s*\d+,\d{2}/g;
  var montosDe = function (txt) {
    var ms = (txt || "").match(reMonto);
    if (!ms) return [];
    return ms.map(function (x) { return parsearMontoImp(x); }).filter(function (v) { return v > 1000; });
  };
  var detect = d.roster.map(function (emp) {
    var nn = premNorm(emp.nombre);
    var hit = null, hitLinea = "";
    for (var k = 0; k < lineas.length; k++) {
      if (premNorm(lineas[k]).indexOf(nn) === -1) continue;
      hitLinea = lineas[k];
      // montos de la MISMA línea (nunca de la siguiente, para no tomar el de otra persona)
      var vals = montosDe(lineas[k]);
      if (!vals.length) vals = montosDe(lineas[k + 1] || ""); // sólo si esta línea no tiene ninguno
      if (vals.length) { hit = Math.max.apply(null, vals); break; }
    }
    return { emp: emp, val: hit, linea: hitLinea };
  });

  var rowsHtml = detect.map(function (x) {
    var ok = x.val != null;
    return '<tr style="' + (ok ? "" : "background:rgba(245,166,35,.12)") + '">'
      + '<td style="padding:5px 8px;border-bottom:1px solid var(--co-line,#d9d0b8)">' + x.emp.nombre + '</td>'
      + '<td style="padding:5px 8px;border-bottom:1px solid var(--co-line,#d9d0b8);font-size:0.68rem;color:var(--co-ink-dim,#6b6a5a);max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + (x.linea ? x.linea.replace(/</g, "&lt;") : "<i>sin coincidencia</i>") + '</td>'
      + '<td style="padding:5px 8px;border-bottom:1px solid var(--co-line,#d9d0b8)"><input type="number" min="0" step="1000" data-emp="' + x.emp.id + '" class="premPdfVal" value="' + (ok ? x.val : "") + '" style="' + PREM_INP + ';width:120px"></td>'
      + '</tr>';
  }).join("");

  var ov = document.createElement("div");
  ov.id = "premPdfOverlay";
  ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px";
  ov.innerHTML = '<div style="background:var(--co-bg,#f2ecda);border:1px solid var(--co-line,#d9d0b8);border-radius:12px;padding:18px;max-width:640px;width:100%;max-height:85vh;overflow:auto;color:var(--co-ink,#20241f)">'
    + '<div style="font-weight:700;font-size:0.95rem;margin-bottom:4px">Sueldos detectados en el PDF</div>'
    + '<div style="font-size:0.72rem;color:var(--co-ink-dim,#6b6a5a);margin-bottom:12px">Revisá y corregí lo que haga falta. Se aplican al período <b>' + premPeriodoLabel(premPeriodoActual) + '</b>. Las filas amarillas no se encontraron.</div>'
    + '<table style="width:100%;border-collapse:collapse;font-size:0.8rem"><tr><th style="text-align:left;padding:5px 8px;border-bottom:1px solid var(--co-line,#d9d0b8);font-size:0.62rem;text-transform:uppercase;color:var(--co-ink-dim,#6b6a5a)">Empleada</th><th style="text-align:left;padding:5px 8px;border-bottom:1px solid var(--co-line,#d9d0b8);font-size:0.62rem;text-transform:uppercase;color:var(--co-ink-dim,#6b6a5a)">Línea del PDF</th><th style="text-align:left;padding:5px 8px;border-bottom:1px solid var(--co-line,#d9d0b8);font-size:0.62rem;text-transform:uppercase;color:var(--co-ink-dim,#6b6a5a)">Sueldo neto</th></tr>' + rowsHtml + '</table>'
    + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">'
    +   '<button style="' + PREM_BTN + '" onclick="document.getElementById(\'premPdfOverlay\').remove()">Cancelar</button>'
    +   '<button style="' + PREM_BTN + ';background:#16a34a;color:#fff;border-color:#16a34a" onclick="premPdfAplicar()">Aplicar</button>'
    + '</div></div>';
  document.body.appendChild(ov);
  var inp = document.getElementById("premPdfInput");
  if (inp) inp.value = "";
}

function premPdfAplicar() {
  var inputs = document.querySelectorAll(".premPdfVal");
  inputs.forEach(function (inp) {
    var v = parseFloat(inp.value);
    if (!isNaN(v) && v > 0) {
      var st = premEmpState(premPeriodoActual, inp.getAttribute("data-emp"));
      st.sueldo = v; st.sueldoModo = "manual";
    }
  });
  premSave();
  var ov = document.getElementById("premPdfOverlay");
  if (ov) ov.remove();
  renderPremios(premPeriodoActual);
}


// ══════ PERFIL QUIRÚRGICO ═════════════════════════════════════════════
// Complejidad NUN, cirujanos, obra social y ART/resto ahora salen EN VIVO
// del importador de Cirugías (estImportarCirugias/estCxPerfilQuirurgicoLive
// en estadisticas.js) apenas Marcelo carga ahí el Excel "TRAUMATO <mes>" de
// cada mes — ver presPerfilDatos() más abajo. Material/ortopedias NO tiene
// fuente automática (esa columna no existe en el Excel de TRAUMATO, viene de
// un reporte aparte) y sigue siendo un dato manual, tomado de PRES_PERFIL.
// PRES_PERFIL además queda como fallback: mientras no haya NINGÚN mes
// importado con NUN cargada (p.ej. recién deployado esto, o backend vacío),
// se sigue mostrando este snapshot viejo para no dejar la sección en blanco.
var PRES_PERFIL = {
  rango:      "Enero – Septiembre 2026",
  rangoCorto: "Ene–Sep 2026",
  fuente:     "reporte Estadísticas Quirúrgicas · 108/110 planillas",
  totalCx:        1030,
  cirujanos:      14,
  obrasSociales:  47,
  nunCodificadas: 851,   // 179 cirugías sin complejidad NUN cargada
  // Complejidad NUN agrupada en bandas (colores válidos en claro y oscuro)
  nunBandas: [
    { l: "Baja · 1–3",      v: 73,  c: "#cddfce" },
    { l: "Media · 4–5",     v: 192, c: "#8fbf9a" },
    { l: "Alta · 6–7",      v: 477, c: "#4f9d74" },
    { l: "Muy alta · 8–10", v: 109, c: "#1f6b4a" }
  ],
  // Material / ortopedias — consolidado aprox. (la planilla trae ~40 grafías
  // distintas para ~10 proveedores reales: TECNOPROT/TECNOP/TECNPROT/TECN0PROT…)
  material: [
    { l: "Sin ortopedia",   v: 341, c: "#b3ab97" },
    { l: "SANTHEO ~",       v: 175, c: "#1c78b0" },
    { l: "TECNOPROT ~",     v: 161, c: "#d85a30" },
    { l: "IGUALAR ~",       v: 157, c: "#1d9e75" },
    { l: "Sin especificar", v: 76,  c: "#c9933a" },
    { l: "Otros (10+)",     v: 120, c: "#7f77dd" }
  ],
  // Obra social — el reporte solo trae el número agregado de ART; el resto
  // aparece ordenado pero sin cifras.
  obraSocial: {
    art:   203,
    resto: 827,
    ordenNoArt: ["OSDE", "Sancor", "Federada", "Medifé", "Swiss Medical", "Particular",
      "Unión Personal", "Galeno", "Avalian", "Prevención Salud", "Omint", "Medicus"],
    artTop: "PCIA ART 68 · PROV ART 47 · ASOCIART 35 · ANDINA ART 16"
  }
};

function presPerfilCard(titulo, canvasId, footHtml, h) {
  return '<div style="background:var(--co-card,#fbf8f0);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;padding:14px">'
    + '<div style="font-size:0.72rem;font-weight:700;color:var(--co-ink-dim,#6b6a5a);text-transform:uppercase;letter-spacing:.4px;margin-bottom:10px">' + titulo + '</div>'
    + '<div style="position:relative;height:' + (h || 210) + 'px"><canvas id="' + canvasId + '"></canvas></div>'
    + (footHtml ? '<div style="margin-top:10px;font-size:0.7rem;color:var(--co-ink-dim,#6b6a5a);line-height:1.55">' + footHtml + '</div>' : '')
    + '</div>';
}

// Cuántos meses del año ya deberían tener Excel de cirugías cargado (para
// mostrar "cobertura parcial: faltan N meses" en vez de un número pelado).
function presPerfilMesesEsperados() {
  var d = new Date();
  return (d.getFullYear() >= 2026) ? (d.getMonth() + 1) : 12;
}

// Arma los datos del bloque: en vivo si ya hay al menos un mes importado con
// NUN cargada (estCxPerfilQuirurgicoLive, en estadisticas.js), si no cae al
// snapshot manual PRES_PERFIL. El material siempre sale de PRES_PERFIL — no
// tiene fuente en el import.
function presPerfilDatos() {
  var live = (typeof estCxPerfilQuirurgicoLive === "function") ? estCxPerfilQuirurgicoLive() : null;
  if (!live || !live.mesesConNun.length) return { live: false, cobertura: 0, P: PRES_PERFIL };

  var mesesTxt = live.mesesConNun.map(function (ym) {
    return estCap(EST_MESES_CORTO[parseInt(ym.split("-")[1], 10) - 1]);
  }).join(", ");
  var b = live.nunBandas;
  var cirujanosNom = Object.keys(live.cirujanos).filter(function (k) { return k !== "SIN ASIGNAR" && live.cirujanos[k] > 0; });
  var siglas = Object.keys(live.porOS);
  var porSiglaDesc = function (s, c) { return live.porOS[c] - live.porOS[s]; };
  // ART termina siempre la sigla ("ANDINA ART", "PROV.ART", "ASOCIART"...);
  // ojo con /ART/ sin ancla, matchea "PARTICULAR" (contiene "art" en el medio).
  var esArt = function (s) { return /ART$/i.test(s); };
  var artSig = siglas.filter(esArt).sort(porSiglaDesc);
  var noArtSig = siglas.filter(function (s) { return !esArt(s); }).sort(porSiglaDesc);

  var P = {
    rango: mesesTxt + " 2026",
    fuente: "importador de Cirugías del panel · " + live.mesesConNun.length + " de " + presPerfilMesesEsperados() + " meses cargados",
    totalCx: live.totalCx,
    cirujanos: cirujanosNom.length,
    obrasSociales: siglas.length,
    nunCodificadas: b.baja + b.media + b.alta + b.muyAlta,
    nunBandas: [
      { l: "Baja · 1–3",      v: b.baja,    c: "#cddfce" },
      { l: "Media · 4–5",     v: b.media,   c: "#8fbf9a" },
      { l: "Alta · 6–7",      v: b.alta,    c: "#4f9d74" },
      { l: "Muy alta · 8–10", v: b.muyAlta, c: "#1f6b4a" }
    ],
    material: PRES_PERFIL.material,
    obraSocial: {
      art: live.cob.art,
      resto: live.totalCx - live.cob.art,
      tieneCifras: true,
      ordenNoArt: noArtSig.map(function (s) { return { sigla: s, n: live.porOS[s] }; }),
      artTop: artSig.slice(0, 4).map(function (s) { return s + " " + live.porOS[s]; }).join(" · ") || "—"
    }
  };
  return { live: true, cobertura: live.mesesConNun.length, P: P };
}

function presPerfilCaptionNun(P) {
  var tot = P.nunBandas.reduce(function (s, x) { return s + x.v; }, 0);
  var pctAlta    = tot ? Math.round(P.nunBandas[2].v / tot * 100) : 0;
  var pctMuyAlta = tot ? Math.round(P.nunBandas[3].v / tot * 100) : 0;
  var sinNun = P.totalCx - P.nunCodificadas;
  var pctSinNun = P.totalCx ? Math.round(sinNun / P.totalCx * 100) : 0;
  return '<b>' + pctAlta + '% son NUN 6–7</b> y otro ' + pctMuyAlta + '% son 8–10. ' + sinNun
    + ' cirugías (' + pctSinNun + '%) todavía sin complejidad NUN cargada — los % son sobre las ' + P.nunCodificadas + '.';
}
function presPerfilCaptionOs(P) {
  var pctArt = P.totalCx ? Math.round(P.obraSocial.art / P.totalCx * 100) : 0;
  if (P.obraSocial.tieneCifras) {
    var resto = P.obraSocial.ordenNoArt.slice(0, 6).map(function (x) { return x.sigla + ' ' + x.n; }).join(' · ');
    return '<b>ART = ' + pctArt + '% de las cirugías</b> (' + P.obraSocial.artTop + '). Resto por obra social: ' + resto + (P.obraSocial.ordenNoArt.length > 6 ? '…' : '.');
  }
  return '<b>ART = ' + pctArt + '% de las cirugías</b> (' + P.obraSocial.artTop + '). El reporte trae el <b>orden</b> del resto pero no las cifras: '
    + P.obraSocial.ordenNoArt.slice(0, 6).join(', ') + '… Para el ranking completo con números hace falta la planilla con la columna de obra social.';
}

function presPerfilHtml() {
  var pd = presPerfilDatos();
  var P = pd.P;
  var html = '<div id="presPerfilRoot" style="margin-top:26px">';
  html += '<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;border-top:2px solid var(--co-line,#d9d0b8);padding-top:16px;margin-bottom:4px">'
    + '<div class="adm-sec-title" style="margin:0;border:none;padding:0">🦴 Perfil quirúrgico</div>'
    + '<div style="font-size:0.78rem;font-weight:700;color:#1f3a2e">' + (pd.live ? 'en vivo · ' : 'acumulado · snapshot manual · ') + P.rango + '</div>'
    + '</div>';
  html += '<div style="font-size:0.7rem;color:var(--co-ink-dim,#6b6a5a);margin-bottom:14px">'
    + P.totalCx.toLocaleString('es-AR') + ' cirugías definitivas · ' + P.cirujanos + ' cirujanos · '
    + P.obrasSociales + ' obras sociales · fuente: ' + P.fuente + '</div>';

  if (pd.live && pd.cobertura < presPerfilMesesEsperados()) {
    html += '<div style="font-size:0.7rem;color:#b45309;background:rgba(217,119,6,.1);border-radius:8px;padding:6px 10px;margin-bottom:10px">'
      + '⚠ Cobertura parcial: faltan ' + (presPerfilMesesEsperados() - pd.cobertura) + ' mes(es) por (re)importar en Estadísticas CEOT → Cirugías para que estos números cubran el año completo.</div>';
  }

  html += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px">';
  html += presPerfilCard('Complejidad NUN · ' + P.nunCodificadas + ' codificadas', 'presPerfilNun', presPerfilCaptionNun(P));
  html += presPerfilCard('Material · ortopedias (consolidado, carga manual)', 'presPerfilMat',
    '<b>1 de cada 3 cirugías no lleva material.</b> De las que sí, SANTHEO + TECNOPROT + IGUALAR cubren ~90%. '
    + 'Este dato no está en el Excel de cirugías del sistema — no se automatiza, sigue actualizándose a mano acá.');
  html += presPerfilCard('Obra social · ART vs. resto', 'presPerfilOs', presPerfilCaptionOs(P));
  html += '</div>';

  html += '</div>';
  return html;
}

// Si el bloque ya está pintado (tab Presentación abierto) lo vuelve a armar
// con los datos más frescos — se usa como callback de estCargar() para que
// el syncPull en segundo plano actualice esto sin refrescar toda la pestaña.
function presPerfilRepintar() {
  var el = document.getElementById("presPerfilRoot");
  if (!el) return;
  el.outerHTML = presPerfilHtml();
  presInitPerfilCharts();
}

function presInitPerfilCharts() {
  ['presPerfilNun', 'presPerfilMat', 'presPerfilOs'].forEach(function (id) {
    if (presChartInstances[id]) { presChartInstances[id].destroy(); delete presChartInstances[id]; }
  });
  if (!window.Chart) return;
  var P = presPerfilDatos().P;
  function dona(id, items) {
    var cv = document.getElementById(id);
    if (!cv) return;
    presChartInstances[id] = new Chart(cv, {
      type: 'doughnut',
      data: {
        labels: items.map(function (x) { return x.l; }),
        datasets: [{ data: items.map(function (x) { return x.v; }), backgroundColor: items.map(function (x) { return x.c; }), borderWidth: 0 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: '62%',
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 9.5 } } },
          tooltip: { callbacks: { label: function (ctx) {
            var t = ctx.dataset.data.reduce(function (s, v) { return s + v; }, 0);
            return ctx.label + ': ' + ctx.parsed.toLocaleString('es-AR') + ' (' + Math.round(ctx.parsed / t * 100) + '%)';
          } } }
        }
      }
    });
  }
  dona('presPerfilNun', P.nunBandas);
  dona('presPerfilMat', P.material);
  dona('presPerfilOs', [
    { l: 'ART', v: P.obraSocial.art, c: '#d85a30' },
    { l: 'Obras sociales + particular', v: P.obraSocial.resto, c: '#1c78b0' }
  ]);
}

// Pedido de Marcelo, 08/12/2026: Presentación dejó de ser un módulo aparte.
// Lo de cirugías y el perfil quirúrgico ya está (mejor) en Estadísticas CEOT;
// la plata del mes pasó a la solapa "Ingresos y egresos mensuales" de Estadísticas. Quien
// llame a renderPresentacion (F5 sobre la pantalla vieja, links) va ahí.
var estPlataMesSel = null;
function renderPresentacion(mes) {
  if (mes) estPlataMesSel = mes;
  renderEstadisticasCeot("plata");
}
function estPlataMes(mes) {
  estPlataMesSel = mes;
  var box = document.getElementById("estPlataBox");
  if (box) presPintar(mes, box); else renderEstadisticasCeot("plata");
}

function presPintar(mes, container) {
  var MESES_ORD = PERIODOS_TODOS;
  var disponibles = MESES_ORD.map(function(m) { return { mes:m, tt: presCalcMes(m) }; }).filter(function(x) { return x.tt; });

  if (!disponibles.length) {
    container.innerHTML = '<div class="adm-sec-title">Ingresos y egresos mensuales</div>'
      + '<div style="padding:24px;color:rgba(32,36,31,.35);font-size:0.85rem">Sin datos disponibles todavía.</div>';
    return;
  }

  var idx = disponibles.findIndex(function(x) { return x.mes === mes; });
  if (idx === -1) idx = disponibles.length - 1;
  mes = disponibles[idx].mes;
  presMesActual = mes;
  var tt = disponibles[idx].tt || { bruto:0, cm:0, neto:0, iibb:0, cpsm:0, ga:0, aporte:0, prestamo:0, prestamoCredito:0, brutoTotal:0, prestamoNeto:0, desc:0, n:0, gastosATotal:null };

  var rows = DOCTORES.map(function(d) { return { doc:d, calc: calcularNetoLocal(mes, d) }; }).filter(function(r) { return r.calc; });
  rows.sort(function(a, b) { return b.calc.neto - a.calc.neto; });

  var cap = function(s) { return s.charAt(0).toUpperCase() + s.slice(1); };
  var btnStyle = "padding:6px 12px;border-radius:8px;border:1px solid var(--co-line,#d9d0b8);background:var(--co-card,#fbf8f0);color:var(--co-ink,#20241f);font-size:0.72rem;font-weight:600;cursor:pointer";
  var prevMes = idx > 0 ? disponibles[idx - 1].mes : null;
  var nextMes = idx < disponibles.length - 1 ? disponibles[idx + 1].mes : null;
  var prevBtn = prevMes
    ? '<button onclick="estPlataMes(\'' + prevMes + '\')" style="' + btnStyle + '">‹ ' + cap(prevMes) + '</button>'
    : '<button disabled style="' + btnStyle + ';opacity:.3;cursor:default">‹ Anterior</button>';
  var nextBtn = nextMes
    ? '<button onclick="estPlataMes(\'' + nextMes + '\')" style="' + btnStyle + '">' + cap(nextMes) + ' ›</button>'
    : '<button disabled style="' + btnStyle + ';opacity:.3;cursor:default">Siguiente ›</button>';

  var html = "";
  html += '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;flex-wrap:wrap">'
    + '<div class="adm-sec-title" style="margin:0;border:none;padding:0">💰 Ingresos y egresos mensuales · ' + periodoInfo(mes).labelLargo + '</div>'
    + '<div style="display:flex;gap:6px">' + prevBtn + nextBtn + '</div>'
    + '</div>';

  if (!window.Chart) {
    html += '<div style="padding:8px 10px;margin-bottom:10px;border-radius:8px;background:rgba(220,38,38,.08);color:#dc2626;font-size:0.72rem">⚠ No se pudo cargar la librería de gráficos (revisá la conexión). Se muestran solo los totales.</div>';
  }


  html += '<div class="adm-kpis" style="flex-wrap:wrap">'
    + presKpi('Bruto total', fmt(tt.brutoTotal), rows.length + ' profesionales', '#1f3a2e')
    + presKpi('Descuentos', fmt(tt.desc), (tt.brutoTotal > 0 ? Math.round(tt.desc / tt.brutoTotal * 100) : 0) + '% del bruto', '#dc2626')
    + presKpi('Neto distribuido', fmt(tt.neto), '', '#16a34a')
    + presKpi('Promedio por socio', fmt(rows.length ? tt.neto / rows.length : 0), '', '#1c78b0')
    + presKpi('Gastos A (mes)', tt.gastosATotal != null ? fmt(tt.gastosATotal) : '—', '', '#b1483f')
    + '</div>';

  html += '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin-top:6px">'
    + presChartCard('Ranking por profesional', 'presChartRanking', Math.max(230, rows.length * 32))
    + presChartCard('Evolución mensual (Bruto vs. Neto)', 'presChartEvolucion')
    + presChartCard('Composición de descuentos', 'presChartComposicion')
    + presChartCard('Gastos A — evolución mensual', 'presChartGastosA')
    + '</div>';

  container.innerHTML = html;
  presInitCharts(mes, rows, tt, disponibles);
}

function presInitCharts(mes, rows, tt, disponibles) {
  ['presChartRanking', 'presChartEvolucion', 'presChartComposicion', 'presChartGastosA'].forEach(function(id) {
    if (presChartInstances[id]) { presChartInstances[id].destroy(); delete presChartInstances[id]; }
  });
  if (!window.Chart) return;

  var dark = document.documentElement.getAttribute('data-theme') === 'dark';
  var inkColor  = dark ? 'rgba(241,237,226,.75)' : '#20241f';
  var gridColor = dark ? 'rgba(241,237,226,.08)' : 'rgba(32,36,31,.08)';
  Chart.defaults.color = inkColor;
  Chart.defaults.font.family = "'Segoe UI', system-ui, sans-serif";

  var rkCanvas = document.getElementById('presChartRanking');
  if (rkCanvas) {
    presChartInstances.presChartRanking = new Chart(rkCanvas, {
      type: 'bar',
      data: {
        labels: rows.map(function(r) { return r.doc.apellido; }),
        datasets: [{ label:'Neto', data: rows.map(function(r) { return r.calc.neto; }), backgroundColor:'#1f3a2e', borderRadius:4 }]
      },
      options: {
        indexAxis: 'y', responsive:true, maintainAspectRatio:false,
        plugins: { legend:{display:false}, tooltip:{ callbacks:{ label:function(ctx){ return fmt(ctx.parsed.x); } } } },
        scales: { x:{ grid:{color:gridColor}, ticks:{ callback:function(v){ return fmt(v); } } }, y:{ grid:{display:false}, ticks:{ autoSkip:false } } }
      }
    });
  }

  var evCanvas = document.getElementById('presChartEvolucion');
  if (evCanvas) {
    var labels = disponibles.map(function(x) { return x.mes.charAt(0).toUpperCase() + x.mes.slice(1,3); });
    presChartInstances.presChartEvolucion = new Chart(evCanvas, {
      type: 'line',
      data: {
        labels: labels,
        datasets: [
          { label:'Bruto', data: disponibles.map(function(x){ return x.tt ? x.tt.brutoTotal : null; }), borderColor:'#c9933a', backgroundColor:'rgba(201,147,58,.15)', tension:.3, fill:true },
          { label:'Neto',  data: disponibles.map(function(x){ return x.tt ? x.tt.neto : null; }),       borderColor:'#1f3a2e', backgroundColor:'rgba(31,58,46,.15)', tension:.3, fill:true }
        ]
      },
      options: {
        responsive:true, maintainAspectRatio:false,
        plugins: { legend:{ position:'bottom', labels:{ boxWidth:10, font:{size:10} } }, tooltip:{ callbacks:{ label:function(ctx){ return ctx.dataset.label + ': ' + fmt(ctx.parsed.y); } } } },
        scales: { x:{ grid:{display:false} }, y:{ grid:{color:gridColor}, ticks:{ callback:function(v){ return fmt(v); } } } }
      }
    });
  }

  var coCanvas = document.getElementById('presChartComposicion');
  if (coCanvas) {
    var comp = [
      { l:'IIBB',                 v:tt.iibb,         c:'#c9933a' },
      { l:'CPSM',                 v:tt.cpsm,         c:'#7f77dd' },
      { l:'Gastos A',             v:tt.ga,           c:'#b1483f' },
      { l:'Retención Ganancias',  v:tt.aporte,       c:'#d85a30' },
      { l:'Préstamo Casa',        v:tt.prestamoNeto, c:'#6b6a5a' }
    ].filter(function(x) { return x.v > 0; });
    presChartInstances.presChartComposicion = new Chart(coCanvas, {
      type: 'doughnut',
      data: { labels: comp.map(function(x){return x.l;}), datasets:[{ data: comp.map(function(x){return x.v;}), backgroundColor: comp.map(function(x){return x.c;}), borderWidth:0 }] },
      options: {
        responsive:true, maintainAspectRatio:false, cutout:'62%',
        plugins: { legend:{ position:'bottom', labels:{ boxWidth:10, font:{size:9.5} } }, tooltip:{ callbacks:{ label:function(ctx){ return ctx.label + ': ' + fmt(ctx.parsed); } } } }
      }
    });
  }

  var gaCanvas = document.getElementById('presChartGastosA');
  if (gaCanvas) {
    var gaLabels = disponibles.map(function(x) { return x.mes.charAt(0).toUpperCase() + x.mes.slice(1,3); });
    presChartInstances.presChartGastosA = new Chart(gaCanvas, {
      type: 'bar',
      data: {
        labels: gaLabels,
        datasets: [{ label:'Gastos A', data: disponibles.map(function(x){ return x.tt ? x.tt.gastosATotal : null; }), backgroundColor:'#b1483f', borderRadius:4 }]
      },
      options: {
        responsive:true, maintainAspectRatio:false,
        plugins: { legend:{display:false}, tooltip:{ callbacks:{ label:function(ctx){ return ctx.parsed.y != null ? fmt(ctx.parsed.y) : 'Sin dato'; } } } },
        scales: { x:{ grid:{display:false} }, y:{ grid:{color:gridColor}, ticks:{ callback:function(v){ return fmt(v); } } } }
      }
    });
  }

}

