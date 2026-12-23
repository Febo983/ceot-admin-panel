// ═══════════════════════════════════════════════════════════════════
// recibos-sueldo.js — importador de recibos de sueldo (PDF del estudio) para
// "Gastos y Pagos". Pedido de Marcelo, 23/12/2026.
//
//   · Se suben los recibos del mes trabajado (MES 12) y se cargan en el bloque
//     del mes siguiente (enero), que es cuando se pagan.
//   · De cada recibo sale nada más que el nombre y el SUELDO NETO (→ Sueldo A).
//   · Los recibos de los directores se omiten: su sueldo va en Transferencias
//     del Mes.
//   · El PDF del estudio viene ESCANEADO (cada página es una imagen): se lee
//     con OCR (Tesseract, el mismo de Protocolos NUN). El OCR puede confundir
//     un número, así que cada recibo se controla con su propia cuenta:
//     remunerativo + no remunerativo − descuentos = neto. Si no cierra, se marca.
//   · El PDF no se sube a ningún lado: se lee en el navegador.
// Se carga después de protocolos-nun-motor.js (pnOcrWorker) y gastos-pagos.js.
// ═══════════════════════════════════════════════════════════════════

var recPreview = null;   // { mes, det:[…] } a la espera de confirmar

// Montos de una línea. El OCR a veces cambia coma por punto o mete espacios:
// siempre son 2 decimales, así que se toman los dígitos y se divide por 100.
var REC_RE_MONTO = /-?\d{1,3}(?:\s?[.,]\s?\d{3})*\s?[.,]\s?\d{2}(?!\d)/g;
function recMontos(l) {
  return (String(l).match(REC_RE_MONTO) || []).map(function (x) { return parseInt(x.replace(/\D/g, ""), 10) / 100; });
}
function recPlano(t) { return premNorm(t).replace(/ /g, ""); }

// Renglones leídos de REC_CELDAS → datos. Se reconocen por el contenido y no
// por la posición, por si alguno sale vacío.
function recParsear(lineas) {
  var r = { nombre: "", mesTrab: null, neto: null, desc: null, rem: null, norem: null, director: false, cierra: false };
  var mes = null, anio = null;
  lineas.forEach(function (l) {
    var ms = recMontos(l);
    if (ms.length >= 3) { r.rem = ms[0]; r.norem = ms[1]; r.desc = ms[2]; return; }
    if (ms.length === 1 && !/[a-z]{3}/i.test(l)) { r.neto = ms[0]; return; }
    if (mes == null && /^\W*(0?[1-9]|1[0-2])\W*$/.test(l)) { mes = +l.replace(/\D/g, ""); return; }
    if (anio == null && /^\W*20\d\d\W*$/.test(l)) { anio = l.replace(/\D/g, ""); return; }
    if (/gerencia/.test(recPlano(l))) { r.director = true; return; }
    if (!r.nombre && /^[A-ZÁÉÍÓÚÜÑ.,' ]{6,}$/.test(l) && l.trim().indexOf(" ") > 0) r.nombre = l.replace(/\s+/g, " ").trim();
  });
  if (mes && anio) r.mesTrab = anio + "-" + ("0" + mes).slice(-2);
  if (r.rem != null && r.neto != null) r.cierra = Math.abs(r.rem + r.norem - r.desc - r.neto) < 0.02;
  return r;
}

// ¿Es de un director / profesional? Por la categoría ("Gerencia de …") o por
// el nombre (sin espacios: el estudio escribe "LA BAYEN").
function recEsDirector(r) {
  if (r.director) return true;
  var t = recPlano(r.nombre);
  return !!t && aguProfesionales().some(function (pf) { return pf.tokens.every(function (x) { return t.indexOf(x) !== -1; }); });
}
// Persona de la tabla de sueldos: dos palabras del nombre en común.
function recBuscarEmp(nombre, emp) {
  var t = " " + premNorm(nombre) + " ";
  var m = emp.map(function (e, i) {
    var toks = premNorm(gpLimpio(e.nombre)).split(" ").filter(function (x) { return x.length > 2; });
    return { i: i, n: toks.filter(function (x) { return t.indexOf(" " + x + " ") !== -1; }).length };
  }).filter(function (x) { return x.n >= 2; }).sort(function (a, b) { return b.n - a.n; });
  if (!m.length || (m[1] && m[1].n === m[0].n)) return -1;
  return m[0].i;
}

function recAviso(txt) {
  var ov = document.getElementById("recOverlay");
  if (!ov) {
    ov = document.createElement("div");
    ov.id = "recOverlay";
    ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px";
    document.body.appendChild(ov);
  }
  ov.innerHTML = '<div style="background:#fffaf1;border-radius:12px;padding:20px 26px;font-size:.85rem;color:#20241f">⏳ ' + txt + '</div>';
}
function recCerrar() { var ov = document.getElementById("recOverlay"); if (ov) ov.remove(); recPreview = null; }

// Casilleros del recibo que hacen falta, en fracción de la hoja [x, y, ancho,
// alto], sin los bordes: las líneas de la grilla confunden al OCR. Se apilan
// en una sola imagen, un renglón cada uno, siempre en este orden.
var REC_CELDAS = [
  [0.097, 0.0965, 0.053, 0.0135],   // mes
  [0.158, 0.0965, 0.077, 0.0135],   // año
  [0.246, 0.0965, 0.258, 0.0135],   // apellido y nombres
  [0.183, 0.1300, 0.322, 0.0135],   // categoría laboral
  [0.250, 0.6270, 0.727, 0.0135],   // remunerativo · no remunerativo · descuentos
  [0.830, 0.6465, 0.147, 0.0130]    // sueldo neto
];
function recRecorte(cv) {
  var w = cv.width, h = cv.height, alto = Math.round(h * 0.0135), paso = alto * 2;
  var c = document.createElement("canvas"); c.width = Math.round(w * 0.78); c.height = paso * REC_CELDAS.length + alto;
  var x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  REC_CELDAS.forEach(function (q, i) {
    x.drawImage(cv, Math.round(q[0] * w), Math.round(q[1] * h), Math.round(q[2] * w), Math.round(q[3] * h), 20, paso * i + alto / 2, Math.round(q[2] * w), Math.round(q[3] * h));
  });
  return c;
}
// Lectores en paralelo (cada uno en su hilo).
async function recLectores(n) {
  await pnCargarTesseract();
  var ws = [];
  for (var i = 0; i < n; i++) ws.push(Tesseract.createWorker("spa", 1));
  ws = await Promise.all(ws);
  // 6 = un solo bloque de texto, renglón por renglón.
  await Promise.all(ws.map(function (w) { return w.setParameters({ tessedit_pageseg_mode: "6" }); }));
  return ws;
}

async function recImportar(files) {
  files = Array.prototype.slice.call(files || []);
  var inp = document.getElementById("recPdfInput");
  if (inp) inp.value = "";
  if (!files.length) return;
  if (!GP_DATA || GP_DATA.origen !== "panel") { alert("Primero pasá los datos de la planilla al panel."); return; }
  if (!window.pdfjsLib) { alert("No se pudo cargar el lector de PDF. Revisá la conexión y recargá."); return; }
  recAviso("Abriendo el PDF…");
  var det = [], lectores = [];
  try {
    var pags = [];
    for (var f = 0; f < files.length; f++) {
      var pdf = await pdfjsLib.getDocument({ data: await files[f].arrayBuffer() }).promise;
      for (var p = 1; p <= pdf.numPages; p++) pags.push({ pdf: pdf, p: p, archivo: files[f].name, orden: pags.length });
    }
    lectores = await recLectores(Math.max(1, Math.min(3, pags.length, (navigator.hardwareConcurrency || 2) - 1)));
    var sig = 0, hechas = 0;
    var leer = async function (w) {
      while (sig < pags.length) {
        var g = pags[sig++];
        var page = await g.pdf.getPage(g.p), vp = page.getViewport({ scale: 2400 / page.getViewport({ scale: 1 }).width });
        var cv = document.createElement("canvas");
        cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
        await page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
        var res = await w.recognize(recRecorte(cv));
        var r = recParsear(String(res.data.text || "").split("\n").map(function (l) { return l.trim(); }).filter(Boolean));
        if (r.nombre || r.neto != null) { r.archivo = g.archivo; r.pagina = g.p; r.orden = g.orden; det.push(r); }
        hechas++;
        recAviso("Leyendo recibos: " + hechas + " de " + pags.length + " páginas…");
      }
    };
    await Promise.all(lectores.map(leer));
  } catch (e) { recCerrar(); alert("No se pudieron leer los recibos: " + (e && e.message || e)); return; }
  finally { lectores.forEach(function (w) { try { w.terminate(); } catch (e) {} }); }
  det.sort(function (a, b) { return (b.cierra ? 1 : 0) - (a.cierra ? 1 : 0) || a.orden - b.orden; });
  // Original y duplicado del mismo recibo: queda uno, el que cierra la cuenta.
  // Si las dos lecturas cierran pero dan distinto neto, son recibos distintos.
  var ya = [];
  det = det.filter(function (r) {
    var rep = r.nombre && ya.some(function (x) {
      return recPlano(x.nombre) === recPlano(r.nombre) && x.archivo === r.archivo && (x.neto === r.neto || (!r.cierra && Math.abs(x.pagina - r.pagina) === 1));
    });
    if (!rep) ya.push(r);
    return !rep;
  }).sort(function (a, b) { return a.orden - b.orden; });
  if (!det.length) { recCerrar(); alert("No se encontró ningún recibo en el PDF."); return; }
  var cuenta = {};
  det.forEach(function (r) { if (r.mesTrab) cuenta[r.mesTrab] = (cuenta[r.mesTrab] || 0) + 1; });
  var ms = Object.keys(cuenta).sort(function (a, b) { return cuenta[b] - cuenta[a]; });
  if (!ms.length) { recCerrar(); alert("No se pudo leer de qué mes son los recibos."); return; }
  recPreview = { trab: ms[0], mes: premYmId(aguYmNext(ms[0])), varios: ms.length > 1, det: det };
  recMostrar();
}

// Personas de la tabla del mes (si no empezó, las del último mes cargado).
function recEmp() {
  var d = GP_DATA.porMes[recPreview.mes];
  if (d && d.emp && d.emp.length) return d.emp;
  var pr = gpMesesPrevios(recPreview.mes)[0];
  return pr ? GP_DATA.porMes[pr].emp || [] : [];
}
function recMostrar() {
  var P = recPreview, emp = recEmp();
  var num = function (n) { return n == null ? "" : n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  P.det.forEach(function (r) { r.omitir = recEsDirector(r); r.idx = r.omitir ? -1 : recBuscarEmp(r.nombre, emp); });
  var filas = P.det.map(function (r, i) {
    if (r.omitir) return "";
    var av = [];
    if (r.idx === -1) av.push("no está en la tabla: elegí quién es");
    if (r.neto == null) av.push("no se pudo leer el neto");
    else if (!r.cierra) av.push("la cuenta del recibo no cierra: controlá el neto con el PDF");
    if (r.mesTrab !== P.trab) av.push("no se lee que sea del mismo mes");
    if (r.idx !== -1 && P.det.filter(function (x) { return x.idx === r.idx; }).length > 1) av.push("hay más de un recibo de esta persona: se suman");
    return '<tr style="' + (av.length ? 'background:rgba(217,160,40,.14)' : '') + '"><td style="padding:5px 8px">' + gpEsc(r.nombre || "?") + ' <span style="color:rgba(32,36,31,.45)">p. ' + r.pagina + '</span>' +
      (av.length ? '<div style="font-size:.68rem;color:#8a5a00">⚠ ' + av.join(" · ") + '</div>' : '') + '</td>' +
      '<td style="padding:5px 8px"><select id="recEmp_' + i + '" style="font:inherit"><option value="">— no cargar —</option>' +
        emp.map(function (e, k) { return '<option value="' + k + '"' + (k === r.idx ? ' selected' : '') + '>' + gpEsc(gpLimpio(e.nombre)) + '</option>'; }).join("") +
        '<option value="nuevo">＋ agregar a la tabla</option></select></td>' +
      '<td style="padding:5px 8px;text-align:right"><input id="recNeto_' + i + '" inputmode="decimal" value="' + num(r.neto) + '" style="font:inherit;font-weight:700;text-align:right;width:130px"></td></tr>';
  }).join("");
  var dirs = P.det.filter(function (r) { return r.omitir; });
  var suma = P.det.reduce(function (a, r) { return a + (r.omitir ? 0 : r.neto || 0); }, 0);
  document.getElementById("recOverlay").innerHTML = '<div id="recCaja" style="background:#fffaf1;border-radius:12px;padding:18px 20px;max-width:760px;width:100%;max-height:88vh;overflow:auto;font-size:.8rem;color:#20241f">' +
    '<div style="font-weight:700;font-size:1rem">Recibos de ' + premYmNombre(P.trab) + ' → se cargan en ' + gpCap(P.mes) + '</div>' +
    '<div style="color:rgba(32,36,31,.6);margin:3px 0 10px">Revisá los importes antes de guardar.' + (P.varios ? ' <b style="color:#b13a2c">Ojo: hay recibos de más de un mes.</b>' : '') + '</div>' +
    '<table style="width:100%;border-collapse:collapse"><thead><tr style="font-size:.66rem;text-transform:uppercase;color:rgba(32,36,31,.55)"><th style="text-align:left;padding:5px 8px">Recibo</th><th style="text-align:left;padding:5px 8px">Persona</th><th style="text-align:right;padding:5px 8px">Sueldo A (neto)</th></tr></thead><tbody>' + filas + '</tbody></table>' +
    '<div style="text-align:right;padding:6px 8px;font-weight:700">Total leído: ' + fmt(suma) + '</div>' +
    (dirs.length ? '<div style="color:rgba(32,36,31,.6);margin-top:4px">No se cargan los directores (' + dirs.map(function (r) { return gpEsc(r.nombre); }).join(", ") + '): su sueldo va en Transferencias del Mes.</div>' : '') +
    '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="gp-btn" onclick="recCerrar()">Cancelar</button><button class="gp-btn pri" onclick="recGuardar()">Guardar en ' + gpCap(P.mes) + '</button></div></div>';
}
function recGuardar() {
  var P = recPreview, emp = recEmp(), carga = {}, nuevos = [], sinNeto = [];
  P.det.forEach(function (r, i) {
    var s = document.getElementById("recEmp_" + i);
    if (!s || s.value === "") return;
    var n = gpNum(document.getElementById("recNeto_" + i).value);
    if (n == null) { sinNeto.push(r.nombre || "página " + r.pagina); return; }
    if (s.value === "nuevo") nuevos.push({ nombre: r.nombre, sa: n, sb: null });
    else { var k = gpEmpClave(emp[+s.value].nombre); carga[k] = Math.round(((carga[k] || 0) + n) * 100) / 100; }
  });
  if (sinNeto.length) { alert("Falta el importe de: " + sinNeto.join(", ") + "."); return; }
  if (!Object.keys(carga).length && !nuevos.length) { alert("No hay ningún recibo asignado a una persona."); return; }
  var d = GP_DATA.porMes[P.mes];
  var pisa = ((d && d.emp) || []).filter(function (e) { var v = carga[gpEmpClave(e.nombre)]; return e.sa != null && v != null && Math.abs(e.sa - v) >= 1; });
  if (pisa.length && !confirm("En " + gpCap(P.mes) + " ya hay otro Sueldo A cargado para: " + pisa.map(function (e) { return gpLimpio(e.nombre); }).join(", ") + ".\n\n¿Reemplazarlo?")) return;
  gpsEditar(P.mes, function (m) {
    m.emp = m.emp || [];
    m.emp.forEach(function (e) { var k = gpEmpClave(e.nombre); if (carga[k] != null) { e.sa = carga[k]; delete carga[k]; } });
    nuevos.forEach(function (e) { m.emp.push(e); });
  });
  recCerrar();
}
