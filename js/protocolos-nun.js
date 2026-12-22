// protocolos-nun.js — Módulo "Protocolos · adicionales NUN 6ª ed." del panel admin (UI).
// Se importa el protocolo (capturas, PDF o texto), se extrae el texto (pdf.js / OCR), se
// detectan los datos que disparan adicionales (Normas Primarias y Secundarias) y se dictamina
// qué % corresponde. Todo lo detectado se puede corregir a mano.
// El motor (pnParsear, pnEvaluar, pnRevisar, planilla de Cirugías, OCR) está en
// protocolos-nun-motor.js, compartido con la app de los médicos (protocolo/).
// Depende de: nun-data.js, protocolos-nun-motor.js, pdf.js (window.pdfjsLib).


// ══════════════════════════════════════════════════════════════════
// UI
// ══════════════════════════════════════════════════════════════════
var pnActual = null; // { nombre, texto, datos, evid, ov:{}, facturado, valor, escaneado }

function pnEsc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function(c){ return { "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]; }); }

function pnInyectarEstilos() {
  if (document.getElementById("pnStyles")) return;
  var st = document.createElement("style");
  st.id = "pnStyles";
  st.textContent = ""
    + ".pn-drop{border:2px dashed rgba(32,36,31,.25);border-radius:10px;padding:26px 16px;text-align:center;background:rgba(251,248,240,.6);cursor:pointer;transition:background .2s}"
    + ".pn-drop.on,.pn-drop:hover{background:rgba(31,58,46,.07);border-color:#1f3a2e}"
    + ".pn-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:10px 0}"
    + ".pn-grid label{display:block;font-size:.62rem;font-weight:700;color:rgba(32,36,31,.55);text-transform:uppercase;letter-spacing:.4px;margin-bottom:2px}"
    + ".pn-inp{width:100%;box-sizing:border-box;padding:6px 8px;border:1px solid rgba(32,36,31,.18);border-radius:6px;font-size:.8rem;font-family:inherit;background:#fbf8f0;color:#20241f}"
    + ".pn-tab{width:100%;border-collapse:collapse;font-size:.78rem;margin-top:6px}"
    + ".pn-tab th{text-align:left;font-size:.62rem;text-transform:uppercase;letter-spacing:.4px;color:rgba(32,36,31,.55);border-bottom:2px solid #1f3a2e;padding:5px 6px}"
    + ".pn-tab td{border-bottom:1px solid #d9d0b8;padding:7px 6px;vertical-align:top}"
    + ".pn-tab td.num{font-family:ui-monospace,Menlo,Consolas,monospace;text-align:right;white-space:nowrap}"
    + ".pn-chip{display:inline-block;padding:2px 8px;border-radius:10px;font-size:.66rem;font-weight:700;white-space:nowrap}"
    + ".pn-si{background:#eef2ea;color:#16a34a}.pn-no{background:rgba(32,36,31,.06);color:#6b6a5a}.pn-ex{background:#f6ecd6;color:#92610f}"
    + ".pn-ev{font-size:.66rem;color:#6b6a5a;margin-top:3px;font-style:italic}"
    + ".pn-total{display:flex;flex-wrap:wrap;gap:14px;align-items:center;padding:12px 14px;border:2px solid #1f3a2e;border-radius:8px;background:#fbf8f0;margin:12px 0}"
    + ".pn-total .big{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:1.5rem;font-weight:800;color:#16a34a}"
    + ".pn-aviso{padding:8px 12px;border-radius:7px;font-size:.78rem;margin:8px 0}"
    + ".pn-exceso-chip{background:#f7e6e2;color:#b13a2c}"
    + ".pn-ok{background:#eef2ea;color:#166534}.pn-falta{background:#f6ecd6;color:#92610f}.pn-exceso,.pn-err{background:#f7e6e2;color:#b13a2c}"
    + ".pn-sel{font-size:.72rem;padding:3px 4px;border:1px solid rgba(32,36,31,.18);border-radius:5px;background:#fbf8f0;color:#20241f;font-family:inherit}"
    + "[data-theme=dark] .pn-drop{background:#26221a;border-color:#3a362c}"
    + "[data-theme=dark] .pn-inp,[data-theme=dark] .pn-sel,[data-theme=dark] .pn-total{background:#26221a;color:#f1ede2;border-color:#3a362c}"
    + "[data-theme=dark] .pn-tab td{border-color:#3a362c}[data-theme=dark] .pn-tab th,[data-theme=dark] .pn-grid label,[data-theme=dark] .pn-ev{color:#a39c88}"
    + "[data-theme=dark] .pn-total .big{color:#4ade80}";
  document.head.appendChild(st);
}

function renderProtocolosNun() {
  if (typeof cerrarAdmSidenav === "function") cerrarAdmSidenav();
  if (typeof admDesactivarSidebar === "function") admDesactivarSidebar();
  if (typeof PERIODOS_TODOS !== "undefined") PERIODOS_TODOS.forEach(function (p) { var t = document.getElementById("adm-tab-" + p); if (t) t.className = "adm-tab"; });
  var sb = document.getElementById("adm-sidenav-protocolos");
  if (sb) sb.className = "adm-sidenav-btn active";
  pnInyectarEstilos();
  document.getElementById("adm-content").innerHTML = '<div id="pnRoot"></div>';
  pnRepintar();
}

function pnRepintar() {
  var root = document.getElementById("pnRoot");
  if (!root) return;
  var h = '<div class="adm-sec-title">Protocolos · adicionales NUN 6ª ed.</div>'
    + '<div class="deb-toolbar" style="flex-wrap:wrap;gap:6px;margin-bottom:8px">'
    +   '<button class="deb-btn deb-btn-pri" onclick="pnModoAgregar=false;document.getElementById(\'pnFile\').click()">⬆ Importar protocolo (capturas o PDF)</button>'
    +   (pnActual ? '<button class="deb-btn" onclick="pnModoAgregar=true;document.getElementById(\'pnFile\').click()" title="Si el protocolo ocupa más de una captura">＋ Agregar otra captura</button>' : '')
    +   '<button class="deb-btn" onclick="pnPegarTexto()">⌨ Pegar texto</button>'
    +   '<button class="deb-btn" onclick="pnVerPlanilla()" title="Revisar los % adicionales pedidos en la planilla de Cirugías (generador de órdenes)">📋 Planilla de Cirugías</button>'
    +   (pnActual ? '<button class="deb-btn" onclick="pnGuardarHist()">💾 Guardar en historial</button>' : '')
    +   '<span style="flex:1"></span>'
    +   '<button class="deb-btn" onclick="pnAppMedicos()" title="App para que cada médico revise su protocolo con una foto desde el celular">📱 App médicos</button>'
    +   '<button class="deb-btn" onclick="pnVerHistorial()">🗂 Historial (' + pnHist().length + ')</button>'
    +   (typeof debAbrirNormas === "function" ? '<button class="deb-btn" onclick="debAbrirNormas()">📖 Normas</button>' : '')
    + '</div>'
    + '<input type="file" id="pnFile" accept="image/*,application/pdf,.pdf,.txt" multiple style="display:none" onchange="pnCargarArchivos(this.files);this.value=\'\'">';

  if (!pnActual) {
    h += '<div class="pn-drop" id="pnDrop" onclick="pnModoAgregar=false;document.getElementById(\'pnFile\').click()" ondragover="event.preventDefault();this.classList.add(\'on\')" ondragleave="this.classList.remove(\'on\')" ondrop="event.preventDefault();this.classList.remove(\'on\');pnCargarArchivos(event.dataTransfer.files)">'
      + '<div style="font-size:1.6rem">📸</div><div style="font-weight:700;margin-top:4px">Arrastrá acá las capturas del protocolo quirúrgico — o pegalas con Ctrl+V</div>'
      + '<div style="font-size:.72rem;color:#6b6a5a;margin-top:4px">Podés subir varias capturas juntas (se leen en orden). También acepta PDF. Se lee en tu navegador (no se sube a ningún lado). Detecta edad, fecha/hora, urgencia, radioscopía, injerto, reintervención, doble vía, ayudantes y códigos NUN.</div></div>'
      + '<div id="pnMsg"></div>';
    root.innerHTML = h;
    return;
  }

  var d = pnActual.datos, ev = pnActual.evid;
  var res = pnEvaluar(d, pnActual.ov);
  h += '<div style="font-size:.78rem;margin-bottom:4px"><b>' + pnEsc(pnActual.nombre) + '</b>'
    + (d.paciente ? ' · Paciente: ' + pnEsc(d.paciente) : '') + '</div>'
    + (pnActual.fila ? pnFilaResumenHtml(pnActual.fila)
        : '<div style="font-size:.72rem;margin-bottom:6px"><button class="deb-btn" style="font-size:.7rem;padding:3px 9px" onclick="pnVincularPlanilla()">🔗 Vincular con la planilla de Cirugías</button> <span style="color:#6b6a5a">trae edad, código, urgencia y el % que se pidió en la orden</span></div>')
    + (pnActual.base && !pnActual.texto ? '<div class="pn-aviso pn-falta">Datos tomados de la planilla. Para confirmar horario, radioscopía, injerto y ayudantes, pegá (Ctrl+V) o subí las capturas del protocolo quirúrgico.</div>' : '')
    + (pnActual.ocr ? '<div class="pn-aviso" style="background:rgba(32,36,31,.05);font-size:.7rem">Leído de ' + pnActual.ocr + ' captura(s) con reconocimiento de texto (OCR): revisá que fecha, hora, edad y código estén bien leídos.</div>' : '')
    + (pnActual.escaneado ? '<div class="pn-aviso pn-err">No se pudo leer texto (captura borrosa o muy chica). Probá con una captura más grande/nítida, o completá los datos a mano abajo.</div>' : '')
    + '<div id="pnMsg"></div>';

  // Datos editables
  h += '<div class="pn-grid">'
    + pnInp("Código(s) NUN", "codigos", (d.codigos || []).join(", "), "MS.04.02", ev.codigos)
    + pnInp("Fecha cirugía", "fecha", d.fecha || "", "", ev.fecha, "date")
    + pnInp("Hora inicio", "horaInicio", d.horaInicio || "", "", ev.horaInicio, "time")
    + pnInp("Edad", "edad", d.edad != null ? d.edad : "", "años", ev.edad, "number")
    + pnInp("Ayudantes", "ayudantes", d.ayudantes || "", "0", ev.ayudantes, "number")
    + '</div>';
  if (res.codigos.length) {
    h += '<div style="font-size:.72rem;color:#6b6a5a;margin:-2px 0 6px">' + res.codigos.map(function(c){
      return c.texto ? '<div><b>' + c.codigo + '</b> · C' + c.complejidad + ' ' + (NUN_REGIONES[c.codigo.slice(0,2)] || '') + ' — ' + pnEsc(c.texto) + '</div>' : '<div style="color:#b13a2c">' + pnEsc(c.codigo) + ': no existe en el NUN 6ª ed.</div>';
    }).join("") + '</div>';
  } else {
    h += '<div class="pn-aviso pn-falta">No se encontró código NUN en el protocolo. Cargalo arriba: sin código no se puede saber si el injerto/reintervención ya está incluido ni cuántos ayudantes corresponden.</div>';
  }
  if (pnActual.texto) h += pnSugeridosHtml(d);
  if (d.diagnostico || d.operacion) h += '<div style="font-size:.72rem;color:#6b6a5a;margin-bottom:6px">' + (d.diagnostico ? '<div><b>Dx:</b> ' + pnEsc(d.diagnostico) + '</div>' : '') + (d.operacion ? '<div><b>Op:</b> ' + pnEsc(d.operacion) + '</div>' : '') + '</div>';

  // Tabla de adicionales
  h += '<table class="pn-tab"><thead><tr><th>Norma</th><th>Adicional</th><th style="text-align:right">%</th><th>¿Corresponde?</th><th>Decisión</th></tr></thead><tbody>';
  res.items.forEach(function(it) {
    var chip = it.excluida ? '<span class="pn-chip pn-ex">No acumula</span>' : (it.aplica ? '<span class="pn-chip pn-si">✓ Sí</span>' : '<span class="pn-chip pn-no">No</span>');
    if (it.revisar && it.aplica && !it.manual) chip += ' <span class="pn-chip pn-ex">Revisar</span>';
    var evTxt = pnEvidencia(it.clave, ev);
    var ovVal = pnActual.ov[it.clave] === true ? "si" : (pnActual.ov[it.clave] === false ? "no" : "auto");
    var sel = '<select class="pn-sel" onchange="pnSetOv(\'' + it.clave + '\',this.value)">'
      + '<option value="auto"' + (ovVal === "auto" ? " selected" : "") + '>Automático</option>'
      + '<option value="si"' + (ovVal === "si" ? " selected" : "") + '>Sí corresponde</option>'
      + '<option value="no"' + (ovVal === "no" ? " selected" : "") + '>No corresponde</option></select>';
    if (it.clave === "injerto") {
      var t = pnActual.ov.injTipo || d.injerto || "";
      sel += '<div style="margin-top:3px"><select class="pn-sel" onchange="pnSetInjTipo(this.value)">'
        + '<option value=""' + (!t ? " selected" : "") + '>Sin injerto</option>'
        + '<option value="autologo"' + (t === "autologo" ? " selected" : "") + '>Autólogo (25%)</option>'
        + '<option value="banco"' + (t === "banco" ? " selected" : "") + '>Banco (15%)</option>'
        + '<option value="sustituto"' + (t === "sustituto" ? " selected" : "") + '>Sustituto (5%)</option></select></div>';
    }
    h += '<tr><td style="white-space:nowrap;font-weight:700">' + it.norma + '</td>'
      + '<td><div style="font-weight:600">' + pnEsc(it.titulo) + '</div><div class="pn-ev" style="font-style:normal">' + pnEsc(it.detalle) + (it.manual ? ' <b>(decisión manual)</b>' : '') + '</div>'
      + (evTxt ? '<div class="pn-ev">“' + pnEsc(evTxt) + '”</div>' : '') + '</td>'
      + '<td class="num">+' + it.pct + '%</td><td>' + chip + '</td><td>' + sel + '</td></tr>';
  });
  h += '</tbody></table>';

  // Total + comparación con facturado
  var cmp = pnComparar(res.totalPct, pnActual.facturado);
  var valor = +pnActual.valor || 0;
  h += '<div class="pn-total"><div><div style="font-size:.62rem;font-weight:700;text-transform:uppercase;color:#6b6a5a">Recargo que corresponde</div><div class="big">+' + res.totalPct + '%</div></div>'
    + '<div><label style="display:block;font-size:.62rem;font-weight:700;text-transform:uppercase;color:#6b6a5a">% facturado / pedido</label><input class="pn-inp" style="width:90px" type="number" step="1" value="' + pnEsc(pnActual.facturado == null ? "" : pnActual.facturado) + '" onchange="pnActual.facturado=this.value;pnRepintar()"></div>'
    + '<div><label style="display:block;font-size:.62rem;font-weight:700;text-transform:uppercase;color:#6b6a5a">Valor del código $ (opcional)</label><input class="pn-inp" style="width:130px" type="number" step="0.01" value="' + pnEsc(pnActual.valor || "") + '" onchange="pnActual.valor=this.value;pnRepintar()"></div>'
    + (valor ? '<div style="font-family:ui-monospace,Menlo,monospace;font-size:.8rem">Código $' + pnFmt(valor) + '<br>Recargo $' + pnFmt(valor * res.totalPct / 100) + '<br><b>Total $' + pnFmt(valor * (1 + res.totalPct / 100)) + '</b>'
        + (res.ayudantes.esperados ? '<br>Ayudante c/u $' + pnFmt(valor * 0.2) : '') + '</div>' : '')
    + '</div>';
  if (cmp) h += '<div class="pn-aviso pn-' + cmp.tipo + '">' + pnEsc(cmp.txt) + '</div>';
  h += '<div class="pn-aviso" style="background:rgba(32,36,31,.05)"><b>Ayudantes:</b> ' + pnEsc(res.ayudantes.detalle)
    + (res.ayudantes.cantidad ? ' En el protocolo figuran ' + res.ayudantes.cantidad + '.' : ' No se detectaron ayudantes en el protocolo.')
    + (res.ayudantes.alerta ? '<div style="color:#b13a2c;margin-top:3px">⚠ ' + pnEsc(res.ayudantes.alerta) + '</div>' : '') + '</div>';
  if (pnActual.texto) h += pnRevisionPreviaHtml();
  h += '<div style="font-size:.62rem;color:#9a8c78;margin-top:10px">Los recargos se suman sobre el valor del código. Detección automática por palabras clave: revisá siempre la evidencia y corregí con “Decisión”. Las normas NP 1 (una sola complejidad) y NS 5 (visitas en internación) no se evalúan acá.</div>'
    + '<details style="margin-top:10px"><summary style="cursor:pointer;font-size:.72rem;color:#6b6a5a">Ver texto extraído del protocolo</summary><pre style="white-space:pre-wrap;font-size:.68rem;max-height:320px;overflow:auto;background:rgba(32,36,31,.04);padding:8px;border-radius:6px">' + pnEsc(pnActual.texto || "(sin texto)") + '</pre></details>';
  root.innerHTML = h;
}

// Codificación sugerida por la descripción (texto del NUN + órdenes de la planilla, si ya se abrió)
var pnModeloCache = null;
function pnModelo() {
  if (!pnPlan) return null;
  if (!pnModeloCache || pnModeloCache.ts !== pnPlan.ts) pnModeloCache = { ts: pnPlan.ts, m: pnModeloCodigos(pnEjemplosDePlanilla(pnPlan.filas)) };
  return pnModeloCache.m;
}
function pnSugeridosHtml(d) {
  var sug;
  try { sug = pnSugerirCodigos([d.diagnostico || "", d.operacion || "", pnActual.texto].join("\n"), pnModelo(), 4); } catch (e) { return ""; }
  if (!sug.length) return "";
  var act = (d.codigos || [])[0];
  return '<div style="font-size:.72rem;margin:-2px 0 8px;display:flex;flex-wrap:wrap;gap:5px;align-items:center"><span style="color:#6b6a5a;font-weight:700">Por la descripción corresponde:</span>'
    + sug.map(function(x, i) {
      var on = x.codigo === act;
      return '<button class="deb-btn" style="font-size:.7rem;padding:3px 8px' + (on ? ';border-color:#16a34a;color:#16a34a' : '') + '" title="' + pnEsc(x.texto) + '" onclick="pnSetCampo(\'codigos\',\'' + x.codigo + '\')">' + (on ? '✓ ' : '') + x.codigo + ' · C' + x.complejidad + (x.vecinos ? ' · ' + x.vecinos + ' órd.' : '') + '</button>';
    }).join("")
    + (pnPlan ? '' : '<span style="color:#9a8c78">(abrí la Planilla de Cirugías para afinar con órdenes anteriores)</span>') + '</div>';
}

// Lo mismo que ve el médico en la app (protocolo/): qué falta escribir o justificar en el protocolo
var PN_PREV_NIVEL = { falta: ["#b13a2c", "Corregir"], justificar: ["#92610f", "Justificar"], plata: ["#8a5f17", "Adicional"], revisar: ["#6b6a5a", "Revisar"], ok: ["#166534", "OK"] };
function pnRevisionPreviaHtml() {
  var rv;
  try { rv = pnRevisar(pnActual.texto, { fila: pnActual.fila, modelo: pnModelo(), codigo: (pnActual.datos.codigos || [])[0] || null, edad: pnActual.datos.edad }); } catch (e) { return ""; }
  var c = rv.cuenta, hs = rv.hallazgos.filter(function(x){ return x.nivel !== "ok"; });
  var h = '<details style="margin-top:10px;border:1px solid #d9d0b8;border-radius:8px;padding:8px 12px"' + (c.falta || c.justificar ? " open" : "") + '>'
    + '<summary style="cursor:pointer;font-size:.78rem;font-weight:700">📱 Revisión previa del protocolo (lo que ve el médico en la app) — '
    + c.falta + ' a corregir · ' + c.justificar + ' a justificar</summary>';
  if (!hs.length) h += '<div style="font-size:.74rem;color:#166534;margin-top:6px">El protocolo está completo.</div>';
  hs.forEach(function(x) {
    var n = PN_PREV_NIVEL[x.nivel];
    h += '<div style="border-left:3px solid ' + n[0] + ';padding:4px 8px;margin-top:6px;font-size:.74rem">'
      + '<b style="color:' + n[0] + ';text-transform:uppercase;font-size:.6rem;letter-spacing:.4px">' + n[1] + '</b> <b>' + pnEsc(x.titulo) + '</b>'
      + (x.detalle ? '<div style="color:#6b6a5a">' + pnEsc(x.detalle) + '</div>' : '')
      + (x.sugerencia ? '<div style="font-family:ui-monospace,Menlo,monospace;font-size:.68rem;color:#6b6a5a">» ' + pnEsc(x.sugerencia) + '</div>' : '') + '</div>';
  });
  return h + '</details>';
}

function pnAppMedicos() {
  var url = location.origin + location.pathname.replace(/[^\/]*$/, "") + "protocolo/";
  var msg = "App «Revisión de protocolo» para los médicos:\n\n" + url
    + "\n\nSe abre en el celular, entran con apellido + matrícula (igual que el Portal), sacan foto de la pantalla con el protocolo ya cargado y les dice qué falta, qué justificar y qué adicional corresponde, cruzando con su orden de la planilla de Cirugías."
    + "\n\nPara dejarla como app: Android/Chrome → menú ⋮ → «Agregar a la pantalla principal». iPhone/Safari → Compartir → «Agregar a inicio».";
  try { navigator.clipboard.writeText(url); } catch (e) {}
  alert(msg + "\n\n(El link quedó copiado.)");
}

function pnFmt(n) { return Number(n).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

function pnInp(lbl, campo, val, ph, evTxt, type) {
  return '<div><label title="' + pnEsc(evTxt || "No detectado en el protocolo") + '">' + lbl + (evTxt ? ' ✓' : '') + '</label>'
    + '<input class="pn-inp" type="' + (type || "text") + '" value="' + pnEsc(val) + '" placeholder="' + pnEsc(ph || "") + '" onchange="pnSetCampo(\'' + campo + '\',this.value)"></div>';
}

function pnEvidencia(clave, ev) {
  var map = { reint: "reintervencion", injerto: "injerto", doblevia: "dobleVia", edad: "edad", horario: "horaInicio", emergencia: "emergencia", radio: "radioscopia" };
  return ev[map[clave]] || "";
}

function pnSetCampo(campo, v) {
  var val;
  if (campo === "codigos") val = String(v).split(/[,;+]|\s+(?=[a-zA-Z]{2}\s?[.\-]?\d)/).map(function(x){ return nunNormalizarCodigo(x.trim()) || x.trim().toUpperCase(); }).filter(Boolean);
  else if (campo === "edad" || campo === "ayudantes") val = v === "" ? null : +v;
  else val = v;
  pnActual.manualVals = pnActual.manualVals || {};
  pnActual.manualVals[campo] = val;
  pnRecalc(); pnRepintar();
}
function pnSetOv(clave, v) {
  if (v === "auto") delete pnActual.ov[clave]; else pnActual.ov[clave] = (v === "si");
  pnRepintar();
}
function pnSetInjTipo(v) {
  if (v) pnActual.ov.injTipo = v; else { delete pnActual.ov.injTipo; pnActual.datos.injerto = null; }
  pnRepintar();
}

function pnMsg(html, tipo) {
  var el = document.getElementById("pnMsg");
  if (el) el.innerHTML = html ? '<div class="pn-aviso pn-' + (tipo || "ok") + '">' + html + '</div>' : "";
}

async function pnExtraerPdf(file) {
  if (!window.pdfjsLib) throw new Error("pdf.js no está disponible");
  var pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  var texto = "";
  for (var p = 1; p <= Math.min(pdf.numPages, 15); p++) {
    var tc = await (await pdf.getPage(p)).getTextContent();
    // reconstruye líneas por coordenada Y para que "Etiqueta: valor" quede en la misma línea
    var lineas = [], lastY = null;
    tc.items.forEach(function(it) {
      var y = Math.round(it.transform[5]);
      if (lastY === null || Math.abs(y - lastY) > 3) lineas.push(it.str); else lineas[lineas.length - 1] += (it.hasEOL ? "" : " ") + it.str;
      lastY = y;
    });
    texto += lineas.join("\n") + "\n";
  }
  return texto.replace(/[ \t]+/g, " ").trim();
}

var pnModoAgregar = false;
async function pnOcr(src, etiqueta) {
  pnMsg("Leyendo " + pnEsc(etiqueta) + " (OCR)… la primera vez tarda unos segundos más.", "falta");
  var wk = await pnOcrWorker();
  var r = await wk.recognize(await pnPrepararImagen(src));
  return r.data.text || "";
}
// PDF escaneado: renderiza cada página y la pasa por OCR
async function pnOcrPdf(file) {
  var pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise, out = "";
  for (var p = 1; p <= Math.min(pdf.numPages, 6); p++) {
    var pg = await pdf.getPage(p), vp = pg.getViewport({ scale: 2.5 });
    var cv = document.createElement("canvas"); cv.width = vp.width; cv.height = vp.height;
    await pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
    out += (await pnOcr(cv, file.name + " pág. " + p)) + "\n";
  }
  return out;
}

async function pnCargarArchivos(files) {
  files = Array.prototype.slice.call(files || []);
  if (!files.length) return;
  var agregar = pnModoAgregar && pnActual; pnModoAgregar = false;
  try {
    var textos = [], nOcr = 0;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (/^image\//.test(f.type)) { textos.push(await pnOcr(f, f.name || "captura " + (i + 1))); nOcr++; }
      else if (/\.txt$/i.test(f.name)) textos.push(await f.text());
      else {
        pnMsg("Leyendo " + pnEsc(f.name) + "…", "falta");
        var t = await pnExtraerPdf(f);
        if (t.replace(/\s/g, "").length < 80) { t = await pnOcrPdf(f); nOcr++; }
        textos.push(t);
      }
    }
    var nombre = files.length === 1 ? (files[0].name || "Captura") : files.length + " capturas";
    if (agregar || (pnActual && pnActual.base && !pnActual.texto)) pnAgregarTexto(textos.join("\n"), nOcr);
    else pnAnalizarTexto(nombre, textos.join("\n"), nOcr);
  } catch (e) {
    pnMsg("Error leyendo el archivo: " + pnEsc(e.message), "err");
  }
}

// Ctrl+V de una captura (recorte de Windows / Mac) mientras el módulo está abierto
if (typeof document !== "undefined") document.addEventListener("paste", function(e) {
  if (!document.getElementById("pnRoot") || !e.clipboardData) return;
  var t = e.target; if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
  var imgs = Array.prototype.slice.call(e.clipboardData.items || []).filter(function(it){ return /^image\//.test(it.type); }).map(function(it){ return it.getAsFile(); }).filter(Boolean);
  if (!imgs.length) return;
  e.preventDefault();
  pnModoAgregar = !!pnActual && confirm("¿Agregar esta captura al protocolo actual?\n\nAceptar = es la continuación del mismo protocolo\nCancelar = es un protocolo nuevo");
  pnCargarArchivos(imgs);
});

// datos = planilla (base) ⊕ protocolo (texto) ⊕ correcciones manuales
function pnRecalc() {
  var a = pnActual, p = pnParsear(a.texto || ""), b = a.base || {}, d = {}, ev = p.evid;
  var k;
  for (k in b) d[k] = b[k];
  for (k in p.datos) {
    var v = p.datos[k];
    if (k === "edad" || k === "codigos" || k === "paciente") { if (d[k] == null || (k === "codigos" && !d[k].length)) d[k] = v; }
    else if (v === true || (v != null && v !== "")) d[k] = v;
  }
  // de la planilla, sin evidencia en el texto: lo indicamos
  if (a.base) ["edad","codigos","emergencia","injerto","dobleVia","reintervencion","radioscopia"].forEach(function(c){
    if (b[c] != null && b[c] !== false && !(c in p.datos && p.datos[c] === b[c] && ev[c])) ev[c] = (ev[c] ? ev[c] + " · " : "") + "Planilla: " + (a.baseEvid && a.baseEvid[c] || String(b[c]));
  });
  var mv = a.manualVals || {};
  for (k in mv) { d[k] = mv[k]; ev[k] = (ev[k] ? ev[k] + " · " : "") + "cargado a mano"; }
  a.datos = d; a.evid = ev;
  a.escaneado = !a.base && (a.texto || "").replace(/\s/g, "").length < 80 && !Object.keys(mv).length;
}
function pnAnalizarTexto(nombre, texto, nOcr) {
  pnActual = { nombre: nombre, texto: texto, base: null, fila: null, manualVals: {}, ov: {}, facturado: null, valor: "", ocr: nOcr || 0, ts: Date.now() };
  pnRecalc(); pnRepintar();
}
// Suma texto de otra captura al protocolo actual (conserva planilla, decisiones y correcciones)
function pnAgregarTexto(texto, nOcr) {
  var a = pnActual;
  a.texto = (a.texto ? a.texto + "\n" : "") + texto;
  a.ocr = (a.ocr || 0) + (nOcr || 0);
  if (!/captura/.test(a.nombre)) a.nombre += " + captura";
  pnRecalc(); pnRepintar();
}
function pnPegarTexto() {
  var t = prompt("Pegá el texto del protocolo quirúrgico:");
  if (t && t.trim()) pnAnalizarTexto("Texto pegado", t);
}

// ── Historial (localStorage)
function pnHist() { try { return JSON.parse(localStorage.getItem(PN_HIST_KEY) || "[]"); } catch (e) { return []; } }
function pnGuardarHist() {
  if (!pnActual) return;
  var res = pnEvaluar(pnActual.datos, pnActual.ov);
  var h = pnHist().filter(function(x){ return x.ts !== pnActual.ts; });
  h.unshift({ ts: pnActual.ts, nombre: pnActual.nombre, paciente: pnActual.datos.paciente || "", fecha: pnActual.datos.fecha || "",
    codigos: pnActual.datos.codigos || [], totalPct: res.totalPct, facturado: pnActual.facturado,
    datos: pnActual.datos, evid: pnActual.evid, ov: pnActual.ov, valor: pnActual.valor, texto: (pnActual.texto || "").slice(0, 20000),
    base: pnActual.base, baseEvid: pnActual.baseEvid, fila: pnActual.fila, manualVals: pnActual.manualVals });
  try { localStorage.setItem(PN_HIST_KEY, JSON.stringify(h.slice(0, 200))); pnMsg("Guardado en el historial.", "ok"); }
  catch (e) { pnMsg("No se pudo guardar: " + pnEsc(e.message), "err"); }
  var b = document.querySelector('[onclick="pnVerHistorial()"]'); if (b) b.textContent = "🗂 Historial (" + h.length + ")";
}
function pnVerHistorial() {
  var h = pnHist(), root = document.getElementById("pnRoot");
  var html = '<div class="adm-sec-title">Protocolos analizados</div><div class="deb-toolbar" style="margin-bottom:8px"><button class="deb-btn" onclick="pnRepintar()">← Volver</button></div>';
  if (!h.length) html += '<div style="color:#6b6a5a;font-size:.8rem">Todavía no hay protocolos guardados.</div>';
  else {
    html += '<table class="pn-tab"><thead><tr><th>Fecha cx</th><th>Paciente</th><th>Código</th><th style="text-align:right">Corresponde</th><th style="text-align:right">Facturado</th><th></th></tr></thead><tbody>';
    h.forEach(function(x, i) {
      var cmp = pnComparar(x.totalPct, x.facturado);
      html += '<tr><td>' + pnEsc(x.fecha ? x.fecha.split("-").reverse().join("/") : "—") + '</td><td>' + pnEsc(x.paciente || x.nombre) + '</td><td>' + pnEsc((x.codigos || []).join(", ")) + '</td>'
        + '<td class="num">+' + x.totalPct + '%</td><td class="num">' + (x.facturado != null && x.facturado !== "" ? "+" + pnEsc(x.facturado) + "%" : "—") + (cmp && cmp.tipo !== "ok" ? ' <span class="pn-chip ' + (cmp.tipo === "falta" ? "pn-ex" : "pn-ex") + '">' + (cmp.tipo === "falta" ? "falta" : "exceso") + '</span>' : '') + '</td>'
        + '<td style="white-space:nowrap"><button class="deb-btn" onclick="pnAbrirHist(' + i + ')">Abrir</button> <button class="deb-btn" onclick="pnBorrarHist(' + i + ')">✕</button></td></tr>';
    });
    html += '</tbody></table>';
  }
  root.innerHTML = html;
}
function pnAbrirHist(i) {
  var x = pnHist()[i]; if (!x) return;
  pnActual = { nombre: x.nombre, texto: x.texto || "", base: x.base || null, baseEvid: x.baseEvid, fila: x.fila || null, manualVals: x.manualVals || {}, ov: x.ov || {}, facturado: x.facturado, valor: x.valor, ts: x.ts };
  if (!x.manualVals && !x.base) pnActual.manualVals = { codigos: x.datos.codigos, edad: x.datos.edad, fecha: x.datos.fecha, horaInicio: x.datos.horaInicio };
  pnRecalc(); pnRepintar();
}
function pnBorrarHist(i) {
  if (!confirm("¿Borrar este protocolo del historial?")) return;
  var h = pnHist(); h.splice(i, 1);
  localStorage.setItem(PN_HIST_KEY, JSON.stringify(h));
  pnVerHistorial();
}


var pnPlan = null;       // { filas:[...], ts }
var pnPlanFiltro = { q: "", dr: "", soloDif: true, desde: "" };

function pnConPlanilla(fn, forzar) {
  if (pnPlan && !forzar) return fn();
  var root = document.getElementById("pnRoot");
  if (root) root.innerHTML = '<div class="adm-sec-title">Planilla de Cirugías</div><div style="padding:20px;color:#6b6a5a">Leyendo la planilla de Cirugías…</div>';
  pnCargarPlanilla(function(x, err) {
    if (!x) { if (root) root.innerHTML = '<div class="adm-sec-title">Planilla de Cirugías</div><div class="pn-aviso pn-err">' + pnEsc(err) + '</div><button class="deb-btn" onclick="pnRepintar()">← Volver</button>'; return; }
    pnPlan = x; fn();
  });
}

function pnVerPlanilla(forzar) { pnConPlanilla(pnPintarPlanilla, forzar); }

var PN_ESTADO = { ok: ["pn-si", "✓ OK"], nota: ["pn-ex", "Revisar"], falta: ["pn-ex", "Falta %"], exceso: ["pn-exceso-chip", "Pidió de más"] };
function pnPintarPlanilla() {
  var root = document.getElementById("pnRoot"); if (!root) return;
  var f = pnPlanFiltro, q = pnNorm(f.q), todas = pnPlan.filas;
  var drs = {}; todas.forEach(function(r){ if (r.dr) drs[r.dr.trim()] = 1; });
  var lista = todas.filter(function(r) {
    if (f.dr && r.dr.trim() !== f.dr) return false;
    if (f.desde && (!r.fecha || r.fecha < f.desde)) return false;
    if (f.soloDif && r.ev.estado === "ok") return false;
    if (q && pnNorm([r.paciente, r.dni, r.dr, r.nunTxt, r.dx].join(" ")).indexOf(q) < 0) return false;
    return true;
  });
  var nDif = todas.filter(function(r){ return r.ev.estado !== "ok"; }).length;
  var h = '<div class="adm-sec-title">Planilla de Cirugías · % adicionales pedidos</div>'
    + '<div class="deb-toolbar" style="flex-wrap:wrap;gap:6px;margin-bottom:8px">'
    +   '<button class="deb-btn" onclick="pnRepintar()">← Volver</button>'
    +   '<input class="pn-inp" style="width:200px" placeholder="Buscar paciente, DNI, código…" value="' + pnEsc(f.q) + '" oninput="pnPlanFiltro.q=this.value;clearTimeout(window._pnQ);window._pnQ=setTimeout(pnPintarPlanilla,250)">'
    +   '<select class="pn-sel" style="padding:6px" onchange="pnPlanFiltro.dr=this.value;pnPintarPlanilla()"><option value="">Todos los Dr.</option>'
    +     Object.keys(drs).sort().map(function(d){ return '<option' + (d === f.dr ? ' selected' : '') + '>' + pnEsc(d) + '</option>'; }).join("") + '</select>'
    +   '<label style="font-size:.72rem">Cirugías desde <input class="pn-inp" style="width:140px" type="date" value="' + f.desde + '" onchange="pnPlanFiltro.desde=this.value;pnPintarPlanilla()"></label>'
    +   '<label style="font-size:.72rem;display:flex;align-items:center;gap:4px"><input type="checkbox"' + (f.soloDif ? ' checked' : '') + ' onchange="pnPlanFiltro.soloDif=this.checked;pnPintarPlanilla()"> Solo con observaciones</label>'
    +   '<span style="flex:1"></span><button class="deb-btn" onclick="pnVerPlanilla(true)">↻ Recargar</button>'
    + '</div>'
    + '<div style="font-size:.72rem;color:#6b6a5a;margin-bottom:6px">' + todas.length + ' órdenes · <b>' + nDif + '</b> con observaciones · mostrando ' + Math.min(lista.length, 300) + (lista.length > 300 ? ' de ' + lista.length : '') + '. La planilla no tiene la hora ni el detalle de la cirugía: horario, radioscopía y ayudantes se confirman con el protocolo (botón Analizar).</div>';
  h += '<table class="pn-tab"><thead><tr><th>Fecha cx</th><th>Paciente</th><th>Dr</th><th style="text-align:right">Edad</th><th>NUN pedido</th><th style="text-align:right">Pedido</th><th style="text-align:right">Corresponde</th><th>Estado</th><th></th></tr></thead><tbody>';
  lista.slice(0, 300).forEach(function(r) {
    var es = PN_ESTADO[r.ev.estado] || PN_ESTADO.nota;
    h += '<tr><td style="white-space:nowrap">' + pnEsc(r.fecha ? r.fecha.split("-").reverse().join("/") : r.fechaTxt) + '</td>'
      + '<td>' + pnEsc(r.paciente) + '<div class="pn-ev" style="font-style:normal">' + pnEsc(r.entidad) + ' · ' + pnEsc(r.dx) + '</div></td>'
      + '<td>' + pnEsc(r.dr) + '</td><td class="num">' + (r.edad != null ? r.edad : '—') + '</td>'
      + '<td>' + pnEsc(r.nunTxt) + '</td><td class="num">' + (r.pedidoPct ? '+' + r.pedidoPct + '%' : '—') + '</td>'
      + '<td class="num">' + (r.ev.esperado ? '+' + r.ev.esperado + '%' : '—') + '</td>'
      + '<td><span class="pn-chip ' + es[0] + '">' + es[1] + '</span>'
      + (r.ev.cmp.tipo !== "ok" ? '<div class="pn-ev" style="font-style:normal">' + pnEsc(r.ev.cmp.txt) + '</div>' : '')
      + r.ev.notas.map(function(n){ return '<div class="pn-ev" style="font-style:normal">• ' + pnEsc(n) + '</div>'; }).join("") + '</td>'
      + '<td><button class="deb-btn" style="font-size:.7rem;padding:3px 8px" onclick="pnAbrirFila(' + r.idx + ')">Analizar</button></td></tr>';
  });
  h += '</tbody></table>';
  root.innerHTML = h;
}

function pnFilaPorIdx(idx) { return (pnPlan && pnPlan.filas || []).filter(function(r){ return r.idx === idx; })[0] || null; }
function pnFilaCompacta(r) {
  return { idx: r.idx, paciente: r.paciente, entidad: r.entidad, dx: r.dx, materiales: r.materiales, nunTxt: r.nunTxt, fechaTxt: r.fechaTxt, fecha: r.fecha, dr: r.dr, dni: r.dni, edad: r.edad, pedidoPct: r.pedidoPct,
    lado: r.lado, codigos: r.codigos, pedidoConc: r.pedidoConc, x2: r.x2 };
}
function pnAbrirFila(idx) {
  var r = pnFilaPorIdx(idx); if (!r) return;
  var bb = pnBaseDesdeFila(r);
  pnActual = { nombre: "Orden de " + r.paciente, texto: "", base: bb.base, baseEvid: bb.baseEvid, fila: pnFilaCompacta(r), manualVals: {}, ov: {}, facturado: r.pedidoPct, valor: "", ocr: 0, ts: Date.now() };
  pnRecalc(); pnRepintar(); window.scrollTo(0, 0);
}
function pnFilaResumenHtml(r) {
  return '<div class="pn-aviso" style="background:rgba(31,58,46,.07);font-size:.72rem">📋 <b>Planilla de Cirugías</b> (fila ' + r.idx + '): ' + pnEsc(r.paciente) + ' · ' + pnEsc(r.entidad) + ' · Dr ' + pnEsc(r.dr)
    + ' · edad ' + (r.edad != null ? r.edad : '—') + ' · cx ' + pnEsc(r.fechaTxt) + '<br>Dx: ' + pnEsc(r.dx) + (r.materiales ? ' · Materiales: ' + pnEsc(r.materiales) : '')
    + '<br>Pedido en la orden: <b>' + pnEsc(r.nunTxt) + '</b> <button class="deb-btn" style="font-size:.65rem;padding:1px 7px;margin-left:6px" onclick="pnDesvincular()">desvincular</button></div>';
}
function pnDesvincular() { pnActual.base = null; pnActual.baseEvid = null; pnActual.fila = null; pnRecalc(); pnRepintar(); }

// Busca en la planilla la orden del paciente del protocolo actual
function pnVincularPlanilla() {
  pnConPlanilla(function() {
    pnRepintar();
    var root = document.getElementById("pnRoot");
    var pac = (pnActual.datos && pnActual.datos.paciente) || "";
    var div = document.createElement("div");
    div.id = "pnVinc";
    div.className = "pn-aviso";
    div.style.background = "rgba(32,36,31,.05)";
    div.innerHTML = '<b>Elegí la orden de la planilla:</b> <input class="pn-inp" style="width:240px;margin:0 6px" id="pnVincQ" value="' + pnEsc(pac.split(/[ ,]+/)[0] || "") + '" oninput="pnVincListar()" placeholder="Apellido o DNI"> <button class="deb-btn" style="font-size:.7rem;padding:3px 8px" onclick="pnRepintar()">Cancelar</button><div id="pnVincList" style="margin-top:6px"></div>';
    root.insertBefore(div, root.children[2] || null);
    pnVincListar();
  });
}
function pnVincListar() {
  var q = pnNorm((document.getElementById("pnVincQ") || {}).value || ""), el = document.getElementById("pnVincList");
  if (!el) return;
  var toks = q.split(/\s+/).filter(function(t){ return t.length > 1; });
  var m = pnPlan.filas.filter(function(r){ var t = pnNorm(r.paciente + " " + r.dni.replace(/\D/g, "")); return toks.length && toks.every(function(k){ return t.indexOf(k) >= 0; }); }).slice(0, 12);
  el.innerHTML = m.length ? m.map(function(r){
    return '<div style="padding:4px 0;border-bottom:1px solid #d9d0b8;font-size:.74rem"><button class="deb-btn" style="font-size:.68rem;padding:2px 8px;margin-right:6px" onclick="pnVincularFila(' + r.idx + ')">Usar</button>'
      + pnEsc(r.paciente) + ' · ' + pnEsc(r.fechaTxt) + ' · Dr ' + pnEsc(r.dr) + ' · ' + pnEsc(r.nunTxt) + '</div>';
  }).join("") : '<div style="font-size:.72rem;color:#6b6a5a">Sin coincidencias.</div>';
}
function pnVincularFila(idx) {
  var r = pnFilaPorIdx(idx); if (!r) return;
  var bb = pnBaseDesdeFila(r);
  pnActual.base = bb.base; pnActual.baseEvid = bb.baseEvid; pnActual.fila = pnFilaCompacta(r);
  if (pnActual.facturado == null || pnActual.facturado === "") pnActual.facturado = r.pedidoPct;
  pnRecalc(); pnRepintar();
}
