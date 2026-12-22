// ══════ MOVIMIENTO DEL PANEL (22/12/2026) ══════════════════════════
// Pedido de Marcelo: que el admin sea "menos aburrido". Acá vive todo lo que
// se mueve; el CSS está en index.html (buscá "bc-escena" y "bc-festejo").
//
//  1) Escena del piso del Inicio (solo modo boceto, oculta en celular):
//     - La planta y el velador caminan ida y vuelta, se saludan cuando se
//       cruzan en el medio y reaccionan al tocarlos (saltan y dicen algo
//       según el checklist, las tareas de hoy y la hora).
//     - La planta crece con el checklist del mes (más hojas a medida que se
//       tildan) y florece cuando está completo.
//     - El velador se prende de 18 a 7 hs y bosteza a la mañana.
//     - Un gatito duerme en el piso y se despierta al pasar el mouse.
//     - Del 1/12 al 6/1: gorro navideño y guirnalda. 31/12 y 1/1: fuegos.
//  2) Festejo (papelitos + sello) al quedar al día con las tareas de hoy y al
//     completar el checklist del mes, y racha de días hábiles al día al lado
//     de "Tareas de hoy" (se guarda por navegador: ceot_racha_al_dia).
//  3) Números que cuentan desde cero (.num-cuenta, .adm-kpi-val, .deb-stat-val).
//  4) Al cambiar de pantalla las tarjetas entran una tras otra y las barras
//     de progreso se llenan.
//  5) Sonidos suaves (botón 🔊 del encabezado, preferencia en ceot_sonidos).
// Con "reducir movimiento" en el sistema no hay animaciones (la escena queda
// quieta y los números aparecen directo); los sonidos siguen su botón.
(function () {
  var REDUCE = !window.matchMedia || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches;
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }
  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function azar(a) { return a[Math.floor(Math.random() * a.length)]; }

  // ── Sonidos ─────────────────────────────────────────────────────
  var SND_KEY = "ceot_sonidos", sndOn = ls(SND_KEY) !== "0", AC = null;
  function tono(f, t0, d, v, tipo, f2) {
    var o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + t0;
    o.type = tipo || "sine"; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + 0.03);
  }
  function sonar(k) {
    if (!sndOn) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === "suspended") AC.resume();
      if (k === "click") tono(600, 0, 0.05, 0.035, "triangle");
      else if (k === "tick") tono(880, 0, 0.07, 0.05, "triangle");
      else if (k === "untick") tono(420, 0, 0.07, 0.04, "triangle");
      else if (k === "salto") tono(260, 0, 0.22, 0.06, "sine", 620);
      else if (k === "hola") { tono(660, 0, 0.12, 0.05); tono(880, 0.13, 0.16, 0.05); }
      else if (k === "miau") { tono(720, 0, 0.18, 0.05, "triangle", 980); tono(980, 0.18, 0.28, 0.05, "triangle", 560); }
      else if (k === "festejo") { [523, 659, 784, 1047].forEach(function (f, i) { tono(f, i * 0.09, 0.35, 0.06); }); tono(1319, 0.4, 0.5, 0.05); }
      else if (k === "fuego") tono(180, 0, 0.3, 0.03, "sawtooth", 60);
      else tono(700, 0, 0.06, 0.04, "triangle");
    } catch (e) {}
  }
  function pintarBotonSonido() {
    var b = document.getElementById("admSonidoBtn");
    if (!b) return;
    b.textContent = sndOn ? "🔊" : "🔈";
    b.title = "Sonidos: " + (sndOn ? "prendidos (tocá para apagar)" : "apagados (tocá para prender)");
    b.setAttribute("aria-pressed", sndOn ? "true" : "false");
  }
  window.bcSonidoCambiar = function () { sndOn = !sndOn; ls(SND_KEY, sndOn ? "1" : "0"); pintarBotonSonido(); if (sndOn) sonar("tick"); };
  window.bcSonar = sonar;
  document.addEventListener("click", function (e) {
    var av = document.getElementById("adminView");
    if (!av || !av.contains(e.target) || e.target.closest(".bc-escena") || e.target.closest("#admSonidoBtn")) return;
    if (e.target.matches("input, label") || e.target.closest("label")) return;
    if (e.target.closest("button, a, .adm-tab, [onclick], select")) sonar("click");
  }, true);
  document.addEventListener("change", function (e) {
    var av = document.getElementById("adminView");
    if (av && av.contains(e.target) && e.target.type === "checkbox") sonar(e.target.checked ? "tick" : "untick");
  }, true);

  // ── Checklist, "al día" y racha ─────────────────────────────────
  function fechaKey(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function estado() {
    try {
      var total = CHECKLIST_ITEMS.length, done = CHECKLIST_ITEMS.filter(function (it) { return checklistItemDone(it.id); }).length;
      var c = typeof tareasHoyChecklist === "function" ? tareasHoyChecklist() : { atrasadas: [], hoy: [] };
      return { total: total, done: done, pendHoy: c.atrasadas.length + c.hoy.length, alDia: !c.atrasadas.length && !c.hoy.length };
    } catch (e) { return null; }
  }
  var RACHA_KEY = "ceot_racha_al_dia";
  function diasAlDia() { try { return JSON.parse(ls(RACHA_KEY) || "[]"); } catch (e) { return []; } }
  function registrarRacha(st) {
    if (!st || !st.alDia) return;
    var hoy = fechaKey(new Date()), l = diasAlDia();
    if (l.indexOf(hoy) < 0) { l.push(hoy); ls(RACHA_KEY, JSON.stringify(l.slice(-90))); }
  }
  function habilAnterior(d) { do { d = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1); } while (d.getDay() === 0 || d.getDay() === 6); return d; }
  function racha() {
    var l = diasAlDia(), d = new Date(), n = 0;
    if (l.indexOf(fechaKey(d)) < 0) d = habilAnterior(d);
    while (l.indexOf(fechaKey(d)) >= 0) { n++; d = habilAnterior(d); }
    return n;
  }
  function pintarRacha() {
    var el = document.getElementById("admHomeTareasBtn");
    if (!el || el.querySelector(".bc-racha")) return;
    var n = racha();
    if (n >= 2) el.insertAdjacentHTML("beforeend", ' <span class="bc-racha" title="Días hábiles seguidos con las tareas de hoy completas">🔥 ' + n + ' días al día</span>');
  }

  // ── Festejo ─────────────────────────────────────────────────────
  var COLORES = ["#e0115f", "#ffd23f", "#2f9e63", "#3a7bd5", "#141414", "#ff8a3d"];
  function festejo(titulo, sub) {
    var f = document.createElement("div");
    f.className = "bc-festejo"; f.setAttribute("aria-hidden", "true");
    var h = "";
    if (!REDUCE) for (var i = 0; i < 90; i++) {
      h += '<i class="bc-papel" style="left:' + (Math.random() * 100).toFixed(1) + '%;background:' + azar(COLORES)
        + ';--dx:' + Math.round(Math.random() * 160 - 80) + 'px;--r:' + Math.round(Math.random() * 900 + 200) + 'deg;--t:' + (2.2 + Math.random() * 1.6).toFixed(2)
        + 's;animation-delay:' + (Math.random() * 0.5).toFixed(2) + 's"></i>';
    }
    f.innerHTML = h + '<div class="bc-sello">' + esc(titulo) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>';
    document.body.appendChild(f);
    sonar("festejo");
    if (escena) { [planta, velador].forEach(function (w) { saltar(w); }); }
    setTimeout(function () { f.remove(); }, 4200);
  }
  window.bcFestejo = festejo;
  function envolver(nombre) {
    var orig = window[nombre];
    if (typeof orig !== "function" || orig._bc) return;
    var f = function () {
      var antes = estado(), r = orig.apply(this, arguments), despues = estado();
      if (antes && despues) {
        var mes = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"][new Date().getMonth()];
        if (despues.total && despues.done === despues.total && antes.done < antes.total) festejo("¡Mes completo!", "Checklist de " + mes + " terminado");
        else if (despues.alDia && !antes.alDia) festejo("¡Al día!", "No quedan tareas de hoy");
        registrarRacha(despues);
      }
      escenaActualizar();
      return r;
    };
    f._bc = true; window[nombre] = f;
  }
  if (typeof window.tareasHoyBotonRender === "function" && !window.tareasHoyBotonRender._bc) {
    var tbr = window.tareasHoyBotonRender;
    window.tareasHoyBotonRender = function () { var r = tbr.apply(this, arguments); registrarRacha(estado()); pintarRacha(); return r; };
    window.tareasHoyBotonRender._bc = true;
  }

  // ── Escena del piso ─────────────────────────────────────────────
  var escena = null, planta = null, velador = null, gato = null, ultimo = 0, rafId = 0, fuegosT = 0;
  var V = 30; // px por segundo
  function hoyEs() { var d = new Date(); return { m: d.getMonth() + 1, d: d.getDate(), h: d.getHours(), y: d.getFullYear() }; }
  function navidad() { var t = hoyEs(); return t.m === 12 || (t.m === 1 && t.d <= 6); }
  function anioNuevo() { var t = hoyEs(); return (t.m === 12 && t.d === 31) || (t.m === 1 && t.d === 1); }
  function nocheLampara() { var h = hoyEs().h; return h >= 18 || h < 7; }

  var PATAS = function (x1, x2, y, l) {
    return '<path class="bc-pata a" d="M' + x1 + ' ' + y + 'v' + l + 'h4"/><path class="bc-pata b" d="M' + x2 + ' ' + y + 'v' + l + 'h4"/>';
  };
  function plantaSVG(hojas, flor, gorro) {
    var tope = 102 - 14 - hojas * 10, h = "";
    for (var i = 0; i < hojas; i++) {
      var y = 102 - 12 - i * 10;
      h += i % 2 ? '<path d="M35 ' + y + 'c8-7 17-8 24-4-6 7-16 9-24 4z"/>' : '<path d="M35 ' + y + 'c-8-6-16-6-22-2 6 6 15 7 22 2z"/>';
    }
    var punta = flor
      ? '<g fill="#fff">' + [[0, -6], [6, -2], [4, 5], [-4, 5], [-6, -2]].map(function (p) { return '<circle cx="' + (35 + p[0]) + '" cy="' + (tope + p[1]) + '" r="4"/>'; }).join("")
        + '<circle cx="35" cy="' + tope + '" r="3" fill="#ffd23f"/></g>'
      : '<path d="M35 ' + (tope + 4) + 'c3-10 10-16 18-17-2 9-9 15-18 17z"/>';
    var g = gorro ? '<path d="M27 ' + (tope - 3) + 'L36 ' + (tope - 21) + 'L44 ' + (tope - 3) + 'z" fill="#d9372b"/><path d="M25 ' + (tope - 3) + 'h21" stroke-width="5" stroke="#fff"/><path d="M25 ' + (tope - 5.5) + 'h21M25 ' + (tope - .5) + 'h21"/><circle cx="36" cy="' + (tope - 22) + '" r="3" fill="#fff"/>' : '';
    return '<svg width="70" height="150" viewBox="0 0 70 150" fill="none" stroke="#141414" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
      + '<g class="bc-cuerpo">' + PATAS(28, 42, 131, 11)
      + '<g class="bc-hojas" fill="#fff"><path d="M35 102V' + (tope + 4) + '"/>' + h + punta + g + '</g>'
      + '<path d="M20 102h30l-3 29H23z" fill="#fff"/><path d="M18 102h34"/>'
      + '<g class="bc-ojos"><circle cx="38" cy="114" r="1.6" fill="#141414"/><circle cx="44" cy="114" r="1.6" fill="#141414"/></g>'
      + '<path class="bc-boca" d="M38 120q3 2 6 0"/></g></svg>';
  }
  function lamparaSVG(xmas) {
    var guir = xmas ? '<g class="bc-guirnalda"><path d="M30 52c-6 6 6 10 0 16s6 10 0 16-6 10 0 16 6 10 0 16" stroke-width="1.2"/>'
      + [[27, 58, "#e0115f"], [33, 70, "#ffd23f"], [27, 84, "#2f9e63"], [33, 98, "#3a7bd5"], [27, 112, "#e0115f"], [33, 124, "#ffd23f"]].map(function (c) { return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="2.4" fill="' + c[2] + '" stroke-width="1"/>'; }).join("") + '</g>' : '';
    return '<svg width="60" height="160" viewBox="0 0 60 160" fill="none" stroke="#141414" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
      + '<g class="bc-luz" stroke="none"><path d="M14 40h32l40 112H-26z" fill="rgba(255,205,120,.32)"/><ellipse cx="30" cy="152" rx="48" ry="6" fill="rgba(255,190,90,.35)"/></g>'
      + '<g class="bc-cuerpo">' + PATAS(24, 36, 139, 13)
      + '<path d="M30 40v96M16 140c4-3 24-3 28 0"/><path d="M18 140h24"/>' + guir
      + '<path d="M14 40 22 6h16l8 34z" fill="#fff"/>'
      + '<g class="bc-ojos"><circle cx="32" cy="24" r="1.6" fill="#141414"/><circle cx="38" cy="24" r="1.6" fill="#141414"/></g>'
      + '<path class="bc-boca" d="M32 30q3 2 6 0"/><ellipse class="bc-boca-bostezo" cx="35" cy="31" rx="2.6" ry="3.6" fill="#141414"/></g></svg>';
  }
  function gatoSVG() {
    return '<svg width="72" height="46" viewBox="0 0 72 46" fill="none" stroke="#141414" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
      + '<path d="M62 38c8 0 8-10 1-10" />'
      + '<path d="M10 38c0-12 12-19 27-19s25 6 25 15c0 5-5 6-12 6H16c-5 0-6-1-6-2z" fill="#fff"/>'
      + '<g class="bc-dormido"><path d="M6 30l2-10 6 6M22 30l-2-10-6 6" fill="#fff"/><circle cx="14" cy="33" r="9" fill="#fff"/><path d="M9 33q2 2 4 0M16 33q2 2 4 0"/>'
      + '<text class="bc-zzz" x="26" y="16" stroke="none">z</text></g>'
      + '<g class="bc-despierto"><path d="M6 17l2-11 6 6M22 17l-2-11-6 6" fill="#fff"/><circle cx="14" cy="20" r="9" fill="#fff"/>'
      + '<circle cx="11" cy="19" r="1.8" fill="#141414"/><circle cx="17.5" cy="19" r="1.8" fill="#141414"/><path d="M12 24q2 2 2.5 0q.5 2 2.5 0"/></g></svg>';
  }
  function globo(w, txt, ms) {
    var g = w.el.querySelector(".bc-globo");
    if (g) g.remove();
    g = document.createElement("div"); g.className = "bc-globo"; g.textContent = txt;
    w.el.appendChild(g);
    clearTimeout(w.tg); w.tg = setTimeout(function () { g.remove(); }, ms || 2600);
  }
  function saltar(w) {
    if (!w) return;
    w.el.classList.remove("salta"); void w.el.offsetWidth; w.el.classList.add("salta");
    setTimeout(function () { w.el.classList.remove("salta"); }, 600);
  }
  function frasePlanta() {
    var st = estado();
    if (!st) return "¡Hola!";
    if (st.total && st.done === st.total) return azar(["¡Florecí! Mes completo", "Checklist terminado, ¡qué lindo!"]);
    return azar(["Voy " + st.done + " de " + st.total + " tareas del mes", "Me faltan " + (st.total - st.done) + " tildes para florecer", "Regame con tildes 🌱"]);
  }
  function fraseVelador() {
    var st = estado(), h = hoyEs().h, r = racha(), op = [];
    if (st) op.push(st.pendHoy ? "Te quedan " + st.pendHoy + " tarea" + (st.pendHoy === 1 ? "" : "s") + " de hoy" : "¡Hoy estás al día!");
    if (r >= 2) op.push("Llevás " + r + " días al día 🔥");
    if (h >= 18) op.push("Ya es tarde… ¿cerramos?"); else if (h < 11) op.push("¡Buen día, Marcelo!");
    if (navidad()) op.push("¡Felices fiestas!");
    return azar(op.length ? op : ["¡Hola!"]);
  }
  var SALUDOS = [["¡Hola!", "¡Buenas!"], ["¿Todo bien?", "¡Todo al día!"], ["¿Un café?", "¡Dale!"], ["¡Qué calor!", "Riego doble hoy"], ["¿Cobraron las obras sociales?", "Algunas…"]];
  function saludoPar() {
    var t = hoyEs();
    if (t.m === 12 && t.d === 31) return ["¡Feliz " + (t.y + 1) + "!", "¡Salud!"];
    if (t.m === 1 && t.d === 1) return ["¡Feliz " + t.y + "!", "¡Feliz año!"];
    if (t.m === 12 && (t.d === 24 || t.d === 25)) return ["¡Feliz Navidad!", "¡Jo jo jo!"];
    return azar(SALUDOS);
  }
  function caminante(clase, svg) {
    var el = document.createElement("div");
    el.className = "bc-fig " + clase;
    el.innerHTML = '<div class="bc-voltea">' + svg + '</div>';
    escena.appendChild(el);
    return { el: el, vol: el.firstChild, x: 0, dir: 1, est: "anda", hasta: 0, clave: "" };
  }
  function escenaActualizar() {
    if (!escena || !escena.isConnected) return;
    var st = estado(), p = st && st.total ? st.done / st.total : 0;
    var hojas = 1 + Math.round(p * 6), flor = !!(st && st.total && st.done === st.total), xmas = navidad();
    var k = hojas + "|" + flor + "|" + xmas;
    if (planta.clave !== k) { planta.clave = k; planta.vol.innerHTML = plantaSVG(hojas, flor, xmas && !flor); }
    if (velador.clave !== String(xmas)) { velador.clave = String(xmas); velador.vol.innerHTML = lamparaSVG(xmas); }
    velador.el.classList.toggle("prendido", nocheLampara());
  }
  function montarEscena(wrap) {
    escena = document.createElement("div");
    escena.className = "bc-escena"; escena.setAttribute("aria-hidden", "true");
    wrap.appendChild(escena);
    if (anioNuevo()) { var fu = document.createElement("div"); fu.className = "bc-fuegos"; escena.appendChild(fu); }
    gato = { el: document.createElement("div"), tg: 0 };
    gato.el.className = "bc-fig bc-gato"; gato.el.innerHTML = gatoSVG(); gato.el.style.left = "22%";
    escena.appendChild(gato.el);
    planta = caminante("bc-planta", ""); velador = caminante("bc-velador", "");
    var W = escena.clientWidth || 1000;
    planta.x = 30; planta.dir = 1; velador.x = Math.max(W - 110, W / 2 + 20); velador.dir = -1;
    escenaActualizar();
    [[planta, frasePlanta], [velador, fraseVelador]].forEach(function (par) {
      par[0].el.addEventListener("click", function () {
        saltar(par[0]); sonar("salto"); globo(par[0], par[1]());
        par[0].est = "quieto"; par[0].hasta = performance.now() + 2600;
      });
    });
    var dormir = 0;
    function despertar() {
      if (gato.el.classList.contains("despierto")) return;
      gato.el.classList.add("despierto"); sonar("miau");
      globo(gato, azar(["¡Miau!", "Mrrr… ¿ya cobramos?", "¡Miau! ¿Hay atún?"]), 2400);
      clearTimeout(dormir); dormir = setTimeout(function () { gato.el.classList.remove("despierto"); }, 3600);
    }
    gato.el.addEventListener("mouseenter", despertar);
    gato.el.addEventListener("click", despertar);
    ultimo = performance.now();
    cancelAnimationFrame(rafId); rafId = requestAnimationFrame(paso);
  }
  function limites(w, W) { return w === planta ? [30, W / 2 - 75] : [W / 2 + 15, W - 110]; }
  function paso(t) {
    if (!escena || !escena.isConnected) { escena = null; return; }
    rafId = requestAnimationFrame(paso);
    var dt = Math.min(0.1, (t - ultimo) / 1000); ultimo = t;
    if (!document.body.classList.contains("adm-boceto")) return;
    var W = escena.clientWidth;
    if (!W) return;
    [planta, velador].forEach(function (w) {
      var lim = limites(w, W), medio = w === planta ? lim[1] : lim[0], otro = w === planta ? velador : planta;
      if (REDUCE) { w.x = w === planta ? lim[0] : lim[1]; w.est = "quieto"; }
      else if (w.est === "anda") {
        w.x += w.dir * V * dt;
        if (w.x >= lim[1] || w.x <= lim[0]) {
          w.x = Math.max(lim[0], Math.min(lim[1], w.x));
          var llegoAlMedio = Math.abs(w.x - medio) < 1;
          if (llegoAlMedio && otro.est === "espera") {
            var par = saludoPar(); sonar("hola");
            globo(planta, par[0], 2200); setTimeout(function () { globo(velador, par[1], 2000); }, 450);
            planta.est = velador.est = "saluda"; planta.hasta = velador.hasta = t + 2600;
          } else if (llegoAlMedio) { w.est = "espera"; w.hasta = t + 5000; }
          else { w.est = "quieto"; w.hasta = t + 1200; w.vuelta = true; }
        }
      } else if (t >= w.hasta && w.est !== "anda") {
        if (w.est === "espera" || w.est === "saluda" || w.vuelta) { w.dir = w.x > (lim[0] + lim[1]) / 2 ? -1 : 1; w.vuelta = false; }
        w.est = "anda";
      }
      w.el.classList.toggle("anda", w.est === "anda" && !REDUCE);
      w.el.style.transform = "translateX(" + w.x.toFixed(1) + "px)";
      w.vol.style.transform = "scaleX(" + (w.dir < 0 ? -1 : 1) + ")";
    });
    // Fuegos artificiales el 31/12 y el 1/1.
    var fu = escena.querySelector(".bc-fuegos");
    if (fu && !REDUCE && t > fuegosT) {
      fuegosT = t + 1300 + Math.random() * 900;
      var x = 10 + Math.random() * 80, y = 15 + Math.random() * 45, col = azar(COLORES.slice(0, 4).concat(["#ff8a3d"])), h = "";
      for (var i = 0; i < 18; i++) {
        var a = i / 18 * Math.PI * 2, r = 40 + Math.random() * 25;
        h += '<i class="bc-chispa" style="left:' + x + '%;top:' + y + '%;background:' + col + ';--dx:' + Math.round(Math.cos(a) * r) + 'px;--dy:' + Math.round(Math.sin(a) * r) + 'px"></i>';
      }
      var b = document.createElement("div"); b.innerHTML = h; fu.appendChild(b);
      setTimeout(function () { b.remove(); }, 1500);
    }
  }
  // Cada minuto: el velador se prende o apaga con la hora y bosteza a la mañana.
  setInterval(function () {
    if (!escena || !escena.isConnected) return;
    escenaActualizar();
    var h = hoyEs().h;
    if (!REDUCE && h >= 7 && h < 11 && Math.random() < 0.5) {
      velador.el.classList.add("bosteza");
      if (Math.random() < 0.4) globo(velador, "¡Aaah… buen día!", 2200);
      setTimeout(function () { velador.el.classList.remove("bosteza"); }, 2300);
    }
  }, 60000);

  // ── Números que cuentan ─────────────────────────────────────────
  var vistos = {}, MS_REPETIR = 20000, DUR = 700;
  var RE = /\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/;
  function contar(el) {
    if (REDUCE || el._contado || el.children.length) return;
    el._contado = true;
    var txt = el.textContent, m = RE.exec(txt);
    if (!m) return;
    var ahora = Date.now();
    if (vistos[txt] && ahora - vistos[txt] < MS_REPETIR) return;
    vistos[txt] = ahora;
    var num = m[0], dec = (num.split(",")[1] || "").length;
    var fin = parseFloat(num.replace(/\./g, "").replace(",", "."));
    if (!isFinite(fin) || fin === 0) return;
    var antes = txt.slice(0, m.index), despues = txt.slice(m.index + num.length);
    var nf = new Intl.NumberFormat("es-AR", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: num.indexOf(".") >= 0 });
    var t0 = performance.now();
    function cuadro(t) {
      if (!el.isConnected) return;
      var k = Math.min(1, (t - t0) / DUR), e = 1 - Math.pow(1 - k, 3);
      el.textContent = k < 1 ? antes + nf.format(fin * e) + despues : txt;
      if (k < 1) requestAnimationFrame(cuadro); else delete el._valorFinal;
    }
    el._valorFinal = txt; // para quien lea la pantalla a mitad de la cuenta (exportar-modulo.js)
    el.textContent = antes + nf.format(0) + despues;
    requestAnimationFrame(cuadro);
  }

  // ── Pantalla nueva: tarjetas una tras otra y barras que se llenan ──
  var ultimaPantalla = "", ultimaPantallaT = 0;
  var TARJETAS = ".adm-home-hud, .adm-home-tile-retro, .adm-kpi, .deb-stat, .sd-acc, .adm-table-wrap, .home-mod";
  function pantallaNueva(c) {
    if (REDUCE) return;
    var h = c.querySelector("h1, h2, .adm-sec-title"), firma = h ? h.textContent.trim().slice(0, 60) : "";
    var ahora = Date.now();
    if (firma === ultimaPantalla && ahora - ultimaPantallaT < 30000) return;
    ultimaPantalla = firma; ultimaPantallaT = ahora;
    // En el Inicio entran las tarjetas; en el resto de las pantallas, los
    // bloques de primer nivel del módulo (bajando mientras haya un solo envoltorio).
    var lista = Array.prototype.slice.call(c.querySelectorAll(TARJETAS));
    if (!lista.length) {
      var bloques = Array.prototype.filter.call(c.children, function (el) { return !/^(STYLE|SCRIPT)$/.test(el.tagName); });
      while (bloques.length === 1 && bloques[0].children.length > 1) bloques = Array.prototype.slice.call(bloques[0].children);
      lista = bloques;
    }
    var anim = [];
    lista.slice(0, 36).forEach(function (el, i) { el.style.setProperty("--i", i); el.classList.add("bc-entra"); anim.push(el); });
    setTimeout(function () { anim.forEach(function (el) { el.classList.remove("bc-entra"); }); }, 2600);
  }

  // Barras de progreso (un div vacío de 3 a 16 px de alto con ancho en %):
  // se llenan cuando aparecen. Igual que los números, la misma barra (mismo
  // estilo) no se vuelve a animar en 20 segundos aunque se redibuje.
  var barrasVistas = {};
  function barras(c) {
    if (REDUCE) return;
    var ahora = Date.now();
    Array.prototype.slice.call(c.querySelectorAll('[style*="width:"]'), 0, 400).forEach(function (el) {
      if (el._barra) return;
      el._barra = true;
      var st = el.getAttribute("style") || "";
      if (!/width:\s*\d+(\.\d+)?%/.test(st) || el.children.length || el.textContent.trim()) return;
      var hgt = el.offsetHeight;
      if (hgt < 3 || hgt > 16) return;
      if (barrasVistas[st] && ahora - barrasVistas[st] < MS_REPETIR) return;
      barrasVistas[st] = ahora;
      el.classList.add("bc-llena");
      setTimeout(function () { el.classList.remove("bc-llena"); }, 1400);
    });
  }

  // ── Observador de #adm-content ──────────────────────────────────
  var pendiente = false, cambioPantalla = false;
  function revisar() {
    pendiente = false;
    var c = document.getElementById("adm-content");
    if (!c) return;
    if (cambioPantalla) { cambioPantalla = false; pantallaNueva(c); }
    c.querySelectorAll(".num-cuenta, .adm-kpi-val, .deb-stat-val").forEach(contar);
    barras(c);
    var wrap = c.querySelector(".adm-home-retro-wrap");
    if (wrap && !wrap.querySelector(".bc-escena")) montarEscena(wrap);
    pintarRacha();
  }
  function iniciar() {
    pintarBotonSonido();
    envolver("admHomeChecklistToggle"); envolver("toggleChecklistItem");
    var c = document.getElementById("adm-content");
    if (!c) return;
    new MutationObserver(function (recs) {
      for (var i = 0; i < recs.length; i++) if (recs[i].target === c && recs[i].addedNodes.length) { cambioPantalla = true; break; }
      if (!pendiente) { pendiente = true; requestAnimationFrame(revisar); }
    }).observe(c, { childList: true, subtree: true });
    cambioPantalla = true; revisar();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
