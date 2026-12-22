// ══════ GASTO DE EQUIPOS — INFORME ANUAL ══════════════════════════════
// Pedido de Corelich vía Marcelo, 14/12/2026: saber cuánta plata entró en el
// año por gastos de equipo (GAS. EQUIPO de la liquidación de Colón), de los
// que NO son dueños de equipo y de los dueños (Trivellini / Corelich /
// Deganutti), para ver si alcanza para pagar la deuda de la última torre o al
// menos los arreglos y compras de instrumental; y controlar el circuito: que
// cada artroscopía hecha haya cobrado su gasto de equipo.
//
// Fuente: los archivos de liquidación de Colón, del mes que sea (se suben acá
// sin tocar nada más del panel — el importador mensual sigue igual):
//   · "profesionales<AAAAMM>.txt"  → reporte de ancho fijo (registrosDesdeTXT).
//   · "Profesionales <MMAAAA>.xlsx" crudo (TMOV/CUEN/…/OBSERVACIONES). A veces
//     viene con la descripción de la práctica partida en varias celdas
//     ("CONSULTA MEDICA" | "EN" | "CONSULTORIO"): se lee anclado en el ROL.
//   · CSV/XLSX "plano" (FACTURA; O/SOCIAL; …; HONORARIOS; GAS.EQUIP; DEB.HON;
//     DEB.GAS/EQUIPOS; COSEG; …[; Profesional]) — uno por médico
//     ("bruni202602.csv") o de todos con la columna Profesional.
//   · ART ("art<AAAAMM>.csv"): mismo formato plano, cuenta 9008. No dice qué
//     médico operó: va a una fila "ART" y se reparte 45/45/10 (ART_GASEQ_PCT).
//   · "DLQ9042P<AAAAMM>.pdf" (Detalle de liquidación de la clínica, cuenta
//     CEOT): de ahí salen las cuotas de la torre (ver geaDlqParsear).
// Cada mes se guarda por partes (profesionales / ART) y el PDF aparte, así
// que se puede subir solo el archivo que faltaba sin borrar lo demás.
// Reglas de la liquidación (verificadas con los archivos reales):
//   · La artroscopía (120940 simple / 120941 compleja) aparece SOLO como línea
//     GAS. EQUIPO (o su DEB. GASTOS); los honorarios van por NUN-COMPLEJIDAD.
//     Por eso una artroscopía que no cobró gasto de equipo no figura en la
//     liquidación: para encontrarla se cruza contra el Excel mensual de
//     quirófano ("TRAUMATO <mes> <año>.xls", el de Estadísticas).
//   · Neto = GAS. EQUIPO − DEB. GASTOS (igual que el historial Gasto vs.
//     Recuperado de importar-liquidacion.js).
// El mes es el de la LIQUIDACIÓN (el del nombre del archivo: el reporte se
// imprime ~el 20 del mes siguiente y factura prestaciones del mes anterior).

var GEA_KEY = "ceot_gasto_equipo_anual";
var GEA_DUENOS = ["TRIVELLINI", "CORELICH", "DEGANUTTI"];   // = GASEQ_SOCIOS_CEOT
var GEA_ART = "ART";
var GEA_RE_ARTRO = /ARTRO|^12094\d$/;
var geaData = null, geaSyncIniciado = false, geaPushTimer = null;
var geaAnio = null, geaPreview = null;

var GEA_BTN = "padding:6px 11px;border-radius:8px;border:1px solid var(--co-line,#d9d0b8);background:var(--co-card,#fbf8f0);color:var(--co-ink,#20241f);font-size:0.72rem;font-weight:600;cursor:pointer;font-family:inherit";
var GEA_DIM = "color:var(--co-ink-dim,#6b6a5a)";
var GEA_CARD = "margin-top:12px;background:var(--co-card,#fbf8f0);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;padding:12px";

function geaEsc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function geaFmt(n) { return "$ " + Math.round(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, "."); }
var GEA_MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
function geaYmNombre(ym) { return GEA_MESES[parseInt(ym.slice(5), 10) - 1] + " " + ym.slice(0, 4); }
function geaNombre(k) { return String(k || "").toLowerCase().replace(/(^|\s)(\S)/g, function (m, a, b) { return a + b.toUpperCase(); }); }
function geaYmCorto(ym) { return GEA_MESES[parseInt(ym.slice(5), 10) - 1].slice(0, 3) + "/" + ym.slice(2, 4); }

// ── Estado (localStorage + sync, el más nuevo gana) ─────────────────────
function geaLoad() {
  if (geaData) return geaData;
  try { geaData = JSON.parse(localStorage.getItem(GEA_KEY) || "null"); } catch (e) { geaData = null; }
  if (!geaData || typeof geaData !== "object") geaData = {};
  if (!geaData.meses) geaData.meses = {};       // ym → resumen del mes (geaResumir)
  if (!geaData.traumato) geaData.traumato = {}; // ym → artroscopías hechas según quirófano
  if (!geaData.destino) geaData.destino = "reparto";
  if (!geaData.controlOk) geaData.controlOk = {}; // clave artroscopía → nota "revisado"
  return geaData;
}
function geaSave() {
  geaLoad().ts = Date.now();
  try { localStorage.setItem(GEA_KEY, JSON.stringify(geaData)); } catch (e) {}
  clearTimeout(geaPushTimer);
  geaPushTimer = setTimeout(function () { if (typeof syncPush === "function") syncPush(GEA_KEY); }, 800);
}
function geaSyncIniciar() {
  if (geaSyncIniciado || typeof syncPull !== "function") return;
  geaSyncIniciado = true;
  syncPull(GEA_KEY, function () {
    var srv = null;
    try { srv = JSON.parse(localStorage.getItem(GEA_KEY)); } catch (e) {}
    if (geaData && srv && (geaData.ts || 0) > (srv.ts || 0)) {
      try { localStorage.setItem(GEA_KEY, JSON.stringify(geaData)); } catch (e) {}
      syncPush(GEA_KEY);
      return;
    }
    geaData = null;
    if (document.getElementById("geaRoot")) renderGastoEquipoAnual(geaAnio);
  });
}

// ── Lectura de archivos ─────────────────────────────────────────────────
// Mes de la liquidación según el nombre: AAAAMM ("profesionales202604") o
// MMAAAA ("Profesionales 012026", "ART022026"). null si no se reconoce.
function geaMesDeNombre(nombre) {
  var s = String(nombre || "").replace(/\.[^.]+$/, "");
  var m = s.match(/(20\d{2})(0[1-9]|1[0-2])(?!\d)/);
  if (m) return m[1] + "-" + m[2];
  m = s.match(/(?:^|\D)(0[1-9]|1[0-2])(20\d{2})(?!\d)/);
  if (m) return m[2] + "-" + m[1];
  return null;
}

// Apellido del profesional (clave de normDocImp) desde un texto libre:
// "Dr.CORELICH", "Dr Bruni", "CORELICH, DANIEL OSCAR", "labaye202601".
function geaProfDe(txt) {
  var s = String(txt || "").toUpperCase().replace(/^DRA?\.?\s*/, "").replace(/\d+/g, " ").replace(/[_\-]+/g, " ").trim();
  if (!s) return null;
  if (typeof normDocImp === "function") {
    var k = normDocImp(s);
    if (k) return k;
    // "DELACOLINA" (nombre de archivo sin espacios) → "DE LA COLINA"
    var pegado = s.replace(/\s+/g, "");
    var conocidos = ["DE LA COLINA", "BRUNI", "CORELICH", "DEGANUTTI", "LABAYEN", "LEON", "MAZZOLA", "PERLASCO", "SOULE", "TRIVELLINI", "GARMENDIA"];
    for (var i = 0; i < conocidos.length; i++) if (pegado.indexOf(conocidos[i].replace(/\s+/g, "")) === 0) return conocidos[i];
  }
  return null;
}

function geaTipoObs(obs) {
  var o = String(obs || "").toUpperCase().replace(/\s+/g, "");
  if (/^GAS\.?EQ/.test(o)) return "GE";
  if (/^DEB\.?GAS/.test(o)) return "DEBGE";
  if (/^DEB\.?HON/.test(o)) return "DEBHON";
  if (/^HONOR/.test(o)) return "HON";
  if (/^COSEG/.test(o)) return "COSEG";
  return null;
}
function geaNum(v) {
  if (typeof v === "number") return v;
  return typeof parsearMontoImp === "function" ? parsearMontoImp(v) : (parseFloat(String(v || "").replace(/\./g, "").replace(",", ".")) || 0);
}
function geaHdr(row) { return (row || []).map(function (h) { return String(h == null ? "" : h).replace(/\s+/g, "").toUpperCase(); }); }

// Registro unificado: { prof, tipo, imp, cod, desc, fact, dni, pac, os, fecha, rol }
function geaDesdeTXT(texto) {
  return registrosDesdeTXT(texto).map(function (r) {
    return { prof: geaProfDe(r.profNombre) || String(r.profNombre || "").toUpperCase(), tipo: geaTipoObs(r.obs), imp: r.importe,
      cod: r.practicaCod, desc: r.practicaDesc, fact: r.factura, dni: r.pacienteDni, pac: r.pacienteNombre, os: r.os, fecha: "", rol: r.rol };
  }).filter(function (r) { return r.tipo; });
}

// XLSX crudo (encabezados TMOV … OBSERVACIONES). Las columnas hasta PRACTI se
// toman por nombre; de ahí en adelante se ancla en el ROL (ESP/AY1/AY2), porque
// la descripción a veces viene partida en varias celdas.
function geaDesdeCrudo(rows) {
  var h = geaHdr(rows[0]);
  var ix = function (n) { return h.indexOf(n); };
  var iImp = ix("IMPORTE"), iInst = ix("INST."), iPr = ix("PRACTI"), iS = ix("S"), iNro = ix("NROF.MOV");
  if (iImp < 0 || iPr < 0) return null;
  var out = [];
  for (var r = 1; r < rows.length; r++) {
    var row = rows[r];
    if (!row || !row.length) continue;
    var imp = geaNum(row[iImp]);
    if (!imp) continue;
    var iRol = -1;
    for (var k = iPr + 1; k < row.length; k++) if (/^(ESP|AY\d|ANE)$/.test(String(row[k] == null ? "" : row[k]).trim())) { iRol = k; break; }
    if (iRol < 0) continue;
    var j = iRol + 1;
    if (row[j] != null && /^\d+$/.test(String(row[j]).trim())) j++;
    var profTxt = String(row[j] == null ? "" : row[j]).trim();
    var obs = "", iObs = row.length - 1;
    for (; iObs > j; iObs--) if (row[iObs] != null && String(row[iObs]).trim()) { obs = String(row[iObs]).trim(); break; }
    var tipo = geaTipoObs(obs);
    if (!tipo) continue;
    var pacCells = row.slice(j + 1, iObs).filter(function (c) { return c != null && String(c).trim(); }).map(function (c) { return String(c).trim(); });
    var dni = "", pac = "";
    if (pacCells.length && /^\d+$/.test(pacCells[0])) { dni = pacCells[0]; pac = pacCells.slice(1).join(" "); }
    else if (pacCells.length) { var mm = pacCells.join(" ").match(/^(\d+)\s+(.*)$/); if (mm) { dni = mm[1]; pac = mm[2]; } else pac = pacCells.join(" "); }
    var desc = row.slice(iPr + 1, iRol).filter(function (c) { return c != null && String(c).trim(); }).join(" ");
    out.push({ prof: geaProfDe(profTxt) || profTxt.toUpperCase(), tipo: tipo, imp: imp, cod: String(row[iPr] == null ? "" : row[iPr]).trim(), desc: desc,
      fact: (iS >= 0 && iNro >= 0) ? String(row[iS]).trim() + "-" + String(row[iNro]).trim() : "", dni: dni, pac: pac,
      os: iInst >= 0 ? String(row[iInst] == null ? "" : row[iInst]).trim() : "", fecha: "", rol: String(row[iRol]).trim() });
  }
  return out;
}

// CSV/XLSX plano (columnas HONORARIOS / GAS.EQUIP / DEB.HON / DEB.GAS…): una
// fila genera hasta 4 registros. profFijo: el del nombre del archivo (o "ART").
function geaDesdePlano(rows, profFijo) {
  var h = geaHdr(rows[0]);
  var find = function (pre) { for (var i = 0; i < h.length; i++) if (h[i].indexOf(pre) === 0) return i; return -1; };
  var iHon = find("HONORARIOS"), iGas = find("GAS.EQUIP"), iDh = find("DEB.HON"), iDg = find("DEB.GAS"), iCos = find("COSEG");
  var iFac = find("FACTURA"), iOs = find("O/SOCIAL"), iDni = find("CODIGOPACIENTE"), iPac = find("NOMBREPACIENTE"), iFe = find("FECHA");
  var iCod = -1, iDesc = find("DESCRIPCION"), iProf = find("PROFESIONAL");
  for (var c = 0; c < h.length; c++) if (h[c] === "CODIGO") iCod = c;
  if (iGas < 0 || iHon < 0) return null;
  var out = [];
  for (var r = 1; r < rows.length; r++) {
    var row = rows[r];
    if (!row || !row.length) continue;
    var prof = profFijo || (iProf >= 0 ? geaProfDe(row[iProf]) || String(row[iProf] || "").toUpperCase().trim() : "");
    if (!prof) continue;
    var base = { prof: prof, cod: iCod >= 0 ? String(row[iCod] == null ? "" : row[iCod]).trim() : "", desc: iDesc >= 0 ? String(row[iDesc] || "").trim() : "",
      fact: iFac >= 0 ? String(row[iFac] || "").trim() : "", dni: iDni >= 0 ? String(row[iDni] == null ? "" : row[iDni]).trim() : "",
      pac: iPac >= 0 ? String(row[iPac] || "").trim() : "", os: iOs >= 0 ? String(row[iOs] || "").trim() : "", fecha: geaFechaTxt(iFe >= 0 ? row[iFe] : ""), rol: "ESP" };
    [["HON", iHon], ["GE", iGas], ["DEBHON", iDh], ["DEBGE", iDg], ["COSEG", iCos]].forEach(function (p) {
      if (p[1] < 0) return;
      var v = Math.abs(geaNum(row[p[1]]));
      if (!v) return;
      var o = {}; for (var k in base) o[k] = base[k];
      o.tipo = p[0]; o.imp = v;
      out.push(o);
    });
  }
  return out;
}
function geaFechaTxt(v) {
  if (v == null || v === "") return "";
  if (typeof v === "number") { var d = new Date(Math.round((v - 25569) * 86400000)); return d.toISOString().slice(0, 10); }
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  var m = String(v).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? m[3] + "-" + ("0" + m[2]).slice(-2) + "-" + ("0" + m[1]).slice(-2) : String(v).trim().slice(0, 10);
}

// Detecta el formato y devuelve { formato, completo, regs, prof }.
//   completo = trae a todos los profesionales (txt, crudo, plano con columna
//   Profesional); los de un solo médico solo se usan si el mes no tiene uno.
function geaInterpretar(nombre, contenido) {
  if (typeof contenido === "string") return { formato: "txt", completo: true, regs: geaDesdeTXT(contenido) };
  var rows = contenido || [];
  var h = geaHdr(rows[0]);
  if (h.indexOf("TMOV") >= 0 && h.indexOf("OBSERVACIONES") >= 0) return { formato: "xlsx crudo", completo: true, regs: geaDesdeCrudo(rows) || [] };
  if (h.some(function (x) { return x.indexOf("GAS.EQUIP") === 0; })) {
    var esArt = /^art/i.test(String(nombre || "").replace(/^.*[\\/]/, ""));
    var tieneProf = h.indexOf("PROFESIONAL") >= 0;
    var profFijo = esArt ? GEA_ART : (tieneProf ? null : geaProfDe(String(nombre || "").replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "")));
    if (!esArt && !tieneProf && !profFijo) return { formato: "desconocido", error: "No reconozco el médico en el nombre del archivo." };
    return { formato: esArt ? "ART" : (tieneProf ? "plano (todos)" : "plano (1 médico)"), completo: !esArt && tieneProf, art: esArt, prof: profFijo,
      regs: geaDesdePlano(rows, profFijo) || [] };
  }
  return { formato: "desconocido", error: "No es una liquidación de Colón reconocible." };
}

// Resumen de un mes a partir de los registros de sus archivos.
//   ge / hon: prof → { b: bruto, d: débito }; artros: líneas de artroscopía
//   (agrupadas por factura + paciente + código) con su neto.
function geaResumir(regs) {
  var ge = {}, hon = {}, artros = {}, cos = 0;
  regs.forEach(function (r) {
    var p = r.prof;
    if (r.tipo === "GE" || r.tipo === "DEBGE") {
      ge[p] = ge[p] || { b: 0, d: 0 };
      if (r.tipo === "GE") ge[p].b += r.imp; else ge[p].d += r.imp;
      if (GEA_RE_ARTRO.test(r.desc || "") || GEA_RE_ARTRO.test(r.cod || "")) {
        var k = [r.fact, r.dni || r.pac, r.cod].join("|");
        var a = artros[k] || (artros[k] = { prof: p, fact: r.fact, dni: r.dni, pac: r.pac, os: r.os, cod: r.cod, fecha: r.fecha, b: 0, d: 0 });
        if (r.tipo === "GE") a.b += r.imp; else a.d += r.imp;
      }
    } else if (r.tipo === "HON" || r.tipo === "DEBHON") {
      hon[p] = hon[p] || { b: 0, d: 0 };
      if (r.tipo === "HON") hon[p].b += r.imp; else hon[p].d += r.imp;
    } else if (r.tipo === "COSEG") cos += r.imp;
  });
  var red = function (o) { for (var k in o) { o[k].b = Math.round(o[k].b * 100) / 100; o[k].d = Math.round(o[k].d * 100) / 100; } return o; };
  return { ge: red(ge), hon: red(hon), artros: Object.keys(artros).map(function (k) { var a = artros[k]; a.b = Math.round(a.b * 100) / 100; a.d = Math.round(a.d * 100) / 100; return a; }) };
}

// Arma los meses a partir de una lista de archivos ya interpretados:
// [{ nombre, mes, formato, completo, art, regs }]. Por mes: usa el archivo
// completo con más registros (los demás completos quedan como duplicados);
// si no hay completo, suma los de un médico; el de ART va siempre aparte.
function geaArmarMeses(archivos) {
  var porMes = {};
  archivos.forEach(function (a) {
    if (!a.mes || !a.regs || !a.regs.length) return;
    (porMes[a.mes] = porMes[a.mes] || []).push(a);
  });
  var out = {};
  Object.keys(porMes).forEach(function (ym) {
    var lista = porMes[ym];
    // El más completo (mayor importe total); si dos son el mismo reporte
    // (diferencia < 0,5 %), se prefiere el .txt.
    var prio = { "txt": 3, "xlsx crudo": 2, "plano (todos)": 1 };
    var tot = function (a) { return a.regs.reduce(function (s, r) { return s + r.imp; }, 0); };
    var completos = lista.filter(function (a) { return a.completo; })
      .sort(function (x, y) {
        var tx = tot(x), ty = tot(y);
        if (Math.abs(tx - ty) > 0.005 * Math.max(tx, ty)) return ty - tx;
        return (prio[y.formato] || 0) - (prio[x.formato] || 0);
      });
    var usados = [], ignorados = [], regs = [];
    if (completos.length) {
      usados.push(completos[0]);
      completos.slice(1).forEach(function (a) { ignorados.push(a); });
      lista.forEach(function (a) { if (!a.completo && !a.art) ignorados.push(a); });
    } else {
      var vistos = {};
      lista.forEach(function (a) {
        if (a.completo || a.art) return;
        if (vistos[a.prof]) { ignorados.push(a); return; }
        vistos[a.prof] = 1; usados.push(a);
      });
    }
    var arts = lista.filter(function (a) { return a.art; });
    if (arts.length) { usados.push(arts[0]); arts.slice(1).forEach(function (a) { ignorados.push(a); }); }
    // Se guarda por partes (profesionales / ART) para que subir después solo
    // el que faltaba no borre el otro (ver geaPrevConfirmar).
    var parte = function (arch, ign) {
      var rr = [];
      arch.forEach(function (a) { rr = rr.concat(a.regs); });
      var res = geaResumir(rr);
      return { ge: res.ge, hon: res.hon, artros: res.artros, archivos: arch.map(function (a) { return a.nombre; }), ignorados: ign.map(function (a) { return a.nombre; }) };
    };
    var profUsados = usados.filter(function (a) { return !a.art; }), artUsados = usados.filter(function (a) { return a.art; });
    var P = profUsados.length ? parte(profUsados, ignorados.filter(function (a) { return !a.art; })) : null;
    if (P) P.cobertura = completos.length ? "completo" : "por médico";
    var A = artUsados.length ? parte(artUsados, ignorados.filter(function (a) { return a.art; })) : null;
    if (A) delete A.hon;
    out[ym] = { prof: P, art: A };
  });
  return out;
}

// Partes guardadas de un mes. Los meses cargados antes de guardar por partes
// (todo junto) se separan acá: lo de ART es la fila "ART".
function geaPartes(m) {
  if (!m) return { prof: null, art: null };
  if ("prof" in m || "art" in m) return { prof: m.prof || null, art: m.art || null };
  var ge = {}, geArt = null;
  Object.keys(m.ge || {}).forEach(function (k) { if (k === GEA_ART) geArt = m.ge[k]; else ge[k] = m.ge[k]; });
  var esArt = function (n) { return /^art/i.test(String(n).replace(/^.*[\\/]/, "")); };
  var P = { ge: ge, hon: m.hon || {}, artros: (m.artros || []).filter(function (a) { return a.prof !== GEA_ART; }),
    archivos: (m.archivos || []).filter(function (n) { return !esArt(n); }), ignorados: m.ignorados || [], cobertura: m.cobertura || "completo" };
  var A = geArt ? { ge: { ART: geArt }, artros: (m.artros || []).filter(function (a) { return a.prof === GEA_ART; }),
    archivos: (m.archivos || []).filter(esArt), ignorados: [] } : null;
  return { prof: Object.keys(ge).length || P.archivos.length ? P : null, art: A };
}
// Vista combinada de un mes (lo que usan las cuentas).
function geaMes(ym) {
  var m = geaLoad().meses[ym];
  if (!m) return null;
  var p = geaPartes(m), P = p.prof, A = p.art;
  return {
    ge: Object.assign({}, P ? P.ge : {}, A ? A.ge : {}),
    hon: P ? P.hon || {} : {},
    artros: (P ? P.artros || [] : []).concat(A ? A.artros || [] : []),
    archivos: (P ? P.archivos || [] : []).concat(A ? A.archivos || [] : []),
    ignorados: (P ? P.ignorados || [] : []).concat(A ? A.ignorados || [] : []),
    cobertura: P ? P.cobertura : "sin profesionales",
    conProf: !!P, conArt: !!A, cargado: m.cargado
  };
}
// Junta lo nuevo con lo que ya había del mes: el archivo de profesionales
// completo reemplaza al anterior; uno por médico no pisa a uno completo y, si
// no hay completo, se suma por médico (reemplaza solo a ese médico).
function geaUnirProf(viejo, nuevo) {
  if (!nuevo) return viejo;
  if (!viejo || nuevo.cobertura === "completo") return nuevo;
  if (viejo.cobertura === "completo") {
    viejo.ignorados = (viejo.ignorados || []).concat(nuevo.archivos.filter(function (n) { return (viejo.ignorados || []).indexOf(n) < 0; }));
    return viejo;
  }
  var profs = {};
  Object.keys(nuevo.ge).concat(Object.keys(nuevo.hon)).forEach(function (k) { profs[k] = 1; });
  var copia = function (o, n) { var r = {}; Object.keys(o || {}).forEach(function (k) { if (!profs[k]) r[k] = o[k]; }); return Object.assign(r, n); };
  return { ge: copia(viejo.ge, nuevo.ge), hon: copia(viejo.hon, nuevo.hon),
    artros: (viejo.artros || []).filter(function (a) { return !profs[a.prof]; }).concat(nuevo.artros),
    archivos: (viejo.archivos || []).concat(nuevo.archivos.filter(function (n) { return (viejo.archivos || []).indexOf(n) < 0; })),
    ignorados: (viejo.ignorados || []).concat(nuevo.ignorados || []), cobertura: "por médico" };
}

// ── Huella del paciente (para cruzar sin guardar nombres) ───────────────
// Igual que Cirugías programadas: los datos de pacientes no se guardan. De
// cada artroscopía se guarda solo una huella del nombre (FNV-1a de las
// palabras del nombre ordenadas), que alcanza para cruzar liquidación contra
// quirófano pero no permite leer el nombre.
function geaPacNorm(s) {
  return String(s || "").toUpperCase()
    .replace(/[ÁÀÄÂ]/g, "A").replace(/[ÉÈËÊ]/g, "E").replace(/[ÍÌÏÎ]/g, "I").replace(/[ÓÒÖÔ]/g, "O").replace(/[ÚÙÜÛ]/g, "U").replace(/Ñ/g, "N")
    .replace(/[^A-Z ]+/g, " ").split(/\s+/).filter(function (w) { return w.length > 1; }).sort().join(" ");
}
function geaHuella(nombre) {
  var s = geaPacNorm(nombre), h = 0x811c9dc5;
  for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0; }
  return s ? ("00000000" + h.toString(16)).slice(-8) : "";
}
// Dos nombres son el mismo paciente si comparten al menos 2 palabras (el
// reporte de quirófano y la liquidación no siempre traen los dos nombres).
function geaHuellas(nombre) {
  var w = geaPacNorm(nombre).split(" ").filter(Boolean), out = {};
  for (var i = 0; i < w.length; i++) for (var j = i + 1; j < w.length; j++) out[geaHuella(w[i] + " " + w[j])] = 1;
  return Object.keys(out);
}
// Lo que se guarda de cada artroscopía liquidada (sin nombre ni DNI).
function geaArtroGuardable(a) {
  return { prof: a.prof, os: a.os, cod: a.cod, b: a.b, d: a.d, h: geaHuellas(a.pac) };
}

// ── Cálculo del año ─────────────────────────────────────────────────────
// ¿La liquidación del mes ym fue al Fondo de gastos laparoscópicos? Se carga
// en la pestaña del mes siguiente (el "Mes a importar" del importador).
function geaMesAlFondo(ym) {
  if (typeof flapActivo !== "function" || typeof periodoIdDe !== "function") return false;
  var s = geaYmMas(ym, 1);
  return flapActivo(periodoIdDe(parseInt(s.slice(0, 4), 10), parseInt(s.slice(5), 10) - 1));
}
function geaNeto(x) { return x ? (x.b || 0) - (x.d || 0) : 0; }
function geaCalcAnio(anio) {
  var d = geaLoad();
  var meses = Object.keys(d.meses).filter(function (ym) { return ym.slice(0, 4) === String(anio); }).sort();
  var M = {};
  meses.forEach(function (ym) { M[ym] = geaMes(ym); });
  var profs = {};
  meses.forEach(function (ym) { Object.keys(M[ym].ge || {}).forEach(function (p) { profs[p] = 1; }); });
  var filas = Object.keys(profs).filter(function (p) { return p !== GEA_ART; }).map(function (p) {
    var porMes = {}, tot = 0, bruto = 0, deb = 0, artros = 0;
    meses.forEach(function (ym) {
      var x = (M[ym].ge || {})[p];
      porMes[ym] = geaNeto(x); tot += porMes[ym]; bruto += x ? x.b : 0; deb += x ? x.d : 0;
      artros += (M[ym].artros || []).filter(function (a) { return a.prof === p && (a.b - a.d) > 0; }).length;
    });
    return { prof: p, dueno: GEA_DUENOS.indexOf(p) >= 0, porMes: porMes, total: tot, bruto: bruto, deb: deb, artros: artros };
  }).sort(function (a, b) { return (a.dueno - b.dueno) || (b.total - a.total); });
  var art = { porMes: {}, total: 0 };
  meses.forEach(function (ym) { art.porMes[ym] = geaNeto((M[ym].ge || {})[GEA_ART]); art.total += art.porMes[ym]; });
  var tot = { ajenos: 0, propios: 0, art: art.total };
  filas.forEach(function (f) { if (f.dueno) tot.propios += f.total; else tot.ajenos += f.total; });
  tot.total = tot.ajenos + tot.propios + tot.art;

  // A dónde va: lo propio de cada dueño es suyo; lo de ART se reparte con
  // ART_GASEQ_PCT; lo de los que no son dueños se reparte en 3 o, en los meses
  // en que está activo el Fondo de gastos laparoscópicos (fondo-laparoscopico.js),
  // va al fondo. El botón "Simular" manda todo el año al fondo (solo la cuenta).
  var pctArt = (typeof ART_GASEQ_PCT !== "undefined") ? ART_GASEQ_PCT : { DEGANUTTI: 0.45, TRIVELLINI: 0.45, CORELICH: 0.10 };
  var simular = d.destino === "fondo", fondo = 0, fondoMeses = [];
  meses.forEach(function (ym) {
    if (!simular && !geaMesAlFondo(ym)) return;
    var aj = 0;
    filas.forEach(function (f) { if (!f.dueno) aj += f.porMes[ym] || 0; });
    fondo += aj; fondoMeses.push(ym);
  });
  var destino = {};
  GEA_DUENOS.forEach(function (k) {
    var f = filas.filter(function (x) { return x.prof === k; })[0];
    destino[k] = { propio: f ? f.total : 0, art: tot.art * (pctArt[k] || 0), ajenos: (tot.ajenos - fondo) / GEA_DUENOS.length };
    destino[k].total = destino[k].propio + destino[k].art + destino[k].ajenos;
  });

  // Honorarios de los dueños (lo que factura cada uno en el año, aparte del gasto de equipo).
  var hon = {};
  GEA_DUENOS.forEach(function (k) {
    hon[k] = 0;
    meses.forEach(function (ym) { hon[k] += geaNeto((M[ym].hon || {})[k]); });
  });

  // Meses del año sin datos o incompletos.
  var faltan = [], avisos = [];
  // La liquidación del mes M se imprime ~el 20 de M+1: hoy se esperan hasta M = mes actual − 1 (−2 antes del 20).
  var hoy = new Date(), hasta = 12;
  if (Number(anio) === hoy.getFullYear()) hasta = hoy.getMonth() + 1 - (hoy.getDate() >= 20 ? 1 : 2);
  else if (Number(anio) > hoy.getFullYear()) hasta = 0;
  // Estado de los archivos de cada mes (para la tabla "Qué falta subir").
  var estado = [], dlq = d.dlq || {};
  // Se esperan los meses desde el primero que tiene algo cargado de ese año.
  var primero = meses.concat(Object.keys(dlq).filter(function (k) { return k.slice(0, 4) === String(anio); })).sort()[0];
  for (var m = 1; m <= 12; m++) {
    var ym = anio + "-" + ("0" + m).slice(-2);
    var x = M[ym] || null, esperado = m <= hasta && !!primero && ym >= primero;
    if (!esperado && !x && !dlq[ym]) continue;
    var e = { ym: ym, esperado: esperado, prof: x && x.conProf ? x.cobertura : null, art: !!(x && x.conArt), dlq: !!dlq[ym] };
    estado.push(e);
    if (!esperado) continue;
    if (!x) faltan.push(ym);
    else {
      if (!e.prof) avisos.push(geaYmNombre(ym) + ": falta el archivo de profesionales");
      else if (e.prof !== "completo") avisos.push(geaYmNombre(ym) + ": solo archivos por médico (falta el de profesionales)");
      if (!e.art) avisos.push(geaYmNombre(ym) + ": falta el archivo de ART");
    }
  }
  return { anio: anio, meses: meses, filas: filas, art: art, tot: tot, destino: destino, fondo: fondo, fondoMeses: fondoMeses, simular: simular, hon: hon, faltan: faltan, avisos: avisos, estado: estado };
}

// ── Excel de quirófano (TRAUMATO <mes> <año>.xls) ───────────────────────
// Mismo reporte que importa Estadísticas (ver estImportarCirugias): una fila
// por prestación, el paciente/profesional/institución solo en la primera fila
// de cada grupo. Devuelve los grupos con sus prestaciones. Queda solo en
// memoria (no se guarda: trae nombres de pacientes).
function geaLeerTraumato(rows) {
  var COL = { pac: 0, prof: 1, inst: 2, pres: 3, fecha: 4 }, hdrRow = -1;
  for (var hi = 0; hi < Math.min(6, rows.length); hi++) {
    var txt = (rows[hi] || []).map(function (x) { return String(x == null ? "" : x).toUpperCase(); });
    if (!txt.some(function (t) { return /PACIENTE/.test(t); })) continue;
    var map = { pac: /PACIENTE/, prof: /PROFESIONAL/, inst: /INSTITUCION|INSTITUCIÓN/, pres: /PRESTACION|PRESTACIÓN/, fecha: /FECHA/ };
    Object.keys(map).forEach(function (k) { for (var ci = 0; ci < txt.length; ci++) if (map[k].test(txt[ci])) { COL[k] = ci; return; } });
    hdrRow = hi; break;
  }
  var cel = function (r, ci) { return String(r[ci] == null ? "" : r[ci]).trim(); };
  var grupos = [], cur = null;
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i] || [], c0 = cel(r, COL.pac);
    if (/cantidad de resultados/i.test(c0) || /^cant\s*:/i.test(c0) || /^-{3,}/.test(c0)) break;
    if (i <= hdrRow || /^col[oó]n s\.?a\.?a\.?/i.test(c0) || /^prestaciones$/i.test(c0)) continue;
    var pres = cel(r, COL.pres);
    if (!c0 && !pres) continue;
    if (c0) { cur = { pac: c0, prof: cel(r, COL.prof), inst: cel(r, COL.inst), fecha: cel(r, COL.fecha), prest: [] }; grupos.push(cur); }
    if (cur && pres) cur.prest.push(pres);
  }
  return grupos;
}
function geaYmMas(ym, n) {
  var a = parseInt(ym.slice(0, 4), 10), m = parseInt(ym.slice(5), 10) - 1 + n;
  a += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  return a + "-" + ("0" + (m + 1)).slice(-2);
}
function geaYmDeFecha(f) {
  var m = String(f || "").match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (m) { var a = m[3].length === 2 ? "20" + m[3] : m[3]; return a + "-" + ("0" + m[2]).slice(-2); }
  m = String(f || "").match(/(\d{4})-(\d{2})/);
  return m ? m[1] + "-" + m[2] : null;
}
// Cruce: cada artroscopía de quirófano contra las artroscopías liquidadas con
// gasto de equipo en los 5 meses de liquidación siguientes (por huella de
// nombre). Estado: "ok" (cobró), "sin" (no aparece y esos meses ya están
// cargados) o "pendiente" (todavía faltan liquidaciones de ese período).
function geaCruzar(traumato) {
  var d = geaLoad(), out = [];
  traumato.forEach(function (t) {
    t.grupos.forEach(function (g) {
      var artro = g.prest.filter(function (p) { return GEA_RE_ARTRO.test(p.toUpperCase()); });
      if (!artro.length) return;
      var ymCx = geaYmDeFecha(g.fecha) || t.ym;
      var hs = geaHuellas(g.pac), hallado = null, faltanLiq = 0;
      for (var k = 0; k <= 4 && !hallado; k++) {
        var ym = geaYmMas(ymCx, k), m = geaMes(ym);
        // Casi todo se liquida en los 2 meses siguientes a la cirugía: si esos
        // están cargados y no aparece, se marca como faltante (se sigue buscando
        // en los posteriores por si entró tarde).
        if (!m) { if (k >= 1 && k <= 2) faltanLiq++; continue; }
        (m.artros || []).some(function (a) {
          if ((a.b - a.d) <= 0) return false;
          if ((a.h || []).some(function (h) { return hs.indexOf(h) >= 0; })) { hallado = { ym: ym, imp: a.b - a.d, prof: a.prof }; return true; }
          return false;
        });
      }
      out.push({ g: g, artro: artro, ymCx: ymCx, hallado: hallado, estado: hallado ? "ok" : (faltanLiq ? "pendiente" : "sin") });
    });
  });
  return out;
}
// ── La torre: "Detalle de liquidación" de la clínica (DLQ<cuenta><AAAAMM>.pdf) ──
// Pedido de Corelich: cuánto se pagó de la última torre y cómo. La clínica la
// cobra descontándola de la liquidación de la cuenta CEOT (9042P), en el
// bloque "Cobertura de egresos": "Compra Equipo Laparoscopía" (la cuota),
// "Gastos Torre Laparoscopía" ($ 30.000/mes) y "Gastos Expensas" (no es de la
// torre). Las etiquetas de arriba del PDF son imágenes, así que se lee por
// posición: el saldo del mes aparece dos veces seguidas; después vienen saldo
// anterior, acreditaciones en tesorería, cobertura de egresos y sus renglones,
// y el saldo final. En el panel, la cuota y el gasto de la torre se cargan
// cada mes en "Otros gastos del mes" del importador y se reparten en partes
// iguales entre los dueños (GASTOS_EXTRA_DEFAULT).
var GEA_MESES_MIN = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
function geaSinTildes(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, ""); }
// Líneas de una página de pdf.js: agrupa por Y y pega los pedazos contiguos
// (estos PDF parten las palabras en letras sueltas).
function geaPdfLineas(items) {
  var filas = [];
  items.forEach(function (it) {
    if (!it.str || !it.str.trim()) return;
    var y = it.transform[5], x = it.transform[4];
    var f = filas.filter(function (r) { return Math.abs(r.y - y) < 2.5; })[0];
    if (!f) { f = { y: y, its: [] }; filas.push(f); }
    f.its.push({ x: x, w: it.width || 0, s: it.str });
  });
  filas.sort(function (a, b) { return b.y - a.y; });
  return filas.map(function (f) {
    f.its.sort(function (a, b) { return a.x - b.x; });
    var out = "", fin = null;
    f.its.forEach(function (i) { if (fin !== null && i.x - fin > 2.2) out += " "; out += i.s; fin = i.x + i.w; });
    return out.replace(/\s+/g, " ").trim();
  });
}
function geaPesos(s) {
  var m = /\$\s*(-?)\s*([\d.\s]+,\s*\d{2})/.exec(s);
  if (!m) return null;
  var n = parseFloat(m[2].replace(/[.\s]/g, "").replace(",", "."));
  return m[1] ? -n : n;
}
function geaDlqParsear(lineas, nombre) {
  var r = { cuenta: null, mes: null, items: [], avisos: [] };
  var fn = /DLQ\s*(\d{4})\s*([PG])\s*(20\d{2})(0[1-9]|1[0-2])/i.exec(String(nombre || ""));
  if (fn) { r.cuenta = fn[1] + fn[2].toUpperCase(); r.mes = fn[3] + "-" + fn[4]; }
  var texto = lineas.join("\n");
  if (!r.cuenta) r.cuenta = /CEOT\s*TRAUMATOLOG/i.test(texto) ? "9042P" : (/^\s*ART\b/im.test(texto) ? "9008G" : null);
  lineas.some(function (l) {
    var m = /^([a-z]+)\s*(20\d{2})$/i.exec(geaSinTildes(l).trim());
    var i = m ? GEA_MESES_MIN.indexOf(m[1].toLowerCase()) : -1;
    if (i >= 0) { r.mes = m[2] + "-" + ("0" + (i + 1)).slice(-2); return true; }
    return false;
  });
  // Renglones con importe: { lbl, imp }.
  var e = [];
  lineas.forEach(function (l) {
    var imp = geaPesos(l);
    if (imp === null) return;
    e.push({ lbl: l.slice(0, l.indexOf("$")).replace(/[\d.,%\s]+$/, "").trim(), imp: imp });
  });
  var desde = 0;
  e.some(function (x, i) { if (/impuestos/i.test(x.lbl)) { desde = i + 1; return true; } return false; });
  // El comienzo del bloque es un importe sin etiqueta repetido dos veces. Puede haber
  // otros pares antes (p. ej. dos renglones en $ 0,00, como en septiembre 2026): se
  // prueba cada par y se elige el que da un bloque coherente (con renglones de
  // cobertura que suman lo que dice la cobertura y un saldo distinto de cero).
  // Ante empate gana el primero, como antes.
  var leerDesde = function (i0) {
    var b = { i0: i0, saldoMes: e[i0].imp, saldoAnterior: e[i0 + 2].imp, tesoreria: e[i0 + 3].imp, cobertura: -e[i0 + 4].imp, items: [] };
    var j = i0 + 5;
    for (; j < e.length && e[j].lbl; j++) b.items.push({ c: e[j].lbl, imp: -e[j].imp });
    b.saldoFinal = j < e.length ? e[j].imp : null;
    var suma = b.items.reduce(function (s, it) { return s + it.imp; }, 0);
    b.puntos = (b.items.length ? 2 : 0) + (Math.abs(suma - b.cobertura) <= 1 ? 1 : 0) + (Math.abs(b.saldoMes) >= 0.005 ? 1 : 0);
    return b;
  };
  var mejor = null;
  for (var i = desde; i + 4 < e.length; i++) {
    if (e[i].lbl || e[i + 1].lbl || Math.abs(e[i].imp - e[i + 1].imp) >= 0.005) continue;
    var cand = leerDesde(i);
    if (!mejor || cand.puntos > mejor.puntos) mejor = cand;
  }
  if (!mejor) { r.error = "No encontré el detalle del monto final a cobrar."; return r; }
  r.saldoMes = mejor.saldoMes;
  r.saldoAnterior = mejor.saldoAnterior;
  r.tesoreria = mejor.tesoreria;
  r.cobertura = mejor.cobertura;
  r.items = mejor.items;
  r.saldoFinal = mejor.saldoFinal;
  r.compra = 0; r.torre = 0; r.expensas = 0; r.otros = [];
  r.items.forEach(function (it) {
    var k = geaSinTildes(it.c).toLowerCase().replace(/\s+/g, "");
    if (/compraequipo/.test(k)) r.compra += it.imp;
    else if (/torre/.test(k)) r.torre += it.imp;
    else if (/expensa/.test(k)) r.expensas += it.imp;
    else r.otros.push(it);
  });
  var suma = r.items.reduce(function (s, it) { return s + it.imp; }, 0);
  if (Math.abs(suma - r.cobertura) > 1) r.avisos.push("los renglones suman " + geaFmt(suma) + " y la cobertura de egresos dice " + geaFmt(r.cobertura));
  return r;
}
async function geaDlqLeer(data, nombre) {
  if (!window.pdfjsLib) throw new Error("pdf.js no está disponible — recargá la página");
  var pdf = await pdfjsLib.getDocument({ data: data }).promise, lineas = [];
  for (var p = 1; p <= pdf.numPages; p++) lineas = lineas.concat(geaPdfLineas((await (await pdf.getPage(p)).getTextContent()).items));
  return geaDlqParsear(lineas, nombre);
}
// Item de la vista previa para un PDF de la clínica.
function geaDlqItem(nombre, r) {
  var it = { nombre: nombre, mes: r.mes, incluir: true, dlq: r, formato: "Detalle liq. clínica " + (r.cuenta || "?") };
  if (r.error) { it.error = r.error; it.incluir = false; }
  else if (r.cuenta !== "9042P") {
    it.incluir = false;
    it.error = r.items.length ? "Cuenta " + r.cuenta + ": tiene descuentos (" + r.items.map(function (x) { return x.c; }).join(", ") + ") pero solo se usa la cuenta CEOT 9042." : "Cuenta ART (9008): no tiene descuentos de la torre, no hace falta.";
  }
  return it;
}
// Qué se cargó en el panel como gasto de la torre (historial "Gasto vs.
// recuperado"): la liquidación del mes M se reparte en el período M+1.
function geaPanelTorre(ym) {
  if (typeof periodoIdDe !== "function") return null;
  var s = geaYmMas(ym, 1), id = periodoIdDe(parseInt(s.slice(0, 4), 10), parseInt(s.slice(5), 10) - 1);
  if (!id) return null;
  var h = null;
  try { h = JSON.parse(localStorage.getItem("ceot_gasto_equipo_hist") || "null"); } catch (e) {}
  var x = h && h[id];
  return x ? { id: id, gasto: x.gasto || 0 } : { id: id, gasto: null };
}
// Entre quiénes se reparte la cuota en el panel (plantilla de "Otros gastos").
function geaTorreSocios() {
  var lista = null;
  try { lista = JSON.parse(localStorage.getItem("ceot_gastos_extra_default") || "null"); } catch (e) {}
  if (!lista && typeof GASTOS_EXTRA_DEFAULT !== "undefined") lista = GASTOS_EXTRA_DEFAULT;
  var g = (lista || []).filter(function (x) { return /compra/i.test(x.concepto || "") && x.socios && x.socios.length; })[0];
  return g ? g.socios.slice() : GEA_DUENOS.slice();
}

var geaTraumato = [];   // en memoria: [{ nombre, ym, grupos }]

// ── Carga de archivos ───────────────────────────────────────────────────
function geaLeerUno(file) {
  if (/\.txt$/i.test(file.name)) return leerTextoArchivo(file);
  return leerXLSX(file, { csvTexto: true });
}
async function geaElegirArchivos(input) {
  var files = Array.prototype.slice.call(input.files || []);
  input.value = "";
  if (!files.length) return;
  var lista = [];
  for (var i = 0; i < files.length; i++) {
    var f = files[i], it = { nombre: f.name, mes: geaMesDeNombre(f.name), incluir: true };
    if (/\.pdf$/i.test(f.name)) {
      try { it = geaDlqItem(f.name, await geaDlqLeer(await f.arrayBuffer(), f.name)); }
      catch (e) { it.error = "No se pudo leer el PDF: " + e.message; it.incluir = false; }
      lista.push(it);
      continue;
    }
    try {
      var r = geaInterpretar(f.name, await geaLeerUno(f));
      for (var k in r) it[k] = r[k];
      if (it.error || !it.regs || !it.regs.length) { it.incluir = false; it.error = it.error || "Sin registros."; }
    } catch (e) { it.error = "No se pudo leer: " + e.message; it.incluir = false; }
    lista.push(it);
  }
  lista.sort(function (a, b) { return String(a.mes || "z").localeCompare(String(b.mes || "z")) || a.nombre.localeCompare(b.nombre); });
  geaPreview = lista;
  renderGastoEquipoAnual(geaAnio);
}
function geaPrevMes(i, v) { if (geaPreview && geaPreview[i]) { geaPreview[i].mes = v || null; renderGastoEquipoAnual(geaAnio); } }
function geaPrevIncluir(i, v) { if (geaPreview && geaPreview[i]) { geaPreview[i].incluir = !!v; renderGastoEquipoAnual(geaAnio); } }
function geaPrevCancelar() { geaPreview = null; renderGastoEquipoAnual(geaAnio); }
function geaPrevConfirmar() {
  if (!geaPreview) return;
  var usar = geaPreview.filter(function (a) { return a.incluir && a.mes && a.regs && a.regs.length; });
  var pdfs = geaPreview.filter(function (a) { return a.incluir && a.mes && a.dlq && !a.error; });
  if (!usar.length && !pdfs.length) { alert("No hay archivos para cargar (revisá que tengan mes)."); return; }
  var meses = geaArmarMeses(usar), d = geaLoad(), hoy = new Date().toISOString().slice(0, 10);
  if (!d.dlq) d.dlq = {};
  pdfs.forEach(function (a) {
    var r = a.dlq;
    d.dlq[a.mes] = { compra: r.compra, torre: r.torre, expensas: r.expensas, otros: r.otros, cobertura: r.cobertura,
      saldoAnterior: r.saldoAnterior, saldoFinal: r.saldoFinal, avisos: r.avisos, archivo: a.nombre, cargado: hoy };
  });
  Object.keys(meses).forEach(function (ym) {
    var n = meses[ym], o = geaPartes(d.meses[ym]);
    var guardable = function (x) { if (x) x.artros = (x.artros || []).map(geaArtroGuardable); return x; };
    d.meses[ym] = { prof: geaUnirProf(o.prof, guardable(n.prof)), art: guardable(n.art) || o.art, cargado: hoy };
  });
  geaSave();
  geaPreview = null;
  var anios = Object.keys(meses).concat(pdfs.map(function (a) { return a.mes; })).map(function (ym) { return ym.slice(0, 4); }).sort();
  renderGastoEquipoAnual(anios.indexOf(String(geaAnio)) >= 0 ? geaAnio : anios[anios.length - 1]);
}
function geaBorrarMes(ym) {
  if (!confirm("¿Borrar los datos cargados de " + geaYmNombre(ym) + "?")) return;
  delete geaLoad().meses[ym];
  geaSave();
  renderGastoEquipoAnual(geaAnio);
}
function geaSetDestino(v) { geaLoad().destino = v; geaSave(); renderGastoEquipoAnual(geaAnio); }
async function geaElegirTraumato(input) {
  var files = Array.prototype.slice.call(input.files || []);
  input.value = "";
  for (var i = 0; i < files.length; i++) {
    try {
      var buf = await files[i].arrayBuffer();
      var wb = XLSX.read(new Uint8Array(buf), { type: "array", cellDates: false });
      var ws = wb.Sheets[wb.SheetNames[0]];
      wb.SheetNames.forEach(function (nm) { if ((XLSX.utils.sheet_to_json(wb.Sheets[nm], { header: 1 }) || []).length > (XLSX.utils.sheet_to_json(ws, { header: 1 }) || []).length) ws = wb.Sheets[nm]; });
      var grupos = geaLeerTraumato(XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false, raw: false }));
      var ym = null;
      grupos.some(function (g) { ym = geaYmDeFecha(g.fecha); return !!ym; });
      geaTraumato = geaTraumato.filter(function (t) { return t.nombre !== files[i].name; });
      geaTraumato.push({ nombre: files[i].name, ym: ym, grupos: grupos });
    } catch (e) { alert("No pude leer " + files[i].name + ": " + e.message); }
  }
  geaTraumato.sort(function (a, b) { return String(a.ym).localeCompare(String(b.ym)); });
  renderGastoEquipoAnual(geaAnio);
}
function geaQuitarTraumato() { geaTraumato = []; renderGastoEquipoAnual(geaAnio); }

// ── Pantalla ────────────────────────────────────────────────────────────
function geaKpi(lbl, val, sub, color) {
  return '<div style="flex:1;min-width:150px;padding:9px 11px;background:rgba(32,36,31,.05);border-radius:8px">'
    + '<div style="font-size:.62rem;' + GEA_DIM + ';text-transform:uppercase;letter-spacing:.03em">' + lbl + '</div>'
    + '<div style="font-size:1.08rem;font-weight:800;' + (color ? 'color:' + color : '') + '">' + val + '</div>'
    + (sub ? '<div style="font-size:.64rem;' + GEA_DIM + '">' + sub + '</div>' : '') + '</div>';
}
function geaPreviewHtml() {
  var filas = geaPreview.map(function (a, i) {
    var neto = 0, artros = 0;
    (a.regs || []).forEach(function (r) { if (r.tipo === "GE") neto += r.imp; else if (r.tipo === "DEBGE") neto -= r.imp; });
    if (a.regs && a.regs.length) artros = geaResumir(a.regs).artros.length;
    var impTxt = a.error ? '—' : a.dlq ? 'cuota torre ' + geaFmt(a.dlq.compra) + (a.dlq.torre ? ' + ' + geaFmt(a.dlq.torre) : '') : geaFmt(neto);
    var opts = '<option value="">— elegí el mes —</option>';
    for (var y = 2025; y <= new Date().getFullYear() + 1; y++) for (var m = 1; m <= 12; m++) {
      var ym = y + "-" + ("0" + m).slice(-2);
      opts += '<option value="' + ym + '"' + (ym === a.mes ? " selected" : "") + '>' + geaYmCorto(ym) + '</option>';
    }
    return '<tr' + (a.incluir ? '' : ' style="opacity:.5"') + '>'
      + '<td><input type="checkbox"' + (a.incluir ? " checked" : "") + (a.error ? " disabled" : "") + ' onchange="geaPrevIncluir(' + i + ',this.checked)"></td>'
      + '<td style="text-align:left">' + geaEsc(a.nombre) + (a.error ? '<div style="font-size:.64rem;color:#b13a2c">' + geaEsc(a.error) + '</div>' : '') + '</td>'
      + '<td><select onchange="geaPrevMes(' + i + ',this.value)" style="font-size:.7rem">' + opts + '</select></td>'
      + '<td style="text-align:left">' + geaEsc(a.formato || "") + (a.prof && !a.art ? ' · ' + geaEsc(a.prof) : '') + '</td>'
      + '<td class="ipt-num">' + impTxt + '</td>'
      + '<td class="ipt-num">' + (a.error || a.dlq ? '—' : artros) + '</td></tr>';
  }).join("");
  var ok = geaPreview.filter(function (a) { return a.incluir && a.mes; }).length;
  return '<div style="' + GEA_CARD + ';border-color:#1f3a2e">'
    + '<div style="font-weight:800;font-size:.85rem;margin-bottom:4px">Revisá antes de cargar (' + geaPreview.length + ' archivos)</div>'
    + '<div style="font-size:.7rem;' + GEA_DIM + ';margin-bottom:8px">El mes es el de la liquidación (el del nombre del archivo). Por cada mes se usa el archivo de <b>profesionales</b> más completo; si no hay, se suman los de cada médico. El de ART va aparte. Un archivo de profesionales completo reemplaza al que había de ese mes; el de ART, el de un médico o el PDF de la clínica se suman sin borrar lo demás. No toca nada más del panel.</div>'
    + '<div class="adm-table-wrap" style="max-height:340px;overflow:auto"><table class="adm-table"><thead><tr><th></th><th style="text-align:left">Archivo</th><th>Mes</th><th style="text-align:left">Tipo</th><th>Importe</th><th>Artroscopías</th></tr></thead><tbody>' + filas + '</tbody></table></div>'
    + '<div style="display:flex;gap:8px;margin-top:10px"><button onclick="geaPrevConfirmar()" style="' + GEA_BTN + ';background:#1f3a2e;color:#fff;border-color:#1f3a2e">Cargar ' + ok + ' archivo' + (ok === 1 ? '' : 's') + '</button>'
    + '<button onclick="geaPrevCancelar()" style="' + GEA_BTN + '">Cancelar</button></div></div>';
}

function renderGastoEquipoAnual(anio) {
  if (typeof cerrarAdmSidenav === "function") cerrarAdmSidenav();
  if (typeof admDesactivarSidebar === "function") admDesactivarSidebar();
  document.getElementById("adminView").setAttribute("data-modulo", "Gastos de equipo anual");
  geaSyncIniciar();
  var d = geaLoad();
  var anios = {};
  Object.keys(d.meses).forEach(function (ym) { anios[ym.slice(0, 4)] = 1; });
  anios[new Date().getFullYear()] = 1;
  if (!anio) anio = geaAnio || new Date().getFullYear();
  geaAnio = anio;
  var listaAnios = Object.keys(anios).sort();
  var h = '<div id="geaRoot">'
    + '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:6px;flex-wrap:wrap">'
    + '<div class="adm-sec-title" style="margin:0;border:none;padding:0;color:var(--co-ink,#20241f);opacity:.9">⚙ Gastos de equipo — informe anual</div>'
    + '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">'
    + '<select onchange="renderGastoEquipoAnual(this.value)" style="' + GEA_BTN + '">' + listaAnios.map(function (a) { return '<option value="' + a + '"' + (String(a) === String(anio) ? " selected" : "") + '>' + a + '</option>'; }).join("") + '</select>'
    + '<label style="' + GEA_BTN + ';background:#1f3a2e;color:#fff;border-color:#1f3a2e">⬆ Subir archivos<input type="file" multiple accept=".txt,.csv,.xlsx,.xls,.pdf" style="display:none" onchange="geaElegirArchivos(this)"></label>'
    + '<button onclick="abrirSdVista(\'gastoequipo\')" style="' + GEA_BTN + '">Gasto vs. recuperado (Storz)</button>'
    + '<button onclick="geaPdf()" style="' + GEA_BTN + '" title="Lo liquidado en gastos de equipo, de dueños y no dueños">⬇ PDF gastos de equipo</button>'
    + '<button onclick="geaPdfTorre()" style="' + GEA_BTN + '" title="Cómo se pagó la torre, cómo se debería haber pagado y cómo se devuelve">⬇ PDF torre</button>'
    + '<button onclick="geaToggleInstructivo()" style="' + GEA_BTN + (typeof geaVerInstructivo !== "undefined" && geaVerInstructivo ? ';background:#1f3a2e;color:#fff;border-color:#1f3a2e' : '') + '">📖 Cómo se lee</button>'
    + '</div></div>'
    + '<div style="font-size:.72rem;' + GEA_DIM + ';margin-bottom:10px">Lo que entró por <b>gastos de equipo</b> (GAS. EQUIPO menos DEB. GASTOS) según las liquidaciones de Colón, por mes de liquidación. '
    + 'Dueños de equipo: Trivellini, Corelich y Deganutti. Con <b>⬆ Subir archivos</b> podés subir, de cualquier mes y varios a la vez: la liquidación de profesionales (txt, xlsx o csv), los de cada médico, el de ART y el Detalle de liquidación de la clínica (PDF DLQ9042P…, para la torre). Subir un archivo suelto completa el mes sin borrar lo que ya estaba.</div>';

  if (typeof geaVerInstructivo !== "undefined" && geaVerInstructivo) h += geaInstructivoHtml();
  if (geaPreview) h += geaPreviewHtml();

  var c = geaCalcAnio(anio);
  h += geaFaltantesHtml(c);
  if (!c.meses.length) {
    h += '<div style="' + GEA_CARD + ';font-size:.8rem">Todavía no hay liquidaciones de ' + anio + ' cargadas. Tocá <b>⬆ Subir archivos</b> y elegí los archivos (profesionales, ART o los de cada médico).</div>'
      + (typeof flapSeccionHtml === "function" ? flapSeccionHtml() : "") + geaTorreHtml(c) + '</div>';
    document.getElementById("adm-content").innerHTML = h;
    return;
  }

  var rango = geaYmCorto(c.meses[0]) + (c.meses.length > 1 ? " a " + geaYmCorto(c.meses[c.meses.length - 1]) : "");
  h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px">'
    + geaKpi("Gasto de equipo " + anio, geaFmt(c.tot.total), rango + " · " + c.meses.length + " liquidaciones", "#1f3a2e")
    + geaKpi("De los que no son dueños", geaFmt(c.tot.ajenos), c.tot.total ? Math.round(c.tot.ajenos / c.tot.total * 100) + "% del total" : "")
    + geaKpi("De los dueños (propio)", geaFmt(c.tot.propios), "Trivellini · Corelich · Deganutti")
    + geaKpi("ART", geaFmt(c.tot.art), "se reparte 45 / 45 / 10")
    + '</div>';

  // Resumen visual (gasto-equipo-anual-viz.js)
  if (typeof geaVizHtml === "function") h += geaVizHtml(c);

  // Tabla por profesional × mes
  var th = '<th style="text-align:left">Profesional</th>' + c.meses.map(function (ym) { return '<th>' + geaYmCorto(ym) + '</th>'; }).join("") + '<th>Total</th><th title="artroscopías con gasto de equipo cobrado">Artrosc.</th><th title="débitos de gasto de equipo">Débitos</th>';
  var fila = function (nombre, porMes, total, extra, estilo) {
    return '<tr' + (estilo ? ' style="' + estilo + '"' : '') + '><td style="text-align:left;white-space:nowrap">' + nombre + '</td>'
      + c.meses.map(function (ym) { var v = porMes[ym] || 0; return '<td class="ipt-num">' + (v ? geaFmt(v) : '<span style="' + GEA_DIM + '">—</span>') + '</td>'; }).join("")
      + '<td class="ipt-num" style="font-weight:800">' + geaFmt(total) + '</td>' + (extra || '<td></td><td></td>') + '</tr>';
  };
  var sub = function (filas, lbl) {
    var pm = {}, t = 0; c.meses.forEach(function (ym) { pm[ym] = 0; filas.forEach(function (f) { pm[ym] += f.porMes[ym] || 0; }); t += pm[ym]; });
    return fila('<b>' + lbl + '</b>', pm, t, '<td></td><td></td>', 'background:rgba(32,36,31,.05)');
  };
  var ajenos = c.filas.filter(function (f) { return !f.dueno; }), duenos = c.filas.filter(function (f) { return f.dueno; });
  var filaProf = function (f) {
    return fila(geaEsc(geaNombre(f.prof)), f.porMes, f.total,
      '<td class="ipt-num">' + (f.artros || "—") + '</td><td class="ipt-num" style="' + (f.deb ? 'color:#b13a2c' : GEA_DIM) + '">' + (f.deb ? geaFmt(f.deb) : "—") + '</td>');
  };
  var totMes = {}; c.meses.forEach(function (ym) { totMes[ym] = (c.art.porMes[ym] || 0); c.filas.forEach(function (f) { totMes[ym] += f.porMes[ym] || 0; }); });
  h += '<div style="' + GEA_CARD + '"><div style="font-weight:800;font-size:.82rem;margin-bottom:6px">Por profesional y mes (neto)</div>'
    + '<div class="adm-table-wrap" style="overflow:auto"><table class="adm-table"><thead><tr>' + th + '</tr></thead><tbody>'
    + ajenos.map(filaProf).join("") + sub(ajenos, "No dueños")
    + duenos.map(filaProf).join("") + sub(duenos, "Dueños")
    + fila("ART (cuenta 9008)", c.art.porMes, c.art.total)
    + fila('<b>TOTAL</b>', totMes, c.tot.total, '<td></td><td></td>', 'border-top:2px solid #1f3a2e')
    + '</tbody></table></div></div>';

  // A dónde va
  var simu = c.simular, hayFondo = c.fondo !== 0;
  var desdeF = typeof flapDesde === "function" ? flapDesde() : "";
  var textoAjenos = simu ? 'va todo al <b>Fondo de gastos laparoscópicos</b> (simulación de todo el año: el panel reparte según la configuración de abajo).'
    : c.fondoMeses.length ? 'va al <b>Fondo de gastos laparoscópicos</b> en ' + c.fondoMeses.map(geaYmCorto).join(", ") + ' (activo desde la pestaña ' + geaEsc(periodoNombre(desdeF)) + ') y se reparte en 3 partes iguales en el resto de los meses.'
    : 'se reparte en 3 partes iguales' + (desdeF ? ' (el fondo está activo desde ' + geaEsc(periodoNombre(desdeF)) + ', todavía sin liquidaciones de ese período en este año).' : ' (como hoy: el fondo está apagado).');
  h += '<div style="' + GEA_CARD + '"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px">'
    + '<div style="font-weight:800;font-size:.82rem">A dónde va</div>'
    + '<div style="display:flex;gap:0;border:1px solid var(--co-line,#d9d0b8);border-radius:8px;overflow:hidden;font-size:.7rem">'
    + '<button onclick="geaSetDestino(\'reparto\')" style="padding:5px 10px;border:none;cursor:pointer;font-family:inherit;font-weight:700;' + (!simu ? 'background:#1f3a2e;color:#fff' : 'background:transparent') + '">Como está configurado</button>'
    + '<button onclick="geaSetDestino(\'fondo\')" style="padding:5px 10px;border:none;cursor:pointer;font-family:inherit;font-weight:700;' + (simu ? 'background:#1f3a2e;color:#fff' : 'background:transparent') + '">Simular: todo el año al fondo</button></div></div>'
    + '<div style="font-size:.68rem;' + GEA_DIM + ';margin-bottom:6px">Lo propio de cada dueño es suyo; lo de ART se reparte 45% Deganutti, 45% Trivellini, 10% Corelich; lo de los que no son dueños ' + textoAjenos + '</div>'
    + '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th style="text-align:left">Dueño</th><th>Propio</th><th>ART</th><th>De los que no son dueños</th><th>Total ' + anio + '</th></tr></thead><tbody>'
    + GEA_DUENOS.map(function (k) {
        var x = c.destino[k];
        return '<tr><td style="text-align:left">' + geaNombre(k) + '</td><td class="ipt-num">' + geaFmt(x.propio) + '</td><td class="ipt-num">' + geaFmt(x.art) + '</td><td class="ipt-num">' + (x.ajenos ? geaFmt(x.ajenos) : '—') + '</td><td class="ipt-num" style="font-weight:800">' + geaFmt(x.total) + '</td></tr>';
      }).join("")
    + (hayFondo ? '<tr style="background:rgba(22,163,74,.08)"><td style="text-align:left"><b>Fondo de gastos laparoscópicos</b>' + (simu ? ' <span style="' + GEA_DIM + ';font-size:.64rem">(simulado)</span>' : '') + '</td><td></td><td></td><td class="ipt-num" style="font-weight:800">' + geaFmt(c.fondo) + '</td><td class="ipt-num" style="font-weight:800">' + geaFmt(c.fondo) + '</td></tr>' : '')
    + '</tbody></table></div>'
    + '<div style="font-size:.68rem;' + GEA_DIM + ';margin-top:6px">Promedio mensual de lo que aportan los que no son dueños: <b>' + geaFmt(c.tot.ajenos / c.meses.length) + '</b> por mes. '
    + 'Estos importes son lo facturado (neto de débitos); lo que entra de verdad al fondo, en plata de los cheques, está en la sección del fondo.</div></div>';

  h += (typeof flapSeccionHtml === "function" ? flapSeccionHtml() : "");

  h += geaTorreHtml(c);

  // Facturación de los dueños
  h += '<div style="' + GEA_CARD + '"><div style="font-weight:800;font-size:.82rem;margin-bottom:6px">Facturación de los dueños de equipo en ' + anio + '</div>'
    + '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th style="text-align:left">Dueño</th><th>Honorarios (neto de débitos)</th><th>Gasto de equipo propio</th><th>Total facturado</th></tr></thead><tbody>'
    + GEA_DUENOS.map(function (k) {
        var x = c.destino[k];
        return '<tr><td style="text-align:left">' + geaNombre(k) + '</td><td class="ipt-num">' + geaFmt(c.hon[k]) + '</td><td class="ipt-num">' + geaFmt(x.propio) + '</td><td class="ipt-num" style="font-weight:800">' + geaFmt(c.hon[k] + x.propio) + '</td></tr>';
      }).join("")
    + '</tbody></table></div><div style="font-size:.66rem;' + GEA_DIM + ';margin-top:5px">Solo cuenta 9042 (CEOT); no incluye ART ni lo que se cobra por otras cuentas.</div></div>';

  h += geaControlHtml();

  // Meses cargados
  h += '<details style="' + GEA_CARD + '"><summary style="cursor:pointer;font-weight:800;font-size:.8rem">Meses cargados (' + Object.keys(d.meses).length + ')</summary>'
    + '<div style="margin-top:6px">' + Object.keys(d.meses).sort().reverse().map(function (ym) {
        var m = geaMes(ym);
        return '<div style="display:flex;gap:8px;align-items:flex-start;padding:5px 0;border-top:1px solid var(--co-line,#d9d0b8);font-size:.7rem">'
          + '<b style="min-width:64px">' + geaYmCorto(ym) + '</b><span style="flex:1">' + (m.archivos || []).map(geaEsc).join(", ")
          + (m.cobertura !== "completo" ? ' <span style="color:#92610f">(solo por médico)</span>' : '')
          + (m.ignorados && m.ignorados.length ? '<div style="' + GEA_DIM + '">no usados (repetidos): ' + m.ignorados.map(geaEsc).join(", ") + '</div>' : '') + '</span>'
          + '<a href="javascript:void(0)" onclick="geaBorrarMes(\'' + ym + '\')" style="color:#b13a2c">borrar</a></div>';
      }).join("") + '</div></details>';

  h += '</div>';
  document.getElementById("adm-content").innerHTML = h;
}

// Tabla "Qué falta subir": por mes, qué archivos están cargados.
function geaFaltantesHtml(c) {
  if (!c.estado.length) return "";
  var ok = '<span style="color:#16a34a;font-weight:800">✓</span>';
  var no = function (esperado) { return esperado ? '<b style="color:#b13a2c">falta</b>' : '<span style="' + GEA_DIM + '">—</span>'; };
  var pend = c.estado.filter(function (e) { return e.esperado && (e.prof !== "completo" || !e.art || !e.dlq); }).length;
  var filas = c.estado.map(function (e) {
    var prof = e.prof === "completo" ? ok : e.prof ? '<span style="color:#92610f;font-weight:700">solo por médico</span>' : no(e.esperado);
    return '<tr><td style="text-align:left;white-space:nowrap">' + geaYmNombre(e.ym) + (e.esperado ? '' : ' <span style="' + GEA_DIM + ';font-size:.62rem">(todavía no sale)</span>') + '</td>'
      + '<td>' + prof + '</td><td>' + (e.art ? ok : no(e.esperado)) + '</td><td>' + (e.dlq ? ok : no(e.esperado)) + '</td></tr>';
  }).join("");
  return '<details style="' + GEA_CARD + (pend ? ';border-color:#d9a441' : '') + '"' + (pend ? ' open' : '') + '><summary style="cursor:pointer;font-weight:800;font-size:.8rem">'
    + (pend ? '⚠ Qué falta subir de ' + c.anio + ' (' + pend + ' mes' + (pend === 1 ? '' : 'es') + ' incompleto' + (pend === 1 ? '' : 's') + ')' : '✓ Archivos de ' + c.anio + ' completos') + '</summary>'
    + '<div style="font-size:.68rem;' + GEA_DIM + ';margin:6px 0">Mes de la liquidación (sale ~el 20 del mes siguiente). Para completar un mes, subí solo el archivo que falta con <b>⬆ Subir archivos</b>: se suma a lo que ya está. '
    + 'Profesionales = "profesionales&lt;AAAAMM&gt;.txt" (o el xlsx/csv con todos); ART = "art&lt;AAAAMM&gt;.csv"; Clínica = "DLQ9042P&lt;AAAAMM&gt;.pdf" (Buzón → Liquidación Clínica → Detalle de liquidación).</div>'
    + '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th style="text-align:left">Liquidación</th><th>Profesionales</th><th>ART</th><th>Detalle clínica (torre)</th></tr></thead><tbody>' + filas + '</tbody></table></div>'
    + '<label style="' + GEA_BTN + ';display:inline-block;margin-top:8px;background:#1f3a2e;color:#fff;border-color:#1f3a2e">⬆ Subir lo que falta<input type="file" multiple accept=".txt,.csv,.xlsx,.xls,.pdf" style="display:none" onchange="geaElegirArchivos(this)"></label>'
    + '</details>';
}

// Sección "La torre": cuotas que descontó la clínica y quién las puso.
// Números de la torre (los usan la pantalla y el PDF).
function geaTorreDatos(c) {
  var dlq = geaLoad().dlq || {}, meses = Object.keys(dlq).sort();
  if (!meses.length) return null;
  var socios = geaTorreSocios(), n = socios.length || 1;
  var tot = { compra: 0, torre: 0, exp: 0 }, cuotas = [];
  meses.forEach(function (ym) { var x = dlq[ym]; tot.compra += x.compra || 0; tot.torre += x.torre || 0; tot.exp += x.expensas || 0; if (x.compra > 0) cuotas.push(ym); });
  var primera = cuotas[0], ultima = cuotas[cuotas.length - 1];
  // Meses sin cuota entre la primera y la última que hay cargadas.
  var huecos = [];
  if (primera) for (var ym = primera; ym < ultima; ym = geaYmMas(ym, 1)) if (!dlq[ym] || !(dlq[ym].compra > 0)) huecos.push(ym);
  var filas = meses.map(function (ym) {
    var x = dlq[ym], t = (x.compra || 0) + (x.torre || 0), pan = geaPanelTorre(ym);
    var notas = [];
    if (!(x.compra > 0)) notas.push(!primera || ym < primera ? "antes de la primera cuota" : ym > ultima ? "sin cuota" : "la clínica no descontó cuota este mes");
    (x.otros || []).forEach(function (o) { notas.push(o.c + " " + geaFmt(o.imp)); });
    (x.avisos || []).forEach(function (a) { notas.push("⚠ " + a); });
    return { ym: ym, x: x, t: t, pan: pan, panOk: !!(pan && pan.gasto !== null && Math.abs(pan.gasto - t) < 1), notas: notas };
  });
  // ¿Alcanza lo de los que no son dueños para la cuota? (contra la última cuota)
  var cuotaUlt = ultima ? dlq[ultima].compra + (dlq[ultima].torre || 0) : 0;
  var promAjenos = c.meses.length ? c.tot.ajenos / c.meses.length : 0;
  return { socios: socios, n: n, tot: tot, pagado: tot.compra + tot.torre, cuotas: cuotas, primera: primera, ultima: ultima, huecos: huecos,
    filas: filas, cuotaUlt: cuotaUlt, promAjenos: promAjenos, cubre: cuotaUlt ? promAjenos / cuotaUlt : 0 };
}
var GEA_TORRE_COMO = 'La Clínica Colón la cobra descontándola de la liquidación de la cuenta CEOT (9042), en "Cobertura de egresos" del Detalle de liquidación: '
  + '"Compra Equipo Laparoscopía" es la cuota y "Gastos Torre Laparoscopía" un gasto fijo. Se descontó a la sociedad: cada socio puso la misma parte. '
  + 'El equipo es de {SOCIOS}: a cada uno le toca la misma parte. Abajo, en «Lo que deben los dueños a los demás», está cuánto pusieron los demás y cuánto les deben. '
  + 'Para que en adelante la paguen solo los dueños, se carga cada mes en "Otros gastos del mes" del importador.';

// Sección "La torre": cuotas que descontó la clínica y quién las puso.
function geaTorreHtml(c) {
  var T = geaTorreDatos(c);
  var h = '<div style="' + GEA_CARD + '"><div style="font-weight:800;font-size:.82rem;margin-bottom:4px">La torre (compra equipo de laparoscopía, Storz)</div>';
  if (!T) return h + '<div style="font-size:.72rem;' + GEA_DIM + '">Subí los PDF "Detalle de liquidación" de la cuenta CEOT (DLQ9042P&lt;AAAAMM&gt;.pdf, del Buzón → Liquidación Clínica) con <b>⬆ Subir archivos</b>: de ahí salen las cuotas que descontó la clínica.</div></div>';
  var n = T.n;
  var filas = T.filas.map(function (f) {
    var x = f.x, t = f.t, pan = f.pan, panTxt;
    if (!pan) panTxt = '<span style="' + GEA_DIM + '">—</span>';
    else if (pan.gasto === null) panTxt = '<span style="' + GEA_DIM + '" title="' + geaEsc(periodoNombre(pan.id)) + '">no cargado</span>';
    else panTxt = '<span title="período ' + geaEsc(periodoNombre(pan.id)) + '" style="' + (f.panOk ? 'color:#16a34a' : 'color:#b13a2c;font-weight:700') + '">' + geaFmt(pan.gasto) + (f.panOk ? ' ✓' : '') + '</span>';
    return '<tr><td style="text-align:left;white-space:nowrap" title="' + geaEsc(x.archivo || "") + '">' + geaYmCorto(f.ym) + '</td>'
      + '<td class="ipt-num">' + (x.compra ? geaFmt(x.compra) : '—') + '</td><td class="ipt-num">' + (x.torre ? geaFmt(x.torre) : '—') + '</td>'
      + '<td class="ipt-num" style="font-weight:800">' + (t ? geaFmt(t) : '—') + '</td><td class="ipt-num">' + (t ? geaFmt(t / n) : '—') + '</td>'
      + '<td class="ipt-num">' + panTxt + '</td><td class="ipt-num" style="' + GEA_DIM + '">' + (x.expensas ? geaFmt(x.expensas) : '—') + '</td>'
      + '<td style="text-align:left;font-size:.64rem;' + GEA_DIM + '">' + geaEsc(f.notas.join(" · ")) + '</td>'
      + '<td><a href="javascript:void(0)" onclick="geaBorrarDlq(\'' + f.ym + '\')" style="color:#b13a2c;font-size:.64rem">borrar</a></td></tr>';
  }).join("");
  h += '<div style="font-size:.68rem;' + GEA_DIM + ';margin-bottom:8px">' + geaEsc(GEA_TORRE_COMO).replace("{SOCIOS}", '<b>' + T.socios.map(geaNombre).join(", ") + '</b>') + '</div>'
    + '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:8px">'
    + geaKpi("Pagado de la torre", geaFmt(T.pagado), T.cuotas.length + " cuota" + (T.cuotas.length === 1 ? "" : "s") + (T.primera ? " · " + geaYmCorto(T.primera) + " a " + geaYmCorto(T.ultima) : ""), "#1f3a2e")
    + geaKpi("Le toca a cada dueño", geaFmt(T.pagado / n), "1/" + n + " cada uno")
    + (T.cuotaUlt ? geaKpi("Última cuota (" + geaYmCorto(T.ultima) + ")", geaFmt(T.cuotaUlt), "cuota + gasto torre") : "")
    + (T.cuotaUlt && T.promAjenos ? geaKpi("Lo de los no dueños cubre", Math.round(T.cubre * 100) + "% de la cuota", "aportan " + geaFmt(T.promAjenos) + " por mes en " + c.anio, T.cubre >= 1 ? "#16a34a" : "#92610f") : "")
    + '</div>'
    + (T.huecos.length ? '<div style="font-size:.68rem;color:#92610f;margin-bottom:6px">⚠ Sin cuota descontada en ' + T.huecos.map(geaYmCorto).join(", ") + ' (o falta subir ese PDF). Conviene preguntarle a la clínica si esa cuota se cobra más adelante.</div>' : '')
    + '<div class="adm-table-wrap" style="overflow:auto"><table class="adm-table"><thead><tr><th style="text-align:left">Liquidación</th><th>Cuota (compra equipo)</th><th>Gasto torre</th><th>Total torre</th><th>Cada dueño (÷' + n + ')</th>'
    + '<th title="Gasto cargado en el historial Gasto vs. recuperado (Storz), en el período en que se reparte esa liquidación">Cargado en el panel</th><th title="También lo descuenta la clínica, pero no es de la torre">Expensas (no es torre)</th><th style="text-align:left">Notas</th><th></th></tr></thead><tbody>'
    + filas
    + '<tr style="border-top:2px solid #1f3a2e;font-weight:800"><td style="text-align:left">TOTAL</td><td class="ipt-num">' + geaFmt(T.tot.compra) + '</td><td class="ipt-num">' + geaFmt(T.tot.torre) + '</td><td class="ipt-num">' + geaFmt(T.pagado) + '</td><td class="ipt-num">' + geaFmt(T.pagado / n) + '</td><td></td><td class="ipt-num" style="' + GEA_DIM + '">' + geaFmt(T.tot.exp) + '</td><td></td><td></td></tr>'
    + '</tbody></table></div>'
    + '<div style="font-size:.64rem;' + GEA_DIM + ';margin-top:5px">El precio total de la torre, la cantidad de cuotas y si hubo un anticipo no figuran en estos PDF: con esos datos se puede calcular cuánto falta.</div>'
    + (typeof geaTorreDeudaHtml === "function" ? geaTorreDeudaHtml() : "")
    + '</div>';
  return h;
}
function geaBorrarDlq(ym) {
  if (!confirm("¿Borrar el Detalle de liquidación de " + geaYmNombre(ym) + "?")) return;
  delete (geaLoad().dlq || {})[ym];
  geaSave();
  renderGastoEquipoAnual(geaAnio);
}

function geaControlHtml() {
  var h = '<div style="' + GEA_CARD + '"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">'
    + '<div style="font-weight:800;font-size:.82rem">Control: ¿cada artroscopía cobró su gasto de equipo?</div>'
    + '<div style="display:flex;gap:6px"><label style="' + GEA_BTN + '">⬆ Excel de quirófano (TRAUMATO)<input type="file" multiple accept=".xls,.xlsx,.csv" style="display:none" onchange="geaElegirTraumato(this)"></label>'
    + (geaTraumato.length ? '<button onclick="geaQuitarTraumato()" style="' + GEA_BTN + '">Cerrar</button>' : '') + '</div></div>'
    + '<div style="font-size:.68rem;' + GEA_DIM + ';margin-top:4px">En la liquidación la artroscopía (120940 / 120941) figura solo si se cobró el gasto de equipo. Subí el Excel mensual de cirugías de quirófano (el de Estadísticas): '
    + 'cada artroscopía hecha se busca en las liquidaciones de ese mes y los 4 siguientes. Los nombres de pacientes se ven solo mientras esté abierto, no se guardan.</div>';
  if (!geaTraumato.length) return h + '</div>';
  var res = geaCruzar(geaTraumato);
  var n = { ok: 0, sin: 0, pendiente: 0 };
  res.forEach(function (x) { n[x.estado]++; });
  h += '<div style="font-size:.72rem;margin:8px 0">Archivos: ' + geaTraumato.map(function (t) { return geaEsc(t.nombre) + (t.ym ? ' (' + geaYmCorto(t.ym) + ')' : ''); }).join(", ") + '</div>';
  if (!res.length) return h + '<div style="font-size:.74rem;color:#92610f">No encontré prestaciones de artroscopía en esos archivos. Si quirófano no carga el código de artroscopía, avisame y vemos otra forma de identificarlas.</div></div>';
  h += '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:8px">'
    + geaKpi("Artroscopías hechas", res.length, "")
    + geaKpi("Cobraron gasto de equipo", n.ok, "", "#16a34a")
    + geaKpi("Sin gasto de equipo", n.sin, "revisar con facturación", n.sin ? "#b13a2c" : "")
    + geaKpi("Pendientes", n.pendiente, "falta liquidar o cargar el mes", "#92610f") + '</div>';
  var orden = { sin: 0, pendiente: 1, ok: 2 };
  res.sort(function (a, b) { return orden[a.estado] - orden[b.estado] || String(a.g.fecha).localeCompare(String(b.g.fecha)); });
  h += '<div class="adm-table-wrap" style="max-height:420px;overflow:auto"><table class="adm-table"><thead><tr><th style="text-align:left">Fecha</th><th style="text-align:left">Paciente</th><th style="text-align:left">Profesional</th><th style="text-align:left">Cobertura</th><th style="text-align:left">Prestación</th><th style="text-align:left">Estado</th></tr></thead><tbody>'
    + res.map(function (x) {
        var est = x.estado === "ok" ? '<span style="color:#16a34a">✓ ' + geaYmCorto(x.hallado.ym) + ' · ' + geaFmt(x.hallado.imp) + '</span>'
          : x.estado === "sin" ? '<b style="color:#b13a2c">Sin gasto de equipo</b>' : '<span style="color:#92610f">Pendiente</span>';
        return '<tr><td style="text-align:left;white-space:nowrap">' + geaEsc(x.g.fecha) + '</td><td style="text-align:left">' + geaEsc(x.g.pac) + '</td><td style="text-align:left">' + geaEsc(x.g.prof)
          + '</td><td style="text-align:left">' + geaEsc(x.g.inst) + '</td><td style="text-align:left;font-size:.66rem">' + geaEsc(x.artro.join(" · ")) + '</td><td style="text-align:left;white-space:nowrap">' + est + '</td></tr>';
      }).join("") + '</tbody></table></div></div>';
  return h;
}
