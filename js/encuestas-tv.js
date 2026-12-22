// ══════ ENCUESTAS EN VIVO (modo TV) ══════
// Pedido de Marcelo, 15/12/2026: los comentarios que dejan los pacientes en las
// encuestas de secretarias, "como un TV en vivo". Pantalla completa oscura
// (tema "papel quemado" de DESIGN.md) que pasa diapositivas grandes, una por
// vez: comentarios, un resumen y las opiniones por mes (ver más abajo).
// Cuando entra una respuesta nueva aparece un aviso (rojo si la nota es <= 3).
// "Sala de espera" muestra solo comentarios de 4-5 estrellas y apaga las
// alertas, por si el monitor lo ven pacientes.
// Lee la misma planilla que Premios (gviz JSONP), con la columna B (canal)
// además, y se refresca sola cada 2 minutos. La usa también encuestas/index.html.

var ENC_TV_SHEET = "19ITME1mzL2eIYX4YIudIGwP7yeGBDP93XM6Y2gfperw";
var ENC_TV_CACHE = "ceot_enc_tv_cache";
var ENC_TV_PREFS = "ceot_enc_tv_prefs";
var ENC_TV_REFRESH_MS = 120000;
var ENC_TV_ROTA_MS = 12000;
// Color por secretaria: fijo por persona (nunca por ranking). Paleta categórica
// validada sobre la tarjeta oscura #26221a (CVD y contraste OK).
var ENC_TV_SECS = ["Julieta", "Paula", "Elizabeth", "Laura", "Daniela", "Josefina"];
var ENC_TV_COL = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23"];
var ENC_TV_GRIS = "#8f8873";

var encTv = null; // estado mientras la pantalla está abierta

function encTvEsc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function encTvNorm(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}
function encTvColor(sec) {
  var i = ENC_TV_SECS.indexOf(sec);
  return i === -1 ? ENC_TV_GRIS : ENC_TV_COL[i];
}
// La página aparte de la TV (encuestas/) guarda sus preferencias por separado
// y arranca en "Sala de espera" (pedido de Marcelo, 15/12/2026: "activá sala de
// espera por defecto en la TV"). Dentro del panel sigue apagada por defecto.
function encTvPrefsKey() { return ENC_TV_PREFS + (window.ENC_TV_APARTE ? "_tv" : ""); }
function encTvPrefs() {
  var p;
  try { p = JSON.parse(localStorage.getItem(encTvPrefsKey()) || "{}") || {}; } catch (e) { p = {}; }
  if (window.ENC_TV_APARTE && p.sala === undefined) p.sala = true;
  return p;
}
function encTvPrefsSet(k, v) {
  var p = encTvPrefs(); p[k] = v;
  try { localStorage.setItem(encTvPrefsKey(), JSON.stringify(p)); } catch (e) {}
}
var ENC_TV_MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
function encTvYmLabel(ym) { return ENC_TV_MESES[parseInt(ym.slice(5), 10) - 1] + " " + ym.slice(2, 4); }
function encTvPad(n) { return String(n).padStart(2, "0"); }
function encTvEstrellas(n) {
  n = Math.max(0, Math.min(5, Math.round(n)));
  return "★★★★★".slice(0, n) + '<span style="opacity:.22">' + "★★★★★".slice(0, 5 - n) + "</span>";
}

// "No", "Ninguna", "-"… no son comentarios.
var ENC_TV_VACIOS = /^(no+|ninguna?o?|ningina|ningun[ao]?|nada|no gracias|ninguna gracias|sin observacion(es)?|no tengo|n\/?a|-+|\.+|ok|no,? gracias|ninguna observacion)$/;
function encTvComentarioUtil(obs) {
  var t = encTvNorm(obs).replace(/[!¡.,;:]+$/g, "").trim();
  return t.length >= 4 && !ENC_TV_VACIOS.test(t);
}

/* ---------- datos ---------- */
function encTvCargar(onDone) {
  var cb = "_encTvCb" + Date.now();
  var sc = document.createElement("script");
  var timer = null;
  var limpiar = function () { clearTimeout(timer); window[cb] = function () {}; if (sc.parentNode) sc.remove(); };
  var fallo = function (msg) { limpiar(); onDone(null, msg); };
  timer = setTimeout(function () { fallo("la planilla no respondió"); }, 20000);
  window[cb] = function (resp) {
    limpiar();
    try {
      if (!resp || resp.status === "error" || !resp.table) throw new Error("respuesta inválida");
      var filas = [];
      resp.table.rows.forEach(function (r) {
        var c = r.c || [];
        var m = /Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+),(\d+))?/.exec(String((c[0] && c[0].v) || ""));
        var nota = c[3] && c[3].v;
        if (!m || nota == null || isNaN(nota)) return;
        var d = new Date(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
        var secTxt = String((c[2] && c[2].v) || "").trim();
        var sec = secTxt.split(/[\s(]/)[0];
        sec = sec ? sec.charAt(0).toUpperCase() + sec.slice(1).toLowerCase() : "Sin identificar";
        filas.push({
          ts: d.getTime(),
          ym: d.getFullYear() + "-" + encTvPad(d.getMonth() + 1),
          dia: d.getFullYear() + "-" + encTvPad(d.getMonth() + 1) + "-" + encTvPad(d.getDate()),
          fecha: encTvPad(d.getDate()) + "/" + encTvPad(d.getMonth() + 1) + "/" + d.getFullYear(),
          hora: encTvPad(d.getHours()) + ":" + encTvPad(d.getMinutes()),
          canal: String((c[1] && c[1].v) || "").trim() || "Sin dato",
          sec: sec,
          nota: Number(nota),
          obs: String((c[4] && c[4].v) || "").trim()
        });
      });
      filas.sort(function (a, b) { return a.ts - b.ts; });
      try { localStorage.setItem(ENC_TV_CACHE, JSON.stringify({ filas: filas, at: Date.now() })); } catch (e) {}
      onDone(filas, "");
    } catch (e) { onDone(null, "no se pudo leer la planilla"); }
  };
  sc.onerror = function () { fallo("no se pudo leer la planilla"); };
  sc.src = "https://docs.google.com/spreadsheets/d/" + ENC_TV_SHEET + "/gviz/tq?tqx=responseHandler:" + cb
    + "&tq=" + encodeURIComponent("select A,B,C,D,E");
  document.head.appendChild(sc);
}

function encTvKey(f) { return f.ts + "|" + f.sec + "|" + f.nota + "|" + f.obs; }

function encTvRefrescar() {
  if (!encTv) return;
  encTv.cargando = true;
  encTvPintarEstado();
  encTvCargar(function (filas, err) {
    if (!encTv) return;
    encTv.cargando = false;
    if (!filas) { encTv.error = err; encTvPintarEstado(); return; }
    encTv.error = "";
    var nuevas = [];
    if (encTv.vistas) filas.forEach(function (f) { if (!encTv.vistas[encTvKey(f)]) nuevas.push(f); });
    encTv.vistas = {};
    filas.forEach(function (f) { encTv.vistas[encTvKey(f)] = 1; });
    encTv.filas = filas;
    encTv.actualizado = new Date();
    encTvPintarTodo();
    if (nuevas.length) encTvUltimoMomento(nuevas);
  });
}

/* ---------- cálculo ---------- */
function encTvSemestre() {
  var h = new Date(), y = h.getFullYear(), m = h.getMonth() + 1;
  var desde = m <= 6 ? 1 : 7, out = [];
  for (var i = desde; i <= Math.min(desde + 5, m); i++) out.push(y + "-" + encTvPad(i));
  return { meses: out, label: (desde === 1 ? "Ene–Jun " : "Jul–Dic ") + y };
}
function encTvMin() {
  try {
    if (typeof premLoad === "function") return premLoad().config.encMin || 5;
    // Módulo aparte (sin presentacion.js): la config de Premios guardada en este navegador.
    var raw = JSON.parse(localStorage.getItem(typeof PREM_LS_KEY !== "undefined" ? PREM_LS_KEY : "ceot_premios") || "null");
    return (raw && raw.config && raw.config.encMin) || 5;
  } catch (e) { return 5; }
}

function encTvCalc() {
  var filas = encTv.filas || [];
  var hoy = new Date(), hoyDia = hoy.getFullYear() + "-" + encTvPad(hoy.getMonth() + 1) + "-" + encTvPad(hoy.getDate());
  var ymAct = hoyDia.slice(0, 7), sem = encTvSemestre(), enSem = {};
  sem.meses.forEach(function (ym) { enSem[ym] = 1; });
  var c = { n: filas.length, suma: 0, cinco: 0, hoy: 0, mes: 0, porSec: {}, porMes: {}, canal: {}, sem: sem };
  filas.forEach(function (f) {
    c.suma += f.nota;
    if (f.nota >= 5) c.cinco++;
    if (f.dia === hoyDia) c.hoy++;
    if (f.ym === ymAct) c.mes++;
    var s = c.porSec[f.sec] || (c.porSec[f.sec] = { sec: f.sec, n: 0, suma: 0, mes: 0, sem: 0, ult: 0 });
    s.n++; s.suma += f.nota; s.ult = Math.max(s.ult, f.ts);
    if (f.ym === ymAct) s.mes++;
    if (enSem[f.ym]) s.sem++;
    var pm = c.porMes[f.ym] || (c.porMes[f.ym] = {});
    pm[f.sec] = (pm[f.sec] || 0) + 1;
    c.canal[f.canal] = (c.canal[f.canal] || 0) + 1;
  });
  return c;
}

// Comentarios para el destacado y la cinta: los más nuevos primero.
function encTvComentarios() {
  var sala = !!encTvPrefs().sala;
  return (encTv.filas || []).filter(function (f) {
    return encTvComentarioUtil(f.obs) && (!sala || f.nota >= 4);
  }).slice().reverse();
}


/* ---------- presentación: una cosa por vez ---------- */
// Pedido de Marcelo, 15/12/2026 (segunda vuelta): "¿podemos hacerlo más lindo?
// Está muy cargado… algo más agradable a la vista". En vez de siete paneles a
// la vez, la pantalla pasa diapositivas grandes y centradas, con fundido:
//   · casi siempre un comentario (cita grande, estrellas, quién atendió);
//   · cada 6 pasos, el resumen (promedio, opiniones, % de 5 estrellas y una
//     línea por secretaria);
//   · cada 12 pasos, las opiniones por mes (barras de un solo color).
// Los botones se esconden solos y aparecen al mover el mouse.

var ENC_TV_MESES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
function encTvFechaLinda(f) {
  var d = new Date(f.ts), hoy = new Date();
  var t = d.getDate() + " de " + ENC_TV_MESES_LARGO[d.getMonth()];
  if (d.getFullYear() !== hoy.getFullYear()) t += " de " + d.getFullYear();
  var ayer = new Date(hoy.getTime() - 864e5);
  if (d.toDateString() === hoy.toDateString()) t = "hoy, " + f.hora;
  else if (d.toDateString() === ayer.toDateString()) t = "ayer";
  return t;
}
function encTvNum(n, dec) { return (dec ? n.toFixed(dec) : String(Math.round(n))).replace(".", ","); }

function encTvTipoPaso(p) {
  // Cada 4 pasos un dato: resumen y opiniones por mes, alternados.
  if (p % 8 === 4) return "resumen";
  if (p % 8 === 0) return "grafico";
  return "comentario";
}

function encTvAvanzar(dir) {
  if (!encTv) return;
  var n = Math.max(1, Math.min(60, encTvComentarios().length));
  if (dir === -1) { encTv.idx = (encTv.idx + n - 1) % n; encTv.tipo = "comentario"; }
  else {
    encTv.paso++;
    encTv.tipo = encTvTipoPaso(encTv.paso);
    if (encTv.tipo === "comentario") encTv.idx = (encTv.idx + 1) % n;
  }
  encTvPintarEscena();
}

function encTvPintarTodo() {
  if (!encTv) return;
  encTvPintarEstado();
  encTvPintarDatos();
  var n = encTvComentarios().length;
  if (encTv.idx >= Math.min(60, n)) encTv.idx = 0;
  encTvPintarEscena();
}

function encTvPintarEstado() {
  var el = document.getElementById("encTvEstado");
  if (!el || !encTv) return;
  var t = encTv.actualizado ? "Actualizado " + encTvPad(encTv.actualizado.getHours()) + ":" + encTvPad(encTv.actualizado.getMinutes()) : "";
  if (encTv.cargando && !encTv.filas) t = "Leyendo las encuestas…";
  if (encTv.error) t = "⚠ " + encTvEsc(encTv.error) + (encTv.filas ? " · mostrando lo último guardado" : "");
  el.innerHTML = t;
}

// Franja fija de datos debajo de cada diapositiva (pedido de Marcelo,
// 15/12/2026: "que traiga algunos datos, no solo el último comentario").
function encTvPintarDatos() {
  var el = document.getElementById("encTvDatos");
  if (!el || !encTv || !encTv.filas) return;
  var c = encTvCalc();
  if (!c.n) { el.innerHTML = ""; return; }
  var prom = c.suma / c.n, cinco = c.cinco / c.n * 100;
  var ult = (encTv.filas[encTv.filas.length - 1] || {});
  var d = function (v, l) { return '<div class="et-dato"><span class="et-dato-v">' + v + '</span><span class="et-dato-l">' + l + "</span></div>"; };
  el.innerHTML = d(encTvNum(prom, 2) + ' <span class="et-gold">★</span>', "promedio")
    + d(c.n.toLocaleString("es-AR"), "opiniones")
    + d(encTvNum(cinco, cinco % 1 ? 1 : 0) + "%", "con 5 estrellas")
    + d(String(c.mes), "este mes")
    + (ult.ts ? d(encTvFechaLinda(ult), "última opinión") : "");
}

function encTvPintarEscena() {
  var el = document.getElementById("encTvEscena");
  if (!el || !encTv) return;
  var tipo = encTv.tipo || "comentario", h = "";
  if (!encTv.filas) h = '<div class="et-slide"><div class="et-vacio">Leyendo las encuestas…</div></div>';
  else if (tipo === "resumen") h = encTvEscenaResumen();
  else if (tipo === "grafico") h = '<div class="et-slide et-graf"><div class="et-kicker">Opiniones por mes</div><div class="et-graf-w" id="encTvGrafW"></div></div>';
  else h = encTvEscenaComentario();
  el.innerHTML = h;
  // En el resumen la franja repetiría los mismos números: se apaga.
  var dt = document.getElementById("encTvDatos");
  if (dt) dt.classList.toggle("et-oculto", tipo === "resumen");
  if (tipo === "grafico" && encTv.filas) encTvDibujarGrafico();
  // Barra de progreso fina abajo: se reinicia en cada diapositiva.
  var pr = document.getElementById("encTvProg");
  if (pr) { pr.style.animation = "none"; void pr.offsetWidth; pr.style.animation = "etProg " + ENC_TV_ROTA_MS + "ms linear forwards"; }
}

function encTvEscenaComentario() {
  var com = encTvComentarios();
  if (!com.length) return '<div class="et-slide"><div class="et-vacio">Todavía no hay comentarios.</div></div>';
  var pool = com.slice(0, 60), f = pool[encTv.idx % pool.length];
  var txt = f.obs.replace(/\s+/g, " ");
  if (txt.length > 380) txt = txt.slice(0, 377).replace(/\s\S*$/, "") + "…";
  var fs = txt.length < 60 ? 2.8 : txt.length < 130 ? 2.3 : txt.length < 230 ? 1.95 : 1.65;
  var nueva = encTv.recienLlegadas && encTv.recienLlegadas[encTvKey(f)];
  var quien = f.sec === "Sin identificar" ? "Un paciente" : "Atendido por <b>" + encTvEsc(f.sec) + "</b>";
  return '<div class="et-slide et-com">'
    + (nueva ? '<div class="et-nuevo">Nueva</div>' : "")
    + '<div class="et-stars">' + encTvEstrellas(f.nota) + "</div>"
    + '<blockquote class="et-quote" style="font-size:' + fs + 'vw">“' + encTvEsc(txt) + "”</blockquote>"
    + '<div class="et-by"><span class="et-dot" style="background:' + encTvColor(f.sec) + '"></span>' + quien + " · " + encTvFechaLinda(f) + "</div>"
    + "</div>";
}

function encTvEscenaResumen() {
  var c = encTvCalc();
  var prom = c.n ? c.suma / c.n : 0;
  var cinco = c.n ? c.cinco / c.n * 100 : 0;
  var big = function (v, l) { return '<div class="et-big"><div class="et-big-v">' + v + '</div><div class="et-big-l">' + l + "</div></div>"; };
  var secs = Object.keys(c.porSec).filter(function (k) { return k !== "Sin identificar" && c.porSec[k].n >= 3; })
    .sort(function (a, b) { return c.porSec[b].n - c.porSec[a].n; });
  var filas = secs.map(function (k) {
    var s = c.porSec[k];
    return '<div class="et-sec"><span class="et-dot" style="background:' + encTvColor(k) + '"></span>'
      + '<span class="et-sec-n">' + encTvEsc(k) + '</span>'
      + '<span class="et-sec-p">' + encTvNum(s.suma / s.n, 2) + ' <span class="et-gold">★</span></span>'
      + '<span class="et-sec-c">' + s.n + (s.n === 1 ? " opinión" : " opiniones") + "</span></div>";
  }).join("");
  return '<div class="et-slide et-res">'
    + '<div class="et-kicker">Lo que opinan nuestros pacientes</div>'
    + '<div class="et-bigs">'
    + big(encTvNum(prom, 2) + ' <span class="et-gold">★</span>', "promedio")
    + big(c.n.toLocaleString("es-AR"), "opiniones")
    + big(encTvNum(cinco, cinco % 1 ? 1 : 0) + "%", "con 5 estrellas")
    + "</div>"
    + (filas ? '<div class="et-secs">' + filas + "</div>" : "")
    + "</div>";
}

// Opiniones por mes: un solo color, total arriba de cada barra, sin grilla.
function encTvDibujarGrafico() {
  var caja = document.getElementById("encTvGrafW");
  if (!caja) return;
  var c = encTvCalc(), yms = Object.keys(c.porMes).sort();
  if (!yms.length) { caja.innerHTML = '<div class="et-vacio">Sin datos</div>'; return; }
  var meses = [], y = +yms[0].slice(0, 4), m = +yms[0].slice(5), hoy = new Date();
  while ((y < hoy.getFullYear() || (y === hoy.getFullYear() && m <= hoy.getMonth() + 1)) && meses.length < 24) {
    meses.push(y + "-" + encTvPad(m)); m++; if (m > 12) { m = 1; y++; }
  }
  if (meses.length > 12) meses = meses.slice(-12);
  var tot = meses.map(function (ym) { var o = c.porMes[ym] || {}, t = 0; for (var k in o) t += o[k]; return t; });
  var max = Math.max.apply(null, tot.concat([1]));
  var W = Math.max(300, caja.clientWidth), H = Math.max(160, caja.clientHeight), pb = 40, pt = 40;
  var bw = W / meses.length, barW = Math.min(70, bw * 0.5);
  var svg = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '">';
  svg += '<line x1="0" x2="' + W + '" y1="' + (H - pb) + '" y2="' + (H - pb) + '" stroke="#3a362c" stroke-width="1"/>';
  meses.forEach(function (ym, i) {
    var v = tot[i], hh = (H - pb - pt) * v / max, x = bw * i + (bw - barW) / 2, yy = H - pb - hh;
    if (v) svg += '<rect x="' + x + '" y="' + yy + '" width="' + barW + '" height="' + hh + '" rx="6" fill="#c9933a" opacity=".9"><title>' + encTvYmLabel(ym) + ": " + v + "</title></rect>";
    svg += '<text x="' + (x + barW / 2) + '" y="' + (v ? yy - 12 : H - pb - 12) + '" text-anchor="middle" class="et-g-v' + (v ? "" : " et-g-cero") + '">' + v + "</text>";
    svg += '<text x="' + (x + barW / 2) + '" y="' + (H - 12) + '" text-anchor="middle" class="et-g-m">' + encTvYmLabel(ym) + "</text>";
  });
  caja.innerHTML = svg + "</svg>";
}

/* ---------- respuesta nueva ---------- */
function encTvUltimoMomento(nuevas) {
  if (!encTv) return;
  var sala = !!encTvPrefs().sala;
  encTv.recienLlegadas = encTv.recienLlegadas || {};
  nuevas.forEach(function (f) { encTv.recienLlegadas[encTvKey(f)] = 1; });
  var mostrar = nuevas.filter(function (f) { return !sala || f.nota >= 4; });
  if (!mostrar.length) return;
  var f = mostrar[mostrar.length - 1], baja = f.nota <= 3;
  // Si trae comentario, pasa a mostrarse enseguida.
  var pos = -1;
  encTvComentarios().slice(0, 60).forEach(function (x, i) { if (pos === -1 && encTvKey(x) === encTvKey(f)) pos = i; });
  if (pos !== -1) { encTv.idx = pos; encTv.tipo = "comentario"; encTvPintarEscena(); encTvReiniciarRotacion(); }
  var el = document.getElementById("encTvFlash");
  if (!el) return;
  var txt = encTvComentarioUtil(f.obs) ? f.obs.replace(/\s+/g, " ") : "";
  if (txt.length > 110) txt = txt.slice(0, 107).replace(/\s\S*$/, "") + "…";
  el.className = "et-toast" + (baja ? " et-toast-baja" : "");
  el.innerHTML = '<div class="et-toast-t">' + (baja ? "⚠ Opinión a revisar" : (mostrar.length > 1 ? mostrar.length + " opiniones nuevas" : "Nueva opinión")) + "</div>"
    + '<div class="et-toast-b"><span class="et-gold">' + encTvEstrellas(f.nota) + "</span> · " + encTvEsc(f.sec) + "</div>"
    + (txt ? '<div class="et-toast-q">“' + encTvEsc(txt) + "”</div>" : "");
  el.style.display = "block";
  clearTimeout(encTv.flashT);
  encTv.flashT = setTimeout(function () { if (el) el.style.display = "none"; }, baja ? 20000 : 10000);
  if (encTvPrefs().sonido) encTvSonido(baja);
}

function encTvSonido(baja) {
  try {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    var ctx = encTv.audio || (encTv.audio = new Ctx());
    var notas = baja ? [440, 330] : [660, 880];
    notas.forEach(function (fq, i) {
      var o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.18;
      o.frequency.value = fq; o.type = "sine";
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g); g.connect(ctx.destination);
      o.start(t); o.stop(t + 0.4);
    });
  } catch (e) {}
}

/* ---------- controles ---------- */
function encTvReiniciarRotacion() {
  if (!encTv) return;
  clearInterval(encTv.rotaT);
  encTv.rotaT = setInterval(function () { encTvAvanzar(1); }, ENC_TV_ROTA_MS);
}

function encTvToggle(k) {
  encTvPrefsSet(k, !encTvPrefs()[k]);
  if (k === "sonido" && encTvPrefs().sonido) encTvSonido(false); // prueba (y desbloquea el audio)
  encTvPintarBotones();
  if (k === "sala") { encTv.idx = 0; encTvPintarTodo(); encTvReiniciarRotacion(); }
}

function encTvPintarBotones() {
  var p = encTvPrefs();
  var s = document.getElementById("encTvBtnSala"), b = document.getElementById("encTvBtnSonido");
  if (s) { s.classList.toggle("on", !!p.sala); s.title = p.sala ? "Solo comentarios de 4-5 estrellas, sin alertas" : "Mostrar solo comentarios positivos (para que lo vean pacientes)"; }
  if (b) { b.classList.toggle("on", !!p.sonido); b.textContent = p.sonido ? "🔔 Sonido" : "🔕 Sonido"; }
}

function encTvPantallaCompleta() {
  var el = document.getElementById("encTv");
  if (!el) return;
  if (document.fullscreenElement) document.exitFullscreen();
  else if (el.requestFullscreen) el.requestFullscreen().catch(function () {});
}

function encTvReloj() {
  var el = document.getElementById("encTvReloj");
  if (!el) return;
  var d = new Date();
  el.textContent = encTvPad(d.getHours()) + ":" + encTvPad(d.getMinutes());
}

function encTvTecla(ev) {
  if (!encTv) return;
  if (ev.key === "Escape" && !document.fullscreenElement && !window.ENC_TV_APARTE) cerrarEncuestasTv();
  else if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
    encTvAvanzar(ev.key === "ArrowRight" ? 1 : -1);
    encTvReiniciarRotacion();
  }
}

// Los botones aparecen al mover el mouse y se esconden a los 3 segundos.
function encTvMouse() {
  var el = document.getElementById("encTv");
  if (!el || !encTv) return;
  el.classList.add("et-mouse");
  clearTimeout(encTv.mouseT);
  encTv.mouseT = setTimeout(function () { el.classList.remove("et-mouse"); }, 3000);
}

function encTvResize() {
  if (!encTv) return;
  clearTimeout(encTv.resT);
  encTv.resT = setTimeout(function () { if (encTv && encTv.tipo === "grafico") encTvDibujarGrafico(); }, 150);
}

// Módulo aparte: la misma pantalla en su propia dirección (encuestas/), para
// dejarla abierta en una TV sin entrar al panel.
function abrirEncuestasTvAparte() {
  if (typeof cerrarAdmSidenav === "function") cerrarAdmSidenav();
  var w = window.open("encuestas/", "ceotEncuestasTv");
  if (!w) location.href = "encuestas/";
}

function abrirEncuestasTv() {
  if (typeof cerrarAdmSidenav === "function") cerrarAdmSidenav();
  if (document.getElementById("encTv")) return;
  encTvEstilos();
  var root = document.createElement("div");
  root.id = "encTv";
  root.innerHTML =
    '<div class="et-top">'
    + '<div class="et-brand"><span class="et-seal">CEOT</span><span class="et-title">Lo que dicen nuestros pacientes</span></div>'
    + '<div class="et-live"><span class="et-pulse"></span><span id="encTvReloj"></span></div>'
    + "</div>"
    + '<div class="et-ctrl">'
    + '<button id="encTvBtnSala" onclick="encTvToggle(\'sala\')">🛋 Sala de espera</button>'
    + '<button id="encTvBtnSonido" onclick="encTvToggle(\'sonido\')">🔕 Sonido</button>'
    + '<button onclick="encTvPantallaCompleta()" title="Pantalla completa">⛶</button>'
    + (window.ENC_TV_APARTE ? "" : '<button onclick="abrirEncuestasTvAparte()" title="Abrir aparte en otra pestaña, para dejar en la TV">📺 Abrir en la TV ↗</button>'
      + '<button onclick="cerrarEncuestasTv()" title="Cerrar (Esc)">✕</button>')
    + "</div>"
    + '<div class="et-escena" id="encTvEscena"></div>'
    + '<div class="et-datos" id="encTvDatos"></div>'
    + '<div class="et-foot"><span id="encTvEstado"></span><span>Encuestas de satisfacción · Secretarías</span></div>'
    + '<div class="et-prog-w"><div class="et-prog" id="encTvProg"></div></div>'
    + '<div id="encTvFlash" class="et-toast" style="display:none"></div>';
  document.body.appendChild(root);
  document.body.style.overflow = "hidden";
  root.addEventListener("mousemove", encTvMouse);
  document.addEventListener("keydown", encTvTecla);
  window.addEventListener("resize", encTvResize);

  encTv = { filas: null, idx: 0, paso: 1, tipo: "comentario", vistas: null };
  // Arranca con lo último guardado (si hay) mientras llega la planilla.
  try {
    var cache = JSON.parse(localStorage.getItem(ENC_TV_CACHE) || "null");
    if (cache && Array.isArray(cache.filas)) {
      encTv.filas = cache.filas;
      encTv.actualizado = new Date(cache.at);
    }
  } catch (e) {}
  encTvPintarBotones();
  encTvPintarTodo();
  encTvReloj();
  encTvMouse();
  encTv.relojT = setInterval(encTvReloj, 10000);
  encTv.refT = setInterval(encTvRefrescar, ENC_TV_REFRESH_MS);
  encTvReiniciarRotacion();
  encTvRefrescar();
}

function cerrarEncuestasTv() {
  if (!encTv) return;
  clearInterval(encTv.relojT); clearInterval(encTv.refT); clearInterval(encTv.rotaT);
  clearTimeout(encTv.flashT); clearTimeout(encTv.mouseT);
  try { if (encTv.audio) encTv.audio.close(); } catch (e) {}
  encTv = null;
  document.removeEventListener("keydown", encTvTecla);
  window.removeEventListener("resize", encTvResize);
  if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
  var el = document.getElementById("encTv");
  if (el) el.remove();
  document.body.style.overflow = "";
}

function encTvEstilos() {
  if (document.getElementById("encTvCss")) return;
  var st = document.createElement("style");
  st.id = "encTvCss";
  var SERIF = "Georgia,'Iowan Old Style','Times New Roman',serif";
  var MONO = "ui-monospace,'SF Mono',Menlo,Consolas,monospace";
  st.textContent = [
    "#encTv{position:fixed;inset:0;z-index:9500;color:#f4efe3;font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;overflow:hidden;"
      + "background:radial-gradient(1200px 800px at 15% 0%,#2c261c 0%,rgba(44,38,28,0) 60%),radial-gradient(900px 700px at 100% 100%,#1f2a22 0%,rgba(31,42,34,0) 55%),#15130f;"
      + "display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto auto}",
    ".et-top{display:flex;align-items:center;justify-content:space-between;padding:3.2vh 4vw 0}",
    ".et-brand{display:flex;align-items:center;gap:1.1vw}",
    ".et-seal{border:1.5px solid #c9933a;color:#c9933a;font-family:" + SERIF + ";font-weight:700;font-size:.95vw;padding:.45vh .6vw;border-radius:4px;letter-spacing:.08em}",
    ".et-title{font-family:" + SERIF + ";font-size:1.45vw;color:#d8d0bd;letter-spacing:.01em}",
    ".et-live{display:flex;align-items:center;gap:.7vw;font-family:" + MONO + ";font-size:1.3vw;color:#a39c88}",
    ".et-pulse{width:.55vw;height:.55vw;min-width:8px;min-height:8px;border-radius:50%;background:#7fbf8e;animation:etPulse 2.4s infinite}",
    "@keyframes etPulse{0%{box-shadow:0 0 0 0 rgba(127,191,142,.55)}70%{box-shadow:0 0 0 .8vw rgba(127,191,142,0)}100%{box-shadow:0 0 0 0 rgba(127,191,142,0)}}",
    ".et-ctrl{position:absolute;top:2.6vh;left:50%;transform:translateX(-50%);display:flex;gap:.5vw;opacity:0;pointer-events:none;transition:opacity .4s;z-index:3}",
    "#encTv.et-mouse .et-ctrl{opacity:1;pointer-events:auto}",
    "#encTv.et-mouse{cursor:default}#encTv:not(.et-mouse){cursor:none}",
    ".et-ctrl button{background:rgba(38,34,26,.92);color:#f4efe3;border:1px solid #3a362c;border-radius:20px;font:inherit;font-size:max(12px,.78vw);padding:.7vh 1vw;cursor:pointer;white-space:nowrap}",
    ".et-ctrl button:hover{border-color:#c9933a}",
    ".et-ctrl button.on{background:#3f6b4a;border-color:#3f6b4a}",
    ".et-escena{display:flex;align-items:center;justify-content:center;padding:2vh 8vw;min-height:0}",
    ".et-slide{width:100%;max-width:76vw;display:flex;flex-direction:column;align-items:center;text-align:center;animation:etIn 1.1s ease both}",
    "@keyframes etIn{from{opacity:0;transform:translateY(1.5vh)}to{opacity:1;transform:none}}",
    ".et-vacio{color:#8f8873;font-size:1.6vw}",
    ".et-nuevo{font-size:.85vw;letter-spacing:.2em;text-transform:uppercase;color:#15130f;background:#c9933a;border-radius:20px;padding:.4vh 1vw;margin-bottom:2.4vh}",
    ".et-stars{color:#c9933a;font-size:1.5vw;letter-spacing:.3em;margin-bottom:2.8vh}",
    ".et-quote{margin:0;max-width:60vw;font-family:" + SERIF + ";font-weight:400;line-height:1.4;color:#f4efe3;text-wrap:balance}",
    ".et-by{margin-top:3.6vh;font-size:1.1vw;color:#a39c88;display:flex;align-items:center;gap:.6vw}",
    ".et-by b{color:#e9e2d0;font-weight:600}",
    ".et-dot{display:inline-block;width:.7vw;height:.7vw;min-width:9px;min-height:9px;border-radius:50%}",
    ".et-gold{color:#c9933a}",
    ".et-kicker{font-size:1vw;letter-spacing:.22em;text-transform:uppercase;color:#a39c88;margin-bottom:5vh}",
    ".et-bigs{display:flex;gap:7vw;justify-content:center;margin-bottom:7vh}",
    ".et-big-v{font-family:" + SERIF + ";font-size:6vw;line-height:1;color:#f4efe3}",
    ".et-big-l{margin-top:1.6vh;font-size:1.05vw;letter-spacing:.12em;text-transform:uppercase;color:#a39c88}",
    ".et-secs{display:flex;flex-wrap:wrap;justify-content:center;gap:1.6vh 3.4vw;max-width:70vw}",
    ".et-sec{display:flex;align-items:center;gap:.7vw;font-size:1.35vw;color:#d8d0bd}",
    ".et-sec-n{color:#f4efe3;font-weight:600}",
    ".et-sec-p{font-family:" + MONO + "}",
    ".et-sec-c{color:#8f8873;font-size:1vw}",
    ".et-graf{height:100%;max-height:62vh}",
    ".et-graf-w{width:100%;flex:1;min-height:0}",
    ".et-graf-w svg{display:block}",
    ".et-g-v{fill:#f4efe3;font-family:" + MONO + ";font-size:18px}",
    ".et-g-cero{fill:#5f5a4c}",
    ".et-g-m{fill:#a39c88;font-size:15px;font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif}",
    ".et-datos{display:flex;justify-content:center;align-items:baseline;gap:3.2vw;padding:2.2vh 4vw 2.6vh;margin:0 8vw;border-top:1px solid rgba(58,54,44,.8);transition:opacity .6s}",
    ".et-datos.et-oculto{opacity:0}",
    ".et-dato{display:flex;align-items:baseline;gap:.6vw;white-space:nowrap}",
    ".et-dato-v{font-family:" + SERIF + ";font-size:1.75vw;color:#f4efe3}",
    ".et-dato-l{font-size:max(11px,.78vw);letter-spacing:.12em;text-transform:uppercase;color:#8f8873}",
    "@media (max-width:900px){.et-datos{flex-wrap:wrap;gap:1.4vh 5vw;margin:0 4vw}.et-dato-v{font-size:4.6vw}.et-dato-l{font-size:2.6vw}}",
    ".et-foot{display:flex;justify-content:space-between;padding:0 4vw 2.4vh;font-size:max(11px,.75vw);color:#6f6957}",
    ".et-prog-w{position:absolute;left:0;right:0;bottom:0;height:3px;background:rgba(58,54,44,.6)}",
    ".et-prog{height:100%;width:0;background:#c9933a;opacity:.7}",
    "@keyframes etProg{from{width:0}to{width:100%}}",
    ".et-toast{position:absolute;right:3vw;bottom:6vh;width:26vw;min-width:260px;background:rgba(38,34,26,.96);border:1px solid #c9933a;border-radius:14px;padding:2vh 1.4vw;box-shadow:0 18px 50px rgba(0,0,0,.45);animation:etToast .6s ease;z-index:2}",
    ".et-toast-baja{border-color:#d4655a}",
    ".et-toast-baja .et-toast-t{color:#e8877d}",
    "@keyframes etToast{from{opacity:0;transform:translateY(2vh)}to{opacity:1;transform:none}}",
    ".et-toast-t{font-size:max(11px,.75vw);letter-spacing:.16em;text-transform:uppercase;color:#c9933a;margin-bottom:.8vh}",
    ".et-toast-b{font-size:max(13px,1vw);color:#d8d0bd}",
    ".et-toast-q{margin-top:1vh;font-family:" + SERIF + ";font-size:max(14px,1.1vw);line-height:1.35;color:#f4efe3}",
    "@media (max-width:900px){.et-title{font-size:3.6vw}.et-live{font-size:3vw}.et-escena{padding:2vh 6vw}.et-slide{max-width:92vw}.et-quote{font-size:4.6vw!important;max-width:none}.et-stars{font-size:4vw}.et-by{font-size:3.4vw}.et-bigs{flex-direction:column;gap:3vh}.et-big-v{font-size:13vw}.et-big-l,.et-kicker{font-size:2.8vw}.et-sec{font-size:3.6vw}.et-sec-c{font-size:2.8vw}.et-ctrl{flex-wrap:wrap;justify-content:center;width:94vw}}",
    "@media (prefers-reduced-motion:reduce){.et-slide,.et-toast{animation:none}.et-pulse{animation:none}}"
  ].join("\n");
  document.head.appendChild(st);
}
