// ══════ EXPORTAR UN MÓDULO COMO PÁGINA SUELTA (22/12/2026) ═════════
// Pedido de Marcelo: poder sacar cada módulo por separado "en el mismo formato
// que se encuentran hoy". El botón "Exportar" del encabezado baja un .html
// autónomo con lo que se está viendo: mismos estilos, sin login y sin conexión.
//
// Es una foto: no lleva scripts (la CSP del archivo además los bloquea), los
// botones y campos se ven pero no hacen nada, y no se actualiza. Lo que en
// pantalla está oculto (otras pestañas, avisos) NO va en el archivo; lo que
// está en un desplegable cerrado sí, y se puede abrir.

function expModEsc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function expModTitulo() {
  var act = document.querySelector("#admSidenav .adm-sidenav-btn.active");
  var t = act ? act.textContent.trim() : "";
  // Lo ponen los módulos sin botón lateral ni título propio (admDesactivarSidebar lo limpia).
  if (!t) t = document.getElementById("adminView").getAttribute("data-modulo") || "";
  if (!t) {
    // Módulos sin botón en el menú lateral (Premios, Aguinaldo…): su primer título.
    var h = document.querySelector("#adm-content h1, #adm-content h2, #adm-content h3, #adm-content .adm-sec-title");
    t = h ? h.textContent.trim() : "";
  }
  return t.replace(/\s+/g, " ").replace(/^[^0-9A-Za-zÀ-ÿ]+/, "").slice(0, 60).trim() || "Módulo";
}

function expModArchivo(titulo, d) {
  var pad = function (n) { return String(n).padStart(2, "0"); };
  var slug = titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return "ceot-" + (slug || "modulo") + "-" + d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + ".html";
}

function expModCss() {
  var css = "";
  Array.prototype.forEach.call(document.styleSheets, function (s) {
    try { Array.prototype.forEach.call(s.cssRules, function (r) { css += r.cssText + "\n"; }); }
    catch (e) {} // hoja de otro dominio: el navegador no deja leerla
  });
  return css.replace(/<\/style/gi, "<\\/style");
}

// Copia un elemento con el estado que tiene en pantalla: lo escrito en los
// campos, los tildes, los gráficos (canvas) y sin lo que está oculto.
function expModClonar(raiz) {
  var copia = raiz.cloneNode(true);
  var orig = [raiz].concat(Array.prototype.slice.call(raiz.querySelectorAll("*")));
  var cop = [copia].concat(Array.prototype.slice.call(copia.querySelectorAll("*")));
  var sacar = [];
  orig.forEach(function (o, i) {
    var c = cop[i], tag = o.tagName.toLowerCase();
    if (/^(script|iframe|noscript|object|embed)$/.test(tag)) { sacar.push(c); return; }
    // <option> no se dibuja como elemento propio, y lo de un <details> cerrado
    // puede figurar oculto según el navegador: esos se quedan.
    if (tag !== "option" && tag !== "optgroup" && tag !== "style" && getComputedStyle(o).display === "none"
        && !(o.parentElement && o.parentElement.closest("details:not([open])"))) { sacar.push(c); return; }
    // Número que todavía está "contando" (movimiento.js): va el valor real, no el intermedio.
    if (o._valorFinal) c.textContent = o._valorFinal;
    if (tag === "canvas") {
      try {
        // Lo mismo con un gráfico a medio animar: se lo lleva a su estado final.
        var ch = typeof Chart !== "undefined" && Chart.getChart ? Chart.getChart(o) : null;
        if (ch) { ch.stop(); ch.update("none"); ch.draw(); }
        var img = document.createElement("img"), r = o.getBoundingClientRect();
        img.src = o.toDataURL("image/png");
        img.setAttribute("style", (o.getAttribute("style") || "") + ";width:" + Math.round(r.width) + "px;height:" + Math.round(r.height) + "px;max-width:100%");
        img.className = o.className;
        c.parentNode.replaceChild(img, c);
      } catch (e) {}
      return;
    }
    if (tag === "input") {
      if (o.type === "checkbox" || o.type === "radio") {
        if (o.checked) c.setAttribute("checked", ""); else c.removeAttribute("checked");
      } else if (o.type === "password") c.removeAttribute("value");
      else if (o.type !== "file") c.setAttribute("value", o.value);
    } else if (tag === "textarea") c.textContent = o.value;
    else if (tag === "select") {
      Array.prototype.forEach.call(o.options, function (op, j) {
        if (op.selected) c.options[j].setAttribute("selected", ""); else c.options[j].removeAttribute("selected");
      });
    } else if (tag === "a") {
      if (/^https?:$/.test(o.protocol)) c.setAttribute("href", o.href); else c.removeAttribute("href");
      c.setAttribute("target", "_blank"); c.setAttribute("rel", "noopener");
    }
    if (/^(input|textarea|select|button)$/.test(tag)) c.setAttribute("tabindex", "-1");
    Array.prototype.slice.call(c.attributes).forEach(function (a) {
      if (/^on/i.test(a.name) || a.name === "contenteditable") c.removeAttribute(a.name);
    });
  });
  sacar.forEach(function (c) { if (c.parentNode) c.parentNode.removeChild(c); });
  return copia;
}

// Las imágenes van adentro del archivo; si alguna no se puede bajar, queda el link.
function expModImagenes(cont) {
  return Promise.all(Array.prototype.map.call(cont.querySelectorAll("img[src]"), function (img) {
    if (/^data:/.test(img.getAttribute("src"))) return null;
    var url = img.src;
    img.setAttribute("src", url);
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(function (b) {
      return new Promise(function (ok) {
        var fr = new FileReader();
        fr.onload = function () { img.setAttribute("src", fr.result); ok(); };
        fr.onerror = function () { ok(); };
        fr.readAsDataURL(b);
      });
    }).catch(function () {});
  }));
}

function expModAtributos(el) {
  return Array.prototype.map.call(el.attributes, function (a) {
    return /^on/i.test(a.name) ? "" : " " + a.name + '="' + expModEsc(a.value) + '"';
  }).join("");
}

function expModHtml() {
  var ahora = new Date(), titulo = expModTitulo();
  var content = expModClonar(document.getElementById("adm-content"));
  content.classList.remove("page-turning");
  return expModImagenes(content).then(function () {
    var fecha = ahora.toLocaleDateString("es-AR") + " " + ahora.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
    var vista = document.getElementById("adminView");
    var html = "<!DOCTYPE html>\n<html" + expModAtributos(document.documentElement) + '><head><meta charset="utf-8">'
      + '<meta http-equiv="Content-Security-Policy" content="script-src \'none\'; object-src \'none\'">'
      + '<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">'
      + "<title>" + expModEsc(titulo) + " · CEOT</title><style>" + expModCss() + "</style><style>"
      + "*,*::before,*::after{animation:none!important;transition:none!important}"
      + "#adm-content button,#adm-content input,#adm-content select,#adm-content textarea,#adm-content label{pointer-events:none!important}"
      + "#adm-content [draggable]{cursor:default!important}"
      + "</style></head><body" + expModAtributos(document.body) + ">"
      + "<div" + expModAtributos(vista) + '><div class="adm-header"><div class="ph-left"><div class="ph-avatar ph-seal">CEOT</div>'
      + '<div class="ph-info"><h3 class="adm-masthead-title">' + expModEsc(titulo) + "</h3><p>Exportado el " + expModEsc(fecha) + " · solo lectura</p></div></div></div>"
      + '<div class="adm-layout"><div class="adm-main"><div class="adm-card">' + content.outerHTML + "</div></div></div>"
      + '<div class="adm-footer">CEOT · Informe administrativo interno</div></div></body></html>';
    // La sesión nunca sale en el archivo (algún link podría llevar el token).
    if (typeof AUTH_TOKEN !== "undefined" && AUTH_TOKEN) {
      html = html.split(AUTH_TOKEN).join("").split(encodeURIComponent(AUTH_TOKEN)).join("");
    }
    return { html: html, archivo: expModArchivo(titulo, ahora) };
  });
}

function exportarModulo() {
  var btn = document.getElementById("admExportBtn");
  if (btn) btn.disabled = true;
  return Promise.resolve().then(expModHtml).then(function (r) {
    var url = URL.createObjectURL(new Blob([r.html], { type: "text/html;charset=utf-8" }));
    var a = document.createElement("a");
    a.href = url; a.download = r.archivo;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }).catch(function (e) {
    alert("No se pudo exportar este módulo: " + e.message);
  }).then(function () { if (btn) btn.disabled = false; });
}
