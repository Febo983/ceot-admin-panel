// ══════ CONTROL DE CIRUGÍAS ═════════════════════════════════════════════
// Pedido de Marcelo, 21/12/2026. Mira la planilla "CIRUGIAS 2026" (la que se
// trabaja junto con quirófano) desde el 01/12/2026 y muestra, SOLO LECTURA:
//   · El estado de cada paciente según el color de su nombre:
//       verde            → todo OK para operar
//       amarillo/naranja → falta una de las dos (autorización de la OOSS o
//                          del material)
//       rojo/violeta     → ART (no intervenimos: lo maneja Daniela)
//       sin color        → todo pendiente
//   · El CHECK (prequirúrgico aprobado = "ok").
//   · El orden del día tal cual lo pone quirófano (orden de la planilla).
//   · Los reprogramados (filas debajo de los renglones vacíos): si ya tienen
//     otra fecha en la planilla o siguen sin fecha.
// Lo ven el admin (todo) y cada profesional en su app (solo lo suyo).
//
// Los datos vienen de un Apps Script propio (tools/apps-script/control-cirugias.gs)
// que valida el token de la sesión y filtra por médico del lado del servidor.
// No se guarda nada en localStorage: los datos de pacientes quedan solo en
// memoria mientras la pestaña está abierta.
var CTRLCX_ENDPOINT = "https://script.google.com/macros/s/AKfycbyTK61PXcKIIIb52zcj1EmkIbC2FBGurRbGdfpmcTu3r-I3f9ikPUXlEIgsOS91SeUu3w/exec";
var CTRLCX_DESDE = "2026-12-01";
var CTRLCX_CACHE_MS = 2 * 60 * 1000;
var CTRLCX_EST = {
  ok:      { lbl: "Todo OK",            corto: "OK",        col: "#2e9e4f", txt: "Listo para operar" },
  parcial: { lbl: "Pendiente",          corto: "Pendiente", col: "#f0a020", txt: "Falta la autorización de la OOSS o la del material" },
  pend:    { lbl: "Todo pendiente",     corto: "Todo pend.", col: "#9aa3ad", txt: "Sin color en la planilla: falta todo" },
  art:     { lbl: "ART (Daniela)",      corto: "ART",       col: "#c0392b", txt: "ART: las autorizaciones las maneja Daniela" },
  otro:    { lbl: "Otro color",         corto: "¿?",        col: "#4a78c2", txt: "Color que no está en la leyenda" }
};
var CTRLCX_ORDEN_EST = ["ok", "parcial", "pend", "art", "otro"];

var _ctrlcx = { datos: null, t: 0, cargando: false, error: "", cbs: [] };
var _ctrlcxVista = {};    // rootId → { admin, alcance:"prox"|"todo", est:{}, medico:"" }

function ctrlcxEsc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function ctrlcxHoy() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function ctrlcxFecha(k) { var p = String(k).split("-"); return +p[2] + "/" + +p[1]; }
function ctrlcxDiaSemana(k) { return ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][new Date(k + "T00:00:00").getDay()]; }
function ctrlcxNorm(s) { return String(s == null ? "" : s).toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim(); }

// ── Color de fondo (columna PACIENTE) → estado ───────────────────────────
// Por tono, no por valor exacto: en la planilla hay varios verdes, amarillos
// y naranjas (y rojo y violeta) según quién lo pintó.
function ctrlcxEstadoDeColor(hex) {
  var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || "").trim());
  if (!m) return "pend";
  var r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255;
  var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 0.1) return "pend";                       // blanco / grises
  var h;
  if (mx === r) h = 60 * (((g - b) / d) % 6);
  else if (mx === g) h = 60 * ((b - r) / d + 2);
  else h = 60 * ((r - g) / d + 4);
  if (h < 0) h += 360;
  if (h < 18 || h >= 285) return "art";             // rojo, magenta, violeta
  if (h < 72) return "parcial";                     // naranja, amarillo
  if (h < 170) return "ok";                         // verdes
  return "otro";                                    // celestes / azules
}
function ctrlcxCheckOk(c) { return /^\s*ok\b/i.test(String(c || "")); }
function ctrlcxNombreClave(p) {
  var s = ctrlcxNorm(p).replace(/\(.*?\)/g, " ").replace(/\bRE ?PROGRAM.*$/, "").replace(/[^A-Z ]/g, " ").replace(/\s+/g, " ").trim();
  return s.split(" ").slice(0, 2).join(" ");
}
function ctrlcxNombreLimpio(p) { return String(p || "").replace(/\s*re ?program\w*.*$/i, "").trim(); }
function ctrlcxTextoReprog(p) { var m = /re ?program\w*\s*(.*)$/i.exec(String(p || "")); return m ? m[1].trim() : ""; }

// ── Datos ───────────────────────────────────────────────────────────────
function ctrlcxJsonp(url, cb) {
  var cbName = "_ctrlcxCb" + Date.now() + "_" + Math.floor(Math.random() * 1e6), script, listo = false;
  var fin = function (resp) {
    if (listo) return; listo = true;
    clearTimeout(t); window[cbName] = function () {};
    if (script && script.parentNode) script.parentNode.removeChild(script);
    cb(resp);
  };
  var t = setTimeout(function () { fin({ status: "error", message: "el servidor tardó demasiado en responder" }); }, 60000);
  window[cbName] = fin;
  script = document.createElement("script");
  script.onerror = function () { fin({ status: "error", message: "no se pudo conectar con el servidor" }); };
  script.src = url + (url.indexOf("?") === -1 ? "?" : "&") + "callback=" + cbName;
  document.body.appendChild(script);
}
function ctrlcxCargar(forzar, cb) {
  if (!forzar && _ctrlcx.datos && Date.now() - _ctrlcx.t < CTRLCX_CACHE_MS) { cb(); return; }
  _ctrlcx.cbs.push(cb);
  if (_ctrlcx.cargando) return;
  _ctrlcx.cargando = true; _ctrlcx.error = "";
  var tok = typeof AUTH_TOKEN !== "undefined" && AUTH_TOKEN ? AUTH_TOKEN : "";
  ctrlcxJsonp(CTRLCX_ENDPOINT + "?desde=" + CTRLCX_DESDE + "&token=" + encodeURIComponent(tok), function (json) {
    _ctrlcx.cargando = false;
    if (!json || json.status !== "ok") _ctrlcx.error = (json && json.message) || "Error desconocido";
    else { _ctrlcx.datos = ctrlcxProcesar(json); _ctrlcx.t = Date.now(); }
    var cbs = _ctrlcx.cbs; _ctrlcx.cbs = [];
    cbs.forEach(function (f) { try { f(); } catch (e) { console.error(e); } });
  });
}
function ctrlcxLimpiar() { _ctrlcx = { datos: null, t: 0, cargando: false, error: "", cbs: [] }; }

// Arma: filas programadas (con estado), reprogramados con su seguimiento.
function ctrlcxProcesar(json) {
  var filas = (json.filas || []).map(function (f) {
    var x = {}; for (var k in f) x[k] = f[k];
    if (x.bloque === "prog" && /re ?program/i.test(x.paciente)) x.bloque = "reprog";
    x.est = ctrlcxEstadoDeColor(x.color);
    x.clave = ctrlcxNombreClave(x.paciente);
    x.nombre = ctrlcxNombreLimpio(x.paciente);
    return x;
  });
  var prog = filas.filter(function (f) { return f.bloque === "prog"; });
  var reprogFilas = filas.filter(function (f) { return f.bloque !== "prog"; });
  // Por paciente: el último evento manda. Si lo último es una fila programada
  // (posterior al reprogramado), ya tiene fecha nueva.
  var porClave = {};
  reprogFilas.forEach(function (f) {
    if (!f.clave) return;
    var y = porClave[f.clave];
    if (!y || f.fecha > y.fecha) porClave[f.clave] = f;
  });
  var reprog = Object.keys(porClave).map(function (k) {
    var f = porClave[k];
    var nuevas = prog.filter(function (p) { return p.clave === k && p.fecha > f.fecha; }).sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
    return { f: f, texto: ctrlcxTextoReprog(f.paciente), nueva: nuevas[0] || null,
             orig: reprogFilas.filter(function (r) { return r.clave === k; }).map(function (r) { return r.fecha; }).sort() };
  }).sort(function (a, b) { return a.f.fecha < b.f.fecha ? 1 : -1; });
  var dias = (json.dias || []).slice().sort(function (a, b) { return a.fecha < b.fecha ? -1 : 1; });
  return { generado: json.generado, admin: !!json.admin, dias: dias, prog: prog, reprog: reprog };
}

// ── Pantalla ────────────────────────────────────────────────────────────
function ctrlcxMontar(rootId, admin) {
  var root = document.getElementById(rootId);
  if (!root) return;
  ctrlcxEstilos();
  if (!_ctrlcxVista[rootId]) _ctrlcxVista[rootId] = { admin: !!admin, alcance: "prox", est: {}, medico: "" };
  if (!CTRLCX_ENDPOINT) {
    root.innerHTML = '<div class="ccx-aviso"><b>Falta publicar el Apps Script.</b><br>El módulo ya está armado. Para que traiga los datos hay que publicar '
      + '<code>tools/apps-script/control-cirugias.gs</code> como aplicación web (Ejecutar como: yo · Acceso: cualquier usuario) y poner la URL en '
      + '<code>CTRLCX_ENDPOINT</code> (js/control-cx.js).</div>';
    return;
  }
  ctrlcxPintar(rootId);
  ctrlcxCargar(false, function () { ctrlcxPintar(rootId); });
}
function ctrlcxRecargar(rootId) {
  ctrlcxPintar(rootId, true);
  ctrlcxCargar(true, function () { ctrlcxPintar(rootId); });
}
function ctrlcxSet(rootId, campo, valor) {
  var v = _ctrlcxVista[rootId]; if (!v) return;
  if (campo === "est") { if (v.est[valor]) delete v.est[valor]; else v.est[valor] = 1; }
  else v[campo] = valor;
  ctrlcxPintar(rootId);
}

function ctrlcxPintar(rootId, cargandoYa) {
  var root = document.getElementById(rootId), v = _ctrlcxVista[rootId];
  if (!root || !v) return;
  var D = _ctrlcx.datos;
  var h = '<div class="ccx-hd"><div class="ccx-tit">' + (v.admin ? "Control de cirugías" : "Estado de mis cirugías") + "</div>"
    + (D ? '<span class="ccx-dim ccx-gen">datos de las ' + ctrlcxEsc(new Date(D.generado).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })) + "</span>" : "")
    + '<button class="ccx-btn" onclick="ctrlcxRecargar(\'' + rootId + '\')">↻ Actualizar</button></div>';
  if ((_ctrlcx.cargando || cargandoYa) && !D) { root.innerHTML = h + '<div class="ccx-vacio">Leyendo la planilla de cirugías…</div>'; return; }
  if (_ctrlcx.error && !D) { root.innerHTML = h + '<div class="ccx-err">❌ ' + ctrlcxEsc(_ctrlcx.error) + ' <button class="ccx-btn" onclick="ctrlcxRecargar(\'' + rootId + '\')">Reintentar</button></div>'; return; }
  if (!D) { root.innerHTML = h; return; }
  if (_ctrlcx.error) h += '<div class="ccx-err">No se pudo actualizar (' + ctrlcxEsc(_ctrlcx.error) + "). Se muestran los últimos datos traídos.</div>";
  if (_ctrlcx.cargando) h += '<div class="ccx-dim" style="font-size:.72rem;margin-bottom:6px">Actualizando…</div>';

  var hoy = ctrlcxHoy();
  var base = D.prog.filter(function (f) { return !v.medico || ctrlcxNorm(f.medico) === v.medico; });
  var prox = base.filter(function (f) { return f.fecha >= hoy; });

  // Resumen de las próximas, por estado (son también el filtro).
  var cuenta = {}; prox.forEach(function (f) { cuenta[f.est] = (cuenta[f.est] || 0) + 1; });
  var filtroActivo = Object.keys(v.est).length > 0;
  h += '<div class="ccx-res">' + CTRLCX_ORDEN_EST.filter(function (k) { return k !== "otro" || cuenta.otro; }).map(function (k) {
    var e = CTRLCX_EST[k], on = v.est[k];
    return '<div class="ccx-box' + (on ? " on" : "") + (filtroActivo && !on ? " off" : "") + '" onclick="ctrlcxSet(\'' + rootId + "','est','" + k + '\')" title="' + ctrlcxEsc(e.txt) + ' · tocá para filtrar">'
      + '<span class="ccx-dot" style="background:' + e.col + '"></span><b>' + (cuenta[k] || 0) + "</b><small>" + e.lbl + "</small></div>";
  }).join("") + "</div>";
  h += '<div class="ccx-dim ccx-nota">Cuentas de las cirugías de hoy en adelante. Tocá un cuadro para filtrar.</div>';

  // Médicos (solo admin).
  if (v.admin) {
    var meds = {}; D.prog.forEach(function (f) { var n = ctrlcxNorm(f.medico); if (n) meds[n] = (meds[n] || 0) + (f.fecha >= hoy ? 1 : 0); });
    h += '<div class="ccx-chips"><span class="ccx-chip' + (!v.medico ? " on" : "") + '" onclick="ctrlcxSet(\'' + rootId + "','medico','')\">Todos</span>"
      + Object.keys(meds).sort().map(function (n) {
        return '<span class="ccx-chip' + (v.medico === n ? " on" : "") + '" onclick="ctrlcxSet(\'' + rootId + "','medico','" + ctrlcxEsc(n) + "')\">" + ctrlcxEsc(n) + (meds[n] ? " · " + meds[n] : "") + "</span>";
      }).join("") + "</div>";
  }

  h += ctrlcxHtmlPendientes(rootId, D, prox, v);

  // Agenda.
  h += '<div class="ccx-sec"><div class="ccx-sec-hd"><span>Agenda</span><span class="ccx-seg">'
    + '<span class="' + (v.alcance === "prox" ? "on" : "") + '" onclick="ctrlcxSet(\'' + rootId + "','alcance','prox')\">De hoy en adelante</span>"
    + '<span class="' + (v.alcance === "todo" ? "on" : "") + '" onclick="ctrlcxSet(\'' + rootId + "','alcance','todo')\">Desde el 1/12</span></span></div>";
  var lista = (v.alcance === "prox" ? prox : base).filter(function (f) { return !filtroActivo || v.est[f.est]; });
  var porDia = {}; lista.forEach(function (f) { (porDia[f.fecha] = porDia[f.fecha] || []).push(f); });
  var claves = Object.keys(porDia).sort();
  if (v.alcance === "todo") claves.reverse();      // lo más nuevo arriba
  if (!claves.length) h += '<div class="ccx-vacio">' + (filtroActivo ? "No hay cirugías con ese estado." : "No hay cirugías cargadas.") + "</div>";
  var titulos = {}; D.dias.forEach(function (d) { titulos[d.fecha] = d.titulo; });
  claves.forEach(function (k) {
    var l = porDia[k].sort(function (a, b) { return a.fila - b.fila; });
    var c = {}; l.forEach(function (f) { c[f.est] = (c[f.est] || 0) + 1; });
    var diff = Math.round((new Date(k + "T00:00:00") - new Date(hoy + "T00:00:00")) / 86400000);
    var rel = diff === 0 ? " · HOY" : diff === 1 ? " · mañana" : "";
    var notaTit = ctrlcxNotaTitulo(titulos[k]);
    h += '<details class="ccx-dia' + (k < hoy ? " pasado" : "") + (diff === 0 ? " hoy" : "") + '"' + (k >= hoy && diff <= 14 ? " open" : "") + ">"
      + "<summary><b>" + ctrlcxDiaSemana(k) + " " + ctrlcxFecha(k) + rel + '</b><span class="ccx-dim"> · ' + l.length + " cirugía" + (l.length === 1 ? "" : "s") + "</span>"
      + '<span class="ccx-mini">' + CTRLCX_ORDEN_EST.filter(function (e) { return c[e]; }).map(function (e) {
          return '<span title="' + CTRLCX_EST[e].lbl + '"><i style="background:' + CTRLCX_EST[e].col + '"></i>' + c[e] + "</span>";
        }).join("") + "</span></summary>"
      + (notaTit ? '<div class="ccx-tnota">📝 ' + ctrlcxEsc(notaTit) + "</div>" : "")
      + l.map(function (f) { return ctrlcxHtmlFila(f, v.admin); }).join("") + "</details>";
  });
  h += "</div>";
  h += '<div class="ccx-dim ccx-ley">' + CTRLCX_ORDEN_EST.slice(0, 4).map(function (k) {
    return '<span><span class="ccx-dot" style="background:' + CTRLCX_EST[k].col + '"></span>' + CTRLCX_EST[k].txt + "</span>";
  }).join("") + "<span>El orden de cada día es el de la planilla (lo da quirófano). Solo lectura: los cambios se hacen en la planilla.</span></div>";
  root.innerHTML = h;
}

// El título de la pestaña ("CIRUGIAS 17 DE DICIEMBRE …") a veces trae avisos
// (ausencias). Se muestra solo lo que sobra después de la fecha.
function ctrlcxNotaTitulo(t) {
  var s = String(t || "").replace(/^\s*CIRUG[IÍ]AS?\s*\d{1,2}\s*(DE\s+)?[A-ZÁÉÍÓÚ]+\s*/i, "").replace(/^[\s\-–:·.,]+/, "").trim();
  return s;
}

function ctrlcxHtmlFila(f, admin) {
  var e = CTRLCX_EST[f.est] || CTRLCX_EST.pend;
  var chk = f.check ? (ctrlcxCheckOk(f.check) ? '<span class="ccx-b ok">Prequirúrgico ✓</span>' : '<span class="ccx-b warn" title="Prequirúrgico: todavía no dice ok">Preq: ' + ctrlcxEsc(f.check) + "</span>")
                    : '<span class="ccx-b warn">Prequirúrgico pendiente</span>';
  var anest = /^L$/i.test(f.a) ? "Local" : /^A$/i.test(f.a) ? "Anestesia" : f.a;
  var orden = [f.qx ? "QX " + f.qx : "", f.hs ? "HS " + f.hs : ""].filter(Boolean).join(" · ");
  var it = function (l, val, full) { return val ? '<div class="ccx-it' + (full ? " full" : "") + '"><span>' + l + "</span><b>" + ctrlcxEsc(val) + "</b></div>" : ""; };
  return '<details class="ccx-fila"><summary>'
    + '<span class="ccx-est" style="background:' + e.col + '" title="' + ctrlcxEsc(e.txt) + '">' + e.corto + "</span>"
    + '<div class="ccx-hora">' + ctrlcxEsc(orden || "—") + (anest ? "<small>" + ctrlcxEsc(anest) + "</small>" : "") + "</div>"
    + '<div style="flex:1;min-width:0">' + (admin ? '<div class="ccx-doc">' + ctrlcxEsc(f.medico) + "</div>" : "")
    + '<div class="ccx-pac">' + ctrlcxEsc(f.nombre || "(sin nombre)") + ' <span class="ccx-dim ccx-meta">' + [f.ooss, f.edad ? f.edad + " años" : ""].filter(Boolean).map(ctrlcxEsc).join(" · ") + "</span></div>"
    + '<div class="ccx-prac">' + ctrlcxEsc(f.practica || "—") + "</div>"
    + '<div class="ccx-bs">' + chk + (f.ortopedia && !/^no$/i.test(f.ortopedia) ? '<span class="ccx-b">Ortopedia: ' + ctrlcxEsc(f.ortopedia) + "</span>" : "") + "</div>"
    + (f.notas && f.notas.length ? '<div class="ccx-notas">' + f.notas.map(ctrlcxEsc).join("<br>") + "</div>" : "")
    + "</div></summary>"
    + '<div class="ccx-det">' + it("Estado", e.txt, true) + it("Obra social", f.ooss) + it("DNI", f.dni) + it("Edad", f.edad ? f.edad + " años" : "")
    + it("Código", f.codigo) + it("NUN", f.nun) + it("Ortopedia", f.ortopedia) + it("Check", f.check) + it("Pestaña", f.pestana + " · fila " + f.fila) + "</div></details>";
}

function ctrlcxHtmlPendientes(rootId, D, prox, v) {
  var hoy = ctrlcxHoy();
  var aut = prox.filter(function (f) { return f.est === "parcial" || f.est === "pend" || f.est === "otro"; });
  var preq = prox.filter(function (f) { return !ctrlcxCheckOk(f.check); });
  var rep = D.reprog.filter(function (r) { return !v.medico || ctrlcxNorm(r.f.medico) === v.medico; });
  var sinFecha = rep.filter(function (r) { return !r.nueva; });
  var conFecha = rep.filter(function (r) { return r.nueva; });
  var datos = v.admin ? prox.filter(function (f) { return !f.nun || !f.codigo || !f.dni; }) : [];
  var fila = function (f, extra) {
    var e = CTRLCX_EST[f.est] || CTRLCX_EST.pend;
    return '<div class="ccx-pf"><span class="ccx-dot" style="background:' + e.col + '"></span><b>' + ctrlcxFecha(f.fecha) + "</b> "
      + (v.admin ? '<span class="ccx-doc-i">' + ctrlcxEsc(f.medico) + "</span> " : "") + ctrlcxEsc(f.nombre)
      + ' <span class="ccx-dim">· ' + ctrlcxEsc(f.ooss || "") + (extra ? " · " + extra : "") + "</span></div>";
  };
  var bloque = function (tit, n, cuerpo, abierto, nota) {
    return '<details class="ccx-pend"' + (abierto && n ? " open" : "") + '><summary><b>' + n + "</b> " + tit + "</summary>"
      + (nota ? '<div class="ccx-dim ccx-nota">' + nota + "</div>" : "") + (n ? cuerpo : '<div class="ccx-dim ccx-nota">Nada pendiente 👍</div>') + "</details>";
  };
  var h = '<div class="ccx-sec"><div class="ccx-sec-hd"><span>Seguimiento de pendientes</span></div>';
  h += bloque("con autorizaciones pendientes", aut.length, aut.map(function (f) { return fila(f, CTRLCX_EST[f.est].corto.toLowerCase()); }).join(""), true,
    "Próximas cirugías en amarillo/naranja (pendiente: falta una de las dos) o sin color (falta todo). Las ART no entran: las maneja Daniela.");
  h += bloque("sin prequirúrgico aprobado", preq.length, preq.map(function (f) { return fila(f, f.check ? "check: " + ctrlcxEsc(f.check) : "sin check"); }).join(""), false,
    "El CHECK todavía no dice “ok”.");
  h += bloque("reprogramados sin fecha nueva", sinFecha.length, sinFecha.map(function (r) {
    return '<div class="ccx-pf"><b>' + ctrlcxFecha(r.f.fecha) + "</b> " + (v.admin ? '<span class="ccx-doc-i">' + ctrlcxEsc(r.f.medico) + "</span> " : "") + ctrlcxEsc(r.f.nombre)
      + ' <span class="ccx-dim">· ' + ctrlcxEsc(r.f.practica || "") + (r.texto ? " · <i>reprograma " + ctrlcxEsc(r.texto) + "</i>" : "") + "</span></div>";
  }).join(""), true, "Estaban para esa fecha y quedaron abajo de la lista (reprogramados) sin volver a aparecer en un día posterior.");
  if (conFecha.length) h += bloque("reprogramados que ya tienen fecha", conFecha.length, conFecha.map(function (r) {
    var n = r.nueva, ya = n.fecha < hoy;
    return '<div class="ccx-pf"><b>' + ctrlcxFecha(r.f.fecha) + " → " + ctrlcxFecha(n.fecha) + "</b> " + (v.admin ? '<span class="ccx-doc-i">' + ctrlcxEsc(r.f.medico) + "</span> " : "")
      + ctrlcxEsc(r.f.nombre) + ' <span class="ccx-dim">· ' + (ya ? "ya pasó" : "programado") + "</span></div>";
  }).join(""), false);
  if (v.admin) h += bloque("con datos incompletos", datos.length, datos.map(function (f) {
    var falta = [!f.dni ? "DNI" : "", !f.codigo ? "código" : "", !f.nun ? "NUN" : ""].filter(Boolean).join(", ");
    return fila(f, "falta " + falta);
  }).join(""), false, "Próximas cirugías sin DNI, código o NUN en la planilla.");
  return h + "</div>";
}

// ── Admin ───────────────────────────────────────────────────────────────
function renderControlCx() {
  if (typeof cerrarAdmSidenav === "function") cerrarAdmSidenav();
  if (typeof admDesactivarSidebar === "function") admDesactivarSidebar();
  var sb = document.getElementById("adm-sidenav-ctrlcx");
  if (sb) sb.className = "adm-sidenav-btn active";
  document.getElementById("adm-content").innerHTML = '<div id="ctrlcxAdmin" style="padding:4px 0 24px"></div>';
  ctrlcxMontar("ctrlcxAdmin", true);
}

// ── Estilos ─────────────────────────────────────────────────────────────
function ctrlcxEstilos() {
  if (document.getElementById("ctrlcxStyles")) return;
  var R = ":is(#ctrlcxAdmin,#ctrlcxPortal) ";
  var st = document.createElement("style");
  st.id = "ctrlcxStyles";
  st.textContent = [
    ".ccx-dim{color:var(--co-ink-dim)}",
    ".ccx-hd{display:flex;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap}",
    ".ccx-tit{flex:1;font-family:var(--font-display);font-size:1.15rem;font-weight:700;color:var(--co-ink)}",
    ".ccx-gen{font-size:.68rem}",
    ".ccx-btn{font:inherit;font-size:.72rem;font-weight:700;padding:5px 10px;border-radius:7px;border:1px solid var(--co-line);background:var(--co-card);color:var(--co-ink);cursor:pointer}",
    ".ccx-aviso{padding:14px;border-radius:10px;background:var(--co-warn-soft);color:var(--co-ink);font-size:.8rem;line-height:1.5}",
    ".ccx-vacio{padding:18px;text-align:center;color:var(--co-ink-dim);font-size:.8rem}",
    ".ccx-err{padding:10px 12px;border-radius:8px;background:var(--co-neg-soft);color:var(--co-neg);font-size:.78rem;margin-bottom:8px}",
    ".ccx-res{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px}",
    ".ccx-box{background:var(--co-card);border:1px solid var(--co-line);border-radius:10px;padding:9px 10px;cursor:pointer;display:flex;flex-direction:column;gap:2px;color:var(--co-ink)}",
    ".ccx-box b{font-family:var(--font-num);font-size:1.35rem;line-height:1}",
    ".ccx-box small{font-size:.66rem;font-weight:700;color:var(--co-ink-dim)}",
    ".ccx-box.on{box-shadow:0 0 0 2px var(--co-ink)}",
    ".ccx-box.off{opacity:.45}",
    ".ccx-dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px;vertical-align:-1px;flex-shrink:0}",
    ".ccx-nota{font-size:.68rem;margin:5px 0 8px}",
    ".ccx-chips{margin:6px 0 4px}",
    ".ccx-chip{display:inline-block;cursor:pointer;font-size:.7rem;font-weight:700;padding:4px 10px;border-radius:20px;border:1px solid var(--co-line);color:var(--co-ink-dim);margin:0 4px 4px 0;white-space:nowrap}",
    ".ccx-chip.on{background:#1f3a2e;border-color:#1f3a2e;color:#fff}",
    ".ccx-sec{margin-top:14px}",
    ".ccx-sec-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;font-weight:800;font-size:.82rem;text-transform:uppercase;letter-spacing:.05em;color:var(--co-ink);margin-bottom:6px}",
    ".ccx-seg{display:inline-flex;border:1px solid var(--co-line);border-radius:8px;overflow:hidden;text-transform:none;letter-spacing:0}",
    ".ccx-seg span{font-size:.7rem;font-weight:700;padding:4px 10px;cursor:pointer;color:var(--co-ink-dim)}",
    ".ccx-seg span.on{background:#1f3a2e;color:#fff}",
    ".ccx-pend{background:var(--co-card);border:1px solid var(--co-line);border-radius:10px;margin-bottom:6px;padding:0 12px;color:var(--co-ink)}",
    ".ccx-pend summary{cursor:pointer;padding:9px 0;font-size:.8rem}",
    ".ccx-pend summary b{font-family:var(--font-num);font-size:.95rem;margin-right:3px}",
    ".ccx-pf{font-size:.76rem;padding:5px 0;border-top:1px solid var(--co-line);display:flex;align-items:baseline;gap:4px;flex-wrap:wrap}",
    ".ccx-pf:last-child{margin-bottom:8px}",
    ".ccx-doc-i{font-size:.64rem;font-weight:800;color:#3f6b4a;text-transform:uppercase}",
    ".ccx-dia{background:var(--co-card);border:1px solid var(--co-line);border-radius:10px;margin-bottom:8px;padding:0 12px;color:var(--co-ink)}",
    ".ccx-dia.hoy{border-color:var(--co-gold);box-shadow:0 0 0 1px var(--co-gold)}",
    ".ccx-dia.pasado{opacity:.8}",
    ".ccx-dia>summary{cursor:pointer;padding:10px 0;font-size:.85rem;display:flex;align-items:center;gap:4px;flex-wrap:wrap}",
    ".ccx-mini{margin-left:auto;display:flex;gap:8px;font-size:.72rem;font-weight:800}",
    ".ccx-mini i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:3px}",
    ".ccx-tnota{font-size:.72rem;padding:6px 8px;border-radius:6px;background:var(--co-warn-soft);margin-bottom:6px}",
    ".ccx-fila{border-top:1px solid var(--co-line)}",
    ".ccx-fila>summary{display:flex;gap:10px;align-items:flex-start;padding:9px 0;cursor:pointer;list-style:none}",
    ".ccx-fila>summary::-webkit-details-marker{display:none}",
    ".ccx-est{flex-shrink:0;width:64px;text-align:center;font-size:.62rem;font-weight:800;color:#fff;padding:4px 2px;border-radius:6px;text-shadow:0 1px 1px rgba(0,0,0,.25)}",
    ".ccx-hora{width:84px;flex-shrink:0;font-family:var(--font-num);font-weight:800;font-size:.76rem}",
    ".ccx-hora small{display:block;font-size:.6rem;color:var(--co-ink-dim);font-weight:700}",
    ".ccx-doc{font-size:.64rem;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:#3f6b4a}",
    ".ccx-pac{font-weight:800;font-size:.84rem}",
    ".ccx-meta{font-size:.68rem;font-weight:600}",
    ".ccx-prac{font-size:.74rem;line-height:1.35}",
    ".ccx-bs{display:flex;gap:4px;flex-wrap:wrap;margin-top:4px}",
    ".ccx-b{font-size:.62rem;font-weight:800;padding:2px 7px;border-radius:10px;background:var(--co-accent-soft)}",
    ".ccx-b.ok{color:#1f7a3e}",
    ".ccx-b.warn{background:var(--co-warn-soft);color:var(--co-warn)}",
    ".ccx-notas{font-size:.7rem;margin-top:4px;padding:4px 7px;border-left:3px solid var(--co-gold);color:var(--co-ink-dim)}",
    ".ccx-det{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px;padding:0 0 10px 168px}",
    ".ccx-it{display:flex;flex-direction:column;font-size:.74rem}",
    ".ccx-it span{font-size:.6rem;text-transform:uppercase;letter-spacing:.05em;color:var(--co-ink-dim)}",
    ".ccx-it.full{grid-column:1/-1}",
    ".ccx-ley{display:flex;flex-direction:column;gap:3px;font-size:.68rem;margin-top:12px}"
  ].map(function (r) { return r.split("}").filter(Boolean).map(function (x) { return R + x + "}"; }).join(""); }).join("\n")
    + "\n@media (max-width:560px){" + R + ".ccx-det{padding-left:0}" + R + ".ccx-hora{width:62px}" + R + ".ccx-est{width:54px}}";
  document.head.appendChild(st);
}
