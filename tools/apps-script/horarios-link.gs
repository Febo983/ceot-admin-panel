// ════════════════════════════════════════════════════════════════════════
// Horarios de consultorios — Apps Script PROPIO del módulo.
//
// Guarda los horarios y deja usarlos de dos maneras:
//   · Panel: con el token de la sesión de ADMIN (se valida contra el Script de
//     Liquidación, action=whoami, igual que control-cirugias.gs).
//   · Secretarias: con la clave del link (horarios/#k=…), sin usuario.
//
// La clave del link SOLO sirve para leer y guardar horarios: este script no
// tiene acceso a ningún otro dato del panel. Crear o anular el link es de admin.
//
// Cómo publicarlo (una sola vez):
//   1. script.google.com → Nuevo proyecto → borrar lo que trae y pegar esto.
//   2. Implementar → Nueva implementación → Tipo: Aplicación web.
//        Ejecutar como: Yo   ·   Quién tiene acceso: Cualquier usuario
//   3. Autorizar (pide conectarse a servicios externos: es para validar la
//      sesión del panel).
//   4. Copiar la URL que termina en /exec → va en HC_ENDPOINT
//      (js/horarios-consultorios.js).
// ════════════════════════════════════════════════════════════════════════

var HL_LIQ_ENDPOINT = "https://script.google.com/macros/s/AKfycbyTQSTf6gQEXFZYgrI2MPnS8RcxKOy7M-C-UD4PZsNtqtse8iK_Jy46oK-yFAAJ8kt3yw/exec";
var HL_TROZO = 2500; // Properties admite 9 KB por valor: se guarda en trozos

function doGet() { return hlSalida({ ok: true, servicio: "horarios" }); }

function doPost(e) {
  var p;
  try { p = JSON.parse(e.postData.contents) || {}; } catch (x) { return hlSalida({ error: "pedido" }); }
  try { return hlSalida(hlAtender(p)); }
  catch (x) { return hlSalida({ error: "servidor" }); }
}
function hlSalida(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function hlAtender(p) {
  var props = PropertiesService.getScriptProperties();
  var admin = !p.k && hlEsAdmin(p.token);
  if (!admin && !hlClaveOk(props, p.k)) return { error: p.k ? "link" : "unauthorized" };

  if (p.accion === "leer") return hlEstado(props);
  if (p.accion === "guardar") {
    var datos = hlValidar(p.datos);
    if (!datos) return { error: "datos" };
    return hlConLock(function () {
      // El link pudo anularse mientras el pedido esperaba.
      if (!admin && !hlClaveOk(props, p.k)) return { error: "link" };
      var act = hlEstado(props);
      if (act.datos && JSON.stringify(act.datos) === JSON.stringify(datos)) return act;
      if (Number(p.rev) !== act.rev) { act.error = "conflicto"; return act; }
      hlEscribir(props, { rev: act.rev + 1, act: new Date().toISOString(), por: admin ? "Administración" : "Secretaría", datos: datos });
      return hlEstado(props);
    });
  }
  if (!admin) return { error: "unauthorized" };
  if (p.accion === "link") return { ok: true, k: props.getProperty("link") || "" };
  if (p.accion === "link_crear") return hlConLock(function () {
    if (!hlEstado(props).datos) return { error: "vacio" };
    var k = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
    props.setProperty("link", k); // hay uno solo: el anterior deja de andar
    return { ok: true, k: k };
  });
  if (p.accion === "link_anular") return hlConLock(function () { props.deleteProperty("link"); return { ok: true, k: "" }; });
  return { error: "accion" };
}

function hlConLock(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function hlClaveOk(props, k) {
  var real = props.getProperty("link");
  return !!real && typeof k === "string" && k.length === 64 && k === real;
}

// ── Guardado ────────────────────────────────────────────────────────────
function hlEstado(props) {
  var todo = props.getProperties(), n = +(todo.n || 0), s = "";
  if (!n) return { ok: true, rev: 0, datos: null };
  for (var i = 0; i < n; i++) s += todo["d" + i];
  var o = JSON.parse(s);
  return { ok: true, rev: o.rev, act: o.act, por: o.por, datos: o.datos };
}
function hlEscribir(props, o) {
  var s = JSON.stringify(o), set = {}, n = 0;
  for (var i = 0; i < s.length; i += HL_TROZO) set["d" + (n++)] = s.slice(i, i + HL_TROZO);
  set.n = String(n);
  props.setProperties(set); // todo junto
}

// Se guarda solo lo que tiene la forma de un horario; el resto se rechaza.
function hlHora(v) { return typeof v === "string" && /^([01]?\d|2[0-3])(:[0-5]\d)?$/.test(v); }
function hlMin(v) { var p = v.split(":"); return +p[0] * 60 + (+p[1] || 0); }
function hlValidar(d) {
  if (!d || !Array.isArray(d.turnos) || d.turnos.length > 400 || !d.cfg) return null;
  var turnos = [], cfg = {};
  for (var i = 0; i < d.turnos.length; i++) {
    var t = d.turnos[i] || {};
    var n = typeof t.n === "string" ? t.n.trim() : "";
    if (!n || n.length > 60 || !/^[LMXJV]$/.test(t.d) || !/^[JC]$/.test(t.s)) return null;
    if (!hlHora(t.a) || !hlHora(t.b) || hlMin(t.b) <= hlMin(t.a)) return null;
    turnos.push({ n: n, d: t.d, a: t.a, b: t.b, s: t.s });
  }
  var sedes = ["J", "C"];
  for (var j = 0; j < sedes.length; j++) {
    var c = d.cfg[sedes[j]] || {};
    if (typeof c.n !== "number" || c.n % 1 || c.n < 0 || c.n > 20 || !hlHora(c.a) || !hlHora(c.b) || hlMin(c.b) <= hlMin(c.a)) return null;
    cfg[sedes[j]] = { n: c.n, a: c.a, b: c.b };
  }
  return { turnos: turnos, cfg: cfg };
}

// ── Sesión del panel ────────────────────────────────────────────────────
function hlEsAdmin(token) {
  if (!token) return false;
  var cache = CacheService.getScriptCache(), k = "tok_" + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(token))).slice(0, 40);
  var c = cache.get(k);
  if (c) return c === "admin";
  var r = UrlFetchApp.fetch(HL_LIQ_ENDPOINT + "?action=whoami&token=" + encodeURIComponent(token), { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) return false;
  var j; try { j = JSON.parse(r.getContentText()); } catch (e) { return false; }
  var d = j && (j.data || j), role = d && (d.role || d.rol);
  if (!role || j.error || (j.ok !== true && j.status !== "ok" && !d.role)) return false;
  cache.put(k, String(role), 300);
  return String(role) === "admin";
}
