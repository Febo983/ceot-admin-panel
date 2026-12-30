// ═══════════════════════════════════════════════════════════════════
// portal-render.js — extraído de index.html.
// Render del portal del profesional (Enero/Mayo/Individual, Historial,
// Mi Panel, Notificaciones) + cálculos que comparten portal y admin
// (calcularNetoLocal, calcularDetalleChequesProfesional, calcularSueldoDirector).
// Solo definiciones — se carga antes del script principal.
// ═══════════════════════════════════════════════════════════════════

// ══════ RENDER MAYO (datos individuales por profesional) ════

// Enero no tiene cheques Colón ni CEM ni descuentos en la planilla — solo OSDE.
// No usa renderIndividual porque esa función corta todo si no hay fila de Colón.
function renderEnero(containerId, doctor) {
  var container = document.getElementById(containerId);
  var osdeExt = getExtra("enero", "osde", doctor.apellido);

  var html = '<div class="period-total">'
    + '<div class="pt-left">'
    + '<div class="pt-lbl">Enero 2026</div>'
    + '<div class="pt-val" style="color:rgba(32,36,31,.35);font-size:1.1rem">Sin cheques Colón</div>'
    + '<div class="pt-sub">Este mes no tuvo cheques diferidos</div>'
    + '</div><div class="pt-icon">💰</div></div>';

  html += '<div class="cheque-list">';
  html += extraRow("OSDE", osdeExt);
  html += '<div class="cl-row cl-sep-row"><span class="cl-date">—</span>'
    + '<span class="cl-lbl">Centro Médico <span style="font-size:.68rem;color:rgba(32,36,31,.35)">· sin liquidación previa</span></span>'
    + '<span class="cl-amt" style="color:rgba(32,36,31,.35);font-size:.75rem">—</span></div>';
  html += '<div class="cl-row cl-sep-row"><span class="cl-date">—</span>'
    + '<span class="cl-lbl">IIBB (3,5%)</span>'
    + '<span class="cl-amt" style="color:rgba(32,36,31,.35);font-size:.75rem">pendiente</span></div>';
  html += '<div class="cl-row cl-sep-row"><span class="cl-date">—</span>'
    + '<span class="cl-lbl">CPSM (5%)</span>'
    + '<span class="cl-amt" style="color:rgba(32,36,31,.35);font-size:.75rem">pendiente</span></div>';
  html += '<div class="cl-row cl-sep-row"><span class="cl-date">—</span>'
    + '<span class="cl-lbl">Gastos A</span>'
    + '<span class="cl-amt" style="color:rgba(32,36,31,.35);font-size:.75rem">pendiente</span></div>';
  html += '</div>';

  html += '<div class="mini-disc">⚠ Enero solo tiene datos de OSDE cargados — Colón, IIBB, CPSM y Gastos A todavía no están en la planilla.</div>';
  container.innerHTML = html;
}

function renderMayo(containerId, doctor) {
  var container = document.getElementById(containerId);

  // Match en MAYO_RAW por apellido
  var row = null;
  for (var i = 0; i < MAYO_RAW.length; i++) {
    if (MAYO_RAW[i].k === doctor.apellido) { row = MAYO_RAW[i]; break; }
  }

  var osdeExt = getExtra("mayo", "osde", doctor.apellido);
  var cmExt   = getExtra("mayo", "cm",   doctor.apellido); // CEM de Mayo se acredita en Junio, no se suma acá (ver más abajo)
  var html = '';

  if (row) {
    var vals = [row.f1, row.f2, row.f3, row.f4, row.f5];
    var colonTotal = vals.reduce(function(a,b){return a+b;}, 0);
    var osdeValTotal = (!osdeExt.pendiente && osdeExt.val) ? osdeExt.val : 0;
    var totalBruto = colonTotal + osdeValTotal;
    var subPartes = ["5 cheques Colón"];
    if (osdeValTotal) subPartes.push("OSDE");

    html += '<div class="period-total">'
      + '<div class="pt-left">'
      + '<div class="pt-lbl">Mayo 2026</div>'
      + '<div class="pt-val">' + fmt(totalBruto) + '</div>'
      + '<div class="pt-sub">' + subPartes.join(" + ") + ' · bruto</div>'
      + '</div><div class="pt-icon">💰</div></div>';

    html += '<div class="cheque-list">';
    vals.forEach(function(monto, idx) {
      var fecha = MAYO_FECHAS[idx];
      var acred = chequeAcreditado(fecha);
      html += '<div class="cl-row' + (acred ? ' cl-acreditado' : ' cl-pendiente') + '">'
        + '<span class="cl-date">' + fecha + '</span>'
        + '<span class="cl-lbl">Cheque ' + (idx+1) + (acred ? ' <span class="cl-status-icon">✓</span>' : '') + '</span>'
        + '<span class="cl-amt">' + fmt(monto) + '</span>'
        + '</div>';
    });
    // OSDE — siempre presente
    html += extraRow("OSDE", osdeExt);
    // Centro Médico de Mayo se acredita en Junio — no se muestra en este tab
    html += '<div class="cl-row cl-sep-row">'
      + '<span class="cl-date">—</span>'
      + '<span class="cl-lbl">Centro Médico <span style="font-size:.68rem;color:rgba(32,36,31,.35)">· incluido en Jun 2026</span></span>'
      + '<span class="cl-amt" style="color:rgba(32,36,31,.35);font-size:.75rem">ver Junio</span>'
      + '</div>';
    // Gastos A Mayo → descuenta gastos de Junio
    var gaTotal = GASTOS_A["junio"];
    var gaPP    = gaTotal ? Math.round(gaTotal / 13) : null;
    if (gaPP) {
      html += '<div class="cl-row cl-sep-row cl-neg">'
        + '<span class="cl-date">—</span>'
        + '<span class="cl-lbl">Gastos A<span style="font-size:.68rem;color:rgba(32,36,31,.35);font-weight:400"> · Junio 2026</span></span>'
        + '<span class="cl-amt">−' + fmt(gaPP) + '</span>'
        + '</div>';
    } else {
      html += '<div class="cl-row cl-sep-row">'
        + '<span class="cl-date">—</span>'
        + '<span class="cl-lbl">Gastos A<span style="font-size:.68rem;color:rgba(32,36,31,.35);font-weight:400"> · Junio 2026</span></span>'
        + '<span class="cl-amt" style="color:rgba(32,36,31,.35);font-size:.75rem">pendiente</span>'
        + '</div>';
    }
    html += '<div style="font-size:.65rem;color:rgba(32,36,31,.35);padding:2px 0 6px 8px">⚑ Los Gastos A se descuentan del cheque actual para cubrir el mes siguiente</div>';
    html += '</div>';

  } else {
    html += '<div class="sin-datos">Sin datos Colón para Mayo.</div>';
  }

  html += '<div class="mini-disc">⚠ Importes brutos · no incluyen IIBB 3,5% ni CPSM 5%<br>📅 Los cheques se acreditan 48 hs. posteriores a la fecha indicada</div>';
  html += '<button class="btn-pdf" onclick="actionFeedback(this); descargarComprobanteHistorial(\'mayo\')">📄 Comprobante Mayo</button>';
  container.innerHTML = html;
}

// ══════ TRANSFERENCIAS A FAMILIARES (detalle en el portal) ═══
// Resumen de cada transferencia a familiar del mes — UNA tarjeta por
// transferencia (nombre, importe, con qué cheques se combina, alias/CBU,
// estado), mostrada una sola vez arriba de la lista de cheques (mismo lugar
// y estilo que el box de Sueldo). Pedido de Marcelo, 15/09/2026: no quería
// ver "Mariana Gonzalez — $3.700.000" repetido en cada cheque del grupo.
function transfFamPortalResumenTransferenciasHtml(periodo, apellido) {
  if (typeof TRANSF_FAM === "undefined") return '';
  var profKey = transfFamProfKey(periodo, apellido);
  var entries = TRANSF_FAM[profKey] || [];
  if (!entries.length) return '';

  return entries.map(function(e, i) {
    var hecho = transfFamEstaTransferido(profKey, i);
    var linea2 = [e.aliasCbu, e.concepto].filter(Boolean).join(' · ');
    var combinaTxt = e.cheques && e.cheques.length
      ? 'Se combina con ' + (e.cheques.length > 1 ? 'los cheques ' + e.cheques.join(' + ') : 'el cheque ' + e.cheques[0])
      : '';
    var notaParcial = (e.auto && e.completo === false)
      ? '<div style="font-size:.62rem;color:#b13a2c;margin-top:2px">No llegó al importe habitual este mes — se abona por lo disponible</div>'
      : '';
    return '<div style="background:rgba(201,147,58,.12);border:1px solid rgba(201,147,58,.35);border-radius:10px;padding:10px 12px;margin-bottom:10px">'
      + '<div style="font-size:.68rem;font-weight:700;color:#8a6423;text-transform:uppercase;letter-spacing:.04em">🏠 ' + escAttr(e.nombre)
      +   (hecho ? ' <span style="display:inline-flex;align-items:center;gap:4px;background:#16a34a;color:#fff;border-radius:999px;padding:2px 9px;font-size:.68rem;font-weight:700;white-space:nowrap;vertical-align:2px">✓ Transferido</span>' : '')
      + '</div>'
      + '<div style="font-size:.85rem;font-weight:700;color:#20241f;margin-top:2px">' + fmt(e.importe) + '</div>'
      + (combinaTxt ? '<div style="font-size:.68rem;color:rgba(32,36,31,.55);margin-top:2px">' + combinaTxt + '</div>' : '')
      + (linea2 ? '<div style="font-size:.65rem;color:rgba(32,36,31,.5);margin-top:2px">' + escAttr(linea2) + '</div>' : '')
      + notaParcial
      + '</div>';
  }).join('');
}

// Resumen del mes: cuánto de tu neto fue a tu cuenta y cuánto a un familiar
// (puede ser más de una transferencia, algunas combinando varios cheques —
// no importa el detalle acá, solo el total). No se muestra si el profesional
// no tiene ninguna transferencia a familiar cargada este mes.
function transfFamResumenMesPortalHtml(periodo, apellido, netoFinal) {
  if (typeof TRANSF_FAM === "undefined") return '';
  var profKey = transfFamProfKey(periodo, apellido);
  var entries = TRANSF_FAM[profKey] || [];
  if (!entries.length) return '';

  var totalFamiliar = entries.reduce(function(s, e) { return s + (e.importe || 0); }, 0);
  var totalATuCuenta = netoFinal - totalFamiliar;

  return '<div class="resumen-fam">'
    +   '<div class="resumen-fam-row"><span>👤 A tu cuenta</span><span>' + fmt(totalATuCuenta) + '</span></div>'
    +   '<div class="resumen-fam-row"><span>🏠 A tu familiar' + (entries.length > 1 ? 'es' : '') + '</span><span>' + fmt(totalFamiliar) + '</span></div>'
    + '</div>';
}

// ══════ RENDER INDIVIDUAL (Junio / Julio) ════════════════════

var DISCLAIMER = '<div class="disclaimer">'
  + '<strong>⚠️ Importes brutos:</strong> No incluyen deducciones de '
  + '<strong>IIBB (3,5%)</strong>, <strong>CPSM (5%)</strong> '
  + 'ni el <strong>cheque de OSDE</strong>.'
  + '</div>';

// Portal: todos los montos sin centavos (pedido de Marcelo, 04/12/2026 — antes
// convivían "$ 3.468.076,27" y "$ 402.331" en la misma pantalla). Se redondea
// solo al mostrar, y solo mientras se arma esta pantalla: el panel admin sigue
// viendo los centavos (los usa para transferir el importe exacto).
function renderIndividual(rawData, fechas, periodo, containerId, doctor) {
  var fmtOriginal = fmt;
  fmt = function(n) { return typeof n === "string" ? n : fmtOriginal(Math.round(n) + 0); };
  try { return renderIndividualCore_(rawData, fechas, periodo, containerId, doctor); }
  finally { fmt = fmtOriginal; }
}

// "Llega el DD/MM": los cheques se acreditan 48 hs después de la fecha.
function portalFechaLlegada(fechaDDMM) {
  var p = String(fechaDDMM || "").split("/");
  if (p.length < 2) return fechaDDMM;
  var d = new Date(2026, parseInt(p[1], 10) - 1, parseInt(p[0], 10) + 2);
  return ("0" + d.getDate()).slice(-2) + "/" + ("0" + (d.getMonth() + 1)).slice(-2);
}

// Estado de un cheque, en palabras (antes era un ✓ suelto que no se entendía).
function portalEstadoChequeHtml(fecha) {
  if (chequeAcreditado(fecha)) return '<div class="cl-estado cl-estado-ok">✓ acreditado</div>';
  return '<div class="cl-estado">llega el ' + portalFechaLlegada(fecha) + '</div>';
}

// Fila de una acreditación con el NETO como número principal y, debajo y
// chico, a lo ancho de la fila: un renglón con el bruto y lo que se le
// descontó, y otro con lo que ya venía descontado en ese bruto (yaDesc).
// Cada concepto va entero: el importe nunca se corta en dos renglones.
function portalFilaNetoHtml(clsExtra, fechaTxt, lblHtml, neto, bruto, descPartes, yaDesc) {
  function renglon(partes) {
    return '<div class="cl-det-ren">' + partes.map(function(p) { return '<span class="cl-det-it">' + p + '</span>'; }).join('') + '</div>';
  }
  var hay = descPartes && descPartes.length, hayYa = yaDesc && yaDesc.length;
  var det = hay || hayYa
    ? '<div class="cl-det cl-det-ancho">' + renglon(['bruto ' + fmt(bruto)].concat(descPartes || []))
      + (hayYa ? renglon(['Ya restado del bruto:'].concat(yaDesc)) : '') + '</div>'
    : '';
  return '<div class="cl-row' + clsExtra + (det ? ' cl-con-det' : '') + '">'
    + '<span class="cl-date">' + fechaTxt + '</span>'
    + '<span class="cl-lbl" style="flex:0 0 auto;white-space:nowrap;margin-right:10px">' + lblHtml + '</span>'
    + '<span class="cl-amt" style="flex:1' + (neto < 0 ? ';color:#b13a2c' : '') + '">' + fmt(neto) + '</span>'
    + det
    + '</div>';
}

// ── Gastos A en el portal: de dónde sale (pedido de Marcelo, 28/12/2026) ────
// Lee lo que se publicó desde la calculadora de Gastos A: con qué acreditaciones
// se cubre y, si la publicación trae la cuenta completa (g.usados), el
// remanente que se le transfiere, ya restado lo que debía del mes anterior.
function portalGastosAUsa(g, clave) {
  return ((g && g.partes) || []).some(function(p) {
    // El CEM que se muestra al final del mes es el que la calculadora llama "Adelantar CEM".
    return p.clave === clave || (clave === "CEM fin de mes" && /Adelantar CEM/.test(p.clave));
  });
}
function portalGastosAHtml(periodo, g, fechas) {
  if (!g || !((g.partes && g.partes.length) || (g.usados && g.usados.length))) return '';
  function etq(clave) {
    if (clave === "Cheque OSDE") return "OSDE";
    if (/CEM/.test(clave)) return "Centro Médico";
    var i = (fechas || []).indexOf(clave);
    return i === -1 ? "Cheque " + clave : "Cheque " + (i + 1) + " (" + clave + ")";
  }
  var sigLbl = periodoSigLabel(periodo) || 'el mes siguiente', partes = g.partes || [], usados = g.usados || [];
  var html = '<div class="ga-cuenta" style="margin:4px 0 2px;padding:9px 12px;background:rgba(146,97,15,.10);border-radius:8px;font-size:.72rem;color:#92610f;line-height:1.6">'
    + (partes.length ? 'Se cubre con: ' + partes.map(function(p) { return '<span style="white-space:nowrap">' + etq(p.clave) + ' ' + fmt(p.monto) + '</span>'; }).join('  +  ')
      + (g.faltante ? '  ·  resto ' + fmt(g.faltante) : '') + '<br>' : '')
    + '<span style="opacity:.8">Se descuenta este mes para cubrir ' + sigLbl.toLowerCase() + '.</span>';
  if (usados.length) {
    var ant = periodoAnterior(periodo);
    if (g.deudaAnt) html += '<br>También se descuenta el saldo pendiente de ' + (ant ? periodoNombre(ant).toLowerCase() : 'el mes anterior') + ': ' + fmt(g.deudaAnt);
    // Si alguna acreditación no hizo falta para Gastos A, se aclara de cuáles sale el remanente.
    var de = usados.length > partes.length ? ' (' + usados.map(function(u) { return etq(u.clave); }).join(' + ') + ')' : '';
    html += '<div class="' + (g.aTransferir >= 0 ? 'ga-remanente' : 'ga-no-alcanza') + '" style="margin-top:3px;font-size:.8rem;' + (g.aTransferir >= 0 ? 'color:#0f7a37">Se transfiere el remanente' + de + ' de: ' : 'color:#b13a2c">No alcanza. Queda para descontar en ' + sigLbl.toLowerCase() + ': ')
      + '<b>' + fmt(Math.abs(g.aTransferir)) + '</b></div>';
  }
  return html + '</div>';
}

// ── CEM a fin de mes en el portal (pedido de Marcelo, 09/12/2026) ──────────
// Igual que en Transferencias (ver transfDetalleCheques en index.html): desde
// Diciembre 26 el CEM de cada mes es la liquidación DE ESE MES y se acredita
// el último día hábil, al final. El Sheet la guarda en el mes siguiente (el
// mes en que paga el Centro Médico), así que se lee de ahí; si todavía figura
// pendiente se usa el importe que ya cargó el importador. El CEM de la
// liquidación de Noviembre (repartido el 30/11) no aparece en ningún mes, a
// pedido de Marcelo. Para los meses anteriores devuelve lo de siempre.
function portalCemFinDeMes(periodo) {
  return typeof transfCemFinDeMes === "function" && transfCemFinDeMes(periodo);
}
function portalCemExt(periodo, apellido) {
  if (!portalCemFinDeMes(periodo)) {
    var e0 = getExtra(periodo, "cm", apellido);
    e0.alFinal = false;
    return e0;
  }
  var sig = periodoSiguiente(periodo);
  // Hasta que se carga o llega el último día hábil no hay importe (ver transfCemFinLlego, index.html).
  var llego = typeof transfCemFinLlego !== "function" || transfCemFinLlego(periodo);
  var e = sig && llego ? getExtra(sig, "cm", apellido) : { val: null, pendiente: true, fecha: "" };
  if (e.pendiente && sig && llego) {
    var doc = DOCTORES.filter(function(d) { return d.apellido === apellido; })[0];
    var cr = (doc && typeof gastosACemCrudo_ === "function") ? gastosACemCrudo_(sig, doc) : null;
    if (cr && cr.bruto > 0) {
      e = { val: cr.bruto, pendiente: false, fecha: e.fecha };
    } else if (typeof cemCrudoAsegurar === "function") {
      cemCrudoAsegurar(sig, function() {
        if (typeof doctorActual !== "undefined" && doctorActual && typeof rerenderPortalMeses === "function") rerenderPortalMeses();
      });
    }
  }
  var clave = typeof transfCemFinClave === "function" ? transfCemFinClave(periodo) : null;
  var inf = periodoInfo(periodo);
  e.alFinal = true;
  e.fechaFin = clave ? clave.slice(4) : "";
  e.fecha = e.fechaFin ? "el " + e.fechaFin : e.fecha;
  e.liq = inf ? inf.largo : periodo;
  return e;
}
// Fila del CEM a fin de mes: con fecha y estado, como un cheque más.
function portalCemFinFilaHtml(ext, val, ret, pct, chip) {
  var label = "Centro Médico · Liquid. " + ext.liq;
  if (ext.pendiente || !val) return extraRow(label, ext, '', chip);
  var acred = chequeAcreditado("CEM " + ext.fechaFin);
  var estado = acred ? '<div class="cl-estado cl-estado-ok">✓ acreditado</div>' : '<div class="cl-estado">llega el ' + ext.fechaFin + '</div>';
  return portalFilaNetoHtml(acred ? ' cl-acreditado' : ' cl-pendiente', ext.fechaFin, label + chip + estado, val - ret, val,
    ret ? ['<span style="color:#b13a2c">ret. ' + pctRetTxt(pct) + ' −' + fmt(ret) + '</span>'] : []);
}

function renderIndividualCore_(rawData, fechas, periodo, containerId, doctor) {
  var container = document.getElementById(containerId);
  var mes = (periodoInfo(periodo) || { labelLargo: periodo }).labelLargo;
  var valCls = "ind-" + periodo;
  var tagClsMap = { junio:"chtag-teal", julio:"chtag-violet", agosto:"chtag-violet" };
  var tagCls = tagClsMap[periodo] || "chtag-violet";

  // Match
  var row = null;
  for (var i=0; i<rawData.length; i++) {
    var key = rawData[i].k;
    if (periodo === "junio" && key === doctor.junioKey) { row = rawData[i]; break; }
    if (key === doctor.apellido) { row = rawData[i]; break; }
  }

  if (!row) {
    // Un profesional puede tener OSDE y/o CEM ANTES de sumarse a los cheques
    // Colón (ej. GARMENDIA: OSDE arranca en septiembre 2026, Diferidos recién
    // en noviembre) — antes esto mostraba "Sin datos" aunque hubiera plata
    // real esperándolo. Mismo patrón que renderEnero (sin Colón, con OSDE),
    // sumando Gastos A y Retención Ganancias (30/09/2026: sin esto Gastos A
    // no se descontaba nunca para quien todavía no tiene cheques Colón).
    var osdeExtSC = getExtra(periodo, "osde", doctor.apellido);
    var cmExtSC   = portalCemExt(periodo, doctor.apellido);
    var osdeValSC = (!osdeExtSC.pendiente && osdeExtSC.val) ? osdeExtSC.val : 0;
    var cmValSC   = (!cmExtSC.pendiente && cmExtSC.val) ? cmExtSC.val : 0;
    if (!osdeValSC && !cmValSC) {
      container.innerHTML = DISCLAIMER + '<div class="sin-datos">Sin datos para este período.</div>';
      return;
    }
    var subPartesSC = [];
    if (osdeValSC) subPartesSC.push("OSDE");
    if (cmValSC)   subPartesSC.push("CEM");
    var pctApSC = APORTE_CEOT_DESDE.indexOf(periodo) !== -1 ? getAporteCeotPctPeriodo(periodo, doctor.apellido) : null;
    var _gaSigMesSC = PERIODO_SIG;
    var gaTotalSC = GASTOS_A[_gaSigMesSC[periodo]] !== undefined ? GASTOS_A[_gaSigMesSC[periodo]] : null;
    var gaPPSC    = gaTotalSC ? Math.round(gaTotalSC / 13) : null;
    var gaPubSC   = (typeof gastosAPublicadoCargar === "function") ? gastosAPublicadoCargar(periodo) : null;
    var gaProfSC  = (gaPubSC && gaPubSC.porProfesional && gaPubSC.porProfesional[doctor.apellido]) || null;
    var gaLabelMesSC = periodoSigLabel(periodo) ? " · " + periodoSigLabel(periodo) : "";
    function gaChipForSC(clave) {
      if (!portalGastosAUsa(gaProfSC, clave)) return '';
      return ' <span style="display:inline-block;font-size:.6rem;font-weight:700;background:rgba(146,97,15,.14);color:#92610f;border-radius:9px;padding:1px 7px;margin-left:5px;vertical-align:1px;text-transform:uppercase;letter-spacing:.03em">Gastos A</span>';
    }

    var retOsdeSC = pctApSC ? Math.round(osdeValSC * pctApSC) : 0;
    var retCmSC   = pctApSC ? Math.round(cmValSC * pctApSC) : 0;
    var netoSC = osdeValSC + cmValSC - retOsdeSC - retCmSC - (gaPPSC || 0);
    var html = DISCLAIMER + '<div class="period-total">'
      + '<div class="pt-left">'
      + '<div class="pt-lbl">' + mes + ' · neto estimado</div>'
      + '<div class="pt-val">' + fmt(netoSC) + '</div>'
      + '<div class="pt-sub">bruto ' + fmt(osdeValSC + cmValSC) + ' (' + subPartesSC.join(" + ") + ')  ·  descuentos ' + fmt(osdeValSC + cmValSC - netoSC) + '</div>'
      + '</div><div class="pt-icon">💰</div></div>';
    html += '<div class="cheque-list">';
    function filaExtraSC(label, ext, val, ret, chip) {
      if (ext.pendiente || !val) return extraRow(label, ext, '', chip);
      return portalFilaNetoHtml(' cl-sep-row', '—', label + chip, val - ret, val,
        ret ? ['<span style="color:#b13a2c">ret. ' + pctRetTxt(pctApSC) + ' −' + fmt(ret) + '</span>'] : []);
    }
    html += filaExtraSC("OSDE", osdeExtSC, osdeValSC, retOsdeSC, gaChipForSC("Cheque OSDE"));
    html += cmExtSC.alFinal
      ? portalCemFinFilaHtml(cmExtSC, cmValSC, retCmSC, pctApSC, gaChipForSC("CEM fin de mes"))
      : filaExtraSC("Centro Médico", cmExtSC, cmValSC, retCmSC, gaChipForSC("Acreditación CEM"));
    if (gaPPSC) {
      html += '<div class="cl-row cl-sep-row cl-neg">'
        + '<span class="cl-date">—</span>'
        + '<span class="cl-lbl">Gastos A<span style="font-size:.68rem;color:rgba(32,36,31,.35);font-weight:400">' + gaLabelMesSC + '</span></span>'
        + '<span class="cl-amt">−' + fmt(gaPPSC) + '</span>'
        + '</div>';
    }
    if (gaPPSC) html += portalGastosAHtml(periodo, gaProfSC, null);
    html += '</div>';
    html += '<div class="mini-disc">⚠ Todavía no tenés cheques Colón este mes — solo ' + subPartesSC.join(" y ") + '.</div>';
    container.innerHTML = html;
    return;
  }

  var vals = [row.f1, row.f2, row.f3, row.f4, row.f5];
  var total = vals.reduce(function(a,b){return a+b;}, 0);
  // Gastos A: se descuentan del cheque actual para cubrir el mes siguiente
  var _gaSigMes = PERIODO_SIG;
  var gaTotal = GASTOS_A[_gaSigMes[periodo]] !== undefined ? GASTOS_A[_gaSigMes[periodo]] : null;
  var gaPP    = gaTotal ? Math.round(gaTotal / 13) : null;
  var osdeExt = getExtra(periodo, "osde", doctor.apellido);
  var cmExt   = portalCemExt(periodo, doctor.apellido);

  // Gastos A — de qué acreditación sale la parte de este profesional (snapshot
  // publicado desde el panel admin, calculadora de Gastos A). Solo informativo:
  // no cambia ningún total (ver portalGastosAHtml).
  var gaPub    = (typeof gastosAPublicadoCargar === "function") ? gastosAPublicadoCargar(periodo) : null;
  var gaProf   = (gaPub && gaPub.porProfesional && gaPub.porProfesional[doctor.apellido]) || null;
  // Chip discreto al lado de la acreditación que aporta a Gastos A (sin monto —
  // los montos van en un solo recuadro debajo de la línea Gastos A).
  function gaChipFor(clave) {
    if (!portalGastosAUsa(gaProf, clave)) return '';
    return ' <span style="display:inline-block;font-size:.6rem;font-weight:700;background:rgba(146,97,15,.14);color:#92610f;border-radius:9px;padding:1px 7px;margin-left:5px;vertical-align:1px;text-transform:uppercase;letter-spacing:.03em">Gastos A</span>';
  }

  // Bruto total del período: 5 cheques Colón + OSDE + CEM cuando ya estén
  // disponibles (mientras estén pendientes no se suman — ver extraRow más abajo).
  var osdeValTotal = (!osdeExt.pendiente && osdeExt.val) ? osdeExt.val : 0;
  var cmValTotal   = (!cmExt.pendiente   && cmExt.val)   ? cmExt.val   : 0;
  var totalBruto = total + osdeValTotal + cmValTotal;
  var subPartes = ["5 cheques Colón"];
  if (osdeValTotal) subPartes.push("OSDE");
  if (cmValTotal)   subPartes.push("CEM");

  // IIBB y CPSM — calculados temprano para poder anotarlos en el 4to y 5to
  // cheque (ver forEach de abajo), que es de donde salen en la práctica.
  var iibbData2 = PERIODO_IIBB[periodo];
  var cpsmData2 = PERIODO_CPSM[periodo];
  var esLab2    = (doctor.user === "labayen");
  var osdeForNet = (!osdeExt.pendiente && osdeExt.val) ? osdeExt.val : 0;
  var brutoParaDesc = total + osdeForNet;
  var iibbAmt  = iibbData2 === null
               ? Math.round(brutoParaDesc * 0.035)
               : Math.round((iibbData2[doctor.apellido]||0));
  var cpsmAmt  = esLab2 ? 0
               : (cpsmData2 === null || cpsmData2[doctor.apellido] == null
                  ? 0
                  : Math.round(cpsmData2[doctor.apellido] || 0));

  // Retención Ganancias y Préstamo Casa — calculados temprano para poder anotarlos
  // en cada cheque individual (ver forEach de abajo), además de las líneas resumen
  // que ya se arman más abajo en esta misma función.
  var pctApCheq = APORTE_CEOT_DESDE.indexOf(periodo) !== -1 ? getAporteCeotPctPeriodo(periodo, doctor.apellido) : null;
  var _prestamoCalcCheq = prestamoCasaCalc(periodo, doctor.apellido);
  var prestamoCuotaCheq = _prestamoCalcCheq.cuotaLabel;
  var prestamoIndCheq = _prestamoCalcCheq.monto;
  // Préstamo Casa y reintegro de la torre, cada uno en su línea (salen juntos del cheque 1).
  var prestamoLineasCheq = prestamoLineas(_prestamoCalcCheq.monto, _prestamoCalcCheq.cuotaLabel, _prestamoCalcCheq.torre);

  // Neto de un cheque puntual (bruto − préstamo del 1ro − retención −
  // IIBB del 4to − CPSM del 5to) — extraído a función para poder calcular
  // de antemano el neto de TODOS los cheques del mes (netosPorFecha), que
  // usa transfFamResumenMesPortalHtml más abajo para el resumen "a tu
  // cuenta / a tu familiar" del mes completo.
  function netoDeCheque(monto, idx) {
    var retCheq = pctApCheq ? Math.round(monto * pctApCheq) : 0;
    var iibbLineAmt = (idx === 3 && iibbAmt) ? iibbAmt : 0;
    var cpsmLineAmt = (idx === 4 && !esLab2 && cpsmAmt) ? cpsmAmt : 0;
    var prestamoLineAmt = (idx === 0 && prestamoIndCheq) ? prestamoIndCheq : 0;
    return monto - prestamoLineAmt - retCheq - iibbLineAmt - cpsmLineAmt;
  }
  var netosPorFecha = {};
  vals.forEach(function(monto, idx) { netosPorFecha[fechas[idx]] = netoDeCheque(monto, idx); });

  // Neto del mes = suma de los netos que se muestran fila por fila (así el
  // número grande de arriba coincide peso a peso con lo de abajo) − Gastos A.
  var retOsde = pctApCheq ? Math.round(osdeValTotal * pctApCheq) : 0;
  var retCm   = pctApCheq ? Math.round(cmValTotal * pctApCheq) : 0;
  var retTotal = retOsde + retCm;
  vals.forEach(function(monto) { retTotal += pctApCheq ? Math.round(monto * pctApCheq) : 0; });
  var gaAmt = gaPP || 0;
  var netoFinal = (osdeValTotal - retOsde) + (cmValTotal - retCm) - gaAmt;
  vals.forEach(function(monto, idx) { netoFinal += netosPorFecha[fechas[idx]]; });
  var descTotal = totalBruto - netoFinal;

  // Qué falta sumar todavía (para que el neto no se lea como definitivo).
  var faltan = [];
  if (osdeExt.pendiente || !osdeValTotal) faltan.push("OSDE");
  if (cmExt.pendiente || !cmValTotal) faltan.push("CEM");
  var periodoConAporteInd = APORTE_CEOT_DESDE.indexOf(periodo) !== -1;
  var retPendiente = periodoConAporteInd && (pctApCheq === null || pctApCheq === undefined);
  var notaFalta = [];
  if (faltan.length) notaFalta.push('falta sumar ' + faltan.join(' y ') + ' (pendiente' + (faltan.length > 1 ? 's' : '') + ')');
  if (retPendiente) notaFalta.push('retención de Ganancias pendiente');
  // CPSM: se carga recién con el 5to cheque. Mientras no esté cargado para el
  // mes (PERIODO_CPSM[periodo] vacío), es un descuento que FALTA, no un $0.
  var cpsmPendiente = !esLab2 && (cpsmData2 === null || cpsmData2 === undefined);
  if (cpsmPendiente) notaFalta.push('falta descontar CPSM (5%), todavía no cargado');

  var netoColor = netoFinal < 0 ? '#b13a2c' : '#16a34a';
  var html = '<div class="period-total">'
    + '<div class="pt-left">'
    + '<div class="pt-lbl">' + mes + ' · neto estimado</div>'
    + '<div class="pt-val" style="color:' + netoColor + ' !important">' + fmt(netoFinal) + '</div>'
    + '<div class="pt-sub">bruto ' + fmt(totalBruto) + '  ·  '
    +   (descTotal >= 0 ? 'descuentos ' + fmt(descTotal) : 'reintegros +' + fmt(-descTotal)) + '</div>'
    + (notaFalta.length ? '<div class="pt-sub" style="color:#92610f !important">⏳ ' + notaFalta.join(' · ') + '</div>' : '')
    + '</div><div class="pt-icon">💰</div></div>';

  // Sueldo (Director o BBVA, según corresponda) + transferencias a
  // familiares — una sola tarjeta por concepto, con qué cheques se combina
  // para completarlo. Fuente única: transfFamCascadaCalcular (index.html,
  // misma cascada que usa el panel admin para armar la cascada
  // sueldo→familiares→dividendos) — así el profesional ve exactamente lo
  // mismo que Marcelo, sin recalcular nada distinto acá. Pedido de Marcelo,
  // 15/09/2026: antes esto mostraba el importe fijo aunque todavía no
  // estuviera disponible, y no decía con qué cheques se completaba.
  if (typeof transfFamCascadaCalcular === "function") {
    var cascadaPortal = transfFamCascadaCalcular(periodo, doctor);
    if (cascadaPortal && cascadaPortal.sueldo) {
      var s = cascadaPortal.sueldo;
      var montoMostrar = s.alcanza ? s.objetivo : s.aPagar;
      if (montoMostrar != null) {
        var esBbvaLbl = s.label === "Sueldo BBVA";
        var chipSueldo = esBbvaLbl ? avisoTransferidoBbvaChipHtml(periodo, doctor) : avisoTransferidoChipHtml(periodo, doctor);
        var combinaTxtS = s.cheques && s.cheques.length
          ? 'Se completa con ' + (s.cheques.length > 1 ? 'los cheques ' + s.cheques.join(' + ') : 'el cheque ' + s.cheques[0])
          : '';
        var notaParcialS = (!s.alcanza && s.aPagar != null)
          ? '<div style="font-size:.62rem;color:#b13a2c;margin-top:2px">No llegó a ' + fmt(s.objetivo) + ' este mes — se abona por lo disponible</div>'
          : '';
        html += '<div style="background:rgba(201,147,58,.12);border:1px solid rgba(201,147,58,.35);border-radius:10px;padding:10px 12px;margin-bottom:10px">'
          + '<div style="font-size:.68rem;font-weight:700;color:#8a6423;text-transform:uppercase;letter-spacing:.04em">🏦 ' + s.label + chipSueldo + '</div>'
          + '<div style="font-size:.85rem;font-weight:700;color:#20241f;margin-top:2px">' + fmt(montoMostrar) + '</div>'
          + (combinaTxtS ? '<div style="font-size:.68rem;color:rgba(32,36,31,.55);margin-top:2px">' + combinaTxtS + '</div>' : '')
          + notaParcialS
          + '</div>';
      }
    }
  }

  html += transfFamPortalResumenTransferenciasHtml(periodo, doctor.apellido);

  html += '<div class="cheque-list">';
  // Centro Médico va primero: es lo primero que se transfiere
  // Centro Médico — liquidación del mes anterior, acreditado 1ra semana del mes actual
  var prevMesNombre = {"mayo":"Abril","junio":"Mayo","julio":"Junio","agosto":"Julio","septiembre":"Agosto","octubre":"Sep","noviembre":"Oct","diciembre":"Nov","enero2027":"Diciembre","febrero2027":"Enero","marzo2027":"Febrero","abril2027":"Marzo","mayo2027":"Abril","junio2027":"Mayo","julio2027":"Junio","agosto2027":"Julio","septiembre2027":"Agosto","octubre2027":"Septiembre","noviembre2027":"Octubre","diciembre2027":"Noviembre"};
  var cmLabel = "Centro Médico" + (prevMesNombre[periodo] ? " · Liquid. " + prevMesNombre[periodo] : "");
  // OSDE / CEM: mientras estén pendientes, la fila de siempre ("pendiente ·
  // acredita ..."); cuando ya están, mismo formato que los cheques (neto grande).
  function filaExtra(label, ext, val, ret, chip) {
    if (ext.pendiente || !val) return extraRow(label, ext, '', chip);
    return portalFilaNetoHtml(' cl-sep-row', '—', label + chip, val - ret, val,
      ret ? ['<span style="color:#b13a2c">ret. ' + pctRetTxt(pctApCheq) + ' −' + fmt(ret) + '</span>'] : []);
  }
  // Desde Diciembre 26 el CEM va al final (ver portalCemExt).
  if (!cmExt.alFinal) html += filaExtra(cmLabel, cmExt, cmValTotal, retCm, gaChipFor("Acreditación CEM"));
  vals.forEach(function(monto, idx) {
    var fecha = fechas[idx];
    var acred = chequeAcreditado(fecha);
    // Debajo del neto, chico: bruto y cada descuento/crédito de este cheque.
    var descPartes = [], yaDesc = [];
    if (idx === 0) prestamoLineasCheq.forEach(function(l) {
      var nom = /^Reintegro torre/.test(l.txt) ? 'reintegro torre' : 'préstamo casa';
      descPartes.push(l.monto > 0
        ? '<span style="color:#b13a2c">' + nom + ' −' + fmt(l.monto) + '</span>'
        : '<span style="color:#16a34a">' + (nom === 'préstamo casa' ? 'reintegro préstamo casa' : nom) + ' +' + fmt(-l.monto) + '</span>');
    });
    if (idx === 3 && iibbAmt) descPartes.push('<span style="color:#b13a2c">IIBB −' + fmt(iibbAmt) + '</span>');
    if (idx === 4) {
      if (esLab2) descPartes.push('<span style="color:#16a34a">CPSM exento</span>');
      else if (cpsmAmt) descPartes.push('<span style="color:#b13a2c">CPSM −' + fmt(cpsmAmt) + '</span>');
      else if (cpsmPendiente) descPartes.push('<span style="color:#92610f">CPSM pendiente</span>');
    }
    var retCheq = pctApCheq ? Math.round(monto * pctApCheq) : 0;
    if (retCheq) descPartes.push('<span style="color:#b13a2c">ret. ' + pctRetTxt(pctApCheq) + ' −' + fmt(retCheq) + '</span>');
    // Gasto a destiempo descontado de este cheque (ej. Finalizacion
    // Consultorios): el bruto de arriba ya viene con el descuento hecho en la
    // planilla; acá solo se dice, discreto, de qué fue. Pedido de Marcelo, 09/12/2026.
    if (typeof tsDescuentosCheque === "function") {
      tsDescuentosCheque(periodo, doctor.apellido, fecha).forEach(function(x) {
        yaDesc.push(escAttr(x.concepto) + ' ' + fmt(x.monto));
      });
    }
    html += portalFilaNetoHtml(acred ? ' cl-acreditado' : ' cl-pendiente', fecha,
      'Cheque ' + (idx+1) + gaChipFor(fecha) + portalEstadoChequeHtml(fecha),
      netosPorFecha[fecha], monto, descPartes, yaDesc);
  });
  // OSDE — siempre presente
  html += filaExtra("OSDE", osdeExt, osdeValTotal, retOsde, gaChipFor("Cheque OSDE"));
  if (cmExt.alFinal) html += portalCemFinFilaHtml(cmExt, cmValTotal, retCm, pctApCheq, gaChipFor("CEM fin de mes"));
  // Gastos A — se descuenta del cheque actual para cubrir gastos del mes
  // siguiente. Mientras no esté cargado no se muestra (antes aparecía una fila
  // "Gastos A · pendiente" que al profesional no le decía nada).
  var gaLabelMes = periodoSigLabel(periodo) ? " · " + periodoSigLabel(periodo) : "";
  if (gaPP) {
    html += '<div class="cl-row cl-sep-row cl-neg">'
      + '<span class="cl-date">—</span>'
      + '<span class="cl-lbl">Gastos A<span style="font-size:.68rem;color:rgba(32,36,31,.35);font-weight:400">' + gaLabelMes + '</span></span>'
      + '<span class="cl-amt">−' + fmt(gaPP) + '</span>'
      + '</div>';
  }
  if (gaPP) html += portalGastosAHtml(periodo, gaProf, fechas);
  html += '</div>';

  // ── Resumen de descuentos del período ─────────────────────────────────
  // Solo informativo: cada uno ya está restado en el cheque de donde sale
  // (antes IIBB y el Préstamo Casa aparecían dos veces y parecía que se
  // descontaban doble). Se omite lo que da $0.
  var resumenFilas = [];
  function filaResumen(lbl, txt, color) {
    resumenFilas.push('<div class="cl-row cl-sep-row">'
      + '<span class="cl-date">—</span>'
      + '<span class="cl-lbl">' + lbl + '</span>'
      + '<span class="cl-amt" style="color:' + color + ';font-size:.8rem">' + txt + '</span>'
      + '</div>');
  }
  if (retTotal) filaResumen('Retención Ganancias (' + pctRetTxt(pctApCheq) + ')', '−' + fmt(retTotal), '#b13a2c');
  else if (retPendiente) filaResumen('Retención Ganancias', 'pendiente', 'rgba(32,36,31,.4)');
  prestamoLineasCheq.forEach(function(l) {
    var esTorre = /^Reintegro torre/.test(l.txt), cuota = esTorre ? _prestamoCalcCheq.torre.cuota : prestamoCuotaCheq;
    var nom = esTorre ? 'Reintegro torre' + (l.monto > 0 ? ' · a los socios' : '') : 'Préstamo Casa · ' + (l.monto > 0 ? 'cuota' : 'reintegro');
    filaResumen(nom + ' <span class="cl-det-inline">(cheque 1) ' + cuota + '</span>', (l.monto > 0 ? '−' : '+') + fmt(Math.abs(l.monto)), l.monto > 0 ? '#b13a2c' : '#16a34a');
  });
  if (iibbAmt) filaResumen('IIBB (3,5%) <span class="cl-det-inline">(cheque 4)</span>', '−' + fmt(iibbAmt), '#b13a2c');
  if (esLab2) filaResumen('CPSM (5%)', 'exento', '#16a34a');
  else if (cpsmAmt) filaResumen('CPSM (5%) <span class="cl-det-inline">(cheque 5)</span>', '−' + fmt(cpsmAmt), '#b13a2c');
  else if (cpsmPendiente) filaResumen('CPSM (5%) <span class="cl-det-inline">(se descuenta del cheque 5)</span>', 'pendiente', 'rgba(32,36,31,.4)');
  if (resumenFilas.length) {
    html += '<div style="font-size:.62rem;letter-spacing:.04em;text-transform:uppercase;color:rgba(32,36,31,.4);margin:12px 2px 3px">Descuentos del período <span style="text-transform:none;letter-spacing:0">· ya descontados en los cheques</span></div>';
    html += '<div class="cheque-list">' + resumenFilas.join('') + '</div>';
  }

  html += transfFamResumenMesPortalHtml(periodo, doctor.apellido, netoFinal);

  // Aviso "ya transferido" — aparece cuando Marcelo tildó la transferencia del
  // mes en el panel admin (Sueldo Director / Resto de profesionales).
  if (transferenciaMesHecha(periodo, doctor)) {
    html += '<div style="display:flex;align-items:center;gap:8px;margin:6px 0 4px;padding:9px 12px;'
      + 'background:rgba(22,163,74,0.10);border-left:3px solid #16a34a;color:#0f7a37;font-weight:700;font-size:.8rem">'
      + '<span>✓</span><span>Transferencia del mes realizada</span></div>';
  }

  html += '<div class="mini-disc">📅 Los cheques se acreditan 48 hs. posteriores a la fecha indicada</div>';
  html += '<button class="btn-pdf" onclick="actionFeedback(this); descargarComprobanteHistorial(\'' + periodo + '\')">📄 Comprobante ' + mes + '</button>';
  container.innerHTML = html;
}

// ══════ HISTORIAL ════════════════════════════════════════════

// Calcula neto desde datos locales hardcodeados (no depende del API remoto)
// opts.cemFinDeMes: el CEM del mes es la liquidación de ese mes (portal, ver
// portalCemExt). Sin opts, lo de siempre (lo usa el panel admin).
function calcularNetoLocal(pid, doc, opts) {
  var rawMap   = { febrero:FEBRERO_RAW, marzo:MARZO_RAW, abril:ABRIL_RAW, mayo:MAYO_RAW, junio:JUNIO_RAW, julio:JULIO_RAW, agosto:AGOSTO_RAW,
                   septiembre:SEPTIEMBRE_RAW, octubre:OCTUBRE_RAW, noviembre:NOVIEMBRE_RAW, diciembre:DICIEMBRE_RAW,
                   enero2027:ENERO2027_RAW, febrero2027:FEBRERO2027_RAW, marzo2027:MARZO2027_RAW, abril2027:ABRIL2027_RAW, mayo2027:MAYO2027_RAW, junio2027:JUNIO2027_RAW, julio2027:JULIO2027_RAW, agosto2027:AGOSTO2027_RAW, septiembre2027:SEPTIEMBRE2027_RAW, octubre2027:OCTUBRE2027_RAW, noviembre2027:NOVIEMBRE2027_RAW, diciembre2027:DICIEMBRE2027_RAW };
  var fechasMap = { febrero:FEBRERO_FECHAS, marzo:MARZO_FECHAS, abril:ABRIL_FECHAS, mayo:MAYO_FECHAS, junio:JUNIO_FECHAS, julio:JULIO_FECHAS, agosto:AGOSTO_FECHAS,
                    septiembre:SEPTIEMBRE_FECHAS, octubre:OCTUBRE_FECHAS, noviembre:NOVIEMBRE_FECHAS, diciembre:DICIEMBRE_FECHAS,
                    enero2027:ENERO2027_FECHAS, febrero2027:FEBRERO2027_FECHAS, marzo2027:MARZO2027_FECHAS, abril2027:ABRIL2027_FECHAS, mayo2027:MAYO2027_FECHAS, junio2027:JUNIO2027_FECHAS, julio2027:JULIO2027_FECHAS, agosto2027:AGOSTO2027_FECHAS, septiembre2027:SEPTIEMBRE2027_FECHAS, octubre2027:OCTUBRE2027_FECHAS, noviembre2027:NOVIEMBRE2027_FECHAS, diciembre2027:DICIEMBRE2027_FECHAS };
  var labelMap = { febrero:"Febrero 2026", marzo:"Marzo 2026", abril:"Abril 2026", mayo:"Mayo 2026", junio:"Junio 2026", julio:"Julio 2026", agosto:"Agosto 2026",
                   septiembre:"Septiembre 2026", octubre:"Octubre 2026", noviembre:"Noviembre 2026", diciembre:"Diciembre 2026",
                   enero2027:"Enero 27", febrero2027:"Febrero 27", marzo2027:"Marzo 27", abril2027:"Abril 27", mayo2027:"Mayo 27", junio2027:"Junio 27", julio2027:"Julio 27", agosto2027:"Agosto 27", septiembre2027:"Septiembre 27", octubre2027:"Octubre 27", noviembre2027:"Noviembre 27", diciembre2027:"Diciembre 27" };
  var raw = rawMap[pid];
  if (!raw) return null;

  // JUNIO_RAW usa junioKey ("BRUNI, Maximiliano"); el resto usa apellido ("BRUNI")
  var matchKey = (pid === "junio") ? doc.junioKey : doc.apellido;
  if (!matchKey) return null;  // profesional sin datos para este período

  var row = null;
  for (var i = 0; i < raw.length; i++) {
    if (raw[i].k === matchKey) { row = raw[i]; break; }
  }
  // Sin fila en el Colón del mes (ej. un socio que ese mes solo tiene OSDE,
  // como Garmendia en septiembre/2026) no implica "sin datos" — antes esto
  // cortaba acá y lo dejaba afuera de TODA la liquidación (ni entradas ni
  // pendiente), aunque su OSDE/CEM sí estuvieran cargados. Se sigue con
  // colonBruto=0 y se deja que el chequeo de abajo (bruto===0 && cm===0)
  // decida si de verdad no hay nada que mostrar.
  if (!row) row = { f1:0, f2:0, f3:0, f4:0, f5:0 };

  var colonBruto = (row.f1||0)+(row.f2||0)+(row.f3||0)+(row.f4||0)+(row.f5||0);
  var fechas = fechasMap[pid] || [];
  var colonCheques = [row.f1||0, row.f2||0, row.f3||0, row.f4||0, row.f5||0].map(function(monto, i) {
    return { fecha: fechas[i] || null, monto: monto };
  });

  var osdeExt = getExtra(pid, "osde", doc.apellido);
  var cmExt   = (opts && opts.cemFinDeMes) ? portalCemExt(pid, doc.apellido) : getExtra(pid, "cm", doc.apellido);

  var osdeVal      = (!osdeExt.pendiente && osdeExt.val) ? osdeExt.val : 0;
  var cmVal        = (!cmExt.pendiente   && cmExt.val)   ? cmExt.val   : 0;
  var hayPendiente = osdeExt.pendiente || cmExt.pendiente;
  var bruto        = colonBruto + osdeVal;

  if (bruto === 0 && cmVal === 0) return null;

  var esLab    = (doc.user === "labayen");
  var iibbData = PERIODO_IIBB[pid];
  var iibb     = iibbData === null
               ? Math.round(bruto * 0.035)
               : Math.round(iibbData[doc.apellido] || 0);
  var cpsmData = PERIODO_CPSM[pid];
  var cpsm     = esLab ? 0
               : (cpsmData === null || cpsmData[doc.apellido] == null
                  ? 0
                  : Math.round(cpsmData[doc.apellido] || 0));
  var _gaSig = PERIODO_SIG;
  var gaT   = GASTOS_A[_gaSig[pid]] !== undefined ? GASTOS_A[_gaSig[pid]] : null;
  var ga    = gaT ? Math.round(gaT / 13) : 0;
  // Retención Ganancias — aplica desde Julio 2026; base = Colón + OSDE + CEM
  var periodoConAporte = APORTE_CEOT_DESDE.indexOf(pid) !== -1;
  var pctAporte  = getAporteCeotPctPeriodo(pid, doc.apellido);
  var baseAporte = colonBruto + osdeVal + cmVal;
  var aporteCeot = (periodoConAporte && pctAporte) ? Math.round(baseAporte * pctAporte) : 0;
  // Préstamo Casa 14 de julio 2067 — grupo B: descuento (+) · grupo A: reintegro (−), desde Agosto 2026
  var _prestamoCalcNeto = prestamoCasaCalc(pid, doc.apellido);
  var prestamoCasa = _prestamoCalcNeto.monto;
  var prestamoCasaCuota = _prestamoCalcNeto.cuotaLabel;
  var neto  = bruto - iibb - cpsm - ga - aporteCeot - prestamoCasa + cmVal;

  return {
    label: labelMap[pid] || pid,
    bruto: bruto, colonBruto: colonBruto, colonCheques: colonCheques, osde: osdeVal,
    iibb: iibb, cpsm: cpsm,
    ga: ga, cm: cmVal, aporteCeot: aporteCeot, pctAporte: pctAporte,
    prestamoCasa: prestamoCasa, prestamoCasaCuota: prestamoCasaCuota, prestamoCasaTorre: _prestamoCalcNeto.torre,
    neto: neto, pendiente: hayPendiente, osdePendiente: osdeExt.pendiente, cmPendiente: cmExt.pendiente,
    osdeFecha: osdeExt.fecha, cmFecha: cmExt.fecha, esLab: esLab,
    cmAlFinal: !!cmExt.alFinal, cmFechaFin: cmExt.fechaFin || "", cmLiq: cmExt.liq || ""
  };
}

// Desglosa la Retención Ganancias por cada acreditación individual (los cheques
// Colón con fecha + OSDE + CEM) en vez de un monto único — mismo % aplicado a
// cada uno; la suma de "retencion" da exactamente c.aporteCeot.
function retencionPorAcreditacion(c) {
  if (!c || !c.pctAporte) return [];
  var items = [];
  (c.colonCheques || []).forEach(function(chq, i) {
    if (chq.monto > 0) {
      items.push({
        label: "Cheque " + (i + 1) + (chq.fecha ? " (" + chq.fecha + ")" : ""),
        bruto: chq.monto, retencion: Math.round(chq.monto * c.pctAporte)
      });
    }
  });
  if (c.osde > 0) items.push({ label: "OSDE", bruto: c.osde, retencion: Math.round(c.osde * c.pctAporte) });
  if (c.cm > 0)   items.push({ label: "CEM",  bruto: c.cm,   retencion: Math.round(c.cm * c.pctAporte) });
  return items;
}

// Retención Ganancias YA acreditada (plata que Marcelo realmente tiene
// guardada hoy) — a diferencia de c.aporteCeot, que se calcula sobre el mes
// completo apenas se cargan los 5 cheques agendados de Colón (con sus fechas,
// muchas veces futuras) sin importar si el banco ya los acreditó. Acá se
// suma cheque por cheque, solo los que ya pasaron su fecha de acreditación
// (chequeAcreditado(), index.html — mismo helper que ya usa el resto del
// portal para el criterio "fecha + 48hs"). OSDE/CEM no necesitan este
// filtro: ya vienen gateados por "pendiente" en calcularNetoLocal (c.osde/c.cm
// son 0 hasta que el dato es real, nunca se cargan por adelantado como los
// cheques Colón).
// Pedido de Marcelo, 11/09/2026: el acumulado de Retención Ganancias mostraba
// septiembre/octubre completos aunque la última acreditación real fue 08/09.
// ── CEM duplicado entre dos meses consecutivos ───────────────────
// El CEM de un período es la liquidación del mes anterior y se cobra UNA sola
// vez. Si el mismo cobro queda cargado en dos pestañas del Sheet, el panel lo
// suma en los dos meses sin avisar nada: infla bruto, neto y Retención
// Ganancias del segundo. Pasó de verdad en octubre 2026 — el CEM se adelantó
// y se cobró en septiembre, pero quedó también en la pestaña de octubre, y
// octubre arrancó $29.114.252 de bruto y $5.709.929 de retención arriba.
//
// No se puede resolver filtrando por fecha: PERIOD_EXTRAS[p].cm.fecha es una
// descripción ("1ra sem. de Oct"), no una fecha parseable, y de hecho
// cargarLiquidacionRemota ni siquiera la trae del Sheet (solo copia .m y
// .pendiente). Y aunque fuera una fecha real tampoco alcanzaría: el CEM de
// octubre SÍ estaba acreditado, el problema es que correspondía a septiembre.
// Lo único que delata el caso es que los importes se repiten, así que es eso
// lo que se compara.
function cemDuplicadoConMesPrevio(periodo) {
  var vacio = { dup: false, previo: null, monto: 0, cuantos: 0 };
  var idx = (typeof MESES_CPSM !== "undefined") ? MESES_CPSM.indexOf(periodo) : -1;
  if (idx < 1) return vacio;
  var previo = MESES_CPSM[idx - 1];
  var act = PERIOD_EXTRAS[periodo] && PERIOD_EXTRAS[periodo].cm;
  var ant = PERIOD_EXTRAS[previo]  && PERIOD_EXTRAS[previo].cm;
  if (!act || !ant || act.pendiente || ant.pendiente) return vacio;

  var kAct = Object.keys(act.m).filter(function(k) { return act.m[k] > 0; });
  var kAnt = Object.keys(ant.m).filter(function(k) { return ant.m[k] > 0; });
  if (!kAct.length || kAct.length !== kAnt.length) return vacio;

  var todosIguales = kAct.every(function(k) { return ant.m[k] === act.m[k]; });
  if (!todosIguales) return vacio;

  var monto = kAct.reduce(function(t, k) { return t + act.m[k]; }, 0);
  return { dup: true, previo: previo, monto: monto, cuantos: kAct.length };
}

// Cartel de aviso, para pegar en cualquier pantalla que muestre plata del mes.
function cemDuplicadoAvisoHtml(periodo) {
  var d = cemDuplicadoConMesPrevio(periodo);
  if (!d.dup) return "";
  var cap = function(x) { return x.charAt(0).toUpperCase() + x.slice(1); };
  return '<div style="margin:10px 0;padding:10px 12px;border:1px solid #f59e0b;'
    + 'background:rgba(245,158,11,.12);border-radius:8px;font-size:.78rem;color:#78350f;line-height:1.5">'
    + '⚠ <b>CEM posiblemente duplicado.</b> El Centro Médico de ' + cap(periodo) + ' ('
    + fmt(d.monto) + ', ' + d.cuantos + ' profesionales) tiene exactamente los mismos importes '
    + 'que el de ' + cap(d.previo) + '. Si es el mismo cobro, en el Sheet la fila CEM de '
    + cap(periodo) + ' tiene que quedar marcada como <b>pendiente</b> — vaciar las celdas no '
    + 'alcanza, el panel solo pisa valores cuando el cheque viene no-pendiente y nunca los borra.'
    + '</div>';
}

function aporteCeotAcreditadoHoy(c) {
  if (!c || !c.pctAporte) return 0;
  var total = 0;
  (c.colonCheques || []).forEach(function(chq) {
    if (chq.monto > 0 && chequeAcreditado(chq.fecha)) {
      total += Math.round(chq.monto * c.pctAporte);
    }
  });
  if (!c.osdePendiente && c.osde > 0) total += Math.round(c.osde * c.pctAporte);
  if (!c.cmPendiente && c.cm > 0)     total += Math.round(c.cm * c.pctAporte);
  return total;
}

// Detalle cheque por cheque de CUALQUIER profesional (director o no): la
// Retención Ganancias sale de cada cheque Colón a medida que entra (no se
// puede reservar el bruto de un cheque para nada, ya sale descontado desde
// ese momento). El Préstamo Casa (crédito o descuento, según el grupo del
// profesional) sale del cheque 1. IIBB se reserva del cheque 4 y CPSM del
// cheque 5 — así lo maneja el contador en la práctica (son los cheques más
// caudalosos del mes). Devuelve el neto real cheque por cheque y el
// acumulado — la base que usan tanto Sueldo Director como Resto de
// profesionales para no duplicar la lógica.
function calcularDetalleChequesProfesional(periodo, doc) {
  var c = calcularNetoLocal(periodo, doc);
  if (!c) return null;

  // La Retención Ganancias arranca en Agosto 2026 (ver APORTE_CEOT_DESDE,
  // datos.js) — c.pctAporte es el % vigente del profesional sin importar el
  // período (calcularNetoLocal ya lo filtra para el total del mes, c.aporteCeot,
  // pero no lo expone filtrado). Sin este chequeo, un mes anterior a Agosto
  // termina restando esta retención cheque por cheque igual, aunque el total
  // del mes (c.aporteCeot) sí la haya excluido correctamente.
  var pctAporteDesdeCorresponde = APORTE_CEOT_DESDE.indexOf(periodo) !== -1 ? (c.pctAporte || 0) : 0;

  // OJO: IIBB/CPSM van atados al 4to y 5to cheque REALES del mes (así lo maneja
  // el contador — son los más caudalosos), no al 4to/5to que sobreviva el
  // filtro de "cheques con monto cargado". Antes se armaba `cheques` con
  // .filter() y se miraba el índice YA filtrado (i===3/i===4) — si algún
  // cheque anterior todavía no estaba cargado (0), todo se corría un lugar y
  // IIBB/CPSM terminaban en el cheque equivocado (o en ninguno, si quedaban
  // menos de 4-5 cheques cargados — típico de un profesional recién
  // incorporado a mitad de mes). Se guarda el índice original (0-4, antes del
  // filtro) para que la asignación sea siempre al cheque 4/5 real.
  var IDX_IIBB_CHEQUE = 3, IDX_CPSM_CHEQUE = 4;
  var cheques = (c.colonCheques || [])
    .map(function(chq, i) { return { fecha: chq.fecha, monto: chq.monto, origIdx: i }; })
    .filter(function(chq) { return chq.monto > 0; });
  var cum = 0;
  var detalle = [];

  // Acreditación CEM va SIEMPRE primera (antes del primer cheque Colón del
  // mes, incluso en el acumulado) — corresponde a la liquidación del mes
  // anterior (desfasaje real de facturación del Centro Médico) y en la
  // práctica se acredita antes que el primer cheque. Pedido explícito de
  // Marcelo, 20/08/2026 — antes se agregaba al final junto con OSDE (que
  // ahora va entre el 4to y 5to cheque, ver más abajo, no al final).
  var _idxMesCem = MESES_CPSM.indexOf(periodo);
  var _mesAnteriorCem = _idxMesCem > 0 ? MESES_CPSM[_idxMesCem - 1] : null;
  var _mesAnteriorCemCap = _mesAnteriorCem ? _mesAnteriorCem.charAt(0).toUpperCase() + _mesAnteriorCem.slice(1) : null;
  var cemInfo = _mesAnteriorCemCap ? ["liquidación de " + _mesAnteriorCemCap] : [];
  if (c.cmPendiente) {
    var infoPendCem = cemInfo.concat(c.cmFecha ? [c.cmFecha] : []);
    detalle.push({ fecha: "Acreditación CEM" + (infoPendCem.length ? " (" + infoPendCem.join(" · ") + ")" : ""), bruto: null, retencion: null, prestamo: 0, iibb: 0, cpsm: 0, neto: null, acumulado: cum, pendiente: true });
  } else if (c.cm > 0) {
    var retencionCem = Math.round(c.cm * pctAporteDesdeCorresponde);
    var netoCem = c.cm - retencionCem;
    cum += netoCem;
    detalle.push({ fecha: "Acreditación CEM" + (cemInfo.length ? " (" + cemInfo.join(" · ") + ")" : ""), bruto: c.cm, retencion: retencionCem, prestamo: 0, iibb: 0, cpsm: 0, neto: netoCem, acumulado: cum });
  }

  // Cheque OSDE va entre el 4to y 5to cheque real (mismo criterio de origIdx
  // que IIBB/CPSM más abajo, no de posición filtrada) — pedido de Marcelo,
  // 20/08/2026. Si el 4to real todavía no cargó este mes, se cae al final
  // como fallback (para no perderlo).
  function pushOsdeRow() {
    if (c.osdePendiente) {
      var infoPendOsde = c.osdeFecha ? [c.osdeFecha] : [];
      detalle.push({ fecha: "Cheque OSDE" + (infoPendOsde.length ? " (" + infoPendOsde.join(" · ") + ")" : ""), bruto: null, retencion: null, prestamo: 0, iibb: 0, cpsm: 0, neto: null, acumulado: cum, pendiente: true });
    } else if (c.osde > 0) {
      var retencionOsde = Math.round(c.osde * pctAporteDesdeCorresponde);
      var netoOsde = c.osde - retencionOsde;
      cum += netoOsde;
      detalle.push({ fecha: "Cheque OSDE", bruto: c.osde, retencion: retencionOsde, prestamo: 0, iibb: 0, cpsm: 0, neto: netoOsde, acumulado: cum });
    }
  }

  var osdeInsertado = false;
  var iibbAplicado = false, cpsmAplicado = false;
  cheques.forEach(function(chq, i) {
    var retencion = Math.round(chq.monto * pctAporteDesdeCorresponde);
    var neto = chq.monto - retencion;
    var prestamoAqui = 0, iibbAqui = 0, cpsmAqui = 0;
    if (i === 0) { prestamoAqui = c.prestamoCasa || 0; neto -= prestamoAqui; } // prestamoAqui > 0 = descuento, < 0 = crédito (mismo signo que c.prestamoCasa) — sale del primer cheque que llegue, no ata a un índice real
    if (chq.origIdx === IDX_IIBB_CHEQUE) { iibbAqui = c.iibb || 0; neto -= iibbAqui; iibbAplicado = true; }
    if (chq.origIdx === IDX_CPSM_CHEQUE) { cpsmAqui = c.cpsm || 0; neto -= cpsmAqui; cpsmAplicado = true; }
    cum += neto;
    detalle.push({ fecha: chq.fecha, bruto: chq.monto, retencion: retencion, prestamo: prestamoAqui, iibb: iibbAqui, cpsm: cpsmAqui, neto: neto, acumulado: cum });
    if (chq.origIdx === IDX_IIBB_CHEQUE) { osdeInsertado = true; pushOsdeRow(); }
  });
  if (!osdeInsertado) pushOsdeRow();

  // Si el cheque 4 o 5 real todavía no cargó, IIBB/CPSM quedan sin poder
  // aplicarse a ningún cheque — antes esto los perdía en silencio (el
  // "Acumulado" de esta tabla quedaba más alto que el neto real de
  // calcularNetoLocal). Ahora se deja una fila "pendiente".
  if (!iibbAplicado && c.iibb > 0) {
    detalle.push({ fecha: "IIBB (pendiente — cheque " + (IDX_IIBB_CHEQUE+1) + " sin cargar)", bruto: null, retencion: null, prestamo: 0, iibb: 0, cpsm: 0, neto: null, acumulado: cum, pendiente: true });
  }
  if (!cpsmAplicado && c.cpsm > 0) {
    detalle.push({ fecha: "CPSM (pendiente — cheque " + (IDX_CPSM_CHEQUE+1) + " sin cargar)", bruto: null, retencion: null, prestamo: 0, iibb: 0, cpsm: 0, neto: null, acumulado: cum, pendiente: true });
  }

  // ultimaFecha (usada para saber si "todavía suma" o ya pasó) mira solo la
  // cronología real de cheques Colón — CEM va primero y OSDE queda intercalado
  // entre el 4to y 5to, ninguno de los dos es "la última fecha real".
  var ultimaFecha = null;
  for (var _u = detalle.length - 1; _u >= 0; _u--) {
    if (/^\d{2}\/\d{2}$/.test(detalle[_u].fecha) || detalle[_u].fecha.indexOf('IIBB (pendiente') === 0 || detalle[_u].fecha.indexOf('CPSM (pendiente') === 0) {
      ultimaFecha = detalle[_u].fecha; break;
    }
  }

  return { doc: doc, periodo: periodo, detalle: detalle, totalNetoMes: cum, pctAporte: pctAporteDesdeCorresponde, ultimaFecha: ultimaFecha };
}

// Sueldo Director: toma el detalle cheque por cheque y encuentra la fecha en
// la que el acumulado neto alcanza el monto objetivo (ej. $4.000.000).
function calcularSueldoDirector(periodo, doc, monto) {
  var base = calcularDetalleChequesProfesional(periodo, doc);
  if (!base) return null;
  monto = monto || SUELDO_DIRECTOR_MONTO;

  var fechaCompleta = null;
  var yaAlcanzo = false;
  base.detalle.forEach(function(d) {
    if (!yaAlcanzo && d.acumulado >= monto) { fechaCompleta = d.fecha; yaAlcanzo = true; }
  });

  var totalNetoMes = base.totalNetoMes;
  var alcanza = yaAlcanzo;
  var saldoFinal = totalNetoMes - monto;

  return {
    doc: doc, periodo: periodo, monto: monto,
    detalle: base.detalle, fechaCompleta: fechaCompleta, alcanza: alcanza,
    faltante: alcanza ? 0 : (monto - totalNetoMes),
    totalNetoMes: totalNetoMes, saldoFinal: saldoFinal, pctAporte: base.pctAporte
  };
}

// Abre/cierra el detalle de descuentos de un período en el Historial (ver
// renderHistorial) — colapsado por defecto para no abrumar con 3-5 líneas
// rojas sueltas cuando lo único que importa de un vistazo es el total.
function histToggleDesc(id) {
  var el = document.getElementById(id);
  if (!el) return;
  var abierto = el.classList.toggle('open');
  var arrow = document.getElementById(id + '_arrow');
  if (arrow) arrow.textContent = abierto ? '▾' : '▸';
}

function renderHistorial(doctor) {
  var pane = document.getElementById("pane-historial");
  if (!pane) return;

  // Períodos con datos locales disponibles
  var meses = PERIODOS_TODOS;
  var resultados = [];

  meses.forEach(function(pid) {
    var calc = calcularNetoLocal(pid, doctor, { cemFinDeMes: true });
    if (calc) resultados.push({ pid: pid, calc: calc });
  });

  if (resultados.length === 0) {
    pane.innerHTML = '<div class="hist-empty">📭 Sin historial individual disponible aún.</div>';
    return;
  }

  // ── Masthead ──────────────────────────────────────────────
  var html = '<div class="hist-newspaper">'
    + '<div class="hist-masthead">'
    + '<div class="hist-masthead-title">Honorarios · CEOT</div>'
    + '<div class="hist-masthead-sub">Registro histórico · ' + doctor.nombre + '</div>'
    + '</div>';

  // ── Mini gráfico de barras ────────────────────────────────
  if (resultados.length > 1) {
    var maxNeto = Math.max.apply(null, resultados.map(function(r){ return Math.max(1, r.calc.neto); }));
    html += '<div style="padding:11px 13px 4px;background:rgba(32,36,31,.06);border-bottom:1px solid rgba(32,36,31,.1)">';
    html += '<div style="font-size:0.55rem;font-weight:700;text-transform:uppercase;letter-spacing:.8px;color:rgba(32,36,31,.35);margin-bottom:7px">Neto por período</div>';
    html += '<div style="display:flex;gap:5px;align-items:flex-end;height:48px">';
    resultados.forEach(function(r) {
      var h = Math.max(4, Math.round(Math.max(0, r.calc.neto) / maxNeto * 44));
      var color = r.calc.pendiente ? 'rgba(32,36,31,.18)' : '#1f3a2e';
      var lbl = r.calc.label.split(' ')[0].substring(0,3).toUpperCase();
      html += '<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;height:100%;justify-content:flex-end">'
        + '<div style="width:100%;background:'+color+';height:'+h+'px;border-radius:3px 3px 0 0"></div>'
        + '<div style="font-size:0.52rem;color:rgba(32,36,31,.35)">'+lbl+'</div>'
        + '</div>';
    });
    html += '</div>';
    html += '<div style="display:flex;gap:12px;margin-top:7px;padding-bottom:3px">'
      + '<span style="font-size:0.52rem;color:rgba(32,36,31,.4)"><span style="display:inline-block;width:7px;height:7px;border-radius:2px;background:#1f3a2e;margin-right:4px;vertical-align:middle"></span>Confirmado</span>'
      + '<span style="font-size:0.52rem;color:rgba(32,36,31,.4)"><span style="display:inline-block;width:7px;height:7px;border-radius:2px;background:rgba(32,36,31,.18);margin-right:4px;vertical-align:middle"></span>Estimado</span>'
      + '</div></div>';
  }

  // ── Períodos ──────────────────────────────────────────────
  resultados.forEach(function(r) {
    var c = r.calc;
    var pendBadge = c.pendiente ? '<span class="hist-period-badge">estimado</span>' : '';

    // Descuentos reales (con monto) van todos juntos, colapsados, en un solo
    // renglón "Descuentos" — antes eran 3 a 5 líneas rojas sueltas (IIBB,
    // CPSM, Gastos A, Retención, Préstamo) que pesaban visualmente mucho más
    // de lo que representan en plata frente al bruto. Pedido de Marcelo,
    // 04/09/2026: "salía casi todo en rojo" mirando el historial de Bruni.
    var descLineas = [];
    var totalDesc = 0;
    descLineas.push('<div class="hist-dline"><span class="hist-dline-lbl">IIBB (3,5%)</span><span class="hist-dline-val neg">−' + fmt(c.iibb) + '</span></div>');
    totalDesc += c.iibb;
    if (c.esLab) {
      descLineas.push('<div class="hist-dline"><span class="hist-dline-lbl">CPSM (5%)</span><span class="hist-dline-val exento">EXENTO ✓</span></div>');
    } else {
      descLineas.push('<div class="hist-dline"><span class="hist-dline-lbl">CPSM (5%)</span><span class="hist-dline-val neg">−' + fmt(c.cpsm) + '</span></div>');
      totalDesc += c.cpsm;
    }
    if (c.ga) {
      descLineas.push('<div class="hist-dline"><span class="hist-dline-lbl">Gastos A</span><span class="hist-dline-val neg">−' + fmt(c.ga) + '</span></div>');
      totalDesc += c.ga;
    }
    var _prestLineas = prestamoLineas(c.prestamoCasa, c.prestamoCasaCuota, c.prestamoCasaTorre);
    _prestLineas.forEach(function(l) {
      if (l.monto <= 0) return;
      descLineas.push('<div class="hist-dline"><span class="hist-dline-lbl">' + l.txt + '</span><span class="hist-dline-val neg">−' + fmt(l.monto) + '</span></div>');
      totalDesc += l.monto;
    });
    if (c.aporteCeot > 0) {
      descLineas.push('<div class="hist-dline"><span class="hist-dline-lbl">Retención Ganancias (' + pctRetTxt(c.pctAporte) + ')</span><span class="hist-dline-val neg">−' + fmt(c.aporteCeot) + '</span></div>');
      totalDesc += c.aporteCeot;
      var retItems = retencionPorAcreditacion(c);
      if (retItems.length > 1) {
        retItems.forEach(function(it) {
          descLineas.push('<div class="hist-dline" style="padding-left:14px;font-size:.72rem;opacity:.7"><span class="hist-dline-lbl">· ' + it.label + '</span><span class="hist-dline-val neg">−' + fmt(it.retencion) + '</span></div>');
        });
      }
    }
    var histDescId = 'histDesc_' + r.pid + '_' + (doctor.user || doctor.apellido);
    var descBloqueHtml = '<div class="hist-dline hist-desc-toggle" onclick="histToggleDesc(\'' + histDescId + '\')">'
      +   '<span class="hist-dline-lbl"><span class="hist-desc-arrow" id="' + histDescId + '_arrow">▸</span> Descuentos</span>'
      +   '<span class="hist-dline-val neg">−' + fmt(totalDesc) + '</span>'
      + '</div>'
      + '<div class="hist-desc-detalle" id="' + histDescId + '">' + descLineas.join('') + '</div>';

    // Avisos "todavía no confirmado" (no son descuentos con monto real, no
    // suman a totalDesc) y créditos (CM, reintegro de préstamo) quedan
    // siempre visibles, fuera del acordeón — son buenas noticias o avisos
    // importantes, no ruido.
    var pendientesHtml = '';
    if (!c.ga) {
      pendientesHtml += '<div class="hist-dline"><span class="hist-dline-lbl">Gastos A</span><span class="hist-dline-val" style="color:rgba(32,36,31,.35)">pendiente</span></div>';
    }
    if (c.aporteCeot === 0 && APORTE_CEOT_DESDE.indexOf(r.pid) !== -1 && c.pctAporte === null) {
      pendientesHtml += '<div class="hist-dline"><span class="hist-dline-lbl">Retención Ganancias</span><span class="hist-dline-val" style="color:rgba(32,36,31,.35)">pendiente</span></div>';
    }

    var creditosHtml = '';
    _prestLineas.forEach(function(l) {
      if (l.monto >= 0) return;
      var lbl = /^Reintegro torre/.test(l.txt) ? l.txt : 'Préstamo Casa (reintegro ' + c.prestamoCasaCuota + ')';
      creditosHtml += '<div class="hist-dline"><span class="hist-dline-lbl">' + lbl + '</span><span class="hist-dline-val" style="color:#16a34a">+' + fmt(-l.monto) + '</span></div>';
    });
    if (c.cm > 0) {
      creditosHtml += '<div class="hist-dline"><span class="hist-dline-lbl">Centro Médico' + (c.cmAlFinal ? ' <span style="font-size:.68rem;opacity:.6">· liquid. ' + c.cmLiq + ' (' + c.cmFechaFin + ')</span>' : '') + '</span><span class="hist-dline-val cm">+' + fmt(c.cm) + '</span></div>';
    }

    var totalCeotVal = (liquidacionData.totalCeot && liquidacionData.totalCeot[r.pid] && liquidacionData.totalCeot[r.pid][doctor.apellido]) || null;
    var totalCeotHtml = totalCeotVal
      ? '<div class="hist-dline" style="margin-top:4px;border-top:1px dashed rgba(32,36,31,.15);padding-top:4px"><span class="hist-dline-lbl" style="color:rgba(32,36,31,.45)">Total liquidado CEOT</span><span class="hist-dline-val" style="color:rgba(32,36,31,.45)">' + fmt(totalCeotVal) + '</span></div>'
      : '';

    var pdfBtn = '<button class="btn-pdf-mini" onclick="actionFeedback(this); descargarComprobanteHistorial(\'' + r.pid + '\')" title="Descargar comprobante PDF">📄 PDF</button>';

    html += '<div class="hist-period-section">'
      + '<div class="hist-period-headline"><span>' + c.label.toUpperCase() + '</span>'
      + '<span style="display:flex;align-items:center;gap:6px;text-transform:none;letter-spacing:normal">' + pendBadge + pdfBtn + '</span></div>'
      + '<div class="hist-dline"><span class="hist-dline-lbl">Bruto</span><span class="hist-dline-val">' + fmt(c.bruto) + '</span></div>'
      + creditosHtml + descBloqueHtml + pendientesHtml
      + '<hr class="hist-rule">'
      + '<div class="hist-neto-line"><span>NETO</span><span>' + fmt(c.neto) + '</span></div>'
      + totalCeotHtml
      + '</div>';
  });

  // ── Acumulado (fondo invertido) ───────────────────────────
  if (resultados.length > 1) {
    var totBruto = resultados.reduce(function(s,r){ return s + r.calc.bruto; }, 0);
    var totNeto  = resultados.reduce(function(s,r){ return s + r.calc.neto; }, 0);
    var hayPend  = resultados.some(function(r){ return r.calc.pendiente; });
    html += '<div class="hist-total-section">'
      + '<div class="hist-total-headline">ACUMULADO — ' + resultados.length + ' PERÍODOS' + (hayPend ? ' · ESTIMADO' : '') + '</div>'
      + '<div class="hist-total-dline"><span>Bruto total</span><span>' + fmt(totBruto) + '</span></div>'
      + '<div class="hist-total-neto"><span>NETO TOTAL</span><span>' + fmt(totNeto) + '</span></div>'
      + '</div>';
  }

  html += '</div>';
  pane.innerHTML = html;
}

// ══════ MI PANEL ══════════════════════════════════════════════

// Mapeo de prefijos NUN → descripción de parte del cuerpo
const NUN_PARTES = {
  MS: 'Miembro superior', MI: 'Miembro inferior', CO: 'Columna',
  RO: 'Rodilla', CA: 'Cadera', HO: 'Hombro', PI: 'Pie',
  MA: 'Mano', TO: 'Tobillo', CO2: 'Codo', MU: 'Muñeca',
};
function nunParte(cod) {
  if (!cod) return 'Sin código';
  var p = cod.substring(0, 2).toUpperCase();
  return NUN_PARTES[p] || p;
}

function renderMiPanel(doctor) {
  // Antes vivía en su propia solapa (#pane-mipanel); ahora se muestra directo
  // en la home del portal, debajo de los tiles (contenedor #homeMiPanel).
  var pane = document.getElementById('homeMiPanel') || document.getElementById('pane-mipanel');
  if (!pane) return;

  var mesActual = tabMesActual();
  var fmt = function(n) { return '$' + Math.round(n).toLocaleString('es-AR'); };

  // ── 1. Honorarios desde datos locales (síncronos) ──────────
  // Extendido hasta Dic-2026 (13/08/2026, pedido de Marcelo) — Oct/Nov/Dic
  // sincronizan solos con el sheet (ver cargarLiquidacionRemota). Dic se
  // habilitó el 29/10/2026, cuando se cargó la pestaña Dic-2026.
  // Extendido hasta Jun-2027 (10/11/2026): los períodos de 2027 llevan el año
  // pegado ("enero2027" … "diciembre2027", ver registro de períodos en datos.js) para
  // no chocar con los de 2026, que siguen sin año.
  var PERIODOS_HON = [
    { label:'Abr', raw:null,           key:'abril' },
    { label:'May', raw:MAYO_RAW,       key:'mayo' },
    { label:'Jun', raw:JUNIO_RAW,      key:'junio', altKey: doctor.junioKey || null },
    { label:'Jul', raw:JULIO_RAW,      key:'julio' },
    { label:'Ago', raw:AGOSTO_RAW,     key:'agosto' },
    { label:'Sep', raw:SEPTIEMBRE_RAW, key:'septiembre' },
    { label:'Oct', raw:OCTUBRE_RAW,    key:'octubre' },
    { label:'Nov', raw:NOVIEMBRE_RAW,  key:'noviembre' },
    { label:'Dic', raw:DICIEMBRE_RAW,  key:'diciembre' },
    { label:'Ene 27', raw:ENERO2027_RAW, key:'enero2027' },
    { label:'Feb 27', raw:FEBRERO2027_RAW, key:'febrero2027' },
    { label:'Mar 27', raw:MARZO2027_RAW, key:'marzo2027' },
    { label:'Abr 27', raw:ABRIL2027_RAW, key:'abril2027' },
    { label:'May 27', raw:MAYO2027_RAW, key:'mayo2027' },
    { label:'Jun 27', raw:JUNIO2027_RAW, key:'junio2027' },
    { label:'Jul 27', raw:JULIO2027_RAW, key:'julio2027' },
    { label:'Ago 27', raw:AGOSTO2027_RAW, key:'agosto2027' },
    { label:'Sep 27', raw:SEPTIEMBRE2027_RAW, key:'septiembre2027' },
    { label:'Oct 27', raw:OCTUBRE2027_RAW, key:'octubre2027' },
    { label:'Nov 27', raw:NOVIEMBRE2027_RAW, key:'noviembre2027' },
    { label:'Dic 27', raw:DICIEMBRE2027_RAW, key:'diciembre2027' },
  ];
  var honorarios = PERIODOS_HON.map(function(p) {
    var val = 0;
    if (p.raw) {
      var searchKey = p.altKey || doctor.apellido;
      for (var i = 0; i < p.raw.length; i++) {
        if (p.raw[i].k === searchKey || p.raw[i].k === doctor.apellido) {
          val = p.raw[i].neto || p.raw[i].total || 0; break;
        }
      }
    }
    return { label: p.label, val: val, current: p.key === mesActual };
  });
  var maxHon    = Math.max(1, Math.max.apply(null, honorarios.map(function(h){ return h.val; })));
  var honActual = honorarios.find(function(h){ return h.current; }) || honorarios[honorarios.length-1];
  var honAcum   = honorarios.reduce(function(s,h){ return s + h.val; }, 0);
  var gastosTotal = GASTOS_A[mesActual] || 0;

  var barsHtml = honorarios.map(function(h) {
    var pct = Math.round((h.val / maxHon) * 54);
    return '<div class="mp-chart-col">'
      + '<div class="mp-chart-bar' + (h.current ? ' current' : '') + '" style="height:' + Math.max(4, pct) + 'px">'
      + (h.current ? '<span style="position:absolute;top:-18px;left:50%;transform:translateX(-50%);background:#1f3a2e; color:#fff;font-size:0.55rem;font-weight:700;padding:2px 5px;border-radius:3px;white-space:nowrap;">actual</span>' : '')
      + '</div>'
      + '<div class="mp-chart-month' + (h.current ? ' current' : '') + '">' + h.label + '</div>'
      + '</div>';
  }).join('');

  // ── 2. Render estático completo (sin esperar fetches) ──────
  var html = '<div class="mp-section-label">Mis datos</div>';

  html += '<div class="mp-card-dark">'
    + '<div class="mp-label-dark">Mis honorarios netos</div>'
    + '<div class="mp-chart-bars" style="position:relative;">' + barsHtml + '</div>'
    + '<div class="mp-totals">'
    + '<div><div style="font-size:0.6rem;color:rgba(32,36,31,.45);">Este mes</div>'
    + '<div style="font-size:1.3rem;font-weight:800;">' + (honActual.val ? fmt(honActual.val) : '<span style="font-weight:600;color:rgba(32,36,31,.4)">Sin datos aún</span>') + '</div></div>'
    + '<div style="text-align:right;"><div style="font-size:0.6rem;color:rgba(32,36,31,.45);">Acumulado</div>'
    + '<div style="font-size:1.05rem;font-weight:700;color:#1f3a2e;">' + (honAcum ? fmt(honAcum) : '<span style="font-weight:600;color:rgba(32,36,31,.4);font-size:0.7rem">Sin datos aún</span>') + '</div></div>'
    + '</div></div>';

  // (Los "Accesos rápidos" — Órdenes CX, CX programadas, Historial CX,
  //  Documentación — se movieron a los tiles de la home, junto a Historial /
  //  Estadísticas / Convenios, todos con el mismo formato visual.)

  html += '<div class="mp-section-label">Institucional</div>';

  html += '<div class="mp-card" style="margin-bottom:7px;">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:7px;">'
    + '<div class="mp-label" style="margin:0;">Gastos del mes</div>'
    + '<div style="font-size:0.63rem;color:rgba(32,36,31,.35);">' + (new Date().toLocaleString('es-AR',{month:'long',year:'numeric'})) + '</div>'
    + '</div>'
    + '<div id="mp-gastos-porcabeza" style="font-size:1.1rem;font-weight:800;color:#20241f;">' + (gastosTotal ? fmt(gastosTotal / DOCTORES.length) + ' por profesional' : 'Actualizá para ver') + '</div>'
    + (gastosTotal ? '<div id="mp-gastos-total" class="mp-sub">Total ' + fmt(gastosTotal) + ' / ' + DOCTORES.length + '</div>' : '')
    + '</div>';

  // Cajas con skeleton mientras carga
  html += '<div class="mp-grid2">'
    + '<div class="mp-card" style="margin-bottom:0;">'
    + '<div class="mp-label">Casa 2067</div>'
    + '<div id="mp-saldo-2067" style="font-size:1.1rem;font-weight:800;color:rgba(32,36,31,.35);">...</div>'
    + '<div class="mp-sub">Saldo actual</div>'
    + '</div>'
    + '<div class="mp-card" style="margin-bottom:0;">'
    + '<div class="mp-label">Caja Gerling</div>'
    + '<div id="mp-saldo-gerling" style="font-size:1.1rem;font-weight:800;color:rgba(32,36,31,.35);">...</div>'
    + '<div class="mp-sub">Saldo actual</div>'
    + '</div>'
    + '</div>';

  // Fondo CEOT — Ayudantía cruzada: saldo disponible, sin desglose por
  // profesional/práctica (ese detalle queda solo en el panel admin).
  html += '<div class="mp-card" style="margin-top:7px;">'
    + '<div class="mp-label">Fondo CEOT — Ayudantía cruzada</div>'
    + '<div id="mp-fondo-ceot" style="font-size:1.1rem;font-weight:800;color:rgba(32,36,31,.35);">...</div>'
    + '<div class="mp-sub">Saldo actual</div>'
    + '</div>';

  pane.innerHTML = html;

  // ── 3. Fetch con timeout ────────────────────────────────────
  function fetchT(url, ms) {
    var ctrl = new AbortController();
    var t = setTimeout(function(){ ctrl.abort(); }, ms);
    return fetch(url, { signal: ctrl.signal }).finally(function(){ clearTimeout(t); });
  }

  // Casa 2067 — desde el traspaso al panel (22/12/2026) sale del libro de
  // Gastos Casa; antes, leído en vivo de la planilla (gc2067Saldo, js/gastos-casa.js):
  // toma la fila "Total" (columna G) de la pestaña "Gastos CASA 14 de julio
  // 2067", que Marcelo actualiza a mano.
  // NO se recalcula del libro local (gcCalcular) — ese libro puede no tener
  // todavía los movimientos más nuevos que sí están en la planilla real, y
  // daba un número viejo. El endpoint CAJAS_ENDPOINT quedó descartado para
  // este dato (devolvía "casa2067":"CEM", texto en vez de número).
  var el2067 = document.getElementById('mp-saldo-2067');
  if (el2067 && typeof gc2067Saldo === 'function') {
    gc2067Saldo(function(saldo, err) {
      var elLive = document.getElementById('mp-saldo-2067');
      if (!elLive) return;
      if (saldo == null) {
        elLive.innerHTML = '<span style="font-size:0.72rem;color:rgba(32,36,31,.35);">Sin conexión</span>';
        return;
      }
      elLive.textContent = fmt(saldo);
      elLive.style.color = saldo >= 0 ? '#16a34a' : '#dc2626';
    });
  }

  // Fondo CEOT — Ayudantía cruzada: saldo (ingresado − extracciones,
  // ceotAyudCruzadaSaldo en js/importar-liquidacion.js), sin detalle. Hasta el
  // 22/12/2026 se mostraba lo ingresado; Marcelo pidió que baje al retirar.
  var elFondoCeot = document.getElementById('mp-fondo-ceot');
  if (elFondoCeot && typeof ceotAyudCruzadaCargar === 'function') {
    var repintarFondoCeot = function() {
      var elLive = document.getElementById('mp-fondo-ceot');
      if (!elLive) return;
      elLive.textContent = fmt(ceotAyudCruzadaSaldo());
      elLive.style.color = '#1c78b0';
    };
    ceotAyudCruzadaCargar(repintarFondoCeot);
  }

  // Caja Gerling
  fetchT(authURL(CAJAS_ENDPOINT), 30000)
    .then(function(r){ return r.json(); })
    .then(function(d) {
      if (d.status !== 'ok') { console.warn('Cajas error:', d); marcarEndpointStatus("cajas", false, "respuesta sin status ok"); return; }
      var elGerling = document.getElementById('mp-saldo-gerling');
      if (elGerling) {
        elGerling.textContent = fmt(d.gerling);
        elGerling.style.color = d.gerling >= 0 ? '#16a34a' : '#dc2626';
      }
      marcarEndpointStatus("cajas", true);
    })
    .catch(function(e) {
      console.warn('Cajas fetch error:', e.message);
      marcarEndpointStatus("cajas", false, e.message);
      var elG = document.getElementById('mp-saldo-gerling');
      if (elG) elG.innerHTML = '<span style="font-size:0.72rem;color:rgba(32,36,31,.35);">Sin conexión</span>';
    });

}

// ══════ NOTIFICACIONES ════════════════════════════════════════

function mostrarNotificaciones(doctor) {
  var banner = document.getElementById('notifBanner');
  if (!banner) return;
  var hoy = new Date(); hoy.setHours(0,0,0,0);
  var anio = hoy.getFullYear();
  var msgs = [];

  var periodos = [
    { label:'Mayo',      raw:MAYO_RAW,       fechas:MAYO_FECHAS,       key:doctor.apellido },
    { label:'Junio',     raw:JUNIO_RAW,      fechas:JUNIO_FECHAS,      key:doctor.junioKey||doctor.apellido },
    { label:'Julio',     raw:JULIO_RAW,      fechas:JULIO_FECHAS,      key:doctor.apellido },
    { label:'Agosto',    raw:AGOSTO_RAW,     fechas:AGOSTO_FECHAS,     key:doctor.apellido },
    { label:'Sep',       raw:SEPTIEMBRE_RAW, fechas:SEPTIEMBRE_FECHAS, key:doctor.apellido },
    { label:'Oct',       raw:OCTUBRE_RAW,    fechas:OCTUBRE_FECHAS,    key:doctor.apellido },
    { label:'Nov',       raw:NOVIEMBRE_RAW,  fechas:NOVIEMBRE_FECHAS,  key:doctor.apellido },
    { label:'Dic',       raw:DICIEMBRE_RAW,  fechas:DICIEMBRE_FECHAS,  key:doctor.apellido },
    { label:'Ene 27', raw:ENERO2027_RAW, fechas:ENERO2027_FECHAS, key:doctor.apellido },
    { label:'Feb 27', raw:FEBRERO2027_RAW, fechas:FEBRERO2027_FECHAS, key:doctor.apellido },
    { label:'Mar 27', raw:MARZO2027_RAW, fechas:MARZO2027_FECHAS, key:doctor.apellido },
    { label:'Abr 27', raw:ABRIL2027_RAW, fechas:ABRIL2027_FECHAS, key:doctor.apellido },
    { label:'May 27', raw:MAYO2027_RAW, fechas:MAYO2027_FECHAS, key:doctor.apellido },
    { label:'Jun 27', raw:JUNIO2027_RAW, fechas:JUNIO2027_FECHAS, key:doctor.apellido },
    { label:'Jul 27', raw:JULIO2027_RAW, fechas:JULIO2027_FECHAS, key:doctor.apellido },
    { label:'Ago 27', raw:AGOSTO2027_RAW, fechas:AGOSTO2027_FECHAS, key:doctor.apellido },
    { label:'Sep 27', raw:SEPTIEMBRE2027_RAW, fechas:SEPTIEMBRE2027_FECHAS, key:doctor.apellido },
    { label:'Oct 27', raw:OCTUBRE2027_RAW, fechas:OCTUBRE2027_FECHAS, key:doctor.apellido },
    { label:'Nov 27', raw:NOVIEMBRE2027_RAW, fechas:NOVIEMBRE2027_FECHAS, key:doctor.apellido },
    { label:'Dic 27', raw:DICIEMBRE2027_RAW, fechas:DICIEMBRE2027_FECHAS, key:doctor.apellido },
  ];

  periodos.forEach(function(p) {
    if (!p.raw.length || !p.fechas.length) return;
    var row = null;
    for (var i = 0; i < p.raw.length; i++) { if (p.raw[i].k === p.key) { row = p.raw[i]; break; } }
    if (!row) return;
    p.fechas.forEach(function(fecha, idx) {
      if (!fecha || fecha === '—') return;
      var parts = fecha.split('/');
      if (parts.length < 2) return;
      var cheqDate = new Date(anio, parseInt(parts[1])-1, parseInt(parts[0]));
      // La fecha viene sin año: mismo ajuste que chequeAcreditado (un cheque de
      // enero mirado en diciembre es del año siguiente, y al revés).
      if (cheqDate - hoy > 183 * 86400000) cheqDate = new Date(anio - 1, parseInt(parts[1])-1, parseInt(parts[0]));
      else if (hoy - cheqDate > 183 * 86400000) cheqDate = new Date(anio + 1, parseInt(parts[1])-1, parseInt(parts[0]));
      cheqDate.setHours(0,0,0,0);
      var acred = new Date(cheqDate); acred.setDate(acred.getDate() + 2);
      var diff = Math.round((acred - hoy) / 86400000);
      if (diff >= 0 && diff <= 3) {
        var cuando = diff === 0 ? 'hoy' : diff === 1 ? 'mañana' : 'en ' + diff + ' días';
        var monto = row['f'+(idx+1)];
        msgs.push('💰 Cheque ' + (idx+1) + ' <strong>' + p.label + '</strong> (' + fecha + ') acredita <strong>' + cuando + '</strong>' + (monto ? ' · ' + fmt(monto) : ''));
      }
    });
  });

  if (msgs.length) {
    banner.innerHTML = '📅 <strong>Próximas acreditaciones:</strong><br>' + msgs.join('<br>');
    banner.style.display = 'block';
  } else {
    banner.style.display = 'none';
  }
}

// ══════ AVISO "TRANSFERENCIA REALIZADA" (banner en Home) ═════
// Tildar "ya transferido" en el admin (Sueldo Director / Resto de
// profesionales) solo cambiaba el chip dentro del detalle del mes — si el
// profesional no entraba ahí, no se enteraba. Este banner aparece en la
// pantalla de inicio del portal la primera vez que entra después de que
// Marcelo tilde el check del mes actual, y no vuelve a aparecer una vez
// cerrado (se guarda localmente en el dispositivo del profesional, no hace
// falta sync — cada profesional entra desde el suyo).
var AVISO_TRANSF_VISTOS_KEY = "ceot_aviso_transf_visto";

function avisoTransfVistosCargar() {
  try {
    var raw = localStorage.getItem(AVISO_TRANSF_VISTOS_KEY);
    return raw ? (JSON.parse(raw) || []) : [];
  } catch (e) { return []; }
}

function avisoTransfMarcarVisto(key) {
  var vistos = avisoTransfVistosCargar();
  if (vistos.indexOf(key) !== -1) return;
  vistos.push(key);
  if (vistos.length > 30) vistos = vistos.slice(-30); // no crece para siempre
  try { localStorage.setItem(AVISO_TRANSF_VISTOS_KEY, JSON.stringify(vistos)); } catch (e) {}
}

// Se llama al loguearse y cada vez que llega una novedad de sync (ver
// avisoTransferidoRerender, index.html) — solo mira el mes actual, no
// arrastra avisos de meses viejos aunque sigan "hechos".
function avisoTransfChequear(doctor) {
  var banner = document.getElementById('avisoTransfBanner');
  if (!banner || !doctor) return;
  var periodo = (typeof tabMesActual === "function") ? tabMesActual() : null;
  if (!periodo) { banner.style.display = 'none'; return; }

  var esDirector = (typeof SUELDO_DIRECTOR_LISTA !== "undefined") && SUELDO_DIRECTOR_LISTA.indexOf(doctor.apellido) !== -1;
  var hecho = esDirector ? sueldoDirectorEstaHecho(periodo, doctor.apellido) : restoProfEstaHecho(periodo, doctor.apellido);
  if (!hecho) { banner.style.display = 'none'; return; }

  var avisoKey = "gral|" + periodo + "|" + doctor.apellido;
  if (avisoTransfVistosCargar().indexOf(avisoKey) !== -1) { banner.style.display = 'none'; return; }

  var monto = null;
  if (esDirector && typeof calcularSueldoDirector === "function") {
    var sd = calcularSueldoDirector(periodo, doctor, SUELDO_DIRECTOR_MONTO);
    monto = sd ? sd.monto : null;
  } else if (typeof calcularDetalleChequesProfesional === "function") {
    // Con el CEM a fin de mes, igual que Transferencias (transfDetalleCheques).
    var base = typeof transfDetalleCheques === "function" ? transfDetalleCheques(periodo, doctor) : calcularDetalleChequesProfesional(periodo, doctor);
    monto = base ? base.totalNetoMes : null;
  }

  var mesLabel = periodoNombre(periodo);
  var sub = document.getElementById('avisoTransfSub');
  if (sub) sub.textContent = mesLabel + (monto != null ? ' · ' + fmt(monto) : '');
  banner.dataset.avisoKey = avisoKey;
  banner.style.display = 'flex';
}

function avisoTransfCerrar() {
  var banner = document.getElementById('avisoTransfBanner');
  if (!banner) return;
  if (banner.dataset.avisoKey) avisoTransfMarcarVisto(banner.dataset.avisoKey);
  banner.style.display = 'none';
}

