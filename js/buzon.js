// ═══════════════════════════════════════════════════════════════════
// buzon.js — módulo "Buzón" (solo admin). Pedido de Marcelo, 19/11/2026.
//   · Contadora: PDFs que manda melisamiqueo@trauen.com.ar, ordenados por mes,
//     con descarga de cada archivo y de un mes entero en ZIP.
//   · Siniestros: todo lo que llega de @redsom.com.ar (Equipo Análisis de
//     Siniestros), agrupado por caso, con los adjuntos descargables.
//   · Alertas: cartel flotante + globito en el mosaico cuando llega algo nuevo.
//
// Los datos los junta un Apps Script que corre dentro de la casilla de
// traumatología (proyecto "correo", funciones bz_*). Cada pedido lleva el token
// del portal y el script lo valida contra el de Liquidación (action=whoami):
// solo entra un admin. El script anota cada mail/PDF en una planilla de esa
// cuenta y los archivos se bajan de Gmail cuando se piden (no se copian a
// Drive); el panel solo muestra y baja.
// ═══════════════════════════════════════════════════════════════════

var BUZON_ENDPOINT = "https://script.google.com/macros/s/AKfycby_yXzYg7nOgoFTrrF8eMO9mdbkK2yaeXUwVbxPgSF5WA_yo6PZ5QzYGSK0JorfEq4c/exec";
var BUZON_VISTO_KEY = "ceot_buzon_visto";      // { docs: ISO, sini: ISO } — hasta cuándo vio cada sección
var BUZON_GMAIL_CUENTA = "traumatologiaccolon@gmail.com";

var buzonDatos = null;          // última respuesta de bzlista
var buzonVista = "docs";        // "docs" | "sini"
var buzonSoloNuevos = false;
var buzonSoloMios = false;      // Siniestros: solo los casos que le tocan a Marcelo
var buzonBusca = "";
var buzonTimer = null;
var buzonToastCerrado = "";     // firma del último cartel cerrado
var buzonObserver = null;
var buzonSolo = "";            // "sini" | "docs" cuando se entra por un link directo: muestra una sola sección

function bzEsc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function bzMesLargo(p) {   // "2026-10" → "Octubre 2026"
  var m = /^(\d{4})-(\d{2})$/.exec(p || "");
  if (!m) return p || "Sin período";
  var n = MESES_NOMBRES[parseInt(m[2], 10) - 1] || m[2];
  return n.charAt(0).toUpperCase() + n.slice(1) + " " + m[1];
}
function bzFecha(iso) {
  if (!iso) return "";
  var d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("es-AR") + " " + d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
}
function bzTam(b) {
  if (b == null) return "";
  return b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";
}
// El permalink de Apps Script apunta a /mail/u/0/: en una PC con varias cuentas abre la que no es.
function bzGmailLink(link) {
  var m = /\/mail\/u\/\d+\/(#.*)$/.exec(link || "");
  return m ? "https://mail.google.com/mail/?authuser=" + BUZON_GMAIL_CUENTA + m[1] : (link || "");
}

// ── Visto / nuevos ────────────────────────────────────────────────
function bzVisto() {
  try {
    var o = JSON.parse(localStorage.getItem(BUZON_VISTO_KEY) || "null");
    if (o && typeof o === "object") return o;
  } catch (e) {}
  return null;
}
function bzGuardarVisto(o) {
  try { localStorage.setItem(BUZON_VISTO_KEY, JSON.stringify(o)); } catch (e) {}
  if (typeof syncPush === "function") syncPush(BUZON_VISTO_KEY);
}
function bzEsNuevo(it, visto, clave) {
  if (it.ini) return false;
  var desde = visto && visto[clave];
  return !desde || it.proc > desde;
}
function bzNuevos() {
  var out = { docs: 0, sini: 0, liq: 0 };
  if (!buzonDatos) return out;
  var v = bzVisto();
  buzonDatos.docs.forEach(function (d) { if (bzEsNuevo(d, v, "docs")) out.docs++; });
  buzonDatos.sini.forEach(function (s) { if (bzEsNuevo(s, v, "sini")) out.sini++; });
  (buzonDatos.liq || []).forEach(function (l) { if (bzEsNuevo(l, v, "liq")) out.liq++; });
  return out;
}
// "hasta" = el ts de la respuesta que se mostró (hora del servidor), no la hora de esta PC:
// así un mail que entra mientras se mira la pantalla, o un reloj adelantado, no lo marcan como visto.
function bzMarcarVisto(clave, hasta) {
  if (!hasta) return;
  var v = bzVisto() || {};
  if (v[clave] && v[clave] >= hasta) return;   // nunca se retrocede
  v[clave] = hasta;
  bzGuardarVisto(v);
  bzActualizarAvisos();
}

// ── Pedidos al Apps Script ────────────────────────────────────────
async function bzPedir(params) {
  var q = Object.keys(params).map(function (k) { return k + "=" + encodeURIComponent(params[k]); }).join("&");
  var resp = await fetch(authURL(BUZON_ENDPOINT + "?" + q));
  var j = await resp.json();
  if (j.error) throw new Error(j.error === "unauthorized" ? "No tenés permiso (solo administradores) o la sesión venció." : j.error);
  return j;
}
async function bzCargar() {
  var j = await bzPedir({ accion: "bzlista" });
  buzonDatos = j;
  // Primera vez en este navegador/cuenta: nada de lo ya cargado cuenta como nuevo.
  var vv = bzVisto();
  if (!vv) bzGuardarVisto({ docs: j.ts, sini: j.ts, liq: j.ts });
  else if (!vv.liq) { vv.liq = j.ts; bzGuardarVisto(vv); }   // sección agregada después: lo que ya existía no cuenta como nuevo
  return j;
}
function bzBajarBlob(blob, nombre) {
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
}
function bzB64Blob(b64, mime) {
  var bin = atob(b64), n = bin.length, u8 = new Uint8Array(n);
  for (var i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: mime || "application/octet-stream" });
}
async function bzBajarDoc(id, btn) {
  var txt = btn ? btn.textContent : "";
  if (btn) { btn.disabled = true; btn.textContent = "…"; }
  try {
    var j = await bzPedir({ accion: "bzdoc", id: id });
    bzBajarBlob(bzB64Blob(j.b64, j.mime), j.name);
  } catch (e) { alert("No se pudo bajar el archivo: " + e.message); }
  if (btn) { btn.disabled = false; btn.textContent = txt; }
}
async function bzBajarAdj(msg, i, btn) {
  var txt = btn ? btn.textContent : "";
  if (btn) { btn.disabled = true; btn.textContent = "…"; }
  try {
    var j = await bzPedir({ accion: "bzadj", msg: msg, i: i });
    bzBajarBlob(bzB64Blob(j.b64, j.mime), j.name);
  } catch (e) { alert("No se pudo bajar el adjunto: " + e.message); }
  if (btn) { btn.disabled = false; btn.textContent = txt; }
}
function bzCargarJSZip() {
  return new Promise(function (res, rej) {
    if (window.JSZip) return res();
    var s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js";
    s.onload = res; s.onerror = function () { rej(new Error("no se pudo cargar la librería ZIP")); };
    document.head.appendChild(s);
  });
}
async function bzBajarMes(periodo, btn) {
  var txt = btn ? btn.textContent : "";
  if (btn) { btn.disabled = true; btn.textContent = "Armando ZIP…"; }
  try {
    await bzCargarJSZip();
    var docs = (buzonDatos ? buzonDatos.docs : []).filter(function (d) { return d.periodo === periodo; });
    if (!docs.length) throw new Error("no hay archivos en ese mes");
    var zip = new JSZip(), usados = {};
    for (var i = 0; i < docs.length; i++) {
      if (btn) btn.textContent = "Bajando " + (i + 1) + "/" + docs.length + "…";
      var j = await bzPedir({ accion: "bzdoc", id: docs[i].id });
      var nombre = j.name, c = 2;
      while (usados[nombre]) { nombre = j.name.replace(/(\.pdf)?$/i, " (" + c + ").pdf"); c++; }
      usados[nombre] = true;
      zip.file(nombre, j.b64, { base64: true });
    }
    var blob = await zip.generateAsync({ type: "blob" });
    bzBajarBlob(blob, "Contadora_" + periodo + ".zip");
  } catch (e) { alert("No se pudo armar el ZIP: " + e.message); }
  if (btn) { btn.disabled = false; btn.textContent = txt; }
}

// ── Pantalla ──────────────────────────────────────────────────────
var BZ_BTN = "padding:6px 12px;border-radius:8px;border:1px solid var(--co-line,#d9d0b8);background:var(--co-card,#fbf8f0);color:var(--co-ink,#20241f);font-size:0.76rem;font-weight:700;cursor:pointer;font-family:inherit";

function bzPill(txt, bg, col) {
  return '<span style="display:inline-block;padding:1px 7px;border-radius:10px;font-size:.62rem;font-weight:800;background:' + bg + ';color:' + col + ';margin-left:6px">' + txt + '</span>';
}

function bzHtmlDocs(v) {
  var docs = buzonDatos.docs.slice();
  if (!docs.length) return '<div style="font-size:.8rem;color:var(--co-ink-dim,#6b6a5a)">Todavía no hay PDFs de la contadora cargados.</div>';
  var porMes = {};
  docs.forEach(function (d) { (porMes[d.periodo] = porMes[d.periodo] || []).push(d); });
  var meses = Object.keys(porMes).sort().reverse();
  var abierto = true;
  return meses.map(function (p) {
    var lista = porMes[p].sort(function (a, b) { return a.archivo < b.archivo ? -1 : 1; });
    var nuevos = lista.filter(function (d) { return bzEsNuevo(d, v, "docs"); }).length;
    var filas = lista.map(function (d) {
      var nuevo = bzEsNuevo(d, v, "docs");
      return '<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--co-line,#d9d0b8)">'
        + '<span style="font-size:1rem">📄</span>'
        + '<div style="flex:1;min-width:0">'
        +   '<div style="font-size:.78rem;font-weight:600;word-break:break-word">' + bzEsc(d.archivo) + (nuevo ? bzPill("NUEVO", "#1f3a2e", "#fff") : "") + '</div>'
        +   '<div style="font-size:.66rem;color:var(--co-ink-dim,#6b6a5a)">' + bzEsc(d.asunto) + ' · ' + bzFecha(d.fecha) + ' · ' + bzTam(d.bytes) + '</div>'
        + '</div>'
        + (typeof fiibbEsVepIibb === "function" && fiibbEsVepIibb(d.archivo)
            ? (fiibbVepEnSaldoInicial(d.archivo)
                ? '<span title="Ese mes ya está incluido en el saldo inicial del Fondo IIBB" style="font-size:.68rem;font-weight:700;color:rgba(32,36,31,.5);white-space:nowrap">✓ en saldo inicial</span>'
              : fiibbPagoDeArchivo(d.archivo)
                ? '<span title="Ya registrado en Liquidación → Fondo IIBB" style="font-size:.68rem;font-weight:700;color:#1a7a50;white-space:nowrap">✓ en Fondo IIBB</span>'
                : '<button style="' + BZ_BTN + '" title="Cargar este pago en Liquidación → Fondo IIBB" onclick="fiibbDesdeBuzon(\'' + bzEsc(d.id) + '\', this)">→ Fondo IIBB</button>')
            : '')
        + '<button style="' + BZ_BTN + '" onclick="bzBajarDoc(\'' + bzEsc(d.id) + '\', this)">⬇</button>'
        + '</div>';
    }).join("");
    var res = '<details data-bz-key="docs:' + bzEsc(p) + '" ' + (abierto ? 'open' : '') + ' style="background:var(--co-card,#fbf8f0);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;padding:10px 12px;margin-bottom:10px">'
      + '<summary style="cursor:pointer;display:flex;align-items:center;gap:10px;flex-wrap:wrap;list-style:none">'
      +   '<span style="font-size:.9rem;font-weight:800">' + bzMesLargo(p) + '</span>'
      +   '<span style="font-size:.7rem;color:var(--co-ink-dim,#6b6a5a)">' + lista.length + (lista.length === 1 ? ' archivo' : ' archivos') + '</span>'
      +   (nuevos ? bzPill(nuevos + ' nuevo' + (nuevos > 1 ? 's' : ''), "#1f3a2e", "#fff") : "")
      +   '<button style="' + BZ_BTN + ';margin-left:auto" onclick="event.preventDefault();event.stopPropagation();bzBajarMes(\'' + bzEsc(p) + '\', this)">⬇ Bajar el mes (ZIP)</button>'
      + '</summary>' + filas + '</details>';
    abierto = false;   // solo el mes más reciente arranca abierto
    return res;
  }).join("");
}

// Siniestros que le tocan a Marcelo (pedido 06/12/2026): evolutivos,
// presupuestos de cirugía y pedidos de FKT. Se mira el asunto y el último mail
// del caso (sin la parte citada de mails anteriores).
var BZ_PIDE = "(solicit|envi[ae]|remit|aguard|reiter|pedido|pido|necesit|falta)";
var BZ_MIOS = [
  { k: "Evolutivo",   rx: new RegExp(BZ_PIDE + "[^.]{0,80}evolu(tivo|ci[oó]n)|evolu(tivo|ci[oó]n)[^.]{0,40}(pendiente|a la brevedad)|^\\s*((re|rv|fwd): *)*(urgente *-? *)?evolutivo", "i") },
  { k: "Presupuesto", rx: new RegExp(BZ_PIDE + "[^.]{0,80}pres?u?puest|pres?u?puest[^.]{0,60}(pendiente|aguard|espera)", "i") },
  { k: "FKT",         rx: new RegExp(BZ_PIDE + "[^.]{0,80}(\\bfkt\\b|kinesio)|autorizar[^.]{0,40}(\\bfkt\\b|kinesio)", "i") }
];
var BZ_MIO_COL = "#8b5cf6", BZ_MIO_BG = "rgba(124,58,237,.16)";
function bzTemasMios(c) {
  var ult = String(c.msgs[0].cuerpo || "").split(/\n?El (lun|mar|mi[eé]|jue|vie|s[aá]b|dom)[^\n]{0,80}escribi[oó]:|-{5,} ?Forwarded message/i)[0];
  ult = ult.replace(/evitar (enviar|remitir)[^.]*/gi, "");   // "evitar enviar evolutivos…" no es un pedido
  return BZ_MIOS.filter(function (t) { return t.rx.test(ult) || t.rx.test(c.asunto || ""); }).map(function (t) { return t.k; });
}

// DNI de un mensaje: el que sacó el script o, si no, un número de 7-8 cifras en el asunto
// ("PEREZ JUAN 12345678- AUTORIZAR RNM" no lo trae en el campo dni).
function bzDniDe(m) {
  var d = String(m.dni || "").replace(/\D/g, "");
  if (d.length >= 7 && d.length <= 8) return d;
  var x = String(m.asunto || "").match(/(?:^|\D)(\d{7,8})(?!\d)/);
  return x ? x[1] : "";
}
// "URGENTE - Perez Juan, Perez Juan" → "Perez Juan"
function bzNombreLimpio(n) {
  var s = String(n || "").split(/\s[-–]\s/).pop().trim();   // saca "URGENTE - ", "05/11 - ", "AUDITORIA - "…
  var p = s.split(/\s*,\s*/);
  return (p.length === 2 && p[0].toLowerCase() === p[1].toLowerCase()) ? p[0] : s;
}
// Nombre para la tarjeta: a veces el script toma como "paciente" el asunto entero
// ("AVISAR TURNO RMN : PEREZ JUAN 12345678- …"). Se prefiere el nombre más corto sin
// números, primero de los mensajes con el DNI en el campo propio (asunto con formato REDSOM).
// "avisar turno al pte PEREZ JUAN 12345678- autorizar rnm" → "PEREZ JUAN"
function bzNombreDeAsunto(a) {
  var m = String(a || "").match(/^(.*?)(\d{7,8})(?!\d)/);
  if (!m) return "";
  var t = m[1].split(/[:\-–]\s*/).pop().trim();
  var may = t.match(/(?:[A-ZÁÉÍÓÚÑÜ]{2,}\s*)+$/);   // el tramo final en mayúsculas, si lo hay
  return (may && may[0].trim().split(/\s+/).length >= 2 ? may[0] : t).trim();
}
function bzNombreCaso(msgs) {
  var nombres = function (soloConDni) {
    return msgs.filter(function (m) { return m.paciente && (!soloConDni || m.dni); })
      .map(function (m) { return bzNombreLimpio(m.paciente).trim(); })
      .filter(function (n) { return !/\d/.test(n) && n.split(/\s+/).length >= 2; })
      .sort(function (a, b) { return a.length - b.length; });
  };
  var n = nombres(true)[0] || nombres(false)[0];
  if (n) return n;
  var deAsunto = msgs.map(function (m) { return bzNombreDeAsunto(m.asunto); })
    .filter(function (x) { return x.split(/\s+/).length >= 2; })
    .sort(function (a, b) { return a.length - b.length; })[0];
  if (deAsunto) return deAsunto;
  var ref = msgs.filter(function (m) { return m.paciente; })[0];
  return ref ? bzNombreLimpio(ref.paciente) : "";
}
function bzOrdenMsgs(msgs) { return msgs.sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; }); }   // el más nuevo primero

// Un caso = un paciente: se juntan todas las conversaciones de Gmail con el mismo DNI.
// Las que no tienen DNI quedan solas, como antes (una por conversación).
function bzCasos() {
  var q = buzonBusca.trim().toLowerCase();
  var v = bzVisto();
  var porHilo = {};
  buzonDatos.sini.forEach(function (s) {
    var o = porHilo[s.hilo] || (porHilo[s.hilo] = { hilo: s.hilo, msgs: [], link: s.link });
    o.msgs.push(s);
  });
  var porPac = {};
  Object.keys(porHilo).forEach(function (k) {
    var h = porHilo[k];
    bzOrdenMsgs(h.msgs);
    h.asunto = h.msgs[0].asunto;
    h.ultima = h.msgs[0].fecha;
    h.mios = bzTemasMios(h);   // "para mí" se decide por el último mensaje de cada conversación
    h.dni = "";
    h.msgs.some(function (m) { return (h.dni = bzDniDe(m)); });
    var key = h.dni ? "dni:" + h.dni : "hilo:" + h.hilo;
    var c = porPac[key] || (porPac[key] = { key: key, dni: h.dni, hilos: [], msgs: [] });
    c.hilos.push(h);
    c.msgs = c.msgs.concat(h.msgs);
  });
  var casos = Object.keys(porPac).map(function (k) {
    var c = porPac[k];
    bzOrdenMsgs(c.msgs);
    c.hilos.sort(function (a, b) { return a.ultima < b.ultima ? 1 : -1; });
    c.paciente = bzNombreCaso(c.msgs);
    c.asunto = c.hilos[0].asunto;
    c.ultima = c.msgs[0].fecha;
    c.nuevos = c.msgs.filter(function (m) { return bzEsNuevo(m, v, "sini"); }).length;
    c.mios = BZ_MIOS.map(function (t) { return t.k; }).filter(function (kk) {
      return c.hilos.some(function (h) { return h.mios.indexOf(kk) !== -1; });
    });
    return c;
  });
  casos = casos.filter(function (c) {
    if (buzonSoloNuevos && !c.nuevos) return false;
    if (buzonSoloMios && !c.mios.length) return false;
    if (!q) return true;
    var hay = (c.paciente + " " + c.dni + " " + c.msgs.map(function (m) { return m.asunto + " " + m.cuerpo; }).join(" ")).toLowerCase();
    return hay.indexOf(q) !== -1;
  });
  casos.sort(function (a, b) { return a.ultima < b.ultima ? 1 : -1; });
  return casos;
}

function bzHtmlSini(v) {
  var casos = bzCasos();
  if (!casos.length) return '<div style="font-size:.8rem;color:var(--co-ink-dim,#6b6a5a)">' + (buzonSoloNuevos || buzonSoloMios || buzonBusca ? 'No hay casos con ese filtro.' : 'Todavía no hay mensajes del Equipo de Análisis de Siniestros cargados.') + '</div>';
  return casos.slice(0, 120).map(function (c) {
    var varios = c.hilos.length > 1;
    var msgs = c.msgs.map(function (m) {
      var nuevo = bzEsNuevo(m, v, "sini");
      var adj = (m.adj || []).map(function (a) {
        return '<button style="' + BZ_BTN + ';margin:3px 6px 0 0;font-weight:600" onclick="bzBajarAdj(\'' + bzEsc(m.msg) + '\',' + a.i + ', this)" title="' + bzEsc(a.n) + '">📎 ' + bzEsc(a.n.length > 34 ? a.n.slice(0, 31) + '…' : a.n) + ' · ' + bzTam(a.s) + '</button>';
      }).join("");
      return '<div style="padding:8px 0;border-top:1px solid var(--co-line,#d9d0b8)">'
        + '<div style="font-size:.66rem;color:var(--co-ink-dim,#6b6a5a)">' + bzFecha(m.fecha) + ' · ' + bzEsc(String(m.de).replace(/<.*$/, "").trim() || m.de) + (nuevo ? bzPill("NUEVO", "#b13a2c", "#fff") : "") + (m.urg ? bzPill("URGENTE", "#8a1f11", "#fff") : "") + '</div>'
        + (varios ? '<div style="font-size:.68rem;font-weight:700;margin-top:2px">' + bzEsc(m.asunto) + '</div>' : '')
        + '<div style="font-size:.78rem;white-space:pre-wrap;word-break:break-word;margin-top:3px">' + bzEsc(m.cuerpo) + '</div>'
        + (adj ? '<div>' + adj + '</div>' : '')
        + '</div>';
    }).join("");
    var mio = c.mios.length > 0;
    return '<details data-bz-key="sini:' + bzEsc(c.key) + '" ' + (c.nuevos ? 'open' : '') + ' style="background:' + (mio ? 'linear-gradient(' + BZ_MIO_BG + ',' + BZ_MIO_BG + '),var(--co-card,#fbf8f0)' : 'var(--co-card,#fbf8f0)') + ';border:1px solid ' + (c.nuevos ? '#b13a2c' : (mio ? BZ_MIO_COL : 'var(--co-line,#d9d0b8)')) + ';' + (mio ? 'border-left:5px solid ' + BZ_MIO_COL + ';' : '') + 'border-radius:10px;padding:10px 12px;margin-bottom:10px">'
      + '<summary style="cursor:pointer;list-style:none;display:flex;align-items:center;gap:8px;flex-wrap:wrap">'
      +   '<span style="font-size:.86rem;font-weight:800">' + bzEsc(c.paciente || c.asunto || '(sin asunto)') + '</span>'
      +   (c.dni ? '<span style="font-size:.7rem;color:var(--co-ink-dim,#6b6a5a)">DNI ' + bzEsc(c.dni) + '</span>' : '')
      +   (mio ? bzPill('PARA MÍ · ' + c.mios.join(' · '), BZ_MIO_COL, "#fff") : "")
      +   (c.nuevos ? bzPill(c.nuevos + ' nuevo' + (c.nuevos > 1 ? 's' : ''), "#b13a2c", "#fff") : "")
      +   (c.msgs.some(function (m) { return m.urg; }) ? bzPill("URGENTE", "#8a1f11", "#fff") : "")
      +   '<span style="margin-left:auto;font-size:.66rem;color:var(--co-ink-dim,#6b6a5a)">' + bzFecha(c.ultima) + ' · ' + c.msgs.length + (c.msgs.length === 1 ? ' mensaje' : ' mensajes') + '</span>'
      + '</summary>'
      + '<div style="font-size:.68rem;color:var(--co-ink-dim,#6b6a5a);margin-top:4px">' + (varios ? c.hilos.length + ' conversaciones de este paciente' : bzEsc(c.asunto)) + '</div>'
      + msgs
      + '<div style="margin-top:6px;display:flex;flex-direction:column;gap:3px">' + c.hilos.map(function (h) {
          return '<a href="' + bzEsc(bzGmailLink(h.link)) + '" target="_blank" rel="noopener" style="font-size:.7rem;color:#1d4ed8">' + (varios ? 'Gmail ↗ ' + bzEsc(h.asunto) : 'Abrir la conversación en Gmail ↗') + '</a>';
        }).join('') + '</div>'
      + '</details>';
  }).join("") + (casos.length > 120 ? '<div style="font-size:.7rem;color:var(--co-ink-dim,#6b6a5a)">Se muestran los 120 casos más recientes: usá el buscador para ver los demás.</div>' : '');
}

var BZ_LIQ_TIPOS = { FAC: "Factura al profesional", MCC: "Movimientos de cuenta corriente", DPR: "Detalle de prestaciones", DLQ: "Detalle de liquidación", DLA: "Detalle de liquidación ampliada" };
var BZ_LIQ_ORDEN = ["FAC", "DLQ", "DLA", "DPR", "MCC"];
function bzLiqMesLargo(per) { return bzMesLargo(String(per).slice(0, 4) + "-" + String(per).slice(4)); }

// ── Resumen mes por mes de la cuenta CEOT (9042P) ──────────────────
// Pedido de Marcelo, 15/12/2026. Junta en una tabla los dos PDF de cada mes:
//   · Detalle ampliado (DLA): bruto, descuentos, honorarios y gastos de equipo
//     (lo lee dlaLeerPdf, de dla.js).
//   · Detalle de liquidación (DLQ): cobertura de egresos (torre, expensas…) y el
//     saldo final a cobrar (lo lee geaDlqLeer, de gasto-equipo-anual.js).
// Lo leído se guarda en este navegador con la "firma" de cada archivo (fecha de
// proceso + tamaño): si la clínica reemplaza el PDF de un mes, se vuelve a leer.
var BZ_RES_KEY = "ceot_bz_resumen_liq";
var bzResCorriendo = false, bzResEstado = "", bzResAbierto = "", bzResDlaSync = false;
// El detalle ampliado (DLA) NO se guarda acá: va al registro del CPSM (ceot_dla, de dla.js),
// que se sincroniza entre dispositivos. Este caché solo guarda los DLQ y los errores de lectura.
function bzResDla() { return typeof dlaCargar === "function" ? dlaCargar() : {}; }
function bzResCache() { try { return JSON.parse(localStorage.getItem(BZ_RES_KEY) || "{}") || {}; } catch (e) { return {}; } }
function bzResGuardar(o) { try { localStorage.setItem(BZ_RES_KEY, JSON.stringify(o)); } catch (e) {} }
// Al corregir un lector se sube su versión acá: lo leído con el anterior se vuelve a leer.
var BZ_RES_LECTOR = { DLQ: "2" };   // DLQ 2: no se confunde con renglones en cero (15/12/2026)
function bzResFirma(l) {
  if (!l) return "";
  var f = (l.proc || "") + "|" + (l.bytes || "");
  return BZ_RES_LECTOR[l.tipo] ? BZ_RES_LECTOR[l.tipo] + "|" + f : f;
}
// { AAAAMM: { dla: item del buzón, dlq: item del buzón } } de la cuenta 9042P
function bzResArchivos() {
  var out = {};
  (buzonDatos && buzonDatos.liq || []).forEach(function (l) {
    if (l.cta !== "9042P" || (l.tipo !== "DLA" && l.tipo !== "DLQ")) return;
    (out[l.per] = out[l.per] || {})[l.tipo.toLowerCase()] = l;
  });
  return out;
}
async function bzResLeer(l) {
  var j = await bzPedir({ accion: "bzliq", id: l.per + "|" + l.cta + "|" + l.tipo });
  var bin = atob(j.b64), u8 = new Uint8Array(bin.length);
  for (var k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
  return { u8: u8, name: j.name || (l.tipo + l.cta + l.per + ".pdf") };
}
// Lee los PDF que falten o hayan cambiado; va repintando la tabla a medida que avanza.
async function bzResActualizar() {
  if (bzResCorriendo || !buzonDatos) return;
  var compartido = typeof dlaDesactualizado === "function" && typeof dlaGuardar === "function";
  if (compartido && !bzResDlaSync && typeof syncPull === "function") {
    // Primero lo que ya tienen guardado los otros dispositivos, para no pisarlo ni volver a bajarlo.
    bzResCorriendo = true; bzResEstado = "Buscando los honorarios ya guardados…"; bzResRepintar();
    await new Promise(function (ok) {
      var listo = false, fin = function () { if (!listo) { listo = true; ok(); } };
      syncPull(DLA_K, null, null, fin);
      setTimeout(fin, 6000);
    });
    bzResDlaSync = true; bzResCorriendo = false; bzResEstado = "";
  }
  var arch = bzResArchivos(), cache = bzResCache(), pend = [];
  if (compartido) bzResMigrarDla(arch, cache);
  var R = bzResDla();
  Object.keys(arch).forEach(function (per) {
    var l = arch[per].dla, c = cache[per] && cache[per].dla;
    // Un ampliado que no se pudo leer no se reintenta hasta que la clínica lo cambie.
    if (l && compartido && dlaDesactualizado(R[per], l) && !(c && c.error && c.firma === bzResFirma(l))) pend.push(l);
    l = arch[per].dlq; c = cache[per] && cache[per].dlq;
    if (l && (!c || c.firma !== bzResFirma(l))) pend.push(l);
  });
  if (!pend.length) return;
  if (!window.pdfjsLib || typeof dlaLeerPdf !== "function" || typeof geaDlqLeer !== "function") {
    bzResEstado = "No se pueden leer los PDF (falta pdf.js): recargá la página."; bzResRepintar(); return;
  }
  bzResCorriendo = true;
  var cortado = "", dlaCambio = false;
  pend.sort(function (a, b) { return a.per < b.per ? 1 : -1; });   // los meses más nuevos primero
  for (var i = 0; i < pend.length; i++) {
    var l = pend[i], t = l.tipo.toLowerCase();
    bzResEstado = "Leyendo " + (i + 1) + " de " + pend.length + ": " + (t === "dla" ? "detalle ampliado" : "detalle de liquidación") + " de " + bzLiqMesLargo(l.per) + "…";
    bzResRepintar();
    var reg = { firma: bzResFirma(l) };
    try {
      var f = await bzResLeer(l);
      if (t === "dla") {
        var d = await dlaLeerPdf(f.u8, f.name);
        if (d.periodo && d.periodo !== l.per) d.avisos.push("el PDF dice " + bzLiqMesLargo(d.periodo));
        if (d.campos.honorarios === undefined) reg.error = "no se pudo leer";
        else {
          var R2 = dlaCargar();   // releído recién: puede haber cambiado mientras se bajaba el PDF
          R2[l.per] = dlaRegistroDeBuzon(d, f.name, l);
          dlaGuardar(R2);
          dlaCambio = true;
          reg = null;   // guardado en el registro del CPSM; acá no queda nada
        }
      } else {
        var r = await geaDlqLeer(f.u8, f.name);
        if (r.error) reg.error = r.error;
        reg.saldoMes = r.saldoMes; reg.saldoAnterior = r.saldoAnterior; reg.tesoreria = r.tesoreria;
        reg.cobertura = r.cobertura; reg.items = r.items; reg.saldoFinal = r.saldoFinal; reg.avisos = r.avisos || [];
      }
    } catch (e) {
      if (/sesi[oó]n venci|unauthorized|permiso/i.test(e.message)) {   // sin sesión fallan todos: se corta acá
        cortado = "No se pudieron leer los PDF: la sesión venció. Volvé a entrar y abrí de nuevo esta pestaña.";
        break;
      }
      reg.error = e.message; reg.reintentar = true;
    }
    cache = bzResCache();
    var prev = cache[l.per] && cache[l.per][t];
    if (!reg) {
      if (prev) { delete cache[l.per][t]; bzResGuardar(cache); }
    } else if (!(reg.reintentar && prev && !prev.error)) {
      // Un error de red no pisa lo que ya estaba leído; se reintenta en la próxima pasada.
      if (reg.reintentar) reg.firma = "";
      (cache[l.per] = cache[l.per] || {})[t] = reg;
      bzResGuardar(cache);
    }
  }
  bzResCorriendo = false;
  bzResEstado = cortado;
  if (dlaCambio && typeof dlaAvisarCambios === "function") dlaAvisarCambios();
  bzResRepintar();
}
function bzResMigrarDla(arch, cache) {
  var R = dlaCargar(), cambio = false, cambioCache = false;
  Object.keys(cache).forEach(function (per) {
    var c = cache[per].dla;
    if (!c) return;
    var l = arch[per] && arch[per].dla;
    if (c.campos && !c.error && c.campos.honorarios !== undefined && l && c.firma === bzResFirma(l) && dlaDesactualizado(R[per], l)) {
      R[per] = dlaRegistroDeBuzon({ campos: c.campos, avisos: c.avisos || [] }, l.tipo + l.cta + l.per + ".pdf", l);
      cambio = true;
    }
    if (!c.error) { delete cache[per].dla; cambioCache = true; }
  });
  if (cambio) { dlaGuardar(R); if (typeof dlaAvisarCambios === "function") dlaAvisarCambios(); }
  if (cambioCache) bzResGuardar(cache);
}
function bzResRepintar() {
  var box = document.getElementById("bzLiqResumen");
  if (box) box.innerHTML = bzHtmlResumen();
}
function bzResToggle(per) { bzResAbierto = bzResAbierto === per ? "" : per; bzResRepintar(); }

// Cobertura de egresos del DLQ por concepto (mismo criterio que geaDlqParsear).
function bzResEgresos(Q) {
  if (Q.cobertura == null) return {};
  var o = { compra: 0, torre: 0, expensas: 0, otros: 0 };
  (Q.items || []).forEach(function (it) {
    var k = String(it.c || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, "");
    o[/compraequipo/.test(k) ? "compra" : /torre/.test(k) ? "torre" : /expensa/.test(k) ? "expensas" : "otros"] += it.imp;
  });
  return o;
}
// Columnas de la tabla: [clave, título, grupo, de dónde sale, tooltip]
var BZ_RES_COLS = [
  ["bruta", "Bruto", "", "dla"],
  ["gastosGenerales", "Gastos generales", "Descuentos", "dla"],
  ["contribExtra", "↳ Contrib. extraord.", "Descuentos", "dla", "Ya está incluida en los gastos generales"],
  ["recupero", "Recupero gastos propios", "Descuentos", "dla"],
  ["impuestos", "Impuestos", "Descuentos", "dla"],
  ["descuentos", "Total", "Descuentos", "dla"],
  ["honorarios", "Honorarios", "", "dla"],
  ["gastosEquipo", "Gastos de equipo", "", "dla"],
  ["compra", "Cuota torre", "Cobertura de egresos", "egr", "Compra Equipo Laparoscopía"],
  ["torre", "Gasto torre", "Cobertura de egresos", "egr", "Gastos Torre Laparoscopía"],
  ["expensas", "Expensas", "Cobertura de egresos", "egr"],
  ["otros", "Otros", "Cobertura de egresos", "egr", "Otros renglones de la cobertura de egresos"],
  ["cobertura", "Total", "Cobertura de egresos", "dlq"],
  ["saldo", "Saldo final a cobrar", "", "dlq"]
];

function bzHtmlResumen() {
  var fmt = typeof dlaFmt === "function" ? dlaFmt : function (n) { return n == null ? "—" : String(n); };
  var arch = bzResArchivos(), cache = bzResCache(), R = bzResDla();
  var pers = Object.keys(arch).sort().reverse();
  var dim = "color:var(--co-ink-dim,#6b6a5a)", linea = "1px solid var(--co-line,#d9d0b8)";
  var h = '<div style="background:var(--co-card,#fbf8f0);border:' + linea + ';border-radius:10px;padding:10px 12px;margin-bottom:14px">'
    + '<div style="font-size:.9rem;font-weight:800">Resumen mes por mes · Individual CEOT (9042P)</div>'
    + '<div style="font-size:.68rem;' + dim + ';margin:2px 0 8px">Del detalle ampliado: bruto, descuentos, honorarios y gastos de equipo (los mismos honorarios que usa el CPSM). Del detalle de liquidación: cobertura de egresos (torre, expensas…) y saldo final a cobrar. Tocá un mes para ver el detalle.</div>';
  if (bzResEstado) h += '<div style="font-size:.72rem;' + dim + ';margin-bottom:6px">' + bzEsc(bzResEstado) + '</div>';
  if (!pers.length) return h + '<div style="font-size:.76rem;' + dim + '">Todavía no hay detalles de liquidación de la cuenta CEOT en el buzón.</div></div>';

  // Datos de cada mes, ya combinados
  var filas = pers.map(function (per) {
    var c = cache[per] || {}, a = arch[per];
    var dla = R[per] || null;   // registro compartido con el CPSM (puede venir de un PDF cargado a mano)
    var dlaErr = !dla && a.dla && c.dla && c.dla.error && c.dla.firma === bzResFirma(a.dla) ? c.dla.error : "";
    var dlq = c.dlq && c.dlq.firma === bzResFirma(a.dlq) ? c.dlq : null;
    var C = dla || {};
    var Q = dlq && !dlq.error ? dlq : {};
    var E = bzResEgresos(Q);
    var val = {};
    BZ_RES_COLS.forEach(function (col) {
      var k = col[0];
      val[k] = col[3] === "dla" ? C[k] : col[3] === "egr" ? E[k] : (k === "saldo" ? (Q.saldoFinal != null ? Q.saldoFinal : Q.saldoMes) : Q[k]);
      if (typeof val[k] !== "number") val[k] = null;
    });
    var avisos = [];
    if (!dla) avisos.push(!a.dla ? "falta el detalle ampliado" : dlaErr ? "detalle ampliado: " + dlaErr : "detalle ampliado sin leer todavía");
    if (!a.dlq) avisos.push("falta el detalle de liquidación"); else if (!dlq) avisos.push("detalle de liquidación sin leer todavía"); else if (dlq.error) avisos.push("detalle de liquidación: " + dlq.error);
    [dla, dlq].forEach(function (x) { if (x && x.avisos) avisos = avisos.concat(x.avisos); });
    var vacio = Object.keys(val).every(function (k) { return val[k] == null; });
    var motivo = "";
    if (vacio) {
      var sinLeer = (a.dla && !dla && !dlaErr) || (a.dlq && !dlq);
      motivo = sinLeer && bzResCorriendo ? "Leyendo…" : avisos.join(" · ");
    }
    return { per: per, C: C, Q: Q, val: val, avisos: avisos, vacio: vacio, motivo: motivo };
  });
  // "Otros" egresos solo si algún mes tiene
  var cols = BZ_RES_COLS.filter(function (col) { return col[0] !== "otros" || filas.some(function (f) { return Math.abs(f.val.otros || 0) >= 0.005; }); });

  var fijo = "position:sticky;left:0;z-index:1;background:var(--co-card,#fbf8f0);";
  var thBase = "padding:5px 6px;font-size:.62rem;text-transform:uppercase;letter-spacing:.3px;" + dim + ";white-space:nowrap;";
  var grupos = [], g;
  cols.forEach(function (col) {
    if (g && g.t === col[2]) g.n++; else grupos.push(g = { t: col[2], n: 1 });
  });
  h += '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:.74rem;font-variant-numeric:tabular-nums"><thead>'
    + '<tr><th rowspan="2" style="' + thBase + fijo + 'text-align:left;vertical-align:bottom;border-bottom:' + linea + '">Mes</th>'
    + grupos.map(function (x) {
        return x.t ? '<th colspan="' + x.n + '" style="' + thBase + 'text-align:center;border-bottom:' + linea + ';border-left:' + linea + ';border-right:' + linea + '">' + x.t + '</th>'
                   : '<th colspan="' + x.n + '"></th>';
      }).join("") + '</tr><tr>'
    + cols.map(function (col, i) {
        var borde = col[2] && (i === 0 || cols[i - 1][2] !== col[2]) ? 'border-left:' + linea + ';' : '';
        if (col[2] && (i === cols.length - 1 || cols[i + 1][2] !== col[2])) borde += 'border-right:' + linea + ';';
        return '<th style="' + thBase + 'text-align:right;border-bottom:' + linea + ';' + borde + '"' + (col[4] ? ' title="' + bzEsc(col[4]) + '"' : '') + '>' + col[1] + '</th>';
      }).join("") + '</tr></thead><tbody>';

  var celda = function (n, col, extra) {
    var fuerte = col[0] === "honorarios" || col[0] === "saldo" || col[1] === "Total";
    return '<td style="padding:5px 6px;text-align:right;white-space:nowrap;' + (fuerte ? 'font-weight:700;' : '') + (col[0] === "contribExtra" ? dim + ';font-style:italic;' : '') + (extra || '') + '">'
      + (n == null ? '<span style="' + dim + '">—</span>' : fmt(n)) + '</td>';
  };
  var anioAct = "", tot = null;
  var filaTotal = function () {
    if (!tot) return "";
    var cuantos = (tot.n === tot.meses || !tot.n) ? tot.meses + (tot.meses === 1 ? ' mes' : ' meses') : tot.n + ' de ' + tot.meses + ' meses con datos';
    return '<tr style="font-weight:800;background:rgba(31,58,46,.07)"><td style="padding:5px 6px;white-space:nowrap;' + fijo + 'background:#ecebe0">Total ' + anioAct + ' <span style="font-weight:400;font-size:.64rem;' + dim + '">(' + cuantos + ')</span></td>'
      + (tot.n ? cols.map(function (col) { return col[0] === "saldo" ? '<td></td>' : celda(tot[col[0]], col); }).join("")
               : '<td colspan="' + cols.length + '" style="padding:5px 6px;font-weight:400;font-size:.7rem;font-style:italic;' + dim + '">Sin datos leídos todavía.</td>') + '</tr>';
  };
  filas.forEach(function (f) {
    var anio = f.per.slice(0, 4);
    if (anio !== anioAct) { h += filaTotal(); anioAct = anio; tot = { n: 0, meses: 0 }; }
    tot.meses++;
    if (!f.vacio) tot.n++;
    cols.forEach(function (col) { if (f.val[col[0]] != null) tot[col[0]] = (tot[col[0]] || 0) + f.val[col[0]]; });
    var abierto = bzResAbierto === f.per;
    h += '<tr onclick="bzResToggle(\'' + f.per + '\')" style="cursor:pointer;border-top:' + linea + (abierto ? ';background:rgba(31,58,46,.05)' : '') + '">'
      + '<td style="padding:5px 6px;font-weight:700;white-space:nowrap;' + fijo + '">' + (abierto ? '▾ ' : '▸ ') + bzLiqMesLargo(f.per)
      + (f.avisos.length ? ' <span title="' + bzEsc(f.avisos.join(" · ")) + '" style="color:#b45309">⚠</span>' : '') + '</td>'
      + (f.vacio
          ? '<td colspan="' + cols.length + '" style="padding:5px 6px;font-size:.7rem;font-style:italic;' + dim + '">' + bzEsc(f.motivo) + '</td>'
          : cols.map(function (col) { return celda(f.val[col[0]], col); }).join("")) + '</tr>';
    if (abierto) h += '<tr><td colspan="' + (cols.length + 1) + '" style="padding:6px 8px 10px;background:rgba(31,58,46,.03)"><div style="position:sticky;left:8px;width:min(900px,calc(100vw - 90px))">' + bzHtmlResumenDetalle(f.C, f.Q, f.avisos, fmt) + '</div></td></tr>';
  });
  h += filaTotal() + '</tbody></table></div>';
  return h + '</div>';
}
function bzHtmlResumenDetalle(C, Q, avisos, fmt) {
  var fila = function (txt, n, niv, fuerte) {
    return '<tr><td style="padding:2px 6px 2px ' + (6 + niv * 16) + 'px;' + (fuerte ? 'font-weight:700' : '') + '">' + bzEsc(txt) + '</td><td style="padding:2px 6px;text-align:right;white-space:nowrap;' + (fuerte ? 'font-weight:700' : '') + '">' + fmt(n) + '</td></tr>';
  };
  var tit = function (t) { return '<div style="font-size:.66rem;font-weight:800;text-transform:uppercase;letter-spacing:.4px;color:var(--co-ink-dim,#6b6a5a);margin-bottom:3px">' + t + '</div>'; };
  var izq = tit("Detalle ampliado"), filas = "";
  (typeof DLA_DETALLE !== "undefined" ? DLA_DETALLE : []).forEach(function (d) {
    if (C[d[0]] !== undefined) filas += fila(d[1], C[d[0]], d[2], d[2] === 0);
  });
  izq += filas ? '<table style="width:100%;border-collapse:collapse;font-size:.72rem">' + filas + '</table>' : '<div style="font-size:.72rem;color:var(--co-ink-dim,#6b6a5a)">Sin datos.</div>';
  var der = tit("Detalle de liquidación");
  if (Q.cobertura == null && Q.saldoFinal == null && Q.saldoMes == null) der += '<div style="font-size:.72rem;color:var(--co-ink-dim,#6b6a5a)">Sin datos.</div>';
  else {
    filas = "";
    if (Q.saldoAnterior != null) filas += fila("Saldo anterior", Q.saldoAnterior, 0);
    if (Q.tesoreria != null) filas += fila("Acreditaciones en tesorería", Q.tesoreria, 0);
    if (Q.cobertura != null) filas += fila("Cobertura de egresos", Q.cobertura, 0, true);
    (Q.items || []).forEach(function (it) { filas += fila(it.c, it.imp, 1); });
    var saldo = Q.saldoFinal != null ? Q.saldoFinal : Q.saldoMes;
    if (saldo != null) filas += fila("Saldo final a cobrar", saldo, 0, true);
    der += '<table style="width:100%;border-collapse:collapse;font-size:.72rem">' + filas + '</table>';
  }
  return '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px">' + '<div>' + izq + '</div><div>' + der + '</div></div>'
    + (avisos.length ? '<div style="font-size:.68rem;color:#b45309;margin-top:6px">⚠ ' + bzEsc(avisos.join(" · ")) + '</div>' : '');
}

function bzHtmlLiq(v) {
  var items = buzonDatos.liq || [];
  if (!items.length) return '<div style="font-size:.8rem;color:var(--co-ink-dim,#6b6a5a)">Todavía no hay archivos de liquidación cargados.</div>';
  var porPer = {};
  items.forEach(function (l) { (porPer[l.per] = porPer[l.per] || []).push(l); });
  var pers = Object.keys(porPer).sort().reverse();
  var abierto = true;
  return pers.map(function (per) {
    var lista = porPer[per];
    var nuevos = lista.filter(function (l) { return bzEsNuevo(l, v, "liq"); }).length;
    var tit = function (t) { return '<div style="font-size:.72rem;font-weight:800;color:var(--co-ink-dim,#6b6a5a);text-transform:uppercase;letter-spacing:.4px;margin-bottom:4px">' + t + '</div>'; };
    var col = function (cta, titulo) {
      var fs = lista.filter(function (l) { return l.cta === cta; }).sort(function (a, b) { return BZ_LIQ_ORDEN.indexOf(a.tipo) - BZ_LIQ_ORDEN.indexOf(b.tipo); });
      if (!fs.length) return '<div>' + tit(titulo) + '<div style="font-size:.72rem;color:var(--co-ink-dim,#6b6a5a)">Sin archivos todavía</div></div>';
      return '<div>' + tit(titulo) + fs.map(function (l) {
        var id = l.per + "|" + l.cta + "|" + l.tipo, nuevo = bzEsNuevo(l, v, "liq");
        return '<div style="display:flex;align-items:center;gap:6px;padding:5px 0;border-top:1px solid var(--co-line,#d9d0b8)">'
          + '<span style="flex:1;min-width:0;font-size:.76rem;font-weight:600">' + bzEsc(BZ_LIQ_TIPOS[l.tipo] || l.tipo) + (nuevo ? bzPill("NUEVO", "#1f3a2e", "#fff") : "")
          + ' <span style="font-weight:400;color:var(--co-ink-dim,#6b6a5a);font-size:.64rem">' + bzTam(l.bytes) + '</span></span>'
          + '<a href="' + bzEsc(l.url) + '" target="_blank" rel="noopener" style="' + BZ_BTN + ';text-decoration:none">Abrir</a>'
          + '<button style="' + BZ_BTN + '" onclick="bzBajarLiq(\'' + bzEsc(id) + '\', this)">⬇</button></div>';
      }).join("") + '</div>';
    };
    var res = '<details data-bz-key="liq:' + bzEsc(per) + '" ' + (abierto ? 'open' : '') + ' style="background:var(--co-card,#fbf8f0);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;padding:10px 12px;margin-bottom:10px">'
      + '<summary style="cursor:pointer;display:flex;align-items:center;gap:10px;flex-wrap:wrap;list-style:none">'
      +   '<span style="font-size:.9rem;font-weight:800">' + bzLiqMesLargo(per) + '</span>'
      +   '<span style="font-size:.7rem;color:var(--co-ink-dim,#6b6a5a)">' + lista.length + (lista.length === 1 ? ' archivo' : ' archivos') + '</span>'
      +   (nuevos ? bzPill(nuevos + ' nuevo' + (nuevos > 1 ? 's' : ''), "#1f3a2e", "#fff") : "")
      +   '<button style="' + BZ_BTN + ';margin-left:auto" onclick="event.preventDefault();event.stopPropagation();bzBajarMesLiq(\'' + bzEsc(per) + '\', this)">⬇ Bajar el mes (ZIP)</button>'
      + '</summary>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px;margin-top:8px">' + col("9042P", "Individual") + col("9008G", "Grupal") + '</div></details>';
    abierto = false;
    return res;
  }).join("");
}

async function bzBajarLiq(id, btn) {
  var txt = btn ? btn.textContent : "";
  if (btn) { btn.disabled = true; btn.textContent = "…"; }
  try {
    var j = await bzPedir({ accion: "bzliq", id: id });
    bzBajarBlob(bzB64Blob(j.b64, j.mime), j.name);
  } catch (e) { alert("No se pudo bajar el archivo: " + e.message); }
  if (btn) { btn.disabled = false; btn.textContent = txt; }
}
async function bzBajarMesLiq(per, btn) {
  var txt = btn ? btn.textContent : "";
  if (btn) { btn.disabled = true; btn.textContent = "Armando ZIP…"; }
  try {
    await bzCargarJSZip();
    var fs = (buzonDatos.liq || []).filter(function (l) { return l.per === per; });
    if (!fs.length) throw new Error("no hay archivos en ese mes");
    var zip = new JSZip();
    for (var i = 0; i < fs.length; i++) {
      if (btn) btn.textContent = "Bajando " + (i + 1) + "/" + fs.length + "…";
      var j = await bzPedir({ accion: "bzliq", id: fs[i].per + "|" + fs[i].cta + "|" + fs[i].tipo });
      zip.file((fs[i].cta === "9008G" ? "Grupal/" : "Individual/") + j.name, j.b64, { base64: true });
    }
    bzBajarBlob(await zip.generateAsync({ type: "blob" }), "Liquidacion_" + per + ".zip");
  } catch (e) { alert("No se pudo armar el ZIP: " + e.message); }
  if (btn) { btn.disabled = false; btn.textContent = txt; }
}

function bzPintar() {
  var cont = document.getElementById("adm-content");
  if (!cont) return;
  var n = bzNuevos(), v = bzVisto();
  var tab = function (clave, txt, cuenta) {
    var on = buzonVista === clave;
    return '<button onclick="bzCambiarVista(\'' + clave + '\')" style="padding:7px 16px;border-radius:9px;border:1px solid ' + (on ? '#1f3a2e' : 'var(--co-line,#d9d0b8)')
      + ';background:' + (on ? '#1f3a2e' : 'var(--co-card,#fbf8f0)') + ';color:' + (on ? '#fff' : 'var(--co-ink,#20241f)') + ';font-size:.78rem;font-weight:700;cursor:pointer;font-family:inherit">'
      + txt + (cuenta ? ' <span style="background:#b13a2c;color:#fff;border-radius:10px;padding:0 7px;font-size:.66rem;margin-left:4px">' + cuenta + '</span>' : '') + '</button>';
  };
  var titulo = buzonSolo === "sini" ? "🚑 Siniestros — REDSOM" : (buzonSolo === "docs" ? "📄 Contadora — PDFs por mes" : (buzonSolo === "liq" ? "🏥 Liquidación Clínica Colón" : "📬 Buzón"));
  var html = '<div style="padding:16px">'
    + '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">'
    +   '<div class="adm-sec-title" style="margin:0;border:none;padding:0">' + titulo + '</div>'
    +   (buzonSolo ? '' : '<div style="display:flex;gap:6px;flex-wrap:wrap">' + tab("docs", "Contadora", n.docs) + tab("sini", "Siniestros", n.sini) + tab("liq", "Liquidación Clínica", n.liq) + '</div>')
    +   '<button style="' + BZ_BTN + ';margin-left:auto" onclick="renderBuzon(true)">↻ Actualizar</button>'
    + '</div>';
  if (buzonVista === "sini") {
    html += '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:10px">'
      + '<input id="bzBusca" type="search" placeholder="Buscar paciente, DNI o texto…" value="' + bzEsc(buzonBusca) + '" oninput="bzBuscar(this.value)" style="flex:1;min-width:220px;padding:7px 10px;border:1px solid var(--co-line,#d9d0b8);border-radius:8px;font-size:.82rem;font-family:inherit">'
      + '<label style="font-size:.76rem;display:flex;align-items:center;gap:5px;cursor:pointer"><input type="checkbox" ' + (buzonSoloNuevos ? 'checked' : '') + ' onchange="bzSoloNuevos(this.checked)"> Solo con novedades</label>'
      + (buzonVista === "sini" ? '<label style="font-size:.76rem;display:flex;align-items:center;gap:5px;cursor:pointer;color:' + BZ_MIO_COL + ';font-weight:700"><input type="checkbox" ' + (buzonSoloMios ? 'checked' : '') + ' onchange="bzSoloMios(this.checked)"> Solo los míos (evolutivos, presupuestos, FKT)</label>' : '')
      + '</div>'
      + '<div id="bzLista">' + bzHtmlSini(v) + '</div>';
  } else if (buzonVista === "liq") {
    html += '<div style="font-size:.72rem;color:var(--co-ink-dim,#6b6a5a);margin-bottom:10px">Archivos de "Liquidación actual" de coloncc.com.ar, individual (CEOT) y grupal, por mes. Se actualizan solos cuando la clínica los sube.</div>'
      + '<div id="bzLiqResumen">' + bzHtmlResumen() + '</div>'
      + '<div id="bzLista">' + bzHtmlLiq(v) + '</div>';
  } else {
    html += '<div style="font-size:.72rem;color:var(--co-ink-dim,#6b6a5a);margin-bottom:10px">PDFs que manda la contadora, ordenados por el período del asunto (o por el mes en que llegaron si el asunto no lo dice).</div>'
      + '<div id="bzLista">' + bzHtmlDocs(v) + '</div>';
  }
  html += '</div>';
  cont.innerHTML = html;
  if (buzonVista === "liq") bzResActualizar();   // lee los PDF nuevos o cambiados, si hay
}
function bzBuscar(q) {
  buzonBusca = q || "";
  var l = document.getElementById("bzLista");
  if (l) l.innerHTML = bzHtmlSini(bzVisto());
}
function bzSoloNuevos(on) { buzonSoloNuevos = !!on; bzPintar(); }
function bzSoloMios(on) { buzonSoloMios = !!on; bzPintar(); }
function bzCambiarVista(v) {
  buzonVista = v;
  bzPintar();
  bzMarcarVistoLuego(v);
}
// Se marca como visto lo que ya se mostró; los "NUEVO" de esta pantalla quedan resaltados hasta que salga de ella.
// Si en esos 4 segundos cambia de pestaña o se va del buzón, la sección que dejó no se marca.
var buzonVistoTimer = null;
function bzMarcarVistoLuego(clave) {
  clearTimeout(buzonVistoTimer);
  var hasta = buzonDatos && buzonDatos.ts;
  buzonVistoTimer = setTimeout(function () {
    buzonVistoTimer = null;
    if (buzonVista !== clave || !document.getElementById("bzLista")) return;
    bzMarcarVisto(clave, hasta);
  }, 4000);
}

async function renderBuzon(forzar) {
  if (forzar === undefined) buzonSolo = "";   // entrar desde el mosaico = módulo completo; los links directos y los botones internos pasan true
  if (typeof cerrarAdmSidenav === "function") cerrarAdmSidenav();
  if (typeof admDesactivarSidebar === "function") admDesactivarSidebar();
  document.getElementById("adminView").setAttribute("data-modulo", "Buzón");
  var cont = document.getElementById("adm-content");
  if (!cont) return;
  if (!buzonDatos || forzar === true) {
    cont.innerHTML = '<div style="padding:24px;font-size:.85rem;color:var(--co-ink-dim,#6b6a5a)">Cargando el buzón…</div>';
    try { await bzCargar(); }
    catch (e) {
      cont.innerHTML = '<div style="padding:24px"><div style="font-size:.9rem;font-weight:700;color:#b13a2c">No se pudo cargar el buzón</div>'
        + '<div style="font-size:.8rem;margin-top:6px">' + bzEsc(e.message) + '</div>'
        + '<button style="' + BZ_BTN + ';margin-top:10px" onclick="renderBuzon(true)">Reintentar</button></div>';
      return;
    }
  }
  if (typeof syncPull === "function") syncPull(BUZON_VISTO_KEY, function () { bzActualizarAvisos(); });
  bzPintar();
  bzMarcarVistoLuego(buzonVista);
  bzActualizarAvisos();
}

// ── Alertas ───────────────────────────────────────────────────────
// En un link directo (una sola sección) solo cuenta lo de esa sección.
function bzTotal(n) { return buzonSolo ? (n[buzonSolo] || 0) : n.docs + n.sini + n.liq; }
function bzActualizarAvisos() {
  var n = bzNuevos(), total = bzTotal(n);
  // Título de la pestaña
  var base = document.title.replace(/^\(\d+\)\s*/, "");
  document.title = total ? "(" + total + ") " + base : base;
  bzPintarBadges(total);
  bzToast(n);
}
function bzPintarBadges(total) {
  document.querySelectorAll("[data-bz-badge]").forEach(function (e) { e.remove(); });
  if (!total) return;
  document.querySelectorAll('[onclick*="renderBuzon()"]').forEach(function (el) {
    if (el.style) el.style.position = el.style.position || "relative";
    var b = document.createElement("span");
    b.setAttribute("data-bz-badge", "1");
    b.textContent = total;
    b.style.cssText = "position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;border-radius:9px;background:#b13a2c;color:#fff;font-size:.66rem;font-weight:800;display:flex;align-items:center;justify-content:center;padding:0 5px;box-shadow:0 0 0 2px #fff";
    el.appendChild(b);
  });
}
function bzToast(n) {
  var viejo = document.getElementById("bzToast");
  var total = bzTotal(n);
  var firma = n.docs + "/" + n.sini + "/" + n.liq;
  var adm = document.getElementById("adminView");
  var visible = adm && getComputedStyle(adm).display !== "none";
  var enBuzon = !!document.getElementById("bzLista");
  if (!total || !visible || enBuzon || buzonToastCerrado === firma) { if (viejo) viejo.remove(); return; }
  if (viejo) viejo.remove();
  var partes = [];
  if (n.sini) partes.push(n.sini + (n.sini === 1 ? " mensaje nuevo" : " mensajes nuevos") + " de Siniestros");
  if (n.docs) partes.push(n.docs + (n.docs === 1 ? " PDF nuevo" : " PDFs nuevos") + " de la contadora");
  if (n.liq) partes.push(n.liq + (n.liq === 1 ? " archivo nuevo" : " archivos nuevos") + " de la liquidación de la clínica");
  var t = document.createElement("div");
  t.id = "bzToast";
  t.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:9999;max-width:320px;background:#1f3a2e;color:#fff;border-radius:12px;padding:12px 14px;box-shadow:0 8px 24px rgba(0,0,0,.3);font-family:inherit;display:flex;gap:10px;align-items:flex-start";
  t.innerHTML = '<div style="font-size:1.3rem;line-height:1">📬</div>'
    + '<div style="flex:1;cursor:pointer" onclick="bzIrDesdeToast()"><div style="font-size:.82rem;font-weight:800">Buzón</div><div style="font-size:.76rem;margin-top:2px">' + partes.join(" · ") + '</div><div style="font-size:.68rem;opacity:.75;margin-top:4px">Tocá para verlo</div></div>'
    + '<div style="cursor:pointer;opacity:.7;font-size:.9rem" onclick="bzCerrarToast(\'' + firma + '\')">✕</div>';
  document.body.appendChild(t);
}
function bzCerrarToast(firma) {
  buzonToastCerrado = firma;
  var t = document.getElementById("bzToast"); if (t) t.remove();
}
function bzIrDesdeToast() {
  var n = bzNuevos();
  buzonVista = n.sini ? "sini" : (n.docs ? "docs" : "liq");
  var t = document.getElementById("bzToast"); if (t) t.remove();
  renderBuzon(true);
}

async function bzSondear() {
  if (typeof AUTH_TOKEN === "undefined" || !AUTH_TOKEN || AUTH_ROLE !== "admin") return;
  var adm = document.getElementById("adminView");
  if (!adm || getComputedStyle(adm).display === "none") return;
  if (document.hidden) return;
  try { await bzCargar(); } catch (e) { return; }
  bzActualizarAvisos();
  // Lo que se trae solo apenas aparece: Detalle ART → Seguimiento de cobro, y
  // VEP de IIBB → precargado en Fondo IIBB (se registra recién al confirmar).
  try { if (typeof cobroDprAuto === "function") cobroDprAuto(); } catch (e) {}
  try { if (typeof fiibbVepAuto === "function") fiibbVepAuto(); } catch (e) {}
  // Si está mirando el buzón, se refresca la lista conservando qué casos/meses tenía abiertos
  // (por paciente o mes, no por posición: un caso nuevo arriba corre a todos los demás).
  // Los que aparecen por primera vez quedan como los pinta bzPintar (abiertos si traen novedades).
  if (document.getElementById("bzLista")) {
    var abiertos = {};
    document.querySelectorAll("#bzLista details[data-bz-key]").forEach(function (d) { abiertos[d.getAttribute("data-bz-key")] = d.open; });
    var busca = document.getElementById("bzBusca"), conFoco = busca && document.activeElement === busca;
    bzPintar();
    document.querySelectorAll("#bzLista details[data-bz-key]").forEach(function (d) {
      var k = d.getAttribute("data-bz-key");
      if (abiertos.hasOwnProperty(k)) d.open = abiertos[k];
    });
    if (conFoco && (busca = document.getElementById("bzBusca"))) { busca.focus(); busca.setSelectionRange(busca.value.length, busca.value.length); }
  }
}
function bzIniciar() {
  if (buzonTimer) return;
  syncPull && syncPull(BUZON_VISTO_KEY, function () { bzActualizarAvisos(); });
  setTimeout(bzSondear, 8000);
  buzonTimer = setInterval(bzSondear, 5 * 60 * 1000);
  // Los mosaicos se redibujan al volver a la home: se vuelve a poner el globito.
  if (window.MutationObserver && !buzonObserver) {
    var pend = null;
    buzonObserver = new MutationObserver(function () {
      if (pend) return;
      pend = setTimeout(function () {
        pend = null;
        if (buzonDatos && !document.querySelector("[data-bz-badge]")) { var n = bzNuevos(); bzPintarBadges(bzTotal(n)); }
      }, 400);
    });
    var ac = document.getElementById("adm-content");
    if (ac) buzonObserver.observe(ac, { childList: true });
  }
}
document.addEventListener("DOMContentLoaded", function () { setTimeout(bzIniciar, 1500); });

// ── Links directos ─────────────────────────────────────────────────
// ...?ir=siniestros  → solo la sección de REDSOM (Equipo Análisis de Siniestros)
// ...?ir=contadora   → solo los PDFs de la contadora
// ...?ir=liquidacion → solo la liquidación de la clínica (individual y grupal)
// ...?ir=buzon       → el módulo completo
// Sin sesión, el panel pide el login y después de entrar abre directo esa pantalla.
function buzonIrADesdeUrl() {
  var q = "";
  try { q = new URLSearchParams(location.search).get("ir") || ""; } catch (e) {}
  if (!q && location.hash) q = location.hash.replace(/^#/, "");
  q = q.toLowerCase();
  if (q === "siniestros" || q === "redsom") { buzonSolo = "sini"; buzonVista = "sini"; }
  else if (q === "contadora") { buzonSolo = "docs"; buzonVista = "docs"; }
  else if (q === "liquidacion" || q === "liquidaciones") { buzonSolo = "liq"; buzonVista = "liq"; }
  else if (q === "buzon") { buzonSolo = ""; }
  else return false;
  buzonModoSolo(!!buzonSolo);
  renderBuzon(true);
  return true;
}

// Modo "solo esta pantalla": con un link directo (?ir=siniestros / ?ir=contadora) el panel
// queda reducido a esa sección — sin menú, mes a mes, módulos, importar, checklist, voz ni
// botón Inicio. Queda el título y "Salir". Hasta el refresco automático de la home se desvía
// a la misma pantalla para que no saque al usuario de ahí.
var _bzRenderAdmHomeOrig = null;
function buzonModoSolo(on) {
  var st = document.getElementById("bzKioskCss");
  if (on && !st) {
    st = document.createElement("style");
    st.id = "bzKioskCss";
    st.textContent = "body.buzon-kiosk #adminView .adm-header > div:last-child > *:not(#adminLogoutBtn){display:none!important}"
      + "body.buzon-kiosk .adm-sidenav,body.buzon-kiosk .adm-sidenav-overlay,body.buzon-kiosk .adm-tabs,body.buzon-kiosk .adm-footer,"
      + "body.buzon-kiosk #voiceFab,body.buzon-kiosk #voiceHandsFreeBtn,body.buzon-kiosk #voiceStatus,body.buzon-kiosk #endpointStatusBanner,"
      + "body.buzon-kiosk #admHomeBtn,body.buzon-kiosk #admExportBtn,body.buzon-kiosk #admAparteBtn,body.buzon-kiosk #admHamburgerBtn{display:none!important}"
      + "body.buzon-kiosk .adm-layout{display:block!important}";
    document.head.appendChild(st);
  }
  document.body.classList.toggle("buzon-kiosk", !!on);
  if (on && !_bzRenderAdmHomeOrig && typeof window.renderAdmHome === "function") {
    _bzRenderAdmHomeOrig = window.renderAdmHome;
    window.renderAdmHome = function () { if (document.body.classList.contains("buzon-kiosk")) renderBuzon(true); else _bzRenderAdmHomeOrig(); };
  }
}
