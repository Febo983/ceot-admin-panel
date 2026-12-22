// protocolo/app.js — App de los médicos: revisión del protocolo quirúrgico antes de cerrarlo.
// El médico saca foto de la pantalla con el protocolo recién cargado; la foto se lee en el
// teléfono (OCR, no se sube a ningún lado) y el motor compartido con el panel
// (js/protocolos-nun-motor.js) dice:
//   1. qué código NUN 6ª ed. corresponde a lo descripto (texto del NUN + órdenes parecidas
//      de la planilla de Cirugías), con alternativas para elegir;
//   2. qué Normas Primarias y Secundarias se suman (fecha y hora → horario; la edad casi
//      nunca está en el protocolo: sale de la orden o se carga a mano);
//   3. qué falta escribir o justificar para que no lo debiten.
// Si se vincula con la orden de la planilla, compara lo pedido con lo que corresponde.
// Ingreso: el mismo de Portal Profesionales (apellido + matrícula, Script de Liquidación).

var PA_LOGIN_URL = "https://script.google.com/macros/s/AKfycbyTQSTf6gQEXFZYgrI2MPnS8RcxKOy7M-C-UD4PZsNtqtse8iK_Jy46oK-yFAAJ8kt3yw/exec"; // = LIQUIDACION_ENDPOINT (js/datos.js)
var PA_MAIL_ADMIN = "traumatologiaccolon@gmail.com";   // casilla que lee el Buzón del panel
var PA_SESION_KEY = "ceot_pa_sesion";
var PA_HIST_KEY = "ceot_pa_historial";
var PA_HIST_MAX = 40;
// user del login → apellido como figura en la columna "Dr:" de la planilla (mismo listado que DOCTORES en js/datos.js)
var PA_DOCTORES = {
  delacolina: "De la Colina", bruni: "Bruni", corelich: "Corelich", deganutti: "Deganutti", fisser: "Fisser",
  guilera: "Guilera", labayen: "Labayen", mazzola: "Mazzola", trivellini: "Trivellini", leon: "Leon",
  perlasco: "Perlasco", soule: "Soule", garmendia: "Garmendia"
};

var pa = {
  sesion: null,      // { token, role, user }
  tab: "revisar",    // revisar | ordenes | historial
  fotos: [],         // [{ blob, url }]
  texto: "",         // texto leído (editable)
  rev: null,         // resultado de pnRevisar
  fila: null,        // orden de la planilla vinculada
  sinOrden: false,   // el médico dijo "no está en la planilla"
  leyendo: null,     // { i, n, pct } mientras corre el OCR
  editando: false,
  ts: null,          // id del análisis actual (historial)
  plan: null,        // { filas, ts } planilla completa
  modelo: null,      // modelo de codificación (NUN + órdenes de la planilla)
  codigo: "",        // código elegido a mano entre las sugerencias ("" = automático)
  edad: "",          // edad cargada a mano (el protocolo no la trae)
  planErr: "",
  planCargando: false,
  ordQ: "", ordDr: "",
  error: ""
};

// ══════ utilidades ══════════════════════════════════════════════
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return { "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]; }); }
function fFecha(iso) { return iso ? iso.split("-").reverse().join("/") : ""; }
function $(id) { return document.getElementById(id); }
function toast(t) {
  var d = document.createElement("div"); d.className = "toast"; d.textContent = t;
  document.body.appendChild(d); setTimeout(function(){ d.remove(); }, 2200);
}
function apellidoDr() {
  if (!pa.sesion) return "";
  if (pa.sesion.role === "admin") return pa.ordDr;
  return PA_DOCTORES[pa.sesion.user] || pa.sesion.user || "";
}
function nombreUsuario() {
  if (!pa.sesion) return "";
  if (pa.sesion.role === "admin") return "Administración";
  var a = PA_DOCTORES[pa.sesion.user] || pa.sesion.user;
  return "Dr/a. " + a;
}
async function copiar(t) {
  try { await navigator.clipboard.writeText(t); toast("Copiado"); }
  catch (e) { window.prompt("Copiá el texto:", t); }
}

// ══════ sesión ══════════════════════════════════════════════════
function sesionLeer() { try { var s = JSON.parse(localStorage.getItem(PA_SESION_KEY) || "null"); return s && s.token ? s : null; } catch (e) { return null; } }
function sesionGuardar(s) { try { localStorage.setItem(PA_SESION_KEY, JSON.stringify(s)); } catch (e) {} }
function sesionBorrar() { try { localStorage.removeItem(PA_SESION_KEY); } catch (e) {} }

async function login(ev) {
  ev.preventDefault();
  var user = $("lUser").value.trim().toLowerCase().replace(/\s+/g, "");
  var pass = $("lPass").value.trim();
  var btn = $("lBtn");
  if (!user || !pass) return;
  btn.disabled = true; btn.textContent = "Ingresando…"; pa.error = "";
  var resp = null;
  try {
    var r = await fetch(PA_LOGIN_URL + "?action=login&user=" + encodeURIComponent(user) + "&pass=" + encodeURIComponent(pass));
    resp = await r.json();
  } catch (e) { resp = { ok: false, red: true }; }
  if (!resp || !resp.ok || !resp.token) {
    pa.error = resp && resp.red ? "No hay conexión con el servidor. Probá de nuevo en un rato." : "Apellido o matrícula incorrectos.";
    render(); return;
  }
  pa.sesion = { token: resp.token, role: resp.role, user: resp.user || user };
  sesionGuardar(pa.sesion);
  render();
  cargarPlanilla();
}

// Valida en segundo plano que el token siga vivo. Solo cierra la sesión si el servidor
// lo rechaza explícitamente (sin conexión se sigue: la revisión funciona igual).
async function validarSesion() {
  if (!pa.sesion) return;
  try {
    var r = await fetch(PA_LOGIN_URL + "?action=whoami&token=" + encodeURIComponent(pa.sesion.token) + "&_ts=" + Date.now());
    var d = await r.json();
    if (d && d.error && /token|sesi[oó]n|autoriz|vencid|inv[aá]lid|login/i.test(String(d.error))) salir(true);
  } catch (e) { /* sin red: seguimos */ }
}
function salir(vencida) {
  sesionBorrar(); pa.sesion = null; pa.plan = null; nuevo(true);
  pa.error = vencida ? "La sesión venció: volvé a ingresar." : "";
  render();
}

// ══════ fotos + OCR ═════════════════════════════════════════════
function tomarFoto() { $("inCamara").click(); }
function elegirFotos() { $("inGaleria").click(); }
function agregarFotos(files) {
  Array.prototype.slice.call(files || []).forEach(function(f) {
    if (!/^image\//.test(f.type)) return;
    pa.fotos.push({ blob: f, url: URL.createObjectURL(f) });
  });
  render();
}
function quitarFoto(i) {
  var f = pa.fotos.splice(i, 1)[0];
  if (f) URL.revokeObjectURL(f.url);
  render();
}

async function leerFotos() {
  if (!pa.fotos.length) return;
  var textos = [];
  pa.leyendo = { i: 0, n: pa.fotos.length, pct: 0, estado: "Preparando el lector…" }; pa.error = "";
  render();
  window.pnOcrProgreso = function(estado, p) {
    if (!pa.leyendo) return;
    pa.leyendo.estado = /recognizing/.test(estado) ? "Leyendo foto " + (pa.leyendo.i + 1) + " de " + pa.leyendo.n + "…"
      : /load|initializ|download/.test(estado) ? "Preparando el lector (la primera vez tarda un poco más)…" : pa.leyendo.estado;
    pa.leyendo.pct = /recognizing/.test(estado) ? p : 0;
    pintarProgreso();
  };
  try {
    for (var i = 0; i < pa.fotos.length; i++) {
      pa.leyendo.i = i; pintarProgreso();
      textos.push(await pnOcrTexto(pa.fotos[i].blob, { maxW: 2200, contraste: true }));
    }
    pa.leyendo = null;
    var t = textos.join("\n");
    if (t.replace(/\s/g, "").length < 40) {
      pa.error = "No se pudo leer texto en la foto. Acercate a la pantalla, que el texto ocupe toda la foto, sin reflejos ni movimiento.";
      render(); return;
    }
    pa.texto = t; pa.ts = Date.now(); pa.sinOrden = false;
    analizar();
  } catch (e) {
    pa.leyendo = null;
    pa.error = "No se pudo leer la foto: " + (e && e.message || e) + ". Revisá la conexión (la primera vez se descarga el lector de texto).";
    render();
  }
}
function pintarProgreso() {
  var b = $("progBar"), t = $("progTxt");
  if (!pa.leyendo || !b) return;
  var total = (pa.leyendo.i + pa.leyendo.pct) / pa.leyendo.n;
  b.style.width = Math.round(total * 100) + "%";
  t.textContent = pa.leyendo.estado;
}

// ══════ análisis ════════════════════════════════════════════════
function filasMias() {
  if (!pa.plan) return [];
  var ap = apellidoDr();
  return ap ? pnFilasDelDr(pa.plan.filas, ap) : pa.plan.filas;
}
function analizar(sinScroll) {
  if (!pa.texto) return;
  var base = pnParsear(pa.texto).datos;
  // Vinculación automática con la orden si hay una sola candidata clara
  if (!pa.fila && !pa.sinOrden && pa.plan) {
    var sug = pnSugerirFilas(pa.texto, base, filasMias());
    if (sug.length && sug[0].score >= 80 && (!sug[1] || sug[1].score < sug[0].score - 20)) pa.fila = sug[0].fila;
  }
  pa.rev = pnRevisar(pa.texto, { fila: pa.fila, modelo: pa.modelo, codigo: pa.codigo || null, edad: pa.edad });
  guardarHist();
  render();
  if (!sinScroll) window.scrollTo(0, 0);
}
function vincular(idx) {
  pa.fila = (pa.plan && pa.plan.filas || []).filter(function(r){ return r.idx === idx; })[0] || null;
  pa.sinOrden = false;
  if (pa.texto) analizar(); else { pa.tab = "revisar"; render(); window.scrollTo(0, 0); }
}
function desvincular() { pa.fila = null; pa.sinOrden = true; if (pa.texto) analizar(); else render(); }
function nuevo(silencioso) {
  pa.fotos.forEach(function(f){ URL.revokeObjectURL(f.url); });
  pa.fotos = []; pa.texto = ""; pa.rev = null; pa.fila = null; pa.sinOrden = false; pa.editando = false; pa.ts = null; pa.error = "";
  pa.codigo = ""; pa.edad = "";
  if (!silencioso) { render(); window.scrollTo(0, 0); }
}
function editarTexto() { pa.editando = true; render(); }
function guardarTexto() {
  var t = $("txtEdit").value;
  pa.editando = false;
  if (t.trim()) { pa.texto = t; if (!pa.ts) pa.ts = Date.now(); analizar(); } else render();
}

// ══════ planilla de Cirugías ════════════════════════════════════
function cargarPlanilla(forzar) {
  if (!pa.sesion || pa.planCargando || (pa.plan && !forzar)) return;
  pa.planCargando = true; pa.planErr = "";
  render();
  pnCargarPlanilla(function(x, err) {
    pa.planCargando = false;
    if (!x) { pa.planErr = err || "No se pudo leer la planilla de Cirugías."; render(); return; }
    pa.plan = x;
    try { pa.modelo = pnModeloCodigos(pnEjemplosDePlanilla(x.filas)); } catch (e) { pa.modelo = null; }
    if (pa.texto && !pa.fila && !pa.sinOrden) analizar(); else render();
  });
}

// ══════ historial (en el teléfono) ══════════════════════════════
function hist() { try { return JSON.parse(localStorage.getItem(PA_HIST_KEY) || "[]"); } catch (e) { return []; } }
function guardarHist() {
  if (!pa.rev || !pa.ts) return;
  var d = pa.rev.datos, h = hist().filter(function(x){ return x.ts !== pa.ts; });
  h.unshift({ ts: pa.ts, paciente: d.paciente || (pa.fila && pa.fila.paciente) || "", fecha: d.fecha || "", codigos: d.codigos || [],
    cuenta: pa.rev.cuenta, total: pa.rev.totalPct, texto: pa.texto.slice(0, 15000), filaIdx: pa.fila ? pa.fila.idx : null,
    codigo: pa.codigo, edad: pa.edad, cod: pa.rev.res.codigo ? pa.rev.res.codigo.codigo : "" });
  try { localStorage.setItem(PA_HIST_KEY, JSON.stringify(h.slice(0, PA_HIST_MAX))); } catch (e) {}
}
function abrirHist(ts) {
  var x = hist().filter(function(y){ return y.ts === ts; })[0]; if (!x) return;
  nuevo(true);
  pa.texto = x.texto; pa.ts = x.ts; pa.tab = "revisar"; pa.codigo = x.codigo || ""; pa.edad = x.edad || "";
  if (x.filaIdx != null && pa.plan) pa.fila = pa.plan.filas.filter(function(r){ return r.idx === x.filaIdx; })[0] || null;
  if (x.filaIdx == null) pa.sinOrden = true;
  analizar();
}
function borrarHist(ts) {
  if (!confirm("¿Borrar esta revisión del teléfono?")) return;
  localStorage.setItem(PA_HIST_KEY, JSON.stringify(hist().filter(function(x){ return x.ts !== ts; })));
  render();
}

// ══════ enviar a administración ═════════════════════════════════
var PA_ORIGEN = { elegido: "elegido a mano", protocolo: "escrito en el protocolo", orden: "el de la orden", sugerido: "sugerido por la descripción" };
function resumenTexto(conProtocolo) {
  var r = pa.rev, d = r.datos, L = [];
  L.push("Revisión de protocolo — " + nombreUsuario());
  L.push("Paciente: " + (d.paciente || (pa.fila && pa.fila.paciente) || "—") + " · Fecha cx: " + (fFecha(d.fecha) || "—") + " · Código: " + ((d.codigos || []).join(", ") || "—"));
  if (pa.fila) L.push("Orden (planilla, fila " + pa.fila.idx + "): " + pa.fila.nunTxt + (pa.fila.pedidoPct ? " — pide +" + pa.fila.pedidoPct + "%" : ""));
  var cu = r.res.codigo;
  L.push("Codificación: " + (cu ? cu.codigo + " (C" + cu.complejidad + ") " + cu.texto : "sin código") + " — " + (PA_ORIGEN[r.codigoOrigen] || ""));
  L.push("Normas: " + (r.res.items.filter(function(x){ return x.aplica && !x.excluida; }).map(function(x){ return x.norma + " " + x.titulo + " +" + x.pct + "%"; }).join(" · ") || "ninguna") + " → +" + r.totalPct + "% sobre el código.");

  if (conProtocolo) {
    L.push("");
    L.push("--- Texto del protocolo (en el panel: Protocolos NUN → Pegar texto) ---");
    L.push(pa.texto.length > 5000 ? pa.texto.slice(0, 5000) + "\n[…recortado]" : pa.texto);
  }
  return L.join("\n");
}
function asunto() {
  var d = pa.rev.datos;
  return "[Protocolo NUN] " + nombreUsuario() + " — " + (d.paciente || (pa.fila && pa.fila.paciente) || "paciente") + (d.fecha ? " — " + fFecha(d.fecha) : "");
}
function enviarMail() {
  location.href = "mailto:" + PA_MAIL_ADMIN + "?subject=" + encodeURIComponent(asunto()) + "&body=" + encodeURIComponent(resumenTexto(true));
}
async function compartir() {
  var t = resumenTexto(true);
  if (navigator.share) { try { await navigator.share({ title: asunto(), text: t }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
  copiar(t);
}

// ══════ render ══════════════════════════════════════════════════
function render() {
  var app = $("app");
  if (!pa.sesion) { app.innerHTML = htmlLogin(); var u = $("lUser"); if (u) u.focus(); return; }
  var h = '<header class="hdr"><div class="seal">CEOT</div><div><div class="t">Revisión de protocolo</div><div class="s">' + esc(nombreUsuario()) + '</div></div>'
    + '<button class="x" onclick="if(confirm(\'¿Cerrar sesión en este teléfono?\'))salir()">Salir</button></header><main>';
  if (pa.tab === "revisar") h += htmlRevisar();
  else if (pa.tab === "ordenes") h += htmlOrdenes();
  else h += htmlHist();
  h += '<div class="pie">CEOT · Clínica Colón · Las fotos se leen en este teléfono y no se suben a ningún lado.</div></main>';
  h += '<nav class="tabs">'
    + tabBtn("revisar", "📷", "Revisar") + tabBtn("ordenes", "📋", pa.sesion.role === "admin" ? "Órdenes" : "Mis cirugías") + tabBtn("historial", "🗂", "Historial")
    + '</nav>';
  app.innerHTML = h;
  pintarProgreso();
}
function tabBtn(t, i, txt) { return '<button class="' + (pa.tab === t ? "on" : "") + '" onclick="pa.tab=\'' + t + '\';render();window.scrollTo(0,0)"><span class="i">' + i + '</span>' + txt + '</button>'; }

function htmlLogin() {
  return '<main><div class="login"><div class="brand"><div class="seal">CEOT</div><div class="t">Revisión de protocolo</div>'
    + '<div class="dim small">Sacale una foto al protocolo y te digo qué código NUN corresponde y qué normas suman.</div></div>'
    + '<form class="card" onsubmit="login(event)">'
    + '<label for="lUser">Apellido</label><input type="text" id="lUser" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Tu apellido">'
    + '<label for="lPass">Matrícula</label><input type="password" id="lPass" inputmode="numeric" autocomplete="current-password" placeholder="Número de matrícula">'
    + '<button class="btn pri big" id="lBtn" style="margin-top:14px">Ingresar</button>'
    + (pa.error ? '<div class="err">' + esc(pa.error) + '</div>' : '')
    + '<div class="tiny dim" style="margin-top:10px">Es el mismo ingreso del Portal Profesionales. La sesión queda guardada en este teléfono.</div>'
    + '</form></div></main>';
}

function htmlOrdenVinculada() {
  if (pa.fila) {
    var r = pa.fila;
    return '<div class="vinc"><div class="tiny dim" style="font-weight:700;text-transform:uppercase;letter-spacing:.4px">Orden vinculada (planilla de Cirugías)</div>'
      + '<div style="font-weight:700">' + esc(r.paciente) + '</div>'
      + '<div class="small dim">' + esc(fFecha(r.fecha) || r.fechaTxt) + ' · ' + esc(r.nunTxt || "sin código") + (r.lado ? ' · ' + esc(r.lado) : '') + '</div>'
      + '<button class="btn sm" style="margin-top:6px" onclick="desvincular()">No es esta orden</button></div>';
  }
  if (!pa.rev) return "";
  if (pa.planCargando) return "";
  if (pa.planErr || !pa.plan || pa.sinOrden) return "";
  var sug = pnSugerirFilas(pa.texto, pa.rev.datos, filasMias());
  var h = '<div class="vinc"><div style="font-weight:700;margin-bottom:4px">¿De qué orden es este protocolo?</div>'
    + '<div class="tiny dim" style="margin-bottom:6px">Vinculándola comparo lo que pide la orden con lo que dice el protocolo.</div>';
  sug.forEach(function(s) {
    var r = s.fila;
    h += '<div class="orden"><div class="op">' + esc(r.paciente) + '</div><div class="om">' + esc(fFecha(r.fecha) || r.fechaTxt) + ' · ' + esc(r.nunTxt || "sin código") + ' · coincide ' + esc(s.por.join(" + ")) + '</div>'
      + '<button class="btn sm pri" style="margin-top:6px" onclick="vincular(' + r.idx + ')">Es esta</button></div>';
  });
  if (!sug.length) return "";
  h += '<div class="row" style="margin-top:6px"><button class="btn sm" onclick="pa.tab=\'ordenes\';render();window.scrollTo(0,0)">Buscar en mis cirugías</button><button class="btn sm" onclick="desvincular()">No tiene orden</button></div></div>';
  return h;
}

function htmlRevisar() {
  var h = "";
  if (pa.editando) {
    return '<div class="card"><h2>Texto leído</h2><div class="small dim" style="margin-bottom:6px">Corregí lo que se haya leído mal (fechas, horas, códigos) y tocá “Volver a revisar”.</div>'
      + '<textarea id="txtEdit">' + esc(pa.texto) + '</textarea>'
      + '<div class="row" style="margin-top:8px"><button class="btn" onclick="pa.editando=false;render()">Cancelar</button><button class="btn pri" onclick="guardarTexto()">Volver a revisar</button></div></div>';
  }
  if (pa.leyendo) {
    return '<div class="card"><h2>Leyendo el protocolo…</h2><div class="small dim" id="progTxt">' + esc(pa.leyendo.estado) + '</div>'
      + '<div class="prog"><div id="progBar"></div></div><div class="tiny dim" style="margin-top:8px">La lectura se hace en el teléfono: no se manda la foto a ningún lado.</div></div>';
  }
  if (pa.rev) return htmlResultado();

  // Pantalla de captura
  if (pa.fila) h += '<div class="card">' + htmlOrdenVinculada() + '</div>';
  h += '<div class="card"><h2>Foto del protocolo</h2>';
  if (!pa.fotos.length) {
    h += '<div class="small dim">Con el protocolo cargado en la PC, sacale una foto a la pantalla.</div>'
      + '<ul class="tips"><li>Que el texto ocupe toda la foto (acercate).</li><li>Derecho, sin reflejos ni movimiento.</li><li>Si no entra en una, sacá varias (una por parte).</li></ul>'
      + '<div style="margin-top:12px"><button class="btn pri big" onclick="tomarFoto()">📷 Sacar foto</button></div>'
      + '<div style="margin-top:8px"><button class="btn big" onclick="elegirFotos()">🖼 Elegir de la galería</button></div>';
  } else {
    h += '<div class="fotos">' + pa.fotos.map(function(f, i) {
      return '<div class="foto"><img src="' + f.url + '" alt="Foto ' + (i + 1) + '"><span class="n">' + (i + 1) + '</span><button onclick="quitarFoto(' + i + ')" aria-label="Quitar foto">✕</button></div>';
    }).join("") + '</div>'
      + '<div class="row"><button class="btn" onclick="tomarFoto()">＋ Otra foto</button><button class="btn" onclick="elegirFotos()">🖼 Galería</button></div>'
      + '<div style="margin-top:10px"><button class="btn pri big" onclick="leerFotos()">Revisar protocolo</button></div>';
  }
  if (pa.error) h += '<div class="err">' + esc(pa.error) + '</div>';
  h += '</div>';
  return h;
}

function elegirCodigo(c) { pa.codigo = c; analizar(true); }
function setEdad(v) { pa.edad = String(v || "").replace(/\D/g, "").slice(0, 3); analizar(true); }

function htmlResultado() {
  var r = pa.rev, d = r.datos, res = r.res, cu = res.codigo;
  var h = "";
  var vecinosTxt = function(n) { return n ? 'usado en ' + n + ' orden' + (n > 1 ? 'es' : '') + ' parecida' + (n > 1 ? 's' : '') : ''; };

  // ── 1. Codificación: UN código. Las otras opciones quedan plegadas, por si el médico quiere cambiarlo.
  h += '<div class="card"><h2>Codificación NUN 6ª ed.</h2>';
  if (cu) {
    var s0 = (r.sugeridos || []).filter(function(x){ return x.codigo === cu.codigo; })[0];
    h += '<div class="cod"><div class="cc num">' + esc(cu.codigo) + '</div><div class="cx">C' + esc(cu.complejidad) + ' · ' + esc(NUN_REGIONES[cu.codigo.slice(0, 2)] || "") + '</div></div>'
      + '<div class="small" style="margin-top:4px">' + esc(cu.texto) + '</div>'
      + '<div class="tiny dim" style="margin-top:4px">' + esc(PA_ORIGEN[r.codigoOrigen] || "") + (s0 && s0.vecinos ? ' · ' + vecinosTxt(s0.vecinos) : '')
      + (pa.codigo ? ' · <a href="#" onclick="elegirCodigo(\'\');return false">volver al sugerido</a>' : '') + '</div>';
    var alt = (r.sugeridos || []).filter(function(x){ return x.codigo !== cu.codigo; }).slice(0, 3);
    if (r.escritos.length && r.escritos[0] !== cu.codigo && !alt.some(function(x){ return x.codigo === r.escritos[0]; }) && NUN_INDEX[r.escritos[0]]) {
      var e0 = NUN_INDEX[r.escritos[0]]; alt.unshift({ codigo: e0.codigo, complejidad: e0.complejidad, texto: e0.texto, region: e0.codigo.slice(0, 2), escrito: true });
    }
    if (alt.length) {
      h += '<details style="margin-top:10px"><summary class="tiny" style="cursor:pointer;color:var(--ink-dim)">¿No es este código? Elegir otro</summary>';
      alt.forEach(function(x) {
        var np1 = x.region === cu.codigo.slice(0, 2) && x.complejidad > cu.complejidad;
        h += '<div class="alt"><div style="flex:1"><b class="num">' + esc(x.codigo) + '</b> <span class="tiny dim">C' + esc(x.complejidad) + (x.escrito ? ' · escrito en el protocolo' : '') + (x.vecinos ? ' · ' + vecinosTxt(x.vecinos) : '') + '</span>'
          + '<div class="tiny">' + esc(x.texto) + '</div>'
          + (np1 ? '<div class="tiny" style="color:#8a5f17;margin-top:2px">Si además se hizo esto por la misma vía, se factura el de mayor complejidad (NP 1b).</div>' : '') + '</div>'
          + '<button class="btn sm" onclick="elegirCodigo(\'' + x.codigo + '\')">Usar</button></div>';
      });
      h += '</details>';
    }
  } else h += '<div class="small dim">No pude deducir el código con el texto leído. <a href="#" onclick="editarTexto();return false">Ver el texto</a>.</div>';
  h += '</div>';

  // ── 2. Normas: solo las que se cumplen
  var si = res.items.filter(function(x){ return x.aplica && !x.excluida; });
  var det = function(x) {
    if (x.clave === "horario") return res.horario.motivo + (d.fecha ? ' · ' + fFecha(d.fecha) : '');
    if (x.clave === "edad") return d.edad + " años" + (r.deLaOrden.edad ? " (de la orden)" : "");
    var e = r.evid && ({ reint: "reintervencion", injerto: "injerto", doblevia: "dobleVia", emergencia: "emergencia", radio: "radioscopia" })[x.clave];
    return e && r.evid[e] ? "“" + r.evid[e] + "”" : "";
  };
  h += '<div class="card"><h2>Normas que se cumplen</h2>';
  if (si.length) {
    h += '<table class="nor"><tbody>' + si.map(function(x) {
      return '<tr class="si"><td class="nn">' + esc(x.norma) + '</td><td><div class="nt">' + esc(x.titulo) + '</div><div class="tiny dim">' + esc(det(x)) + '</div></td><td class="np num">+' + x.pct + '%</td></tr>';
    }).join("") + '<tr class="tot"><td colspan="2">Recargo sobre el código</td><td class="np num">+' + r.totalPct + '%</td></tr></tbody></table>';
  } else h += '<div class="small dim">Ninguna norma adicional con lo que dice el protocolo.</div>';
  if (res.ayudantes.esperados) h += '<div class="small" style="margin-top:8px"><b>Ayudantes:</b> C' + res.complejidad + ' → ' + res.ayudantes.esperados + ' ayudante' + (res.ayudantes.esperados > 1 ? 's' : '') + ' (20% del cirujano c/u)' + (res.ayudantes.cantidad ? '; en el protocolo figura' + (res.ayudantes.cantidad > 1 ? 'n ' : ' ') + res.ayudantes.cantidad : '') + '.</div>';
  // La edad casi nunca está en el protocolo: campo opcional para sumar la edad extrema
  h += '<div class="edad" style="margin-top:8px"><span class="tiny dim">Edad (opcional)</span><input id="inEdad" type="text" inputmode="numeric" maxlength="3" value="' + esc(pa.edad !== "" ? pa.edad : (d.edad != null ? d.edad : "")) + '" placeholder="—" onchange="setEdad(this.value)"><span class="tiny dim">años</span></div>';
  if (r.cruce && r.fila.pedidoPct != null) {
    var dif = r.totalPct - r.fila.pedidoPct;
    h += '<div class="' + (dif === 0 ? 'okbox' : 'aviso') + '" style="margin-top:8px">La orden pide <b class="num">' + esc(r.fila.nunTxt || "") + '</b> → +' + r.fila.pedidoPct + '%. '
      + (dif === 0 ? 'Coincide.' : dif > 0 ? 'Corresponde ' + dif + '% más.' : 'Pide ' + (-dif) + '% más de lo que dice el protocolo.') + '</div>';
  }
  h += '</div>';

  var ov = htmlOrdenVinculada();
  if (ov) h += '<div class="card">' + ov + '</div>';

  // ── 3. Lo leído (solo lo que se encontró)
  var dato = function(lbl, v) { return v ? '<div><b>' + lbl + '</b>' + esc(v) + '</div>' : ''; };
  var ladoTxt = { der: "Derecho", izq: "Izquierdo", bilateral: "Bilateral", ambos: "Der. e izq." }[r.lado] || "";
  h += '<div class="card"><h2>Lo que leí</h2><div class="datos">'
    + dato("Paciente", d.paciente) + dato("Fecha", d.fecha ? fFecha(d.fecha) + (r.deLaOrden.fecha ? " (de la orden)" : "") : "")
    + dato("Inicio / fin", d.horaInicio ? d.horaInicio + (d.horaFin ? " – " + d.horaFin : "") : "") + dato("Lado", ladoTxt)
    + dato("Diagnóstico", d.diagnostico) + dato("Procedimiento", d.operacion)
    + '</div><div class="tiny dim" style="margin-top:8px">¿Algo mal leído? <a href="#" onclick="editarTexto();return false">Corregí el texto</a> y lo reviso de nuevo.</div></div>';

  h += '<div class="card"><button class="btn pri big" onclick="nuevo()">📷 Otro protocolo</button>'
    + '<div class="row" style="margin-top:8px"><button class="btn" onclick="enviarMail()">✉ Enviar a administración</button><button class="btn" onclick="compartir()">↗ Compartir (WhatsApp…)</button></div>'
    + '<div class="tiny dim" style="margin-top:10px">Codificación sugerida automáticamente: ante la duda, consultá con administración.</div></div>';
  return h;
}

function htmlOrdenes() {
  var esAdmin = pa.sesion.role === "admin";
  var h = '<div class="card"><h2>' + (esAdmin ? "Órdenes de cirugía" : "Mis cirugías") + '</h2>'
    + '<div class="small dim">De la planilla de Cirugías (generador de órdenes). Elegí una para revisar su protocolo contra lo que pide la orden.</div>';
  if (esAdmin) {
    h += '<label for="oDr">Profesional</label><select id="oDr" onchange="pa.ordDr=this.value;render()"><option value="">Todos</option>'
      + Object.keys(PA_DOCTORES).map(function(k){ var a = PA_DOCTORES[k]; return '<option' + (pa.ordDr === a ? " selected" : "") + '>' + esc(a) + '</option>'; }).join("") + '</select>';
  }
  h += '<label for="oQ">Buscar paciente</label><input type="search" id="oQ" value="' + esc(pa.ordQ) + '" placeholder="Apellido, DNI o código" oninput="pa.ordQ=this.value;pintarOrdenes()">'
    + '</div><div id="ordLista">' + htmlListaOrdenes() + '</div>';
  return h;
}
function pintarOrdenes() { var l = $("ordLista"); if (l) l.innerHTML = htmlListaOrdenes(); }
var PA_ESTADO = { ok: ["c-ok", "✓ OK"], nota: ["c-nota", "Revisar"], falta: ["c-falta", "Falta %"], exceso: ["c-exceso", "Pide de más"] };
function htmlListaOrdenes() {
  if (pa.planCargando) return '<div class="card dim">Leyendo la planilla de Cirugías…</div>';
  if (pa.planErr) return '<div class="card"><div class="err">' + esc(pa.planErr) + '</div><button class="btn" style="margin-top:8px" onclick="cargarPlanilla(true)">Reintentar</button></div>';
  if (!pa.plan) { setTimeout(function(){ cargarPlanilla(); }, 0); return '<div class="card dim">Leyendo la planilla de Cirugías…</div>'; }
  var q = pnNorm(pa.ordQ).trim();
  var filas = filasMias().filter(function(r) {
    return !q || pnNorm([r.paciente, r.dni, r.nunTxt, r.dx].join(" ")).indexOf(q) >= 0;
  }).slice(0, q ? 60 : 40);
  if (!filas.length) return '<div class="card dim">' + (q ? "No hay órdenes que coincidan." : "No hay órdenes a tu nombre en la planilla.") + '</div>';
  return filas.map(function(r) {
    var e = r.ev || {}, st = PA_ESTADO[e.estado] || ["c-nota", "—"];
    var sel = pa.fila && pa.fila.idx === r.idx;
    return '<div class="orden"' + (sel ? ' style="border-color:var(--ink)"' : '') + '><div style="display:flex;gap:8px;align-items:baseline"><div class="op" style="flex:1">' + esc(r.paciente) + '</div><span class="chip ' + st[0] + '">' + st[1] + '</span></div>'
      + '<div class="om">' + esc(fFecha(r.fecha) || r.fechaTxt || "sin fecha") + (r.entidad ? ' · ' + esc(r.entidad) : '') + (pa.sesion.role === "admin" ? ' · ' + esc(r.dr) : '') + '</div>'
      + '<div class="om num">' + esc(r.nunTxt || "sin código") + (e.esperado != null ? ' → corresponde +' + e.esperado + '%' : '') + '</div>'
      + (e.notas && e.notas.length ? '<ul>' + e.notas.map(function(n){ return '<li>' + esc(n) + '</li>'; }).join("") + '</ul>' : '')
      + '<button class="btn sm ' + (sel ? "" : "pri") + '" style="margin-top:8px" onclick="vincular(' + r.idx + ')">' + (sel ? "Vinculada ✓" : (pa.texto ? "Vincular al protocolo" : "Revisar su protocolo")) + '</button></div>';
  }).join("");
}

function htmlHist() {
  var h = hist();
  var out = '<div class="card"><h2>Historial</h2><div class="small dim">Las últimas ' + PA_HIST_MAX + ' revisiones quedan guardadas solo en este teléfono.</div></div>';
  if (!h.length) return out + '<div class="card dim">Todavía no revisaste ningún protocolo.</div>';
  return out + h.map(function(x) {
    return '<div class="orden"><div style="display:flex;gap:8px;align-items:baseline"><div class="op" style="flex:1">' + esc(x.paciente || "Sin nombre") + '</div><span class="chip c-ok num">' + esc(x.cod || (x.codigos || [])[0] || "—") + ' +' + x.total + '%</span></div>'
      + '<div class="om">' + esc(fFecha(x.fecha) || "sin fecha") + ' · revisado ' + new Date(x.ts).toLocaleDateString("es-AR") + '</div>'
      + '<div class="row" style="margin-top:6px"><button class="btn sm pri" onclick="abrirHist(' + x.ts + ')">Abrir</button><button class="btn sm" onclick="borrarHist(' + x.ts + ')">Borrar</button></div></div>';
  }).join("");
}

// ══════ arranque ════════════════════════════════════════════════
$("inCamara").addEventListener("change", function(){ agregarFotos(this.files); this.value = ""; });
$("inGaleria").addEventListener("change", function(){ agregarFotos(this.files); this.value = ""; });
pa.sesion = sesionLeer();
render();
if (pa.sesion) { validarSesion(); cargarPlanilla(); }
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(function(){});
