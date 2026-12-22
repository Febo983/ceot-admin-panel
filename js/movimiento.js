// ══════ MOVIMIENTO DEL PANEL (22/12/2026) ══════════════════════════
// Números que cuentan: los importes y totales de las tarjetas suben desde
// cero hasta su valor cuando aparecen. Toma los elementos con clase
// .num-cuenta y los valores de .adm-kpi-val y .deb-stat-val.
// - Solo anima elementos cuyo contenido es texto plano (sin etiquetas
//   adentro), y respeta el formato que ya tenía ("$ 1.234.567", "27", "12,5 %").
// - Los módulos se vuelven a dibujar seguido (cambio de mes, cada tecla):
//   un mismo texto no se vuelve a animar en 20 segundos, así no "parpadea".
// - Con "reducir movimiento" en el sistema no hace nada.
// La planta y el velador que caminan, y la respuesta al tocar, son CSS
// (index.html, buscá bcCamina y "Respuesta al tocar").
(function () {
  if (!window.matchMedia || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
  var SEL = ".num-cuenta, .adm-kpi-val, .deb-stat-val";
  var vistos = {};        // texto → momento en que se animó
  var MS_REPETIR = 20000, DUR = 700;
  var RE = /\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/;

  function contar(el) {
    if (el._contado || el.children.length) return;
    el._contado = true;
    var txt = el.textContent, m = RE.exec(txt);
    if (!m) return;
    var ahora = Date.now();
    if (vistos[txt] && ahora - vistos[txt] < MS_REPETIR) return;
    vistos[txt] = ahora;
    var num = m[0], dec = (num.split(",")[1] || "").length;
    var fin = parseFloat(num.replace(/\./g, "").replace(",", "."));
    if (!isFinite(fin) || fin === 0) return;
    var conMiles = num.indexOf(".") >= 0;
    var antes = txt.slice(0, m.index), despues = txt.slice(m.index + num.length);
    var nf = new Intl.NumberFormat("es-AR", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: conMiles });
    var t0 = performance.now();
    function paso(t) {
      if (!el.isConnected) return;
      var k = Math.min(1, (t - t0) / DUR), e = 1 - Math.pow(1 - k, 3);
      el.textContent = k < 1 ? antes + nf.format(fin * e) + despues : txt;
      if (k < 1) requestAnimationFrame(paso);
    }
    el.textContent = antes + nf.format(0) + despues;
    requestAnimationFrame(paso);
  }

  var pendiente = false;
  function revisar() {
    pendiente = false;
    var c = document.getElementById("adm-content");
    if (c) c.querySelectorAll(SEL).forEach(contar);
  }
  function iniciar() {
    var c = document.getElementById("adm-content");
    if (!c) return;
    new MutationObserver(function () {
      if (!pendiente) { pendiente = true; requestAnimationFrame(revisar); }
    }).observe(c, { childList: true, subtree: true });
    revisar();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar); else iniciar();
})();
