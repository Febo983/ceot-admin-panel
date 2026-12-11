// ═══════════════════════════════════════════════════════════════════
// estadisticas.js — módulo "Estadísticas CEOT".
//   · renderEstadisticasCeot()  — panel admin (#adm-content)
//   · renderEstadisticasProf()  — portal profesional (#pane-estadisticas)
//   · estImportarExcel()        — carga del Excel mensual de consultas
// Semilla en js/estadisticas-datos.js (EST_SEED). Los meses nuevos se
// guardan en EST_IMPORT y se sincronizan entre PCs con syncPush/syncPull
// (clave "ceot_estadisticas_import"), igual que el resto del panel.
// ═══════════════════════════════════════════════════════════════════

var EST_IMPORT = { consultas: {}, cirugias: {}, turnos: {}, ventanilla: {} };
var estChartInstances = {};
var estVista      = "consultas";   // "consultas" | "cirugias" | "turnos" | "ventanilla"
var estImpPreview = null;           // preview pendiente de confirmar
var estProfCtx    = null;           // datos para (re)dibujar los charts del portal
var estProfDoctor = null;           // profesional logueado, para la exportación

function estN(n) { return (n == null || n === "") ? "—" : Number(n).toLocaleString("es-AR"); }
function estPct(n) { return (Math.round(n * 1000) / 10).toLocaleString("es-AR") + "%"; }
function estCap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
function estSum(a) { return (a || []).reduce(function (s, v) { return s + (v || 0); }, 0); }
// Suma de un array hasta el mes n (mismo período que 2026 lleva cargado).
function estSumHasta(a, n) { return estSum((a || []).slice(0, n)); }
// Suma de un array en los meses indicados (índices 0-11). Para comparar contra
// 2025 los MISMOS meses que 2026 tiene cargados: si falta uno en el medio (ej.
// octubre cargado y septiembre no), estSumHasta compararía contra otros meses.
function estSumMeses(a, meses) {
  return (meses || []).reduce(function (s, m) { return s + (((a || [])[m]) || 0); }, 0);
}
// El módulo muestra solo 2026: los meses importados de otro año (2027…) se
// guardan pero no entran en las matrices. Antes se tomaba solo el número de
// mes y "2027-01" pisaba enero 2026.
function estEs2026(ym) { return String(ym || "").indexOf("2026-") === 0; }
// Aviso de meses faltantes entre el primero y el último cargado.
function estAvisoHuecos(meses) {
  var huecos = (typeof estSecHuecos === "function") ? estSecHuecos(meses) : [];
  if (!huecos.length) return "";
  return '<div style="padding:8px 10px;margin-bottom:10px;border-radius:8px;background:rgba(201,147,58,.14);color:#8a5a12;font-size:0.74rem">⚠ Falta cargar '
    + huecos.map(function (m) { return "<b>" + EST_MESES[m] + "</b>"; }).join(", ")
    + ': los totales no incluyen ' + (huecos.length === 1 ? "ese mes" : "esos meses") + ' y la comparación con 2025 se hace con los mismos meses cargados.</div>';
}
// Avisos del preview de consultas/cirugías para el mes detectado.
function estAvisosImport(tipo, ym) {
  var av = [];
  if (!estEs2026(ym)) av.push('El archivo es de <b>' + String(ym).split("-")[0] + '</b>: se puede guardar, pero el módulo hoy solo muestra 2026.');
  else if (EST_IMPORT[tipo] && EST_IMPORT[tipo][ym]) av.push('Ese mes ya está importado (' + estN(EST_IMPORT[tipo][ym]._total) + '): al confirmar se reemplaza.');
  else if (estOrigenMes(tipo, parseInt(ym.split("-")[1], 10) - 1) === "semilla") av.push('Ese mes ya tiene datos de la semilla: al confirmar, lo importado los reemplaza.');
  return av;
}
// Color del año de comparación (2025) — ámbar, el mismo que ya usan las
// líneas punteadas de "años anteriores" en los charts de evolución.
var EST_COL_2025      = "#c9933a";
var EST_COL_2025_SOFT = "rgba(201,147,58,.45)";
// Delta con flecha: "▲ +12" verde / "▼ -8" rojo / "= 0" gris. dPos/dNeg
// son los colores (por defecto verde/rojo, invertibles si "más" es malo).
function estDelta(cur, prev) {
  if (prev == null || cur == null) return '<span style="color:var(--co-ink-dim,#6b6a5a)">sin dato 2025</span>';
  var d = cur - prev;
  var col = d > 0 ? "#166534" : (d < 0 ? "#b13a2c" : "#6b6a5a");
  var ar  = d > 0 ? "▲ +" : (d < 0 ? "▼ " : "= ");
  var pc  = prev ? " (" + (d >= 0 ? "+" : "") + Math.round(d / prev * 100) + "%)" : "";
  return '<span style="color:' + col + '">' + ar + estN(Math.abs(d)) + pc + " vs 2025</span>";
}

// ── Estado sincronizado ───────────────────────────────────────────
function estCargar(onDone) {
  try {
    var raw = localStorage.getItem("ceot_estadisticas_import");
    var o = raw ? JSON.parse(raw) : null;
    EST_IMPORT = (o && typeof o === "object") ? o : { consultas: {}, cirugias: {} };
  } catch (e) { EST_IMPORT = { consultas: {}, cirugias: {} }; }
  if (!EST_IMPORT.consultas) EST_IMPORT.consultas = {};
  if (!EST_IMPORT.cirugias)  EST_IMPORT.cirugias  = {};
  if (!EST_IMPORT.turnos)     EST_IMPORT.turnos     = {};   // secretarías (estadisticas-secretarias.js)
  if (!EST_IMPORT.ventanilla) EST_IMPORT.ventanilla = {};
  syncPull("ceot_estadisticas_import", function () {
    estCargar();
    if (onDone) onDone();
  });
  if (onDone) onDone();
}
function estGuardar() {
  try {
    localStorage.setItem("ceot_estadisticas_import", JSON.stringify(EST_IMPORT));
    syncPush("ceot_estadisticas_import");
  } catch (e) {}
}

// ── Consolidación semilla + importado (año 2026) ──────────────────
function estConsMatriz2026() {
  var out = {};
  EST_MEDICOS.forEach(function (m) { out[m.key] = new Array(12).fill(null); });
  var seed = EST_SEED.consultas.porProf2026;
  Object.keys(seed).forEach(function (k) {
    if (!out[k]) out[k] = new Array(12).fill(null);
    for (var i = 0; i < seed[k].length; i++) out[k][i] = seed[k][i];
  });
  Object.keys(EST_IMPORT.consultas || {}).forEach(function (ym) {
    if (!estEs2026(ym)) return;
    var mm = parseInt(ym.split("-")[1], 10) - 1;
    if (isNaN(mm) || mm < 0 || mm > 11) return;
    var obj = EST_IMPORT.consultas[ym] || {};
    Object.keys(obj).forEach(function (k) {
      if (k === "_total" || k === "_ts") return;
      if (!out[k]) out[k] = new Array(12).fill(null);
      out[k][mm] = obj[k];
    });
  });
  return out;
}
function estCxMatriz2026() {
  var out = {};
  var seed = EST_SEED.cirugias.porCirujano2026;
  Object.keys(seed).forEach(function (k) {
    out[k] = new Array(12).fill(null);
    for (var i = 0; i < seed[k].length; i++) out[k][i] = seed[k][i];
  });
  Object.keys(EST_IMPORT.cirugias || {}).forEach(function (ym) {
    if (!estEs2026(ym)) return;
    var mm = parseInt(ym.split("-")[1], 10) - 1;
    if (isNaN(mm) || mm < 0 || mm > 11) return;
    var obj = EST_IMPORT.cirugias[ym] || {};
    Object.keys(obj).forEach(function (k) {
      if (k.charAt(0) === "_") return;
      if (!out[k]) out[k] = new Array(12).fill(null);
      out[k][mm] = obj[k];
    });
  });
  return out;
}
// Cobertura por mes 2026 (art / particular / total): semilla (ene-jul) + lo que
// venga de cada import mensual (obj._cob = {art, particular, os}, obj._total).
// "Obras sociales" se deriva como total - art - particular (igual que la semilla).
function estCxCoberturaPorMes() {
  var seed = EST_SEED.cirugias.coberturaPorMes2026;
  var out = { art: [], particular: [], total: [] };
  for (var m = 0; m < 12; m++) {
    var ym = "2026-" + String(m + 1).padStart(2, "0");
    var imp = EST_IMPORT.cirugias && EST_IMPORT.cirugias[ym];
    if (imp && imp._cob) {
      out.art[m]        = imp._cob.art || 0;
      out.particular[m] = imp._cob.particular || 0;
      out.total[m]      = (imp._total != null) ? imp._total : ((imp._cob.art || 0) + (imp._cob.particular || 0) + (imp._cob.os || 0));
    } else if (seed.total[m] != null) {
      out.art[m] = seed.art[m]; out.particular[m] = seed.particular[m]; out.total[m] = seed.total[m];
    } else {
      out.art[m] = null; out.particular[m] = null; out.total[m] = null;
    }
  }
  return out;
}
// Acumulado 2026 de cobertura, hasta el último mes con dato.
function estCxYtdCobertura() {
  var c = estCxCoberturaPorMes();
  var art = 0, particular = 0, total = 0;
  for (var m = 0; m < 12; m++) {
    if (c.total[m] == null) continue;
    art += c.art[m] || 0; particular += c.particular[m] || 0; total += c.total[m] || 0;
  }
  return { art: art, particular: particular, total: total, otras: total - art - particular };
}
// Total del servicio por mes (2026): suma de la matriz por columna.
function estTotalPorMes(mat) {
  var t = new Array(12).fill(null);
  for (var m = 0; m < 12; m++) {
    var s = null;
    Object.keys(mat).forEach(function (k) {
      var v = mat[k][m];
      if (v != null) s = (s || 0) + v;
    });
    t[m] = s;
  }
  return t;
}
function estMesesConDato(totMes) {
  var out = [];
  for (var m = 0; m < 12; m++) if (totMes[m] != null) out.push(m);
  return out;
}
function estOrigenMes(tipo, mm) {
  var ym = "2026-" + String(mm + 1).padStart(2, "0");
  if (EST_IMPORT[tipo] && EST_IMPORT[tipo][ym]) return "importado";
  if (tipo === "turnos" || tipo === "ventanilla") return (EST_SEED_SEC[tipo] && EST_SEED_SEC[tipo][ym]) ? "semilla" : null;
  if (tipo === "consultas" && mm <= EST_SEED_HASTA_MES) return "semilla";
  if (tipo === "cirugias"  && mm <= EST_SEED_HASTA_MES) return "semilla";
  return null;
}

// ══════ ADMIN ═════════════════════════════════════════════════════
function renderEstadisticasCeot(vista) {
  if (typeof cerrarAdmSidenav === "function") cerrarAdmSidenav();
  if (typeof admDesactivarSidebar === "function") admDesactivarSidebar();
  EST_MESES.forEach(function (p) {
    var t = document.getElementById("adm-tab-" + p);
    if (t) t.className = "adm-tab";
  });
  var sb = document.getElementById("adm-sidenav-estadisticas");
  if (sb) sb.className = "adm-sidenav-btn active";

  estVista = (vista === "cirugias" || vista === "consultas" || vista === "turnos" || vista === "ventanilla" || vista === "plata") ? vista : estVista;

  var cont = document.getElementById("adm-content");
  if (!cont) return;

  estCargar(function () {
    if (document.getElementById("estRoot")) estPintarAdmin();
  });
  estPintarAdmin();
}

function estBtnVista(v, txt) {
  var on = estVista === v;
  return '<button onclick="renderEstadisticasCeot(\'' + v + '\')" style="'
    + 'padding:7px 16px;border-radius:9px;border:1px solid ' + (on ? '#1f3a2e' : 'var(--co-line,#d9d0b8)')
    + ';background:' + (on ? '#1f3a2e' : 'var(--co-card,#fbf8f0)') + ';color:' + (on ? '#fff' : 'var(--co-ink,#20241f)')
    + ';font-size:0.78rem;font-weight:700;cursor:pointer">' + txt + '</button>';
}

function estCardWrap(titulo, inner, extra, attrs) {
  return '<div ' + (attrs || '') + ' style="background:var(--co-card,#fbf8f0);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;padding:14px">'
    + '<div style="font-size:0.72rem;font-weight:700;color:var(--co-ink-dim,#6b6a5a);text-transform:uppercase;letter-spacing:.4px;margin-bottom:10px">' + titulo + (extra || "") + '</div>'
    + inner + '</div>';
}
function estChartCard(titulo, canvasId, heightPx, attrs) {
  return estCardWrap(titulo, '<div style="position:relative;height:' + (heightPx || 240) + 'px"><canvas id="' + canvasId + '"></canvas></div>', "", attrs);
}
function estKpi(lbl, val, sub, color, attrs) {
  return '<div class="adm-kpi" ' + (attrs || '') + ' style="border-left-color:' + color + '">'
    + '<div class="adm-kpi-lbl">' + lbl + '</div>'
    + '<div class="adm-kpi-val">' + val + '</div>'
    + (sub ? '<div class="adm-kpi-sub">' + sub + '</div>' : '')
    + '</div>';
}

function estPintarAdmin() {
  var cont = document.getElementById("adm-content");
  if (!cont) return;

  var html = '<div id="estRoot">';
  html += '<div data-est-skip="1" style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;flex-wrap:wrap">'
    + '<div class="adm-sec-title" style="margin:0;border:none;padding:0">📈 Estadísticas CEOT</div>'
    + '<div style="display:flex;gap:6px;flex-wrap:wrap">'
    + estBtnVista("consultas", "Consultas") + estBtnVista("cirugias", "Cirugías")
    + estBtnVista("turnos", "Asignación de turnos") + estBtnVista("ventanilla", "Atención en ventanilla")
    + estBtnVista("plata", "💰 Ingresos y egresos mensuales")
    + (estVista !== "plata" && typeof estExpBotones === "function" ? estExpBotones() : "")
    + '</div>'
    + '</div>'
    + (estVista !== "plata" && typeof estRepControlesHtml === "function" ? estRepControlesHtml() : "");

  // Solapa "Ingresos y egresos mensuales" (ex módulo Presentación, ver presPintar en presentacion.js).
  if (estVista === "plata") {
    cont.innerHTML = html + '<div id="estPlataBox"></div></div>';
    presPintar(estPlataMesSel, document.getElementById("estPlataBox"));
    return;
  }

  if (!window.Chart) {
    html += '<div data-est-skip="1" style="padding:8px 10px;margin-bottom:10px;border-radius:8px;background:rgba(220,38,38,.08);color:#dc2626;font-size:0.72rem">⚠ No se pudo cargar la librería de gráficos. Se muestran solo las tablas.</div>';
  }

  html += estBloqueImport();

  var esSec = estVista === "turnos" || estVista === "ventanilla";
  html += esSec ? estAdminSecretarias(estVista) : ((estVista === "consultas") ? estAdminConsultas() : estAdminCirugias());
  html += '</div>';

  cont.innerHTML = html;
  if (window.lucide) lucide.createIcons();
  if (esSec) estInitChartsSecretarias(estVista);
  else if (estVista === "consultas") estInitChartsConsultas(); else estInitChartsCirugias();
}

// ── Bloque de importación mensual ────────────────────────────────
function estBloqueImport() {
  var h = '<div data-est-skip="1" style="background:var(--co-card,#fbf8f0);border:1px dashed var(--co-line,#d9d0b8);border-radius:10px;padding:14px;margin-bottom:16px">';

  if (estImpPreview) {
    var p = estImpPreview;
    var opts = "";
    for (var i = 0; i < 12; i++) {
      var ym = "2026-" + String(i + 1).padStart(2, "0");
      opts += '<option value="' + ym + '"' + (ym === p.ym ? " selected" : "") + '>' + estCap(EST_MESES[i]) + " 26</option>";
    }
    for (var j = 0; j < 12; j++) {
      var ym27 = "2027-" + String(j + 1).padStart(2, "0");
      opts += '<option value="' + ym27 + '"' + (ym27 === p.ym ? " selected" : "") + '>' + estCap(EST_MESES[j]) + " 27</option>";
    }
    var filasHtml = p.filas.map(function (f) {
      return '<tr' + (f.ok ? "" : ' style="background:rgba(220,38,38,.08)"') + '>'
        + '<td style="padding:3px 8px">' + f.raw + '</td>'
        + '<td style="padding:3px 8px;font-weight:600">' + (f.ok ? f.key : '<span style="color:#dc2626">? ' + f.key + '</span>') + '</td>'
        + '<td style="padding:3px 8px;text-align:right">' + estN(f.n) + '</td></tr>';
    }).join("");
    var noRec = p.filas.filter(function (f) { return !f.ok; }).length;
    var esCx = p.tipo === "cirugias";
    var pSec = (p.tipo === "turnos" || p.tipo === "ventanilla") ? EST_SEC_TIPOS[p.tipo] : null;
    h += '<div style="font-weight:700;font-size:0.82rem;margin-bottom:8px">Previsualización del archivo — ' + (pSec ? pSec.titulo.toLowerCase() : (esCx ? "cirugías" : "consultas")) + '</div>';
    h += '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px">'
      + '<label style="font-size:0.75rem;color:var(--co-ink-dim,#6b6a5a)">Mes a cargar:</label>'
      + '<select id="estImpYm" style="padding:5px 8px;border-radius:7px;border:1px solid var(--co-line,#d9d0b8);font-size:0.78rem">' + opts + '</select>'
      + '<span style="font-size:0.75rem;color:var(--co-ink-dim,#6b6a5a)">· ' + p.filas.length + (pSec ? ' usuarios' : (esCx ? ' cirujanos' : ' médicos')) + ' · total ' + estN(p.total)
        + (pSec ? ' · ' + p.sec.dias + ' días con actividad' : '')
        + (esCx && p.sinAsignar ? ' · ' + p.sinAsignar + ' sin asignar' : '')
        + (esCx && p.grupos != null && p.grupos !== p.total ? ' · ' + p.grupos + ' grupos en el archivo' : '')
        + (esCx && p.nunCodificadas != null ? ' · ' + p.nunCodificadas + ' con NUN cargada' : '') + '</span>'
      + '</div>';
    (p.avisos || []).forEach(function (a) { h += '<div style="font-size:0.74rem;color:#8a5a12;background:rgba(201,147,58,.14);border-radius:7px;padding:6px 9px;margin-bottom:8px">⚠ ' + a + '</div>'; });
    if (noRec) h += '<div style="font-size:0.72rem;color:#dc2626;margin-bottom:8px">⚠ ' + noRec + ' nombre(s) sin reconocer (fila roja). Revisá el mapeo antes de confirmar.</div>';
    h += '<div style="max-height:230px;overflow:auto;border:1px solid var(--co-line,#d9d0b8);border-radius:7px;margin-bottom:10px">'
      + '<table style="width:100%;border-collapse:collapse;font-size:0.76rem"><thead><tr style="background:rgba(32,36,31,.05)">'
      + '<th style="padding:4px 8px;text-align:left">Nombre en el Excel</th><th style="padding:4px 8px;text-align:left">' + (pSec ? "Secretaria" : (esCx ? "Cirujano" : "Médico")) + '</th><th style="padding:4px 8px;text-align:right">' + (pSec ? pSec.Unidad : (esCx ? "Cirugías" : "Consultas")) + '</th>'
      + '</tr></thead><tbody>' + filasHtml + '</tbody></table></div>';
    h += '<div style="display:flex;gap:8px">'
      + '<button onclick="estConfirmarImport()" style="padding:7px 16px;border-radius:8px;border:none;background:#16a34a;color:#fff;font-size:0.78rem;font-weight:700;cursor:pointer">✓ Confirmar y guardar</button>'
      + '<button onclick="estCancelarImport()" style="padding:7px 16px;border-radius:8px;border:1px solid var(--co-line,#d9d0b8);background:var(--co-card,#fbf8f0);color:var(--co-ink,#20241f);font-size:0.78rem;font-weight:600;cursor:pointer">Cancelar</button>'
      + '</div>';
    h += '</div>';
    return h;
  }

  var esCxImp = estVista === "cirugias";
  var secImp = (estVista === "turnos" || estVista === "ventanilla") ? EST_SEC_TIPOS[estVista] : null;
  h += '<div style="display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap">'
    + '<div style="flex:1;min-width:220px">'
    + '<div style="font-weight:700;font-size:0.82rem;margin-bottom:3px">⬆ Importar mes de ' + (secImp ? secImp.titulo.toLowerCase() : (esCxImp ? 'cirugías' : 'consultas')) + ' (Excel)</div>'
    + '<div style="font-size:0.73rem;color:var(--co-ink-dim,#6b6a5a)">' + (secImp
        ? 'Subí el Excel mensual <b>"' + secImp.reporte + '"</b> del sistema de la clínica (un archivo por mes). El mes se detecta por las fechas de los registros y podés revisar el conteo por secretaria antes de guardar.'
        : esCxImp
        ? 'Subí el Excel mensual de <b>cirugías</b> (reporte "TRAUMATO ..." del sistema, hoja de prestaciones). Se cuenta una cirugía por paciente, el mes se detecta solo y podés revisar el conteo por cirujano antes de guardar.'
        : 'Subí el Excel mensual de <b>consultas por médico</b> (formato del sistema de la clínica). El mes se detecta solo y podés corregirlo antes de guardar.') + '</div>'
    + '</div>'
    + '<input type="file" accept=".xls,.xlsx" onchange="' + (secImp ? 'estImportarSecretarias' : (esCxImp ? 'estImportarCirugias' : 'estImportarExcel')) + '(this.files[0])" style="font-size:0.75rem">'
    + '</div>';

  // Meses cargados
  var chips = [];
  for (var m = 0; m < 12; m++) {
    var o = estOrigenMes(estVista, m);
    if (!o) continue;
    var ym = "2026-" + String(m + 1).padStart(2, "0");
    var imp = o === "importado";
    chips.push('<span style="display:inline-flex;align-items:center;gap:4px;font-size:0.7rem;padding:3px 8px;border-radius:20px;'
      + 'background:' + (imp ? "rgba(29,158,117,.12)" : "rgba(32,36,31,.06)") + ';color:' + (imp ? "#0f7a52" : "rgba(32,36,31,.55)") + '">'
      + estCap(EST_MESES[m]) + (imp ? ' · importado <a onclick="estQuitarMes(\'' + ym + '\')" style="cursor:pointer;text-decoration:underline">quitar</a>' : ' · semilla') + '</span>');
  }
  if (chips.length) h += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">' + chips.join("") + '</div>';
  h += '</div>';
  return h;
}

function estImportarExcel(file) {
  if (!file) return;
  if (!window.XLSX) { alert("No se pudo cargar el lector de Excel (XLSX). Revisá la conexión."); return; }
  var rd = new FileReader();
  rd.onload = function (e) {
    try {
      var wb = XLSX.read(new Uint8Array(e.target.result), { type: "array", cellDates: true });
      var ws = wb.Sheets["Hoja2"] || wb.Sheets["Hoja1"] || wb.Sheets[wb.SheetNames[0]];
      // elige la hoja con más filas si la primera no tiene datos
      wb.SheetNames.forEach(function (nm) {
        var s = wb.Sheets[nm];
        var r = XLSX.utils.sheet_to_json(s, { header: 1 });
        if (r.length > (XLSX.utils.sheet_to_json(ws, { header: 1 }).length)) ws = s;
      });
      var rows = XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false });
      var filas = [], total = 0, detYm = null;
      rows.forEach(function (r) {
        if (!r || r.length < 2) return;
        var c0 = r[0], nombre = r[1], num = r[2];
        var etq = String(nombre || "").trim().toLowerCase();
        if (etq === "subtotal" || etq === "total" || etq === "médico" || etq === "medico" || etq === "" || etq.indexOf("mes/") === 0) return;
        if (num == null || num === "" || isNaN(Number(num))) return;
        if (!detYm && c0) {
          var d = (c0 instanceof Date) ? c0 : new Date(c0);
          if (!isNaN(d.getTime())) detYm = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
        }
        var key = estKeyDeMedico(nombre);
        var ok = EST_MEDICOS.some(function (m) { return m.key === key; });
        filas.push({ raw: String(nombre).trim(), key: key, n: Number(num), ok: ok });
        total += Number(num);
      });
      if (!filas.length) { alert("No encontré filas de médicos en el archivo. ¿Es el Excel de consultas del sistema?"); return; }
      var ymC = detYm || ("2026-" + String(new Date().getMonth() + 1).padStart(2, "0"));
      estImpPreview = { tipo: "consultas", ym: ymC, filas: filas, total: total, avisos: estAvisosImport("consultas", ymC) };
      estPintarAdmin();
    } catch (err) {
      alert("No pude leer el archivo: " + err.message);
    }
  };
  rd.readAsArrayBuffer(file);
}

// Importador del Excel MENSUAL DE CIRUGÍAS (reporte "TRAUMATO <mes> <año>.xls"
// del sistema de la clínica — "Colón S.A.A. · Prestaciones"). Formato: hoja
// única, 6 columnas [PACIENTE | PROFESIONAL QUE REALIZA | INSTITUCION PRIMARIA |
// PRESTACION | FECHA | CANT]. Una fila = una prestación; las filas de un mismo
// paciente van juntas y sólo la PRIMERA trae PACIENTE/PROFESIONAL/INSTITUCION
// (el resto en blanco) → NO se cuentan filas, se cuentan GRUPOS de paciente.
// Pie del reporte: "Cantidad de Resultados: N" = cirugías del mes.
// Decisiones (Marcelo): total del mes = ese N del pie; no contar a FERNANDEZ;
// grupos sin PROFESIONAL → fila "SIN ASIGNAR"; un archivo = un mes.
function estImportarCirugias(file) {
  if (!file) return;
  if (!window.XLSX) { alert("No se pudo cargar el lector de Excel (XLSX). Revisá la conexión."); return; }
  var rd = new FileReader();
  rd.onload = function (e) {
    try {
      var wb = XLSX.read(new Uint8Array(e.target.result), { type: "array", cellDates: false });
      // hoja con más filas
      var ws = wb.Sheets[wb.SheetNames[0]];
      wb.SheetNames.forEach(function (nm) {
        var s = wb.Sheets[nm];
        if (XLSX.utils.sheet_to_json(s, { header: 1 }).length > XLSX.utils.sheet_to_json(ws, { header: 1 }).length) ws = s;
      });
      var rows = XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false, raw: false });

      // El reporte del sistema no siempre exporta las columnas en el mismo orden
      // (en agosto 2026 venía PACIENTE | PROFESIONAL | INSTITUCION, en septiembre
      // PACIENTE | INSTITUCION | PROFESIONAL). Se ubican por el nombre del
      // encabezado y solo se cae al orden histórico si no hay fila de títulos.
      var COL = { pac: 0, prof: 1, inst: 2, pres: 3, fecha: 4 }, hdrRow = -1;
      for (var hi = 0; hi < Math.min(5, rows.length); hi++) {
        var hr = rows[hi] || [];
        var txt = hr.map(function (x) { return String(x == null ? "" : x).toUpperCase(); });
        if (!txt.some(function (t) { return /PACIENTE/.test(t); })) continue;
        var map = { pac: /PACIENTE/, prof: /PROFESIONAL/, inst: /INSTITUCION|INSTITUCIÓN/, pres: /PRESTACION|PRESTACIÓN/, fecha: /FECHA/ };
        Object.keys(map).forEach(function (k) {
          for (var ci = 0; ci < txt.length; ci++) { if (map[k].test(txt[ci])) { COL[k] = ci; return; } }
        });
        hdrRow = hi;
        break;
      }

      var grupos = [], cur = null, detYm = null, totFooter = null;
      var cel = function (r, ci) { return String(r[ci] == null ? "" : r[ci]).trim(); };
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i] || [];
        var c0 = cel(r, COL.pac);
        var cProf = cel(r, COL.prof);
        var cInst = cel(r, COL.inst);
        var c3 = cel(r, COL.pres);
        var c4 = cel(r, COL.fecha);
        var mFoot = /cantidad de resultados:\s*(\d+)/i.exec(c0);
        if (mFoot) { totFooter = parseInt(mFoot[1], 10); break; }
        // Pie del reporte. "CANT:162" viene ANTES de la línea de guiones y, al
        // traer texto en la columna del paciente, se contaba como una cirugía más
        // (el total daba 1 de más que "Cantidad de Resultados" y sumaba una
        // fila fantasma a "sin asignar").
        if (/^cant\s*:/i.test(c0)) break;
        if (/^-{3,}/.test(c0) || /^col[oó]n s\.?a\.?a\.?/i.test(c0) || /^prestaciones$/i.test(c0)) break;
        if (i === hdrRow || (i === 0 && /paciente/i.test(c0))) continue;   // encabezado
        if (!c0 && !cProf && !cInst && !c4) continue;                 // fila vacía
        if (c0) { cur = { prof: cProf, inst: cInst, fecha: c4, nun: null }; grupos.push(cur); }
        // Complejidad NUN: viene como una fila de "prestación" propia dentro del
        // mismo grupo, ej. "(1-125056) NUN-COMPLEJIDAD 7". Si el grupo trae más de
        // una (varias prácticas facturadas), se toma la de mayor complejidad.
        var mNun = /NUN-COMPLEJIDAD\s+(\d+)/i.exec(c3);
        if (mNun && cur) {
          var nv = parseInt(mNun[1], 10);
          if (cur.nun == null || nv > cur.nun) cur.nun = nv;
        }
        if (!detYm) {
          var mF = /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/.exec(c4);
          if (mF) detYm = mF[3] + "-" + String(mF[2]).padStart(2, "0");
        }
      }
      if (!grupos.length) { alert('No encontré cirugías en el archivo. ¿Es el Excel de cirugías del sistema (reporte "TRAUMATO ...")?'); return; }

      var porCir = {}, sinAsignar = 0, excluidos = 0;
      var cob = { art: 0, particular: 0, os: 0 }, porOS = {};
      var nunBandas = { baja: 0, media: 0, alta: 0, muyAlta: 0 }, nunCodificadas = 0;
      grupos.forEach(function (g) {
        if (!g.prof) { sinAsignar++; }
        else {
          var key = estKeyDeMedico(g.prof);
          if (key === "FERNANDEZ") { excluidos++; }
          else { porCir[key] = (porCir[key] || 0) + 1; }
        }
        var instU = g.inst.toUpperCase();
        var mSig = /^\(([^)]+)\)/.exec(g.inst);
        var sig = mSig ? mSig[1].trim() : (instU.indexOf("PARTICULAR") >= 0 ? "PARTICULAR" : "");
        if (sig) porOS[sig] = (porOS[sig] || 0) + 1;
        if (instU.indexOf("PARTICULAR") >= 0) cob.particular++;
        else if (/\bART\b|ART[\).\s]|ASOCIART/.test(instU)) cob.art++;
        else if (sig) cob.os++;
        if (g.nun != null) {
          nunCodificadas++;
          if (g.nun <= 3) nunBandas.baja++;
          else if (g.nun <= 5) nunBandas.media++;
          else if (g.nun <= 7) nunBandas.alta++;
          else nunBandas.muyAlta++;
        }
      });

      var filas = Object.keys(porCir).map(function (k) {
        return { raw: k, key: k, n: porCir[k], ok: EST_MEDICOS.some(function (m) { return m.key === k; }) };
      }).sort(function (a, b) { return b.n - a.n; });
      if (sinAsignar) filas.push({ raw: "(sin profesional en el reporte)", key: "SIN ASIGNAR", n: sinAsignar, ok: true });

      var mm = (new Date()).getMonth();
      var ymX = detYm || ("2026-" + String(mm + 1).padStart(2, "0"));
      estImpPreview = {
        tipo: "cirugias",
        ym: ymX,
        avisos: estAvisosImport("cirugias", ymX),
        filas: filas,
        total: (totFooter != null) ? totFooter : (grupos.length - excluidos),
        grupos: grupos.length,
        sinAsignar: sinAsignar,
        cob: cob,
        porOS: porOS,
        nunBandas: nunBandas,
        nunCodificadas: nunCodificadas
      };
      estPintarAdmin();
    } catch (err) {
      alert("No pude leer el archivo: " + err.message);
    }
  };
  rd.readAsArrayBuffer(file);
}
function estCancelarImport() { estImpPreview = null; estPintarAdmin(); }
function estConfirmarImport() {
  if (!estImpPreview) return;
  var sel = document.getElementById("estImpYm");
  var ym = sel ? sel.value : estImpPreview.ym;
  var p = estImpPreview;
  // Los avisos del preview son del mes detectado; si se eligió otro en el
  // selector, se pregunta acá.
  if (ym !== p.ym) {
    if (!estEs2026(ym) && !confirm("Elegiste un mes de " + ym.split("-")[0] + ": se guarda, pero el módulo hoy solo muestra 2026. ¿Guardar igual?")) return;
    if (EST_IMPORT[p.tipo] && EST_IMPORT[p.tipo][ym] && !confirm("El mes " + ym + " ya está importado. ¿Reemplazarlo?")) return;
  }
  if (p.tipo === "turnos" || p.tipo === "ventanilla") {
    EST_IMPORT[p.tipo][ym] = estSecObjImport(p);
    estGuardar();
    estImpPreview = null;
    estPintarAdmin();
    return;
  }
  var obj = { _ts: new Date().toISOString() };
  var tot = 0;
  p.filas.forEach(function (f) { obj[f.key] = f.n; tot += f.n; });
  if (p.tipo === "cirugias") {
    // El total del mes es el "Cantidad de Resultados" del pie del reporte
    // (excluye Fernández); la suma por cirujano + "SIN ASIGNAR" (ya viene como
    // fila) lo iguala.
    obj._total = (p.total != null) ? p.total : tot;
    if (p.grupos != null) obj._grupos = p.grupos;
    if (p.cob) obj._cob = p.cob;
    if (p.porOS) obj._porOS = p.porOS;
    if (p.nunBandas) obj._nunBandas = p.nunBandas;
    if (p.nunCodificadas != null) obj._nunCodificadas = p.nunCodificadas;
    EST_IMPORT.cirugias[ym] = obj;
  } else {
    obj._total = tot;
    EST_IMPORT.consultas[ym] = obj;
  }
  estGuardar();
  estImpPreview = null;
  estPintarAdmin();
}
function estQuitarMes(ym) {
  var tipo = (estVista === "cirugias" || estVista === "turnos" || estVista === "ventanilla") ? estVista : "consultas";
  if (!confirm("¿Quitar el mes de " + tipo + " importado " + ym + "? (no afecta la semilla)")) return;
  if (EST_IMPORT[tipo]) delete EST_IMPORT[tipo][ym];
  estGuardar();
  estPintarAdmin();
}

// ── ADMIN · Consultas ───────────────────────────────────────────
function estAdminConsultas() {
  var mat = estConsMatriz2026();
  var totMes = estTotalPorMes(mat);
  var meses = estMesesConDato(totMes);
  var ytd = meses.reduce(function (s, m) { return s + (totMes[m] || 0); }, 0);
  var prom = meses.length ? Math.round(ytd / meses.length) : 0;
  var ultMes = meses.length ? meses[meses.length - 1] : null;
  var anioPrev = EST_SEED.consultas.totalPorMesAnual["2025"];
  var deltaTxt = "";
  if (ultMes != null && anioPrev && anioPrev[ultMes] != null) {
    var d = totMes[ultMes] - anioPrev[ultMes];
    deltaTxt = (d >= 0 ? "▲ +" : "▼ ") + estN(Math.abs(d)) + " vs " + estCap(EST_MESES[ultMes]) + " 2025";
  }

  var rank = EST_MEDICOS.map(function (m) {
    var row = mat[m.key] || [];
    var s = row.reduce(function (a, v) { return a + (v || 0); }, 0);
    return { label: m.label, total: s };
  }).filter(function (x) { return x.total > 0; }).sort(function (a, b) { return b.total - a.total; });

  // Mismo período 2025 (servicio) para comparar.
  var srv2025 = EST_SEED.consultas.totalPorMesAnual["2025"];
  var ytd2025 = estSumMeses(srv2025, meses);

  var html = estAvisoHuecos(meses) + '<div class="adm-kpis" style="flex-wrap:wrap">'
    + estKpi("Consultas 2026 (a la fecha)", estN(ytd), estDelta(ytd, ytd2025), "#1f3a2e")
    + estKpi("Promedio mensual", estN(prom), meses.length ? "2025: " + estN(Math.round(ytd2025 / meses.length)) + "/mes" : "", "#1c78b0")
    + estKpi("Último mes cargado", ultMes != null ? estCap(EST_MESES[ultMes]) + " · " + estN(totMes[ultMes]) : "—", deltaTxt, "#c9933a")
    + '</div>';

  html += '<div data-est-grid="1" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;margin-top:6px">'
    + estChartCard("Evolución mensual — servicio (2026 vs 2025 · 2024)", "estChartConsEvo", 260)
    + estChartCard("Ranking por profesional · 2026 vs 2025 (mismo período)", "estChartConsRank", Math.max(240, rank.length * 30))
    + '</div>';

  // Tabla prof × mes + comparación 2025
  html += '<div style="margin-top:14px">' + estCardWrap("Detalle por profesional y mes · 2026",
    estTablaMatriz(mat, totMes, meses, EST_SEED.consultas.porProf2025)) + '</div>';
  return html;
}

// ── ADMIN · Cirugías ────────────────────────────────────────────
function estAdminCirugias() {
  var mat = estCxMatriz2026();
  var totMes = estTotalPorMes(mat);
  var meses = estMesesConDato(totMes);
  var cob = estCxCoberturaPorMes();
  var ytd = estCxYtdCobertura();
  var totYtd = meses.reduce(function (s, m) { return s + (totMes[m] || 0); }, 0);

  var rank = EST_MEDICOS.map(function (m) {
    var row = mat[m.key] || [];
    var s = row.reduce(function (a, v) { return a + (v || 0); }, 0);
    return { label: m.label, total: s };
  }).filter(function (x) { return x.total > 0; }).sort(function (a, b) { return b.total - a.total; });

  // ART / particular se comparan contra los meses que tienen cobertura cargada
  // y el % sale sobre el total de esos mismos meses (antes se dividía por la
  // suma por cirujano, que no es la misma base).
  var c25 = EST_SEED.cirugias.coberturaPorMes2025;
  var mesesCob = estMesesConDato(cob.total);
  var totYtd2025 = estSumMeses(c25.total, meses);
  var artYtd2025 = estSumMeses(c25.art, mesesCob);
  var parYtd2025 = estSumMeses(c25.particular, mesesCob);

  var html = estAvisoHuecos(meses) + '<div class="adm-kpis" style="flex-wrap:wrap">'
    + estKpi("Cirugías 2026 (a la fecha)", estN(totYtd), estDelta(totYtd, totYtd2025), "#1f3a2e")
    + estKpi("Con ART", estN(ytd.art), estPct(ytd.art / (ytd.total || 1)) + " · 2025: " + estN(artYtd2025), "#d85a30")
    + estKpi("Particulares", estN(ytd.particular), estPct(ytd.particular / (ytd.total || 1)) + " · 2025: " + estN(parYtd2025), "#7f77dd")
    + '</div>';

  html += '<div data-est-grid="1" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;margin-top:6px">'
    + estChartCard("Evolución mensual (2026 vs 2025 · 2024)", "estChartCxEvo", 260)
    + estChartCard("Ranking por cirujano · 2026 vs 2025 (mismo período)", "estChartCxRank", Math.max(240, rank.length * 30))
    + estChartCard("Cobertura por mes · 2026 (ART / particular / obras sociales)", "estChartCxCob", 260)
    + estChartCard("Cobertura acumulada · 2026 vs 2025", "estChartCxDona", 260)
    + '</div>';

  html += '<div style="margin-top:14px">' + estCardWrap("Detalle por cirujano y mes · 2026",
    estTablaMatriz(mat, totMes, meses, EST_SEED.cirugias.porCirujano2025)) + '</div>';

  html += '<div style="margin-top:14px">' + estCardWrap("Consultas que terminan en cirugía · 2026", estTablaConversion()) + '</div>';

  html += '<div style="margin-top:14px">' + estCardWrap("Por obra social individual · 2026", estTablaObraSocial()) + '</div>';
  return html;
}

// ── Desglose por obra social / ART ──────────────────────────────
// Sale de los meses importados con el Excel de cirugías (obj._porOS: sigla
// entre paréntesis de INSTITUCION PRIMARIA → cantidad). La semilla (ene-jul,
// del PDF) no trae este dato, así que solo cubre los meses importados.
function estTablaObraSocial() {
  var esc = function (t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
  var meses = Object.keys(EST_IMPORT.cirugias || {}).filter(function (ym) {
    return estEs2026(ym) && EST_IMPORT.cirugias[ym] && EST_IMPORT.cirugias[ym]._porOS;
  }).sort();
  if (!meses.length) {
    return '<div style="font-size:0.78rem;color:var(--co-ink-dim,#6b6a5a);line-height:1.5">'
      + 'Todavía no hay meses importados con el desglose por obra social. Enero a julio vienen del PDF del sistema, que solo trae ART / particular / resto agrupado; '
      + 'cada mes que se importe con el Excel de cirugías suma su desglose acá.</div>';
  }
  var porOS = {};
  meses.forEach(function (ym) {
    var o = EST_IMPORT.cirugias[ym]._porOS;
    Object.keys(o).forEach(function (sig) { porOS[sig] = (porOS[sig] || 0) + (o[sig] || 0); });
  });
  var tot = estSum(Object.keys(porOS).map(function (k) { return porOS[k]; }));
  // Misma regla que presentacion.js: las ART terminan en "ART" (ANDINA ART,
  // PROV.ART, ASOCIART); /ART/ sin ancla matchearía PARTICULAR.
  var esArt = function (sg) { return /ART$/i.test(sg); };
  var filas = Object.keys(porOS).sort(function (a, b) { return porOS[b] - porOS[a]; }).map(function (sg) {
    return '<tr style="border-top:1px solid var(--co-line,#d9d0b8)">'
      + '<td style="padding:4px 8px;font-weight:600">' + esc(sg) + '</td>'
      + '<td style="padding:4px 8px;color:var(--co-ink-dim,#6b6a5a)">' + (esArt(sg) ? "ART" : (/PARTICULAR/i.test(sg) ? "Particular" : "Obra social")) + '</td>'
      + '<td style="padding:4px 8px;text-align:right">' + estN(porOS[sg]) + '</td>'
      + '<td style="padding:4px 8px;text-align:right">' + (tot ? estPct(porOS[sg] / tot) : "—") + '</td></tr>';
  }).join("");
  var mesesTxt = meses.map(function (ym) { return EST_MESES_CORTO[parseInt(ym.split("-")[1], 10) - 1]; }).join(", ");
  return '<div style="max-height:320px;overflow:auto"><table style="width:100%;border-collapse:collapse;font-size:0.76rem">'
    + '<thead><tr style="background:rgba(32,36,31,.05)"><th style="padding:5px 8px;text-align:left">Cobertura</th><th style="padding:5px 8px;text-align:left">Tipo</th>'
    + '<th style="padding:5px 8px;text-align:right">Cirugías</th><th style="padding:5px 8px;text-align:right">%</th></tr></thead>'
    + '<tbody>' + filas + '<tr style="background:rgba(32,36,31,.05);font-weight:800"><td style="padding:5px 8px" colspan="2">TOTAL</td>'
    + '<td style="padding:5px 8px;text-align:right">' + estN(tot) + '</td><td style="padding:5px 8px;text-align:right">100%</td></tr></tbody></table></div>'
    + '<div style="margin-top:8px;font-size:0.72rem;color:var(--co-ink-dim,#6b6a5a);line-height:1.5">Meses incluidos: ' + mesesTxt
    + ' (los importados con el Excel de cirugías; enero a julio no traen este dato). Se cuenta una cirugía por paciente, según la institución del reporte.</div>';
}

// ── Indicador: cirugías cada 100 consultas ──────────────────────
// Por profesional y por mes, más el total del servicio. Solo los meses que
// tienen cargadas las DOS cosas (consultas y cirugías). Es un cociente entre
// totales del mes: no sigue a cada paciente.
// soloKey (opcional): clave de UN médico → versión del portal profesional:
// solo su fila ("Mis números") y la del servicio como referencia. La fila
// del servicio lleva data-est-skip para que no viaje en el PDF/JPG del
// profesional. Devuelve "" si ese médico no tiene consultas cargadas.
function estTablaConversion(soloKey) {
  var cons = estConsMatriz2026(), cx = estCxMatriz2026();
  var totC = estTotalPorMes(cons), totX = estTotalPorMes(cx);
  var meses = [];
  for (var m = 0; m < 12; m++) if (totC[m] && totX[m] != null) meses.push(m);
  if (!meses.length) return '<div style="font-size:0.78rem;color:var(--co-ink-dim,#6b6a5a)">Todavía no hay ningún mes con consultas y cirugías cargadas a la vez.</div>';

  var pct = function (x, c) { return c ? estPct(x / c) : "—"; };
  // Celda: "269 cons · 5 cx" arriba y el porcentaje abajo.
  var celda = function (x, c, peso) {
    if (!c) return '<td style="padding:4px 8px;text-align:right">—</td>';
    return '<td style="padding:4px 8px;text-align:right;white-space:nowrap">'
      + '<div style="font-size:0.68rem;color:var(--co-ink-dim,#6b6a5a)">' + estN(c) + ' cons · ' + estN(x) + ' cx</div>'
      + '<div style="font-weight:' + peso + '">' + pct(x, c) + '</div></td>';
  };
  var filas = EST_MEDICOS.map(function (md) {
    var rc = cons[md.key] || [], rx = cx[md.key] || [];
    var sc = 0, sx = 0;
    meses.forEach(function (mm) { if (rc[mm]) { sc += rc[mm]; sx += rx[mm] || 0; } });
    return { key: md.key, label: md.label, rc: rc, rx: rx, sc: sc, sx: sx };
  }).filter(function (f) { return soloKey ? (f.key === soloKey && f.sc > 0) : (f.sc > 0 && f.sx > 0); })
    .sort(function (a, b) { return b.sx / b.sc - a.sx / a.sc; });
  if (soloKey) {
    if (!filas.length) return "";
    filas[0].label = "Mis números";
  }

  var fijo = "position:sticky;left:0;background:var(--co-card,#fbf8f0)";
  var th = '<th style="padding:5px 8px;text-align:left;' + fijo + '">' + (soloKey ? "" : "Médico") + '</th>';
  meses.forEach(function (mm) { th += '<th style="padding:5px 8px;text-align:right">' + EST_MESES_CORTO[mm] + '</th>'; });
  th += '<th style="padding:5px 8px;text-align:right">Total 2026</th>';

  var body = filas.map(function (f) {
    var tds = '<td style="padding:4px 8px;font-weight:600;' + fijo + '">' + f.label + '</td>';
    meses.forEach(function (mm) { tds += celda(f.rx[mm] || 0, f.rc[mm], 600); });
    return '<tr style="border-top:1px solid var(--co-line,#d9d0b8)">' + tds + celda(f.sx, f.sc, 800) + '</tr>';
  }).join("");

  var gc = 0, gx = 0;
  var tot = '<td style="padding:5px 8px;font-weight:800;position:sticky;left:0;background:rgba(32,36,31,.05)">TOTAL SERVICIO</td>';
  meses.forEach(function (mm) {
    gc += totC[mm]; gx += totX[mm];
    tot += celda(totX[mm], totC[mm], 800);
  });
  tot += celda(gx, gc, 800);

  return '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:0.76rem">'
    + '<thead><tr style="background:rgba(32,36,31,.05)">' + th + '</tr></thead>'
    + '<tbody>' + body + '<tr' + (soloKey ? ' data-est-skip="1"' : '') + ' style="background:rgba(32,36,31,.05)">' + tot + '</tr></tbody></table></div>'
    + '<div style="margin-top:8px;font-size:0.72rem;color:var(--co-ink-dim,#6b6a5a);line-height:1.5">En cada celda: consultas y cirugías (cx) del mes, y qué porcentaje representan las cirugías. '
    + (soloKey
        ? (filas[0].sx ? 'En el período operaste 1 de cada ' + Math.round(filas[0].sc / filas[0].sx) + ' consultas.' : '')
        : 'En el período: ' + estN(gc) + ' consultas y ' + estN(gx) + ' cirugías (1 cada ' + Math.round(gc / gx) + ').') + '<br>'
    + 'Ojo con el mes suelto: un paciente puede consultar a fin de un mes y operarse a principios del siguiente, así que esa cirugía cuenta en un mes distinto al de su consulta. El <b>Total 2026</b> compensa ese corrimiento y es el dato más representativo.</div>';
}

// ── Tabla genérica médico × mes ─────────────────────────────────
// cmp2025 (opcional): { KEY: [12 valores] } → agrega columnas "2025 (mismo
// período)" y "Δ" comparando contra los mismos meses de 2025 que 2026 tiene cargados.
function estTablaMatriz(mat, totMes, meses, cmp2025) {
  var cmp = cmp2025 || null;
  var filas = EST_MEDICOS.map(function (m) {
    var row = mat[m.key];
    if (!row) return null;
    var tot = row.reduce(function (a, v) { return a + (v || 0); }, 0);
    if (!tot) return null;
    var prev = cmp && cmp[m.key] ? estSumMeses(cmp[m.key], meses) : null;
    return { label: m.label, row: row, tot: tot, prev: prev };
  }).filter(Boolean).sort(function (a, b) { return b.tot - a.tot; });
  // Cirugías sin profesional asignado en el reporte — va al final (no es del roster).
  if (mat["SIN ASIGNAR"]) {
    var srow = mat["SIN ASIGNAR"];
    var stot = srow.reduce(function (a, v) { return a + (v || 0); }, 0);
    if (stot) filas.push({ label: "Sin asignar", row: srow, tot: stot, prev: null });
  }

  var th = '<th style="padding:5px 8px;text-align:left;position:sticky;left:0;background:var(--co-card,#fbf8f0)">Médico</th>';
  meses.forEach(function (m) { th += '<th style="padding:5px 8px;text-align:right">' + EST_MESES_CORTO[m] + '</th>'; });
  th += '<th style="padding:5px 8px;text-align:right">Total 2026</th>';
  if (cmp) th += '<th style="padding:5px 8px;text-align:right;color:' + EST_COL_2025 + '">2025 (mismo per.)</th><th style="padding:5px 8px;text-align:right">Δ</th>';

  var body = filas.map(function (f) {
    var tds = '<td style="padding:4px 8px;font-weight:600;position:sticky;left:0;background:var(--co-card,#fbf8f0)">' + f.label + '</td>';
    meses.forEach(function (m) { tds += '<td style="padding:4px 8px;text-align:right">' + estN(f.row[m]) + '</td>'; });
    tds += '<td style="padding:4px 8px;text-align:right;font-weight:700">' + estN(f.tot) + '</td>';
    if (cmp) {
      var d = f.prev == null ? null : f.tot - f.prev;
      var dc = d == null ? "var(--co-ink-dim,#6b6a5a)" : (d > 0 ? "#166534" : (d < 0 ? "#b13a2c" : "#6b6a5a"));
      var dt = d == null ? "–" : (d > 0 ? "+" : "") + estN(d);
      tds += '<td style="padding:4px 8px;text-align:right;color:' + EST_COL_2025 + '">' + estN(f.prev) + '</td>'
           + '<td style="padding:4px 8px;text-align:right;font-weight:600;color:' + dc + '">' + dt + '</td>';
    }
    return '<tr>' + tds + '</tr>';
  }).join("");

  var totRow = '<td style="padding:5px 8px;font-weight:800;position:sticky;left:0;background:rgba(32,36,31,.05)">TOTAL</td>';
  var gran = 0;
  meses.forEach(function (m) { totRow += '<td style="padding:5px 8px;text-align:right;font-weight:800">' + estN(totMes[m]) + '</td>'; gran += (totMes[m] || 0); });
  totRow += '<td style="padding:5px 8px;text-align:right;font-weight:800">' + estN(gran) + '</td>';
  if (cmp) {
    var granPrev = filas.reduce(function (s, f) { return s + (f.prev || 0); }, 0);
    var gd = gran - granPrev;
    totRow += '<td style="padding:5px 8px;text-align:right;font-weight:800;color:' + EST_COL_2025 + '">' + estN(granPrev) + '</td>'
            + '<td style="padding:5px 8px;text-align:right;font-weight:800;color:' + (gd >= 0 ? "#166534" : "#b13a2c") + '">' + (gd >= 0 ? "+" : "") + estN(gd) + '</td>';
  }

  return '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:0.76rem">'
    + '<thead><tr style="background:rgba(32,36,31,.05)">' + th + '</tr></thead>'
    + '<tbody>' + body + '<tr style="background:rgba(32,36,31,.05)">' + totRow + '</tr></tbody></table></div>';
}

// ── Charts admin ───────────────────────────────────────────────
function estDestruir(ids) {
  ids.forEach(function (id) {
    if (estChartInstances[id]) { estChartInstances[id].destroy(); delete estChartInstances[id]; }
  });
}
function estChartBase() {
  var dark = document.documentElement.getAttribute("data-theme") === "dark";
  Chart.defaults.color = dark ? "rgba(241,237,226,.75)" : "#20241f";
  Chart.defaults.font.family = "'Segoe UI', system-ui, sans-serif";
  return { grid: dark ? "rgba(241,237,226,.08)" : "rgba(32,36,31,.08)" };
}
function estInitChartsConsultas() {
  estDestruir(["estChartConsEvo", "estChartConsRank", "estChartCxEvo", "estChartCxRank", "estChartCxCob", "estChartCxDona"].concat(EST_SEC_CHARTS));
  if (!window.Chart) return;
  var b = estChartBase();
  var mat = estConsMatriz2026();
  var totMes = estTotalPorMes(mat);
  var tpa = EST_SEED.consultas.totalPorMesAnual;

  var evo = document.getElementById("estChartConsEvo");
  if (evo) {
    var cur2026 = totMes.map(function (v, i) { return v != null ? v : (tpa["2026"][i]); });
    estChartInstances.estChartConsEvo = new Chart(evo, {
      type: "line",
      data: {
        labels: EST_MESES_CORTO,
        datasets: [
          { label: "2026", data: cur2026, borderColor: "#1f3a2e", backgroundColor: "rgba(31,58,46,.15)", tension: .3, fill: true, spanGaps: false },
          { label: "2025", data: tpa["2025"], borderColor: "#c9933a", borderDash: [5, 4], tension: .3, fill: false },
          { label: "2024", data: tpa["2024"], borderColor: "#7f77dd", borderDash: [2, 3], tension: .3, fill: false }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "bottom", labels: { boxWidth: 10, font: { size: 10 } } } },
        scales: { x: { grid: { display: false } }, y: { grid: { color: b.grid }, beginAtZero: false } }
      }
    });
  }

  var rk = document.getElementById("estChartConsRank");
  if (rk) {
    var mesesCmp = estMesesConDato(totMes);
    var p2025 = EST_SEED.consultas.porProf2025;
    var rank = EST_MEDICOS.map(function (m) {
      var row = mat[m.key] || [];
      return {
        label: m.label,
        total: row.reduce(function (a, v) { return a + (v || 0); }, 0),
        prev: p2025[m.key] ? estSumMeses(p2025[m.key], mesesCmp) : null
      };
    }).filter(function (x) { return x.total > 0; }).sort(function (a, b2) { return b2.total - a.total; });
    estChartInstances.estChartConsRank = new Chart(rk, {
      type: "bar",
      data: {
        labels: rank.map(function (r) { return r.label; }),
        datasets: [
          { label: "2026", data: rank.map(function (r) { return r.total; }), backgroundColor: "#1c78b0", borderRadius: 4 },
          { label: "2025 (mismo período)", data: rank.map(function (r) { return r.prev; }), backgroundColor: EST_COL_2025, borderRadius: 4 }
        ]
      },
      options: {
        indexAxis: "y", responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "bottom", labels: { boxWidth: 10, font: { size: 10 } } } },
        scales: { x: { grid: { color: b.grid } }, y: { grid: { display: false }, ticks: { autoSkip: false } } }
      }
    });
  }
}
function estInitChartsCirugias() {
  estDestruir(["estChartConsEvo", "estChartConsRank", "estChartCxEvo", "estChartCxRank", "estChartCxCob", "estChartCxDona"].concat(EST_SEC_CHARTS));
  if (!window.Chart) return;
  var b = estChartBase();
  var mat = estCxMatriz2026();
  var totMes = estTotalPorMes(mat);
  var apm = EST_SEED.cirugias.anualPorMes;
  var cob = estCxCoberturaPorMes();
  var ytd = estCxYtdCobertura();

  var evo = document.getElementById("estChartCxEvo");
  if (evo) {
    var cur = totMes.map(function (v, i) { return v != null ? v : apm["2026"][i]; });
    estChartInstances.estChartCxEvo = new Chart(evo, {
      type: "line",
      data: {
        labels: EST_MESES_CORTO,
        datasets: [
          { label: "2026", data: cur, borderColor: "#1f3a2e", backgroundColor: "rgba(31,58,46,.15)", tension: .3, fill: true },
          { label: "2025", data: apm["2025"], borderColor: "#c9933a", borderDash: [5, 4], tension: .3, fill: false },
          { label: "2024", data: apm["2024"], borderColor: "#7f77dd", borderDash: [2, 3], tension: .3, fill: false }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "bottom", labels: { boxWidth: 10, font: { size: 10 } } } },
        scales: { x: { grid: { display: false } }, y: { grid: { color: b.grid }, beginAtZero: true } }
      }
    });
  }

  var rk = document.getElementById("estChartCxRank");
  if (rk) {
    var mesesCmp = estMesesConDato(totMes);
    var c2025 = EST_SEED.cirugias.porCirujano2025;
    var rank = EST_MEDICOS.map(function (m) {
      var row = mat[m.key] || [];
      return {
        label: m.label,
        total: row.reduce(function (a, v) { return a + (v || 0); }, 0),
        prev: c2025[m.key] ? estSumMeses(c2025[m.key], mesesCmp) : null
      };
    }).filter(function (x) { return x.total > 0; }).sort(function (a, b2) { return b2.total - a.total; });
    estChartInstances.estChartCxRank = new Chart(rk, {
      type: "bar",
      data: {
        labels: rank.map(function (r) { return r.label; }),
        datasets: [
          { label: "2026", data: rank.map(function (r) { return r.total; }), backgroundColor: "#1f3a2e", borderRadius: 4 },
          { label: "2025 (mismo período)", data: rank.map(function (r) { return r.prev; }), backgroundColor: EST_COL_2025, borderRadius: 4 }
        ]
      },
      options: {
        indexAxis: "y", responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "bottom", labels: { boxWidth: 10, font: { size: 10 } } } },
        scales: { x: { grid: { color: b.grid } }, y: { grid: { display: false }, ticks: { autoSkip: false } } }
      }
    });
  }

  var cobC = document.getElementById("estChartCxCob");
  if (cobC) {
    var n = 7;
    for (var ci = 0; ci < 12; ci++) if (cob.total[ci] != null) n = Math.max(n, ci + 1);
    var art = cob.art.slice(0, n).map(function (v) { return v || 0; });
    var par = cob.particular.slice(0, n).map(function (v) { return v || 0; });
    var resto = cob.total.slice(0, n).map(function (t, i) { return (t || 0) - art[i] - par[i]; });
    estChartInstances.estChartCxCob = new Chart(cobC, {
      type: "bar",
      data: {
        labels: EST_MESES_CORTO.slice(0, n),
        datasets: [
          { label: "Obras sociales", data: resto, backgroundColor: "#1c78b0" },
          { label: "ART", data: art, backgroundColor: "#d85a30" },
          { label: "Particular", data: par, backgroundColor: "#7f77dd" }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "bottom", labels: { boxWidth: 10, font: { size: 10 } } } },
        scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, grid: { color: b.grid } } }
      }
    });
  }

  var dona = document.getElementById("estChartCxDona");
  if (dona) {
    var mesesCob = estMesesConDato(cob.total);
    var restoYtd = ytd.otras;
    var c25 = EST_SEED.cirugias.coberturaPorMes2025;
    var art25 = estSumMeses(c25.art, mesesCob), par25 = estSumMeses(c25.particular, mesesCob);
    var resto25 = estSumMeses(c25.total, mesesCob) - art25 - par25;
    // Canvas no entiende var(--co-card): se lee el valor del tema actual.
    var bordeDona = (getComputedStyle(document.documentElement).getPropertyValue("--co-card") || "").trim() || "#fbf8f0";
    estChartInstances.estChartCxDona = new Chart(dona, {
      type: "doughnut",
      data: {
        labels: ["Obras sociales", "ART", "Particular"],
        datasets: [
          { label: "2026", data: [restoYtd, ytd.art, ytd.particular], backgroundColor: ["#1c78b0", "#d85a30", "#7f77dd"], borderWidth: 1, borderColor: bordeDona },
          { label: "2025", data: [resto25, art25, par25], backgroundColor: ["rgba(28,120,176,.4)", "rgba(216,90,48,.4)", "rgba(127,119,221,.4)"], borderWidth: 1, borderColor: bordeDona }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: "42%",
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 10, font: { size: 10 } } },
          tooltip: { callbacks: { label: function (c) { return (c.dataset.label || "") + " · " + c.label + ": " + estN(c.parsed); } } }
        }
      }
    });
  }
}

// ══════ PORTAL PROFESIONAL ═══════════════════════════════════════
function renderEstadisticasProf(doctor) {
  var pane = document.getElementById("pane-estadisticas");
  if (!pane) return;
  estCargar(function () {
    if (document.getElementById("estProfRoot")) estPintarProf(doctor);
  });
  estPintarProf(doctor);
}

function estPintarProf(doctor) {
  var pane = document.getElementById("pane-estadisticas");
  if (!pane) return;
  estProfDoctor = doctor;   // lo necesita la exportación para repintar
  var apellido = (doctor && doctor.apellido) ? doctor.apellido.toUpperCase() : "";

  var consMat = estConsMatriz2026();
  var cxMat   = estCxMatriz2026();
  var misC = consMat[apellido] || new Array(12).fill(null);
  var misX = cxMat[apellido]   || new Array(12).fill(null);
  var totC = estTotalPorMes(consMat);
  var totX = estTotalPorMes(cxMat);
  var mesesC = estMesesConDato(totC);
  var mesesX = estMesesConDato(totX);

  var misC2025 = (EST_SEED.consultas.porProf2025[apellido] || null);
  var misX2025 = (EST_SEED.cirugias.porCirujano2025[apellido] || null);

  var miCYtd = misC.reduce(function (a, v) { return a + (v || 0); }, 0);
  var miXYtd = misX.reduce(function (a, v) { return a + (v || 0); }, 0);
  var miCYtd25 = misC2025 ? estSumMeses(misC2025, mesesC) : null;
  var miXYtd25 = misX2025 ? estSumMeses(misX2025, mesesX) : null;
  var srvCYtd = mesesC.reduce(function (a, m) { return a + (totC[m] || 0); }, 0);
  var srvXYtd = mesesX.reduce(function (a, m) { return a + (totX[m] || 0); }, 0);

  // Puesto en el ranking de cirugías (sin nombrar a nadie)
  var rankX = EST_MEDICOS.map(function (m) {
    var row = cxMat[m.key] || [];
    return { key: m.key, total: row.reduce(function (a, v) { return a + (v || 0); }, 0) };
  }).filter(function (x) { return x.total > 0; }).sort(function (a, b) { return b.total - a.total; });
  var puestoX = rankX.findIndex(function (x) { return x.key === apellido; });
  var puestoTxt = puestoX >= 0 ? ("N.º " + (puestoX + 1) + " de " + rankX.length) : "—";

  var mp = function (n) { return estN(n); };
  var html = '<div id="estProfRoot" style="padding:4px 0">';
  html += '<div data-est-skip="1" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">'
    + '<div class="mp-section-label">Estadísticas del servicio</div>'
    + '<div style="display:flex;gap:6px;flex-wrap:wrap">'
    + (typeof estExpBotonesProf === "function" ? estExpBotonesProf() : "")
    + '</div></div>';

  html += '<div class="adm-kpis" style="flex-wrap:wrap;margin-bottom:12px">'
    + estKpi("Mis consultas 2026", mp(miCYtd), estDelta(miCYtd, miCYtd25), "#1c78b0")
    + estKpi("Mis cirugías 2026", mp(miXYtd), estDelta(miXYtd, miXYtd25), "#1f3a2e")
    + estKpi("Mi lugar en cirugías", puestoTxt, "por volumen 2026", "#c9933a", 'data-est-skip="1"')
    + '</div>';

  html += '<div data-est-grid="1" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">'
    + estChartCard("Mis consultas por mes · 2026 vs 2025", "estProfCons", 220)
    + estChartCard("Mis cirugías por mes · 2026 vs 2025", "estProfCx", 220)
    + estChartCard("Mi participación en el total del servicio · 2026", "estProfPart", 220, 'data-est-skip="1"')
    + '</div>';

  var conv = estTablaConversion(apellido);
  if (conv) html += '<div style="margin-top:14px">' + estCardWrap("Mis consultas que terminan en cirugía · 2026", conv) + '</div>';

  html += '<div data-est-skip="1" style="margin-top:12px;font-size:0.72rem;color:var(--co-ink-dim,#6b6a5a)">'
    + 'La barra <span style="color:' + EST_COL_2025 + ';font-weight:700">ámbar</span> es 2025, para comparar. Tus números se comparan contra el total de CEOT; el detalle individual del resto solo lo ve la administración.'
    + '</div>';
  html += '</div>';

  pane.innerHTML = html;
  if (window.lucide) lucide.createIcons();

  estProfCtx = { misC: misC, misX: misX, totC: totC, totX: totX, misC2025: misC2025, misX2025: misX2025 };
  estProfActivarCharts();
}

// Se llama también desde cambiarTab() al mostrar la pestaña (los canvas
// en un pane oculto miden 0 y Chart.js no dibuja).
function estProfActivarCharts() {
  if (!estProfCtx || !window.Chart) return;
  if (!document.getElementById("estProfCons")) return;
  estDestruir(["estProfCons", "estProfCx", "estProfPart"]);
  var b = estChartBase();
  var c = estProfCtx;

  var grpOpts = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { position: "bottom", labels: { boxWidth: 10, font: { size: 10 } } } },
    scales: { x: { grid: { display: false } }, y: { grid: { color: b.grid }, beginAtZero: true } }
  };
  estChartInstances.estProfCons = new Chart(document.getElementById("estProfCons"), {
    type: "bar",
    data: { labels: EST_MESES_CORTO, datasets: [
      { label: "2026", data: c.misC, backgroundColor: "#1c78b0", borderRadius: 4 },
      { label: "2025", data: c.misC2025 || [], backgroundColor: EST_COL_2025, borderRadius: 4 }
    ] },
    options: grpOpts
  });
  estChartInstances.estProfCx = new Chart(document.getElementById("estProfCx"), {
    type: "bar",
    data: { labels: EST_MESES_CORTO, datasets: [
      { label: "2026", data: c.misX, backgroundColor: "#1f3a2e", borderRadius: 4 },
      { label: "2025", data: c.misX2025 || [], backgroundColor: EST_COL_2025, borderRadius: 4 }
    ] },
    options: grpOpts
  });
  var partC = document.getElementById("estProfPart");
  if (partC) {
    var pc = c.misC.map(function (v, i) { return (v != null && c.totC[i]) ? Math.round(v / c.totC[i] * 1000) / 10 : null; });
    var px = c.misX.map(function (v, i) { return (v != null && c.totX[i]) ? Math.round(v / c.totX[i] * 1000) / 10 : null; });
    estChartInstances.estProfPart = new Chart(partC, {
      type: "line",
      data: {
        labels: EST_MESES_CORTO,
        datasets: [
          { label: "% consultas", data: pc, borderColor: "#1c78b0", tension: .3, fill: false, spanGaps: true },
          { label: "% cirugías", data: px, borderColor: "#1f3a2e", tension: .3, fill: false, spanGaps: true }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { position: "bottom", labels: { boxWidth: 10, font: { size: 10 } } }, tooltip: { callbacks: { label: function (ctx) { return ctx.dataset.label + ": " + (ctx.parsed.y == null ? "—" : ctx.parsed.y + "%"); } } } },
        scales: { x: { grid: { display: false } }, y: { grid: { color: b.grid }, beginAtZero: true, ticks: { callback: function (v) { return v + "%"; } } } }
      }
    });
  }
}

// ══════ Perfil quirúrgico — consolidado en vivo para Presentación ═════
// A diferencia del resto del módulo (que blenderea semilla + import), esto
// SOLO usa EST_IMPORT.cirugias: la semilla vieja no trae NUN/obra social
// individual, así que mezclarla daría números falsos. Cada mes que Marcelo
// (re)importe por acá con esImportarCirugias() sube automáticamente la
// cobertura de presPerfilHtml() en presentacion.js — ver esa función para el
// fallback cuando todavía no hay ningún mes con NUN cargado.
function estCxPerfilQuirurgicoLive() {
  var meses = Object.keys(EST_IMPORT.cirugias || {}).filter(estEs2026).sort();
  var out = {
    totalCx: 0,
    nunCodificadas: 0,
    nunBandas: { baja: 0, media: 0, alta: 0, muyAlta: 0 },
    cob: { art: 0, particular: 0, os: 0 },
    porOS: {},
    cirujanos: {},
    mesesConDato: meses,
    mesesConNun: []
  };
  meses.forEach(function (ym) {
    var o = EST_IMPORT.cirugias[ym];
    if (!o) return;
    out.totalCx += o._total || 0;
    if (o._cob) {
      out.cob.art += o._cob.art || 0;
      out.cob.particular += o._cob.particular || 0;
      out.cob.os += o._cob.os || 0;
    }
    if (o._porOS) {
      Object.keys(o._porOS).forEach(function (sig) {
        out.porOS[sig] = (out.porOS[sig] || 0) + o._porOS[sig];
      });
    }
    Object.keys(o).forEach(function (k) {
      if (k.charAt(0) === "_") return;
      out.cirujanos[k] = (out.cirujanos[k] || 0) + o[k];
    });
    if (o._nunBandas) {
      out.mesesConNun.push(ym);
      out.nunCodificadas += o._nunCodificadas || 0;
      out.nunBandas.baja += o._nunBandas.baja || 0;
      out.nunBandas.media += o._nunBandas.media || 0;
      out.nunBandas.alta += o._nunBandas.alta || 0;
      out.nunBandas.muyAlta += o._nunBandas.muyAlta || 0;
    }
  });
  return out;
}
