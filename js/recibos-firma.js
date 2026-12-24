// ═══════════════════════════════════════════════════════════════════
// recibos-firma.js — agrega la firma del EMPLEADOR (Labayen) a los recibos de
// sueldo que manda el estudio. Pedido de Marcelo, 24/12/2026.
//
//   · Va en el espacio del empleador. El del empleado queda libre: lo firma
//     cada persona, es su constancia de que recibió el recibo.
//   · Se firman solo las hojas que dicen DUPLICADO (ahí está "Firma Empleador"),
//     siempre a la misma altura. Se puede mover, o elegir hoja por hoja.
//   · La firma y los recibos no salen de esta computadora: la imagen queda en
//     localStorage SIN syncPush, y nunca va en el código (el sitio es público).
//   · Se estampa con pdf-lib sobre el PDF original, sin volver a escanearlo.
// ═══════════════════════════════════════════════════════════════════

var RF_KEY = "ceot_recibos_firma_local";   // { img, texto, pos } — solo en esta PC, no se sincroniza
var RF_PDFLIB = "https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js";
var RF_POS = { x: 0.587, y: 0.86, w: 0.222 };      // sobre "Firma Empleador" del recibo del estudio
var RF_COPIA = [0.80, 0.918, 0.172, 0.040];        // donde dice ORIGINAL / DUPLICADO [x, y, ancho, alto]
var RF = null;   // { archivos:[{nombre, bytes, pdf}], pags:[{a, p, no, pos, copia}], i, sello, solo, leyendo }

function rfCfg() { try { return JSON.parse(localStorage.getItem(RF_KEY) || "{}") || {}; } catch (e) { return {}; } }
function rfGuardarCfg(c) {
  try { localStorage.setItem(RF_KEY, JSON.stringify(c)); return true; }
  catch (e) { alert("No hay lugar en este navegador para recordar la firma: la vas a tener que cargar cada vez."); return false; }
}
function rfPdfLib() {
  if (window.PDFLib) return Promise.resolve();
  return new Promise(function (ok, mal) {
    var s = document.createElement("script");
    s.src = RF_PDFLIB; s.crossOrigin = "anonymous";
    s.integrity = "sha384-weMABwrltA6jWR8DDe9Jp5blk+tZQh7ugpCsF3JwSA53WZM9/14PjS5LAJNHNjAI";
    s.onload = ok; s.onerror = function () { s.remove(); mal(new Error("no se pudo cargar el editor de PDF; revisá la conexión")); };
    document.head.appendChild(s);
  });
}
function rfImagen(src) {
  return new Promise(function (ok, mal) {
    var i = new Image();
    i.onload = function () { ok(i); };
    i.onerror = function () { mal(new Error("no se pudo leer la imagen (usá PNG o JPG)")); };
    i.src = src;
  });
}

// Foto o escaneo de la firma → tinta sobre fondo transparente, recortada.
// El papel se toma como el tono más común de los claros.
async function rfLimpiarFirma(file) {
  var url = URL.createObjectURL(file), im;
  try { im = await rfImagen(url); } finally { URL.revokeObjectURL(url); }
  var k = Math.min(1, 1000 / Math.max(im.width, im.height)), w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
  var c = document.createElement("canvas"); c.width = w; c.height = h;
  var x = c.getContext("2d"); x.drawImage(im, 0, 0, w, h);
  var d = x.getImageData(0, 0, w, h), p = d.data, hist = new Array(256).fill(0), i, l;
  var lum = function (j) { return Math.round(p[j] * 0.3 + p[j + 1] * 0.59 + p[j + 2] * 0.11); };
  for (i = 0; i < p.length; i += 4) if (p[i + 3] > 200) hist[lum(i)]++;
  var papel = 255, mejor = -1;
  for (l = 110; l < 256; l++) if (hist[l] > mejor) { mejor = hist[l]; papel = l; }
  var claro = papel * 0.82, oscuro = papel * 0.55, x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (i = 0; i < p.length; i += 4) {
    var a = Math.max(0, Math.min(1, (claro - lum(i)) / (claro - oscuro))) * p[i + 3];
    p[i + 3] = a;
    if (a > 90) { var px = (i / 4) % w, py = Math.floor(i / 4 / w); if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; }
  }
  if (x1 - x0 < 10 || y1 - y0 < 5) throw new Error("no se distingue la firma: probá con tinta oscura sobre papel blanco");
  x.putImageData(d, 0, 0);
  var r = document.createElement("canvas"); r.width = x1 - x0 + 1; r.height = y1 - y0 + 1;
  r.getContext("2d").drawImage(c, -x0, -y0);
  return r.toDataURL("image/png");
}

// La primera versión ponía "Labayen / Empleador" abajo: el sello ya lo dice.
// Se saca sin que el sello cambie de altura.
function rfSinTextoViejo() {
  var c = rfCfg();
  if (c.texto !== "Labayen\nEmpleador") return;
  c.texto = "";
  if (c.pos) c.pos.y -= c.pos.w * (138 / 900) / 2 / 1.414;
  rfGuardarCfg(c);
}
function rfPosGral() { return rfCfg().pos || RF_POS; }

// Firma + aclaración en una sola imagen: lo que se ve es lo que se estampa.
async function rfSello(cfg) {
  if (!cfg.img) return null;
  var im = await rfImagen(cfg.img), W = 900, hF = Math.min(W * im.height / im.width, 420), wF = hF * im.width / im.height;
  var lineas = String(cfg.texto || "").split("\n").map(function (t) { return t.trim(); }).filter(Boolean);
  var c = document.createElement("canvas"); c.width = W; c.height = Math.round(hF + (lineas.length ? 14 + lineas.length * 62 : 0));
  var x = c.getContext("2d");
  x.drawImage(im, (W - wF) / 2, 0, wF, hF);
  x.fillStyle = "#111"; x.textAlign = "center"; x.textBaseline = "top";
  lineas.forEach(function (t, i) {
    var tam = 50; x.font = tam + "px Helvetica, Arial, sans-serif";
    while (tam > 18 && x.measureText(t).width > W - 10) { tam -= 2; x.font = tam + "px Helvetica, Arial, sans-serif"; }
    x.fillText(t, W / 2, hF + 14 + i * 62);
  });
  return { url: c.toDataURL("image/png"), prop: c.height / W };
}

// ── Ventana ──
function rfAbrir() {
  rfCerrar();
  if (!window.pdfjsLib) { alert("No se pudo cargar el lector de PDF. Revisá la conexión y recargá."); return; }
  RF = { archivos: [], pags: [], i: 0, sello: null, solo: false };
  var ov = document.createElement("div");
  ov.id = "rfOverlay";
  ov.innerHTML = '<style>#rfOverlay{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:14px}' +
    '#rfCaja{background:#fffaf1;color:#20241f;border-radius:12px;padding:16px 18px;max-width:1080px;width:100%;max-height:94vh;overflow:auto;font-size:.8rem;display:grid;grid-template-columns:290px minmax(0,1fr);gap:18px}' +
    '#rfCaja h3{margin:0 0 4px;font-size:1rem}#rfCaja .rf-paso{margin-top:14px;font-weight:700}#rfCaja textarea{width:100%;font:inherit;box-sizing:border-box;margin-top:4px}' +
    '#rfCaja .rf-sub{color:rgba(32,36,31,.65);font-size:.72rem;margin:3px 0 6px}#rfFirmaVer{max-width:100%;max-height:90px;display:block;background:#fff;border:1px solid rgba(32,36,31,.15);margin:6px 0;padding:4px;box-sizing:border-box}' +
    '#rfHoja{position:relative;background:#fff;border:1px solid rgba(32,36,31,.25);cursor:crosshair;touch-action:none}#rfHoja canvas{display:block;width:100%}' +
    '#rfSelloVer{position:absolute;cursor:move;outline:1px dashed #1d4ed8;user-select:none;-webkit-user-drag:none}' +
    '#rfNav{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px}@media(max-width:760px){#rfCaja{grid-template-columns:minmax(0,1fr)}}</style>' +
    '<div id="rfCaja" role="dialog" aria-label="Firmar recibos"><div>' +
      '<h3>✍ Firmar recibos (empleador)</h3><div class="rf-sub">Todo queda en esta computadora: ni los recibos ni la firma se suben.</div>' +
      '<div class="rf-paso">1. Firma del empleador</div><div id="rfFirma"></div>' +
      '<div class="rf-paso">Texto debajo (opcional)</div><textarea id="rfTexto" rows="2" oninput="rfTexto(this.value)"></textarea>' +
      '<div class="rf-paso">2. Recibos del estudio</div><button class="gp-btn pri" style="margin-top:6px" onclick="document.getElementById(\'rfPdf\').click()">📄 Elegir PDF</button>' +
      '<input type="file" id="rfPdf" accept="application/pdf" multiple style="display:none" onchange="rfPdfs(this.files);this.value=\'\'"><div id="rfArch" class="rf-sub"></div>' +
      '<div class="rf-paso">3. Lugar de la firma</div><div id="rfAyuda" class="rf-sub"></div>' +
      '<label>Tamaño <input type="range" id="rfTam" min="8" max="45" step="0.5" oninput="rfTam(+this.value)" style="width:170px;vertical-align:middle"></label>' +
      '<div style="display:flex;gap:8px;margin-top:18px"><button class="gp-btn pri" id="rfBajar" onclick="rfBajar()">⬇ Bajar firmado</button><button class="gp-btn" onclick="rfCerrar()">Cerrar</button></div>' +
      '<div id="rfFalta" class="rf-sub"></div></div>' +
    '<div><div id="rfNav"></div><div id="rfHoja" style="display:none"><canvas></canvas><img id="rfSelloVer" alt="Firma" draggable="false" style="display:none"></div></div></div>' +
    '<input type="file" id="rfImg" accept="image/png,image/jpeg" style="display:none" onchange="rfCargarFirma(this.files[0]);this.value=\'\'">';
  document.body.appendChild(ov);
  rfSinTextoViejo();
  document.getElementById("rfTexto").value = rfCfg().texto || "";
  document.getElementById("rfTam").value = rfPosGral().w * 100;
  rfConectar();
  rfActualizarSello();
}
function rfCerrar() { var ov = document.getElementById("rfOverlay"); if (ov) ov.remove(); RF = null; }
function rfTextoAct() { return document.getElementById("rfTexto").value; }

async function rfActualizarSello() {
  var cfg = rfCfg(), yo = RF, vez = (RF.vez = (RF.vez || 0) + 1);
  if (RF.img === undefined) RF.img = cfg.img || null;
  var s = await rfSello({ img: RF.img, texto: rfTextoAct() }).catch(function () { return null; });
  if (RF !== yo || yo.vez !== vez) return;
  RF.sello = s;
  document.getElementById("rfFirma").innerHTML = (RF.img ? '<img id="rfFirmaVer" alt="Firma cargada">' : '<div class="rf-sub">Foto o escaneo: tinta oscura sobre papel blanco. El fondo se saca solo.</div>') +
    '<button class="gp-btn' + (RF.img ? '' : ' pri') + '" onclick="document.getElementById(\'rfImg\').click()">' + (RF.img ? 'Cambiar' : 'Cargar la firma') + '</button>' +
    (RF.img ? ' <button class="gp-btn" onclick="rfBorrarFirma()">Borrar de esta PC</button>' : '');
  if (RF.img) document.getElementById("rfFirmaVer").src = RF.img;
  rfPintar();
}
async function rfCargarFirma(file) {
  if (!file) return;
  try {
    var img = await rfLimpiarFirma(file);
    if (!RF) return;
    RF.img = img;
    rfGuardarCfg(Object.assign(rfCfg(), { img: img, texto: rfTextoAct() }));
    rfActualizarSello();
  } catch (e) { alert("Firma: " + (e && e.message || e)); }
}
function rfBorrarFirma() {
  if (!confirm("¿Borrar la firma guardada en esta computadora?")) return;
  var c = rfCfg(); delete c.img; rfGuardarCfg(c); RF.img = null; rfActualizarSello();
}
function rfTexto(t) { rfGuardarCfg(Object.assign(rfCfg(), { texto: t })); rfActualizarSello(); }

async function rfPdfs(files) {
  files = Array.prototype.slice.call(files || []);
  if (!files.length) return;
  var yo = RF, arch = [], pags = [];
  document.getElementById("rfArch").textContent = "⏳ Abriendo…";
  try {
    for (var f = 0; f < files.length; f++) {
      var bytes = new Uint8Array(await files[f].arrayBuffer());
      var pdf = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
      arch.push({ nombre: files[f].name, bytes: bytes, pdf: pdf });
      for (var p = 1; p <= pdf.numPages; p++) pags.push({ a: arch.length - 1, p: p, no: true, pos: null, copia: "" });
    }
  } catch (e) { if (RF === yo) document.getElementById("rfArch").textContent = ""; alert("No se pudo abrir el PDF: " + (e && e.message || e)); return; }
  if (RF !== yo) return;
  RF.archivos = arch; RF.pags = pags; RF.i = 0; RF.solo = false;
  document.getElementById("rfArch").textContent = arch.map(function (a) { return a.nombre; }).join(", ") + " · " + pags.length + (pags.length === 1 ? " página" : " páginas");
  rfHoja();
  rfBuscarDuplicados();
}

// ¿La hoja es ORIGINAL o DUPLICADO? El PDF puede traer texto o venir escaneado.
function rfTipoCopia(t) {
  t = String(t).toUpperCase().replace(/[^A-Z]/g, "");
  return /DUPLI|PLICAD/.test(t) ? "dup" : /ORIGI|RIGINA|GINAL/.test(t) ? "orig" : "";
}
async function rfBuscarDuplicados() {
  var yo = RF, pags = RF.pags, ws = [], sig = 0, hechas = 0, sigue = function () { return RF === yo && yo.pags === pags; };
  yo.leyendo = "Buscando los duplicados…"; rfPintar();
  try {
    var falta = [];
    for (var i = 0; i < pags.length; i++) {
      var g = pags[i], tc = await (await yo.archivos[g.a].pdf.getPage(g.p)).getTextContent();
      if (!sigue()) return;
      g.copia = rfTipoCopia(tc.items.map(function (x) { return x.str; }).join(" "));
      if (!g.copia) falta.push(g);
    }
    if (falta.length) ws = await recLectores(Math.max(1, Math.min(3, falta.length, (navigator.hardwareConcurrency || 2) - 1)));
    await Promise.all(ws.map(async function (w) {
      while (sig < falta.length && sigue()) {
        var g = falta[sig++], page = await yo.archivos[g.a].pdf.getPage(g.p), vp = page.getViewport({ scale: 2400 / page.getViewport({ scale: 1 }).width });
        var cv = document.createElement("canvas"), q = RF_COPIA;
        cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
        await page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
        var c = document.createElement("canvas"), an = Math.round(q[2] * cv.width), al = Math.round(q[3] * cv.height);
        c.width = an + 40; c.height = al + 40;
        var x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
        x.drawImage(cv, Math.round(q[0] * cv.width), Math.round(q[1] * cv.height), an, al, 20, 20, an, al);
        g.copia = rfTipoCopia((await w.recognize(c)).data.text);
        hechas++;
        if (sigue()) { yo.leyendo = "Buscando los duplicados: " + hechas + " de " + falta.length + "…"; rfPintar(); }
      }
    }));
  } catch (e) { if (sigue()) alert("No se pudo leer qué hojas son DUPLICADO (" + (e && e.message || e) + "). Tildá a mano las que van firmadas."); }
  finally { ws.forEach(function (w) { try { w.terminate(); } catch (e) {} }); }
  if (!sigue()) return;
  // Si mientras tanto tildó o destildó alguna, se respeta.
  pags.forEach(function (g) { if (!g.mano) g.no = g.copia !== "dup"; });
  yo.leyendo = "";
  var d = pags.findIndex(function (g) { return !g.no; });
  if (d > 0 && yo.i === 0) { yo.i = d; rfHoja(); } else rfPintar();
}
function rfVer(i) { RF.i = i; rfIr(0); }
async function rfHoja() {
  var yo = RF, g = RF.pags[RF.i], vez = (RF.vezH = (RF.vezH || 0) + 1);
  if (!g) return;
  var page = await RF.archivos[g.a].pdf.getPage(g.p), v1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 1400 / v1.width });
  var cv = document.createElement("canvas"); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
  await page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
  if (RF !== yo || yo.vezH !== vez) return;
  RF.prop = v1.height / v1.width;
  var h = document.getElementById("rfHoja");
  h.style.display = "block"; h.replaceChild(cv, h.querySelector("canvas"));
  rfPintar();
}
function rfIr(d) { RF.i = Math.max(0, Math.min(RF.pags.length - 1, RF.i + d)); RF.solo = !!RF.pags[RF.i].pos; rfHoja(); }

// ── Lugar: { x, y, w } en fracción de la hoja como se ve (x, y = centro) ──
function rfPos(g) { return (g && g.pos) || rfPosGral(); }
function rfPonerPos(pos) {
  var g = RF.pags[RF.i];
  if (!g) return;
  var alto = RF.sello ? pos.w * RF.sello.prop / RF.prop : 0;
  var lim = function (v, m) { return Math.max(m / 2, Math.min(1 - m / 2, v)); };
  pos = { x: lim(pos.x, pos.w), y: lim(pos.y, Math.min(1, alto)), w: pos.w };
  if (RF.solo) g.pos = pos; else rfGuardarCfg(Object.assign(rfCfg(), { pos: pos }));
  rfPintar();
}
function rfTam(v) { var p = rfPos(RF.pags[RF.i]); if (p) rfPonerPos({ x: p.x, y: p.y, w: v / 100 }); }
function rfSolo(si) { var g = RF.pags[RF.i]; RF.solo = si; g.pos = si && rfPos(g) ? Object.assign({}, rfPos(g)) : null; rfPintar(); }
function rfNo(si) { var g = RF.pags[RF.i]; g.no = !si; g.mano = true; rfPintar(); }
function rfConectar() {
  var h = document.getElementById("rfHoja"), mov = null;
  var en = function (e) { var r = h.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  h.addEventListener("pointerdown", function (e) {
    if (!RF.sello) { alert("Primero cargá la firma."); return; }
    if (RF.pags[RF.i].no) return;
    var q = en(e), p = rfPos(RF.pags[RF.i]);
    if (e.target.id === "rfSelloVer" && p) mov = { dx: p.x - q.x, dy: p.y - q.y };
    else { mov = { dx: 0, dy: 0 }; rfPonerPos({ x: q.x, y: q.y, w: +document.getElementById("rfTam").value / 100 }); }
    try { h.setPointerCapture(e.pointerId); } catch (x) {}
    e.preventDefault();
  });
  h.addEventListener("pointermove", function (e) { if (!mov) return; var q = en(e), p = rfPos(RF.pags[RF.i]); rfPonerPos({ x: q.x + mov.dx, y: q.y + mov.dy, w: p.w }); });
  ["pointerup", "pointercancel"].forEach(function (t) { h.addEventListener(t, function () { mov = null; }); });
}
function rfPintar() {
  if (!RF) return;
  var g = RF.pags[RF.i], p = rfPos(g), im = document.getElementById("rfSelloVer"), n = RF.pags.length;
  if (g && p && RF.sello && !g.no && RF.prop) {
    im.src = RF.sello.url;
    im.style.cssText = "display:block;width:" + p.w * 100 + "%;left:" + (p.x - p.w / 2) * 100 + "%;top:" + (p.y - p.w * RF.sello.prop / RF.prop / 2) * 100 + "%";
    document.getElementById("rfTam").value = p.w * 100;
  } else im.style.display = "none";
  document.getElementById("rfNav").innerHTML = !g ? '<span class="rf-sub">Acá vas a ver los recibos.</span>' :
    '<button class="gp-btn" aria-label="Página anterior" onclick="rfIr(-1)"' + (RF.i ? '' : ' disabled') + '>←</button><b>Página ' + (RF.i + 1) + ' de ' + n + (g.copia ? ' · ' + (g.copia === 'dup' ? 'DUPLICADO' : 'ORIGINAL') : '') + '</b>' +
    '<button class="gp-btn" aria-label="Página siguiente" onclick="rfIr(1)"' + (RF.i < n - 1 ? '' : ' disabled') + '>→</button>' +
    '<label><input type="checkbox" onchange="rfNo(this.checked)"' + (g.no ? '' : ' checked') + '> Firmar esta página</label>' +
    '<label><input type="checkbox" onchange="rfSolo(this.checked)"' + (RF.solo ? ' checked' : '') + (g.no ? ' disabled' : '') + '> Mover solo en esta página</label>';
  document.getElementById("rfAyuda").innerHTML = 'Se firman solo las hojas <b>DUPLICADO</b>, siempre a la misma altura. Si hace falta, arrastrá la firma: cambia en todas y queda recordado.';
  var firmadas = RF.pags.filter(function (x) { return !x.no; }), falta = [];
  var dudas = RF.pags.map(function (x, i) { return x.copia || x.mano ? -1 : i; }).filter(function (i) { return i >= 0; });
  if (!RF.sello) falta.push("cargar la firma");
  if (!n) falta.push("elegir el PDF");
  else if (!firmadas.length) falta.push("dejar al menos una página para firmar");
  document.getElementById("rfBajar").disabled = !!falta.length || !!RF.bajando || !!RF.leyendo;
  document.getElementById("rfFalta").innerHTML = RF.leyendo ? "⏳ " + RF.leyendo : (falta.length ? "Falta " + falta.join(", ") + "." : "Se firman " + firmadas.length + " de " + n + " páginas.") +
    (n && dudas.length ? '<div style="color:#8a5a00">⚠ No se lee si son original o duplicado, y quedan sin firmar. Miralas y tildá las que correspondan: ' +
      dudas.map(function (i) { return '<a href="#" onclick="rfVer(' + i + ');return false">pág. ' + (i + 1) + '</a>'; }).join(", ") + '</div>' : '');
}

// Un PDF firmado por cada PDF elegido.
async function rfFirmarArchivo(k) {
  var A = RF.archivos[k], doc = await PDFLib.PDFDocument.load(A.bytes), sello = RF.sello;
  var img = await doc.embedPng(sello.url), pags = RF.pags.filter(function (g) { return g.a === k && !g.no; });
  for (var i = 0; i < pags.length; i++) {
    var g = pags[i], pos = rfPos(g), vp = (await A.pdf.getPage(g.p)).getViewport({ scale: 1 });
    var w = pos.w * vp.width, h = w * sello.prop;
    // Esquina inferior izquierda como se ve → coordenadas del PDF (contempla hojas giradas).
    var o = vp.convertToPdfPoint(pos.x * vp.width - w / 2, pos.y * vp.height + h / 2);
    doc.getPage(g.p - 1).drawImage(img, { x: o[0], y: o[1], width: w, height: h, rotate: PDFLib.degrees(vp.rotation) });
  }
  return doc.save();
}
async function rfBajar() {
  var yo = RF, listos = [];
  RF.bajando = true; rfPintar();
  try {
    await rfPdfLib();
    for (var k = 0; k < yo.archivos.length; k++) {
      if (!yo.pags.some(function (g) { return g.a === k && !g.no; })) continue;
      listos.push({ nombre: yo.archivos[k].nombre.replace(/\.pdf$/i, "") + "-firmado.pdf", bytes: await rfFirmarArchivo(k) });
      if (RF !== yo) return;
    }
    listos.forEach(function (l) {
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([l.bytes], { type: "application/pdf" })); a.download = l.nombre;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
    });
  } catch (e) { alert("No se pudo firmar el PDF: " + (/encrypt/i.test(e && e.message) ? "está protegido. Pedile al estudio uno sin protección." : (e && e.message || e))); }
  finally { yo.bajando = false; if (RF === yo) rfPintar(); }
}
