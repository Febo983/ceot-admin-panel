// ══════ SEGUIMIENTO DE COBRO (cirugías realizadas ↔ liquidaciones) ══════════
// Pedido de Marcelo, 21/12/2026: "saber qué se pagó y qué está pendiente".
// Cruza dos cosas que ya se suben todos los meses:
//   · Lo REALIZADO: el Excel mensual de cirugías de Estadísticas (reporte
//     "TRAUMATO <mes>" del sistema, post quirófano → 100% se hizo). Trae
//     paciente, profesional que operó, cobertura, prestaciones, fecha y NUN.
//     Al confirmar el import en Estadísticas, además del conteo se guarda la
//     lista de cirugías (cobroGuardarCirugias).
//   · Lo LIQUIDADO: los archivos CEOT (+ ART) del importador de liquidación.
//     Al "Cargar en el Sheet" se guarda, como con REDSOM, cada práctica
//     liquidada de TODAS las coberturas, agrupada por factura + paciente
//     (sin consultas). Ver cobroExtraerLiq() / cobroGuardarLiq().
// El cruce es por paciente (nombre, tolerante a errores de tipeo) + cobertura,
// y la liquidación tiene que ser del mes de la cirugía en adelante. Cada
// cirugía queda: Cobrada · Debitada · Pendiente · Revisar (hay parecidos, no
// seguro) · Particular / no se factura. Lo que no cruza solo se vincula o se
// marca a mano (cobro_man).
//
// Lo que se guarda (localStorage + syncPush; solo el admin):
//   cobro_cx_idx            lista de meses de cirugías ("AAAA-MM")
//   cobro_cx_<AAAA-MM>      cirugías de ese mes (en partes si es grande)
//   cobro_liq_idx           lista de liquidaciones ("noviembre-2026", …)
//   cobro_liq_<periodo>     prácticas liquidadas de esa liquidación (en partes)
//   cobro_man               vínculos / marcas a mano, por id de cirugía
// Hay datos de pacientes: por eso por ahora es solo del panel admin (el
// guardado compartido lo lee cualquier sesión válida, así que no se muestra
// en el portal de los profesionales).

var COBRO_CX_IDX = "cobro_cx_idx";
var COBRO_LIQ_IDX = "cobro_liq_idx";
var COBRO_MAN = "cobro_man";
var COBRO_PARTE_MAX = 40000;          // caracteres por clave del guardado compartido
var COBRO_STOP = { DE: 1, DEL: 1, LA: 1, LAS: 1, LOS: 1, Y: 1, E: 1, VDA: 1 };
var COBRO_EST = {
  cob:  { lbl: "Cobradas",       col: "#2f7d4f", txt: "Liquidada con importe a favor" },
  deb:  { lbl: "Debitadas",      col: "#b13a2c", txt: "Se liquidó pero el débito se la llevó (neto ≤ 0)" },
  pend: { lbl: "Pendientes",     col: "#c98a1b", txt: "No aparece en ninguna liquidación cargada" },
  rev:  { lbl: "Revisar",        col: "#6a4fb3", txt: "Hay liquidaciones parecidas pero no seguras: vincular a mano" },
  part: { lbl: "Particular / no se factura", col: "#8a8a7a", txt: "Particular o marcada a mano como que no se factura" }
};
var COBRO_ORDEN = ["pend", "rev", "cob", "deb", "part"];
var _cobroVista = { mes: "", prof: "", os: "", est: {}, q: "", abierto: "" };
var _cobroPulled = {};
var _cobroMsg = "";

function cobroEsc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function cobroNorm(s) { return String(s == null ? "" : s).toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim(); }
function cobroFmt(n) { return "$ " + Math.round(n || 0).toLocaleString("es-AR"); }
var COBRO_MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
var COBRO_MESES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
function cobroYmTxt(ym) { var p = String(ym || "").split("-"); return p.length === 2 ? COBRO_MESES[+p[1] - 1] + " " + p[0] : String(ym || ""); }
// "noviembre-2026" → "202611" (para ordenar liquidaciones).
function cobroPerOrden(per) {
  var m = /^([a-zñ]+)-(\d{4})$/.exec(String(per || ""));
  if (!m) return "000000";
  var i = COBRO_MESES_LARGO.indexOf(m[1]);
  return m[2] + String(i + 1).padStart(2, "0");
}
function cobroPerTxt(per) { var o = cobroPerOrden(per); return o === "000000" ? String(per || "") : cobroYmTxt(o.slice(0, 4) + "-" + o.slice(4)); }

// ── Guardado en partes ──────────────────────────────────────────────────
// Una liquidación entera puede pesar más de lo que conviene mandar en una
// sola clave: se guarda base = { partes:n, …meta } y base_p0..p(n-1).
function cobroGuardarLotes(base, items, meta) {
  var partes = [], cur = [], largo = 2;
  items.forEach(function (it) {
    var s = JSON.stringify(it).length + 1;
    if (cur.length && largo + s > COBRO_PARTE_MAX) { partes.push(cur); cur = []; largo = 2; }
    cur.push(it); largo += s;
  });
  if (cur.length || !partes.length) partes.push(cur);
  var m = {}; Object.keys(meta || {}).forEach(function (k) { m[k] = meta[k]; });
  m.partes = partes.length; m.n = items.length; m.ts = new Date().toISOString();
  var previas = 0;
  try { previas = (JSON.parse(localStorage.getItem(base) || "{}") || {}).partes || 0; } catch (e) {}
  partes.forEach(function (p, i) { localStorage.setItem(base + "_p" + i, JSON.stringify(p)); });
  for (var j = partes.length; j < previas; j++) localStorage.removeItem(base + "_p" + j);
  localStorage.setItem(base, JSON.stringify(m));
  if (typeof syncPush === "function") {
    partes.forEach(function (p, i) { syncPush(base + "_p" + i); });
    syncPush(base);
  }
  return m;
}
function cobroLeerLotes(base) {
  var meta = null;
  try { meta = JSON.parse(localStorage.getItem(base) || "null"); } catch (e) {}
  if (!meta) return null;
  var items = [], faltan = 0;
  for (var i = 0; i < (meta.partes || 0); i++) {
    var p = null;
    try { p = JSON.parse(localStorage.getItem(base + "_p" + i) || "null"); } catch (e) {}
    if (Array.isArray(p)) items = items.concat(p); else faltan++;
  }
  return { meta: meta, items: items, faltan: faltan };
}
function cobroIdx(clave) {
  try { var a = JSON.parse(localStorage.getItem(clave) || "[]"); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function cobroIdxAgregar(clave, v) {
  var a = cobroIdx(clave);
  if (a.indexOf(v) === -1) { a.push(v); a.sort(); localStorage.setItem(clave, JSON.stringify(a)); }
  if (typeof syncPush === "function") syncPush(clave);
}
function cobroIdxQuitar(clave, v) {
  var a = cobroIdx(clave).filter(function (x) { return x !== v; });
  localStorage.setItem(clave, JSON.stringify(a));
  if (typeof syncPush === "function") syncPush(clave);
}

// Trae del guardado compartido índices + todas sus partes (una vez por sesión
// cada clave). Un índice remoto se UNE con el local, así un pull viejo no
// borra un mes recién importado en esta PC.
function cobroPull(onCambio) {
  if (typeof syncPull !== "function") return;
  var pullUna = function (clave, cb) {
    if (_cobroPulled[clave]) return;
    _cobroPulled[clave] = true;
    syncPull(clave, cb);
  };
  var pullLotes = function (base) {
    pullUna(base, function () {
      var m = null; try { m = JSON.parse(localStorage.getItem(base) || "null"); } catch (e) {}
      for (var i = 0; m && i < (m.partes || 0); i++) { _cobroPulled[base + "_p" + i] = false; pullUna(base + "_p" + i, onCambio); }
      onCambio();
    });
    var m0 = null; try { m0 = JSON.parse(localStorage.getItem(base) || "null"); } catch (e) {}
    for (var i = 0; m0 && i < (m0.partes || 0); i++) pullUna(base + "_p" + i, onCambio);
  };
  [[COBRO_CX_IDX, "cobro_cx_"], [COBRO_LIQ_IDX, "cobro_liq_"]].forEach(function (par) {
    var antes = cobroIdx(par[0]);
    antes.forEach(function (v) { pullLotes(par[1] + v); });
    pullUna(par[0], function () {
      var remoto = cobroIdx(par[0]);
      var union = remoto.slice();
      antes.forEach(function (v) { if (union.indexOf(v) === -1) union.push(v); });
      union.sort();
      if (union.length !== remoto.length) {
        localStorage.setItem(par[0], JSON.stringify(union));
        if (typeof syncPush === "function") syncPush(par[0]);
      }
      union.forEach(function (v) { pullLotes(par[1] + v); });
      onCambio();
    });
  });
  pullUna(COBRO_MAN, onCambio);
}

// ── Lo REALIZADO: cirugías del Excel de Estadísticas ─────────────────────
// grupos = salida de estParsearCirugias() (estadisticas.js).
function cobroFechaIso(s) {
  var m = /(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/.exec(String(s || ""));
  return m ? m[3] + "-" + String(m[2]).padStart(2, "0") + "-" + String(m[1]).padStart(2, "0") : "";
}
function cobroCirugiasDeGrupos(grupos, ym) {
  var vistos = {};
  return (grupos || []).filter(function (g) {
    return g.pac && (typeof estKeyDeMedico !== "function" || estKeyDeMedico(g.prof) !== "FERNANDEZ");
  }).map(function (g) {
    var f = cobroFechaIso(g.fecha);
    var id = ym + "|" + cobroNorm(g.pac) + "|" + f;
    var n = 2; while (vistos[id]) id = ym + "|" + cobroNorm(g.pac) + "|" + f + "#" + (n++);
    vistos[id] = 1;
    var mSig = /^\(([^)]+)\)\s*(.*)$/.exec(g.inst || "");
    return {
      id: id, ym: ym, f: f, pac: String(g.pac).trim(),
      prof: g.prof ? (typeof estKeyDeMedico === "function" ? estKeyDeMedico(g.prof) : cobroNorm(g.prof)) : "",
      inst: String(g.inst || "").trim(), sig: mSig ? mSig[1].trim() : (/PARTICULAR/i.test(g.inst || "") ? "PARTICULAR" : ""),
      nun: g.nun, pr: (g.pr || []).slice(0, 4).map(function (t) { return String(t).slice(0, 60); })
    };
  });
}
function cobroGuardarCirugias(ym, grupos) {
  if (!/^\d{4}-\d{2}$/.test(ym)) return { n: 0 };
  var items = cobroCirugiasDeGrupos(grupos, ym);
  if (!items.length) return { n: 0 };
  try {
    cobroGuardarLotes("cobro_cx_" + ym, items, { ym: ym });
    cobroIdxAgregar(COBRO_CX_IDX, ym);
  } catch (e) { return { n: 0, error: e.message }; }
  return { n: items.length, ym: ym };
}

// ── Lo LIQUIDADO: archivos CEOT / ART ────────────────────────────────────
// registros = mismo shape que leerRegistrosCeot() (importar-liquidacion.js).
// Se agrupa por factura + paciente (DNI o nombre), sin consultas.
var COBRO_RE_CONSULTA = /CONSULTA|ATENCION\s+MEDICA/i;
function cobroExtraerLiq(registros, src) {
  var grupos = {}, orden = [];
  (registros || []).forEach(function (reg) {
    if (!reg || !reg.importe) return;
    if (COBRO_RE_CONSULTA.test(reg.practicaDesc || "")) return;
    var pac = String(reg.pacienteNombre || "").trim(), dni = String(reg.pacienteDni || "").replace(/\D/g, "");
    if (!pac && !dni) return;
    var k = src + "|" + (reg.factura || "") + "|" + (dni || cobroNorm(pac)) + "|" + (reg.pPerio || "");
    var g = grupos[k];
    if (!g) {
      g = grupos[k] = { k: k, src: src, fac: reg.factura || "", os: String(reg.os || "").trim(), dni: dni, pac: pac,
        fp: /^\d{6}$/.test(reg.fPerio) ? reg.fPerio : "", pp: /^\d{6}$/.test(reg.pPerio) ? reg.pPerio : "",
        prof: "", roles: [], hon: 0, gas: 0, deb: 0, pr: "" };
      if (reg.fecha) g.fe = reg.fecha;          // fecha exacta (solo del PDF DPR)
      orden.push(k);
    }
    var obs = String(reg.obs || "").toUpperCase(), imp = Math.abs(reg.importe) * (reg.importe < 0 ? -1 : 1);
    if (obs.indexOf("DEB") !== -1) g.deb += imp;
    else if (obs.indexOf("GAS") !== -1) g.gas += imp;
    else g.hon += imp;
    var rol = String(reg.rol || "").trim().toUpperCase();
    if (rol && g.roles.indexOf(rol) === -1) g.roles.push(rol);
    if (reg.profNombre && (rol === "ESP" || !g.prof)) g.prof = String(reg.profNombre).trim();
    var d = String(reg.practicaDesc || "").trim();
    if (d && (!g.pr || (/NUN/i.test(d) && !/NUN/i.test(g.pr)))) g.pr = d.slice(0, 50);
    if (!g.pac && pac) g.pac = pac;
  });
  return orden.map(function (k) {
    var g = grupos[k];
    g.hon = Math.round(g.hon * 100) / 100; g.gas = Math.round(g.gas * 100) / 100; g.deb = Math.round(g.deb * 100) / 100;
    g.roles = g.roles.join("+");
    return g;
  });
}

// Archivo ART: primero se prueba el formato crudo (mismas columnas que CEOT);
// si no, se buscan las columnas por nombre. El importe neto es la columna P
// (la misma que suma el importador) salvo que haya un encabezado TOTAL.
function cobroRegistrosArt(rows) {
  if (!rows || !rows.length) return [];
  try {
    if (typeof registrosDesdeXLSXCrudo === "function") {
      var r = registrosDesdeXLSXCrudo(rows);
      if (r.some(function (x) { return x.pacienteNombre || x.pacienteDni; })) return r;
    }
  } catch (e) {}
  var hi = -1, hdr = [];
  for (var i = 0; i < Math.min(6, rows.length); i++) {
    var h = (rows[i] || []).map(function (x) { return cobroNorm(x).replace(/\s+/g, ""); });
    if (h.some(function (t) { return /PACIENTE|NOMBRE|APELLIDO|ACCIDENTADO/.test(t); })) { hi = i; hdr = h; break; }
  }
  if (hi === -1) throw new Error("el archivo ART no trae columna de paciente");
  var col = function (re) { for (var c = 0; c < hdr.length; c++) if (re.test(hdr[c])) return c; return -1; };
  var iNom = col(/NOMBREYAPELLIDO|APELLIDOYNOMBRE|ACCIDENTADO|NOMBRE/), iPac = col(/^PACIENTE|DNI|DOCUMENTO/);
  if (iNom === -1) iNom = iPac;
  var iTot = col(/^TOTAL/); if (iTot === -1) iTot = 15;
  var iFac = col(/NROF|FACTURA/), iInst = col(/^INST|ENTIDAD|^ART$|ASEGURADORA/), iF = col(/F\.?PERIO/), iP = col(/P\.?PERIO/);
  var iPrac = col(/^CA$|PRACTICA|PRESTACION|DESCRIP/), iProf = col(/REALIZA|PROFESIONAL/);
  var num = function (v) { return typeof v === "number" ? v : (typeof parsearMontoImp === "function" ? parsearMontoImp(v) : parseFloat(String(v || "").replace(/\./g, "").replace(",", "."))) || 0; };
  var out = [];
  for (var r2 = hi + 1; r2 < rows.length; r2++) {
    var row = rows[r2]; if (!row) continue;
    var imp = num(row[iTot]); if (!imp) continue;
    var nom = String(row[iNom] == null ? "" : row[iNom]).trim();
    var dni = iPac !== -1 && iPac !== iNom ? String(row[iPac] || "").replace(/\D/g, "") : "";
    var mDni = /^(\d{6,})\s+(.*)$/.exec(nom); if (mDni) { dni = dni || mDni[1]; nom = mDni[2]; }
    var fac = iFac !== -1 ? String(row[iFac] || "").trim().split(/\s+/).join("-") : "";
    out.push({ factura: fac, os: iInst !== -1 ? String(row[iInst] || "").trim() : "ART", pacienteNombre: nom, pacienteDni: dni,
      fPerio: iF !== -1 ? String(row[iF] || "").trim() : "", pPerio: iP !== -1 ? String(row[iP] || "").trim() : "",
      practicaDesc: iPrac !== -1 ? String(row[iPrac] || "").trim() : "", profNombre: iProf !== -1 ? String(row[iProf] || "").trim() : "",
      rol: "", obs: "", importe: imp });
  }
  return out;
}

// PDF "DETALLE DE PRACTICAS" de la cuenta ART (DPR9008G<AAAAMM>.pdf): trae
// factura, paciente con DNI, FECHA de la práctica e importes por columna. Se
// lee con el mismo lector que REDSOM (redsomPdfAPaginas / redsomPdfParsear;
// probado con el de octubre/2026: 39 prácticas, el total da igual que el pie).
// El de la cuenta CEOT (DPR9042P…) NO se usa acá: repite lo del .txt.
function cobroDprARegistros(filas) {
  var out = [];
  (filas || []).forEach(function (f) {
    var m = /^(\d{2})\/(\d{2})\/(\d{2})$/.exec(String(f.fecha || ""));
    var base = { factura: f.factura, os: f.os, pacienteNombre: f.paciente, pacienteDni: f.dni,
      pPerio: m ? "20" + m[3] + m[2] : "", fPerio: "", fecha: m ? "20" + m[3] + "-" + m[2] + "-" + m[1] : "",
      practicaDesc: f.practica, profNombre: "", rol: "" };
    [["hon", "HONORARIOS"], ["gas", "GAS. EQUIPO"], ["debHon", "DEB. HONORARIOS"], ["debGas", "DEB. GASTOS"]].forEach(function (par) {
      var v = f[par[0]] || 0;
      if (!v) return;
      var r = {}; Object.keys(base).forEach(function (k) { r[k] = base[k]; });
      r.obs = par[1]; r.importe = v;
      out.push(r);
    });
  });
  return out;
}
function cobroEsDprCeot(nombre) { return /9042/.test(String(nombre || "")); }
async function cobroLeerDpr(file) {
  if (cobroEsDprCeot(file.name)) throw new Error("es el DPR de la cuenta CEOT (9042): eso ya viene en el .txt — para el cruce va el de ART (9008)");
  if (!window.pdfjsLib || typeof redsomPdfAPaginas !== "function") throw new Error("no está el lector de PDF — recargá la página");
  var filas = redsomPdfParsear(await redsomPdfAPaginas(file));
  if (!filas.length) throw new Error("no encontré prácticas en el PDF (¿es un DETALLE DE PRACTICAS?)");
  return cobroExtraerLiq(cobroDprARegistros(filas), "A");
}

// Mes de liquidación probable: el F.PERIO (facturación) más nuevo. Ojo: el
// P.PERIO es el mes de la PRÁCTICA, que puede ser meses antes.
function cobroUltimaFacturacion(items) {
  var max = "";
  (items || []).forEach(function (it) { if (it.fp && it.fp > max) max = it.fp; });
  return max;
}
// Del nombre del archivo: "10-2026-4042.TXT" → 202610; "DPR9008G202610.pdf" → 202610.
function cobroMesDeNombre(nombre) {
  var n = String(nombre || ""), m = /(?:^|[^\d])(\d{1,2})-(20\d{2})(?:[^\d]|$)/.exec(n);
  if (m && +m[1] >= 1 && +m[1] <= 12) return m[2] + String(m[1]).padStart(2, "0");
  m = /[A-Z](20\d{2})(0[1-9]|1[0-2])(?:[^\d]|$)/i.exec(n);
  return m ? m[1] + m[2] : "";
}

// periodo: "noviembre-2026" (el mes de liquidación que eligió el importador).
// Reimportar el mismo período reemplaza lo guardado (no duplica).
// opts.conservarDpr (importador): si lo que se carga no trae nada de ART y el
// período ya tenía el Detalle ART traído solo del Buzón, ese detalle se conserva.
function cobroGuardarLiq(periodo, items, opts) {
  periodo = String(periodo || "").trim().toLowerCase();
  if (!items || !items.length) return { n: 0 };
  if (!/^[a-zñ]+-\d{4}$/.test(periodo)) {
    var top = cobroUltimaFacturacion(items);
    if (!top) return { n: 0, error: "no se pudo saber el período de la liquidación" };
    periodo = COBRO_MESES_LARGO[+top.slice(4, 6) - 1] + "-" + top.slice(0, 4);
  }
  var meta = { per: periodo };
  if (opts && opts.conservarDpr && !items.some(function (it) { return it.src === "A"; })) {
    var prev = cobroLeerLotes("cobro_liq_" + periodo);
    if (prev && prev.meta && prev.meta.dpr && !prev.faltan) {
      items = items.concat(prev.items.filter(function (it) { return it.src === "A"; }));
      meta.dpr = prev.meta.dpr; meta.dprArchivo = prev.meta.dprArchivo;
    }
  }
  try {
    cobroGuardarLotes("cobro_liq_" + periodo, items, meta);
    cobroIdxAgregar(COBRO_LIQ_IDX, periodo);
  } catch (e) { return { n: 0, error: e.message }; }
  var tot = items.reduce(function (s, it) { return s + it.hon + it.gas - it.deb; }, 0);
  return { n: items.length, periodo: periodo, total: tot };
}

// ── Detalle ART automático desde el Buzón ──────────────────────────────
// Pedido de Marcelo, 21/12/2026: que el DPR de ART (cuenta 9008G) no haya que
// ir a buscarlo. Cada vez que el panel revisa el Buzón (bzSondear), si hay un
// DPR 9008G que todavía no está en el Seguimiento de cobro, se lee y se guarda
// en la liquidación que le corresponde, reemplazando lo de ART que hubiera y
// dejando lo de CEOT (.txt). Es la misma correspondencia que usa el importador:
// el DPR del mes N va con la pestaña N+1 (DLQ/DPR 202610 → "noviembre-2026").
var _cobroDprCorriendo = false;
var _cobroDprEstado = "";
function cobroPeriodoDeDpr(per) {
  var t = +String(per).slice(0, 4) * 12 + (+String(per).slice(4, 6));   // mes siguiente
  return COBRO_MESES_LARGO[t % 12] + "-" + Math.floor(t / 12);
}
function cobroFirmaBuzon(l) { return (l.proc || "") + "|" + (l.bytes || "") + "|" + (l.archivo || ""); }
// Pull de una clave con aviso de si el servidor contestó (para no pisar lo
// guardado en otra PC con una copia local vieja).
function cobroPullSeguro(clave) {
  return new Promise(function (res) {
    if (typeof syncPull !== "function") return res(true);
    var listo = false, fin = function (ok) { if (!listo) { listo = true; res(ok); } };
    syncPull(clave, null, null, function () { fin(true); });
    setTimeout(function () { fin(false); }, 21000);
  });
}
async function cobroDprAuto() {
  if (_cobroDprCorriendo) return;
  if (typeof AUTH_TOKEN === "undefined" || !AUTH_TOKEN || AUTH_ROLE !== "admin") return;
  if (typeof buzonDatos === "undefined" || !buzonDatos || typeof bzPedir !== "function") return;
  if (!window.pdfjsLib || typeof redsomPdfAPaginas !== "function") return;
  var lista = (buzonDatos.liq || []).filter(function (l) { return l.cta === "9008G" && l.tipo === "DPR" && /^\d{6}$/.test(l.per || ""); });
  var metaDe = function (base) { try { return JSON.parse(localStorage.getItem(base) || "null"); } catch (e) { return null; } };
  var faltan = lista.filter(function (l) { var m = metaDe("cobro_liq_" + cobroPeriodoDeDpr(l.per)); return !m || m.dpr !== cobroFirmaBuzon(l); });
  if (!faltan.length) return;
  _cobroDprCorriendo = true;
  var hechos = [];
  try {
    for (var i = 0; i < faltan.length; i++) {
      var l = faltan[i], periodo = cobroPeriodoDeDpr(l.per), base = "cobro_liq_" + periodo, firma = cobroFirmaBuzon(l);
      try {
        // Primero lo que haya en el guardado compartido (índice, base y partes).
        if (!(await cobroPullSeguro(COBRO_LIQ_IDX)) || !(await cobroPullSeguro(base))) continue;
        var m = metaDe(base);
        if (m && m.dpr === firma) continue;   // ya lo trajo otra PC
        var ok = true;
        for (var p = 0; m && p < (m.partes || 0); p++) ok = (await cobroPullSeguro(base + "_p" + p)) && ok;
        if (!ok) continue;
        var prev = cobroLeerLotes(base);
        if (prev && prev.faltan) continue;
        var j = await bzPedir({ accion: "bzliq", id: l.per + "|" + l.cta + "|" + l.tipo });
        var bin = atob(j.b64), u8 = new Uint8Array(bin.length);
        for (var k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
        var nombre = j.name || l.archivo || ("DPR9008G" + l.per + ".pdf");
        var nuevos = await cobroLeerDpr(new File([u8], nombre, { type: "application/pdf" }));
        var items = (prev ? prev.items : []).filter(function (it) { return it.src !== "A"; }).concat(nuevos);
        cobroGuardarLotes(base, items, { per: periodo, dpr: firma, dprArchivo: nombre });
        cobroIdxAgregar(COBRO_LIQ_IDX, periodo);
        hechos.push(cobroPerTxt(periodo) + " (" + nuevos.length + " práct.)");
      } catch (e) {
        _cobroDprEstado = "⚠ No se pudo traer el Detalle ART " + l.per + " del Buzón: " + e.message;
      }
    }
  } finally { _cobroDprCorriendo = false; }
  if (hechos.length) {
    _cobroDprEstado = "📬 Detalle ART traído solo del Buzón: " + hechos.join(", ") + ".";
    if (document.getElementById("cobroRoot")) cobroPintar();
  }
}

// ── Cruce ───────────────────────────────────────────────────────────────
function cobroTokens(s) {
  return cobroNorm(s).replace(/[^A-Z ]+/g, " ").split(" ").filter(function (t) { return t.length >= 2 && !COBRO_STOP[t]; });
}
// El Excel de cirugías trae "APELLIDO, NOMBRE (DNI)", pero corta el texto a
// 40 caracteres: con nombres largos queda "(12345" — eso es un DNI PARCIAL.
function cobroDniDe(s) {
  var m = /\((\d{6,9})\)/.exec(String(s || "")) || /(?:^|\D)(\d{7,9})(?:\D|$)/.exec(String(s || ""));
  return m ? m[1] : "";
}
function cobroDniParcial(s) { var m = /\((\d{3,8})\s*$/.exec(String(s || "").trim()); return m ? m[1] : ""; }
// Distancia de edición ≤ 1 (un error de tipeo), sin calcular la matriz entera.
function cobroCasiIgual(a, b) {
  if (a === b) return true;
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  var i = 0, j = 0, dif = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++dif > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return dif + (a.length - i) + (b.length - j) <= 1;
}
// Cuántos tokens del nombre más corto están en el otro.
function cobroComunes(ta, tb) {
  var usados = {}, n = 0;
  ta.forEach(function (t) {
    for (var j = 0; j < tb.length; j++) if (!usados[j] && cobroCasiIgual(t, tb[j])) { usados[j] = 1; n++; return; }
  });
  return n;
}
function cobroOsClave(s) { return cobroNorm(s).replace(/[^A-Z0-9]/g, ""); }
function cobroOsCompat(cx, it) {
  var a = cobroOsClave(cx.sig), b = cobroOsClave(it.os);
  if (!a || !b) return false;
  if (a.indexOf(b) === 0 || b.indexOf(a) === 0) return true;
  return a.length >= 4 && b.length >= 4 && a.slice(0, 4) === b.slice(0, 4);
}
function cobroEsArt(cx) { return /ART$/i.test(cx.sig || "") || /\bART\b|ASOCIART/i.test(cx.inst || ""); }
function cobroEsParticular(cx) { return /PARTICULAR/i.test(cx.sig + " " + cx.inst); }

// Carga todo lo guardado y arma, para cada cirugía, las liquidaciones que le
// tocan. Cada práctica liquidada va a UNA sola cirugía: la de mejor parecido
// de nombre, con cobertura compatible y del mes de la cirugía (–1) o antes
// que la facturación.
function cobroDatos() {
  var cxs = [], liqs = [], faltan = 0, man = {};
  cobroIdx(COBRO_CX_IDX).forEach(function (ym) {
    var L = cobroLeerLotes("cobro_cx_" + ym); if (!L) return;
    faltan += L.faltan; cxs = cxs.concat(L.items);
  });
  var pers = cobroIdx(COBRO_LIQ_IDX).slice().sort(function (a, b) { return cobroPerOrden(a) < cobroPerOrden(b) ? -1 : 1; });
  pers.forEach(function (per) {
    var L = cobroLeerLotes("cobro_liq_" + per); if (!L) return;
    faltan += L.faltan;
    L.items.forEach(function (it) { it.per = per; it.uid = per + "|" + it.k; liqs.push(it); });
  });
  try { man = JSON.parse(localStorage.getItem(COBRO_MAN) || "{}") || {}; } catch (e) {}

  var porToken = {}, porDni = {}, liqPorUid = {};
  liqs.forEach(function (it) {
    it.toks = cobroTokens(it.pac);
    liqPorUid[it.uid] = it;
    it.toks.forEach(function (t) { (porToken[t] = porToken[t] || []).push(it); });
    if (it.dni) (porDni[it.dni] = porDni[it.dni] || []).push(it);
  });
  var cxPorId = {};
  cxs.forEach(function (cx) {
    cx.toks = cobroTokens(cx.pac); cx.dni = cobroDniDe(cx.pac); cx.dniP = cx.dni ? "" : cobroDniParcial(cx.pac);
    cx.liq = []; cx.parec = []; cxPorId[cx.id] = cx;
  });

  // Vínculos a mano primero: esas prácticas ya no se reparten solas.
  var tomado = {};
  Object.keys(man).forEach(function (id) {
    var m = man[id], cx = cxPorId[id];
    if (!cx || !m || !m.liq) return;
    m.liq.forEach(function (uid) { var it = liqPorUid[uid]; if (it) { tomado[uid] = 1; cx.liq.push(it); cx.manual = true; } });
  });

  // Candidatos por token del apellido/nombre (o DNI).
  var mejor = {};   // uid → { cx, puntaje }
  cxs.forEach(function (cx) {
    if (man[cx.id] && man[cx.id].liq) return;
    var cand = {};
    cx.toks.forEach(function (t) { (porToken[t] || []).forEach(function (it) { cand[it.uid] = it; }); });
    if (cx.dni) (porDni[cx.dni] || []).forEach(function (it) { cand[it.uid] = it; });
    var cxYm = cx.ym.replace("-", ""), cxMes = +cxYm.slice(0, 4) * 12 + +cxYm.slice(4);
    var mesDe = function (p) { return +p.slice(0, 4) * 12 + +p.slice(4); };
    Object.keys(cand).forEach(function (uid) {
      var it = cand[uid];
      if (tomado[uid]) return;
      // P.PERIO = mes de la práctica (en el TXT real de octubre/2026 siempre
      // es ≤ F.PERIO, el mes de facturación): tiene que ser el de la cirugía,
      // con un mes de margen. Sin P.PERIO, que la facturación no sea anterior.
      var dist;
      if (it.pp) { dist = Math.abs(mesDe(it.pp) - cxMes); if (dist > 1) return; }
      else if (it.fp) { dist = mesDe(it.fp) - cxMes; if (dist < -1) return; dist = Math.abs(dist); }
      else dist = 3;
      var comunes = cobroComunes(cx.toks, it.toks), minLen = Math.min(cx.toks.length, it.toks.length);
      var dniOk = (cx.dni && it.dni && cx.dni === it.dni) || (cx.dniP && it.dni && it.dni.indexOf(cx.dniP) === 0);
      // Con DNI de los dos lados y distinto, es otra persona (aunque se llame igual).
      if (!dniOk && it.dni && (cx.dni || cx.dniP)) return;
      var osOk = cobroOsCompat(cx, it) || (cobroEsArt(cx) && it.src === "A");
      // Seguro: DNI igual; o todas las palabras del nombre más corto (≥ 2);
      // o, con la misma cobertura, todas menos una si el apellido (primera
      // palabra) arranca igual — "RODRIGUEZ ANA LAURA" / "RODRIGES ANA LAURA".
      var mismoInicio = cx.toks[0] && it.toks[0] && cx.toks[0].slice(0, 4) === it.toks[0].slice(0, 4);
      var seguro = dniOk || (comunes >= 2 && comunes === minLen)
        || (osOk && comunes >= 2 && comunes >= minLen - 1 && mismoInicio)
        || (minLen === 1 && comunes === 1 && osOk && cx.toks.length === it.toks.length)
        || (it.fe && it.fe === cx.f && osOk && comunes >= 1 && mismoInicio);
      if (!seguro) {
        if (comunes >= 1 && (osOk || comunes >= 2)) cx.parec.push(it);
        return;
      }
      // Puntaje: nombre, cobertura, y cercanía entre cirugía y práctica.
      var mismaFecha = it.fe && cx.f && it.fe === cx.f;
      var p = (dniOk ? 100 : 0) + comunes * 10 + (osOk ? 20 : 0) + (mismaFecha ? 30 : 0) - dist * 5;
      if (!mejor[uid] || p > mejor[uid].p) mejor[uid] = { cx: cx, p: p, osOk: osOk };
    });
  });
  Object.keys(mejor).forEach(function (uid) {
    var it = liqPorUid[uid], m = mejor[uid];
    m.cx.liq.push(it);
    if (!m.osOk) m.cx.otraOs = true;
    tomado[uid] = 1;
  });

  cxs.forEach(function (cx) {
    cx.parec = cx.parec.filter(function (it) { return !tomado[it.uid]; }).slice(0, 6);
    var m = man[cx.id] || {};
    cx.hon = cx.liq.reduce(function (s, it) { return s + it.hon; }, 0);
    cx.gas = cx.liq.reduce(function (s, it) { return s + it.gas; }, 0);
    cx.deb = cx.liq.reduce(function (s, it) { return s + it.deb; }, 0);
    cx.neto = cx.hon + cx.gas - cx.deb;
    if (m.est === "part") cx.est = "part";
    else if (m.est === "cob") cx.est = "cob";
    else if (cx.liq.length) cx.est = cx.neto > 0.5 ? "cob" : "deb";
    else if (cobroEsParticular(cx)) cx.est = "part";
    else cx.est = cx.parec.length ? "rev" : "pend";
    cx.nota = m.nota || "";
    cx.marca = m.est || (m.liq ? "vinc" : "");
    cx.dias = cx.f ? Math.max(0, Math.round((Date.now() - new Date(cx.f + "T00:00:00").getTime()) / 86400000)) : null;
  });
  var sinCx = liqs.filter(function (it) { return !tomado[it.uid]; });
  return { cxs: cxs, liqs: liqs, sinCx: sinCx, pers: pers, meses: cobroIdx(COBRO_CX_IDX), faltan: faltan };
}

// Estimado de lo que falta cobrar, con el arancel del convenio de esa
// cobertura para la complejidad NUN (total del equipo). Solo si el convenio
// se identifica sin dudas.
function cobroEstimado(cx) {
  if (cx.nun == null || typeof CONV === "undefined") return null;
  if (!CONV && typeof convLeerLocal === "function") convLeerLocal();
  if (!CONV || !CONV.os || typeof convNorm !== "function") return null;
  var nombre = convNorm(String(cx.inst || "").replace(/^\([^)]*\)\s*/, "")), sig = convNorm(cx.sig);
  var hits = CONV.os.filter(function (o) {
    var n = convNorm(o.os);
    if (!n || !o.nun) return false;
    return n === nombre || n === sig || (nombre.length >= 4 && (n.indexOf(nombre) === 0 || nombre.indexOf(n) === 0));
  });
  if (hits.length !== 1) return null;
  var f = hits[0].nun[String(cx.nun)];
  if (!f) return null;
  var v = f[3] != null ? f[3] : f[0];
  return v ? { v: v, os: hits[0].os } : null;
}

// ── Marcas a mano ───────────────────────────────────────────────────────
function cobroManGuardar(fn) {
  var man = {};
  try { man = JSON.parse(localStorage.getItem(COBRO_MAN) || "{}") || {}; } catch (e) {}
  fn(man);
  localStorage.setItem(COBRO_MAN, JSON.stringify(man));
  if (typeof syncPush === "function") syncPush(COBRO_MAN);
  cobroPintar();
}
function cobroMarcar(id, est) {
  cobroManGuardar(function (man) {
    var m = man[id] || {};
    if (est) { m.est = est; delete m.liq; } else { delete m.est; delete m.liq; }
    m.ts = new Date().toISOString();
    if (!m.est && !m.liq && !m.nota) delete man[id]; else man[id] = m;
  });
}
function cobroVincular(id, uid) {
  cobroManGuardar(function (man) {
    var m = man[id] || {};
    delete m.est;
    m.liq = (m.liq || []).filter(function (u) { return u !== uid; }).concat([uid]);
    m.ts = new Date().toISOString();
    man[id] = m;
  });
}
function cobroNota(id, txt) {
  var man = {};
  try { man = JSON.parse(localStorage.getItem(COBRO_MAN) || "{}") || {}; } catch (e) {}
  var m = man[id] || {};
  m.nota = String(txt || "").trim(); m.ts = new Date().toISOString();
  if (!m.est && !m.liq && !m.nota) delete man[id]; else man[id] = m;
  localStorage.setItem(COBRO_MAN, JSON.stringify(man));
  if (typeof syncPush === "function") syncPush(COBRO_MAN);
}
// Los ids viajan por data-* (llevan "|" y nombres con apóstrofes).
function cobroAccion(el) {
  var id = el.getAttribute("data-id"), acc = el.getAttribute("data-acc");
  if (acc === "abrir") { _cobroVista.abierto = _cobroVista.abierto === id ? "" : id; cobroPintar(); return; }
  if (acc === "vinc") { cobroVincular(id, el.getAttribute("data-uid")); return; }
  if (acc === "nota") { cobroNota(id, el.value); return; }
  cobroMarcar(id, acc === "quitar" ? "" : acc);
}

// ── Carga directa (meses anteriores) ───────────────────────────────────
// Para completar meses viejos sin pasar por "Cargar en el Sheet" ni pisar el
// conteo de Estadísticas: solo guarda el detalle para este cruce.
async function cobroSubirLiquidacion(input) {
  var files = Array.prototype.slice.call(input.files || []);
  input.value = "";
  if (!files.length) return;
  var esArt = function (f) { return /ART/i.test(f.name) && !/CEOT/i.test(f.name); };
  // Si vino el DPR de ART (PDF), el .xlsx/.csv de ART sobra: tienen lo mismo.
  var hayDpr = files.some(function (f) { return /\.pdf$/i.test(f.name); });
  if (hayDpr) files = files.filter(function (f) { return /\.pdf$/i.test(f.name) || !esArt(f); });
  var items = [], errores = [];
  for (var i = 0; i < files.length; i++) {
    var f = files[i];
    try {
      if (/\.pdf$/i.test(f.name)) {
        items = items.concat(await cobroLeerDpr(f));
      } else if (esArt(f)) {
        var rowsA = await leerXLSX(f, { csvTexto: true });
        items = items.concat(cobroExtraerLiq(cobroRegistrosArt(rowsA), "A"));
      } else {
        items = items.concat(cobroExtraerLiq(await leerRegistrosCeot(f), "C"));
      }
    } catch (e) { errores.push(f.name + ": " + e.message); }
  }
  if (!items.length) { alert("No encontré prácticas liquidadas en " + (files.length > 1 ? "esos archivos" : "ese archivo") + "." + (errores.length ? "\n" + errores.join("\n") : "")); return; }
  var top = "";
  files.forEach(function (f) { var m = cobroMesDeNombre(f.name); if (m && m > top) top = m; });
  if (!top) top = cobroUltimaFacturacion(items);
  var sug = top ? COBRO_MESES_LARGO[+top.slice(4, 6) - 1] + "-" + top.slice(0, 4) : "";
  var per = prompt("¿De qué mes es esta liquidación? (ej. noviembre-2026)\nSi ese mes ya estaba cargado, se reemplaza.", sug);
  if (per == null) return;
  per = String(per).trim().toLowerCase();
  if (!/^[a-zñ]+-\d{4}$/.test(per) || COBRO_MESES_LARGO.indexOf(per.split("-")[0]) === -1) { alert("Escribilo como mes-año, ej. noviembre-2026."); return; }
  var r = cobroGuardarLiq(per, items);
  _cobroMsg = r.error ? "❌ " + r.error : "✓ Liquidación de " + cobroPerTxt(per) + ": " + r.n + " prácticas (sin consultas) guardadas." + (errores.length ? " Con errores: " + errores.join(" · ") : "");
  cobroPintar();
}
function cobroSubirCirugias(input) {
  var f = input.files && input.files[0];
  input.value = "";
  if (!f) return;
  if (!window.XLSX || typeof estParsearCirugias !== "function") { alert("No se pudo cargar el lector de Excel."); return; }
  var rd = new FileReader();
  rd.onload = function (e) {
    try {
      var wb = XLSX.read(new Uint8Array(e.target.result), { type: "array", cellDates: false });
      var R = estParsearCirugias(wb);
      if (!R.grupos.length) { alert('No encontré cirugías en el archivo. ¿Es el Excel de cirugías del sistema (reporte "TRAUMATO ...")?'); return; }
      var ym = prompt("¿De qué mes son estas cirugías? (AAAA-MM)", R.detYm || "");
      if (ym == null) return;
      ym = String(ym).trim();
      if (!/^\d{4}-\d{2}$/.test(ym)) { alert("Escribilo como AAAA-MM, ej. 2026-10."); return; }
      var r = cobroGuardarCirugias(ym, R.grupos);
      _cobroMsg = r.error ? "❌ " + r.error : "✓ Cirugías de " + cobroYmTxt(ym) + ": " + r.n + " guardadas para el cruce (el conteo de Estadísticas no se tocó).";
      cobroPintar();
    } catch (err) { alert("No pude leer el archivo: " + err.message); }
  };
  rd.readAsArrayBuffer(f);
}
function cobroQuitarMes(tipo, v) {
  var txt = tipo === "cx" ? "las cirugías de " + cobroYmTxt(v) : "la liquidación de " + cobroPerTxt(v);
  if (!confirm("¿Quitar " + txt + " del cruce? (no toca Estadísticas ni la liquidación)")) return;
  cobroIdxQuitar(tipo === "cx" ? COBRO_CX_IDX : COBRO_LIQ_IDX, v);
  cobroPintar();
}

// ── Pantalla ────────────────────────────────────────────────────────────
function renderSeguimientoCobro() {
  if (typeof cerrarAdmSidenav === "function") cerrarAdmSidenav();
  if (typeof admDesactivarSidebar === "function") admDesactivarSidebar();
  var sb = document.getElementById("adm-sidenav-cobro");
  if (sb) sb.className = "adm-sidenav-btn active";
  cobroEstilos();
  document.getElementById("adm-content").innerHTML = '<div id="cobroRoot" style="padding:4px 0 24px"></div>';
  cobroPintar();
  cobroPull(function () { if (document.getElementById("cobroRoot")) cobroPintar(); });
}
function cobroSet(campo, valor) {
  if (campo === "est") { if (_cobroVista.est[valor]) delete _cobroVista.est[valor]; else _cobroVista.est[valor] = 1; }
  else _cobroVista[campo] = valor;
  cobroPintar();
}
function cobroBuscar(el) {
  _cobroVista.q = el.value;
  clearTimeout(cobroBuscar._t);
  cobroBuscar._t = setTimeout(function () {
    cobroPintar();
    var i = document.getElementById("cobroQ");
    if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  }, 250);
}

function cobroPintar() {
  var root = document.getElementById("cobroRoot");
  if (!root) return;
  var D = cobroDatos(), v = _cobroVista;
  var h = '<div class="cob-hd"><div class="cob-tit">Seguimiento de cobro</div>'
    + '<label class="cob-btn" title="CEOT (.txt o .xlsx) y ART (PDF DPR9008G… o planilla) de un mes anterior: se guardan solo para este cruce">⬆ Sumar liquidación<input type="file" multiple accept=".txt,.xlsx,.xls,.csv,.pdf" style="display:none" onchange="cobroSubirLiquidacion(this)"></label>'
    + '<label class="cob-btn" title="Excel de cirugías del sistema (TRAUMATO …) de un mes anterior: no toca el conteo de Estadísticas">⬆ Sumar cirugías<input type="file" accept=".xls,.xlsx" style="display:none" onchange="cobroSubirCirugias(this)"></label></div>';
  h += '<div class="cob-dim cob-nota">Cruza las cirugías realizadas (Excel de cirugías de <b>Estadísticas</b>) con lo liquidado (archivos <b>CEOT (.txt) + ART (PDF «DPR9008G…»)</b> del importador). '
    + 'Se cargan solos al importar en esos dos módulos, y el detalle de ART se trae solo del Buzón apenas llega; los botones de arriba sirven para sumar meses anteriores.</div>';
  if (_cobroMsg) h += '<div class="cob-ok">' + cobroEsc(_cobroMsg) + "</div>";
  if (_cobroDprEstado) h += '<div class="cob-ok">' + cobroEsc(_cobroDprEstado) + "</div>";

  // Qué hay cargado.
  h += '<div class="cob-carg"><div><b>Cirugías:</b> ' + (D.meses.length ? D.meses.map(function (ym) {
    return '<span class="cob-tag">' + cobroYmTxt(ym) + ' <a title="Quitar del cruce" onclick="cobroQuitarMes(\'cx\',\'' + ym + '\')">×</a></span>';
  }).join("") : '<span class="cob-dim">ninguna todavía</span>') + "</div>"
    + '<div><b>Liquidaciones:</b> ' + (D.pers.length ? D.pers.map(function (p) {
      return '<span class="cob-tag">' + cobroPerTxt(p) + ' <a title="Quitar del cruce" onclick="cobroQuitarMes(\'liq\',\'' + p + '\')">×</a></span>';
    }).join("") : '<span class="cob-dim">ninguna todavía</span>') + "</div>"
    + (D.faltan ? '<div class="cob-dim">Faltan ' + D.faltan + " parte(s) por traer del guardado compartido…</div>" : "") + "</div>";

  if (!D.cxs.length) {
    h += '<div class="cob-vacio">Todavía no hay cirugías para cruzar. Importá el Excel de cirugías en <b>Estadísticas</b> (o usá “Sumar cirugías”). '
      + 'Los meses importados antes de este cambio guardaron solo el conteo: hay que volver a subir su Excel.</div>';
    root.innerHTML = h; return;
  }

  // Filtros base (mes / profesional / cobertura / búsqueda) → después estado.
  var q = cobroNorm(v.q);
  var base = D.cxs.filter(function (cx) {
    if (v.mes && cx.ym !== v.mes) return false;
    if (v.prof && cx.prof !== v.prof) return false;
    if (v.os && (cx.sig || "—") !== v.os) return false;
    if (q && cobroNorm(cx.pac + " " + cx.inst + " " + cx.prof).indexOf(q) === -1) return false;
    return true;
  });
  var cuenta = {}, plata = { cob: 0, deb: 0, pendEst: 0, pendSinEst: 0 };
  base.forEach(function (cx) {
    cuenta[cx.est] = (cuenta[cx.est] || 0) + 1;
    if (cx.est === "cob") plata.cob += cx.neto;
    if (cx.est === "deb") plata.deb += cx.deb;
    if (cx.est === "pend" || cx.est === "rev") { var e = cobroEstimado(cx); if (e) plata.pendEst += e.v; else plata.pendSinEst++; }
  });
  var filtroEst = Object.keys(v.est).length > 0;
  h += '<div class="cob-res">' + COBRO_ORDEN.map(function (k) {
    var e = COBRO_EST[k], on = v.est[k];
    var sub = k === "cob" ? cobroFmt(plata.cob) : k === "deb" ? "débitos " + cobroFmt(plata.deb) : k === "pend" && (plata.pendEst || plata.pendSinEst) ? "≈ " + cobroFmt(plata.pendEst) + " (pend.+revisar)" : "";
    return '<div class="cob-box' + (on ? " on" : "") + (filtroEst && !on ? " off" : "") + '" onclick="cobroSet(\'est\',\'' + k + '\')" title="' + cobroEsc(e.txt) + ' · tocá para filtrar">'
      + '<span><span class="cob-dot" style="background:' + e.col + '"></span><b>' + (cuenta[k] || 0) + "</b></span><small>" + e.lbl + "</small>"
      + (sub ? '<small class="cob-num">' + sub + "</small>" : "") + "</div>";
  }).join("") + "</div>";
  if (plata.pendSinEst) h += '<div class="cob-dim cob-nota">El “≈” de pendientes usa el arancel de Convenios por complejidad NUN (total del equipo); ' + plata.pendSinEst + " pendiente(s) sin convenio o sin NUN no suman al estimado.</div>";

  // Selectores.
  var meses = D.meses.slice().reverse();
  var profs = {}, oss = {};
  D.cxs.forEach(function (cx) { if (cx.prof) profs[cx.prof] = 1; oss[cx.sig || "—"] = 1; });
  h += '<div class="cob-filtros">'
    + '<select onchange="cobroSet(\'mes\',this.value)"><option value="">Todos los meses</option>' + meses.map(function (ym) { return '<option value="' + ym + '"' + (v.mes === ym ? " selected" : "") + ">Cirugías de " + cobroYmTxt(ym) + "</option>"; }).join("") + "</select>"
    + '<select onchange="cobroSet(\'prof\',this.value)"><option value="">Todos los profesionales</option>' + Object.keys(profs).sort().map(function (p) { return '<option value="' + cobroEsc(p) + '"' + (v.prof === p ? " selected" : "") + ">" + cobroEsc(p) + "</option>"; }).join("") + "</select>"
    + '<select onchange="cobroSet(\'os\',this.value)"><option value="">Todas las coberturas</option>' + Object.keys(oss).sort().map(function (o) { return '<option value="' + cobroEsc(o) + '"' + (v.os === o ? " selected" : "") + ">" + cobroEsc(o) + "</option>"; }).join("") + "</select>"
    + '<input id="cobroQ" type="search" placeholder="Buscar paciente…" value="' + cobroEsc(v.q) + '" oninput="cobroBuscar(this)"></div>';

  // Pendientes por cobertura (lo que más sirve para reclamar).
  var pend = base.filter(function (cx) { return cx.est === "pend" || cx.est === "rev"; });
  if (pend.length && !filtroEst) {
    var porOs = {};
    pend.forEach(function (cx) {
      var k = cx.sig || "—", o = porOs[k] = porOs[k] || { n: 0, est: 0, viejo: 0 };
      o.n++; var e = cobroEstimado(cx); if (e) o.est += e.v; if (cx.dias != null && cx.dias > o.viejo) o.viejo = cx.dias;
    });
    h += '<details class="cob-sec"><summary>Pendientes por cobertura (' + Object.keys(porOs).length + ")</summary>"
      + '<table class="cob-tab"><thead><tr><th>Cobertura</th><th class="r">Cirugías</th><th class="r">Más vieja</th><th class="r">≈ Estimado</th></tr></thead><tbody>'
      + Object.keys(porOs).sort(function (a, b) { return porOs[b].viejo - porOs[a].viejo; }).map(function (k) {
        var o = porOs[k];
        return '<tr class="cob-clic" data-os="' + cobroEsc(k) + '" onclick="cobroSet(\'os\',this.getAttribute(\'data-os\'))"><td>' + cobroEsc(k) + '</td><td class="r">' + o.n + '</td><td class="r">' + o.viejo + ' días</td><td class="r cob-num">' + (o.est ? cobroFmt(o.est) : "—") + "</td></tr>";
      }).join("") + "</tbody></table></details>";
  }

  // Listado.
  var lista = base.filter(function (cx) { return !filtroEst || v.est[cx.est]; })
    .sort(function (a, b) {
      var oa = COBRO_ORDEN.indexOf(a.est), ob = COBRO_ORDEN.indexOf(b.est);
      if (oa !== ob) return oa - ob;
      return (a.f || a.ym) < (b.f || b.ym) ? -1 : (a.f || a.ym) > (b.f || b.ym) ? 1 : 0;
    });
  h += '<div class="cob-sec-hd">' + lista.length + " cirugía" + (lista.length === 1 ? "" : "s") + "</div>";
  if (!lista.length) h += '<div class="cob-vacio">No hay cirugías con esos filtros.</div>';
  else {
    h += '<table class="cob-tab cob-lista"><thead><tr><th>Fecha</th><th>Paciente</th><th>Profesional</th><th>Cobertura</th><th>Estado</th><th class="r">Importe</th></tr></thead><tbody>';
    var MAX = 400;
    lista.slice(0, MAX).forEach(function (cx) { h += cobroHtmlFila(cx); });
    h += "</tbody></table>";
    if (lista.length > MAX) h += '<div class="cob-dim cob-nota">Se muestran las primeras ' + MAX + ". Filtrá por mes o profesional para ver el resto.</div>";
  }

  if (D.sinCx.length && D.meses.length) {
    var mesesCx = {}; D.meses.forEach(function (ym) { mesesCx[ym.replace("-", "")] = 1; });
    var sinCx = D.sinCx.filter(function (it) { return it.pp && mesesCx[it.pp]; });
    if (sinCx.length) {
      h += '<details class="cob-sec"><summary>Liquidado sin cirugía en el Excel (' + sinCx.length + ")</summary>"
        + '<div class="cob-dim cob-nota">Prácticas liquidadas (no consultas) hechas en un mes con cirugías cargadas que no se pudieron asignar a ninguna cirugía: prácticas ambulatorias (infiltraciones, etc.) o nombres muy distintos.</div>'
        + '<table class="cob-tab"><thead><tr><th>Liquidación</th><th>Mes práctica</th><th>Paciente</th><th>Cobertura</th><th>Práctica</th><th>Prof.</th><th class="r">Neto</th></tr></thead><tbody>'
        + sinCx.slice(0, 300).map(function (it) {
          return "<tr><td>" + cobroPerTxt(it.per) + "</td><td>" + cobroYmTxt(it.pp.slice(0, 4) + "-" + it.pp.slice(4)) + "</td><td>" + cobroEsc(it.pac) + "</td><td>" + cobroEsc(it.os) + "</td><td>" + cobroEsc(it.pr) + "</td><td>" + cobroEsc(it.prof) + '</td><td class="r cob-num">' + cobroFmt(it.hon + it.gas - it.deb) + "</td></tr>";
        }).join("") + "</tbody></table></details>";
    }
  }
  h += '<div class="cob-dim cob-ley">' + COBRO_ORDEN.map(function (k) { return '<span><span class="cob-dot" style="background:' + COBRO_EST[k].col + '"></span>' + COBRO_EST[k].lbl + ": " + COBRO_EST[k].txt + "</span>"; }).join("")
    + "<span>El cruce es por nombre del paciente (tolera un error de tipeo por palabra) y cobertura; la práctica liquidada (P.PERIO) tiene que ser del mes de la cirugía, con un mes de margen. Tocá una fila para ver el detalle o corregir a mano.</span></div>";
  root.innerHTML = h;
}

function cobroHtmlFila(cx) {
  var e = COBRO_EST[cx.est], abierto = _cobroVista.abierto === cx.id;
  var imp = "";
  if (cx.est === "cob" || cx.est === "deb") imp = cobroFmt(cx.neto);
  else if (cx.est === "pend" || cx.est === "rev") { var es = cobroEstimado(cx); imp = es ? '<span class="cob-dim" title="Estimado: convenio ' + cobroEsc(es.os) + " · NUN " + cx.nun + '">≈ ' + cobroFmt(es.v) + "</span>" : "—"; }
  var estTxt = e.lbl.replace(/s$/, "");
  if (cx.est === "cob" || cx.est === "deb") estTxt += " · " + cx.liq.map(function (it) { return cobroPerTxt(it.per); }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(", ");
  if ((cx.est === "pend" || cx.est === "rev") && cx.dias != null) estTxt += " · " + cx.dias + " días";
  var marcas = (cx.marca ? ' <span class="cob-man" title="Corregido a mano">✎</span>' : "") + (cx.otraOs ? ' <span class="cob-man" title="Se liquidó con otra cobertura que la del Excel">≠OS</span>' : "") + (cx.nota ? ' <span class="cob-man" title="' + cobroEsc(cx.nota) + '">📝</span>' : "");
  var h = '<tr class="cob-clic' + (abierto ? " on" : "") + '" data-id="' + cobroEsc(cx.id) + '" data-acc="abrir" onclick="cobroAccion(this)">'
    + "<td>" + (cx.f ? cx.f.slice(8) + "/" + cx.f.slice(5, 7) + "/" + cx.f.slice(2, 4) : cobroYmTxt(cx.ym)) + "</td>"
    + "<td><b>" + cobroEsc(cx.pac) + "</b>" + marcas + "</td><td>" + cobroEsc(cx.prof || "—") + "</td>"
    + '<td title="' + cobroEsc(cx.inst) + '">' + cobroEsc(cx.sig || cx.inst || "—") + (cx.nun != null ? ' <span class="cob-dim">NUN ' + cx.nun + "</span>" : "") + "</td>"
    + '<td><span class="cob-dot" style="background:' + e.col + '"></span>' + cobroEsc(estTxt) + "</td>"
    + '<td class="r cob-num">' + imp + "</td></tr>";
  if (!abierto) return h;
  var d = '<div class="cob-det">';
  if (cx.pr.length) d += '<div class="cob-dim">Prestaciones del Excel: ' + cx.pr.map(cobroEsc).join(" · ") + "</div>";
  if (cx.liq.length) {
    d += '<table class="cob-tab"><thead><tr><th>Liquidación</th><th>Factura</th><th>Paciente (liq.)</th><th>Cobertura</th><th>Práctica</th><th>Roles</th><th class="r">Honorarios</th><th class="r">Gastos</th><th class="r">Débitos</th></tr></thead><tbody>'
      + cx.liq.map(function (it) {
        return "<tr><td>" + cobroPerTxt(it.per) + (it.src === "A" ? " · ART" : "") + "</td><td>" + cobroEsc(it.fac || "—") + "</td><td>" + cobroEsc(it.pac) + "</td><td>" + cobroEsc(it.os) + "</td><td>" + cobroEsc(it.pr) + "</td><td>" + cobroEsc(it.roles) + (it.prof ? " · " + cobroEsc(it.prof) : "") + "</td>"
          + '<td class="r cob-num">' + cobroFmt(it.hon) + '</td><td class="r cob-num">' + cobroFmt(it.gas) + '</td><td class="r cob-num">' + (it.deb ? "−" + cobroFmt(it.deb) : "—") + "</td></tr>";
      }).join("") + "</tbody></table>";
  }
  if (cx.parec.length && !cx.liq.length) {
    d += '<div class="cob-sub">Liquidaciones parecidas — vinculá la que corresponda:</div><table class="cob-tab"><tbody>'
      + cx.parec.map(function (it) {
        return "<tr><td>" + cobroPerTxt(it.per) + "</td><td><b>" + cobroEsc(it.pac) + "</b></td><td>" + cobroEsc(it.os) + "</td><td>" + cobroEsc(it.pr) + '</td><td class="r cob-num">' + cobroFmt(it.hon + it.gas - it.deb) + "</td>"
          + '<td class="r"><button class="cob-btn" data-id="' + cobroEsc(cx.id) + '" data-uid="' + cobroEsc(it.uid) + '" data-acc="vinc" onclick="event.stopPropagation();cobroAccion(this)">Vincular</button></td></tr>';
      }).join("") + "</tbody></table>";
  }
  var bot = function (acc, txt) { return '<button class="cob-btn" data-id="' + cobroEsc(cx.id) + '" data-acc="' + acc + '" onclick="event.stopPropagation();cobroAccion(this)">' + txt + "</button>"; };
  d += '<div class="cob-acc">'
    + (cx.est !== "cob" ? bot("cob", "Marcar cobrada") : "")
    + (cx.est !== "part" ? bot("part", "No se factura / particular") : "")
    + (cx.marca ? bot("quitar", "Quitar corrección a mano") : "")
    + '<input class="cob-nota-in" placeholder="Nota (ej. reclamado el 5/1)" value="' + cobroEsc(cx.nota) + '" data-id="' + cobroEsc(cx.id) + '" data-acc="nota" onclick="event.stopPropagation()" onchange="cobroAccion(this)"></div>';
  d += "</div>";
  return h + '<tr class="cob-det-tr"><td colspan="6">' + d + "</td></tr>";
}

function cobroEstilos() {
  if (document.getElementById("cobroStyles")) return;
  var st = document.createElement("style");
  st.id = "cobroStyles";
  st.textContent = [
    "#cobroRoot{color:var(--co-ink)}",
    "#cobroRoot .cob-dim{color:var(--co-ink-dim)}",
    "#cobroRoot .cob-num{font-family:var(--font-num);font-variant-numeric:tabular-nums;white-space:nowrap}",
    "#cobroRoot .cob-hd{display:flex;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap}",
    "#cobroRoot .cob-tit{flex:1;font-family:var(--font-display);font-size:1.15rem;font-weight:700}",
    "#cobroRoot .cob-btn{font:inherit;font-size:.72rem;font-weight:700;padding:5px 10px;border-radius:7px;border:1px solid var(--co-line);background:var(--co-card);color:var(--co-ink);cursor:pointer;white-space:nowrap}",
    "#cobroRoot .cob-nota{font-size:.7rem;margin:4px 0 8px;line-height:1.5}",
    "#cobroRoot .cob-ok{padding:8px 12px;border-radius:8px;background:var(--co-accent-soft);font-size:.76rem;margin-bottom:8px}",
    "#cobroRoot .cob-carg{font-size:.72rem;display:flex;flex-direction:column;gap:4px;margin-bottom:10px}",
    "#cobroRoot .cob-tag{display:inline-block;border:1px solid var(--co-line);border-radius:12px;padding:1px 8px;margin:0 4px 3px 0;background:var(--co-card)}",
    "#cobroRoot .cob-tag a{cursor:pointer;color:var(--co-ink-dim);margin-left:2px}",
    "#cobroRoot .cob-vacio{padding:18px;text-align:center;color:var(--co-ink-dim);font-size:.8rem;line-height:1.5}",
    "#cobroRoot .cob-res{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px}",
    "#cobroRoot .cob-box{background:var(--co-card);border:1px solid var(--co-line);border-radius:10px;padding:9px 10px;cursor:pointer;display:flex;flex-direction:column;gap:2px}",
    "#cobroRoot .cob-box b{font-family:var(--font-num);font-size:1.35rem;line-height:1}",
    "#cobroRoot .cob-box small{font-size:.66rem;font-weight:700;color:var(--co-ink-dim)}",
    "#cobroRoot .cob-box.on{box-shadow:0 0 0 2px var(--co-ink)}",
    "#cobroRoot .cob-box.off{opacity:.45}",
    "#cobroRoot .cob-dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:5px;vertical-align:-1px}",
    "#cobroRoot .cob-filtros{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}",
    "#cobroRoot .cob-filtros select,#cobroRoot .cob-filtros input{font:inherit;font-size:.76rem;padding:5px 8px;border:1px solid var(--co-line);border-radius:7px;background:var(--co-card);color:var(--co-ink)}",
    "#cobroRoot .cob-filtros input{flex:1;min-width:160px}",
    "#cobroRoot .cob-sec{margin:8px 0;background:var(--co-card);border:1px solid var(--co-line);border-radius:10px;padding:6px 10px}",
    "#cobroRoot .cob-sec summary{cursor:pointer;font-weight:800;font-size:.78rem}",
    "#cobroRoot .cob-sec-hd{font-weight:800;font-size:.78rem;text-transform:uppercase;letter-spacing:.05em;margin:12px 0 6px}",
    "#cobroRoot .cob-tab{width:100%;border-collapse:collapse;font-size:.74rem;margin-top:6px}",
    "#cobroRoot .cob-tab th{text-align:left;padding:5px 6px;background:rgba(32,36,31,.05);font-size:.68rem;white-space:nowrap}",
    "#cobroRoot .cob-tab td{padding:5px 6px;border-top:1px solid var(--co-line);vertical-align:top}",
    "#cobroRoot .cob-tab .r{text-align:right}",
    "#cobroRoot .cob-lista{background:var(--co-card);border:1px solid var(--co-line);border-radius:10px;overflow:hidden}",
    "#cobroRoot .cob-clic{cursor:pointer}",
    "#cobroRoot .cob-clic:hover td{background:rgba(32,36,31,.03)}",
    "#cobroRoot .cob-clic.on td{background:var(--co-accent-soft)}",
    "#cobroRoot .cob-det-tr>td{background:var(--co-accent-soft);border-top:0}",
    "#cobroRoot .cob-det{display:flex;flex-direction:column;gap:6px;font-size:.72rem}",
    "#cobroRoot .cob-sub{font-weight:700;margin-top:4px}",
    "#cobroRoot .cob-acc{display:flex;flex-wrap:wrap;gap:6px;align-items:center}",
    "#cobroRoot .cob-nota-in{flex:1;min-width:180px;font:inherit;font-size:.72rem;padding:5px 8px;border:1px solid var(--co-line);border-radius:7px;background:var(--co-card);color:var(--co-ink)}",
    "#cobroRoot .cob-man{font-size:.66rem;color:var(--co-ink-dim);font-weight:700}",
    "#cobroRoot .cob-ley{display:flex;flex-direction:column;gap:3px;font-size:.68rem;margin-top:12px;line-height:1.45}",
    "@media (max-width:700px){#cobroRoot .cob-lista th:nth-child(3),#cobroRoot .cob-lista td:nth-child(3){display:none}}"
  ].join("\n");
  document.head.appendChild(st);
}
