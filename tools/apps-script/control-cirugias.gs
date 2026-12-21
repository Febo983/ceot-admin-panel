// ════════════════════════════════════════════════════════════════════════
// Control de cirugías — Apps Script de SOLO LECTURA de la planilla
// "CIRUGIAS 2026" (la que se trabaja junto con quirófano).
//
// Lo usa el módulo "Control de cirugías" del panel (js/control-cx.js).
// Reemplaza la lectura vía corsproxy.io (un proxy de terceros por donde
// pasaban datos de pacientes): esto corre en la cuenta de Google de CEOT y
// le contesta directo al panel.
//
// Seguridad:
//   · Cada pedido trae el token de la sesión del panel. Se valida contra el
//     Script de Liquidación (action=whoami), el mismo que emite los tokens.
//   · Admin → todas las filas. Profesional → SOLO las filas donde figura su
//     apellido en la columna MEDICO. El médico sale del token, nunca de un
//     parámetro del pedido.
//   · No escribe nada en la planilla.
//
// Cómo publicarlo (una sola vez):
//   1. script.google.com → Nuevo proyecto → pegar este archivo entero.
//   2. Implementar → Nueva implementación → Tipo: Aplicación web.
//        Ejecutar como: Yo   ·   Quién tiene acceso: Cualquier usuario
//   3. Autorizar (pide permiso para leer hojas de cálculo y conectarse a
//      servicios externos: este último es para validar el token).
//   4. Copiar la URL que termina en /exec y pasarla para ponerla en
//      CTRLCX_ENDPOINT (js/control-cx.js).
// ════════════════════════════════════════════════════════════════════════

var CX_SHEET_ID = "1F4vkoxgKU9GJP_7lDYoZtXTh6hhbXV6cP53fFs5EWGU";
var CX_LIQ_ENDPOINT = "https://script.google.com/macros/s/AKfycbyTQSTf6gQEXFZYgrI2MPnS8RcxKOy7M-C-UD4PZsNtqtse8iK_Jy46oK-yFAAJ8kt3yw/exec";
// La planilla arranca en enero de este año: las pestañas van en orden y el
// año sube cuando el mes "vuelve" (12/… → 05/1).
var CX_ANIO_PRIMERA_PESTANA = 2026;
var CX_DESDE_DEF = "2026-12-01";
var CX_CACHE_SEG = 120;           // la planilla cambia seguido: 2 minutos

// user del panel → cómo puede aparecer en la columna MEDICO
var CX_ALIAS = {
  delacolina: ["DE LA COLINA", "DLC", "COLINA"],
  bruni: ["BRUNI"], corelich: ["CORELICH"], deganutti: ["DEGANUTTI"],
  fisser: ["FISSER"], guilera: ["GUILERA"], labayen: ["LABAYEN"],
  mazzola: ["MAZZOLA"], trivellini: ["TRIVELLINI"], leon: ["LEON"],
  perlasco: ["PERLASCO"], soule: ["SOULE"], garmendia: ["GARMENDIA"]
};

function doGet(e) {
  var p = (e && e.parameter) || {};
  var cb = String(p.callback || "");
  var out;
  try {
    var ses = cxValidarToken(p.token);
    if (!ses) out = { status: "error", message: "sesión inválida: volvé a entrar al panel" };
    else {
      var desde = /^\d{4}-\d{2}-\d{2}$/.test(p.desde || "") ? p.desde : CX_DESDE_DEF;
      var todo = cxLeerConCache(desde);
      var filas = todo.filas;
      if (ses.role !== "admin") {
        var alias = CX_ALIAS[ses.user] || [String(ses.user || "").toUpperCase()];
        filas = filas.filter(function (f) { return cxEsDelMedico(f.medico, alias); });
      }
      out = { status: "ok", generado: todo.generado, desde: desde, admin: ses.role === "admin",
              dias: todo.dias, filas: filas };
    }
  } catch (err) {
    out = { status: "error", message: String(err && err.message || err) };
  }
  var json = JSON.stringify(out);
  if (/^[A-Za-z_$][\w$]*$/.test(cb))
    return ContentService.createTextOutput(cb + "(" + json + ");").setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

// ── Token ───────────────────────────────────────────────────────────────
function cxValidarToken(token) {
  if (!token) return null;
  var cache = CacheService.getScriptCache(), k = "tok_" + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(token))).slice(0, 40);
  var c = cache.get(k);
  if (c) return JSON.parse(c);
  var r = UrlFetchApp.fetch(CX_LIQ_ENDPOINT + "?action=whoami&token=" + encodeURIComponent(token), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return null;
  var j; try { j = JSON.parse(r.getContentText()); } catch (e) { return null; }
  var d = j && (j.data || j);
  var ok = j && (j.ok === true || j.status === "ok" || d.role);
  var role = d && (d.role || d.rol), user = d && (d.user || d.usuario);
  if (!ok || !role) return null;
  var ses = { role: String(role), user: String(user || "").toLowerCase() };
  cache.put(k, JSON.stringify(ses), 300);
  return ses;
}

function cxNorm(s) {
  return String(s == null ? "" : s).toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
}
function cxEsDelMedico(medico, alias) {
  var m = cxNorm(medico);
  if (!m) return false;
  return alias.some(function (a) { a = cxNorm(a); return m === a || (" " + m.replace(/[\/\-+,]/g, " ") + " ").indexOf(" " + a + " ") !== -1; });
}

// ── Lectura ─────────────────────────────────────────────────────────────
function cxLeerConCache(desde) {
  var cache = CacheService.getScriptCache(), base = "cx_" + desde;
  var n = cache.get(base + "_n");
  if (n) {
    var partes = cache.getAll(Array.apply(null, Array(+n)).map(function (_, i) { return base + "_" + i; }));
    var s = ""; for (var i = 0; i < +n; i++) { if (partes[base + "_" + i] == null) { s = null; break; } s += partes[base + "_" + i]; }
    if (s) return JSON.parse(s);
  }
  var todo = cxLeer(desde), txt = JSON.stringify(todo), TAM = 90000, obj = {}, k = 0;
  for (var j = 0; j < txt.length; j += TAM) obj[base + "_" + (k++)] = txt.slice(j, j + TAM);
  obj[base + "_n"] = String(k);
  try { cache.putAll(obj, CX_CACHE_SEG); } catch (e) { /* si no entra en caché, se lee de nuevo la próxima */ }
  return todo;
}

// Fecha de cada pestaña a partir del nombre ("1/12", "02.06", "7/09art"…).
function cxFechasPestanas(nombres) {
  var anio = CX_ANIO_PRIMERA_PESTANA, mesAnt = 0;
  return nombres.map(function (nom) {
    var m = /^\s*(\d{1,2})\s*[\/.\-]\s*(\d{1,2})/.exec(nom);
    if (!m) return null;
    var d = +m[1], mes = +m[2];
    if (mes < 1 || mes > 12 || d < 1 || d > 31) return null;
    if (mesAnt && mes < mesAnt - 6) anio++;      // diciembre → enero
    mesAnt = mes;
    return anio + "-" + ("0" + mes).slice(-2) + "-" + ("0" + d).slice(-2);
  });
}

function cxLeer(desde) {
  var ss = SpreadsheetApp.openById(CX_SHEET_ID);
  var hojas = ss.getSheets();
  var fechas = cxFechasPestanas(hojas.map(function (h) { return h.getName(); }));
  var filas = [], dias = [];
  hojas.forEach(function (h, i) {
    var fecha = fechas[i];
    if (!fecha || fecha < desde) return;
    var nr = h.getLastRow();
    if (nr < 2) return;
    var rango = h.getRange(1, 1, nr, 14);
    var vals = rango.getDisplayValues();
    var fondos = h.getRange(1, 5, nr, 1).getBackgrounds();      // columna E: PACIENTE
    var res = cxParsearPestana(h.getName(), fecha, vals, fondos.map(function (r) { return r[0]; }));
    dias.push(res.dia);
    Array.prototype.push.apply(filas, res.filas);
  });
  return { generado: new Date().toISOString(), dias: dias, filas: filas };
}

// Pura (sin SpreadsheetApp) para poder probarla fuera de Google.
//   vals:   filas × 14 columnas (A..N) como texto
//   fondos: color de fondo de la columna PACIENTE de cada fila ("#rrggbb")
function cxParsearPestana(nombre, fecha, vals, fondos) {
  var C = { qx: 0, a: 1, hs: 2, medico: 3, paciente: 4, ortopedia: 5, practica: 6, check: 7, dni: 8, edad: 9, ooss: 10, codigo: 11, nun: 12, nota: 13 };
  var hdr = -1;
  for (var i = 0; i < Math.min(vals.length, 8); i++) {
    if (cxNorm(vals[i][C.medico]) === "MEDICO" || cxNorm(vals[i][C.paciente]) === "PACIENTE") { hdr = i; break; }
  }
  var dia = { fecha: fecha, pestana: nombre, titulo: String((vals[0] || [])[0] || "").trim() };
  var filas = [];
  if (hdr === -1) return { dia: dia, filas: filas };
  var bloque = "prog", huboDatos = false, ult = null;
  for (var r = hdr + 1; r < vals.length; r++) {
    var v = vals[r].map(function (x) { return String(x == null ? "" : x).trim(); });
    var med = v[C.medico], pac = v[C.paciente];
    var vacia = v.every(function (x) { return !x; });
    if (vacia) { if (huboDatos) bloque = "reprog"; ult = null; continue; }
    // Renglón de nota ("*** HTA …", o texto suelto sin médico): va a la fila de arriba.
    var esNota = /^\*{2,}/.test(pac) || /^\*{2,}/.test(v[C.qx]) || (!med && !pac && ult);
    if (esNota) {
      if (ult) ult.notas.push(v.filter(Boolean).join(" ").replace(/\*+/g, " ").replace(/\s+/g, " ").trim());
      continue;
    }
    if (!med && !pac) continue;
    huboDatos = true;
    var f = { fecha: fecha, pestana: nombre, fila: r + 1, bloque: bloque, color: String(fondos[r] || "").toLowerCase(), notas: [] };
    Object.keys(C).forEach(function (k) { f[k] = v[C[k]] || ""; });
    if (f.nota) { f.notas.push(f.nota); }
    delete f.nota;
    filas.push(f); ult = f;
  }
  return { dia: dia, filas: filas };
}

// Para probar desde el editor: Ejecutar → cxProbar, y mirar el registro.
function cxProbar() {
  var t = cxLeer(CX_DESDE_DEF);
  Logger.log(t.dias.length + " días, " + t.filas.length + " filas");
  Logger.log(JSON.stringify(t.filas.slice(0, 3), null, 2));
}
