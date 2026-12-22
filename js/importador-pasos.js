// ══════ IMPORTADOR EN 3 PASOS ══════
// Pedido de Marcelo, 15/12/2026: "¿cómo harías más sencillo el importador?".
// La pantalla de Importar Liquidación se reorganiza en 3 pasos (Archivos →
// Cheques → Revisar y cargar) con una sola zona para soltar todos los archivos
// del mes. No cambia ninguna cuenta: los campos, los botones y las funciones
// de js/importar-liquidacion.js son los mismos (mismos id), solo cambian de
// lugar. Este archivo agrega:
//   · la navegación entre pasos y el estado de cada uno ("qué falta");
//   · la zona de "soltá acá": reconoce cada archivo y lo pone en su campo de
//     siempre (fileCEOT, fileART, fileFAC, fileCM), corriendo lo mismo que
//     corría al elegirlo a mano;
//   · el detalle de liquidación de la clínica (DLQ 9042P, PDF): de ahí salen
//     los importes de Storz (compra y torre) y se completan solos en
//     "Otros gastos del mes" — antes había que tipearlos;
//   · Gasto a destiempo pasa a su propia pantalla (no es parte de la
//     importación del mes; sigue siendo el mismo formulario).

var impPasoActual = 1, impPasoPrevio = 1;
var impDropOtros = [];      // archivos soltados que no se reconocieron: [nombre]
var impDlq = null;          // { nombre, r (geaDlqParsear), origen } — último DLQ leído
var impCobroDpr = null;     // { nombre, items | error } — DPR de ART para Seguimiento de cobro
var impDropOcupado = '';    // texto mientras se leen archivos
var _impAbriendo = false;

function impIrPaso(n) {
  if (n === 'GD') {
    if (impPasoActual !== 'GD') impPasoPrevio = impPasoActual;
  } else {
    n = parseInt(n, 10) || 1;
  }
  impPasoActual = n;
  [1, 2, 3, 'GD'].forEach(function(k) {
    var el = document.getElementById('impPaso' + k);
    if (el) el.style.display = (k === n) ? '' : 'none';
  });
  var enGD = n === 'GD';
  if (!enGD) gdDesdeMenu = false;
  var vb = document.getElementById('gdVolverBtn');
  if (vb) vb.textContent = gdDesdeMenu ? '◂ Cerrar' : '◂ Volver a la importación';
  ['impPasos', 'impCargaBar', 'impGdLink'].forEach(function(id) {
    var el = document.getElementById(id);
    if (el) el.style.display = enGD ? 'none' : '';
  });
  impPasosActualizar();
  var ov = document.getElementById('importModal');
  if (ov) ov.scrollTop = 0;
}

// Gasto a destiempo desde el menú lateral (pedido de Marcelo, 15/12/2026:
// "me sirve que sea más visual"). Abre el importador directo en esa pantalla;
// como no se vino de la importación, "Volver" cierra en vez de ir al paso 1.
var gdDesdeMenu = false;

function abrirGastoDestiempo() {
  if (typeof cerrarAdmSidenav === 'function') cerrarAdmSidenav();
  abrirImportModal();
  gdDesdeMenu = true;
  impIrPaso('GD');
}

function gdVolver() {
  if (gdDesdeMenu) { cerrarImportModal(); return; }
  impIrPaso(impPasoPrevio);
}

// ── Estado de cada paso ──────────────────────────────────────────────
function impPasosActualizar() {
  var step2 = document.getElementById('impStep2');
  var procesado = !!(step2 && step2.style.display !== 'none');
  var cmRes = document.getElementById('impCMResultados');
  var hayCMRes = !!(cmRes && cmRes.style.display !== 'none');
  var set = function(id, prop, v) { var el = document.getElementById(id); if (el) el.style[prop] = v; };
  set('impPaso2Vacio', 'display', procesado ? 'none' : '');
  set('impPaso3Dist', 'display', procesado ? '' : 'none');
  set('impPaso3Vacio', 'display', (procesado || hayCMRes) ? 'none' : '');

  var items = (typeof impItemsCarga === 'function') ? impItemsCarga() : [];
  var it = function(t) { return items.filter(function(x) { return x.tipo === t; })[0]; };
  var f = function(id) { var el = document.getElementById(id); return el && el.files ? el.files.length : 0; };

  // Paso 1: archivos
  var tiene = [];
  if (f('fileCEOT')) tiene.push('CEOT');
  if (f('fileART')) tiene.push('ART');
  if (f('fileFAC') || window.facParsed) tiene.push('factura');
  if (f('fileCM')) tiene.push('CM');
  if (impDlq && !impDlq.r.error) tiene.push('DLQ');
  var ok1 = !!impPendienteArchivo || Object.keys(impCMTotales || {}).length > 0;
  var est1 = impDropOcupado ? 'leyendo…' : (tiene.length ? tiene.join(' · ') : 'falta el CEOT');
  if (tiene.length && !f('fileCEOT') && !Object.keys(impCMTotales || {}).length) est1 += ' · falta el CEOT';

  // Paso 2: lo que se tipea (cheques y total CM)
  var faltan = [], hay = 0;
  if (impPendienteArchivo) {
    var o = it('osde'), d = it('dist');
    if (o) { if (o.listo) hay++; else faltan.push('OSDE'); }
    if (d) { if (d.listo) hay++; else faltan.push(impColonInvalidos.length ? 'fechas Colón' : 'Colón'); }
  }
  var c = it('cm');
  if (c && Object.keys(impCMTotales || {}).length) { if (c.listo) hay++; else faltan.push('total CM'); }
  var est2 = faltan.length ? ('falta ' + faltan.join(', ')) : (hay ? '✓ completo' : '—');
  var ok2 = hay > 0 && !faltan.length;

  // Paso 3: cuántas cosas se van a grabar
  var n = items.filter(function(x) { return x.listo && !impCargaExcluidos[x.tipo]; }).length;
  var est3 = n ? (n + ' para cargar') : 'nada listo';

  [[1, est1, ok1], [2, est2, ok2], [3, est3, n > 0]].forEach(function(a) {
    var e = document.getElementById('impPasoEst' + a[0]);
    if (e) e.textContent = a[1];
    var b = document.getElementById('impPasoBtn' + a[0]);
    if (b) {
      b.classList.toggle('imp-paso-act', impPasoActual === a[0]);
      b.classList.toggle('imp-paso-ok', !!a[2]);
    }
  });
  impDropRender();
}

// ── Lista de archivos reconocidos ────────────────────────────────────
function impDropEsc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

function impDropFila(estado, que, det) {
  var ic = estado === 'ok' ? '✓' : estado === 'falta' ? '✗' : estado === 'aviso' ? '!' : '·';
  return '<div class="imp-drop-fila imp-drop-' + (estado === 'aviso' ? 'falta' : estado) + '">'
    + '<span class="imp-drop-ic">' + ic + '</span><span class="imp-drop-q">' + que + '</span>'
    + '<span class="imp-drop-det">' + det + '</span></div>';
}

// Período (pestaña) al que va el DLQ de la liquidación del mes ym: M + 1
// (mismo criterio que geaPanelTorre en gasto-equipo-anual.js).
function impDlqPestania(ym) {
  if (!/^\d{4}-\d{2}$/.test(ym || '')) return null;
  var t = parseInt(ym.slice(0, 4), 10) * 12 + parseInt(ym.slice(5), 10);   // mes siguiente (índice 0 = enero)
  return periodoIdDe(Math.floor(t / 12), t % 12);
}
// Al revés: qué liquidación (AAAAMM) corresponde a la pestaña elegida.
function impDlqPerDePestania(id) {
  var i = periodoInfo(id);
  if (!i) return null;
  var idx = (typeof i.idx === 'number') ? i.idx : MESES_NOMBRES.indexOf(i.nombre);
  if (idx < 0) return null;
  var t = i.anio * 12 + idx - 1;
  return String(Math.floor(t / 12)) + ('0' + (t % 12 + 1)).slice(-2);
}

function impDropRender() {
  var el = document.getElementById('impDropLista');
  if (!el) return;
  var nombre = function(id) { var x = document.getElementById(id); return x && x.files && x.files[0] ? x.files[0].name : ''; };
  var html = '';
  if (impDropOcupado) html += '<div class="imp-drop-fila"><span class="imp-drop-ic">⏳</span><span class="imp-drop-det">' + impDropEsc(impDropOcupado) + '</span></div>';

  var ceot = nombre('fileCEOT'), art = nombre('fileART');
  var det = ceot ? impDropEsc(ceot) : 'falta — es el único obligatorio para Diferidos, OSDE y Colón';
  var d = impMesDetectado;
  if (ceot && d && d.fRaw) det += ' <span class="imp-drop-opc">· facturación ' + d.fRaw.slice(4, 6) + '/' + d.fRaw.slice(0, 4) + '</span>';
  if (ceot && art) det += ' · <a href="javascript:void(0)" onclick="impDropIntercambiar()">¿están al revés? intercambiar con el ART</a>';
  html += impDropFila(ceot ? 'ok' : 'falta', 'CEOT', det);
  html += impDropFila(art ? 'ok' : 'opc', 'ART', art ? impDropEsc(art) : '<span class="imp-drop-opc">opcional</span>');

  var fac = nombre('fileFAC'), fp = window.facParsed;
  var facDet = fac ? impDropEsc(fac) : (fp ? 'traída del Buzón' : '<span class="imp-drop-opc">opcional — también se puede traer del Buzón en el paso 2</span>');
  if (fp && fp.facturaNro) facDet += ' <span class="imp-drop-opc">· N° ' + impDropEsc(fp.facturaNro) + '</span>';
  html += impDropFila((fac || fp) ? 'ok' : 'opc', 'Factura Colón', facDet);

  var cm = document.getElementById('fileCM'), nCM = cm && cm.files ? cm.files.length : 0;
  html += impDropFila(nCM ? 'ok' : 'opc', 'Centro Médico', nCM ? (nCM + ' CSV') : '<span class="imp-drop-opc">opcional</span>');

  html += impDropFila(impDlqEstado(), 'DLQ (Storz)', impDlqDetalle());
  var dprBuzon = ' · <a href="javascript:void(0)" onclick="impCobroDprDelBuzon(this)">📥 traer del Buzón</a>';
  if (impCobroDpr) {
    html += impDropFila(impCobroDpr.error ? 'aviso' : 'ok', 'Detalle ART', impDropEsc(impCobroDpr.nombre) + ' — '
      + (impCobroDpr.error ? '<span class="imp-drop-aviso">' + impDropEsc(impCobroDpr.error) + '</span>' + dprBuzon
        : impCobroDpr.items.length + ' práctica(s) para el Seguimiento de cobro'));
  } else {
    html += impDropFila('opc', 'Detalle ART', '<span class="imp-drop-opc">no hace falta — el PDF «DPR9008G…» de ART se trae solo del Buzón al Seguimiento de cobro apenas llega</span>' + dprBuzon);
  }

  impDropOtros.forEach(function(n) {
    html += impDropFila('aviso', '¿?', impDropEsc(n) + ' — no reconocí este archivo; si es uno de los de arriba, elegilo en «Elegir archivo por archivo».');
  });
  el.innerHTML = html;
}

function impDlqEstado() {
  if (!impDlq) return 'opc';
  if (impDlq.r.error || impDlq.r.cuenta !== '9042P') return 'aviso';
  var p = impDlqPestania(impDlq.r.mes), mes = document.getElementById('impMes');
  if (p && mes && p !== mes.value) return 'aviso';
  return 'ok';
}

function impDlqDetalle() {
  var buzon = ' <a href="javascript:void(0)" onclick="impDlqDelBuzon(this)">📥 traer del Buzón</a>';
  if (!impDlq) return '<span class="imp-drop-opc">opcional — completa solo los importes de Storz en «Otros gastos del mes»</span> ·' + buzon;
  var r = impDlq.r, nom = impDropEsc(impDlq.nombre);
  if (r.error) return nom + ' — <span class="imp-drop-aviso">' + impDropEsc(r.error) + '</span>';
  if (r.cuenta !== '9042P') return nom + ' — <span class="imp-drop-aviso">es de la cuenta ' + impDropEsc(r.cuenta || '?') + '; los descuentos de Storz vienen en el de la cuenta CEOT (9042P).</span>';
  var txt = nom + ' · compra ' + fmtImp(r.compra || 0) + ' · torre ' + fmtImp(r.torre || 0);
  if (r.expensas) txt += ' <span class="imp-drop-opc">(expensas ' + fmtImp(r.expensas) + ': no se reparte acá)</span>';
  if (impDlq.sinPlantilla && impDlq.sinPlantilla.length) txt += ' <span class="imp-drop-aviso">· no encontré en «Otros gastos» el renglón de ' + impDlq.sinPlantilla.join(' ni de ') + ': tipealo a mano.</span>';
  else txt += ' → completado en «Otros gastos del mes»';
  var p = impDlqPestania(r.mes), mes = document.getElementById('impMes');
  if (r.mes && p && mes && p !== mes.value) {
    txt += '<br><span class="imp-drop-aviso">⚠ Es la liquidación de ' + geaYmNombre(r.mes) + ', que va con la pestaña ' + periodoNombre(p)
      + ', y está elegida ' + periodoNombre(mes.value) + '. Revisá el mes o soltá el DLQ que corresponde.</span>';
  }
  return txt;
}

// ── Soltar / elegir archivos ─────────────────────────────────────────
function impDropElegidos(input) {
  var files = Array.prototype.slice.call(input.files || []);
  input.value = '';
  if (files.length) impDropArchivos(files);
}

function impPonerArchivos(id, files) {
  var input = document.getElementById(id);
  if (!input) return false;
  try {
    var dt = new DataTransfer();
    files.forEach(function(f) { dt.items.add(f); });
    input.files = dt.files;
    return true;
  } catch (e) { return false; }
}

async function impPdfLineas(file) {
  if (!window.pdfjsLib || typeof geaPdfLineas !== 'function') return [];
  var pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise, lineas = [];
  for (var p = 1; p <= pdf.numPages; p++) lineas = lineas.concat(geaPdfLineas((await (await pdf.getPage(p)).getTextContent()).items));
  return lineas;
}

// 'ceot' | 'art' | 'cm' | 'fac' | 'dlq' | 'xls?' (planilla sin nombre claro) | null
async function impDropClasificar(file) {
  var n = String(file.name || ''), ext = (n.match(/\.([a-z0-9]+)$/i) || [])[1];
  ext = ext ? ext.toLowerCase() : '';
  var esArt = /(^|[^a-z])art(?![a-z])/i.test(n.replace(/\.[^.]+$/, ''));
  if (ext === 'txt') return 'ceot';
  if (ext === 'csv') return esArt ? 'art' : 'cm';
  if (ext === 'xlsx' || ext === 'xls') {
    if (esArt) return 'art';
    if (/ceot|profesional/i.test(n)) return 'ceot';
    return 'xls?';
  }
  if (ext === 'pdf') {
    if (/dlq/i.test(n)) return 'dlq';
    // Detalle de prácticas (DPR9008G…): no es la factura; va al Seguimiento de cobro.
    if (/dpr/i.test(n)) return 'dpr';
    if (/fac/i.test(n)) return 'fac';
    try {
      var lineas = await impPdfLineas(file);
      var texto = lineas.join('\n');
      if (/TOTAL FACTURA|Factura\s*N[ªa°]/i.test(texto)) return 'fac';
      if (typeof geaDlqParsear === 'function' && lineas.length && !geaDlqParsear(lineas, n).error) return 'dlq';
    } catch (e) {}
    return 'fac';
  }
  return null;
}

async function impDropArchivos(files) {
  files = Array.prototype.slice.call(files || []);
  if (!files.length) return;
  if (impPasoActual !== 1) impIrPaso(1);
  impDropOcupado = 'Leyendo ' + files.length + ' archivo' + (files.length === 1 ? '' : 's') + '…';
  impPasosActualizar();
  var g = { ceot: [], art: [], cm: [], fac: [], dlq: [], dpr: [], 'xls?': [] };
  impDropOtros = [];
  for (var i = 0; i < files.length; i++) {
    var t = await impDropClasificar(files[i]);
    if (t && g[t]) g[t].push(files[i]); else impDropOtros.push(files[i].name);
  }
  // Planillas sin "CEOT" ni "ART" en el nombre: la primera es el CEOT (si no vino
  // otro), la que sigue el ART. Si quedan al revés, se intercambian con un clic.
  g['xls?'].forEach(function(f) {
    if (!g.ceot.length) g.ceot.push(f);
    else if (!g.art.length) g.art.push(f);
    else impDropOtros.push(f.name);
  });
  if (g.ceot.length > 1) g.ceot.slice(1).forEach(function(f) { impDropOtros.push(f.name + ' (vino más de un CEOT: se usó ' + g.ceot[0].name + ')'); });
  if (g.art.length > 1) g.art.slice(1).forEach(function(f) { impDropOtros.push(f.name + ' (vino más de un ART: se usó ' + g.art[0].name + ')'); });
  if (g.fac.length > 1) g.fac.slice(1).forEach(function(f) { impDropOtros.push(f.name + ' (vino más de una factura: se usó ' + g.fac[0].name + ')'); });
  if (g.dlq.length > 1) g.dlq.slice(1).forEach(function(f) { impDropOtros.push(f.name + ' (vino más de un DLQ: se usó ' + g.dlq[0].name + ')'); });

  try {
    // Mismo orden y mismas funciones que los onchange de cada campo.
    if (g.ceot.length) impPonerArchivos('fileCEOT', [g.ceot[0]]);
    if (g.art.length && impPonerArchivos('fileART', [g.art[0]])) {
      impDropOcupado = 'Leyendo el ART…'; impPasosActualizar();
      await detectarTotalART();
    }
    if (g.ceot.length || g.art.length) {
      impDropOcupado = 'Procesando el CEOT…'; impPasosActualizar();
      await autoProcesarArchivos();
    }
    if (g.cm.length && impPonerArchivos('fileCM', g.cm)) {
      impDropOcupado = 'Leyendo los CSV del Centro Médico…'; impPasosActualizar();
      await procesarCentroMedico();
    }
    if (g.fac.length && impPonerArchivos('fileFAC', [g.fac[0]])) {
      impDropOcupado = 'Leyendo la factura Colón…'; impPasosActualizar();
      facBuzonLimpiar();
      await facCargarPDF(g.fac[0]);
    }
    if (g.dlq.length) {
      impDropOcupado = 'Leyendo el DLQ…'; impPasosActualizar();
      await impDlqLeerArchivo(g.dlq[0]);
    }
    if (g.dpr.length && typeof cobroLeerDpr === 'function') {
      impDropOcupado = 'Leyendo el detalle de prácticas de ART…'; impPasosActualizar();
      var dprF = g.dpr.filter(function(f) { return !cobroEsDprCeot(f.name); })[0] || g.dpr[0];
      g.dpr.forEach(function(f) { if (f !== dprF) impDropOtros.push(f.name + ' (vino más de un DPR: se usó ' + dprF.name + ')'); });
      try { impCobroDpr = { nombre: dprF.name, items: await cobroLeerDpr(dprF) }; }
      catch (e) { impCobroDpr = { nombre: dprF.name, error: e.message }; }
      if (impPendienteArchivo && typeof impMsgsPendienteArchivo === 'function') impMsgsPendienteArchivo(false);
    }
  } catch (e) {
    mostrarImpError('Error leyendo los archivos: ' + e.message);
  }
  impDropOcupado = '';
  impPasosActualizar();
}

// CEOT ↔ ART, por si la planilla sin nombre claro quedó en el campo equivocado.
async function impDropIntercambiar() {
  var c = document.getElementById('fileCEOT'), a = document.getElementById('fileART');
  var fc = c.files[0], fa = a.files[0];
  if (!fc || !fa) return;
  impPonerArchivos('fileCEOT', [fa]);
  impPonerArchivos('fileART', [fc]);
  impDropOcupado = 'Intercambiando…'; impPasosActualizar();
  try {
    await detectarTotalART();
    await autoProcesarArchivos();
  } catch (e) { mostrarImpError('Error: ' + e.message); }
  impDropOcupado = '';
  impPasosActualizar();
}

// ── DLQ: importes de Storz → "Otros gastos del mes" ──────────────────
async function impDlqLeerArchivo(file) {
  var r;
  try { r = await geaDlqLeer(await file.arrayBuffer(), file.name); }
  catch (e) { r = { error: 'No se pudo leer el PDF: ' + e.message, items: [] }; }
  impDlqAplicar(file.name, r);
}

function impDlqAplicar(nombre, r) {
  impDlq = { nombre: nombre, r: r, sinPlantilla: [] };
  if (!r.error && r.cuenta === '9042P') {
    var lista = (typeof GASTOS_EXTRA_DEFAULT !== 'undefined' && GASTOS_EXTRA_DEFAULT) || [];
    var buscar = function(id, re) {
      return lista.filter(function(x) { return x.id === id; })[0]
        || lista.filter(function(x) { return re.test(x.concepto || ''); })[0];
    };
    [['compra', buscar('storz-compra', /compra/i)], ['torre', buscar('storz-torre', /torre/i)]].forEach(function(p) {
      var monto = Math.round((r[p[0]] || 0) * 100) / 100;
      var input = p[1] && document.getElementById('impGastoExtra_' + p[1].id);
      if (!input) { if (monto > 0) impDlq.sinPlantilla.push(p[0]); return; }
      // Un 0 en el DLQ (p. ej. la compra ya terminó) no borra lo que se haya tipeado.
      if (monto > 0 || !input.value) {
        input.value = monto > 0 ? fmtMontoArt(monto) : '';
        input.dispatchEvent(new Event('input', { bubbles: true }));   // recalcula como si se tipeara
      }
    });
  }
  impPasosActualizar();
}

// Trae del Buzón el DLQ (cuenta 9042P) de la liquidación que va con la pestaña elegida.
async function impDlqDelBuzon(a) {
  var mes = document.getElementById('impMes').value;
  var per = impDlqPerDePestania(mes);
  if (typeof bzCargar !== 'function' || typeof bzPedir !== 'function') { alert('El módulo Buzón no está cargado.'); return; }
  if (a) a.textContent = '⏳ buscando…';
  try {
    var j = (typeof buzonDatos !== 'undefined' && buzonDatos) || await bzCargar();
    var l = (j.liq || []).filter(function(x) { return x.cta === '9042P' && x.tipo === 'DLQ' && x.per === per; })[0];
    if (!l) {
      alert('El Buzón no tiene el detalle de liquidación (DLQ) de ' + (per ? geaYmNombre(per.slice(0, 4) + '-' + per.slice(4)) : '?')
        + ', que es el que va con la pestaña ' + periodoNombre(mes) + '.');
      impPasosActualizar();
      return;
    }
    var k = await bzPedir({ accion: 'bzliq', id: l.per + '|' + l.cta + '|' + l.tipo });
    var bin = atob(k.b64), u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    var nombre = k.name || ('DLQ9042P' + l.per + '.pdf');
    var r;
    try { r = await geaDlqLeer(u8, nombre); } catch (e) { r = { error: 'No se pudo leer el PDF: ' + e.message, items: [] }; }
    impDlqAplicar(nombre + ' (Buzón)', r);
  } catch (e) {
    alert('No se pudo leer el Buzón: ' + e.message);
    impPasosActualizar();
  }
}

// Trae del Buzón el detalle de prácticas de ART (cuenta 9008G, DPR) de la
// misma liquidación que el DLQ de la pestaña elegida, para el Seguimiento de
// cobro (js/seguimiento-cobro.js). Mismo camino que impDlqDelBuzon.
async function impCobroDprDelBuzon(a) {
  var mes = document.getElementById('impMes').value;
  var per = impDlqPerDePestania(mes);
  if (typeof bzCargar !== 'function' || typeof bzPedir !== 'function') { alert('El módulo Buzón no está cargado.'); return; }
  if (typeof cobroLeerDpr !== 'function') { alert('El Seguimiento de cobro no está cargado: recargá la página.'); return; }
  if (a) a.textContent = '⏳ buscando…';
  try {
    var j = (typeof buzonDatos !== 'undefined' && buzonDatos) || await bzCargar();
    var l = (j.liq || []).filter(function(x) { return x.cta === '9008G' && x.tipo === 'DPR' && x.per === per; })[0];
    if (!l) {
      alert('El Buzón no tiene el detalle de prácticas de ART (DPR9008G) de ' + (per ? geaYmNombre(per.slice(0, 4) + '-' + per.slice(4)) : '?')
        + ', que es el que va con la pestaña ' + periodoNombre(mes) + '.');
      impPasosActualizar();
      return;
    }
    var k = await bzPedir({ accion: 'bzliq', id: l.per + '|' + l.cta + '|' + l.tipo });
    var bin = atob(k.b64), u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    var nombre = k.name || ('DPR9008G' + l.per + '.pdf');
    try { impCobroDpr = { nombre: nombre + ' (Buzón)', items: await cobroLeerDpr(new File([u8], nombre, { type: 'application/pdf' })) }; }
    catch (e) { impCobroDpr = { nombre: nombre + ' (Buzón)', error: e.message }; }
    if (impPendienteArchivo && typeof impMsgsPendienteArchivo === 'function') impMsgsPendienteArchivo(false);
    impPasosActualizar();
  } catch (e) {
    alert('No se pudo leer el Buzón: ' + e.message);
    impPasosActualizar();
  }
}

// ── Enganches con importar-liquidacion.js (sin cambiar lo que hacen) ──
(function() {
  // Cada vez que cambia algo del importador se repinta la barra de carga:
  // ahí mismo se actualizan los pasos.
  var _barra = impRenderBarraCarga;
  impRenderBarraCarga = function() {
    var r = _barra.apply(this, arguments);
    impPasosActualizar();
    return r;
  };

  var _abrir = abrirImportModal;
  abrirImportModal = function() {
    impDropOtros = []; impDlq = null; impCobroDpr = null; impDropOcupado = '';
    var di = document.getElementById('impDropInput');
    if (di) di.value = '';
    _impAbriendo = true;
    try { return _abrir.apply(this, arguments); }
    finally { _impAbriendo = false; impIrPaso(1); }
  };

  // Al volver a dibujar la lista de "Otros gastos" (p. ej. cuando llega la
  // plantilla del Sheet) no se pierden los importes ya tipeados o traídos del DLQ.
  var _gex = gastosExtraRenderLista;
  gastosExtraRenderLista = function() {
    var antes = {};
    if (!_impAbriendo) {
      document.querySelectorAll('#impGastosExtraList input[id^="impGastoExtra_"]').forEach(function(i) { if (i.value) antes[i.id] = i.value; });
    }
    var r = _gex.apply(this, arguments);
    Object.keys(antes).forEach(function(id) { var i = document.getElementById(id); if (i && !i.value) i.value = antes[id]; });
    return r;
  };

  // El aviso del mes también dice adónde va el Centro Médico.
  var _aviso = impMesAvisoActualizar;
  impMesAvisoActualizar = function() {
    var r = _aviso.apply(this, arguments);
    var el = document.getElementById('impMesAviso'), cm = document.getElementById('impMesCM');
    if (el && cm && cm.value) {
      el.innerHTML = el.innerHTML.replace(/(los cheques Colón, a <b>[^<]*<\/b>)\./, '$1; el Centro Médico, a <b>' + periodoNombre(cm.value) + '</b>.');
    }
    return r;
  };
  var _cmAviso = cmAvisoActualizar;
  cmAvisoActualizar = function() {
    var r = _cmAviso.apply(this, arguments);
    impMesAvisoActualizar();
    return r;
  };

  function instalar() {
    var modal = document.getElementById('importModal');
    var zona = document.getElementById('impDrop');
    if (!modal || !zona) return;
    // Se puede soltar en cualquier parte de la ventana (si no, el navegador
    // abriría el archivo y se perdería lo cargado).
    var hayArchivos = function(ev) { return ev.dataTransfer && Array.prototype.indexOf.call(ev.dataTransfer.types || [], 'Files') !== -1; };
    modal.addEventListener('dragover', function(ev) {
      if (!hayArchivos(ev)) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = 'copy';
      zona.classList.add('imp-drop-sobre');
    });
    modal.addEventListener('dragleave', function(ev) {
      if (ev.target === zona || !modal.contains(ev.relatedTarget)) zona.classList.remove('imp-drop-sobre');
    });
    modal.addEventListener('drop', function(ev) {
      if (!hayArchivos(ev)) return;
      ev.preventDefault();
      zona.classList.remove('imp-drop-sobre');
      if (impPasoActual === 'GD') return;
      impDropArchivos(ev.dataTransfer.files);
    });
    // Elegidos a mano (campo por campo): la lista y los pasos se actualizan igual.
    modal.addEventListener('change', function(ev) {
      var id = (ev.target && ev.target.id) || '';
      if (id === 'fileCEOT' || id === 'fileART' || id === 'fileFAC' || id === 'fileCM') setTimeout(impPasosActualizar, 0);
      if (id === 'impMes') setTimeout(impPasosActualizar, 0);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalar);
  else instalar();
})();
