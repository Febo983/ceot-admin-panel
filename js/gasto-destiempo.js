// ══════ GASTO A DESTIEMPO ════════════════════════════════════════
// Pedido de Marcelo, 19/11/2026: poder cargar un gasto DESPUÉS de haber
// importado la liquidación (sin volver a subir archivos). Se elige un monto por
// profesional (no necesariamente iguales) y se descuenta, en partes iguales,
// de TODOS los cheques Colón que todavía no se acreditaron (fecha posterior a la
// fecha de corte, hoy por defecto), leyendo y reescribiendo la planilla de
// Liquidación con los mismos endpoints que usa el importador
// (action=leer / action=import, tipo=dist).
//
// Desde el 30/11/2026 también se puede descontar todo de UNA acreditación CM
// (action=leer / action=import, tipo=cm), elegido en "Descontar de".
//
// Cada aplicación queda registrada (ceot_gastos_destiempo, con sync) con los
// importes exactos restados por cheque, para poder deshacerla.
// OJO: si después se vuelve a importar un mes, la distribución pisa estos
// descuentos (el importador reescribe el cheque completo). El panel lo detecta,
// avisa y permite volver a aplicarlos: ver gdMarcarPisados / gdReaplicar.

// Ids de período del panel (2026 sin año, 2027 con año pegado) — js/datos.js.
var GD_MESES = PERIODOS_TODOS;
var GASTOS_DESTIEMPO = [];
var _gdPlan = null; // último plan calculado en la vista previa

function gdEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function(c) {
    return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c];
  });
}

// ── Registro persistente ──
function gdCargar() {
  try {
    var raw = localStorage.getItem('ceot_gastos_destiempo');
    GASTOS_DESTIEMPO = raw ? (JSON.parse(raw) || []) : [];
  } catch (e) { GASTOS_DESTIEMPO = []; }
  gdRenderHistorial();
  syncPull('ceot_gastos_destiempo', function() {
    try {
      var raw2 = localStorage.getItem('ceot_gastos_destiempo');
      GASTOS_DESTIEMPO = raw2 ? (JSON.parse(raw2) || []) : [];
    } catch (e) {}
    gdRenderHistorial();
  });
}
function gdGuardar() {
  localStorage.setItem('ceot_gastos_destiempo', JSON.stringify(GASTOS_DESTIEMPO));
  syncPush('ceot_gastos_destiempo');
}

// ── Formulario ──
function gdInicializarForm() {
  var wrap = document.getElementById('gdSocios');
  if (wrap && !wrap.getAttribute('data-listo')) {
    wrap.setAttribute('data-listo', '1');
    wrap.innerHTML = SOCIOS_IMP.map(function(k) {
      return '<div style="display:flex;align-items:center;gap:6px">'
        + '<span style="flex:1;font-size:.72rem;font-weight:700">' + gdEsc(k) + '</span>'
        + '<input type="text" inputmode="decimal" class="imp-colon-input gd-monto" data-socio="' + gdEsc(k)
        + '" placeholder="$ monto" style="max-width:120px" oninput="gdInvalidarPlan()"></div>';
    }).join('');
  }
  var f = document.getElementById('gdCorte');
  if (f && !f.value) {
    var h = new Date();
    f.value = h.getFullYear() + '-' + String(h.getMonth() + 1).padStart(2, '0') + '-' + String(h.getDate()).padStart(2, '0');
  }
  // Selector de acreditación CM: mismas opciones que "Mes CM" del importador.
  var selCM = document.getElementById('gdMesCM'), srcCM = document.getElementById('impMesCM');
  if (selCM && srcCM && !selCM.options.length) {
    selCM.innerHTML = srcCM.innerHTML;
    var mesHoy = typeof cmMesAcreditacionHoy === 'function' ? cmMesAcreditacionHoy() : srcCM.value;
    selCM.value = selCM.querySelector('option[value="' + mesHoy + '"]') ? mesHoy : srcCM.value;
  }
  gdDestinoCambio();
  gdCargar();
}

// "colon" (repartido en los cheques Colón por acreditar) o "cm" (todo de una acreditación CM).
function gdDestino() {
  var el = document.getElementById('gdDestino');
  return el && el.value === 'cm' ? 'cm' : 'colon';
}
function gdDestinoCambio() {
  var cm = gdDestino() === 'cm';
  var a = document.getElementById('gdCampoCorte'), b = document.getElementById('gdCampoCM');
  if (a) a.style.display = cm ? 'none' : '';
  if (b) b.style.display = cm ? '' : 'none';
  gdInvalidarPlan();
}

// Límites opcionales del reparto (pedido de Marcelo, 09/12/2026, con
// "Finalizacion Consultorios": 8 cuotas desde el 09/12, entre diciembre y enero):
//   - Cuotas: se descuenta de los primeros N cheques posteriores al corte.
//   - Hasta: solo cheques con fecha hasta esa (inclusive).
// Vacíos = como antes, todos los cheques que siguen al corte.
function gdCorteCambio() {
  gdInvalidarPlan();
}

function gdInvalidarPlan() {
  _gdPlan = null;
  var b = document.getElementById('gdBtnAplicar');
  if (b) b.style.display = 'none';
}

function gdMensaje(html, tipo) {
  var el = document.getElementById('gdMsg');
  if (!el) return;
  el.style.color = tipo === 'err' ? '#b13a2c' : (tipo === 'ok' ? '#1f6b3a' : 'rgba(32,36,31,.7)');
  el.innerHTML = html;
}

function gdLeerMontos() {
  var montos = {};
  var els = document.querySelectorAll('#gdSocios .gd-monto');
  for (var i = 0; i < els.length; i++) {
    var v = Math.abs(parsearMontoImp(els[i].value));
    if (v > 0) montos[els[i].getAttribute('data-socio')] = Math.round(v);
  }
  return montos;
}

// ── Lectura de la planilla ──
async function gdLeerMes(mes) {
  var resp = await fetch(authURL(LIQUIDACION_ENDPOINT + '?action=leer&tipo=dist&mes=' + mes));
  var data = await resp.json();
  if (!data.ok) throw new Error(data.error || 'error leyendo ' + mes);
  return data.cheques || [];
}

// Acreditación CM de un período: {PROFESIONAL: importe}.
async function gdLeerCM(mes) {
  var resp = await fetch(authURL(LIQUIDACION_ENDPOINT + '?action=leer&tipo=cm&mes=' + await cmClaveSheet(mes)));
  var data = await resp.json();
  if (!data.ok) throw new Error(data.error || 'error leyendo CM de ' + mes);
  var v = data.valores || {}, out = {};
  Object.keys(v).forEach(function(k) { out[k] = parseFloat(v[k]) || 0; });
  return out;
}
async function gdEscribirCM(mes, valores) {
  var url = LIQUIDACION_ENDPOINT + '?action=import&tipo=cm&mes=' + await cmClaveSheet(mes)
    + '&valores=' + encodeURIComponent(JSON.stringify(valores));
  var data = await (await fetch(authURL(url))).json();
  if (!data.ok) throw new Error(data.error || 'error escribiendo CM de ' + mes);
  return data;
}

// Vista previa cuando el gasto sale entero de una acreditación CM.
async function gdPrevisualizarCM(concepto, montos) {
  var mes = document.getElementById('gdMesCM').value;
  if (!mes) { gdMensaje('Elegí el período de la acreditación CM.', 'err'); return; }
  gdMensaje('Leyendo la acreditación CM…');
  document.getElementById('gdBtnAplicar').style.display = 'none';
  _gdPlan = null;
  var actuales;
  try { actuales = await gdLeerCM(mes); }
  catch (e) { gdMensaje('✗ ' + gdEsc(e.message), 'err'); return; }
  var total = Object.keys(actuales).reduce(function(s, k) { return s + actuales[k]; }, 0);
  if (!(total > 0)) { gdMensaje('No hay acreditación CM cargada para ' + gdEsc(periodoNombre(mes)) + '. Cargala primero.', 'err'); return; }

  var cheque = { mes: mes, fecha: 'CM', tipo: 'cm', d: actuales };
  _gdPlan = { concepto: concepto, montos: montos, futuros: [cheque], aplicar: [montos], destino: 'cm' };

  var negativos = [];
  var html = '<div style="font-size:.72rem;margin:6px 0">Se descuenta entero de la <strong>acreditación CM de '
    + gdEsc(periodoNombre(mes)) + '</strong>.</div>';
  html += '<div class="imp-table-wrap"><table class="imp-table"><thead><tr><th style="text-align:left">Profesional</th>'
    + '<th>Descuento</th><th>CM antes</th><th>CM después</th></tr></thead><tbody>';
  Object.keys(montos).forEach(function(k) {
    var antes = actuales[k] || 0, despues = antes - montos[k];
    if (despues < 0) negativos.push(k + ' quedaría en ' + fmtImp(despues));
    html += '<tr><td class="ipt-name">' + gdEsc(k) + '</td><td class="ipt-num">−' + fmtImp(montos[k]) + '</td>'
      + '<td class="ipt-num">' + fmtImp(antes) + '</td><td class="ipt-num"' + (despues < 0 ? ' style="color:#b13a2c"' : '') + '>'
      + fmtImp(despues) + '</td></tr>';
  });
  html += '</tbody></table></div>';
  if (negativos.length) {
    html += '<div style="font-size:.68rem;color:#b13a2c;margin-top:6px">⚠ Quedarían en negativo en el CM:<br>' + negativos.map(gdEsc).join('<br>') + '</div>';
  }
  gdMensaje(html);
  document.getElementById('gdBtnAplicar').style.display = 'inline-block';
}

// "DD/MM" de la pestaña del mes → Date. La pestaña no trae año: se toma el del período
// (periodoInfo) y se corrige solo si el mes del cheque queda a más de 6 meses de la
// pestaña (ej. un cheque 05/01 en la pestaña de diciembre es del año siguiente).
function gdFechaCheque(fecha, mesId) {
  var info = periodoInfo(mesId);
  if (!info) return null;
  var p = String(fecha).split('/');
  var dd = parseInt(p[0], 10), mm = parseInt(p[1], 10);
  if (!dd || !mm) return null;
  var anio = info.anio, mesIdx = info.idx + 1;
  if (mm < mesIdx - 6) anio += 1;
  else if (mm > mesIdx + 6) anio -= 1;
  return new Date(anio, mm - 1, dd);
}

// Reparte un total entero en n partes enteras (el resto, de a 1 peso, a las primeras).
function gdPartes(total, n) {
  var base = Math.floor(total / n), resto = total - base * n, out = [];
  for (var i = 0; i < n; i++) out.push(base + (i < resto ? 1 : 0));
  return out;
}

async function gdPrevisualizar() {
  var concepto = (document.getElementById('gdConcepto').value || '').trim();
  var montos = gdLeerMontos();
  if (!concepto) { gdMensaje('Ponele un concepto al gasto.', 'err'); return; }
  if (!Object.keys(montos).length) { gdMensaje('Cargá el monto de al menos un profesional.', 'err'); return; }
  if (gdDestino() === 'cm') { await gdPrevisualizarCM(concepto, montos); return; }
  var corteStr = document.getElementById('gdCorte').value;
  if (!corteStr) { gdMensaje('Elegí la fecha de corte.', 'err'); return; }
  var cp = corteStr.split('-');
  var corte = new Date(parseInt(cp[0], 10), parseInt(cp[1], 10) - 1, parseInt(cp[2], 10));
  var hastaStr = (document.getElementById('gdHasta') || {}).value || '';
  var hasta = null;
  if (hastaStr) {
    var hp = hastaStr.split('-');
    hasta = new Date(parseInt(hp[0], 10), parseInt(hp[1], 10) - 1, parseInt(hp[2], 10));
    if (hasta <= corte) { gdMensaje('La fecha "hasta" tiene que ser posterior a la de corte.', 'err'); return; }
  }

  gdMensaje('Leyendo la planilla…');
  document.getElementById('gdBtnAplicar').style.display = 'none';
  _gdPlan = null;

  // Meses a revisar: desde 3 meses antes de la fecha de corte hasta el último período del panel.
  var idCorte = periodoIdDe(corte.getFullYear(), corte.getMonth());
  var desde = Math.max(0, (idCorte ? GD_MESES.indexOf(idCorte) : 0) - 3);
  var futuros = []; // {mes, mesIdx, fecha, d}
  var errores = [], vacios = 0;
  for (var i = desde; i < GD_MESES.length; i++) {
    try {
      var chs = await gdLeerMes(GD_MESES[i]);
      // Pestañas futuras que todavía no existen vuelven vacías: con 3 seguidas se corta.
      vacios = chs.length ? 0 : vacios + 1;
      if (vacios >= 3 && i > desde + 3) break;
      chs.forEach(function(c) {
        var dt = gdFechaCheque(c.fecha, GD_MESES[i]);
        if (dt && dt > corte && (!hasta || dt <= hasta)) futuros.push({ mes: GD_MESES[i], mesIdx: i, fecha: c.fecha, dt: dt, d: c.d || {} });
      });
    } catch (e) {
      // un mes sin pestaña no es un problema; sí lo es si falla el mes de corte
      errores.push(GD_MESES[i] + ': ' + e.message);
    }
  }
  futuros.sort(function(a, b) { return a.dt - b.dt; });
  var cuotasStr = String((document.getElementById('gdCuotas') || {}).value || '').trim();
  if (cuotasStr) {
    var cuotas = parseInt(cuotasStr, 10);
    if (!(cuotas > 0)) { gdMensaje('La cantidad de cuotas tiene que ser un número mayor a 0.', 'err'); return; }
    if (futuros.length < cuotas) {
      gdMensaje('Pediste ' + cuotas + ' cuotas pero solo hay ' + futuros.length + ' cheque(s) cargados en la planilla después del corte' + (hasta ? ' y hasta la fecha elegida' : '') + '. Cargá los cheques que faltan o bajá la cantidad.', 'err');
      return;
    }
    futuros = futuros.slice(0, cuotas);
  }
  if (!futuros.length) {
    gdMensaje('No encontré ningún cheque Colón con fecha posterior a la de corte' + (hasta ? ' y hasta la fecha elegida' : '') + '.' +
      (errores.length ? ' (' + gdEsc(errores.join('; ')) + ')' : ''), 'err');
    return;
  }

  // Plan: por cada socio, su monto en N partes enteras, una por cheque futuro.
  var n = futuros.length, negativos = [];
  var aplicar = futuros.map(function() { return {}; });
  Object.keys(montos).forEach(function(k) {
    var partes = gdPartes(montos[k], n);
    futuros.forEach(function(c, idx) {
      aplicar[idx][k] = partes[idx];
      var actual = c.d[k] != null ? c.d[k] : 0;
      if (actual - partes[idx] < 0) negativos.push(k + ' en el cheque del ' + c.fecha + ' (' + c.mes + ') quedaría en ' + fmtImp(actual - partes[idx]));
    });
  });

  _gdPlan = { concepto: concepto, montos: montos, futuros: futuros, aplicar: aplicar };

  var socios = Object.keys(montos);
  var html = '<div style="font-size:.72rem;margin:6px 0">Se descuenta de <strong>' + n + ' cheque(s)</strong> por acreditar: '
    + futuros.map(function(c) { return gdEsc(c.fecha) + ' (' + gdEsc(c.mes) + ')'; }).join(', ') + '.</div>';
  html += '<div class="imp-table-wrap"><table class="imp-table"><thead><tr><th style="text-align:left">Profesional</th><th>Total gasto</th>'
    + futuros.map(function(c) { return '<th>' + gdEsc(c.fecha) + '</th>'; }).join('') + '</tr></thead><tbody>';
  socios.forEach(function(k) {
    html += '<tr><td class="ipt-name">' + gdEsc(k) + '</td><td class="ipt-num">' + fmtImp(montos[k]) + '</td>'
      + futuros.map(function(c, idx) {
        var actual = c.d[k] != null ? c.d[k] : 0;
        return '<td class="ipt-num" style="font-size:.66rem">−' + fmtImp(aplicar[idx][k]) + '<br><span style="color:rgba(32,36,31,.45)">'
          + fmtImp(actual) + ' → ' + fmtImp(actual - aplicar[idx][k]) + '</span></td>';
      }).join('') + '</tr>';
  });
  html += '</tbody></table></div>';
  if (negativos.length) {
    html += '<div style="font-size:.68rem;color:#b13a2c;margin-top:6px">⚠ Quedarían cheques en negativo:<br>' + negativos.map(gdEsc).join('<br>') + '</div>';
  }
  if (errores.length) {
    html += '<div style="font-size:.64rem;color:rgba(32,36,31,.5);margin-top:4px">Meses sin leer: ' + gdEsc(errores.join('; ')) + '</div>';
  }
  gdMensaje(html);
  document.getElementById('gdBtnAplicar').style.display = 'inline-block';
}

// ── Escritura ──
async function gdEscribirMes(mes, cheques) {
  var url = LIQUIDACION_ENDPOINT + '?action=import&tipo=dist&mes=' + mes
    + '&cheques=' + encodeURIComponent(JSON.stringify(cheques));
  var resp = await fetch(authURL(url));
  var data = await resp.json();
  if (!data.ok) throw new Error(data.error || 'error escribiendo ' + mes);
  if (data.chequesNoEncontrados && data.chequesNoEncontrados.length) {
    throw new Error('no encontré la columna del cheque ' + data.chequesNoEncontrados.join(', ') + ' en ' + mes);
  }
  return data;
}

// Aplica deltas (signo +1 = descontar, −1 = devolver) a cheques de la planilla.
// items: [{mes, fecha, d:{K:importe}}]. Relee cada mes ANTES de escribir, así se
// parte del valor real de la planilla y no de uno viejo de la vista previa.
// Devuelve [{mes, fecha, d}] de lo realmente escrito.
async function gdAplicarDeltas(items, signo) {
  var porMes = {};
  var hechos = [];
  // Ítems de acreditación CM: se releen, se modifica solo lo de cada profesional
  // y se reescribe el mapa completo del período (así no se pisa a nadie).
  var itemsCM = items.filter(function(it) { return it.tipo === 'cm'; });
  for (var j = 0; j < itemsCM.length; j++) {
    var it = itemsCM[j];
    var vals = await gdLeerCM(it.mes);
    var esperadoCM = {};
    Object.keys(it.d).forEach(function(k) {
      vals[k] = Math.round(((vals[k] || 0) - signo * it.d[k]) * 100) / 100;
      esperadoCM[k] = vals[k];
    });
    await gdEscribirCM(it.mes, vals);
    var trasCM = await gdLeerCM(it.mes);
    Object.keys(esperadoCM).forEach(function(k) {
      if (Math.abs((trasCM[k] || 0) - esperadoCM[k]) > 1) {
        throw new Error('la acreditación CM no quedó como se esperaba (' + k + ', ' + it.mes + ') — revisala a mano');
      }
    });
    if (typeof CEM_CRUDO_CACHE !== 'undefined') delete CEM_CRUDO_CACHE[it.mes];
    hechos.push({ mes: it.mes, fecha: 'CM', tipo: 'cm', d: it.d });
  }
  items.filter(function(it) { return it.tipo !== 'cm'; })
    .forEach(function(it) { (porMes[it.mes] = porMes[it.mes] || []).push(it); });
  for (var mes in porMes) {
    var actuales = await gdLeerMes(mes);
    var envio = [], esperado = [];
    porMes[mes].forEach(function(it) {
      var cheque = actuales.filter(function(c) { return c.fecha === it.fecha; })[0];
      if (!cheque) throw new Error('el cheque ' + it.fecha + ' ya no está en la pestaña de ' + mes);
      var d = {};
      Object.keys(it.d).forEach(function(k) {
        d[k] = Math.round((cheque.d[k] != null ? cheque.d[k] : 0) - signo * it.d[k]);
      });
      envio.push({ fecha: it.fecha, d: d });
      esperado.push({ fecha: it.fecha, d: d });
      hechos.push({ mes: mes, fecha: it.fecha, d: it.d });
    });
    await gdEscribirMes(mes, envio);
    // Verificación: releer y comparar con lo que se quiso escribir.
    var tras = await gdLeerMes(mes);
    esperado.forEach(function(e) {
      var c = tras.filter(function(x) { return x.fecha === e.fecha; })[0];
      Object.keys(e.d).forEach(function(k) {
        if (!c || Math.round(c.d[k] || 0) !== e.d[k]) {
          throw new Error('la planilla no quedó como se esperaba (' + k + ', cheque ' + e.fecha + ', ' + mes + ') — revisala a mano');
        }
      });
    });
  }
  return hechos;
}

async function gdAplicar() {
  if (!_gdPlan) { gdMensaje('Primero armá la vista previa.', 'err'); return; }
  var p = _gdPlan;
  var total = Object.keys(p.montos).reduce(function(s, k) { return s + p.montos[k]; }, 0);
  var dondeTxt = p.destino === 'cm'
    ? 'la acreditación CM de ' + periodoNombre(p.futuros[0].mes)
    : p.futuros.length + ' cheque(s)';
  if (!confirm('¿Descontar «' + p.concepto + '» (' + fmtImp(total) + ' en total, ' + Object.keys(p.montos).length +
      ' profesional(es)) de ' + dondeTxt + ' en la planilla de Liquidación?\n\nSe modifican los valores ya cargados. Queda registrado y se puede deshacer.')) return;
  var btn = document.getElementById('gdBtnAplicar');
  btn.disabled = true;
  gdMensaje('Escribiendo en la planilla…');
  var items = p.futuros.map(function(c, idx) { return { mes: c.mes, fecha: c.fecha, tipo: c.tipo, d: p.aplicar[idx] }; });
  try {
    var hechos = await gdAplicarDeltas(items, +1);
    GASTOS_DESTIEMPO.push({
      id: 'gd' + Date.now(), alta: new Date().toISOString(), concepto: p.concepto,
      montos: p.montos, aplicado: hechos, estado: 'aplicado'
    });
    gdGuardar();
    gdRenderHistorial();
    _gdPlan = null;
    btn.style.display = 'none';
    document.getElementById('gdConcepto').value = '';
    document.querySelectorAll('#gdSocios .gd-monto').forEach(function(el) { el.value = ''; });
    gdTrasEscribir();
    gdMensaje('✓ Descontado y verificado en la planilla (' + (p.destino === 'cm'
      ? 'acreditación CM de ' + gdEsc(periodoNombre(p.futuros[0].mes)) : hechos.length + ' cheque(s)') + ').', 'ok');
  } catch (e) {
    gdMensaje('✗ ' + gdEsc(e.message) + ' — puede haber quedado a medias: revisá la planilla antes de reintentar.', 'err');
  }
  btn.disabled = false;
}

async function gdDeshacer(id) {
  var g = GASTOS_DESTIEMPO.filter(function(x) { return x.id === id; })[0];
  if (!g || g.estado !== 'aplicado') return;
  var restados = (g.aplicado || []).length, perdidos = (g.perdido || []).length;
  if (!confirm(!restados && perdidos
    ? '¿Descartar «' + g.concepto + '»? No está restado en la planilla: no se modifica ningún cheque y no se vuelve a descontar.'
    : '¿Deshacer «' + g.concepto + '»? Se le suma de vuelta a cada cheque lo que se había descontado.'
      + (perdidos ? '\n\nLo que no está en la planilla (' + perdidos + ' cheque/s) no se devuelve, porque nunca quedó restado.' : ''))) return;
  gdMensaje('Devolviendo importes a la planilla…');
  try {
    if (restados) await gdAplicarDeltas(g.aplicado, -1);
    g.estado = 'deshecho';
    g.deshecho = new Date().toISOString();
    gdGuardar();
    gdRenderHistorial();
    if (restados) gdTrasEscribir();
    gdMensaje(restados ? '✓ Gasto deshecho y verificado en la planilla.' : '✓ Gasto descartado. La planilla no se modificó.', 'ok');
  } catch (e) {
    gdMensaje('✗ ' + gdEsc(e.message) + ' — revisá la planilla antes de reintentar.', 'err');
  }
}

// ══════ Descuentos que borró una reimportación (pedido de Marcelo, 23/12/2026) ══════
// El importador reescribe el cheque entero: si ya tenía gastos a destiempo
// restados, se pierden (pasó con los honorarios del contador de Bruni y
// Deganutti: figuraban "ya restados" y en la planilla no estaban).
// Cuando se graba una importación, los descuentos de esos cheques pasan de
// g.aplicado a g.perdido. Como todo lo demás (.txt de Transferencias, portal,
// cuotas de obra, "deshacer") lee solo g.aplicado, deja de mostrarlos como
// restados. Desde acá se vuelven a aplicar:
//   - "en los mismos cheques": deja la planilla como estaba antes de reimportar.
//   - "los ya acreditados, en el próximo cheque": para cuando esa plata nunca se
//     le llegó a descontar al profesional.
function gdLeerLocal() {
  try { GASTOS_DESTIEMPO = JSON.parse(localStorage.getItem('ceot_gastos_destiempo') || '[]') || []; } catch (e) {}
  return GASTOS_DESTIEMPO;
}
function gdItemTotal(a) {
  return Object.keys(a.d || {}).reduce(function(s, k) { return s + (a.d[k] || 0); }, 0);
}
function gdItemNombre(a) {
  return a.tipo === 'cm' ? 'CM ' + periodoNombre(a.mes) : a.fecha;
}
function gdConPerdidos(lista) {
  return (lista || GASTOS_DESTIEMPO).filter(function(g) { return g && g.estado === 'aplicado' && g.perdido && g.perdido.length; });
}
function gdMoverAPerdido(g, esPerdido, lote) {
  var quedan = [], n = 0;
  (g.aplicado || []).forEach(function(a) {
    if (!esPerdido(a)) { quedan.push(a); return; }
    n++;
    g.perdido = (g.perdido || []).concat([Object.assign({}, a, { lote: lote, visto: new Date().toISOString() })]);
  });
  if (n) g.aplicado = quedan;
  return n;
}
// Llamado por el importador después de grabar bien 'dist' o 'cm'. `fechas`: los
// cheques que se reescribieron. Devuelve el lote (para deshacer) o null.
function gdMarcarPisados(tipo, mes, fechas) {
  gdLeerLocal();
  var dm = (fechas || []).map(tsFechaDM), n = 0;
  var lote = 'imp' + Date.now() + tipo;
  GASTOS_DESTIEMPO.forEach(function(g) {
    if (!g || g.estado !== 'aplicado') return;
    n += gdMoverAPerdido(g, function(a) {
      if (a.mes !== mes) return false;
      return tipo === 'cm' ? a.tipo === 'cm' : (a.tipo !== 'cm' && dm.indexOf(tsFechaDM(a.fecha)) !== -1);
    }, lote);
  });
  if (!n) return null;
  gdGuardar();
  gdRenderHistorial();
  return lote;
}
// "Deshacer" de la importación: la planilla volvió a tener esos descuentos.
function gdRestaurarLote(lote) {
  gdLeerLocal();
  GASTOS_DESTIEMPO.forEach(function(g) {
    var vuelven = (g.perdido || []).filter(function(a) { return a.lote === lote; });
    if (!vuelven.length) return;
    g.perdido = g.perdido.filter(function(a) { return a.lote !== lote; });
    vuelven.forEach(function(a) { gdSumarAplicado(g, a); });
  });
  gdGuardar();
  gdRenderHistorial();
}
// Agrega a g.aplicado; si ya hay un descuento de ese gasto en el cheque, lo suma.
function gdSumarAplicado(g, a) {
  g.aplicado = g.aplicado || [];
  var ya = g.aplicado.filter(function(x) { return x.mes === a.mes && x.fecha === a.fecha && (x.tipo || '') === (a.tipo || ''); })[0];
  if (!ya) {
    ya = { mes: a.mes, fecha: a.fecha, d: {} };
    if (a.tipo) ya.tipo = a.tipo;
    g.aplicado.push(ya);
  }
  Object.keys(a.d || {}).forEach(function(k) { ya.d[k] = (ya.d[k] || 0) + a.d[k]; });
}
function gdHoy() { var h = new Date(); h.setHours(0, 0, 0, 0); return h; }
// ¿Cheque ya acreditado? (el de hoy todavía se puede corregir en el lugar)
function gdYaAcreditado(a) {
  if (a.tipo === 'cm') return false;
  var f = gdFechaCheque(a.fecha, a.mes);
  return !!f && f < gdHoy();
}

// Aviso rojo. `conBoton`: link para ir a la pantalla (en Transferencias).
function gdPerdidosAvisoHtml(conBoton) {
  // Lee lo guardado sin tocar GASTOS_DESTIEMPO (se puede pintar en medio de una escritura).
  var lista = [];
  try { lista = JSON.parse(localStorage.getItem('ceot_gastos_destiempo') || '[]') || []; } catch (e) {}
  var gs = gdConPerdidos(lista);
  if (!gs.length) return '';
  return '<div class="gd-perdidos" style="margin:0 0 12px;padding:10px 12px;border:1px solid #b13a2c;background:rgba(177,58,44,.07);border-radius:8px;font-size:.74rem;line-height:1.5;color:#7a2419">'
    + '<b>⚠ Descuentos que no están en la planilla.</b> Se reimportó la liquidación (o los marcaste así) y estos gastos a destiempo quedaron sin restar:'
    + gs.map(function(g) {
      return '<div>• <b>' + gdEsc(g.concepto) + '</b> — ' + fmtImp(g.perdido.reduce(function(s, a) { return s + gdItemTotal(a); }, 0))
        + ' · ' + g.perdido.map(function(a) { return gdEsc(gdItemNombre(a)); }).join(', ') + '</div>';
    }).join('')
    + (conBoton ? '<button type="button" class="ts-vista" style="margin-top:6px" onclick="abrirGastoDestiempo()">Revisar y volver a aplicar</button>'
      : (gs.length > 1 ? '<button type="button" class="imp-btn-blue" style="margin-top:8px" onclick="gdReaplicar(null, false)">Volver a aplicar todos en los mismos cheques</button>' : ''))
    + '</div>';
}

// Primer cheque Colón de la planilla con fecha posterior a hoy: {mes, fecha, d}.
async function gdProximoCheque() {
  var hoy = gdHoy(), id = periodoIdDe(hoy.getFullYear(), hoy.getMonth());
  var i0 = Math.max(0, GD_MESES.indexOf(id)), mejor = null;
  for (var i = i0; i < Math.min(i0 + 3, GD_MESES.length) && !mejor; i++) {
    (await gdLeerMes(GD_MESES[i])).forEach(function(c) {
      var f = gdFechaCheque(c.fecha, GD_MESES[i]);
      if (f && f > hoy && (!mejor || f < mejor.f)) mejor = { mes: GD_MESES[i], fecha: c.fecha, f: f };
    });
  }
  return mejor;
}

// id: un gasto, o null = todos los que tengan descuentos perdidos.
// alProximo: lo de cheques ya acreditados se cobra junto en el próximo cheque.
var _gdReaplicando = false;
async function gdReaplicar(id, alProximo) {
  if (_gdReaplicando) return;
  _gdReaplicando = true;
  var escrito = 0;
  try {
    gdLeerLocal();
    var gs = gdConPerdidos().filter(function(g) { return !id || g.id === id; });
    if (!gs.length) return;
    gdMensaje('Leyendo la planilla…');
    var prox = null;
    if (alProximo && gs.some(function(g) { return g.perdido.some(gdYaAcreditado); })) {
      prox = await gdProximoCheque();
      if (!prox) { gdMensaje('No hay ningún cheque Colón por acreditar cargado en la planilla.', 'err'); return; }
    }
    // Un movimiento por descuento perdido, y un solo total por cheque.
    var movs = [], destinos = [];
    gs.forEach(function(g) {
      g.perdido.forEach(function(a) {
        var va = prox && gdYaAcreditado(a) ? { mes: prox.mes, fecha: prox.fecha, d: a.d } : { mes: a.mes, fecha: a.fecha, tipo: a.tipo, d: a.d };
        movs.push({ g: g, perdido: a, va: va });
        var t = destinos.filter(function(x) { return x.mes === va.mes && x.fecha === va.fecha && (x.tipo || '') === (va.tipo || ''); })[0];
        if (!t) { t = { mes: va.mes, fecha: va.fecha, tipo: va.tipo, d: {} }; destinos.push(t); }
        Object.keys(va.d).forEach(function(k) { t.d[k] = (t.d[k] || 0) + va.d[k]; });
      });
    });
    var cuando = function(t) { return t.tipo === 'cm' ? Infinity : (gdFechaCheque(t.fecha, t.mes) || 0); };
    destinos.sort(function(a, b) { var x = cuando(a), y = cuando(b); return x < y ? -1 : (x > y ? 1 : 0); });
    // Que exista cada cheque y que nadie quede en negativo, antes de escribir nada.
    var lecturas = {}, problemas = [];
    for (var i = 0; i < destinos.length; i++) {
      var t = destinos[i], kl = t.mes + '|' + (t.tipo || '');
      if (!lecturas[kl]) lecturas[kl] = t.tipo === 'cm' ? await gdLeerCM(t.mes) : await gdLeerMes(t.mes);
      var act = t.tipo === 'cm' ? lecturas[kl] : (lecturas[kl].filter(function(c) { return c.fecha === t.fecha; })[0] || {}).d;
      if (!act) { problemas.push('el cheque ' + t.fecha + ' no está en la pestaña de ' + periodoNombre(t.mes)); continue; }
      Object.keys(t.d).forEach(function(k) {
        if ((act[k] || 0) - t.d[k] < 0) problemas.push(k + ' quedaría en ' + fmtImp((act[k] || 0) - t.d[k]) + ' en ' + gdItemNombre(t));
      });
    }
    if (problemas.length) { gdMensaje('✗ No se aplicó nada: ' + problemas.map(gdEsc).join('; ') + '.', 'err'); return; }
    var txt = destinos.map(function(t) {
      return '• ' + gdItemNombre(t) + ': ' + Object.keys(t.d).map(function(k) { return k + ' −' + fmtImp(t.d[k]); }).join(', ');
    }).join('\n');
    if (!confirm('Se va a restar en la planilla (' + gs.map(function(g) { return '«' + g.concepto + '»'; }).join(', ') + '):\n\n' + txt + '\n\n¿Confirmás?')) { gdMensaje(''); return; }

    // De a una pestaña por vez, anotando cada una apenas queda verificada: si
    // algo falla a mitad de camino, reintentar no resta dos veces.
    gdMensaje('Escribiendo en la planilla…');
    var grupos = [];
    destinos.forEach(function(t) { var k = t.mes + '|' + (t.tipo || ''); if (grupos.indexOf(k) === -1) grupos.push(k); });
    for (var j = 0; j < grupos.length; j++) {
      var esGrupo = function(x) { return x.mes + '|' + (x.tipo || '') === grupos[j]; };
      await gdAplicarDeltas(destinos.filter(esGrupo), +1);
      // Se relee el registro: pudo recargarse (sync) mientras se escribía.
      gdLeerLocal();
      movs.filter(function(m) { return esGrupo(m.va); }).forEach(function(m) {
        var g = GASTOS_DESTIEMPO.filter(function(x) { return x.id === m.g.id; })[0];
        if (!g) return;
        var firma = JSON.stringify(m.perdido), i = (g.perdido || []).map(function(a) { return JSON.stringify(a); }).indexOf(firma);
        if (i !== -1) g.perdido.splice(i, 1);
        gdSumarAplicado(g, m.va);
        g.reaplicado = new Date().toISOString();
        escrito++;
      });
      gdGuardar();
    }
    gdMensaje('✓ Descuentos aplicados de nuevo y verificados en la planilla.', 'ok');
  } catch (e) {
    gdMensaje('✗ ' + gdEsc(e.message) + (escrito ? ' — una parte ya quedó aplicada y anotada.' : '') + ' Revisá la planilla antes de reintentar.', 'err');
  } finally {
    _gdReaplicando = false;
    gdRenderHistorial();
    if (escrito) gdTrasEscribir();
  }
}

// Después de tocar la planilla: el backup de "Deshacer importación" quedó viejo
// (restaurarlo borraría lo recién escrito) y los netos del panel hay que releerlos.
function gdTrasEscribir() {
  if (typeof impUndoLista !== 'undefined' && impUndoLista.length) {
    impUndoLista = impUndoLista.filter(function(u) { return u.tipo !== 'dist' && u.tipo !== 'cm'; });
    var area = document.getElementById('impUndoArea'), lab = document.getElementById('impUndoLabel');
    if (lab) lab.textContent = impUndoLista.map(function(u) { return u.label + ' ' + periodoNombre(u.mes); }).join(', ');
    if (area && !impUndoLista.length) area.style.display = 'none';
  }
  var av = document.getElementById('impGdAviso');
  if (av) av.innerHTML = gdPerdidosAvisoHtml(true);
  if (typeof cargarLiquidacionRemota !== 'function') return;
  Promise.resolve(cargarLiquidacionRemota()).then(function() {
    if (document.getElementById('sueldoDirectorScreenRoot')) renderSueldoDirector();
  });
}

// Marcar a mano un descuento viejo que se perdió antes de que existiera el aviso.
function gdNoEstaAbrir(id) {
  var el = document.getElementById('gdNoEsta_' + id);
  if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
}
function gdNoEstaMarcar(id) {
  var el = document.getElementById('gdNoEsta_' + id);
  var g = gdLeerLocal().filter(function(x) { return x.id === id; })[0];
  if (!el || !g || g.estado !== 'aplicado') return;
  var elegidos = [].slice.call(el.querySelectorAll('input:checked')).map(function(c) { return c.value; });
  if (!elegidos.length) return;
  if (!confirm('¿Seguro que «' + g.concepto + '» NO está restado en la planilla en ' + elegidos.length + ' cheque(s)?\n\nTodavía no se modifica la planilla. Si después lo volvés a aplicar y en realidad ya estaba restado, se descontaría dos veces.')) return;
  gdMoverAPerdido(g, function(a) { return elegidos.indexOf(a.mes + '|' + a.fecha + '|' + (a.tipo || '')) !== -1; }, 'mano' + Date.now());
  gdGuardar();
  gdRenderHistorial();
  if (document.getElementById('sueldoDirectorScreenRoot')) renderSueldoDirector();
}

function gdRenderHistorial() {
  var el = document.getElementById('gdHistorial');
  if (!el) return;
  if (!GASTOS_DESTIEMPO.length) { el.innerHTML = ''; return; }
  el.innerHTML = '<div style="margin-top:12px">' + gdPerdidosAvisoHtml(false) + '</div><div style="font-size:.7rem;font-weight:800;margin:10px 0 4px">Gastos a destiempo cargados</div>' +
    GASTOS_DESTIEMPO.slice().reverse().map(function(g) {
      var total = Object.keys(g.montos || {}).reduce(function(s, k) { return s + g.montos[k]; }, 0);
      var det = Object.keys(g.montos || {}).map(function(k) { return gdEsc(k) + ' ' + fmtImp(g.montos[k]); }).join(' · ');
      var cheq = (g.aplicado || []).map(function(a) {
        return a.tipo === 'cm' ? 'acreditación CM ' + gdEsc(periodoNombre(a.mes)) : gdEsc(a.fecha);
      }).join(', ');
      var fecha = new Date(g.alta).toLocaleDateString('es-AR');
      var activo = g.estado === 'aplicado';
      var perd = activo ? (g.perdido || []) : [], hayRestados = (g.aplicado || []).length > 0;
      var lnk = function(js, txt, color) { return ' <a href="javascript:void(0)" onclick="' + js + '" style="color:' + color + ';text-decoration:underline;margin-left:6px">' + txt + '</a>'; };
      return '<div style="font-size:.68rem;padding:6px 0;border-top:1px solid rgba(32,36,31,.1);' + (activo ? '' : 'opacity:.5') + '">'
        + '<strong>' + gdEsc(g.concepto) + '</strong> — ' + fmtImp(total) + ' · ' + fecha + (activo ? (g.reaplicado ? ' · reaplicado ' + new Date(g.reaplicado).toLocaleDateString('es-AR') : '') : ' · <em>deshecho</em>') + '<br>'
        + '<span style="color:rgba(32,36,31,.6)">' + det + '<br>Cheques: ' + (cheq || 'ninguno') + '</span>'
        + (activo ? lnk('gdDeshacer(\'' + g.id + '\')', hayRestados ? 'deshacer' : 'descartar', '#b13a2c') : '')
        + (activo && hayRestados ? lnk('gdNoEstaAbrir(\'' + g.id + '\')', 'no está en la planilla…', '#6b6b6b') : '')
        + (perd.length ? '<div style="margin-top:4px;color:#b13a2c"><b>⚠ Sin restar en la planilla:</b> '
          + perd.map(function(a) { return gdEsc(gdItemNombre(a)) + ' (' + fmtImp(gdItemTotal(a)) + ')'; }).join(', ') + '<br>'
          + lnk('gdReaplicar(\'' + g.id + '\', false)', 'volver a aplicar en los mismos cheques', '#1d4ed8')
          + (perd.some(gdYaAcreditado) ? '<br>' + lnk('gdReaplicar(\'' + g.id + '\', true)', 'nunca se le descontó: cobrar los ya acreditados en el próximo cheque', '#1d4ed8') : '')
          + '</div>' : '')
        + (activo && hayRestados ? '<div id="gdNoEsta_' + g.id + '" style="display:none;margin-top:6px;padding:8px;border:1px solid rgba(32,36,31,.15);border-radius:6px">'
          + 'Marcá los cheques donde este descuento <b>no</b> está restado en la planilla:<br>'
          + g.aplicado.map(function(a) {
            return '<label style="display:inline-block;margin:4px 12px 0 0"><input type="checkbox" value="' + gdEsc(a.mes + '|' + a.fecha + '|' + (a.tipo || '')) + '"> ' + gdEsc(gdItemNombre(a)) + '</label>';
          }).join('')
          + '<br><button type="button" class="ts-vista" style="margin-top:6px" onclick="gdNoEstaMarcar(\'' + g.id + '\')">Marcar como no restado</button></div>' : '')
        + '</div>';
    }).join('');
}
