// ══════ FONDO IIBB ═══════════════════════════════════════════════
// Pedido de Marcelo, 21/12/2026: llevar el registro del IIBB que se retiene en
// cada liquidación. Se retiene el 3,5% de lo facturado (Colón + OSDE) a cada
// profesional todos los meses desde enero; ese dinero queda en la cuenta del
// home y algunos meses hay que pagar IIBB y otros no.
//
// Vista "Fondo IIBB" dentro de Liquidación (al lado de "Del mes" y "Acumulado"):
//   · Descontado: automático, 3,5% de c.bruto (Colón + OSDE) de calcularNetoLocal.
//     No usa c.iibb a propósito: en feb/mar/abr el panel tiene cargado el IIBB
//     real pagado (o 0) para el neto, pero lo que se retuvo fue el 3,5% parejo.
//   · Pagos: se cargan subiendo el PDF que manda el estudio (se lee monto,
//     período y fecha; todo editable) o a mano. Cada pago se reparte entre los
//     profesionales en proporción a lo descontado en el período que paga.
//   · Meses sin pago: se marcan "No se pagó" (queda todo en el fondo).
//   · Saldo en el banco: se carga a mano y se compara con el saldo calculado.
// Estado en localStorage[FIIBB_KEY], sincronizado entre PCs (syncPush/syncPull).

var FIIBB_KEY = "ceot_fondo_iibb";
var FIIBB_PCT = 0.035;
// Montos sin centavos en pantalla; fecha ISO → dd/mm/aaaa.
function fm(n) { return fmt(Math.round(n || 0)); }
function fiibbFecha(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); return m ? m[3] + "/" + m[2] + "/" + m[1] : (iso || ""); }
var _fiibbPulled = false;
var _fiibbPdf = null;   // { archivo, candidatos: [{monto, linea}], periodo, fecha }

function fiibbCargar() {
  if (!_fiibbPulled && typeof syncPull === "function") {
    _fiibbPulled = true;
    syncPull(FIIBB_KEY, function() {
      if (document.getElementById("fiibb-root")) renderFondoIibb();
    });
  }
  var o = null;
  try { o = JSON.parse(localStorage.getItem(FIIBB_KEY) || "null"); } catch (e) { o = null; }
  o = (o && typeof o === "object") ? o : {};
  if (!Array.isArray(o.pagos)) o.pagos = [];
  if (!o.noPago || typeof o.noPago !== "object") o.noPago = {};
  return o;
}
function fiibbGuardar(o) {
  try { localStorage.setItem(FIIBB_KEY, JSON.stringify(o)); } catch (e) {}
  if (typeof syncPush === "function") syncPush(FIIBB_KEY);
}

// "1.234.567,89" / "1234567.89" / "$ 1.234.567" → número (o null).
function fiibbNum(s) {
  if (typeof gpNum === "function") return gpNum(s);
  s = String(s == null ? "" : s).replace(/[^\d.,-]/g, "");
  if (!s) return null;
  if (s.indexOf(",") !== -1) s = s.replace(/\./g, "").replace(",", ".");
  else if ((s.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(s)) s = s.replace(/\./g, "");
  var n = Number(s);
  return isFinite(n) ? n : null;
}

// Meses con liquidación, de enero hasta el mes en curso.
function fiibbMeses() {
  var hasta = PERIODOS_TODOS.indexOf(tabMesActual());
  return PERIODOS_TODOS.slice(0, hasta + 1).filter(function(p) {
    return DOCTORES.some(function(d) { var c = calcularNetoLocal(p, d); return c && c.bruto > 0; });
  });
}

// Lo retenido de IIBB en un período, por profesional.
function fiibbDescontado(p) {
  var porAp = {}, fac = {}, total = 0;
  DOCTORES.forEach(function(d) {
    var c = calcularNetoLocal(p, d);
    if (!c || !(c.bruto > 0)) return;
    var v = Math.round(c.bruto * FIIBB_PCT);
    porAp[d.apellido] = v; fac[d.apellido] = c.bruto; total += v;
  });
  return { porAp: porAp, fac: fac, total: total };
}

// Reparte `monto` en proporción a `pesos` ({ap: n}); la suma da exacto.
function fiibbRepartir(monto, pesos) {
  var aps = Object.keys(pesos).filter(function(a) { return pesos[a] > 0; });
  var tot = aps.reduce(function(s, a) { return s + pesos[a]; }, 0);
  var out = {};
  if (!tot) return out;
  var cents = Math.round(monto * 100), asignado = 0;
  var partes = aps.map(function(a) {
    var exacto = cents * pesos[a] / tot, base = Math.floor(exacto);
    asignado += base;
    return { a: a, base: base, resto: exacto - base };
  });
  partes.sort(function(x, y) { return y.resto - x.resto; });
  for (var i = 0; i < cents - asignado; i++) partes[i % partes.length].base++;
  partes.forEach(function(x) { out[x.a] = x.base / 100; });
  return out;
}

// Cómo se reparte un pago: según lo descontado en su período; si ese período
// no tiene liquidación, según lo descontado en todo el año.
function fiibbRepartoPago(periodo, monto, cache) {
  var d = cache && cache[periodo] ? cache[periodo] : fiibbDescontado(periodo);
  if (d.total > 0) return { porAp: fiibbRepartir(monto, d.porAp), base: periodo };
  var acum = {};
  fiibbMeses().forEach(function(p) {
    var x = cache && cache[p] ? cache[p] : fiibbDescontado(p);
    Object.keys(x.porAp).forEach(function(a) { acum[a] = (acum[a] || 0) + x.porAp[a]; });
  });
  return { porAp: fiibbRepartir(monto, acum), base: null };
}

function fiibbCalc() {
  var st = fiibbCargar(), meses = fiibbMeses(), cache = {};
  meses.forEach(function(p) { cache[p] = fiibbDescontado(p); });
  var porAp = {}, T = { desc: 0, pag: 0, fac: 0 };
  function ap(a) { return porAp[a] = porAp[a] || { desc: 0, pag: 0, fac: 0 }; }
  meses.forEach(function(p) {
    var d = cache[p];
    Object.keys(d.porAp).forEach(function(a) { ap(a).desc += d.porAp[a]; ap(a).fac += d.fac[a]; });
    T.desc += d.total;
    Object.keys(d.fac).forEach(function(a) { T.fac += d.fac[a]; });
  });
  var pagosPorMes = {};
  var pagos = st.pagos.map(function(pg) {
    var r = fiibbRepartoPago(pg.periodo, pg.monto, cache);
    Object.keys(r.porAp).forEach(function(a) { ap(a).pag += r.porAp[a]; });
    T.pag += pg.monto;
    (pagosPorMes[pg.periodo] = pagosPorMes[pg.periodo] || []).push(pg);
    return { pago: pg, reparto: r.porAp, base: r.base };
  });
  var saldo = 0;
  var filas = meses.map(function(p) {
    var pg = pagosPorMes[p] || [];
    var pagado = pg.reduce(function(s, x) { return s + x.monto; }, 0);
    saldo += cache[p].total - pagado;
    return { p: p, desc: cache[p].total, pagos: pg, pagado: pagado, noPago: !!st.noPago[p], saldo: saldo };
  });
  // Pagos de un período sin liquidación (no aparecen como fila del mes a mes).
  var sueltos = st.pagos.filter(function(pg) { return meses.indexOf(pg.periodo) === -1; });
  return { st: st, meses: meses, cache: cache, filas: filas, porAp: porAp, T: T, pagos: pagos, sueltos: sueltos };
}

function fiibbEstadoHtml(f) {
  if (f.pagos.length) return '<span style="color:#1a7a50;font-weight:700">Pagado</span>';
  if (f.noPago) return '<span style="color:rgba(32,36,31,.55);font-weight:600">No se pagó</span>';
  return '<span style="color:#b7791f;font-weight:600">Sin cargar</span>';
}

function renderFondoIibb() {
  if (typeof cerrarAdmSidenav === "function") cerrarAdmSidenav();
  if (typeof admDesactivarSidebar === "function") admDesactivarSidebar();
  admSubtabs("liquidaciones", "fondoiibb");
  PERIODOS_TODOS.forEach(function(p) {
    var t = document.getElementById("adm-tab-" + p);
    if (t) t.className = "adm-tab";
  });
  var cont = document.getElementById("adm-content");
  if (!cont) return;
  var k = fiibbCalc(), T = k.T, st = k.st;
  var saldoCalc = T.desc - T.pag;
  var inp = "padding:6px 8px;border:1px solid rgba(32,36,31,.2);border-radius:6px;font-size:.85rem;font-family:inherit";
  var mesActual = tabMesActual();

  // ── Resumen ──
  var banco = st.banco && st.banco.monto != null ? st.banco : null;
  var dif = banco ? banco.monto - saldoCalc : null;
  function caja(lbl, val, sub, color) {
    return '<div style="flex:1;min-width:170px;background:rgba(32,36,31,.035);border:1px solid rgba(32,36,31,.1);border-radius:10px;padding:12px 14px">'
      + '<div style="font-size:.68rem;text-transform:uppercase;letter-spacing:.5px;color:rgba(32,36,31,.5);font-weight:700">' + lbl + '</div>'
      + '<div style="font-size:1.25rem;font-weight:800;margin-top:4px;color:' + (color || '#20241f') + '">' + val + '</div>'
      + (sub ? '<div style="font-size:.7rem;color:rgba(32,36,31,.5);margin-top:2px">' + sub + '</div>' : '')
      + '</div>';
  }
  var desde = k.meses.length ? periodoNombre(k.meses[0]) : "—", hasta = k.meses.length ? periodoNombre(k.meses[k.meses.length - 1]) : "—";
  var html = '<div id="fiibb-root">'
    + '<div class="adm-sec-title" style="margin-top:4px">Fondo IIBB</div>'
    + '<div style="font-size:.74rem;color:rgba(32,36,31,.55);margin:-2px 2px 12px">Se retiene el 3,5% de lo facturado (Colón + OSDE) en cada liquidación. Cada pago de IIBB se reparte entre los profesionales en proporción a lo que se les descontó en el mes que se paga.</div>'
    + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px">'
    +   caja("Descontado", fm(T.desc), desde + " → " + hasta)
    +   caja("Pagado", fm(T.pag), st.pagos.length + " pago" + (st.pagos.length === 1 ? "" : "s") + " cargado" + (st.pagos.length === 1 ? "" : "s"))
    +   caja("Saldo del fondo", fm(saldoCalc), "descontado − pagado", "#1f3a2e")
    +   caja("Saldo en el banco", banco ? fm(banco.monto) : "sin cargar",
          banco ? ("al " + escAttr(fiibbFecha(banco.fecha)) + (Math.abs(dif) < 1 ? " · coincide ✓" : " · diferencia " + (dif > 0 ? "+" : "−") + fm(Math.abs(dif)))) : "cargalo abajo para controlar",
          banco ? (Math.abs(dif) < 1 ? "#1a7a50" : "#b13a2c") : "rgba(32,36,31,.35)")
    + '</div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:18px;font-size:.78rem;color:rgba(32,36,31,.6)">'
    +   'Saldo real de la cuenta del home:'
    +   '<input type="text" inputmode="decimal" id="fiibb-banco-monto" placeholder="Monto" value="' + (banco ? escAttr(String(banco.monto).replace(".", ",")) : "") + '" style="' + inp + ';width:140px;text-align:right">'
    +   '<input type="date" id="fiibb-banco-fecha" value="' + escAttr(banco ? banco.fecha : new Date().toISOString().slice(0, 10)) + '" style="' + inp + '">'
    +   '<button class="cpsm-calc-btn" onclick="fiibbGuardarBanco()">Guardar</button>'
    +   (banco && Math.abs(dif) >= 1 ? '<span style="color:#b13a2c">' + (dif < 0 ? 'Hay menos en el banco de lo que da la cuenta: puede faltar cargar un pago.' : 'Hay más en el banco de lo que da la cuenta: puede haber un pago cargado de más o un mes marcado como pagado que no se pagó.') + '</span>' : '')
    + '</div>';

  // ── Cargar pago ──
  var perDef = (_fiibbPdf && _fiibbPdf.periodo) || periodoAnterior(mesActual) || mesActual;
  var listaPer = k.meses.slice();
  if (perDef && listaPer.indexOf(perDef) === -1) listaPer.push(perDef);
  listaPer.sort(function(a, b) { return PERIODOS_TODOS.indexOf(a) - PERIODOS_TODOS.indexOf(b); });
  var optsPer = listaPer.slice().reverse().map(function(p) { return '<option value="' + p + '">' + periodoNombre(p) + '</option>'; }).join("");
  var chips = "";
  if (_fiibbPdf && _fiibbPdf.candidatos.length) {
    chips = '<div style="margin-top:8px;font-size:.72rem;color:rgba(32,36,31,.55)">Importes que encontré en <b>' + escAttr(_fiibbPdf.archivo) + '</b> (tocá uno para usarlo):</div>'
      + '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">'
      + _fiibbPdf.candidatos.slice(0, 10).map(function(c, i) {
          return '<span onclick="fiibbUsarMonto(' + c.monto + ')" title="' + escAttr(c.linea) + '" style="cursor:pointer;font-size:.74rem;padding:4px 10px;border-radius:14px;border:1px solid ' + (i === 0 ? '#1f3a2e;background:rgba(31,58,46,.1);font-weight:700' : 'rgba(32,36,31,.2);background:#fff') + '">'
            + fm(c.monto) + ' <span style="color:rgba(32,36,31,.45);font-weight:400">· ' + escAttr(c.linea.length > 40 ? c.linea.slice(0, 40) + "…" : c.linea) + '</span></span>';
        }).join("")
      + '</div>';
  } else if (_fiibbPdf) {
    chips = '<div style="margin-top:8px;font-size:.74rem;color:#b13a2c">No encontré importes en ' + escAttr(_fiibbPdf.archivo) + '. Cargá el monto a mano.</div>';
  }
  html += '<div class="adm-sec-title">Cargar pago de IIBB</div>'
    + '<div style="background:rgba(32,36,31,.03);border:1px solid rgba(32,36,31,.1);border-radius:10px;padding:12px 14px;margin-bottom:18px">'
    +   '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">'
    +     '<button class="cpsm-calc-btn" onclick="document.getElementById(\'fiibb-pdf\').click()">📄 Subir PDF del estudio</button>'
    +     '<input type="file" id="fiibb-pdf" accept="application/pdf" style="display:none" onchange="fiibbPdfImportar(this.files[0]);this.value=\'\'">'
    +     '<label style="font-size:.74rem;color:rgba(32,36,31,.6)">Mes que paga <select id="fiibb-per" onchange="fiibbPreview()" style="' + inp + '">' + optsPer + '</select></label>'
    +     '<label style="font-size:.74rem;color:rgba(32,36,31,.6)">Fecha de pago <input type="date" id="fiibb-fecha" value="' + escAttr((_fiibbPdf && _fiibbPdf.fecha) || new Date().toISOString().slice(0, 10)) + '" style="' + inp + '"></label>'
    +     '<input type="text" inputmode="decimal" id="fiibb-monto" placeholder="Monto pagado" oninput="fiibbPreview()" value="' + (_fiibbPdf && _fiibbPdf.candidatos.length ? escAttr(_fiibbPdf.candidatos[0].monto.toFixed(2).replace(".", ",")) : "") + '" style="' + inp + ';width:150px;text-align:right">'
    +     '<input type="text" id="fiibb-nota" placeholder="Nota (opcional)" value="' + (_fiibbPdf ? escAttr(_fiibbPdf.archivo) : "") + '" style="' + inp + ';flex:1;min-width:160px">'
    +     '<button class="cpsm-calc-btn" style="background:#1f3a2e;color:#fff" onclick="fiibbRegistrarPago()">Registrar pago</button>'
    +   '</div>'
    +   chips
    +   '<div id="fiibb-status" style="margin-top:6px;font-size:.8rem;color:rgba(32,36,31,.55)"></div>'
    +   '<div id="fiibb-preview"></div>'
    + '</div>';

  // ── Mes a mes ──
  var filasMes = k.filas.slice().reverse().map(function(f) {
    var pagosTxt = f.pagos.map(function(pg) {
      return '<div style="white-space:nowrap">' + fm(pg.monto) + ' <span style="font-size:.68rem;color:rgba(32,36,31,.45)">' + escAttr(fiibbFecha(pg.fecha)) + '</span>'
        + ' <a href="javascript:void(0)" onclick="fiibbEliminarPago(\'' + escAttr(pg.id) + '\')" style="font-size:.68rem;color:#b13a2c">eliminar</a></div>';
    }).join("");
    var accion = f.pagos.length ? '' : '<a href="javascript:void(0)" onclick="fiibbToggleNoPago(\'' + f.p + '\')" style="font-size:.7rem;color:rgba(32,36,31,.55)">' + (f.noPago ? 'desmarcar' : 'marcar "no se pagó"') + '</a>';
    return '<tr><td style="text-align:left;font-weight:600">' + periodoNombre(f.p) + (f.p === mesActual ? ' <span style="font-size:.66rem;color:#b7791f">(en curso)</span>' : '') + '</td>'
      + '<td>' + fm(f.desc) + '</td>'
      + '<td>' + (pagosTxt || '<span style="color:rgba(32,36,31,.25)">—</span>') + '</td>'
      + '<td>' + fiibbEstadoHtml(f) + '</td>'
      + '<td style="font-weight:700">' + fm(f.saldo) + '</td>'
      + '<td>' + accion + '</td></tr>';
  }).join("");
  html += '<div class="adm-sec-title">Mes a mes</div>'
    + '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th style="text-align:left">Mes</th><th>Descontado (3,5%)</th><th>Pagado</th><th>Estado</th><th>Saldo del fondo</th><th></th></tr></thead><tbody>'
    + (filasMes || '<tr><td colspan="6" style="color:rgba(32,36,31,.4)">Sin liquidaciones cargadas.</td></tr>')
    + '</tbody></table></div>';
  if (k.sueltos.length) {
    html += '<div style="font-size:.72rem;color:#b13a2c;margin-top:6px">Hay ' + k.sueltos.length + ' pago(s) de meses sin liquidación (se repartieron según lo descontado en todo el año): '
      + k.sueltos.map(function(pg) { return escAttr(periodoNombre(pg.periodo)) + ' ' + fm(pg.monto) + ' <a href="javascript:void(0)" onclick="fiibbEliminarPago(\'' + escAttr(pg.id) + '\')" style="color:#b13a2c">eliminar</a>'; }).join(" · ")
      + '</div>';
  }

  // ── Por profesional ──
  var aps = Object.keys(k.porAp).sort(function(a, b) { return (k.porAp[b].desc - k.porAp[b].pag) - (k.porAp[a].desc - k.porAp[a].pag); });
  var nombre = function(a) { var d = DOCTORES.filter(function(x) { return x.apellido === a; })[0]; return d ? d.nombre : a; };
  var filasAp = aps.map(function(a) {
    var x = k.porAp[a], s = x.desc - x.pag;
    return '<tr><td style="text-align:left;font-weight:600">' + escAttr(nombre(a)) + '</td>'
      + '<td>' + fm(x.fac) + '</td>'
      + '<td>' + fm(x.desc) + '</td>'
      + '<td>' + (x.pag ? '− ' + fm((x.pag)) : '—') + '</td>'
      + '<td style="font-weight:700;color:#1f3a2e">' + fm((s)) + '</td>'
      + '<td>' + (saldoCalc ? (s / saldoCalc * 100).toFixed(1).replace(".", ",") + '%' : '—') + '</td></tr>';
  }).join("");
  window._fiibbTexto = ["Profesional\tFacturación\tDescontado\tPagado\tSaldo"].concat(aps.map(function(a) {
    var x = k.porAp[a];
    return nombre(a) + '\t' + numParaPegar(x.fac) + '\t' + numParaPegar(x.desc) + '\t' + numParaPegar(x.pag) + '\t' + numParaPegar(x.desc - x.pag);
  })).join("\n");
  html += '<div style="display:flex;align-items:center;justify-content:space-between;margin-top:20px">'
    +   '<div class="adm-sec-title" style="margin:0">Fondo de cada profesional</div>'
    +   '<button class="cpsm-calc-btn" onclick="copiarTexto(window._fiibbTexto || \'\', this)">📋 Copiar tabla</button>'
    + '</div>'
    + '<div class="adm-table-wrap" style="margin-top:8px"><table class="adm-table"><thead><tr><th style="text-align:left">Profesional</th><th>Facturación (Colón+OSDE)</th><th>Descontado</th><th>Pagado</th><th>Saldo</th><th>% del fondo</th></tr></thead><tbody>'
    + filasAp
    + '<tr style="border-top:2px solid rgba(32,36,31,.2);font-weight:700"><td style="text-align:left">TOTAL</td><td>' + fm(T.fac) + '</td><td>' + fm(T.desc) + '</td><td>' + (T.pag ? '− ' + fm(T.pag) : '—') + '</td><td style="color:#1f3a2e">' + fm(saldoCalc) + '</td><td>100%</td></tr>'
    + '</tbody></table></div>';

  // ── Detalle profesional × mes ──
  var thMeses = k.meses.map(function(p) { return '<th>' + escAttr(periodoInfo(p) ? periodoInfo(p).label : p) + '</th>'; }).join("");
  var pagApMes = {};
  k.pagos.forEach(function(x) {
    Object.keys(x.reparto).forEach(function(a) {
      var key = a + "|" + x.pago.periodo;
      pagApMes[key] = (pagApMes[key] || 0) + x.reparto[a];
    });
  });
  var filasDet = aps.map(function(a) {
    return '<tr><td style="text-align:left;font-weight:600">' + escAttr(a) + '</td>' + k.meses.map(function(p) {
      var d = k.cache[p].porAp[a] || 0, pg = pagApMes[a + "|" + p] || 0;
      if (!d && !pg) return '<td style="color:rgba(32,36,31,.2)">—</td>';
      return '<td><div>' + fm(d) + '</div>' + (pg ? '<div style="font-size:.68rem;color:#b13a2c">− ' + fm((pg)) + '</div>' : '') + '</td>';
    }).join("") + '</tr>';
  }).join("");
  html += '<details style="margin-top:16px"><summary style="cursor:pointer;font-size:.8rem;font-weight:700;color:rgba(32,36,31,.65)">Ver detalle por mes de cada profesional</summary>'
    + '<div style="font-size:.7rem;color:rgba(32,36,31,.5);margin:6px 2px">Arriba lo descontado ese mes; en rojo, la parte del pago de IIBB de ese mes que le tocó.</div>'
    + '<div class="adm-table-wrap"><table class="adm-table" style="min-width:700px"><thead><tr><th style="text-align:left">Profesional</th>' + thMeses + '</tr></thead><tbody>' + filasDet + '</tbody></table></div>'
    + '</details>';

  html += '</div>';
  cont.innerHTML = html;
  var sel = document.getElementById("fiibb-per");
  if (sel && listaPer.indexOf(perDef) !== -1) sel.value = perDef;
  fiibbPreview();
}

function fiibbLeerForm() {
  var g = function(id) { return (document.getElementById(id) || {}).value || ""; };
  return { periodo: g("fiibb-per"), fecha: g("fiibb-fecha"), monto: fiibbNum(g("fiibb-monto")), nota: g("fiibb-nota").trim() };
}

function fiibbPreview() {
  var el = document.getElementById("fiibb-preview");
  if (!el) return;
  var f = fiibbLeerForm();
  if (!f.periodo || !(f.monto > 0)) { el.innerHTML = ""; return; }
  var d = fiibbDescontado(f.periodo);
  var r = fiibbRepartoPago(f.periodo, f.monto);
  var aps = Object.keys(r.porAp).sort(function(a, b) { return r.porAp[b] - r.porAp[a]; });
  el.innerHTML = '<div style="font-size:.72rem;color:rgba(32,36,31,.55);margin:10px 0 4px">Así se repartiría ' + fm(f.monto) + ' (según lo descontado en ' + periodoNombre(r.base || f.periodo) + (r.base ? '' : ' — sin liquidación ese mes, se usa todo el año') + '):</div>'
    + '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th style="text-align:left">Profesional</th><th>Descontado ese mes</th><th>%</th><th>Le toca del pago</th></tr></thead><tbody>'
    + aps.map(function(a) {
        var desc = d.porAp[a] || 0;
        return '<tr><td style="text-align:left">' + escAttr(a) + '</td><td>' + (desc ? fm(desc) : '—') + '</td><td>' + (f.monto ? (r.porAp[a] / f.monto * 100).toFixed(2).replace(".", ",") + '%' : '') + '</td><td style="font-weight:700">' + fm((r.porAp[a])) + '</td></tr>';
      }).join("")
    + '</tbody></table></div>'
    + (d.total && f.monto > d.total ? '<div style="font-size:.72rem;color:#b7791f;margin-top:4px">El pago es mayor que lo descontado ese mes (' + fm(d.total) + '): la diferencia sale de lo que cada uno tiene acumulado.</div>' : '');
}

function fiibbUsarMonto(n) {
  var el = document.getElementById("fiibb-monto");
  if (el) el.value = Number(n).toFixed(2).replace(".", ",");
  fiibbPreview();
}

function fiibbRegistrarPago() {
  var st = document.getElementById("fiibb-status");
  var f = fiibbLeerForm();
  if (!f.periodo) { if (st) st.textContent = "⚠ Elegí el mes que se paga."; return; }
  if (!(f.monto > 0)) { if (st) st.textContent = "⚠ Cargá un monto válido."; return; }
  var o = fiibbCargar();
  var ya = o.pagos.filter(function(p) { return p.periodo === f.periodo; });
  var mismo = _fiibbPdf && _fiibbPdf.archivo ? o.pagos.filter(function(p) { return p.archivo === _fiibbPdf.archivo; })[0] : null;
  if (mismo && !confirm("Este VEP (" + _fiibbPdf.archivo + ") ya está registrado: " + periodoNombre(mismo.periodo) + " por " + fm(mismo.monto) + ".\n\n¿Registrarlo igual otra vez?")) return;
  if (!confirm("¿Registrar pago de IIBB de " + periodoNombre(f.periodo) + " por " + fm(f.monto) + "?"
      + (ya.length ? "\n\nOjo: ese mes ya tiene " + ya.length + " pago(s) cargado(s). Se suma a lo anterior." : "")
      + "\n\nSe reparte entre los profesionales según lo que se les descontó ese mes.")) return;
  o.pagos.push({ id: "iibb_" + Date.now(), periodo: f.periodo, fecha: f.fecha, monto: Math.round(f.monto * 100) / 100,
    nota: f.nota, archivo: _fiibbPdf ? _fiibbPdf.archivo : "", creado: new Date().toISOString() });
  delete o.noPago[f.periodo];
  fiibbGuardar(o);
  _fiibbPdf = null;
  renderFondoIibb();
}

function fiibbEliminarPago(id) {
  if (!confirm("¿Eliminar este pago de IIBB? Lo repartido vuelve al fondo de cada profesional.")) return;
  var o = fiibbCargar();
  o.pagos = o.pagos.filter(function(p) { return p.id !== id; });
  fiibbGuardar(o);
  renderFondoIibb();
}

function fiibbToggleNoPago(p) {
  var o = fiibbCargar();
  if (o.noPago[p]) delete o.noPago[p]; else o.noPago[p] = true;
  fiibbGuardar(o);
  renderFondoIibb();
}

function fiibbGuardarBanco() {
  var monto = fiibbNum((document.getElementById("fiibb-banco-monto") || {}).value);
  var fecha = (document.getElementById("fiibb-banco-fecha") || {}).value || new Date().toISOString().slice(0, 10);
  var o = fiibbCargar();
  if (monto == null) delete o.banco;
  else o.banco = { monto: monto, fecha: fecha };
  fiibbGuardar(o);
  renderFondoIibb();
}

// ── PDF del estudio ──
// No hay un formato fijo: se buscan los importes del PDF y se ordenan
// poniendo primero los de renglones tipo "Total a pagar" / "Saldo a favor de
// ARBA"; también se intenta leer el período y la fecha. Todo queda editable.
async function fiibbPdfLineas(file) {
  var buf = await file.arrayBuffer();
  var pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  var out = [];
  for (var p = 1; p <= pdf.numPages; p++) {
    var page = await pdf.getPage(p);
    var content = await page.getTextContent();
    var filas = {};
    content.items.forEach(function(it) {
      var y = Math.round(it.transform[5] / 2) * 2;
      (filas[y] = filas[y] || []).push(it);
    });
    Object.keys(filas).map(Number).sort(function(a, b) { return b - a; }).forEach(function(y) {
      var l = filas[y].sort(function(a, b) { return a.transform[4] - b.transform[4]; })
        .map(function(it) { return it.str; }).join(" ").replace(/\s+/g, " ").trim();
      if (l) out.push(l);
    });
  }
  return out;
}

var FIIBB_RE_MONTO = /\d{1,3}(?:\.\d{3})+,\d{2}|\d{1,3}(?:,\d{3})+\.\d{2}|\d+,\d{2}|\d+\.\d{2}/g;
var FIIBB_CLAVES = [
  /monto\s+a\s+pagar\s*\/\s*saldo/i, /total\s+a\s+pagar/i, /importe\s+a\s+pagar/i, /saldo\s+a\s+pagar/i, /monto\s+a\s+pagar/i, /a\s+ingresar/i,
  /saldo\s+a\s+favor\s+(de\s+)?(arba|agip|la\s+direcci|el\s+fisco|del\s+fisco)/i, /importe\s+total/i,
  /impuesto\s+determinado/i, /total\s+general/i, /total/i, /importe/i, /pagar/i
];
var FIIBB_MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];

function fiibbAnalizarLineas(lineas, nombre) {
  var cand = [], vistos = {};
  lineas.forEach(function(l, i) {
    var montos = (l.match(FIIBB_RE_MONTO) || []);
    var prio = FIIBB_CLAVES.length;
    FIIBB_CLAVES.some(function(re, j) { if (re.test(l)) { prio = j; return true; } return false; });
    // Renglón con la palabra clave pero el importe en el renglón de abajo.
    if (!montos.length && prio < FIIBB_CLAVES.length && lineas[i + 1]) {
      montos = (lineas[i + 1].match(FIIBB_RE_MONTO) || []);
      l = l + " " + lineas[i + 1];
    }
    montos.forEach(function(m) {
      var n = fiibbNum(m);
      if (!(n > 0)) return;
      var key = n.toFixed(2);
      if (vistos[key] != null && cand[vistos[key]].prio <= prio) return;
      if (vistos[key] != null) cand[vistos[key]] = { monto: n, linea: l, prio: prio };
      else { vistos[key] = cand.length; cand.push({ monto: n, linea: l, prio: prio }); }
    });
  });
  cand.sort(function(a, b) { return a.prio - b.prio || b.monto - a.monto; });

  var texto = lineas.join("\n"), periodo = null, m;
  var conv = function(mes, anio) { mes = +mes; anio = +anio; return (mes >= 1 && mes <= 12) ? periodoIdDe(anio, mes - 1) : null; };
  if ((m = /(?:per[ií]odo|anticipo|mes)[^\d\n]{0,20}(\d{1,2})\s*[\/\-]\s*(20\d{2})/i.exec(texto))) periodo = conv(m[1], m[2]);
  if (!periodo && (m = /(?:per[ií]odo|anticipo|mes)[^\d\n]{0,20}(20\d{2})\s*[\/\-]?\s*(\d{1,2})\b/i.exec(texto))) periodo = conv(m[2], m[1]);
  if (!periodo && (m = new RegExp("(" + FIIBB_MESES.join("|") + ")\\s*(?:de\\s*|/\\s*|-\\s*)?(20\\d{2})", "i").exec(texto)))
    periodo = conv(FIIBB_MESES.indexOf(m[1].toLowerCase()) + 1, m[2]);

  // VEP de ARBA: "Fecha de vencimiento para realizar el pago 24/12/2026".
  var fecha = null;
  if ((m = /(?:vencimiento|fecha\s+de\s+pago|pagado\s+el)[^\d]{0,60}(\d{2})\/(\d{2})\/(20\d{2})/i.exec(texto))) fecha = m[3] + "-" + m[2] + "-" + m[1];

  // Respaldo con el nombre del archivo, como lo manda el estudio:
  // "11-2026_VEP_IIBB_CEOT_..._Vto_24.12.pdf".
  nombre = String(nombre || "");
  if (!periodo && (m = /(?:^|[^\d])(\d{1,2})[-_.](20\d{2})(?=[^\d]|$)/.exec(nombre))) periodo = conv(m[1], m[2]);
  if (!fecha && (m = /vto\.?[\s_-]*(\d{1,2})[._-](\d{1,2})(?:[._-](20\d{2}))?/i.exec(nombre))) {
    var pi = periodo ? periodoInfo(periodo) : null;
    var anio = m[3] ? +m[3] : (pi ? pi.anio + (+m[2] < pi.idx + 1 ? 1 : 0) : new Date().getFullYear());
    fecha = anio + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2);
  }
  return { candidatos: cand, periodo: periodo, fecha: fecha };
}

async function fiibbPdfImportar(file, nombre) {
  if (!file) return;
  nombre = nombre || file.name || "VEP.pdf";
  var st = document.getElementById("fiibb-status");
  if (st) st.textContent = "Leyendo " + nombre + "…";
  try {
    if (!window.pdfjsLib) throw new Error("no se cargó el lector de PDF (pdf.js)");
    var lineas = await fiibbPdfLineas(file);
    var r = fiibbAnalizarLineas(lineas, nombre);
    _fiibbPdf = { archivo: nombre, candidatos: r.candidatos, periodo: r.periodo, fecha: r.fecha };
    renderFondoIibb();
    var st2 = document.getElementById("fiibb-status");
    if (st2) st2.textContent = r.candidatos.length
      ? "✓ Leído. Revisá que el mes, la fecha y el monto sean los correctos antes de registrar."
      : "⚠ El PDF no tiene texto legible (¿es una foto escaneada?). Cargá el monto a mano.";
  } catch (e) {
    if (st) st.textContent = "⚠ No pude leer el PDF: " + e.message;
  }
}

// ── Desde el Buzón ──
// Los VEP de IIBB llegan a Buzón → Contadora. Un archivo es VEP de IIBB si el
// nombre dice VEP e IIBB (ej. "11-2026_VEP_IIBB_CEOT_..._Vto_24.12.pdf").
function fiibbEsVepIibb(nombre) {
  return /vep/i.test(nombre || "") && /iibb|ingresos\s*brutos/i.test(nombre || "");
}
// ¿Ya hay un pago registrado con ese archivo?
function fiibbPagoDeArchivo(nombre) {
  return fiibbCargar().pagos.filter(function(p) { return p.archivo && p.archivo === nombre; })[0] || null;
}
// Baja el PDF del Buzón, abre Fondo IIBB y lo deja leído para registrar.
async function fiibbDesdeBuzon(id, btn) {
  var txt = btn ? btn.textContent : "";
  if (btn) { btn.disabled = true; btn.textContent = "…"; }
  try {
    var j = await bzPedir({ accion: "bzdoc", id: id });
    var blob = bzB64Blob(j.b64, j.mime || "application/pdf");
    renderFondoIibb();
    await fiibbPdfImportar(blob, j.name);
  } catch (e) {
    alert("No se pudo traer el VEP del Buzón: " + e.message);
    if (btn) { btn.disabled = false; btn.textContent = txt; }
  }
}
