// ══════ ENCUESTAS EN VIVO (modo TV) ══════
// Pedido de Marcelo, 15/12/2026: "un gráfico y detalle de los comentarios que
// dejan los pacientes en las encuestas de secretarias… como un TV en vivo en
// el panel admin". Pantalla completa oscura (tema "papel quemado" de DESIGN.md)
// pensada para dejar abierta en un monitor:
//   · comentario destacado grande que rota cada 10 s;
//   · cinta de noticias abajo con los comentarios desfilando;
//   · "Último momento" cuando entra una respuesta nueva (rojo si la nota ≤ 3);
//   · marcador por secretaria (promedio, mes, semestre vs. mínimo de Premios);
//   · respuestas por mes apiladas por secretaria, canal de reserva y las
//     palabras que más se repiten.
// "Modo sala de espera" muestra solo comentarios de 4-5 estrellas y apaga las
// alertas rojas, por si el monitor lo ven pacientes.
// Lee la misma planilla que Premios (PREM_ENC_SHEET_ID, gviz JSONP), con la
// columna B (canal) además, y se refresca sola cada 2 minutos.

var ENC_TV_SHEET = "19ITME1mzL2eIYX4YIudIGwP7yeGBDP93XM6Y2gfperw";
var ENC_TV_CACHE = "ceot_enc_tv_cache";
var ENC_TV_PREFS = "ceot_enc_tv_prefs";
var ENC_TV_REFRESH_MS = 120000;
var ENC_TV_ROTA_MS = 10000;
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
function encTvPrefs() {
  try { return JSON.parse(localStorage.getItem(ENC_TV_PREFS) || "{}") || {}; } catch (e) { return {}; }
}
function encTvPrefsSet(k, v) {
  var p = encTvPrefs(); p[k] = v;
  try { localStorage.setItem(ENC_TV_PREFS, JSON.stringify(p)); } catch (e) {}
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

/* ---------- pintar ---------- */
function encTvPintarTodo() {
  if (!encTv) return;
  encTvPintarKpis();
  encTvPintarMarcador();
  encTvPintarGrafico();
  encTvPintarCanal();
  encTvPintarPalabras();
  encTvPintarCinta();
  encTvPintarEstado();
  var com = encTvComentarios();
  if (encTv.idx >= com.length) encTv.idx = 0;
  encTvPintarDestacado();
}

function encTvPintarEstado() {
  var el = document.getElementById("encTvEstado");
  if (!el || !encTv) return;
  var t = encTv.actualizado ? "actualizado " + encTvPad(encTv.actualizado.getHours()) + ":" + encTvPad(encTv.actualizado.getMinutes()) : "";
  if (encTv.cargando && !encTv.filas) t = "leyendo la planilla…";
  if (encTv.error) t = '<span style="color:#e8a33d">⚠ ' + encTvEsc(encTv.error) + (encTv.filas ? " — mostrando lo último guardado" : "") + "</span>";
  el.innerHTML = t;
}

function encTvPintarKpis() {
  var el = document.getElementById("encTvKpis");
  if (!el) return;
  var c = encTvCalc();
  var prom = c.n ? (c.suma / c.n) : 0;
  var kpi = function (v, l) {
    return '<div class="enc-tv-kpi"><div class="enc-tv-kpi-v">' + v + '</div><div class="enc-tv-kpi-l">' + l + "</div></div>";
  };
  el.innerHTML = kpi(c.n.toLocaleString("es-AR"), "respuestas")
    + kpi(prom.toFixed(2).replace(".", ",") + ' <span style="color:#c9933a">★</span>', "promedio")
    + kpi((c.n ? Math.round(c.cinco / c.n * 1000) / 10 : 0).toString().replace(".", ",") + "%", "con 5 estrellas")
    + kpi(String(c.mes), "este mes")
    + kpi(String(c.hoy), "hoy");
}

function encTvPintarMarcador() {
  var el = document.getElementById("encTvMarcador");
  if (!el) return;
  var c = encTvCalc(), min = encTvMin();
  var sinId = c.porSec["Sin identificar"];
  var lista = Object.keys(c.porSec).filter(function (k) { return k !== "Sin identificar"; }).map(function (k) { return c.porSec[k]; });
  // Primero las del equipo (orden fijo), después "Sin identificar".
  lista.sort(function (a, b) {
    var ia = ENC_TV_SECS.indexOf(a.sec), ib = ENC_TV_SECS.indexOf(b.sec);
    if (ia === -1) ia = 99; if (ib === -1) ib = 99;
    return ia - ib;
  });
  var h = '<div class="enc-tv-h">Marcador por secretaria <span class="enc-tv-sub">semestre ' + encTvEsc(c.sem.label) + " · mínimo " + min + " para Premios</span></div>";
  h += '<div class="enc-tv-marc">';
  lista.forEach(function (s) {
    var prom = s.suma / s.n, pct = Math.min(100, s.sem / min * 100), ok = s.sem >= min;
    h += '<div class="enc-tv-marc-row">'
      + '<div class="enc-tv-marc-nom"><span class="enc-tv-dot" style="background:' + encTvColor(s.sec) + '"></span>' + encTvEsc(s.sec) + "</div>"
      + '<div class="enc-tv-marc-prom">' + prom.toFixed(2).replace(".", ",") + ' <span style="color:#c9933a">★</span></div>'
      + '<div class="enc-tv-marc-n"><b>' + s.mes + '</b><span>mes</span></div>'
      + '<div class="enc-tv-marc-n"><b>' + s.n + '</b><span>total</span></div>'
      + '<div class="enc-tv-marc-bar" title="' + s.sem + " de " + min + ' en el semestre"><div style="width:' + pct + "%;background:" + encTvColor(s.sec) + '"></div>'
      + '<span class="enc-tv-marc-bar-l">' + (ok ? "✓ " : "") + s.sem + "/" + min + "</span></div>"
      + "</div>";
  });
  h += "</div>";
  if (sinId) h += '<div class="enc-tv-sub" style="margin-top:.6vh;font-size:.72vw">+ ' + sinId.n + (sinId.n === 1 ? " respuesta" : " respuestas") + " sin secretaria indicada</div>";
  el.innerHTML = h;
}

// Respuestas por mes, apiladas por secretaria (barras con 2 px de separación).
function encTvPintarGrafico() {
  var el = document.getElementById("encTvGrafico");
  if (!el) return;
  var c = encTvCalc();
  var yms = Object.keys(c.porMes).sort();
  if (!yms.length) { el.innerHTML = '<div class="enc-tv-h">Respuestas por mes</div>'; return; }
  // Todos los meses desde el primero hasta hoy (los vacíos también: se ve el hueco).
  var meses = [], y = +yms[0].slice(0, 4), m = +yms[0].slice(5);
  var hoy = new Date(), yH = hoy.getFullYear(), mH = hoy.getMonth() + 1;
  while ((y < yH || (y === yH && m <= mH)) && meses.length < 24) {
    meses.push(y + "-" + encTvPad(m)); m++; if (m > 12) { m = 1; y++; }
  }
  if (meses.length > 12) meses = meses.slice(-12);
  var secs = ENC_TV_SECS.filter(function (s) { return c.porSec[s]; });
  Object.keys(c.porSec).forEach(function (s) { if (secs.indexOf(s) === -1) secs.push(s); });
  var tot = meses.map(function (ym) { var o = c.porMes[ym] || {}, t = 0; for (var k in o) t += o[k]; return t; });
  var max = Math.max.apply(null, tot.concat([1]));
  var ley = secs.map(function (s) {
    return '<span class="enc-tv-ley"><span class="enc-tv-dot" style="background:' + encTvColor(s) + '"></span>' + encTvEsc(s) + "</span>";
  }).join("");
  el.innerHTML = '<div class="enc-tv-h">Respuestas por mes <span class="enc-tv-ley-w">' + ley + "</span></div>"
    + '<div class="enc-tv-svg-w" id="encTvSvgW"></div>';
  var caja = document.getElementById("encTvSvgW");
  // Se dibuja al tamaño real de la caja (sin estirar textos); se rehace al cambiar el tamaño.
  var W = Math.max(300, caja.clientWidth), H = Math.max(140, caja.clientHeight), pl = 34, pb = 26, pt = 22, pr = 6;
  var bw = (W - pl - pr) / meses.length, barW = Math.min(64, bw * 0.62);
  var esc = function (v) { return (H - pb - pt) * v / max; };
  var svg = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '" class="enc-tv-svg">';
  // Grilla recesiva: 0, mitad, máximo.
  [0, Math.round(max / 2), max].forEach(function (v) {
    var yy = H - pb - esc(v);
    svg += '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + yy + '" y2="' + yy + '" stroke="#3a362c" stroke-width="1"/>'
      + '<text x="' + (pl - 6) + '" y="' + (yy + 4) + '" text-anchor="end" class="enc-tv-ax">' + v + "</text>";
  });
  meses.forEach(function (ym, i) {
    var x = pl + bw * i + (bw - barW) / 2, base = H - pb, o = c.porMes[ym] || {};
    secs.forEach(function (s) {
      var v = o[s] || 0;
      if (!v) return;
      var hh = esc(v), yy = base - hh;
      var hDraw = Math.max(1, hh - 2); // 2 px de separación entre segmentos
      svg += '<rect x="' + x + '" y="' + (yy + 2) + '" width="' + barW + '" height="' + hDraw + '" rx="2" fill="' + encTvColor(s) + '"'
        + ' data-tip="' + encTvEsc(encTvYmLabel(ym) + " · " + s + ": " + v + (v === 1 ? " respuesta" : " respuestas")) + '"/>';
      base = yy;
    });
    // Zona de hover de toda la columna (más grande que la barra).
    svg += '<rect x="' + (pl + bw * i) + '" y="' + pt + '" width="' + bw + '" height="' + (H - pb - pt) + '" fill="transparent" data-tip-mes="' + ym + '"/>';
    svg += '<text x="' + (x + barW / 2) + '" y="' + (H - pb - esc(tot[i]) - 6) + '" text-anchor="middle" class="enc-tv-tot">' + (tot[i] || "") + "</text>";
    svg += '<text x="' + (x + barW / 2) + '" y="' + (H - 7) + '" text-anchor="middle" class="enc-tv-ax">' + encTvYmLabel(ym) + "</text>";
  });
  svg += "</svg>";
  caja.innerHTML = svg;
  encTv.porMesTip = c.porMes;
}

function encTvPintarCanal() {
  var el = document.getElementById("encTvCanal");
  if (!el) return;
  var c = encTvCalc();
  var lista = Object.keys(c.canal).map(function (k) { return { k: k, n: c.canal[k] }; }).sort(function (a, b) { return b.n - a.n; });
  var h = '<div class="enc-tv-h">¿Cómo reservaron el turno?</div>';
  lista.forEach(function (o) {
    var pct = c.n ? o.n / c.n * 100 : 0;
    h += '<div class="enc-tv-canal-row" title="' + encTvEsc(o.k) + ": " + o.n + '">'
      + '<div class="enc-tv-canal-l">' + encTvEsc(o.k) + "</div>"
      + '<div class="enc-tv-canal-bar"><div style="width:' + pct + '%"></div></div>'
      + '<div class="enc-tv-canal-v">' + Math.round(pct) + "% <span>" + o.n + "</span></div></div>";
  });
  el.innerHTML = h;
}

var ENC_TV_STOP = ("a al algo algun alguna ante antes aqui asi aun bien bueno buena buenas buenos cada como con contra cual cuando de del desde donde dos e el ella ellas ellos en entre era es esa ese eso esta estaba estan estar este esto estoy fue fueron gracias ha hace han hasta hay la las le les lo los mas me mi mis mucho muchas muchos muy mas nada ni no nos o otra otro para pero por porque que se ser si sido siempre sin sobre solo son su sus tambien tan tanto te tengo tiene todo toda todas todos tu un una uno unos y ya yo cual les nunca dia dias hoy vez veces asi aca todo atencion atendio atendieron secretaria secretarias doctor dr dra clinica turno turnos chicas chica").split(" ");
function encTvPintarPalabras() {
  var el = document.getElementById("encTvPalabras");
  if (!el) return;
  var cuenta = {}, forma = {};
  var stop = {};
  ENC_TV_STOP.forEach(function (w) { stop[w] = 1; });
  encTvComentarios().forEach(function (f) {
    var vistas = {};
    f.obs.split(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+/).forEach(function (w) {
      var n = encTvNorm(w);
      if (n.length < 4 || stop[n] || vistas[n]) return;
      vistas[n] = 1;
      cuenta[n] = (cuenta[n] || 0) + 1;
      if (!forma[n]) forma[n] = w.toLowerCase();
    });
  });
  var top = Object.keys(cuenta).sort(function (a, b) { return cuenta[b] - cuenta[a]; }).slice(0, 16);
  var max = top.length ? cuenta[top[0]] : 1;
  var h = '<div class="enc-tv-h">Lo que más dicen</div><div class="enc-tv-pal">';
  top.forEach(function (k) {
    var r = cuenta[k] / max;
    h += '<span class="enc-tv-pal-w" style="font-size:' + (0.85 + r * 1.15).toFixed(2) + "vw;opacity:" + (0.55 + r * 0.45).toFixed(2) + '" title="' + cuenta[k] + ' comentarios">'
      + encTvEsc(forma[k]) + " <sup>" + cuenta[k] + "</sup></span>";
  });
  h += "</div>";
  el.innerHTML = h;
}

function encTvPintarDestacado() {
  var el = document.getElementById("encTvDestacado");
  if (!el || !encTv) return;
  var com = encTvComentarios();
  if (!com.length) {
    el.innerHTML = '<div class="enc-tv-h">Comentario destacado</div><div class="enc-tv-vacio">' + (encTv.filas ? "Todavía no hay comentarios." : "Leyendo la planilla…") + "</div>";
    return;
  }
  var pool = com.slice(0, 60);
  var i = encTv.idx % pool.length, f = pool[i];
  var txt = f.obs.replace(/\s+/g, " ");
  if (txt.length > 420) txt = txt.slice(0, 417).replace(/\s\S*$/, "") + "…";
  var fs = txt.length < 70 ? 3.1 : txt.length < 160 ? 2.4 : txt.length < 280 ? 1.9 : 1.55;
  var nueva = encTv.recienLlegadas && encTv.recienLlegadas[encTvKey(f)];
  el.innerHTML = '<div class="enc-tv-h">Comentario destacado <span class="enc-tv-sub">' + (i + 1) + " de " + pool.length + (nueva ? ' · <b style="color:#e8a33d">NUEVO</b>' : "") + "</span></div>"
    + '<div class="enc-tv-quote-w" key="' + i + '">'
    + '<div class="enc-tv-stars">' + encTvEstrellas(f.nota) + "</div>"
    + '<div class="enc-tv-quote" style="font-size:' + fs + 'vw">“' + encTvEsc(txt) + "”</div>"
    + '<div class="enc-tv-quote-by"><span class="enc-tv-dot" style="background:' + encTvColor(f.sec) + '"></span>'
    + (f.sec === "Sin identificar" ? "Sin secretaria indicada" : "Atendido por <b>" + encTvEsc(f.sec) + "</b>")
    + " · " + encTvEsc(f.canal) + " · " + f.fecha + " " + f.hora + "</div>"
    + "</div>"
    + '<div class="enc-tv-prog"><div style="animation-duration:' + ENC_TV_ROTA_MS + 'ms"></div></div>';
}

function encTvPintarCinta() {
  var el = document.getElementById("encTvCintaTxt");
  if (!el) return;
  var com = encTvComentarios().slice(0, 40);
  var firma = com.map(encTvKey).join("¦") + encTvPrefs().sala;
  if (el.getAttribute("data-firma") === firma) return; // no reiniciar la animación si no cambió nada
  el.setAttribute("data-firma", firma);
  var items = com.map(function (f) {
    var t = f.obs.replace(/\s+/g, " ");
    if (t.length > 160) t = t.slice(0, 157).replace(/\s\S*$/, "") + "…";
    return '<span class="enc-tv-cinta-it"><span style="color:#c9933a">' + "★".repeat(Math.round(f.nota)) + "</span> “" + encTvEsc(t) + '” <span class="enc-tv-cinta-by">— '
      + encTvEsc(f.sec) + "</span></span>";
  }).join('<span class="enc-tv-cinta-sep">◆</span>');
  if (!items) items = '<span class="enc-tv-cinta-it">Esperando comentarios…</span>';
  // Dos copias seguidas para que el desfile no tenga corte.
  el.innerHTML = '<div class="enc-tv-cinta-run">' + items + '<span class="enc-tv-cinta-sep">◆</span></div><div class="enc-tv-cinta-run">' + items + '<span class="enc-tv-cinta-sep">◆</span></div>';
  var largo = el.textContent.length / 2;
  el.style.animationDuration = Math.max(40, Math.round(largo * 0.16)) + "s";
}

/* ---------- último momento ---------- */
function encTvUltimoMomento(nuevas) {
  if (!encTv) return;
  var sala = !!encTvPrefs().sala;
  encTv.recienLlegadas = encTv.recienLlegadas || {};
  nuevas.forEach(function (f) { encTv.recienLlegadas[encTvKey(f)] = 1; });
  var mostrar = nuevas.filter(function (f) { return !sala || f.nota >= 4; });
  if (!mostrar.length) return;
  var f = mostrar[mostrar.length - 1], baja = f.nota <= 3;
  // El destacado salta al comentario nuevo (si tiene texto).
  var com = encTvComentarios(), pos = -1;
  com.slice(0, 60).forEach(function (x, i) { if (pos === -1 && encTvKey(x) === encTvKey(f)) pos = i; });
  if (pos !== -1) { encTv.idx = pos; encTvPintarDestacado(); encTvReiniciarRotacion(); }
  var el = document.getElementById("encTvFlash");
  if (!el) return;
  var txt = encTvComentarioUtil(f.obs) ? f.obs.replace(/\s+/g, " ") : "";
  if (txt.length > 140) txt = txt.slice(0, 137).replace(/\s\S*$/, "") + "…";
  el.className = "enc-tv-flash" + (baja ? " enc-tv-flash-baja" : "");
  el.innerHTML = '<div class="enc-tv-flash-tag">' + (baja ? "⚠ ATENCIÓN" : "ÚLTIMO MOMENTO") + "</div>"
    + '<div class="enc-tv-flash-body"><b>' + (mostrar.length > 1 ? mostrar.length + " encuestas nuevas" : "Nueva encuesta") + "</b> · "
    + encTvEsc(f.sec) + ' <span style="color:#c9933a">' + encTvEstrellas(f.nota) + "</span>"
    + (txt ? '<div class="enc-tv-flash-q">“' + encTvEsc(txt) + "”</div>" : "") + "</div>";
  el.style.display = "flex";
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
  encTv.rotaT = setInterval(function () {
    if (!encTv) return;
    encTv.idx = (encTv.idx + 1) % Math.max(1, Math.min(60, encTvComentarios().length));
    encTvPintarDestacado();
  }, ENC_TV_ROTA_MS);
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
  el.textContent = encTvPad(d.getHours()) + ":" + encTvPad(d.getMinutes()) + ":" + encTvPad(d.getSeconds());
}

function encTvTecla(ev) {
  if (!encTv) return;
  if (ev.key === "Escape" && !document.fullscreenElement && !window.ENC_TV_APARTE) cerrarEncuestasTv();
  else if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
    var n = Math.max(1, Math.min(60, encTvComentarios().length));
    encTv.idx = (encTv.idx + (ev.key === "ArrowRight" ? 1 : n - 1)) % n;
    encTvPintarDestacado(); encTvReiniciarRotacion();
  }
}

function encTvTip(ev) {
  var tip = document.getElementById("encTvTip");
  if (!tip || !encTv) return;
  var t = ev.target, txt = "";
  if (t && t.getAttribute) {
    if (t.getAttribute("data-tip")) txt = t.getAttribute("data-tip");
    else if (t.getAttribute("data-tip-mes")) {
      var ym = t.getAttribute("data-tip-mes"), o = (encTv.porMesTip || {})[ym] || {}, tot = 0, lineas = [];
      ENC_TV_SECS.concat(Object.keys(o).filter(function (k) { return ENC_TV_SECS.indexOf(k) === -1; })).forEach(function (s) {
        if (o[s]) { tot += o[s]; lineas.push('<span class="enc-tv-dot" style="background:' + encTvColor(s) + '"></span>' + encTvEsc(s) + ": " + o[s]); }
      });
      tip.innerHTML = "<b>" + encTvYmLabel(ym) + " · " + tot + " respuestas</b>" + (lineas.length ? "<br>" + lineas.join("<br>") : "<br>sin respuestas");
      tip.style.display = "block";
      tip.style.left = Math.min(window.innerWidth - 220, ev.clientX + 14) + "px";
      tip.style.top = (ev.clientY + 14) + "px";
      return;
    }
  }
  if (!txt) { tip.style.display = "none"; return; }
  tip.textContent = txt;
  tip.style.display = "block";
  tip.style.left = Math.min(window.innerWidth - 220, ev.clientX + 14) + "px";
  tip.style.top = (ev.clientY + 14) + "px";
}

function encTvResize() {
  if (!encTv) return;
  clearTimeout(encTv.resT);
  encTv.resT = setTimeout(encTvPintarGrafico, 150);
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
    '<div class="enc-tv-top">'
    + '<div class="enc-tv-brand"><span class="enc-tv-seal">CEOT</span><div><div class="enc-tv-title">Encuestas de pacientes</div>'
    + '<div class="enc-tv-live"><span class="enc-tv-pulse"></span>EN VIVO · <span id="encTvReloj"></span> · <span id="encTvEstado"></span></div></div></div>'
    + '<div class="enc-tv-kpis" id="encTvKpis"></div>'
    + '<div class="enc-tv-btns">'
    + '<button id="encTvBtnSala" onclick="encTvToggle(\'sala\')">🛋 Sala de espera</button>'
    + '<button id="encTvBtnSonido" onclick="encTvToggle(\'sonido\')">🔕 Sonido</button>'
    + '<button onclick="encTvPantallaCompleta()" title="Pantalla completa">⛶</button>'
    + (window.ENC_TV_APARTE ? "" : '<button onclick="abrirEncuestasTvAparte()" title="Abrir aparte en otra pestaña, para dejar en la TV">📺 Abrir en la TV ↗</button>'
      + '<button onclick="cerrarEncuestasTv()" title="Cerrar (Esc)">✕</button>')
    + "</div></div>"
    + '<div class="enc-tv-main">'
    + '<section class="enc-tv-card enc-tv-dest" id="encTvDestacado"></section>'
    + '<section class="enc-tv-card" id="encTvMarcador"></section>'
    + '<section class="enc-tv-card" id="encTvGrafico"></section>'
    + '<div class="enc-tv-col"><section class="enc-tv-card" id="encTvCanal"></section><section class="enc-tv-card" id="encTvPalabras"></section></div>'
    + "</div>"
    + '<div class="enc-tv-cinta"><div class="enc-tv-cinta-tag">● EN VIVO</div><div class="enc-tv-cinta-w"><div class="enc-tv-cinta-txt" id="encTvCintaTxt"></div></div></div>'
    + '<div id="encTvFlash" class="enc-tv-flash" style="display:none"></div>'
    + '<div id="encTvTip" class="enc-tv-tip"></div>';
  document.body.appendChild(root);
  document.body.style.overflow = "hidden";
  root.addEventListener("mousemove", encTvTip);
  root.addEventListener("mouseleave", function () { var t = document.getElementById("encTvTip"); if (t) t.style.display = "none"; });
  document.addEventListener("keydown", encTvTecla);
  window.addEventListener("resize", encTvResize);

  encTv = { filas: null, idx: 0, vistas: null };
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
  encTv.relojT = setInterval(encTvReloj, 1000);
  encTv.refT = setInterval(encTvRefrescar, ENC_TV_REFRESH_MS);
  encTvReiniciarRotacion();
  encTvRefrescar();
}

function cerrarEncuestasTv() {
  if (!encTv) return;
  clearInterval(encTv.relojT); clearInterval(encTv.refT); clearInterval(encTv.rotaT); clearTimeout(encTv.flashT);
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
  st.textContent = [
    "#encTv{position:fixed;inset:0;z-index:9500;background:#15130f;color:#f1ede2;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto;font-family:system-ui,-apple-system,'Segoe UI',Arial,sans-serif;overflow:hidden}",
    ".enc-tv-top{display:flex;min-width:0;align-items:center;gap:2vw;padding:1.1vh 1.4vw;border-bottom:1px solid #3a362c}",
    ".enc-tv-brand{display:flex;align-items:center;gap:.9vw;min-width:0}",
    ".enc-tv-seal{border:1.5px solid #c9933a;color:#c9933a;font-family:Georgia,'Iowan Old Style','Times New Roman',serif;font-weight:700;font-size:1vw;padding:.5vh .6vw;border-radius:4px;letter-spacing:.06em}",
    ".enc-tv-title{font-family:Georgia,'Iowan Old Style','Times New Roman',serif;font-weight:700;font-size:1.7vw;letter-spacing:.01em;white-space:nowrap}",
    ".enc-tv-live{font-size:.78vw;color:#a39c88;display:flex;align-items:center;gap:.4vw;white-space:nowrap}",
    ".enc-tv-live #encTvReloj{font-family:ui-monospace,'SF Mono',Menlo,Consolas,monospace;color:#f1ede2}",
    ".enc-tv-pulse{width:.6vw;height:.6vw;min-width:8px;min-height:8px;border-radius:50%;background:#e5484d;box-shadow:0 0 0 0 rgba(229,72,77,.7);animation:encTvPulse 1.6s infinite}",
    "@keyframes encTvPulse{0%{box-shadow:0 0 0 0 rgba(229,72,77,.7)}70%{box-shadow:0 0 0 .7vw rgba(229,72,77,0)}100%{box-shadow:0 0 0 0 rgba(229,72,77,0)}}",
    ".enc-tv-kpis{display:flex;gap:1.6vw;margin-left:auto}",
    ".enc-tv-kpi{text-align:right}",
    ".enc-tv-kpi-v{font-family:ui-monospace,'SF Mono',Menlo,Consolas,monospace;font-variant-numeric:tabular-nums;font-size:1.6vw;font-weight:700}",
    ".enc-tv-kpi-l{font-size:.68vw;color:#a39c88;text-transform:uppercase;letter-spacing:.06em}",
    ".enc-tv-btns{display:flex;gap:.4vw}",
    ".enc-tv-btns button{background:#26221a;color:#f1ede2;border:1px solid #3a362c;border-radius:6px;font:inherit;font-size:.8vw;padding:.6vh .7vw;cursor:pointer;white-space:nowrap}",
    ".enc-tv-btns button:hover{border-color:#c9933a}",
    ".enc-tv-btns button.on{background:#3f6b4a;border-color:#3f6b4a}",
    ".enc-tv-main{display:grid;grid-template-columns:minmax(0,1.75fr) minmax(0,1fr);grid-template-rows:minmax(0,1.2fr) minmax(0,1fr);gap:1.2vh .9vw;padding:1.2vh 1.4vw;min-height:0}",
    ".enc-tv-col{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);gap:1.2vh;min-height:0}",
    ".enc-tv-card{background:#26221a;border:1px solid #3a362c;border-radius:10px;padding:1.4vh 1.1vw;min-height:0;overflow:hidden;position:relative;display:flex;flex-direction:column}",
    ".enc-tv-h{font-size:.74vw;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#a39c88;margin-bottom:1vh;display:flex;align-items:center;gap:.8vw;flex-wrap:wrap}",
    ".enc-tv-sub{font-weight:400;text-transform:none;letter-spacing:0;color:#8f8873}",
    ".enc-tv-dot{display:inline-block;width:.62vw;height:.62vw;min-width:8px;min-height:8px;border-radius:50%;margin-right:.4vw;vertical-align:middle}",
    ".enc-tv-dest{justify-content:space-between;border-left:4px solid #c9933a}",
    ".enc-tv-quote-w{flex:1;display:flex;flex-direction:column;justify-content:center;animation:encTvIn .7s ease}",
    "@keyframes encTvIn{from{opacity:0;transform:translateY(1.2vh)}to{opacity:1;transform:none}}",
    ".enc-tv-stars{color:#c9933a;font-size:1.9vw;letter-spacing:.15em;margin-bottom:1.4vh}",
    ".enc-tv-quote{font-family:Georgia,'Iowan Old Style','Times New Roman',serif;line-height:1.28;color:#f1ede2}",
    ".enc-tv-quote-by{margin-top:2vh;font-size:1vw;color:#a39c88}",
    ".enc-tv-quote-by b{color:#f1ede2}",
    ".enc-tv-vacio{flex:1;display:flex;align-items:center;justify-content:center;color:#8f8873;font-size:1.2vw}",
    ".enc-tv-prog{height:3px;background:#3a362c;border-radius:2px;overflow:hidden;margin-top:1vh}",
    ".enc-tv-prog div{height:100%;background:#c9933a;width:0;animation:encTvProg linear forwards}",
    "@keyframes encTvProg{from{width:0}to{width:100%}}",
    ".enc-tv-marc{display:flex;flex-direction:column;gap:.4vh;overflow:auto;min-height:0}",
    ".enc-tv-marc-row{display:grid;grid-template-columns:1.3fr .9fr .55fr .55fr 1.4fr;align-items:center;gap:.6vw;padding:.8vh 0;border-bottom:1px solid #3a362c}",
    ".enc-tv-marc-row:last-child{border-bottom:none}",
    ".enc-tv-marc-nom{font-size:1.15vw;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".enc-tv-marc-prom{font-family:ui-monospace,'SF Mono',Menlo,Consolas,monospace;font-size:1.15vw;text-align:right}",
    ".enc-tv-marc-n{text-align:right;line-height:1.1}",
    ".enc-tv-marc-n b{display:block;font-family:ui-monospace,'SF Mono',Menlo,Consolas,monospace;font-size:1.1vw}",
    ".enc-tv-marc-n span{font-size:.62vw;color:#8f8873;text-transform:uppercase;letter-spacing:.05em}",
    ".enc-tv-marc-bar{position:relative;height:1.6vh;min-height:12px;background:#15130f;border-radius:4px;overflow:hidden}",
    ".enc-tv-marc-bar div{height:100%;border-radius:4px}",
    ".enc-tv-marc-bar-l{position:absolute;right:.4vw;top:50%;transform:translateY(-50%);font-size:.66vw;font-family:ui-monospace,'SF Mono',Menlo,Consolas,monospace;color:#f1ede2;text-shadow:0 0 3px #000}",
    ".enc-tv-ley-w{display:flex;gap:.9vw;flex-wrap:wrap;font-weight:400;text-transform:none;letter-spacing:0;color:#f1ede2}",
    ".enc-tv-ley{white-space:nowrap}",
    ".enc-tv-svg-w{flex:1;min-height:0;min-width:0;overflow:hidden}",
    ".enc-tv-svg{display:block}",
    ".enc-tv-ax{fill:#a39c88;font-size:13px;font-family:ui-monospace,'SF Mono',Menlo,Consolas,monospace}",
    ".enc-tv-tot{fill:#f1ede2;font-size:14px;font-weight:700;font-family:ui-monospace,'SF Mono',Menlo,Consolas,monospace}",
    ".enc-tv-canal-row{display:grid;grid-template-columns:6vw 1fr 5vw;align-items:center;gap:.6vw;margin:.7vh 0;font-size:.9vw}",
    ".enc-tv-canal-bar{height:1.5vh;min-height:10px;background:#15130f;border-radius:4px;overflow:hidden}",
    ".enc-tv-canal-bar div{height:100%;background:#c9933a;border-radius:4px}",
    ".enc-tv-canal-v{text-align:right;font-family:ui-monospace,'SF Mono',Menlo,Consolas,monospace}",
    ".enc-tv-canal-v span{color:#8f8873;font-size:.75vw}",
    ".enc-tv-pal{display:flex;flex-wrap:wrap;gap:.5vh .9vw;align-items:baseline;overflow:hidden}",
    ".enc-tv-pal-w{font-family:Georgia,'Iowan Old Style','Times New Roman',serif;color:#f1ede2;white-space:nowrap}",
    ".enc-tv-pal-w sup{font-family:ui-monospace,'SF Mono',Menlo,Consolas,monospace;font-size:.55vw;color:#c9933a}",
    ".enc-tv-cinta{display:flex;min-width:0;align-items:stretch;background:#1f3a2e;border-top:2px solid #c9933a;height:5.2vh;min-height:36px}",
    ".enc-tv-cinta-tag{background:#b13a2c;color:#fff;font-weight:800;letter-spacing:.08em;font-size:.95vw;display:flex;align-items:center;padding:0 1.1vw;white-space:nowrap}",
    ".enc-tv-cinta-w{flex:1;min-width:0;overflow:hidden;position:relative;display:flex;align-items:center}",
    ".enc-tv-cinta-txt{display:flex;white-space:nowrap;animation:encTvCinta 120s linear infinite;will-change:transform}",
    ".enc-tv-cinta-run{display:flex;align-items:center;padding-right:0}",
    "@keyframes encTvCinta{from{transform:translateX(0)}to{transform:translateX(-50%)}}",
    ".enc-tv-cinta-it{font-size:1.15vw;color:#f1ede2;padding:0 .6vw}",
    ".enc-tv-cinta-by{color:#cfe0d2;font-weight:600}",
    ".enc-tv-cinta-sep{color:#c9933a;padding:0 .8vw;font-size:.8vw}",
    ".enc-tv-flash{position:absolute;left:50%;top:9vh;transform:translateX(-50%);max-width:70vw;display:flex;align-items:stretch;background:#26221a;border:2px solid #c9933a;border-radius:10px;box-shadow:0 10px 40px rgba(0,0,0,.6);overflow:hidden;animation:encTvFlashIn .5s ease;z-index:2}",
    ".enc-tv-flash-baja{border-color:#e5484d}",
    "@keyframes encTvFlashIn{from{opacity:0;transform:translate(-50%,-2vh)}to{opacity:1;transform:translate(-50%,0)}}",
    ".enc-tv-flash-tag{background:#c9933a;color:#15130f;font-weight:900;letter-spacing:.08em;font-size:1.05vw;display:flex;align-items:center;padding:0 1.2vw;white-space:nowrap}",
    ".enc-tv-flash-baja .enc-tv-flash-tag{background:#b13a2c;color:#fff}",
    ".enc-tv-flash-body{padding:1.4vh 1.4vw;font-size:1.2vw}",
    ".enc-tv-flash-q{font-family:Georgia,'Iowan Old Style','Times New Roman',serif;font-size:1.3vw;margin-top:.6vh}",
    ".enc-tv-tip{position:fixed;display:none;pointer-events:none;background:#15130f;border:1px solid #3a362c;color:#f1ede2;font-size:13px;padding:6px 9px;border-radius:6px;z-index:3;line-height:1.5;box-shadow:0 4px 14px rgba(0,0,0,.5)}",
    "@media (max-width:900px){.enc-tv-main{grid-template-columns:1fr;grid-template-rows:auto;overflow:auto}.enc-tv-kpis{display:none}.enc-tv-title{font-size:4vw}.enc-tv-quote{font-size:4.5vw!important}.enc-tv-h{font-size:2.6vw}.enc-tv-marc-nom,.enc-tv-marc-prom{font-size:3.4vw}.enc-tv-btns button{font-size:2.6vw}.enc-tv-cinta-it{font-size:3.2vw}}",
    "@media (prefers-reduced-motion:reduce){.enc-tv-cinta-txt{animation-duration:600s!important}.enc-tv-quote-w,.enc-tv-flash{animation:none}}"
  ].join("\n");
  document.head.appendChild(st);
}
