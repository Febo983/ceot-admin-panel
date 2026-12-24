// ── "Para transferir": qué mandar con cada acreditación, y marcarlo ─────────
// Pedido de Marcelo, 24/12/2026. Antes la lista estaba plegada y no se podía
// tildar, y la tilde de cada cheque no avisaba a nadie: el "✓ Transferido" del
// portal salía de otra tilde, en la vista anterior. Ahora se marca una vez.
//
// Lo transferido se guarda en CHEQUE_NOTAS[clave].h = { id: importe } y queda
// FIJO: si después cambia un cheque o se publican Gastos A, el plan no lo mueve
// ni lo vuelve a pedir (lo que falte se cubre con lo próximo).
//   · ok sin h = tilde vieja: se toma todo el cheque como hecho y no se le
//     descuentan Gastos A (ya se transfirió).
//   · h con "-" = cheque marcado que no tenía nada para transferir (juntaba).

function tsNotaDe(periodo, ap, fecha) { return CHEQUE_NOTAS[chequeNotaClave(periodo, ap, fecha)] || {}; }

// ── Gastos A publicados que salen de los cheques de este mes ──
// { porFecha: {fecha: importe}, espera: [{clave, monto, motivo}] } o null.
function planGastosA(periodo, ap, detalle) {
  if (PERIODOS_TODOS.indexOf(periodo) < PERIODOS_TODOS.indexOf(PLAN_ARRASTRE_DESDE)) return null;
  var snap = gastosAPublicadoCargar(periodo), mio = snap && snap.porProfesional && snap.porProfesional[ap];
  if (!mio) return null;
  // ¿Ya lo cargó a mano como movimiento? Entonces no se descuenta de nuevo.
  var movs = (typeof MOV_LIBRO !== 'undefined' && MOV_LIBRO[movLibroKey(periodo, ap)]) || [];
  if (movs.some(function(m) { return planEsGastosA(m.concepto) && m.importe; })) return { porFecha: {}, espera: [], aMano: true };
  var filaDe = function(clave) {
    return detalle.filter(function(d) {
      if (/Adelantar CEM/.test(clave)) return transfEsCemFin(d.fecha);
      if (/OSDE/.test(clave)) return /OSDE/.test(d.fecha);
      if (/CEM/.test(clave)) return d.fecha.indexOf('Acreditación CEM') === 0;
      return d.fecha === clave;
    })[0] || null;
  };
  var out = { porFecha: {}, espera: [] };
  var sumar = function(f, m) { out.porFecha[f] = (out.porFecha[f] || 0) + m; };
  (mio.partes || []).forEach(function(p) {
    var d = filaDe(p.clave);
    if (d && !d.pendiente) sumar(d.fecha, p.monto);
    else out.espera.push({ clave: p.clave, monto: p.monto, motivo: d ? 'todavía sin importe' : 'no está entre los cheques de este mes' });
  });
  // Lo que debía del mes anterior se descuenta de los mismos cheques.
  var debe = (gastosADeudaDe(periodoAnterior(periodo)) || {})[ap] || 0;
  (snap.orden || []).forEach(function(c) {
    var d = filaDe(c);
    if (debe <= 0 || !d || d.pendiente) return;
    var libre = netoEfectivo(transfFamKey(periodo, ap, d.fecha), d.neto) - (out.porFecha[d.fecha] || 0);
    var m = Math.min(debe, Math.max(0, libre));
    if (m > 0) { sumar(d.fecha, m); debe -= m; }
  });
  return out;
}
function planEsGastosA(txt) {
  return /^\s*gastos?\s+(["«]?a["»]?|mensuales|comunes|ceot|(del?\s+)?(mes|enero|febrero|marzo|abril|mayo|junio|julio|agosto|sep\w*|octubre|noviembre|diciembre))(\s|$|[.,:(-])/i.test(String(txt || ''));
}

// ── Datos de la lista ──
function tsRotulo(f) { return transfEsCemFin(f) ? f : (/CEM/.test(f) ? 'CEM' : (/OSDE/.test(f) ? 'OSDE' : f)); }
function tsHoyDatos(periodo) {
  var por = {}, lista = [];
  SUELDO_DIRECTOR_LISTA.concat(PRESTAMO_CASA_SOCIOS).forEach(function(ap) {
    var plan = planTransferencias(periodo, ap);
    if (!plan) return;
    Object.keys(plan.filas).forEach(function(f) {
      var rot = tsRotulo(f), fila = plan.filas[f];
      if (!por[rot]) { por[rot] = { rot: rot, items: [], juntan: [], ga: 0 }; lista.push(por[rot]); }
      por[rot].ga += fila.ga || 0;
      fila.eventos.forEach(function(e) { if (e.tipo !== 'retenido') por[rot].items.push({ ap: ap, fecha: f, e: e }); });
      if (fila.objetivo) por[rot].juntan.push(ap + ' (' + (fila.objetivo.tipo === 'sueldo' ? fila.objetivo.nombre.toLowerCase() : fila.objetivo.nombre) + ', faltan ' + fmt(Math.max(0, fila.objetivo.monto - Math.max(0, fila.acum))) + ')');
    });
  });
  // El CEM a fin de mes va después del cheque Colón del mismo día.
  var rank = function(r) { var n = planFechaNum(r); return n === null ? (r === 'CEM' ? -1 : 9999) : n + (transfEsCemFin(r) ? 0.5 : 0); };
  lista.sort(function(a, b) { return rank(a.rot) - rank(b.rot); });
  lista.forEach(function(x) {
    x.faltan = x.items.filter(function(i) { return !i.e.hecho; });
    x.sinFecha = x.rot === 'CEM' || x.rot === 'OSDE';
    x.acreditado = x.sinFecha || chequeAcreditado(x.rot);
  });
  return lista;
}
var TS_HOY_SEL = {};   // período → acreditación elegida
function tsHoyElegida(periodo, lista) {
  var de = function(fn) { return lista.filter(fn)[0]; };
  return de(function(x) { return x.rot === TS_HOY_SEL[periodo]; })
    || de(function(x) { return x.acreditado && x.faltan.length; })
    || de(function(x) { return x.faltan.length; })
    || lista[lista.length - 1] || null;
}
function tsHoyElegir(periodo, rot) { TS_HOY_SEL[periodo] = rot; renderSueldoDirector(); }

// ── Alias / CBU: el cargado acá, o el del familiar en Anotaciones ──
function tsAliasClave(ap, e) { return ap + '|' + (e.tipo === 'familiar' || e.tipo === 'otro' ? 'fam:' + e.nombre.split(' ')[0].toLowerCase() : e.tipo); }
function tsAlias(ap, e) {
  var a = (PLAN_REAL.alias || {})[tsAliasClave(ap, e)];
  if (a) return a;
  if (e.tipo !== 'familiar') return '';
  var pn = e.nombre.split(' ')[0].toLowerCase();
  var f = ((typeof TRANSF_DERIV !== 'undefined' && TRANSF_DERIV[ap]) || []).filter(function(x) { return x && String(x.nombre || '').split(' ')[0].toLowerCase() === pn; });
  return f.length === 1 ? (f[0].aliasCbu || '') : '';
}
function tsAliasEditar(periodo, ap, fecha, id) {
  _planMemo = {};
  var e = tsEventos(periodo, ap, fecha).filter(function(x) { return x.id === id; })[0];
  if (!e) return;
  var v = prompt('Alias o CBU de ' + (e.tipo === 'familiar' || e.tipo === 'otro' ? e.nombre + ' (' + ap + ')' : ap + ' para ' + (e.tipo === 'sueldo' ? 'el sueldo' : 'dividendos')) + ':', tsAlias(ap, e));
  if (v === null) return;
  PLAN_REAL.alias = PLAN_REAL.alias || {};
  if (v.trim()) PLAN_REAL.alias[tsAliasClave(ap, e)] = v.trim(); else delete PLAN_REAL.alias[tsAliasClave(ap, e)];
  planRealGuardar();
  renderSueldoDirector();
}

// ── Marcar / desmarcar ──
function tsEventos(periodo, ap, fecha) {
  var plan = planTransferencias(periodo, ap), fila = plan && plan.filas[fecha];
  return fila ? fila.eventos.filter(function(e) { return e.tipo !== 'retenido'; }) : [];
}
// ¿Está todo transferido y ya no entra más plata este mes? (Resto de profesionales)
function tsMesCompleto(periodo, ap) {
  var doc = DOCTORES.filter(function(d) { return d.apellido === ap; })[0];
  var base = doc ? transfDetalleCheques(periodo, doc) : null, plan = planTransferencias(periodo, ap);
  if (!base || !plan || !transfCemFinLlego(periodo) || plan.saldoFinal > 1) return false;
  if (base.detalle.some(function(d) { return d.pendiente && /CEM|OSDE/.test(d.fecha); })) return false;
  var ev = [];
  Object.keys(plan.filas).forEach(function(f) { ev = ev.concat(tsEventos(periodo, ap, f)); });
  return ev.length > 0 && ev.every(function(e) { return e.hecho; });
}
// Lo ya marcado de un profesional: lo usan los pendientes de la vista anterior.
function tsYaTransferido(periodo, ap) {
  var plan = planTransferencias(periodo, ap), r = { total: 0, ga: 0, sueldo: false, nombres: [] };
  Object.keys(plan ? plan.filas : {}).forEach(function(f) {
    r.ga += plan.filas[f].ga || 0;
    plan.filas[f].eventos.forEach(function(e) {
      if (!e.hecho || e.tipo === 'retenido') return;
      r.total += e.monto;
      if (e.id === 'sueldo' && !e.parcial) r.sueldo = true;
      if (e.tipo === 'familiar' && !e.parcial && e.id.indexOf('arr:') !== 0) r.nombres.push(e.nombre.split(' ')[0].toLowerCase());
    });
  });
  r.fam = function(n) { return r.nombres.indexOf(String(n || '').split(' ')[0].toLowerCase()) !== -1; };
  return r;
}
// items: [{ap, fecha, id}] (id null = todo el cheque). Guarda cada cosa una sola vez.
function tsMarcar(periodo, items, si) {
  var guardar = {}, aps = {};
  items.forEach(function(it) {
    _planMemo = {};
    var clave = chequeNotaClave(periodo, it.ap, it.fecha), evs = tsEventos(periodo, it.ap, it.fecha);
    if (!(it.ap in aps)) aps[it.ap] = tsMesCompleto(periodo, it.ap);
    var h = {}, todos = true;
    evs.forEach(function(e) {
      var mio = it.id == null || e.id === it.id, hecho = mio ? si : e.hecho;
      if (hecho) h[e.id] = e.monto; else todos = false;
      if (!mio) return;
      if (e.id === 'sueldo' && !e.parcial) {
        var dir = SUELDO_DIRECTOR_LISTA.indexOf(it.ap) !== -1, mapa = dir ? SUELDO_DIRECTOR_HECHO : SUELDO_BBVA_HECHO, k = periodo + '|' + it.ap;
        if (!!mapa[k] !== si) { if (si) mapa[k] = true; else delete mapa[k]; guardar[dir ? 'dir' : 'bbva'] = 1; }
      }
      if (e.tipo === 'familiar' && e.id.indexOf('fam:') === 0 && !e.parcial) {
        // Si está registrado en la vista anterior, el profesional también lo ve hecho.
        var pk = transfFamProfKey(periodo, it.ap), pn = e.nombre.split(' ')[0].toLowerCase(), idx = [];
        (TRANSF_FAM[pk] || []).forEach(function(x, i) { if (String(x.nombre || '').split(' ')[0].toLowerCase() === pn) idx.push(i); });
        if (idx.length === 1) {
          var hk = transfFamHechoKey(pk, idx[0]);
          if (!!TRANSF_FAM_HECHO[hk] !== si) { if (si) TRANSF_FAM_HECHO[hk] = true; else delete TRANSF_FAM_HECHO[hk]; guardar.fam = 1; }
        }
      }
    });
    var n = Object.assign({}, CHEQUE_NOTAS[clave]);
    if (!evs.length) { todos = si; if (si) h['-'] = 0; }
    if (Object.keys(h).length) n.h = h; else delete n.h;
    if (todos) n.ok = true; else delete n.ok;
    if (Object.keys(n).length) CHEQUE_NOTAS[clave] = n; else delete CHEQUE_NOTAS[clave];
  });
  chequeNotasGuardar();
  _planMemo = {};
  Object.keys(aps).forEach(function(ap) {
    if (PRESTAMO_CASA_SOCIOS.indexOf(ap) === -1) return;
    var ahora = tsMesCompleto(periodo, ap), k = restoProfHechoKey(periodo, ap);
    if (ahora === aps[ap] || !!RESTO_PROF_HECHO[k] === ahora) return;
    if (ahora) RESTO_PROF_HECHO[k] = true; else delete RESTO_PROF_HECHO[k];
    guardar.resto = 1;
  });
  tsGuardarHechos(guardar);
  renderSueldoDirector();
}
function tsGuardarHechos(g) {
  if (g.dir) sueldoDirectorHechoGuardarTodo();
  if (g.bbva) sueldoBbvaHechoGuardarTodo();
  if (g.resto) restoProfHechoGuardarTodo();
  if (g.fam) transfFamHechoGuardarTodo();
}
function tsMarcarFecha(periodo, rot) {
  _planMemo = {};
  var x = tsHoyDatos(periodo).filter(function(d) { return d.rot === rot; })[0];
  if (!x || !x.faltan.length) return;
  var tot = x.faltan.reduce(function(s, i) { return s + i.e.monto; }, 0);
  if (!confirm('¿Ya hiciste las ' + x.faltan.length + ' transferencias que faltan del ' + rot + ' (' + fmt(tot) + ')?'
    + (x.acreditado ? '' : '\n\nOjo: ese cheque todavía no se acreditó.') + '\n\nA los que cobran el sueldo les aparece «✓ Transferido» en su portal.')) return;
  tsMarcar(periodo, x.faltan.map(function(i) { return { ap: i.ap, fecha: i.fecha, id: i.e.id }; }), true);
}
// Antes de cambiar a mano los conceptos de un cheque con cosas ya marcadas.
// conReal: manda lo que se carga (lo marcado sigue marcado, con el importe nuevo);
// si se vuelve al plan, queda fijo lo que estaba marcado.
function tsHechoAlEditar(clave, conReal) {
  var n = CHEQUE_NOTAS[clave];
  if (!n || !n.h) return;
  if (conReal) Object.keys(n.h).forEach(function(id) { n.h[id] = 0; });
  else {
    var p = clave.split('|'), plan = planTransferencias(p[0], p[1]);
    Object.keys(plan ? plan.filas : {}).forEach(function(f) {
      if (chequeNotaClave(p[0], p[1], f) !== clave) return;
      plan.filas[f].eventos.forEach(function(e) { if (e.hecho && e.tipo !== 'retenido') n.h[e.id] = e.monto; });
    });
  }
  chequeNotasGuardar();
}

// ── Tildes anteriores a este cambio: marcadas acá pero sin aviso en el portal ──
function tsSinAviso(periodo) {
  var out = [];
  SUELDO_DIRECTOR_LISTA.concat(PRESTAMO_CASA_SOCIOS).forEach(function(ap) {
    var plan = planTransferencias(periodo, ap);
    if (!plan) return;
    var dir = SUELDO_DIRECTOR_LISTA.indexOf(ap) !== -1;
    var pago = Object.keys(plan.filas).some(function(f) { return plan.filas[f].eventos.some(function(e) { return e.id === 'sueldo' && e.hecho && !e.parcial; }); });
    if (pago && !(dir ? sueldoDirectorEstaHecho : sueldoBbvaEstaHecho)(periodo, ap)) out.push({ ap: ap, que: dir ? 'dir' : 'bbva' });
    if (!dir && !restoProfEstaHecho(periodo, ap) && tsMesCompleto(periodo, ap)) out.push({ ap: ap, que: 'resto' });
  });
  return out;
}
function tsAvisarPortal(periodo) {
  _planMemo = {};
  var g = {}, l = tsSinAviso(periodo);
  if (!l.length || !confirm('¿Mostrar «✓ Transferido» en el portal de ' + tsNombres(l) + '?')) return;
  l.forEach(function(x) { ({ dir: SUELDO_DIRECTOR_HECHO, bbva: SUELDO_BBVA_HECHO, resto: RESTO_PROF_HECHO })[x.que][periodo + '|' + x.ap] = true; g[x.que] = 1; });
  tsGuardarHechos(g);
  renderSueldoDirector();
}
function tsNombres(l) { return l.map(function(x) { return x.ap; }).filter(function(a, i, t) { return t.indexOf(a) === i; }).join(', '); }

// ── Pantalla ──
function tsHoyHtml(periodo) {
  var lista = tsHoyDatos(periodo);
  if (!lista.length) return '';
  var x = tsHoyElegida(periodo, lista), P = "'" + tsJs(periodo) + "'";
  var chips = lista.map(function(d) {
    var tarde = d.acreditado && d.faltan.length;
    return '<button type="button" class="tc-chip th-chip' + (d === x ? ' on' : '') + (tarde ? ' th-tarde' : '') + '" onclick="tsHoyElegir(' + P + ',\'' + tsJs(d.rot) + '\')">'
      + escAttr(d.rot) + (d.faltan.length ? ' · ' + d.faltan.length : (d.items.length ? ' ✓' : '')) + '</button>';
  }).join('');
  var suma = function(l) { return l.reduce(function(s, i) { return s + i.e.monto; }, 0); };
  var tot = suma(x.items), falta = suma(x.faltan);
  var filas = x.items.slice().sort(function(a, b) { return (a.e.hecho ? 1 : 0) - (b.e.hecho ? 1 : 0); }).map(function(i) {
    var e = i.e, a = P + ",[{ap:'" + tsJs(i.ap) + "',fecha:'" + tsJs(i.fecha) + "',id:'" + escAttr(tsJs(e.id)) + "'}],";
    var al = tsAlias(i.ap, e), ed = P + ",'" + tsJs(i.ap) + "','" + tsJs(i.fecha) + "','" + escAttr(tsJs(e.id)) + "'";
    var copia = function(v, t) { return ' <button type="button" class="tc-copy" title="' + t + '" onclick="copiarTexto(\'' + escAttr(tsJs(v)) + '\', this)">📋</button>'; };
    var que = e.tipo === 'dividendo' ? 'Dividendos' : (e.tipo === 'sueldo' ? e.nombre : '→ ' + e.nombre);
    return '<div class="th-fila' + (e.hecho ? ' ok' : '') + '">'
      + '<span class="th-ap">' + escAttr(i.ap) + '</span>'
      + '<span>' + escAttr(que) + (e.parcial ? ' <i>(parcial)</i>' : '') + '</span>'
      + '<span class="th-alias">' + (al ? '<a href="javascript:void(0)" title="Cambiar alias" onclick="tsAliasEditar(' + ed + ')">' + escAttr(al) + '</a>' + copia(al, 'Copiar alias') : '<a href="javascript:void(0)" class="tc-plan-edit" onclick="tsAliasEditar(' + ed + ')">+ alias</a>') + '</span>'
      + '<span class="tc-monto">' + fmt(e.monto) + copia(numParaPegar(e.monto), 'Copiar importe') + '</span>'
      + (e.hecho ? '<span class="th-ok">✓ Transferido <button type="button" class="th-des" title="Deshacer: todavía no lo transferí" onclick="tsMarcar(' + a + 'false)">↩</button></span>'
                 : '<button type="button" class="tc-txtbtn th-btn" onclick="tsMarcar(' + a + 'true)">Transferí</button>')
      + '</div>';
  }).join('');
  var avisos = [], calc = gastosACalcCargar(periodo), sin = tsSinAviso(periodo);
  if (x.ga > 0.5) avisos.push('Gastos A ya descontados de esta acreditación: <b>' + fmt(x.ga) + '</b> (quedan en CEOT).');
  if (!gastosAPublicadoCargar(periodo) && calc.total && (calc.claves || []).length) avisos.push('⚠ El reparto de Gastos A de ' + periodoNombre(periodo) + ' todavía no está publicado: estos importes <b>no</b> lo descuentan. <a href="javascript:void(0)" onclick="abrirSdVista(\'gastosa\',' + P + ')">Ir al reparto →</a>');
  if (x.juntan.length) avisos.push('Siguen juntando: ' + escAttr(x.juntan.join(' · ')) + '.');
  if (sin.length) avisos.push('Tildaste ' + (sin.length === 1 ? 'el pago' : 'los pagos') + ' de <b>' + escAttr(tsNombres(sin)) + '</b>, pero en su portal no figura. <button type="button" class="ts-vista" onclick="tsAvisarPortal(' + P + ')">Mostrar «✓ Transferido»</button>');
  return '<div class="th-box"><div class="th-tit"><b>💸 Para transferir</b>' + chips + '</div>'
    + '<div class="th-res"><span><b>' + escAttr(x.rot) + '</b>' + (x.sinFecha ? '' : (x.acreditado ? ' <span class="tc-ag-ok">acreditado</span>' : ' <span class="tc-plan-falta">todavía no se acreditó</span>')) + ' · '
    +   (x.items.length ? (x.faltan.length ? 'faltan <b>' + fmt(falta) + '</b> de ' + fmt(tot) : '<span class="tc-plan-ok">✓ todo transferido</span> · ' + fmt(tot)) : 'nada para transferir') + '</span>'
    +   (x.faltan.length > 1 ? '<button type="button" class="ts-vista" onclick="tsMarcarFecha(' + P + ',\'' + tsJs(x.rot) + '\')">✓ Marcar las ' + x.faltan.length + ' que faltan</button>' : '') + '</div>'
    + filas + avisos.map(function(t) { return '<div class="th-aviso">' + t + '</div>'; }).join('') + '</div>';
}
