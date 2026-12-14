// ═══════════════════════════════════════════════════════════════════
// aguinaldo.js — Aguinaldo (junio / diciembre). Pedido de Marcelo, 14/12/2026.
//
// El estudio contable manda los recibos con el aguinaldo del Sueldo A. A eso
// se le suma el "aguinaldo B": 50% del promedio de Sueldo B (horas extra +
// facturación) de los últimos 6 meses.
//
//   · Sueldo B por mes: planilla "Gastos y Pagos CEOT" (gpFetch, gastos-obra.js),
//     la misma copia local que usa Premios (ceot_premios_sueldos).
//   · Ventana: los últimos 6 bloques con Sueldo B cargado, hasta el bloque del
//     mes del aguinaldo inclusive (dic-2026: hoy jun..nov). Siempre ÷ 6: un
//     bloque sin B para esa persona suma 0.
//   · Le corresponde a todas las que cobraron B en la ventana (se puede
//     destildar por persona).
//   · Recibos: se suben los PDF del estudio; se detecta por página la persona
//     (CUIL de SB_PERSONAL o nombre), el S.A.C. y el NETO; se revisa en una
//     vista previa antes de guardar. El neto se puede corregir a mano.
//
// Estado en localStorage["ceot_aguinaldos"], sincronizado entre PCs igual que
// Premios (gana el de "ts" más nuevo).
// Se carga DESPUÉS de presentacion.js (usa premSueldos*, premYm*, premNorm).
// ═══════════════════════════════════════════════════════════════════

var AGU_KEY = "ceot_aguinaldos";
var aguData = null;
var aguSemActual = null;
var aguSyncIniciado = false;
var aguGpPedido = false;
var aguGpError = "";
var aguPushTimer = null;
var aguPreview = null;   // detecciones del último PDF subido, antes de aplicar

var AGU_BTN = "padding:6px 11px;border-radius:8px;border:1px solid var(--co-line,#d9d0b8);background:var(--co-card,#fbf8f0);color:var(--co-ink,#20241f);font-size:0.72rem;font-weight:600;cursor:pointer;font-family:inherit";
var AGU_INP = "padding:4px 6px;border:1px solid var(--co-line,#d9d0b8);border-radius:6px;font-size:0.76rem;font-family:inherit;background:var(--co-card,#fbf8f0);color:var(--co-ink,#20241f);box-sizing:border-box";
var AGU_DIM = "color:var(--co-ink-dim,#6b6a5a)";

/* ---------- ESTADO + SYNC ---------- */
function aguLoad() {
  if (aguData) return aguData;
  try { aguData = JSON.parse(localStorage.getItem(AGU_KEY) || "null"); } catch (e) { aguData = null; }
  if (!aguData || typeof aguData !== "object") aguData = {};
  if (!aguData.semestres) aguData.semestres = {};
  return aguData;
}
function aguSave() {
  aguLoad().ts = Date.now();
  try { localStorage.setItem(AGU_KEY, JSON.stringify(aguData)); } catch (e) {}
  clearTimeout(aguPushTimer);
  aguPushTimer = setTimeout(function () { if (typeof syncPush === "function") syncPush(AGU_KEY); }, 800);
}
function aguSyncIniciar() {
  if (aguSyncIniciado || typeof syncPull !== "function") return;
  aguSyncIniciado = true;
  syncPull(AGU_KEY, function () {
    var srv = null;
    try { srv = JSON.parse(localStorage.getItem(AGU_KEY)); } catch (e) {}
    if (aguData && srv && (aguData.ts || 0) > (srv.ts || 0)) {
      try { localStorage.setItem(AGU_KEY, JSON.stringify(aguData)); } catch (e) {}
      syncPush(AGU_KEY);
      return;
    }
    aguData = null;
    if (document.getElementById("aguRoot")) renderAguinaldo(aguSemActual);
  }, function () {
    if (localStorage.getItem(AGU_KEY)) syncPush(AGU_KEY);
  });
}
function aguSem(sk) {
  var d = aguLoad();
  if (!d.semestres[sk]) d.semestres[sk] = {};
  var s = d.semestres[sk];
  if (!s.recibos) s.recibos = {};     // key → [{ archivo, pagina, neto, sac }]
  if (!s.netoManual) s.netoManual = {};
  if (!s.excluir) s.excluir = {};
  return s;
}

/* ---------- SUELDO B (Gastos y Pagos) ---------- */
// Trae la planilla y actualiza la copia que comparte con Premios.
function aguGpAsegurar() {
  if (typeof premSueldosLeerCache === "function") premSueldosLeerCache();
  if (aguGpPedido || typeof gpFetch !== "function") return;
  aguGpPedido = true;
  gpFetch(function (data, err) {
    if (!data) aguGpError = "no se pudo leer la planilla Gastos y Pagos" + (err ? " (" + err + ")" : "");
    else {
      var porMes = {};
      data.meses.forEach(function (id) {
        porMes[id] = ((data.porMes[id] || {}).emp || []).map(function (e) {
          return { nombre: (typeof gpLimpio === "function" ? gpLimpio(e.nombre) : String(e.nombre)), sa: e.sa || 0, sb: e.sb || 0 };
        });
      });
      premSueldos = { ts: Date.now(), porMes: porMes };
      aguGpError = "";
      try { localStorage.setItem(PREM_SUELDOS_CACHE_KEY, JSON.stringify(premSueldos)); } catch (e) {}
    }
    if (document.getElementById("aguRoot")) renderAguinaldo(aguSemActual);
  });
}
function aguBloque(ym) {
  var S = (typeof premSueldosLeerCache === "function") ? premSueldosLeerCache() : null;
  return (S && S.porMes[premYmId(ym)]) || null;
}
function aguBloqueConB(ym) {
  var l = aguBloque(ym);
  return !!(l && l.some(function (x) { return x.sb > 0; }));
}
// Últimos 6 bloques con Sueldo B cargado, hasta el del mes del aguinaldo
// inclusive; devuelve del más viejo al más nuevo.
function aguVentana(sk) {
  var out = [], ym = sk;
  for (var i = 0; i < 18 && out.length < 6; i++) {
    if (aguBloqueConB(ym)) out.unshift(ym);
    ym = premYmPrev(ym);
  }
  return out;
}
function aguKey(nombre) { return premNorm(nombre); }

// Personas del semestre: todas las que aparecen en la ventana con A o B, y las
// que tienen recibo cargado. Cálculo del aguinaldo B de cada una.
function aguCalc(sk) {
  var sem = aguSem(sk);
  var vent = aguVentana(sk);
  var pers = {}, orden = [];
  var alta = function (nombre) {
    var k = aguKey(nombre);
    if (!pers[k]) { pers[k] = { key: k, nombre: nombre, b: vent.map(function () { return 0; }), tieneA: false }; orden.push(k); }
    return pers[k];
  };
  vent.forEach(function (ym, i) {
    (aguBloque(ym) || []).forEach(function (x) {
      if (!(x.sa > 0 || x.sb > 0)) return;
      var p = alta(x.nombre);
      p.b[i] = x.sb || 0;
      if (x.sa > 0) p.tieneA = true;
    });
  });
  Object.keys(sem.recibos).forEach(function (k) {
    if (!pers[k] && sem.recibos[k].length) alta(sem.recibos[k][0].nombre || k);
  });
  var filas = orden.map(function (k) {
    var p = pers[k];
    var sumaB = p.b.reduce(function (a, b) { return a + b; }, 0);
    var prom = vent.length ? sumaB / 6 : 0;
    var conB = sumaB > 0;
    var incluye = conB && !sem.excluir[k];
    var aguB = incluye ? Math.round(prom * 0.5) : 0;
    var recs = sem.recibos[k] || [];
    var netoRec = recs.reduce(function (a, r) { return a + (r.neto || 0); }, 0);
    var sacRec = recs.reduce(function (a, r) { return a + (r.sac || 0); }, 0);
    var netoManual = sem.netoManual[k];
    var neto = netoManual != null ? netoManual : netoRec;
    return { key: k, nombre: p.nombre, b: p.b, sumaB: sumaB, prom: prom, conB: conB, incluye: incluye, aguB: aguB,
      recs: recs, netoRec: netoRec, sacRec: sacRec, neto: neto, netoManual: netoManual != null, tieneA: p.tieneA,
      total: neto + aguB };
  });
  // Primero quienes tienen recibo del estudio (Sueldo A), después solo B.
  filas.sort(function (a, b) { return (b.tieneA - a.tieneA) || (b.sumaB - a.sumaB); });
  var tot = function (f) { return filas.reduce(function (a, r) { return a + f(r); }, 0); };
  return { sk: sk, vent: vent, filas: filas, totNeto: tot(function (r) { return r.neto; }), totAguB: tot(function (r) { return r.aguB; }), totTotal: tot(function (r) { return r.total; }) };
}

/* ---------- PERÍODOS ---------- */
function aguSemDefault() {
  var now = new Date();
  return now.getFullYear() + "-" + (now.getMonth() + 1 <= 6 ? "06" : "12");
}
function aguSemDisponibles() {
  var set = {}, y = new Date().getFullYear();
  Object.keys(aguLoad().semestres).forEach(function (k) { set[k] = 1; });
  [(y - 1) + "-12", y + "-06", y + "-12"].forEach(function (k) { set[k] = 1; });
  return Object.keys(set).sort();
}
function aguSemLabel(sk) { return (sk.slice(5) === "06" ? "Junio " : "Diciembre ") + sk.slice(0, 4); }
function aguYmCorto(ym) { return premYmLabel(ym); }

/* ---------- RENDER ---------- */
function renderAguinaldo(sk) {
  if (typeof cerrarAdmSidenav === "function") cerrarAdmSidenav();
  if (typeof admDesactivarSidebar === "function") admDesactivarSidebar();
  aguSyncIniciar();
  aguGpAsegurar();
  if (!sk) sk = aguSemActual || aguSemDefault();
  aguSemActual = sk;
  var c = aguCalc(sk);
  var cont = document.getElementById("adm-content");

  var opt = aguSemDisponibles().map(function (k) {
    return '<option value="' + k + '"' + (k === sk ? " selected" : "") + '>' + aguSemLabel(k) + '</option>';
  }).join("");

  var h = '<div id="aguRoot">';
  h += '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;flex-wrap:wrap">'
    + '<div class="adm-sec-title" style="margin:0;border:none;padding:0;color:var(--co-ink,#20241f);opacity:.9">🎁 Aguinaldo</div>'
    + '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">'
    +   '<select onchange="renderAguinaldo(this.value)" style="' + AGU_BTN + '">' + opt + '</select>'
    +   '<button onclick="document.getElementById(\'aguPdfInput\').click()" style="' + AGU_BTN + '">📄 Subir recibos del estudio (PDF)</button>'
    +   '<button onclick="aguExportarCSV()" style="' + AGU_BTN + '">⬇ CSV</button>'
    +   '<button onclick="aguImprimirRecibos()" style="' + AGU_BTN + '">🖨 Recibos aguinaldo B</button>'
    +   '<input type="file" id="aguPdfInput" accept="application/pdf" multiple style="display:none" onchange="aguPdfImportar(this.files)">'
    + '</div></div>';

  var ventTxt = c.vent.length ? aguYmCorto(c.vent[0]) + " a " + aguYmCorto(c.vent[c.vent.length - 1]) : "—";
  h += '<div style="font-size:0.72rem;' + AGU_DIM + ';margin-bottom:10px">'
    + '<b>Total a pagar = neto del recibo del estudio (con el aguinaldo del Sueldo A) + aguinaldo B.</b> '
    + 'Aguinaldo B = 50% del promedio de Sueldo B de los últimos 6 bloques de Gastos y Pagos (<b>' + ventTxt + '</b>, siempre ÷ 6; '
    + 'cada bloque trae lo del mes anterior). Se incluye la facturación fija.</div>';

  // Avisos
  if (aguGpError) h += aguAviso("⚠ " + premEsc(aguGpError) + (premSueldosLeerCache() ? " — se usa la copia guardada." : "."), "rojo");
  if (!premSueldosLeerCache()) h += aguAviso("Leyendo Gastos y Pagos…", "gris");
  else {
    if (c.vent.length < 6) h += aguAviso("⚠ Solo hay " + c.vent.length + " bloque(s) con Sueldo B cargado: el promedio igual divide por 6.", "ambar");
    if (!aguBloqueConB(sk)) h += aguAviso("El bloque " + premYmNombre(sk) + " todavía no tiene Sueldo B: la ventana termina en " + (c.vent.length ? premYmNombre(c.vent[c.vent.length - 1]) : "—") + ". Si lo cargan antes de pagar, se corre solo.", "azul");
  }
  var sinRec = c.filas.filter(function (r) { return r.tieneA && !r.recs.length && !r.netoManual; });
  if (sinRec.length) h += aguAviso("Falta el recibo del estudio de: " + sinRec.map(function (r) { return "<b>" + premEsc(r.nombre) + "</b>"; }).join(", ") + ".", "ambar");

  h += '<div class="adm-kpis" style="flex-wrap:wrap">'
    + presKpi("Neto recibos estudio", fmt(c.totNeto), c.filas.filter(function (r) { return r.recs.length; }).length + " con recibo", "#1c78b0")
    + presKpi("Aguinaldo B", fmt(c.totAguB), c.filas.filter(function (r) { return r.aguB > 0; }).length + " personas", "#c9933a")
    + presKpi("Total a pagar", fmt(c.totTotal), "", "#16a34a")
    + '</div>';

  h += aguTablaHtml(c);
  h += aguRecibosDetHtml(c);
  h += '</div>';
  cont.innerHTML = h;
  if (window.lucide) lucide.createIcons();
}

function aguAviso(txt, tipo) {
  var bg = { rojo: "rgba(220,38,38,.10);color:#b13a2c", ambar: "rgba(201,147,58,.14);color:#8a5a12", azul: "rgba(28,120,176,.10);color:#1c4f73", gris: "rgba(100,116,139,.10);color:#475569" }[tipo];
  return '<div style="padding:8px 10px;margin-bottom:8px;border-radius:8px;background:' + bg + ';font-size:0.74rem">' + txt + '</div>';
}

function aguTablaHtml(c) {
  var thS = "padding:5px 7px;font-size:0.62rem;text-transform:uppercase;letter-spacing:.3px;" + AGU_DIM + ";border-bottom:1px solid var(--co-line,#d9d0b8);text-align:right;white-space:nowrap";
  var tdS = "padding:5px 7px;font-size:0.76rem;border-bottom:1px solid var(--co-line,#d9d0b8);text-align:right;white-space:nowrap";
  var fijo = "position:sticky;left:0;background:var(--co-card,#fbf8f0);text-align:left";
  var h = '<div style="margin-top:12px;background:var(--co-card,#fbf8f0);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;padding:12px;overflow-x:auto">'
    + '<table style="width:100%;border-collapse:collapse;min-width:1100px"><tr>'
    + '<th style="' + thS + ';' + fijo + '">Persona</th>';
  c.vent.forEach(function (ym) { h += '<th style="' + thS + '">B ' + aguYmCorto(ym) + '</th>'; });
  h += '<th style="' + thS + '">Promedio B (÷6)</th><th style="' + thS + '">Aguinaldo B 50%</th>'
    + '<th style="' + thS + '">S.A.C. recibo</th><th style="' + thS + '">Neto recibo</th><th style="' + thS + '">Total a pagar</th></tr>';
  c.filas.forEach(function (r) {
    var op = (r.conB || r.tieneA || r.recs.length) ? "" : ";opacity:.6";
    h += '<tr><td style="' + tdS + ';' + fijo + ';font-weight:600' + op + '">' + premEsc(r.nombre)
      + (r.tieneA ? '' : ' <span style="font-weight:400;font-size:0.62rem;' + AGU_DIM + '">· solo B</span>') + '</td>';
    r.b.forEach(function (v) { h += '<td style="' + tdS + op + '">' + (v ? fmt(v) : '<span style="' + AGU_DIM + '">—</span>') + '</td>'; });
    h += '<td style="' + tdS + '">' + (r.conB ? fmt(Math.round(r.prom)) : '—') + '</td>'
      + '<td style="' + tdS + ';font-weight:700;color:#c9933a">'
      + (r.conB ? '<label style="display:inline-flex;gap:5px;align-items:center;cursor:pointer"><input type="checkbox" ' + (r.incluye ? "checked" : "") + ' onchange="aguSetIncluye(\'' + r.key + '\',this.checked)">' + (r.incluye ? fmt(r.aguB) : '<span style="' + AGU_DIM + ';font-weight:400">no corresponde</span>') + '</label>' : '—') + '</td>'
      + '<td style="' + tdS + '">' + (r.sacRec ? fmt(r.sacRec) : '—') + '</td>'
      + '<td style="' + tdS + '"><input type="number" step="0.01" min="0" value="' + (r.neto || "") + '" placeholder="' + (r.tieneA ? "subir recibo" : "0") + '" '
      +   'title="' + (r.netoManual ? "Cargado a mano" : (r.recs.length ? "Del recibo" : "")) + '" style="' + AGU_INP + ';width:120px;text-align:right' + (r.netoManual ? ';border-color:#c9933a' : '') + '" '
      +   'onchange="aguSetNeto(\'' + r.key + '\',this.value)">'
      +   (r.netoManual ? '<div style="font-size:0.58rem;color:#c9933a">a mano' + (r.recs.length ? ' · <a href="javascript:void(0)" onclick="aguSetNeto(\'' + r.key + '\',\'\')">usar recibo (' + fmt(r.netoRec) + ')</a>' : '') + '</div>' : '')
      + '</td>'
      + '<td style="' + tdS + ';font-weight:800;color:#16a34a">' + (r.total ? fmt(r.total) : '—') + '</td></tr>';
  });
  h += '<tr><td style="' + tdS + ';' + fijo + ';font-weight:800">TOTAL</td>';
  c.vent.forEach(function (ym, i) {
    h += '<td style="' + tdS + ';font-weight:700">' + fmt(c.filas.reduce(function (a, r) { return a + (r.b[i] || 0); }, 0)) + '</td>';
  });
  h += '<td style="' + tdS + '"></td><td style="' + tdS + ';font-weight:800;color:#c9933a">' + fmt(c.totAguB) + '</td>'
    + '<td style="' + tdS + '"></td><td style="' + tdS + ';font-weight:800">' + fmt(c.totNeto) + '</td>'
    + '<td style="' + tdS + ';font-weight:800;color:#16a34a">' + fmt(c.totTotal) + '</td></tr>';
  return h + '</table></div>';
}

// Qué se leyó de cada recibo (para controlar contra el PDF).
function aguRecibosDetHtml(c) {
  var con = c.filas.filter(function (r) { return r.recs.length; });
  var h = '<div style="margin-top:14px;background:var(--co-card,#fbf8f0);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;padding:12px">'
    + '<div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.4px;' + AGU_DIM + ';margin-bottom:6px">Recibos del estudio cargados</div>';
  if (!con.length) return h + '<div style="font-size:0.74rem;' + AGU_DIM + '">Todavía no se subió ningún recibo. Usá "Subir recibos del estudio (PDF)": se puede subir un PDF con todos o varios sueltos.</div></div>';
  con.forEach(function (r) {
    h += '<div style="font-size:0.74rem;padding:4px 0;border-bottom:1px dashed var(--co-line,#d9d0b8);display:flex;gap:8px;align-items:baseline;flex-wrap:wrap">'
      + '<b style="min-width:160px">' + premEsc(r.nombre) + '</b>'
      + r.recs.map(function (x) { return '<span style="' + AGU_DIM + '">' + premEsc(x.archivo) + ' p.' + x.pagina + ': S.A.C. ' + (x.sac ? fmt(x.sac) : '—') + ' · neto ' + (x.neto ? fmt(x.neto) : '—') + '</span>'; }).join(" | ")
      + ' <a href="javascript:void(0)" style="font-size:0.66rem;color:#b13a2c" onclick="aguBorrarRecibos(\'' + r.key + '\')">quitar</a></div>';
  });
  return h + '</div>';
}

/* ---------- MUTACIONES ---------- */
function aguSetIncluye(key, ok) {
  var s = aguSem(aguSemActual);
  if (ok) delete s.excluir[key]; else s.excluir[key] = true;
  aguSave(); renderAguinaldo(aguSemActual);
}
function aguSetNeto(key, val) {
  var s = aguSem(aguSemActual);
  if (val === "" || val == null) delete s.netoManual[key];
  else s.netoManual[key] = parseFloat(val) || 0;
  aguSave(); renderAguinaldo(aguSemActual);
}
function aguBorrarRecibos(key) {
  if (!confirm("¿Quitar los recibos cargados de esta persona?")) return;
  delete aguSem(aguSemActual).recibos[key];
  aguSave(); renderAguinaldo(aguSemActual);
}

/* ---------- IMPORTAR RECIBOS (PDF) ---------- */
// Texto de cada página como líneas (mismo agrupado por fila que facTextoAPaginas).
async function aguPdfPaginas(file) {
  var buf = await file.arrayBuffer();
  var pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  var pags = [];
  for (var p = 1; p <= pdf.numPages; p++) {
    var page = await pdf.getPage(p);
    var content = await page.getTextContent();
    var filas = {};
    content.items.forEach(function (it) {
      var y = Math.round(it.transform[5] / 2) * 2;
      (filas[y] = filas[y] || []).push(it);
    });
    var lineas = [];
    Object.keys(filas).map(Number).sort(function (a, b) { return b - a; }).forEach(function (y) {
      var fila = filas[y].sort(function (a, b) { return a.transform[4] - b.transform[4]; });
      var l = fila.map(function (it) { return it.str; }).join(" ").replace(/\s+/g, " ").trim();
      if (l) lineas.push(l);
    });
    pags.push(lineas);
  }
  return pags;
}

var AGU_RE_MONTO = /\d{1,3}(?:[.,]\d{3})+[.,]\d{2}|\d+[.,]\d{2}/g;
function aguMontos(linea) {
  return (String(linea).match(AGU_RE_MONTO) || []).map(function (x) { return gpNum(x); }).filter(function (n) { return n != null; });
}

// Candidatos para reconocer a quién es cada recibo: los nombres de Gastos y
// Pagos (ventana del semestre) + SB_PERSONAL (trae CUIL).
function aguCandidatos(sk) {
  var c = aguCalc(sk), out = [];
  c.filas.forEach(function (r) { out.push({ key: r.key, nombre: r.nombre, tokens: premNorm(r.nombre).split(" ").filter(function (t) { return t.length > 2; }), cuil: null }); });
  (typeof SB_PERSONAL !== "undefined" ? SB_PERSONAL : []).forEach(function (p) {
    var toks = premNorm(p.nombre).split(" ").filter(function (t) { return t.length > 2; });
    var cuil = String(p.cuil || "").replace(/\D/g, "");
    var m = out.filter(function (o) { return toks.every(function (t) { return o.tokens.indexOf(t) !== -1; }); })[0];
    if (m) { if (cuil.length === 11) m.cuil = cuil; }
    else {
      var nom = p.nombre.indexOf(",") !== -1 ? p.nombre.split(",")[1].trim() + " " + p.nombre.split(",")[0].trim() : p.nombre;
      out.push({ key: premNorm(nom), nombre: nom, tokens: toks, cuil: cuil.length === 11 ? cuil : null });
    }
  });
  return out;
}

// Profesionales (DOCTORES): el PDF del estudio trae a todo el personal y
// puede incluirlos; sus recibos se omiten. Se reconocen por apellido + nombre
// de pila (o solo el apellido si no está cargado el nombre).
function aguProfesionales() {
  if (typeof DOCTORES === "undefined") return [];
  return DOCTORES.map(function (d) {
    var jk = String(d.junioKey || ""), ape = jk ? jk.split(",")[0] : d.apellido, nom = jk.indexOf(",") !== -1 ? jk.split(",")[1] : "";
    var toks = premNorm(ape).split(" ").filter(function (t) { return t.length > 2; });
    var pila = premNorm(nom).split(" ").filter(function (t) { return t.length > 2; })[0];
    if (pila) toks.push(pila);
    return { key: "prof:" + d.user, nombre: (nom ? nom.trim() + " " : "") + ape.trim().replace(/\b(\w)(\w*)/g, function (m, a, b) { return a + b.toLowerCase(); }), tokens: toks };
  }).filter(function (x) { return x.tokens.length; });
}
function aguOcurrencias(lineas, cd) {
  var m = (" " + premNorm(lineas.join(" ")) + " ").split(" " + cd.tokens[0] + " ").length - 1;
  return m;
}
function aguHitsProf(lineas, profs) {
  var txt = " " + premNorm(lineas.join(" ")) + " ";
  return profs.filter(function (pf) { return pf.tokens.every(function (t) { return txt.indexOf(" " + t + " ") !== -1; }); });
}

// Personas cuyo nombre aparece en la página: al menos 2 palabras de su
// nombre (el nombre de pila incluido), así "FALASCHINI LAURA" encuentra a
// "Laura Lujan Falaschini".
function aguHitsNombre(lineas, cands) {
  var txt = " " + premNorm(lineas.join(" ")) + " ";
  var out = [];
  cands.forEach(function (cd) {
    if (cd.tokens.length < 2) return;
    var n = cd.tokens.filter(function (t) { return txt.indexOf(" " + t + " ") !== -1; }).length;
    if (n >= 2 && txt.indexOf(" " + cd.tokens[0] + " ") !== -1) out.push({ cd: cd, n: n });
  });
  return out;
}
// empleador: candidatos que aparecen en todas las páginas de un PDF con varias
// personas (p. ej. el titular como empleador): no cuentan para desempatar.
// empleador: personas (del personal o profesionales) que aparecen en todas
// las páginas de un PDF con varias personas (el titular / empleador): no
// cuentan para reconocer de quién es el recibo.
function aguDetectarPagina(lineas, cands, empleador, profs) {
  var digitos = lineas.join(" ").replace(/\D/g, "");
  var persona = null, grupo = "", prof = null;
  cands.forEach(function (cd) {
    if (!persona && cd.cuil && digitos.indexOf(cd.cuil) !== -1) persona = cd;
  });
  if (!persona) {
    var hits = aguHitsNombre(lineas, cands);
    var profHits = aguHitsProf(lineas, profs || []).filter(function (pf) { return !empleador[pf.key]; });
    var propios = hits.filter(function (h) { return !empleador[h.cd.key]; });
    if (propios.length >= 3) grupo = "resumen";            // planilla con todo el personal
    else if (propios.length) hits = propios;
    else if (profHits.length) { grupo = "profesional"; prof = profHits[0]; hits = []; }
    else {
      // Solo aparece el empleador: es su propio recibo si su nombre figura
      // más veces que en las demás páginas (encabezado + datos del empleado).
      hits = hits.filter(function (h) { return aguOcurrencias(lineas, h.cd) > (empleador[h.cd.key] || 0); });
    }
    if (!grupo) {
      if (hits.length > 1) {
        hits.sort(function (a, b) { return b.n - a.n; });
        if (hits[0].n > hits[1].n) hits = [hits[0]];
      }
      if (hits.length === 1) persona = hits[0].cd;
    }
  }
  var sac = null, neto = null;
  lineas.forEach(function (l, i) {
    var up = l.toUpperCase();
    if (sac == null && /S\.?\s?A\.?\s?C\b|AGUINALDO|ANUAL COMPLEMENTARIO/.test(up)) {
      var ms = aguMontos(l).filter(function (n) { return n >= 1000; });
      if (ms.length) sac = Math.max.apply(null, ms);
    }
    if (neto == null && /NETO/.test(up)) {
      var mn = aguMontos(l).filter(function (n) { return n >= 1000; });
      if (!mn.length) mn = aguMontos(lineas[i + 1] || "").filter(function (n) { return n >= 1000; });
      if (mn.length) neto = mn[mn.length - 1];
    }
  });
  if (!persona && !grupo) grupo = "sin";
  // Muestra para revisar: la línea con el nombre del empleado si se encuentra.
  var lnom = lineas.filter(function (l) { return /APELLIDO|NOMBRE|EMPLEADO(?!R)|AGENTE/i.test(l); })[0];
  return { persona: persona, grupo: grupo || "ok", prof: prof, sac: sac, neto: neto, muestra: lnom || lineas.slice(0, 3).join(" · ") };
}

async function aguPdfImportar(files) {
  if (!files || !files.length) return;
  if (!window.pdfjsLib) { alert("pdf.js no está disponible."); return; }
  var cands = aguCandidatos(aguSemActual), profs = aguProfesionales();
  var det = [];
  for (var f = 0; f < files.length; f++) {
    var pags;
    try { pags = await aguPdfPaginas(files[f]); }
    catch (e) { alert("No se pudo leer " + files[f].name + ": " + e.message); continue; }
    var vistos = {}, cuenta = {}, empleador = {};
    pags.forEach(function (lineas) {
      aguHitsNombre(lineas, cands).forEach(function (h) { cuenta[h.cd.key] = (cuenta[h.cd.key] || 0) + 1; });
      aguHitsProf(lineas, profs).forEach(function (pf) { cuenta[pf.key] = (cuenta[pf.key] || 0) + 1; });
    });
    if (pags.length > 1 && Object.keys(cuenta).length > 1)
      Object.keys(cuenta).forEach(function (k) {
        if (cuenta[k] !== pags.length) return;
        // empleador[k] = cuántas veces aparece como mínimo en una página
        var cd = cands.concat(profs).filter(function (x) { return x.key === k; })[0];
        empleador[k] = Math.min.apply(null, pags.map(function (l) { return aguOcurrencias(l, cd); }));
      });
    pags.forEach(function (lineas, i) {
      var d = aguDetectarPagina(lineas, cands, empleador, profs);
      if (!d.persona && d.neto == null && d.sac == null) return;   // página sin recibo
      // Original y duplicado del mismo recibo en el PDF: se cuenta una vez.
      var firma = (d.persona ? d.persona.key : (d.prof ? d.prof.key : "?" + i)) + "|" + d.sac + "|" + d.neto;
      if (vistos[firma]) return;
      vistos[firma] = 1;
      det.push({ archivo: files[f].name, pagina: i + 1, grupo: d.grupo, key: d.persona ? d.persona.key : "", nombre: d.persona ? d.persona.nombre : "",
        prof: d.prof ? d.prof.nombre : "", sac: d.sac, neto: d.neto, muestra: d.muestra });
    });
  }
  // Dos recibos distintos para la misma persona: se marca para revisar.
  var porKey = {};
  det.forEach(function (d) { if (d.key) porKey[d.key] = (porKey[d.key] || 0) + 1; });
  det.forEach(function (d) { d.doble = d.key && porKey[d.key] > 1; });
  var inp = document.getElementById("aguPdfInput");
  if (inp) inp.value = "";
  if (!det.length) { alert("No se encontró ningún recibo en el PDF."); return; }
  if (!det.some(function (d) { return d.grupo !== "profesional" && d.grupo !== "resumen"; })) { alert("El PDF solo trae recibos de profesionales: no hay nada para cargar."); return; }
  aguPreview = { det: det, cands: cands };
  aguPreviewAbrir();
}

function aguPreviewAbrir() {
  var p = aguPreview;
  var opts = function (sel) {
    return '<option value="">— no asignar —</option>' + p.cands.map(function (cd) {
      return '<option value="' + cd.key + '"' + (cd.key === sel ? " selected" : "") + '>' + premEsc(cd.nombre) + '</option>';
    }).join("");
  };
  var thS = "text-align:left;padding:5px 7px;border-bottom:1px solid var(--co-line,#d9d0b8);font-size:0.62rem;text-transform:uppercase;" + AGU_DIM;
  var fila = function (d, i) {
    var ok = d.key && d.neto != null && !d.doble;
    var nota = d.doble ? '<div style="font-size:0.6rem;color:#b13a2c">⚠ más de un recibo para esta persona: se suman</div>'
      : (d.grupo === "profesional" ? '<div style="font-size:0.6rem;' + AGU_DIM + '">profesional: ' + premEsc(d.prof) + '</div>'
      : (d.grupo === "sin" ? '<div style="font-size:0.6rem;color:#8a5a12">no se reconoció a la persona: elegila o dejala sin asignar</div>' : ''));
    return '<tr style="' + (ok || d.grupo === "profesional" || d.grupo === "resumen" ? "" : "background:rgba(245,166,35,.12)") + '">'
      + '<td style="padding:5px 7px;font-size:0.7rem">' + premEsc(d.archivo) + ' p.' + d.pagina + '<div style="font-size:0.6rem;' + AGU_DIM + ';max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + premEsc(d.muestra) + '</div>' + nota + '</td>'
      + '<td style="padding:5px 7px"><select data-i="' + i + '" class="aguPrevKey" style="' + AGU_INP + '">' + opts(d.key) + '</select></td>'
      + '<td style="padding:5px 7px"><input type="number" step="0.01" data-i="' + i + '" class="aguPrevSac" value="' + (d.sac != null ? d.sac : "") + '" style="' + AGU_INP + ';width:110px"></td>'
      + '<td style="padding:5px 7px"><input type="number" step="0.01" data-i="' + i + '" class="aguPrevNeto" value="' + (d.neto != null ? d.neto : "") + '" style="' + AGU_INP + ';width:120px"></td></tr>';
  };
  var cab = '<tr><th style="' + thS + '">Página</th><th style="' + thS + '">Persona</th><th style="' + thS + '">S.A.C.</th><th style="' + thS + '">Neto a cobrar</th></tr>';
  var rows = "", rowsOmit = "", nProf = 0, nRes = 0;
  p.det.forEach(function (d, i) {
    if (d.grupo === "profesional" || d.grupo === "resumen") {
      rowsOmit += fila(d, i);
      if (d.grupo === "profesional") nProf++; else nRes++;
    } else rows += fila(d, i);
  });
  var omit = "";
  if (rowsOmit) {
    var profNoms = p.det.filter(function (d) { return d.grupo === "profesional"; }).map(function (d) { return d.prof; });
    omit = '<details style="margin-top:12px"><summary style="cursor:pointer;font-size:0.74rem;font-weight:600">Omitidas: '
      + (nProf ? nProf + ' de profesionales (' + premEsc(profNoms.filter(function (x, k) { return profNoms.indexOf(x) === k; }).join(", ")) + ')' : '')
      + (nProf && nRes ? ' · ' : '') + (nRes ? nRes + ' resumen con todo el personal' : '')
      + '</summary><div style="font-size:0.66rem;' + AGU_DIM + ';margin:4px 0 6px">No se cargan. Si alguna es del personal, elegí la persona y se guarda.</div>'
      + '<table style="width:100%;border-collapse:collapse;font-size:0.78rem">' + cab + rowsOmit + '</table></details>';
  }
  var ov = document.createElement("div");
  ov.id = "aguPrevOverlay";
  ov.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px";
  ov.innerHTML = '<div style="background:var(--co-bg,#f2ecda);border:1px solid var(--co-line,#d9d0b8);border-radius:12px;padding:18px;max-width:760px;width:100%;max-height:85vh;overflow:auto;color:var(--co-ink,#20241f)">'
    + '<div style="font-weight:700;font-size:0.95rem;margin-bottom:4px">Recibos detectados</div>'
    + '<div style="font-size:0.72rem;' + AGU_DIM + ';margin-bottom:10px">Revisá persona, S.A.C. y neto contra el PDF y corregí lo que haga falta. Las filas amarillas no tienen persona o neto, o la persona tiene más de un recibo. Los recibos de los profesionales se omiten. '
    + 'Si una persona ya tenía recibos en ' + aguSemLabel(aguSemActual) + ', se reemplazan por estos.</div>'
    + (rows ? '<table style="width:100%;border-collapse:collapse;font-size:0.78rem">' + cab + rows + '</table>' : '<div style="font-size:0.74rem">No se reconoció ningún recibo del personal.</div>')
    + omit
    + '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">'
    +   '<button style="' + AGU_BTN + '" onclick="document.getElementById(\'aguPrevOverlay\').remove()">Cancelar</button>'
    +   '<button style="' + AGU_BTN + ';background:#16a34a;color:#fff;border-color:#16a34a" onclick="aguPreviewAplicar()">Guardar</button>'
    + '</div></div>';
  document.body.appendChild(ov);
}

function aguPreviewAplicar() {
  var p = aguPreview, s = aguSem(aguSemActual);
  var val = function (cls, i) { var el = document.querySelector("." + cls + '[data-i="' + i + '"]'); return el ? el.value : ""; };
  var nuevos = {};
  p.det.forEach(function (d, i) {
    var key = val("aguPrevKey", i);
    if (!key) return;
    var cd = p.cands.filter(function (x) { return x.key === key; })[0];
    var sac = parseFloat(val("aguPrevSac", i)), neto = parseFloat(val("aguPrevNeto", i));
    (nuevos[key] = nuevos[key] || []).push({ archivo: d.archivo, pagina: d.pagina, nombre: cd ? cd.nombre : key, sac: isNaN(sac) ? 0 : sac, neto: isNaN(neto) ? 0 : neto });
  });
  Object.keys(nuevos).forEach(function (k) { s.recibos[k] = nuevos[k]; delete s.netoManual[k]; });
  aguSave();
  var ov = document.getElementById("aguPrevOverlay");
  if (ov) ov.remove();
  aguPreview = null;
  renderAguinaldo(aguSemActual);
}

/* ---------- CSV ---------- */
function aguExportarCSV() {
  var c = aguCalc(aguSemActual);
  var cel = function (v) { var s = String(v == null ? "" : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  var rows = [["Aguinaldo " + aguSemLabel(c.sk) + " - Aguinaldo B = 50% del promedio de Sueldo B de " + c.vent.map(aguYmCorto).join(", ") + " (dividido 6)"]];
  rows.push(["Persona"].concat(c.vent.map(function (ym) { return "B " + aguYmCorto(ym); })).concat(["Promedio B", "Aguinaldo B", "SAC recibo", "Neto recibo", "Total a pagar"]));
  c.filas.forEach(function (r) {
    rows.push([r.nombre].concat(r.b).concat([Math.round(r.prom), r.aguB, r.sacRec, r.neto, r.total]));
  });
  rows.push(["TOTAL"].concat(c.vent.map(function (ym, i) { return c.filas.reduce(function (a, r) { return a + (r.b[i] || 0); }, 0); })).concat(["", c.totAguB, "", c.totNeto, c.totTotal]));
  var csv = rows.map(function (r) { return r.map(cel).join(","); }).join("\n");
  var a = document.createElement("a");
  a.href = "data:text/csv;charset=utf-8," + encodeURIComponent("﻿" + csv);
  a.download = "CEOT_Aguinaldo_" + c.sk + ".csv";
  a.click();
}

/* ---------- RECIBOS AGUINALDO B ---------- */
function aguImprimirRecibos() {
  var c = aguCalc(aguSemActual);
  var css = '.pr{font-family:"Segoe UI",Arial,sans-serif;color:#111;padding:1.4cm 2cm;width:21cm;box-sizing:border-box;page-break-after:always}'
    + '.pr:last-child{page-break-after:avoid}'
    + '.pr h1{font-size:13pt;text-align:center;border-bottom:2px solid #111;padding-bottom:6px;margin:0 0 4px}'
    + '.pr .sub{text-align:center;font-size:9pt;color:#555;margin-bottom:14px}'
    + '.pr table{width:100%;border-collapse:collapse;font-size:10pt}'
    + '.pr td,.pr th{padding:5px 8px;border:1px solid #ccc}'
    + '.pr th{background:#f2f2f2;font-size:9pt;text-align:left}'
    + '.pr td.n{text-align:right}'
    + '.pr .tot td{font-weight:700;font-size:12pt;border-top:2px solid #111}'
    + '.pr .nota{font-size:8pt;color:#555;margin-top:6px}'
    + '.pr .firma{margin-top:50px;display:flex;justify-content:space-around;font-size:9pt;text-align:center}';
  var body = "";
  c.filas.forEach(function (r) {
    if (!r.aguB) return;
    var h = '<div class="pr"><h1>CEOT · Aguinaldo B</h1>'
      + '<div class="sub"><b style="font-size:11pt;color:#111">' + premEsc(r.nombre) + '</b><br>Clínica de Traumatología Colón — ' + aguSemLabel(c.sk) + '</div>'
      + '<table><tr><th>Mes (bloque Gastos y Pagos)</th><th style="text-align:right">Sueldo B</th></tr>';
    c.vent.forEach(function (ym, i) { h += '<tr><td>' + premYmNombre(ym) + '</td><td class="n">' + fmt(r.b[i] || 0) + '</td></tr>'; });
    h += '<tr><td>Total 6 meses</td><td class="n">' + fmt(r.sumaB) + '</td></tr>'
      + '<tr><td>Promedio (÷ 6)</td><td class="n">' + fmt(Math.round(r.prom)) + '</td></tr>'
      + '<tr class="tot"><td>AGUINALDO B (50% del promedio)</td><td class="n">' + fmt(r.aguB) + '</td></tr></table>'
      + '<div class="nota">Sueldo B = horas extra y facturación. El aguinaldo del Sueldo A va en el recibo del estudio contable.</div>'
      + '<div class="firma"><div>_______________________<br>Firma</div><div>_______________________<br>Firma CEOT</div></div></div>';
    body += h;
  });
  if (!body) { alert("Nadie tiene aguinaldo B en este período."); return; }
  var w = window.open("", "_blank", "width=900,height=700");
  w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Aguinaldo B ' + c.sk + '</title><style>' + css + '</style></head><body>' + body + '<' + 'script>window.onload=function(){window.print()}<' + '/script></body></html>');
  w.document.close();
}

/* ---------- AVISO EN "TAREAS DE HOY" ---------- */
// En junio y diciembre, si todavía no se subió ningún recibo del estudio.
function aguAvisoTareas() {
  var m = new Date().getMonth() + 1;
  if (m !== 6 && m !== 12) return null;
  var sk = aguSemDefault(), s = aguLoad().semestres[sk];
  var hay = s && s.recibos && Object.keys(s.recibos).some(function (k) { return s.recibos[k].length; });
  if (hay) return null;
  return { ico: "🎁", txt: "Aguinaldo " + aguSemLabel(sk) + ": subir los recibos del estudio (el aguinaldo B ya se calcula solo)", fn: "renderAguinaldo()", lbl: "Abrir" };
}
