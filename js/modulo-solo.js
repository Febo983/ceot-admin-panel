// ══════ MÓDULO CON SU PROPIO LINK (22/12/2026) ═════════════════════
// Pedido de Marcelo: usar un módulo aparte, no una copia muerta. El panel
// abierto con ?modulo=<clave> (p. ej. ?modulo=gastoscasa) pide el mismo login
// de admin y muestra solo ese módulo, trabajando con los datos reales: lo que
// se carga ahí es lo mismo que cargarlo en el panel.
//
// Es una vista, NO un permiso: entra quien ya puede entrar al panel, y sacando
// ?modulo= del link ve el resto. Limitar a una persona a un módulo hay que
// hacerlo en el servidor (Apps Script).
//
// Las claves son las de ADM_HOME_MODULOS (js/admin-home.js). El botón
// "↗ Abrir aparte" del encabezado arma el link del módulo que se está viendo.

// Copia de seguridad no es una pantalla, Gasto a destiempo es una ventana del
// importador y Encuestas ya tiene su página (encuestas/).
var MODULO_SOLO_NO = ["backup", "encuestastv", "gastodestiempo"];

function moduloSoloBuscar(key) {
  if (!key || MODULO_SOLO_NO.indexOf(key) >= 0) return null;
  return ADM_HOME_MODULOS.filter(function (m) { return m.key === key; })[0] || null;
}
function moduloSoloActual() {
  var k = "";
  try { k = (new URLSearchParams(location.search).get("modulo") || "").trim().toLowerCase(); } catch (e) {}
  return moduloSoloBuscar(k);
}
// Para las recargas del panel ("versión nueva"): no perder el módulo del link.
function moduloSoloUrlRecarga() {
  var m = moduloSoloActual();
  return location.pathname + "?" + (m ? "modulo=" + m.key + "&" : "") + "v=" + Date.now();
}

function moduloSoloAbrir() {
  var m = moduloSoloActual();
  if (m) (new Function(m.fn))(); // m.fn sale de la lista fija del panel, no del link
}

// Se llama al entrar como admin, antes de dibujar el Inicio. Devuelve true si
// el link es de un módulo: desde ahí "ir al Inicio" es volver a ese módulo.
var _moduloSoloListo = false;
function moduloSoloIniciar() {
  var m = moduloSoloActual();
  if (!m) return false;
  document.body.classList.add("modulo-solo");
  document.body.setAttribute("data-modulo-solo", m.key);
  document.title = admHomeModLabel(m) + " · CEOT";
  var t = document.querySelector("#adminView .adm-masthead-title");
  if (t) t.textContent = admHomeModLabel(m);
  var hb = document.getElementById("admHomeBtn");
  if (hb) { hb.textContent = "← " + admHomeModLabel(m); hb.title = "Volver al principio de este módulo"; }
  if (!_moduloSoloListo) {
    _moduloSoloListo = true;
    window.renderAdmHome = moduloSoloAbrir;
  }
  return true;
}

// ── "Abrir aparte" desde el panel ───────────────────────────────────
// Qué módulo se está viendo: lo que anota admPantallaInstalar al abrir cada uno.
function moduloSoloEnPantalla() {
  var s = null;
  try { s = JSON.parse(sessionStorage.getItem(ADM_PANTALLA_KEY) || "null"); } catch (e) {}
  if (!s) return null;
  if (s.fn === "renderCoberturas") return moduloSoloBuscar("licencias"); // pestaña de Licencias
  var hits = ADM_HOME_MODULOS.filter(function (m) { return m.fn.indexOf(s.fn + "(") === 0; });
  if (hits.length > 1) hits = hits.filter(function (m) { return m.fn === s.fn + "('" + (s.args || [])[0] + "')"; });
  return hits.length ? moduloSoloBuscar(hits[0].key) : null;
}
function moduloSoloBotonPintar() {
  var b = document.getElementById("admAparteBtn");
  if (b) b.style.display = !moduloSoloActual() && moduloSoloEnPantalla() ? "inline-block" : "none";
}
function moduloSoloAparte() {
  var m = moduloSoloEnPantalla();
  if (!m) return;
  // window.open (y no un link) para que la pestaña nueva herede la sesión.
  var url = location.pathname + "?modulo=" + m.key;
  if (!window.open(url, "_blank")) prompt("El navegador bloqueó la pestaña nueva. Este es el link del módulo:", location.origin + url);
}

// ── Sesión compartida entre pestañas ───────────────────────────────
// Para que "Abrir aparte" no pida usuario y matrícula. Vale SOLO para la
// pestaña que abrió ese botón (tiene window.opener): el link escrito a mano o
// en favoritos pide la clave como siempre (pedido de Marcelo, 22/12/2026). La pestaña nueva pregunta por un canal que solo
// ven las pestañas de este mismo sitio y navegador, y contesta la que tenga
// sesión de admin. No se guarda nada en el disco: cerrado el panel, la sesión
// muere como siempre y el próximo ingreso pide la clave.
var MODULO_SESION_CANAL = "ceot_sesion_admin";
(function () {
  if (typeof BroadcastChannel !== "function") return;
  var canal = new BroadcastChannel(MODULO_SESION_CANAL);
  canal.onmessage = function (e) {
    if (!e.data || e.data.t !== "pido" || !AUTH_TOKEN || AUTH_ROLE !== "admin") return;
    var s = sesionLeer();
    if (s && s.role === "admin" && s.token === AUTH_TOKEN) canal.postMessage({ t: "doy", id: e.data.id, sesion: s });
  };
})();
function moduloSoloPedirSesion() {
  return new Promise(function (ok) {
    if (!window.opener || typeof BroadcastChannel !== "function") { ok(null); return; }
    var canal = new BroadcastChannel(MODULO_SESION_CANAL), id = Math.random().toString(36).slice(2), listo = false;
    function fin(s) { if (listo) return; listo = true; canal.close(); ok(s); }
    canal.onmessage = function (e) {
      if (e.data && e.data.t === "doy" && e.data.id === id && e.data.sesion && e.data.sesion.token) fin(e.data.sesion);
    };
    canal.postMessage({ t: "pido", id: id });
    setTimeout(function () { fin(null); }, 1500);
  });
}

// En la pantalla de ingreso, avisar a qué módulo se entra.
(function () {
  function rotular() {
    var m = moduloSoloActual(), p = document.querySelector("#loginView .logo-area p");
    if (!m) return;
    document.title = m.lbl + " · CEOT";
    if (p) p.textContent = m.lbl;
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", rotular); else rotular();
})();
