// ═══════════════════════════════════════════════════════════════════
// datos.js — extraído de index.html (sección DATOS). Carga ANTES del
// script principal. Contiene: DOCTORES, datos de liquidación por mes,
// PERIOD_EXTRAS, IIBB/CPSM, GASTOS_A, config de grupos y %, endpoints
// de Apps Script, syncPush/syncPull, y los cargar*Remoto() de arranque.
// ═══════════════════════════════════════════════════════════════════


const DOCTORES = [
  { user:"delacolina", nombre:"DR. DE LA COLINA",  ini:"DC", apellido:"DE LA COLINA", junioKey:"DE LA COLINA, Juan Pablo", wapp:"5492235832116" },
  { user:"bruni",      nombre:"DR. BRUNI",         ini:"B",  apellido:"BRUNI",        junioKey:"BRUNI, Maximiliano",        wapp:"5492236357897" },
  { user:"corelich",   nombre:"DR. CORELICH",      ini:"C",  apellido:"CORELICH",     junioKey:"CORELICH, Daniel",          wapp:"5492236876857" },
  { user:"deganutti",  nombre:"DR. DEGANUTTI",     ini:"D",  apellido:"DEGANUTTI",    junioKey:"DEGANUTTI, Cristian",       wapp:"5492236237130" },
  { user:"fisser",     nombre:"DR. FISSER",        ini:"F",  apellido:"FISSER",       junioKey:"",                          wapp:"" },
  { user:"guilera",    nombre:"DR. GUILERA",       ini:"G",  apellido:"GUILERA",      junioKey:"",                          wapp:"" },
  { user:"labayen",    nombre:"DR. LABAYEN",       ini:"L",  apellido:"LABAYEN",      junioKey:"LABAYEN, Daniel",           wapp:"5492235837723" },
  { user:"mazzola",    nombre:"DR. MAZZOLA",       ini:"M",  apellido:"MAZZOLA",      junioKey:"MAZZOLA, Maximiliano",      wapp:"5492236021105" },
  { user:"trivellini", nombre:"DR. TRIVELLINI",    ini:"T",  apellido:"TRIVELLINI",   junioKey:"TRIVELLINI, Amilcar",       wapp:"5492236803383" },
  { user:"leon",       nombre:"DR. LEON",          ini:"L",  apellido:"LEON",         junioKey:"LEON, Joaquin",             wapp:"5492235033679" },
  { user:"perlasco",   nombre:"DR. PERLASCO",      ini:"P",  apellido:"PERLASCO",     junioKey:"PERLASCO, Camilo",          wapp:"5492235399935" },
  { user:"soule",      nombre:"DR. SOULE",         ini:"S",  apellido:"SOULE",        junioKey:"SOULE, Ivan",               wapp:"5492235726565" },
  { user:"garmendia",  nombre:"DRA. GARMENDIA",    ini:"VG", apellido:"GARMENDIA",    junioKey:"GARMENDIA, Valeria",        wapp:"5492268636272" },
];

// ── Registro de períodos ─────────────────────────────────────────────────
// Los 12 períodos de 2026 se identifican por nombre de mes SIN año ("octubre"
// = octubre 2026). Los de 2027 llevan el año pegado ("enero2027" … "diciembre2027"):
// es el mismo formato que ya reconoce prestamoPeriodoParse(). Para ampliar el
// calendario (hoy llega hasta diciembre 2027) alcanza con sumar ids a PERIODOS_2027
// y sus pares RAW/FECHAS más abajo. NO escribir listas de meses a mano en otros
// archivos: usar PERIODOS_TODOS / periodoInfo() / periodoSiguiente().
const PERIODOS_ANIO_BASE = 2026;   // año de los ids sin año ("octubre" = octubre 2026)
var MESES_NOMBRES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
var MESES_CORTOS  = ["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
var PERIODOS_2026 = MESES_NOMBRES.slice();
var PERIODOS_2027 = ["enero2027","febrero2027","marzo2027","abril2027","mayo2027","junio2027","julio2027","agosto2027","septiembre2027","octubre2027","noviembre2027","diciembre2027"];
var PERIODOS_TODOS = PERIODOS_2026.concat(PERIODOS_2027);

// id → { id, nombre ("enero"), idx (0-11), anio, corto ("Ene"), largo ("Enero"),
//        label ("Ene 27"), labelLargo ("Enero 27") } o null si no existe.
function periodoInfo(id) {
  var m = /^([a-z]+)((?:19|20)\d{2})?$/.exec(String(id == null ? '' : id).trim().toLowerCase());
  if (!m) return null;
  var idx = MESES_NOMBRES.indexOf(m[1]);
  if (idx === -1) return null;
  var anio = m[2] ? parseInt(m[2], 10) : PERIODOS_ANIO_BASE;
  var largo = m[1].charAt(0).toUpperCase() + m[1].slice(1);
  return { id: id, nombre: m[1], idx: idx, anio: anio, corto: MESES_CORTOS[idx],
           largo: largo, label: MESES_CORTOS[idx] + ' ' + String(anio).slice(2), labelLargo: largo + ' ' + String(anio).slice(2) };
}
// (anio, idx 0-11) → id de período ("octubre", "enero2027") o null si el panel no lo cubre.
function periodoIdDe(anio, idx) {
  var id = anio === PERIODOS_ANIO_BASE ? MESES_NOMBRES[idx] : MESES_NOMBRES[idx] + anio;
  return PERIODOS_TODOS.indexOf(id) !== -1 ? id : null;
}
// Nombre para mostrar con año corto: "Octubre 26", "Enero 27".
function periodoNombre(id) {
  var i = periodoInfo(id);
  if (!i) return String(id).charAt(0).toUpperCase() + String(id).slice(1);
  return i.labelLargo;
}
function periodoSiguiente(id) {
  var i = PERIODOS_TODOS.indexOf(id);
  return (i === -1 || i === PERIODOS_TODOS.length - 1) ? null : PERIODOS_TODOS[i + 1];
}
function periodoAnterior(id) {
  var i = PERIODOS_TODOS.indexOf(id);
  return i > 0 ? PERIODOS_TODOS[i - 1] : null;
}
// Período de una fecha (por defecto hoy). Antes del primer mes cubierto devuelve
// el primero, después del último devuelve el último.
// Mes siguiente de cada período (febrero→marzo … diciembre→enero2027). Lo usan
// los Gastos A, que se descuentan de un mes para cubrir el siguiente. "enero"
// queda afuera a propósito (así era antes: enero 2026 no tiene Gastos A).
var PERIODO_SIG = {};
PERIODOS_TODOS.forEach(function(id, i) {
  if (id !== "enero" && PERIODOS_TODOS[i + 1]) PERIODO_SIG[id] = PERIODOS_TODOS[i + 1];
});
// "Marzo 2026" del mes siguiente a `id`, o "" si no hay.
function periodoSigLabel(id) {
  return PERIODO_SIG[id] ? periodoInfo(PERIODO_SIG[id]).labelLargo : "";
}
function periodoDeFecha(d) {
  d = d || new Date();
  var id = periodoIdDe(d.getFullYear(), d.getMonth());
  if (id) return id;
  return d.getFullYear() < PERIODOS_ANIO_BASE ? PERIODOS_TODOS[0] : PERIODOS_TODOS[PERIODOS_TODOS.length - 1];
}

// ── Nómina — override remoto de nombre/WhatsApp (pantalla "Nómina" del Home) ──
// No cubre altas/bajas ni pertenencia a grupos (Sueldo Director, Préstamo
// Casa, Retención Ganancias, exención CPSM) — eso sigue en DOCTORES/los
// arrays de grupos más abajo, a propósito (ver comentario en Code.js).
var NOMINA_REMOTA = {};
function aplicarNominaRemota() {
  DOCTORES.forEach(function(d) {
    var o = NOMINA_REMOTA[d.user];
    if (!o) return;
    if (o.nombre) d.nombre = o.nombre;
    if (o.wapp !== undefined) d.wapp = o.wapp;
  });
}
async function cargarNominaRemota() {
  try {
    var resp = await fetch(authURL(LIQUIDACION_ENDPOINT + '?action=leerNomina'));
    var data = await resp.json();
    if (data.ok) { NOMINA_REMOTA = data.valores || {}; aplicarNominaRemota(); }
  } catch (e) { /* mantiene los valores hardcodeados */ }
}

const MAYO = [
  { fecha:"04/05", items:[["Cheque", 2353953.18]] },
  { fecha:"08/05", items:[["Cheque", 267456]] },
  { fecha:"15/05", items:[["Cheque bruto",964752],["IIBB",530453],["A distribuir",434299]] },
  { fecha:"22/05", items:[["Cheque bruto",964752],["CPSM",757790.01],["A distribuir",206961.99]] },
  { fecha:"29/05", items:[["Cheque",522799.06]] },
];

var PERIODO_IIBB = { enero:null, febrero:{
  "BRUNI":305088.61,"CORELICH":285330.09,"DE LA COLINA":265359.10,"DEGANUTTI":494812.93,
  "LABAYEN":116214.12,"LEON":102829.31,"MAZZOLA":136185.10,"PERLASCO":140221.79,"SOULE":127686.81,"TRIVELLINI":150419.73,
}, marzo:{
  "BRUNI":693688.67,"CORELICH":675445.70,"DE LA COLINA":596088.81,"DEGANUTTI":1004275.11,
  "LABAYEN":167379.19,"LEON":221652.00,"MAZZOLA":276380.89,"PERLASCO":306937.85,"SOULE":259962.22,"TRIVELLINI":357562.07,
}, abril:{}, mayo:null, junio:null, julio:null, agosto:null, septiembre:null, octubre:null, noviembre:null, diciembre:null };
var PERIODO_CPSM = { enero:null, febrero:{
  "BRUNI":935603.40,"CORELICH":875010.69,"DE LA COLINA":813766.46,"DEGANUTTI":1517423.59,
  "LEON":315342.65,"MAZZOLA":417633.55,"PERLASCO":430012.70,"SOULE":391572.17,"TRIVELLINI":461286.35,
}, marzo:{
  "BRUNI":991283.81,"CORELICH":964922.43,"DE LA COLINA":851555.45,"DEGANUTTI":1434678.73,
  "LEON":316645.71,"MAZZOLA":394829.84,"PERLASCO":438482.64,"SOULE":371374.60,"TRIVELLINI":510802.96,
}, abril:{
  "BRUNI":578355.32,"CORELICH":166600.58,"DE LA COLINA":724804.25,"DEGANUTTI":1077114.18,
  "LEON":228514.58,"MAZZOLA":477652.69,"PERLASCO":506303.83,"SOULE":448966.49,"TRIVELLINI":617015.18,
}, mayo:null, junio:null, julio:null, agosto:{
  "BRUNI":978146.45,"CORELICH":358263.80,"DE LA COLINA":1149627.10,"DEGANUTTI":1928352.40,
  "LEON":331733.60,"MAZZOLA":790061.80,"PERLASCO":402392.85,"SOULE":421247.45,"TRIVELLINI":953503.20,
}, septiembre:null, octubre:{
  // 5% de Diferidos+OSDE de Agosto (M-2) por profesional — mismo criterio que
  // agosto (línea de arriba), calculado desde el Sheet (pestaña Ago-2026 +
  // sección OSDE AL DÍA de RESUMEN) porque esta vez no había Excel de
  // honorarios armado. LABAYEN exento (queda afuera, esLab ya lo pone en 0).
  // GARMENDIA en 0: sin Diferidos/OSDE en agosto (recién arrancó en septiembre).
  "BRUNI":955060,"CORELICH":408139,"DE LA COLINA":672214,"DEGANUTTI":1570463,
  "LEON":324107,"MAZZOLA":545651,"PERLASCO":533479,"SOULE":445577,"TRIVELLINI":1077158,
  "GARMENDIA":0,
}, noviembre:null, diciembre:null };

function calcularCPSMDesde(rawData, osdeMap) {
  var difMap = {}, totalDif = 0;
  rawData.forEach(function(row) {
    var dif = 0;
    ["f1","f2","f3","f4","f5","f6","f7"].forEach(function(k){ dif += (row[k]||0); });
    difMap[row.k] = dif;
    totalDif += dif;
  });
  var totalOsde = 0;
  Object.keys(osdeMap).forEach(function(k){ totalOsde += osdeMap[k]||0; });
  var totalCPSM = (totalDif + totalOsde) * 0.05;
  var result = {};
  rawData.forEach(function(row) {
    var k = row.k;
    var pctDif  = totalDif  > 0 ? (difMap[k] / totalDif)        : 0;
    var pctOsde = totalOsde > 0 ? ((osdeMap[k]||0) / totalOsde) : 0;
    result[k] = Math.round(totalCPSM * (pctDif + pctOsde) / 2);
  });
  return result;
}

// ── OSDE y Centro Médico por período ─────────────────────────
// pendiente:true → mostrar "Pendiente" con nota de timing
// pendiente:false → m tiene los importes individuales
const PERIOD_EXTRAS = {
  enero: {
    // Sin cheques Colón, sin CEM (no hay liquidación previa), sin IIBB/CPSM/Gastos A en la planilla
    osde: { pendiente: false, fecha: "Ene 2026", m: {
      "BRUNI":        3009206.82,
      "CORELICH":     2330206.90,
      "DE LA COLINA": 2744293.54,
      "DEGANUTTI":    7010794.29,
      "LABAYEN":      2867248.38,
      "LEON":         1229402.64,
      "MAZZOLA":      1936694.64,
      "PERLASCO":     1589478.47,
      "SOULE":        1800380.15,
      "TRIVELLINI":   1203682.73,
    }},
  },
  febrero: {
    osde: { pendiente: false, fecha: "Feb 2026", m: {
      "BRUNI":        3284007.84,
      "CORELICH":     3096335.81,
      "DE LA COLINA": 3938342.99,
      "DEGANUTTI":    8905431.86,
      "LABAYEN":      421091.74,
      "LEON":         1491639.32,
      "MAZZOLA":      1054052.37,
      "PERLASCO":     1252361.80,
      "SOULE":        941182.66,
      "TRIVELLINI":   3143286.84,
    }},
    // CEM de Febrero = liquidación de Enero — acreditado 1ra semana de Febrero
    cm: { pendiente: false, fecha: "Liquid. Enero", m: {
      "BRUNI":        455123.77,
      "CORELICH":     68079.46,
      "DE LA COLINA": 193206.98,
      "DEGANUTTI":    1183510.92,
      "LABAYEN":      195728.44,
      "LEON":         105901.38,
      "MAZZOLA":      154754.69,
      "PERLASCO":     241114.74,
      "SOULE":        328420.34,
      "TRIVELLINI":   226085.97,
    }},
  },
  marzo: {
    osde: { pendiente: false, fecha: "Mar 2026", m: {
      "BRUNI":        1288158.04,
      "CORELICH":     2349145.93,
      "DE LA COLINA": 1801872.37,
      "DEGANUTTI":    7168767.30,
      "LABAYEN":      3056471.19,
      "LEON":         1060987.89,
      "MAZZOLA":      2529849.46,
      "PERLASCO":     668603.07,
      "SOULE":        1011939.78,
      "TRIVELLINI":   4878995.40,
    }},
    // CEM de Marzo = liquidación de Febrero — acreditado 1ra semana de Marzo
    cm: { pendiente: false, fecha: "Liquid. Febrero", m: {
      "BRUNI":        3876051.84,
      "CORELICH":     1185765.28,
      "DE LA COLINA": 1386378.10,
      "DEGANUTTI":    653571.00,
      "LABAYEN":      2725717.44,
      "LEON":         1139704.56,
      "MAZZOLA":      616086.28,
      "PERLASCO":     1427288.75,
      "SOULE":        1684122.28,
      "TRIVELLINI":   440880.34,
    }},
  },
  abril: {
    osde: { pendiente: false, fecha: "Abr 2026", m: {
      "BRUNI":        2959887.21,
      "CORELICH":     4543844.66,
      "DE LA COLINA": 3464228.14,
      "DEGANUTTI":    2223257.27,
      "LABAYEN":      2289546.71,
      "LEON":         782358.87,
      "MAZZOLA":      1051237.80,
      "PERLASCO":     2843152.46,
      "SOULE":        1584976.31,
      "TRIVELLINI":   3767888.21,
    }},
    // CEM de Abril = liquidación de Marzo — acreditado 1ra semana de Abril
    cm: { pendiente: false, fecha: "Liquid. Marzo", m: {
      "BRUNI":        505254.34,
      "CORELICH":     452124.37,
      "DE LA COLINA": 313097.47,
      "DEGANUTTI":    803002.42,
      "LABAYEN":      155132.40,
      "LEON":         362063.79,
      "MAZZOLA":      762097.96,
      "PERLASCO":     99134.82,
      "SOULE":        335574.61,
      "TRIVELLINI":   360087.16,
    }},
  },
  mayo: {
    osde: { pendiente: false, fecha: "~3ra sem. de Junio", m: {
      "BRUNI":        2852488,
      "CORELICH":     4074983,
      "DE LA COLINA": 2586496,
      "DEGANUTTI":    5180664,
      "LABAYEN":      3365236,
      "LEON":         1323011,
      "MAZZOLA":      1885359,
      "PERLASCO":     1624560,
      "SOULE":        1434395,
      "TRIVELLINI":   2842621,
    }},
    // CEM de Mayo = liquidación de Abril — acreditado 1ra semana de Mayo
    cm: { pendiente: false, fecha: "Liquid. Abril", m: {
      "BRUNI":        2251335.09,
      "CORELICH":     720266.46,
      "DE LA COLINA": 1315259.64,
      "DEGANUTTI":    5112803.76,
      "LABAYEN":      487172.31,
      "LEON":         1312975.80,
      "MAZZOLA":      818701.09,
      "PERLASCO":     2326092.04,
      "SOULE":        1326296.57,
      "TRIVELLINI":   2137674.11,
    }},
  },
  junio: {
    osde: { pendiente: false, fecha: "Jun 2026", m: {
      "BRUNI":        4571883.44,
      "CORELICH":     2869216.75,
      "DE LA COLINA": 2938713.35,
      "DEGANUTTI":    6251211.94,
      "LABAYEN":      3824795,
      "LEON":         836441.22,
      "MAZZOLA":      982880.48,
      "PERLASCO":     476548.11,
      "SOULE":        987844.52,
      "TRIVELLINI":   1079679.31,
    }},
    // CEM de Junio = liquidación de Mayo — acreditado 01/06/2026
    cm: { pendiente: false, fecha: "Liquid. Mayo", m: {
      "BRUNI":        1274938,
      "CORELICH":     2182505,
      "DE LA COLINA": 1029425,
      "DEGANUTTI":    2361968,
      "LABAYEN":      215415,
      "LEON":         750227,
      "MAZZOLA":      1123420,
      "PERLASCO":     295991,
      "SOULE":        1345730,
      "TRIVELLINI":   3403479,
    }},
  },
  julio: {
    osde: { pendiente: true, fecha: "~3ra sem. de Agosto", m: {} },
    cm:   { pendiente: true, fecha: "primeros días de Agosto", m: {} },
  },
  agosto: {
    osde: { pendiente: true, fecha: "~3ra sem. de Sep",    m: {} },
    cm:   { pendiente: true, fecha: "1ra sem. de Ago",     m: {} },
  },
  septiembre: {
    osde: { pendiente: true, fecha: "~3ra sem. de Oct",    m: {} },
    cm:   { pendiente: true, fecha: "1ra sem. de Sep",     m: {} },
  },
  octubre: {
    osde: { pendiente: true, fecha: "~3ra sem. de Nov",    m: {} },
    cm:   { pendiente: true, fecha: "1ra sem. de Oct",     m: {} },
  },
  noviembre: {
    osde: { pendiente: true, fecha: "~3ra sem. de Dic",    m: {} },
    cm:   { pendiente: true, fecha: "1ra sem. de Nov",     m: {} },
  },
  diciembre: {
    osde: { pendiente: true, fecha: "~3ra sem. de Ene",    m: {} },
    cm:   { pendiente: true, fecha: "1ra sem. de Dic",     m: {} },
  },
};

// OSDE/CEM de los períodos 2027: mismo calendario que el resto (CEM la 1ra semana
// del mes, OSDE ~3ra semana del mes siguiente).
PERIODOS_2027.forEach(function(pid) {
  var info = periodoInfo(pid);
  var sig = MESES_CORTOS[(info.idx + 1) % 12];
  PERIOD_EXTRAS[pid] = {
    osde: { pendiente: true, fecha: "~3ra sem. de " + sig,  m: {} },
    cm:   { pendiente: true, fecha: "1ra sem. de " + info.corto, m: {} },
  };
});

function getExtra(periodo, tipo, apellido) {
  var p = PERIOD_EXTRAS[periodo];
  if (!p || !p[tipo]) return { val: null, pendiente: true, fecha: "" };
  var e = p[tipo];
  var val = (!e.pendiente && (apellido in e.m)) ? e.m[apellido] : null;
  return { val: val, pendiente: e.pendiente || val === null, fecha: e.fecha };
}

const FEBRERO_RAW = [
  { k:"BRUNI", f1:1656879.412784577, f2:1226826.680608093, f3:4345627.037334692, f4:4345627.037334692, f5:2466223.884119967 },
  { k:"CORELICH", f1:589626.9199361509, f2:436585.8078752607, f3:1546460.572473815, f4:1546460.572473815, f5:877645.0364741734 },
  { k:"DE LA COLINA", f1:1207022.784164229, f2:893732.9683068922, f3:3165752.923882245, f4:3165752.923882245, f5:1796623.45733415 },
  { k:"DEGANUTTI", f1:1718597.750535375, f2:1272525.663196216, f3:4507500.541923946, f4:4507500.541923946, f5:2558090.098085046 },
  { k:"LABAYEN", f1:217523.2712209744, f2:161063.835260375, f3:570515.2718861476, f4:570515.2718861476, f5:323777.9905391472 },
  { k:"LEON", f1:494286.9245354636, f2:365991.8653202971, f3:1296404.920532137, f4:1296404.920532137, f5:735733.8195474688 },
  { k:"MAZZOLA", f1:1496224.536674106, f2:1107870.716244415, f3:3924264.946697086, f4:3924264.946697086, f5:2227093.088295726 },
  { k:"PERLASCO", f1:1131121.013067606, f2:837531.9453668768, f3:2966679.420938094, f4:2966679.420938094, f5:1683645.554850044 },
  { k:"SOULE", f1:418339.8772942434, f2:309757.3179235479, f3:1097212.668307507, f4:1097212.668307507, f5:622688.5246458312 },
  { k:"TRIVELLINI", f1:1831486.124187272, f2:1356113.199898025, f3:4803581.696024329, f4:4803581.696024329, f5:2726121.640508445 },
];
const FEBRERO_FECHAS = ["02/02","06/02","13/02","20/02","27/02"];

const MARZO_RAW = [
  { k:"BRUNI", f1:109812.5404874975, f2:1329055.113174606, f3:4688205.399220314, f4:4688205.399220314, f5:2668778.066856623 },
  { k:"CORELICH", f1:106997.25782023, f2:1294981.902525321, f3:4568013.084732177, f4:4568013.084732177, f5:2600358.152327277 },
  { k:"DE LA COLINA", f1:94355.10543780372, f2:1141974.630397697, f3:4028284.135798472, f4:4028284.135798472, f5:2293115.474521095 },
  { k:"DEGANUTTI", f1:159006.9108936832, f2:1924451.86146485, f3:6788451.071760624, f4:6788451.071760624, f5:3864350.595913966 },
  { k:"LABAYEN", f1:26495.44261322251, f2:320672.8787495536, f3:1131164.770094579, f4:1131164.770094579, f5:643919.6817040873 },
  { k:"LEON", f1:35077.22399660694, f2:424537.7049078401, f3:1497545.090938645, f4:1497545.090938645, f5:852483.0190866919 },
  { k:"MAZZOLA", f1:43743.71518679657, f2:529427.769179831, f3:1867541.91106292, f4:1867541.91106292, f5:1063105.061909001 },
  { k:"PERLASCO", f1:48568.2434035667, f2:587818.7677551124, f3:2073514.554388913, f4:2073514.554388913, f5:1180355.742302038 },
  { k:"SOULE", f1:41150.95984753362, f2:498047.7944924179, f3:1756849.912440287, f4:1756849.912440287, f5:1000093.236925877 },
  { k:"TRIVELLINI", f1:56600.40511305911, f2:685031.5773527701, f3:2416430.069563068, f4:2416430.069563068, f5:1375561.653253342 },
];
const MARZO_FECHAS = ["02/03","06/03","13/03","20/03","27/03"];

const ABRIL_RAW = [
  { k:"BRUNI", f1:2880829.23232516, f2:638145.8013514152, f3:2259184.949847677, f4:2259184.949847677, f5:1340625.273008795 },
  { k:"CORELICH", f1:829899.6347962342, f2:183834.9047370795, f3:650818.4323381357, f4:650818.4323381357, f5:386202.8377053842 },
  { k:"DE LA COLINA", f1:3610439.481565487, f2:799765.1406552874, f3:2831355.099970727, f4:2831355.099970727, f5:1680157.352384552 },
  { k:"DEGANUTTI", f1:5365514.259965064, f2:1188539.86854483, f3:4207708.297420521, f4:4207708.297420521, f5:2496900.523948291 },
  { k:"LABAYEN", f1:1059389.037357507, f2:234670.1632299687, f3:830787.1019831279, f4:830787.1019831279, f5:492998.2317222019 },
  { k:"LEON", f1:1137086.223069146, f2:251881.2260317317, f3:891718.2778527847, f4:891718.2778527847, f5:529155.4636878775 },
  { k:"MAZZOLA", f1:2379379.701876311, f2:527067.3976560679, f3:1865941.497724043, f4:1865941.497724043, f5:1107270.270180136 },
  { k:"PERLASCO", f1:2522293.177457561, f2:558724.8223223346, f3:1978016.163428192, f4:1978016.163428192, f5:1173776.613238559 },
  { k:"SOULE", f1:2236466.524517586, f2:495410.0390504514, f3:1753867.06589, f4:1753867.06589, f5:1040764.065902815 },
  { k:"TRIVELLINI", f1:3073912.083869938, f2:680916.4764208327, f3:2410603.113544789, f4:2410603.113544789, f5:1430478.481821388 },
];
const ABRIL_FECHAS = ["06/04","10/04","17/04","24/04","30/04"];

const JUNIO_RAW = [
  { k:"BRUNI, Maximiliano",      f1:4018182, f2:782320,  f3:2770000, f4:2770000, f5:1610000 },
  { k:"CORELICH, Daniel",        f1:1291234, f2:251403,  f3:890000,  f4:890000,  f5:517000  },
  { k:"DE LA COLINA, Juan Pablo",f1:4607554, f2:897107,  f3:3176000, f4:3176000, f5:1846000 },
  { k:"DEGANUTTI, Cristian",     f1:8273217, f2:1610797, f3:5702000, f4:5702000, f5:3308000 },
  { k:"LABAYEN, Daniel",         f1:956057,   f2:186143,  f3:659000,  f4:659000,  f5:383000  },
  { k:"LEON, Joaquin",           f1:1456969,  f2:283699,  f3:1004000, f4:1004000, f5:583000  },
  { k:"MAZZOLA, Maximiliano",    f1:3614789,  f2:703866,  f3:2492000, f4:2492000, f5:1446000 },
  { k:"PERLASCO, Camilo",        f1:1844425,  f2:359141,  f3:1271000, f4:1271000, f5:738000  },
  { k:"SOULE, Ivan",             f1:1860629,  f2:362283,  f3:1282000, f4:1282000, f5:744000  },
  { k:"TRIVELLINI, Amilcar",     f1:3990530,  f2:776941,  f3:2751000, f4:2751000, f5:1598000 },
];
const JUNIO_FECHAS = ["01/06","09/06","16/06","23/06","30/06"];

const JULIO_RAW = [
  { k:"BRUNI",        f1:4953088,  f2:859853,  f3:3057254, f4:3057254, f5:1728182 },
  { k:"CORELICH",     f1:1592633,  f2:276480,  f3:983040,  f4:983040,  f5:555686  },
  { k:"DE LA COLINA", f1:5677736,  f2:985651,  f3:3504538, f4:3504538, f5:1981019 },
  { k:"DEGANUTTI",    f1:10196832, f2:1770163, f3:6293914, f4:6293914, f5:3557776 },
  { k:"LABAYEN",      f1:1178548,  f2:204595,  f3:727450,  f4:727450,  f5:411207  },
  { k:"LEON",         f1:1795693,  f2:311731,  f3:1108378, f4:1108378, f5:626535  },
  { k:"MAZZOLA",      f1:4455390,  f2:773453,  f3:2750054, f4:2750054, f5:1554530 },
  { k:"PERLASCO",     f1:2273483,  f2:394675,  f3:1403290, f4:1403290, f5:793241  },
  { k:"SOULE",        f1:2293391,  f2:398131,  f3:1415578, f4:1415578, f5:800187  },
  { k:"TRIVELLINI",   f1:5395044,  f2:936576,  f3:3330048, f4:3330048, f5:1882385 },
];
const JULIO_FECHAS = ["01/07","10/07","17/07","24/07","31/07"];

// Agosto en adelante — se llenan dinámicamente desde el endpoint al cargar
var AGOSTO_RAW        = []; var AGOSTO_FECHAS        = [];
var SEPTIEMBRE_RAW    = []; var SEPTIEMBRE_FECHAS    = [];
var OCTUBRE_RAW       = []; var OCTUBRE_FECHAS       = [];
var NOVIEMBRE_RAW     = []; var NOVIEMBRE_FECHAS     = [];
var DICIEMBRE_RAW     = []; var DICIEMBRE_FECHAS     = [];
// 2027 — mismo patrón (ids con año: ENERO2027_RAW, …). Los llena el endpoint cuando
// existan las pestañas "Ene-2027" … del Sheet de liquidaciones.
var ENERO2027_RAW     = []; var ENERO2027_FECHAS     = [];
var FEBRERO2027_RAW   = []; var FEBRERO2027_FECHAS   = [];
var MARZO2027_RAW     = []; var MARZO2027_FECHAS     = [];
var ABRIL2027_RAW     = []; var ABRIL2027_FECHAS     = [];
var MAYO2027_RAW      = []; var MAYO2027_FECHAS      = [];
var JUNIO2027_RAW     = []; var JUNIO2027_FECHAS     = [];
var JULIO2027_RAW       = []; var JULIO2027_FECHAS       = [];
var AGOSTO2027_RAW      = []; var AGOSTO2027_FECHAS      = [];
var SEPTIEMBRE2027_RAW  = []; var SEPTIEMBRE2027_FECHAS  = [];
var OCTUBRE2027_RAW     = []; var OCTUBRE2027_FECHAS     = [];
var NOVIEMBRE2027_RAW   = []; var NOVIEMBRE2027_FECHAS   = [];
var DICIEMBRE2027_RAW   = []; var DICIEMBRE2027_FECHAS   = [];

// ── Cheques diferidos Colón Mayo 2026 — importes individuales por profesional ──
const MAYO_RAW = [
  { k:"BRUNI",        f1:2700726, f2:309127, f3:1115064, f4:1115064, f5:604253  },
  { k:"CORELICH",     f1:1989512, f2:227721, f3:821421,  f4:821421,  f5:445128  },
  { k:"DE LA COLINA", f1:2336715, f2:267462, f3:964773,  f4:964773,  f5:522810  },
  { k:"DEGANUTTI",    f1:6492380, f2:743122, f3:2680547, f4:2680547, f5:1452588 },
  { k:"LABAYEN",      f1:1484225, f2:169885, f3:612800,  f4:612800,  f5:332077  },
  { k:"LEON",         f1:1397332, f2:159939, f3:576925,  f4:576925,  f5:312635  },
  { k:"MAZZOLA",      f1:2355502, f2:269612, f3:972530,  f4:972530,  f5:527014  },
  { k:"PERLASCO",     f1:1451346, f2:166122, f3:599226,  f4:599226,  f5:324720  },
  { k:"SOULE",        f1:1019230, f2:116662, f3:420816,  f4:420816,  f5:228040  },
  { k:"TRIVELLINI",   f1:2257093, f2:258348, f3:931899,  f4:931899,  f5:504996  },
];
// CPSM Junio = 5% fact. Mayo, distribuido por participacion ponderada
PERIODO_CPSM.junio = calcularCPSMDesde(MAYO_RAW, PERIOD_EXTRAS.mayo.osde.m);
const MAYO_FECHAS = ["04/05","08/05","15/05","22/05","29/05"];

// Totales brutos de los cheques diferidos Colón — Julio 2026
const JULIO_CHEQUES = [
  { fecha:"01/07", bruto:41474813,  ret:1658992.51, neto:39815820.27 },
  { fecha:"10/07", bruto:7200000,   ret:288000,     neto:6912000     },
  { fecha:"17/07", bruto:25600000,  ret:1024000,    neto:24576000    },
  { fecha:"24/07", bruto:25600000,  ret:1024000,    neto:24576000    },
  { fecha:"31/07", bruto:14470977,  ret:578839.07,  neto:13892137.93 },
];

const GASTOS_A = {
  marzo: 19500000.00,
  abril: 20024038.40,
  mayo:  25344799.60,
  junio: 23868442.00,
  julio: null, agosto: null, septiembre: null, octubre: null, noviembre: null, diciembre: null,
};
// Períodos 2027: sin dato todavía (se completan solos al cargar cada mes).
PERIODOS_2027.forEach(function(pid) {
  GASTOS_A[pid] = null;
  PERIODO_IIBB[pid] = null;
  PERIODO_CPSM[pid] = null;
});

// Retención Ganancias — aplica desde Agosto 2026 en adelante
// Base de cálculo: bruto total (cheques Colón + OSDE + CEM)
// Default parejo 15% para todos los socios — editable por profesional desde
// el panel admin ("Retención Ganancias" en el menú lateral). El override editado
// se guarda en el Script (compartido, no por navegador) y pisa este default.
// FISSER/GUILERA = null (externos, no participan de ningún cheque).
const APORTE_CEOT_PCT = {
  "BRUNI":        0.15,
  "CORELICH":     0.15,
  "DEGANUTTI":    0.15,
  "LABAYEN":      0.15,
  "TRIVELLINI":   0.15,
  "DE LA COLINA": 0.15,
  "LEON":         0.15,
  "MAZZOLA":      0.15,
  "PERLASCO":     0.15,
  "SOULE":        0.15,
  "FISSER":       null,
  "GUILERA":      null,
  "GARMENDIA":    0.15,
};
const APORTE_CEOT_DESDE = ["agosto","septiembre","octubre","noviembre","diciembre"].concat(PERIODOS_2027); // desde Agosto 2026 en adelante

// % de incidencia fija de cada socio para repartir un monto total cualquiera
// (p.ej. el fondo acumulado de Retención Ganancias) — NO es el % de Retención
// Ganancias de arriba (ese se aplica sobre los honorarios propios de cada uno;
// este es la proporción de participación societaria de cada uno sobre CUALQUIER
// monto a repartir, suma 100%). Datos provistos por Marcelo (25/08/2026).
//
// DE DONDE SALEN: son el promedio de los meses pasados de cada socio. El
// 03/11/2026 se compararon contra la planilla del contador ("NETO FINAL A
// PERCIBIR", dic-2025 a ago-2026), que da otros porcentajes — Bruni 11,92% en
// vez de 13,16%, Deganutti 26,70% en vez de 21,95% — porque toma una ventana
// mas corta. Sobre el reparto del fondo de Ganancias esa diferencia le movia
// 10 millones a Deganutti. Marcelo decidio mantener estos: no son la planilla
// del contador desactualizada, son otra base. Si alguien vuelve a encontrar la
// diferencia, ya esta mirada.
//
// GARMENDIA no participa de este reparto: entra solo en los anticipos de
// Ganancias 2027, con INCIDENCIA_GARMENDIA_ANT_PCT (ver abajo).
const INCIDENCIA_FONDO_PCT = {
  "BRUNI":        0.1316,
  "CORELICH":     0.0910,
  "DE LA COLINA": 0.1151,
  "DEGANUTTI":    0.2195,
  "LABAYEN":      0.0522,
  "LEON":         0.0506,
  "MAZZOLA":      0.0870,
  "PERLASCO":     0.0764,
  "SOULE":        0.0601,
  "TRIVELLINI":   0.1165,
};

// La Dra. Garmendia entra SOLO en los anticipos de Ganancias 2027 (decisión de
// Marcelo, 03/11/2026): el plan de facilidades y los dividendos son de un
// ejercicio anterior a su alta (agosto 2026), así que de esos dos no participa.
// Su % sale de comparar su neto promedio mensual (nov+dic 2026: 19.621.000 / 2)
// contra el promedio mensual del grupo (764.025.029 / 9 meses, dic-2025 a
// ago-2026) = 10,3593%. Los otros diez se diluyen a prorrata sobre los
// anticipos, conservando su peso relativo entre sí, para que los once den 100%.
const INCIDENCIA_GARMENDIA_ANT_PCT = 0.103593;
function incidenciaAnticipoPct(apellido) {
  if (apellido === "GARMENDIA") return INCIDENCIA_GARMENDIA_ANT_PCT;
  return (INCIDENCIA_FONDO_PCT[apellido] || 0) * (1 - INCIDENCIA_GARMENDIA_ANT_PCT);
}
// Apellidos del reparto del fondo: los diez del plan, más Garmendia al final
// (solo anticipos).
function incidenciaApellidos() {
  return Object.keys(INCIDENCIA_FONDO_PCT).concat(["GARMENDIA"]);
}

// % de Retención Ganancias para mostrar: "15%", "15,47%" (hasta 2 decimales,
// coma decimal). Antes cada pantalla lo armaba a su manera: unas con
// Math.round (un 15,47% salía "15%" en el comprobante) y otras con pct*100
// crudo (salía "11.690000000000001%" en el portal). Usar siempre esta.
function pctRetTxt(p) {
  return (Math.round((p || 0) * 10000) / 100).toLocaleString("es-AR", { maximumFractionDigits: 2 }) + "%";
}

// Devuelve el % de Retención Ganancias vigente para un apellido: usa el override
// editado a mano en el panel admin si existe, si no cae al default de arriba.
function getAporteCeotPct(apellido) {
  var def = APORTE_CEOT_PCT[apellido];
  if (def === null || def === undefined) return def;
  if (APORTE_PCT_REMOTO && APORTE_PCT_REMOTO[apellido] !== undefined && APORTE_PCT_REMOTO[apellido] !== null) {
    return APORTE_PCT_REMOTO[apellido];
  }
  return def;
}

// Meses "cerrados" con "Cerrar mes" en el panel Retención Ganancias: guardan una foto
// del % de cada profesional en ese momento. Una vez cerrado, ese mes ya no se
// mueve aunque después cambies el % vigente — solo lo usan los meses abiertos.
// Compartido en el Script (mismo patrón que APORTE_PCT_REMOTO, ver arriba) —
// antes vivía solo en localStorage: un mes cerrado desde un dispositivo no
// aparecía cerrado desde otro.
var APORTE_CERRADOS_REMOTO = {};
async function cargarAporteCerradosRemoto() {
  try {
    var resp = await fetch(authURL(LIQUIDACION_ENDPOINT + '?action=leerAporteCerrados'));
    var data = await resp.json();
    if (data.ok) APORTE_CERRADOS_REMOTO = data.valores || {};
  } catch (e) { /* mantiene lo que ya había cargado */ }
}

function getAporteCerrados() {
  return APORTE_CERRADOS_REMOTO || {};
}

// Devuelve el % de Retención Ganancias a usar para un período/profesional puntual:
// el congelado si ese mes ya está cerrado, si no el vigente (getAporteCeotPct).
function getAporteCeotPctPeriodo(periodo, apellido) {
  var cerrados = getAporteCerrados();
  if (cerrados[periodo] && cerrados[periodo][apellido] !== undefined && cerrados[periodo][apellido] !== null) {
    return cerrados[periodo][apellido];
  }
  return getAporteCeotPct(apellido);
}

async function cerrarMesAporteCeot(periodo) {
  var label = periodoNombre(periodo);
  if (!confirm('¿Cerrar ' + label + '? Se guarda el % actual de cada profesional para este mes — si después cambiás los porcentajes, los montos de ' + label + ' ya no se van a mover.')) return;
  var stPre = document.getElementById("aporte-ceot-status");
  if (stPre) stPre.textContent = "Cerrando " + label + "…";
  var socios = DOCTORES.filter(function(d) { return APORTE_CEOT_PCT[d.apellido] !== null; });
  var cerrados = Object.assign({}, APORTE_CERRADOS_REMOTO);
  var snap = {};
  socios.forEach(function(d) { snap[d.apellido] = getAporteCeotPct(d.apellido); });
  cerrados[periodo] = snap;
  try {
    var url = LIQUIDACION_ENDPOINT + '?action=setAporteCerrados&valores=' + encodeURIComponent(JSON.stringify(cerrados));
    var data = await (await fetch(authURL(url))).json();
    if (!data.ok) throw new Error(data.error || 'error desconocido');
    APORTE_CERRADOS_REMOTO = cerrados;
    renderAporteCeot();
  } catch (e) {
    alert('No se pudo cerrar ' + label + ': ' + e.message);
    var stErr = document.getElementById("aporte-ceot-status");
    if (stErr) stErr.textContent = "";
  }
}

async function reabrirMesAporteCeot(periodo) {
  var label = periodoNombre(periodo);
  if (!confirm('¿Reabrir ' + label + '? Vuelve a usar el % vigente actual en vez del que quedó guardado al cerrarlo.')) return;
  var cerrados = Object.assign({}, APORTE_CERRADOS_REMOTO);
  delete cerrados[periodo];
  try {
    var url = LIQUIDACION_ENDPOINT + '?action=setAporteCerrados&valores=' + encodeURIComponent(JSON.stringify(cerrados));
    var data = await (await fetch(authURL(url))).json();
    if (!data.ok) throw new Error(data.error || 'error desconocido');
    APORTE_CERRADOS_REMOTO = cerrados;
    renderAporteCeot();
  } catch (e) {
    alert('No se pudo reabrir ' + label + ': ' + e.message);
  }
}

// Préstamos Casa 14 de julio 2067 — cada préstamo real (CPSM/banco) tiene su
// propio calendario de cuotas, arrancando el mes real en que empezó a
// descontársele a quien lo sacó — NO se fuerza a que coincidan entre sí.
// Lógica (misma para todos los préstamos, confirmada con Marcelo 18/09/2026):
// el monto de cuota que paga de bolsillo/CPSM quien lo sacó se reparte en
// partes iguales entre TOTAL_SOCIOS_CASA socios — a quien lo sacó se le
// reintegra lo que pagó de más sobre su parte justa, al resto se le descuenta
// su parte justa. Si hay varios préstamos activos el mismo mes, se suman
// (cada uno reparte su propia parte justa de forma independiente — es
// equivalente a un único pozo combinado dividido una sola vez, ver memoria).
const PRESTAMO_CASA_TOTAL_CUOTAS = 48;   // default para un prestamo sin "cuotas" propio
const TOTAL_SOCIOS_CASA = 11;
const PRESTAMO_CASA_SOCIOS = ["GARMENDIA", "DE LA COLINA", "SOULE", "LEON", "PERLASCO", "MAZZOLA"];
const PRESTAMO_CASA_SOCIOS_A = ["BRUNI", "CORELICH", "DEGANUTTI", "TRIVELLINI", "LABAYEN"];

// Año que representan los períodos del panel. Todo el motor identifica los
// períodos por nombre de mes SIN año ("octubre" = Octubre 2026), así que el
// año se asume acá; el día que los períodos lleven año propio, esta constante
// deja de hacer falta y prestamoCuotaNro() recibe el año de verdad.
const MESES_ORD_PRESTAMO = ["enero","febrero","marzo","abril","mayo","junio",
                            "julio","agosto","septiembre","octubre","noviembre","diciembre"];

// Cada préstamo declara CUÁNDO arranca y CUÁNTAS cuotas tiene, en vez de
// enumerar mes por mes a qué número de cuota corresponde. Antes era un
// cuotaMap a mano que había que ampliar cada mes y que, al quedarse corto,
// hacía que el préstamo dejara de descontarse en silencio (el principal se
// cortaba en diciembre 2026, en la cuota 5 de 48).
// `reparteEntre` es opcional: cuántos socios se reparten la cuota. Si falta,
// se usa TOTAL_SOCIOS_CASA. Está por préstamo porque no todos tienen por qué
// repartirse entre los mismos 11 (y la cantidad de socios puede cambiar).
const PRESTAMOS_CASA_BASE = [
  {
    id: "principal",
    tag: null,
    socios: ["BRUNI", "CORELICH", "DEGANUTTI", "TRIVELLINI", "LABAYEN"],
    cuotaPersonal: 502000,
    inicio: { mes: "agosto", anio: 2026 },   // cuota 1 = Ago 2026, cuota 48 = Jul 2030
    cuotas: 48
  },
  {
    id: "leon",
    tag: "León",
    socios: ["LEON"],
    cuotaPersonal: 378000,
    inicio: { mes: "octubre", anio: 2026 },  // cuota 1 = Oct 2026, cuota 48 = Sep 2030
    cuotas: 48
  },
  {
    id: "mazzola",
    tag: "Mazzola",
    socios: ["MAZZOLA"],
    cuotaPersonal: 980000,                   // crédito de $18.000.000 en 24 cuotas de $980.000
    inicio: { mes: "diciembre", anio: 2026 },// cuota 1 = Dic 2026, cuota 24 = Nov 2028
    cuotas: 24
  },
  {
    id: "mercadolibre",
    tag: "Mercadolibre",
    socios: ["BRUNI"],
    cuotaPersonal: 396136,
    inicio: { mes: "diciembre", anio: 2026 },// cuota 1 = Dic 2026, cuota 6 = May 2027
    cuotas: 6,
    reparteEntre: 11
  }
];

// La lista viva de préstamos. Arranca con los de arriba y se reemplaza por lo
// que haya guardado en el panel (pantalla "Préstamos Casa"), sincronizado
// entre PCs igual que el resto del estado. Así agregar un préstamo nuevo no
// necesita tocar código ni publicar.
var PRESTAMOS_CASA = PRESTAMOS_CASA_BASE.map(function(p) { return p; });
var PRESTAMOS_CASA_KEY = "ceot_prestamos_casa";
var _prestamosCasaPulled = false;

function prestamosCasaNormalizar(lista) {
  if (!lista || !lista.length) return null;
  var out = [];
  lista.forEach(function(p) {
    if (!p || !p.socios || !p.socios.length || !p.cuotaPersonal || !p.inicio) return;
    out.push({
      id: p.id || ('p' + Math.random().toString(36).slice(2, 9)),
      tag: p.tag || null,
      socios: p.socios.slice(),
      cuotaPersonal: Number(p.cuotaPersonal) || 0,
      inicio: { mes: p.inicio.mes, anio: Number(p.inicio.anio) || PERIODOS_ANIO_BASE },
      cuotas: Number(p.cuotas) || PRESTAMO_CASA_TOTAL_CUOTAS,
      reparteEntre: Number(p.reparteEntre) || TOTAL_SOCIOS_CASA,
      cambios: prestamoCambiosNormalizar(p.cambios)
    });
  });
  return out.length ? out : null;
}

// Cambios de cuota (pedido de Marcelo, 08/12/2026: la tasa es variable).
// Cada cambio = { mes, anio, cuota }: desde ese mes rige la cuota nueva y los
// meses anteriores siguen con la que tenían. Sin cambios, rige cuotaPersonal.
function prestamoCambiosNormalizar(lista) {
  if (!lista || !lista.length) return [];
  return lista.filter(function(c) {
    return c && MESES_ORD_PRESTAMO.indexOf(c.mes) !== -1 && Number(c.anio) && Number(c.cuota) > 0;
  }).map(function(c) {
    return { mes: c.mes, anio: Number(c.anio), cuota: Number(c.cuota) };
  }).sort(function(a, b) {
    return (a.anio * 12 + MESES_ORD_PRESTAMO.indexOf(a.mes)) - (b.anio * 12 + MESES_ORD_PRESTAMO.indexOf(b.mes));
  });
}
// Cuota de cada uno que rige en el mes absoluto `abs` (año*12 + índice de mes).
function prestamoCuotaEnAbs(p, abs) {
  var cuota = p.cuotaPersonal;
  (p.cambios || []).forEach(function(c) {
    if (c.anio * 12 + MESES_ORD_PRESTAMO.indexOf(c.mes) <= abs) cuota = c.cuota;
  });
  return cuota;
}
// Cuota que rige en el período `pid` (mes, con o sin año).
function prestamoCuotaDelMes(p, pid, anio) {
  var per = prestamoPeriodoParse(pid, anio);
  return per ? prestamoCuotaEnAbs(p, per.anio * 12 + per.idx) : p.cuotaPersonal;
}
// Total que paga cada uno en todo el préstamo, con los cambios de cuota.
function prestamoTotalPorSocio(p) {
  var i0 = p.inicio.anio * 12 + MESES_ORD_PRESTAMO.indexOf(p.inicio.mes), tot = 0;
  for (var k = 0; k < (p.cuotas || PRESTAMO_CASA_TOTAL_CUOTAS); k++) tot += prestamoCuotaEnAbs(p, i0 + k);
  return tot;
}

function prestamosCasaLeerLocal() {
  reintegroTorreLeerLocal();
  try {
    var raw = localStorage.getItem(PRESTAMOS_CASA_KEY);
    var lista = raw ? prestamosCasaNormalizar(JSON.parse(raw)) : null;
    if (lista) PRESTAMOS_CASA = lista;
  } catch (e) { /* queda la base del código */ }
}

// onDone corre en forma SÍNCRONA, así que no puede volver a renderizar la
// pantalla que llamó acá (sería recursión infinita). El refresco de lo que
// haya en pantalla cuando llega el valor del server lo hace el propio
// callback del syncPull, una sola vez.
// ── Respaldos locales de CPSM y Gastos A ─────────────────────────────
// Si el endpoint de Liquidaciones / Gastos A no trae el mes (PERIODO_CPSM o
// GASTOS_A en null), el neto quedaba con CPSM $0 y Gastos A "—" aunque el
// módulo CPSM y la calculadora de Gastos A ya tuvieran el número. Esos módulos
// guardan lo que calculan en stores sincronizados y acá se vuelcan a las
// variables globales SOLO si falta el dato; si después llega el real del
// endpoint, éste manda (se compara por referencia/valor con lo que pusimos).
var CPSM_CALC_K = "ceot_cpsm_calculado";        // { "noviembre-2026": { AP: cpsm } }
var _fbPropios = { cpsm: {}, ga: {} };
var _fbPulled = false;
function respaldosLocalesAplicar() {
  try {
    var c = JSON.parse(localStorage.getItem(CPSM_CALC_K) || "{}");
    // CPSM fijado en el código (calculado en el módulo CPSM, 5% de $194.857.451;
    // Labayen exento): así llega a todos los dispositivos aunque el guardado
    // compartido no lo tenga. Si hay uno guardado, ese manda.
    if (!c["noviembre-2026"]) c["noviembre-2026"] = {
      "BRUNI":1096195,"CORELICH":802641,"DE LA COLINA":919316,"DEGANUTTI":2039874,
      "LEON":369071,"MAZZOLA":701646,"PERLASCO":740838,"SOULE":599616,
      "TRIVELLINI":1011713,"GARMENDIA":1021396
    };
    Object.keys(c).forEach(function(k) {
      var m = /^([a-z]+)-(\d{4})$/.exec(k);
      var idx = m ? MESES_NOMBRES.indexOf(m[1]) : -1;
      var pid = idx >= 0 ? periodoIdDe(parseInt(m[2], 10), idx) : null;
      if (!pid || !c[k] || typeof c[k] !== "object") return;
      var cur = PERIODO_CPSM[pid];
      // "Vacío" también cuenta el mapa con todos los importes en 0: el endpoint
      // devuelve el mes con descuentos en 0 y eso pisaba el CPSM calculado (-$0).
      var curVacio = cur === null || cur === undefined ||
        (typeof cur === "object" && !Object.keys(cur).some(function(ap) { return cur[ap] > 0; }));
      if (curVacio || cur === _fbPropios.cpsm[pid]) {
        PERIODO_CPSM[pid] = c[k];
        _fbPropios.cpsm[pid] = c[k];
      } else if (typeof cur === "object") {
        // El endpoint trae el mes pero sin algunos profesionales (ej. Garmendia no
        // está en el cálculo del Sheet): completar solo los que faltan o están en 0.
        Object.keys(c[k]).forEach(function(ap) {
          if (!(cur[ap] > 0) && c[k][ap] > 0) cur[ap] = c[k][ap];
        });
      }
    });
  } catch (e) {}
  try {
    var g = JSON.parse(localStorage.getItem("ceot_gastos_a_calc") || "{}");
    Object.keys(g).forEach(function(per) {
      var sig = PERIODO_SIG[per], tot = g[per] && parseFloat(g[per].total);
      if (!sig || !(tot > 0)) return;
      var cur = GASTOS_A[sig];
      if (cur == null || cur === _fbPropios.ga[sig]) {
        GASTOS_A[sig] = tot;
        _fbPropios.ga[sig] = tot;
      }
    });
  } catch (e) {}
}
function respaldosLocalesCargar() {
  respaldosLocalesAplicar();
  if (_fbPulled) return;
  _fbPulled = true;
  [CPSM_CALC_K, "ceot_gastos_a_calc"].forEach(function(k) {
    syncPull(k, function() {
      respaldosLocalesAplicar();
      if (typeof doctorActual !== 'undefined' && doctorActual && typeof rerenderPortalMeses === 'function') rerenderPortalMeses();
      if (typeof renderSueldoDirector === 'function' && document.getElementById('sueldoDirectorScreenRoot')) renderSueldoDirector();
    });
  });
}

function prestamosCasaCargar(onDone) {
  respaldosLocalesCargar();
  prestamosCasaLeerLocal();
  if (onDone) onDone();
  if (!_prestamosCasaPulled) {
    _prestamosCasaPulled = true;
    // El reintegro de la torre va por el mismo camino que los préstamos.
    syncPull(REINTEGRO_TORRE_KEY, function() {
      reintegroTorreLeerLocal();
      if (typeof doctorActual !== 'undefined' && doctorActual && typeof rerenderPortalMeses === 'function') rerenderPortalMeses();
      if (typeof geaTorreRepintar === 'function') geaTorreRepintar();
    });
    syncPull(PRESTAMOS_CASA_KEY, function() {
      prestamosCasaLeerLocal();
      if (typeof prestRepintar === 'function') prestRepintar();
      // Portal del profesional: ya pintó con la lista del código; repintar con la guardada.
      if (typeof doctorActual !== 'undefined' && doctorActual) {
        if (typeof rerenderPortalMeses === 'function') rerenderPortalMeses();
        if (typeof renderMiPanel === 'function') renderMiPanel(doctorActual);
      }
      if (typeof renderSueldoDirector === 'function' && document.getElementById('sueldoDirectorScreenRoot')) {
        renderSueldoDirector();
      }
    });
  }
}

function prestamosCasaGuardar(lista) {
  var norm = prestamosCasaNormalizar(lista) || [];
  PRESTAMOS_CASA = norm;
  try { localStorage.setItem(PRESTAMOS_CASA_KEY, JSON.stringify(norm)); } catch (e) {}
  syncPush(PRESTAMOS_CASA_KEY);
}

// Vuelve a los préstamos que viven en el código — red de seguridad por si
// una edición desde el panel deja la lista mal.
function prestamosCasaRestaurarBase() {
  prestamosCasaGuardar(PRESTAMOS_CASA_BASE);
}

// Un período puede llegar como "diciembre" (se asume PERIODOS_ANIO_BASE) o con
// el año pegado: "enero2027", "enero-2027", "enero 2027". Así, el día que el
// motor pase a claves con año, los préstamos siguen calculando bien sin tocar
// nada acá. Devuelve { idx, anio } o null si no reconoce el mes.
function prestamoPeriodoParse(pid, anio) {
  var m = /^([a-z\u00e1\u00e9\u00ed\u00f3\u00fa\u00f1]+)[\s_-]*((?:19|20)\d{2})?$/.exec(String(pid == null ? '' : pid).trim().toLowerCase());
  var idx = m ? MESES_ORD_PRESTAMO.indexOf(m[1]) : -1;
  if (idx === -1) {
    // Antes esto devolvía 0 en silencio y el préstamo dejaba de descontarse sin aviso.
    if (typeof console !== 'undefined') console.warn('[préstamos] período no reconocido, no se calcula cuota:', pid);
    return null;
  }
  // Prioridad: año pasado explícito > año pegado al período > PERIODOS_ANIO_BASE.
  return { idx: idx, anio: anio || (m[2] ? parseInt(m[2], 10) : PERIODOS_ANIO_BASE) };
}

// ── Reintegro de la torre de laparoscopía ────────────────────────────────
// Pedido de Marcelo, 15/12/2026: la torre (Storz) se pagó entre todos los
// socios pero es de Corelich, Trivellini y Deganutti. Los dueños les
// devuelven a los demás lo que pusieron, en cuotas mensuales que se descuentan
// del neto de los dueños y se suman al neto de los demás, igual que un
// Préstamo Casa (después de IIBB/CPSM/retención: no es ingreso).
// El plan se arma en Gasto de Equipos → informe anual → la torre.
// Plan = { desde: período de la cuota 1, cuotas, paga: {APELLIDO: total},
//          recibe: {APELLIDO: total}, creado, pausado }.
// EN PAUSA (pedido de Marcelo, 30/12/2026: "por ahora no lo vamos a hacer"):
// el plan se conserva pero no mueve ningún neto ni sale en los portales. Corre
// solo si tiene pausado === false, que se graba al reanudarlo desde la
// pantalla: así quedan en pausa también los planes guardados antes.
var REINTEGRO_TORRE_KEY = "ceot_reintegro_torre";
// Plan acordado (Marcelo, 15/12/2026): 3 cuotas desde enero 2027. A cada uno
// de los 7 socios se le devuelve $1.958.509 y a Garmendia $269.621 (lo que
// puso cada uno de las cuotas de dic/2025 a oct/2026); el total lo pagan los
// 3 dueños en partes iguales. Rige mientras no se guarde otro plan desde la
// pantalla (lo guardado, incluso "Borrar plan", manda sobre esto).
var REINTEGRO_TORRE_BASE = {
  desde: "enero2027", cuotas: 3,
  paga: { CORELICH: 4659728, TRIVELLINI: 4659728, DEGANUTTI: 4659728 },
  recibe: { BRUNI: 1958509, "DE LA COLINA": 1958509, LABAYEN: 1958509, LEON: 1958509, MAZZOLA: 1958509,
            PERLASCO: 1958509, SOULE: 1958509, GARMENDIA: 269621 },
  creado: "2026-12-15"
};
var REINTEGRO_TORRE = null;
function reintegroTorreNormalizar(p) {
  if (!p || !p.desde || !(Number(p.cuotas) >= 1) || !p.paga || !p.recibe) return null;
  var num = function(o) { var r = {}; Object.keys(o || {}).forEach(function(k) { var v = Number(o[k]) || 0; if (v > 0) r[k] = v; }); return r; };
  var out = { desde: String(p.desde), cuotas: Math.round(Number(p.cuotas)), paga: num(p.paga), recibe: num(p.recibe), creado: p.creado || null, pausado: p.pausado !== false };
  if (!Object.keys(out.paga).length || !Object.keys(out.recibe).length) return null;
  return out;
}
function reintegroTorreLeerLocal() {
  var raw = null;
  try { raw = localStorage.getItem(REINTEGRO_TORRE_KEY); } catch (e) {}
  if (raw === null) { REINTEGRO_TORRE = reintegroTorreNormalizar(REINTEGRO_TORRE_BASE); return; }
  try { REINTEGRO_TORRE = reintegroTorreNormalizar(JSON.parse(raw)); } catch (e) { REINTEGRO_TORRE = null; }
}
// plan = null borra el plan (se guarda vacío para que se borre en todos lados).
function reintegroTorreGuardar(plan) {
  REINTEGRO_TORRE = reintegroTorreNormalizar(plan);
  try { localStorage.setItem(REINTEGRO_TORRE_KEY, JSON.stringify(REINTEGRO_TORRE || {})); } catch (e) {}
  syncPush(REINTEGRO_TORRE_KEY);
}
// Cuota `n` (1..cuotas) de un total: todas iguales, la última ajusta los centavos.
function reintegroTorreParte(total, cuotas, n) {
  var base = Math.round(total / cuotas * 100) / 100;
  return n < cuotas ? base : Math.round((total - base * (cuotas - 1)) * 100) / 100;
}
// Las cuotas del plan: [{ n, pid, montos: {APELLIDO: >0 paga / <0 recibe} }].
function reintegroTorreCuotas(plan) {
  plan = plan || REINTEGRO_TORRE;
  if (!plan) return [];
  var i0 = PERIODOS_TODOS.indexOf(plan.desde), out = [];
  for (var n = 1; n <= plan.cuotas; n++) {
    var montos = {};
    Object.keys(plan.paga).forEach(function(k) { montos[k] = reintegroTorreParte(plan.paga[k], plan.cuotas, n); });
    Object.keys(plan.recibe).forEach(function(k) { montos[k] = (montos[k] || 0) - reintegroTorreParte(plan.recibe[k], plan.cuotas, n); });
    out.push({ n: n, pid: i0 >= 0 ? (PERIODOS_TODOS[i0 + n - 1] || null) : null, montos: montos });
  }
  return out;
}
// Cuota del período para un socio: { monto (>0 descuento, <0 crédito), n, de } o null.
function reintegroTorreDelMes(pid, apellido, anio) {
  if (!REINTEGRO_TORRE || REINTEGRO_TORRE.pausado) return null;
  var per = prestamoPeriodoParse(pid, anio), ini = prestamoPeriodoParse(REINTEGRO_TORRE.desde);
  if (!per || !ini) return null;
  var n = (per.anio * 12 + per.idx) - (ini.anio * 12 + ini.idx) + 1;
  if (n < 1 || n > REINTEGRO_TORRE.cuotas) return null;
  var monto = 0;
  if (REINTEGRO_TORRE.paga[apellido]) monto += reintegroTorreParte(REINTEGRO_TORRE.paga[apellido], REINTEGRO_TORRE.cuotas, n);
  if (REINTEGRO_TORRE.recibe[apellido]) monto -= reintegroTorreParte(REINTEGRO_TORRE.recibe[apellido], REINTEGRO_TORRE.cuotas, n);
  return { monto: monto, n: n, de: REINTEGRO_TORRE.cuotas };
}
// Nombre de la línea del neto: "Préstamo Casa", "Reintegro torre" o los dos.
function prestamoTituloDe(hayPrestamo, hayTorre) {
  return hayPrestamo && hayTorre ? "Préstamo Casa + reintegro torre" : hayTorre ? "Reintegro torre" : "Préstamo Casa";
}
function prestamoTituloPeriodo(pid, anio) {
  var hayP = PRESTAMOS_CASA.some(function(p) { return prestamoCuotaNro(p, pid, anio) > 0; });
  var hayT = !!(REINTEGRO_TORRE && reintegroTorreSocios().some(function(k) { return reintegroTorreDelMes(pid, k, anio); }));
  return prestamoTituloDe(hayP, hayT);
}
function reintegroTorreSocios() {
  return REINTEGRO_TORRE ? Object.keys(REINTEGRO_TORRE.paga).concat(Object.keys(REINTEGRO_TORRE.recibe)) : [];
}

// Número de cuota de `p` en el período `pid` (mes, con o sin año) o 0 si ese
// mes cae fuera del préstamo.
function prestamoCuotaNro(p, pid, anio) {
  var per = prestamoPeriodoParse(pid, anio);
  if (!per) return 0;
  var iMes = MESES_ORD_PRESTAMO.indexOf(p.inicio.mes);
  if (iMes === -1) return 0;
  var n = (per.anio * 12 + per.idx) - (p.inicio.anio * 12 + iMes) + 1;
  return (n >= 1 && n <= (p.cuotas || PRESTAMO_CASA_TOTAL_CUOTAS)) ? n : 0;
}
// Neto + etiqueta de cuota(s) de TODOS los préstamos activos en `pid` para
// `apellido`. monto > 0 = se le descuenta, monto < 0 = se le reintegra.
function prestamoCasaCalc(pid, apellido, anio) {
  var total = 0, partes = [];
  PRESTAMOS_CASA.forEach(function(p) {
    var cuota = prestamoCuotaNro(p, pid, anio);
    if (!cuota) return;
    var cuotaMes = prestamoCuotaDelMes(p, pid, anio);
    var parteJusta = cuotaMes * p.socios.length / (p.reparteEntre || TOTAL_SOCIOS_CASA);
    var monto = p.socios.indexOf(apellido) !== -1 ? -(cuotaMes - parteJusta) : parteJusta;
    total += monto;
    // El total de cuotas sale de cada préstamo: el de León no tiene por qué
    // ser de 48 solo porque el principal lo sea.
    partes.push(cuota + '/' + (p.cuotas || PRESTAMO_CASA_TOTAL_CUOTAS) + (p.tag ? ' (' + p.tag + ')' : ''));
  });
  // El reintegro de la torre suma al mismo monto (así cuadran todos los
  // totales y el neto), pero viaja aparte en `torre` para mostrarlo en su
  // propia línea (ver prestamoLineas).
  var hayPrestamo = partes.length > 0;
  var t = reintegroTorreDelMes(pid, apellido, anio), torre = null;
  if (t && t.monto) { total += t.monto; torre = { monto: t.monto, cuota: t.n + '/' + t.de }; }
  if (!hayPrestamo && !torre) return { monto: 0, cuotaLabel: null, titulo: null, torre: null };
  return { monto: Math.round(total * 100) / 100, cuotaLabel: hayPrestamo ? partes.join(' + ') : null,
    titulo: prestamoTituloDe(hayPrestamo, !!torre), torre: torre };
}
function prestamoCasaActivo(pid, anio) {
  return PRESTAMOS_CASA.some(function(p) { return prestamoCuotaNro(p, pid, anio) > 0; })
    || reintegroTorreSocios().some(function(k) { return !!reintegroTorreDelMes(pid, k, anio); });
}
// Las líneas a mostrar de un monto de prestamoCasaCalc (monto, cuotaLabel,
// torre): el Préstamo Casa y el reintegro de la torre, cada uno con su monto
// (>0 se descuenta, <0 se acredita). Vacío si no hay nada.
function prestamoLineas(monto, cuotaLabel, torre) {
  var out = [], tm = torre ? torre.monto : 0, pm = Math.round(((monto || 0) - tm) * 100) / 100;
  if (cuotaLabel && Math.abs(pm) >= 0.005) out.push({ monto: pm, txt: pm > 0 ? "Préstamo Casa (" + cuotaLabel + ")" : "Préstamo Casa · reintegro (" + cuotaLabel + ")" });
  if (tm) out.push({ monto: tm, txt: "Reintegro torre (" + torre.cuota + ")" });
  return out;
}

// ── Sueldo Director — mismos 5 socios que PRESTAMO_CASA_SOCIOS_A, según el contador ──
const SUELDO_DIRECTOR_LISTA = PRESTAMO_CASA_SOCIOS_A;
var SUELDO_DIRECTOR_MONTO = 4000000;

// ── Sueldo BBVA — Mazzola y De la Colina, mismo mecanismo que Sueldo
// Director (calcularSueldoDirector con otro monto), pero un importe menor
// pagado por otro medio (BBVA). Sale de la misma plata de los cheques Colón
// (confirmado con Marcelo, 15/09/2026) — se resta igual, el resto queda
// como dividendos. El resto de PRESTAMO_CASA_SOCIOS (Garmendia, Soulé,
// León, Perlasco) no tiene sueldo: todo su neto es dividendos.
const SUELDO_BBVA_LISTA = ["MAZZOLA", "DE LA COLINA"];
var SUELDO_BBVA_MONTO = 300000;

// ── Todos los socios con cheques (Director + Resto) — usado por Inversiones ──
const TODOS_SOCIOS_INVERSION = PRESTAMO_CASA_SOCIOS_A.concat(PRESTAMO_CASA_SOCIOS);

// ── URL del Apps Script Web App (pegar después de desplegar) ──────
// Instrucciones: ceot_gastos_a_script.gs → sección "CÓMO DESPLEGAR"
const GASTOS_A_ENDPOINT  = "https://script.google.com/macros/s/AKfycbwaMlP7F0oghuVC4ec0MX_pOXqg-l_vToI287NZ71eCiy8Qh-0SSdJzeLg4InAXG-fp/exec";
const CIRUGIAS_ENDPOINT  = "https://script.google.com/macros/s/AKfycbwp5aAdiCzb5m0drkBQ6m_fZ2wK5h6GLoXHzkekJJuuFQljUdvJBLKoK8wobfth8PLy/exec";
const CAJAS_ENDPOINT     = "https://script.google.com/macros/s/AKfycbw3Zqjjf7rqXcRLKw5Om0WHOGTSJBqh9akdH2jGVrn7OEDThtRLCYG0fogvO5TtJ3E/exec";
const SYNC_ENDPOINT      = "https://script.google.com/macros/s/AKfycbxSG-1vkb6u2Ir0cYY1A55VTyaw0FLDX2XZOIHPQhahZqRD5VFVsIhXtN-v8gVgdP7EKQ/exec";

// ── Sync de estado entre PCs ──────────────────────────────────────
// Varias features (nombres de módulos editados, accesos, botones marcados,
// calculadora de Gastos A, transferencias a familiares, neto cheque override)
// vivían SOLO en localStorage — cada PC/navegador tenía su propia copia
// aislada, nunca sincronizada. syncPush espeja lo que se acaba de guardar en
// localStorage hacia SYNC_ENDPOINT (JSONP, fire-and-forget, no bloquea la UI).
// syncPull trae lo último guardado desde cualquier PC y, si difiere de lo
// local, pisa el localStorage + corre onDone (típicamente la misma función
// "xCargar()" que ya sabe parsear ese localStorage a la variable global).
// Si el pedido falla (offline, etc.) queda todo como estaba — el panel sigue
// funcionando 100% desde localStorage, esto es una mejora, no una dependencia.
//
// Desde el 25/09/2026 el script de sync exige token (ENFORZAR): leer pide
// sesión válida y escribir pide sesión de admin. Por eso:
//  - syncPull sin sesión (p.ej. actionDoneCargar al abrir la página, antes del
//    login) no sale: queda en cola y la manda syncTrasLogin().
//  - syncPush solo sale con sesión de admin (a un profesional el servidor se
//    la rechaza igual).
//  - Si el servidor rechaza (token vencido a las 12 hs) o el pedido no llega
//    (red, o dato tan grande que la URL supera el límite de Google), el admin
//    ve el aviso fijo de abajo en vez de perder el guardado sin enterarse.
var _syncCbSeq = 0;
var _syncPullPendientes = [];
function syncMarcarEstado(clave, ok, error) {
  var k = 'sync_' + clave;
  ENDPOINT_LABELS[k] = error === 'unauthorized'
    ? 'guardado compartido (la sesión venció: volvé a entrar)'
    : 'guardado compartido de "' + clave + '"';
  marcarEndpointStatus(k, ok, error);
}
function syncTrasLogin() {
  var pendientes = _syncPullPendientes;
  _syncPullPendientes = [];
  pendientes.forEach(function(p) { syncPull(p[0], p[1], p[2], p[3]); });
}
// syncPush manda por POST (el valor va en el cuerpo, sin límite de largo de
// URL: Gastos Casa ya pesa más de lo que entra en un GET). Si el POST no se
// puede usar —el script todavía no tiene doPost, o la respuesta no se puede
// leer— vuelve al GET/JSONP de siempre, así el panel funciona antes y después
// de publicar la versión del script con doPost.
// Un guardado por clave a la vez: si llega otro mientras uno está en camino,
// al terminar se manda el último valor de localStorage (evita que una
// respuesta lenta deje en el servidor un valor más viejo que el actual).
var _syncEnVuelo = {};
function syncPush(clave) {
  if (!AUTH_TOKEN || AUTH_ROLE !== 'admin') return;
  if (_syncEnVuelo[clave]) { _syncEnVuelo[clave] = 'repetir'; return; }
  var valor = localStorage.getItem(clave);
  if (valor === null) return;
  _syncEnVuelo[clave] = true;
  var terminar = function(ok, error) {
    syncMarcarEstado(clave, ok, error);
    var repetir = _syncEnVuelo[clave] === 'repetir';
    delete _syncEnVuelo[clave];
    if (repetir) syncPush(clave);
  };
  fetch(SYNC_ENDPOINT, {
    method: 'POST',
    // Sin headers a propósito: text/plain no dispara preflight CORS, que
    // Apps Script no contesta.
    body: JSON.stringify({ accion: 'set', clave: clave, valor: valor, token: AUTH_TOKEN })
  })
    .then(function(r) { return r.json(); })
    .then(function(resp) { var error = resp && resp.error; terminar(!error, error); })
    .catch(function() { syncPushJsonp_(clave, valor, terminar); });
}
function syncPushJsonp_(clave, valor, terminar) {
  try {
    var cbName = '_syncPushCb' + (_syncCbSeq++);
    // Apps Script a veces responde 500 y de todos modos entrega el script más
    // tarde (redirect/retry demorado) — dejamos un stub para siempre en vez de
    // "delete" para que esa llamada tardía no explote con ReferenceError.
    var limpiar = function() {
      window[cbName] = function() {};
      var s = document.getElementById(cbName);
      if (s) s.remove();
    };
    window[cbName] = function(resp) {
      limpiar();
      var error = resp && resp.error;
      terminar(!error, error);
    };
    var script = document.createElement('script');
    script.id = cbName;
    script.onerror = function() {
      limpiar();
      terminar(false, 'no llegó al servidor');
    };
    script.src = SYNC_ENDPOINT + '?accion=set&clave=' + encodeURIComponent(clave) +
      '&valor=' + encodeURIComponent(valor) + '&token=' + encodeURIComponent(AUTH_TOKEN || '') + '&callback=' + cbName;
    document.head.appendChild(script);
  } catch (e) { terminar(false, 'no llegó al servidor'); }
}
// onVacio (opcional): se llama si el servidor no tiene nada guardado en esa
// clave — para subir lo que haya acá (ver Débitos). No cambia nada para los
// que no lo pasan.
// onFin (opcional): se llama cuando la lectura terminó bien, haya cambiado algo
// o no (después de onDone/onVacio). Sirve para escribir algo recién cuando se
// sabe que lo local ya está al día con el Sheet, sin pisar lo de otra PC.
function syncPull(clave, onDone, onVacio, onFin) {
  try {
    if (!AUTH_TOKEN) { _syncPullPendientes.push([clave, onDone, onVacio, onFin]); return; }
    var cbName = '_syncPullCb' + (_syncCbSeq++);
    var limpiar = function() {
      clearTimeout(timeout);
      window[cbName] = function() {};
      var s = document.getElementById(cbName);
      if (s) s.remove();
    };
    var timeout = setTimeout(limpiar, 20000);
    window[cbName] = function(resp) {
      limpiar();
      if (resp && resp.error) { syncMarcarEstado(clave, false, resp.error); return; }
      try {
        if (resp && resp.valor_json != null && resp.valor_json !== localStorage.getItem(clave)) {
          localStorage.setItem(clave, resp.valor_json);
          if (onDone) onDone();
        } else if (resp && resp.valor_json == null && onVacio) {
          onVacio();
        }
      } catch (e) {}
      try { if (onFin) onFin(); } catch (e) {}
    };
    var script = document.createElement('script');
    script.id = cbName;
    script.onerror = limpiar;
    script.src = SYNC_ENDPOINT + '?clave=' + encodeURIComponent(clave) + '&token=' + encodeURIComponent(AUTH_TOKEN || '') + '&callback=' + cbName;
    document.head.appendChild(script);
  } catch (e) {}
}

// ── Sesión: token emitido por el Script al loguearse, se manda en cada pedido ──
var AUTH_TOKEN = null;
var AUTH_ROLE  = null;

// ── La sesión sobrevive al F5 ─────────────────────────────────────
// El token vivía solo acá, en memoria: cualquier recarga (o un F5 sin querer)
// devolvía a la pantalla de apellido + matrícula aunque la sesión siguiera
// siendo válida. Se guarda en sessionStorage, que muere al cerrar la pestaña y
// no se comparte con otras — no es un "recordarme", es no perder la sesión en
// la misma pestaña. Si el token ya no sirve, restaurarSesion() lo descarta y
// vuelve el login (ver index.html).
var SESION_KEY = "ceot_sesion";
function sesionGuardar(resp) {
  try {
    sessionStorage.setItem(SESION_KEY, JSON.stringify({ token: resp.token, role: resp.role, user: resp.user }));
  } catch (e) { /* modo privado o storage bloqueado: se sigue, sin persistir */ }
}
function sesionLeer() {
  try {
    var s = JSON.parse(sessionStorage.getItem(SESION_KEY) || "null");
    return (s && s.token) ? s : null;
  } catch (e) { return null; }
}
function sesionBorrar() {
  try { sessionStorage.removeItem(SESION_KEY); } catch (e) {}
}
function authURL(url) {
  // Cache-buster (_ts): sin esto, la misma URL exacta (mismo token, sin acción
  // que cambie) puede repetirse dentro de la sesión — el navegador a veces
  // cachea la redirección 302 que da Google Apps Script hacia su dominio de
  // contenido (script.googleusercontent.com/macros/echo?...), y si esa URL de
  // contenido ya expiró, la respuesta cacheada da 404 → ".json() is not valid
  // JSON" (el "Unexpected token '<'" que se vio repetidas veces el
  // 30/09/2026). Un parámetro que cambia en cada pedido evita que el
  // navegador reuse esa redirección vieja.
  return url + (url.indexOf('?') === -1 ? '?' : '&') + 'token=' + encodeURIComponent(AUTH_TOKEN || '') + '&_ts=' + Date.now();
}

// ── Estado de conexión de cada fuente remota ──────────────────────
// Antes, si fallaba un fetch remoto, la app seguía mostrando los valores
// locales sin avisar (ni a Marcelo ni al profesional) que estaban desactualizados.
// Cualquier cargarXRemoto() marca acá si su última consulta funcionó o no —
// mientras haya al menos una fallada, se ve un aviso fijo abajo de la pantalla.
var ENDPOINT_STATUS = {};
var ENDPOINT_LABELS = { gastosA: "Gastos A", liquidacion: "Liquidaciones", cajas: "Cajas" };
function marcarEndpointStatus(key, ok, errMsg) {
  ENDPOINT_STATUS[key] = { ok: ok, ts: new Date(), error: errMsg || null };
  renderEndpointStatusBanner();
}
function renderEndpointStatusBanner() {
  var el = document.getElementById("endpointStatusBanner");
  // Solo para Marcelo (admin) — a un profesional este aviso le suena a que
  // su plata está mal calculada, cuando en realidad es un módulo (Gastos A,
  // Cajas, etc.) que ni le compete. Pedido de Marcelo, 15/09/2026.
  if (AUTH_ROLE !== "admin") { if (el) el.remove(); return; }
  var fallidos = Object.keys(ENDPOINT_STATUS).filter(function(k) { return !ENDPOINT_STATUS[k].ok; });
  if (!fallidos.length) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement("div");
    el.id = "endpointStatusBanner";
    el.style.cssText = "position:fixed;bottom:0;left:0;right:0;z-index:99999;background:#92610f;color:#fff;"
      + "font-size:.72rem;padding:6px 12px;text-align:center;font-family:inherit;box-shadow:0 -2px 8px rgba(0,0,0,.15)";
    document.body.appendChild(el);
  }
  var nombres = fallidos.map(function(k) { return ENDPOINT_LABELS[k] || k; }).join(", ");
  var horaMasVieja = fallidos.map(function(k) { return ENDPOINT_STATUS[k].ts; }).sort(function(a,b){return a-b;})[0];
  var horaTxt = horaMasVieja.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
  el.textContent = "⚠ No se pudo actualizar: " + nombres + " — mostrando datos de la última carga (intento fallido " + horaTxt + "hs).";
}

async function cargarGastosARemoto() {
  if (!GASTOS_A_ENDPOINT) return;
  // Se guarda el token que había EN ESTE MOMENTO (no el que haya cuando
  // vuelva la respuesta): esta función se lanza sola al cargar la página,
  // antes de loguearse, así que ese pedido sale sin token — "unauthorized"
  // es la respuesta esperada, no una falla real. Antes se miraba el token
  // "de ahora" al recibir la respuesta: si el login terminaba justo mientras
  // ese pedido viejo seguía en camino, el AUTH_TOKEN ya estaba puesto y el
  // aviso de "no se pudo actualizar" saltaba igual, por error (carrera
  // encontrada el 22/09/2026 — el cartel de Gastos A aparecía sin que hubiera
  // ningún problema real). Se vuelve a llamar ya logueado (Promise.all del
  // login) y ahí sí cualquier error es real.
  var tokenUsado = AUTH_TOKEN;
  try {
    var resp = await fetch(authURL(GASTOS_A_ENDPOINT));
    var data = await resp.json();
    if (data.error) {
      console.warn("Gastos A API error:", data.error);
      if (tokenUsado) marcarEndpointStatus("gastosA", false, data.error);
      return;
    }
    PERIODOS_TODOS.forEach(function(m) {
      if ((m in data) && data[m] !== null) GASTOS_A[m] = data[m];
    });
    console.log("Gastos A actualizados desde el sheet ✓");
    marcarEndpointStatus("gastosA", true);
  } catch(e) {
    console.warn("No se pudo cargar Gastos A remotos — usando valores locales:", e.message);
    if (tokenUsado) marcarEndpointStatus("gastosA", false, e.message);
  }
}

// Lanzar la carga en segundo plano (sin bloquear el login)
cargarGastosARemoto();

// ── URL del Apps Script Web App para liquidaciones (ceot_liquidacion_api.gs) ──
const LIQUIDACION_ENDPOINT = "https://script.google.com/macros/s/AKfycbyTQSTf6gQEXFZYgrI2MPnS8RcxKOy7M-C-UD4PZsNtqtse8iK_Jy46oK-yFAAJ8kt3yw/exec";

// ── Centro Médico: en qué columna del Sheet va cada período ────────────────
// (30/12/2026) El RESUMEN guarda el CEM por mes de LIQUIDACIÓN y la lectura
// general lo muestra en el período siguiente (columna dic-2026 → Enero 27).
// Pero action=import / action=leer con tipo=cm usan la columna del mes que se
// les pasa, sin correrlo: el importador mandaba el mes de acreditación y cada
// CEM caía una columna adelante (Enero 27 mostraba los 18 millones de
// noviembre en vez de los 31 de diciembre). Todo lo que lee o graba el CEM de
// un período por esa vía tiene que pasar por cmClaveSheet().
// Los meses 2026 no se dan por sabidos: se comparan las dos columnas con lo que
// muestra el panel y, si no queda claro cuál es, da error y no se graba nada.
var _cmClaves = {};
async function cmClaveSheet(mes) {
  var i = PERIODOS_TODOS.indexOf(mes), prev = periodoAnterior(mes);
  if (i === -1 || !prev) throw new Error('Centro Médico: período no reconocido (' + mes + ')');
  if (i >= PERIODOS_TODOS.indexOf('enero2027')) return prev;
  if (_cmClaves[mes]) return _cmClaves[mes];
  var pedir = async function(q) { return await (await fetch(authURL(LIQUIDACION_ENDPOINT + q))).json(); };
  var r = await Promise.all([pedir(''), pedir('?action=leer&tipo=cm&mes=' + prev), pedir('?action=leer&tipo=cm&mes=' + mes)]);
  r.forEach(function(d) { if (d && d.error) throw new Error(d.error); });
  var panel = cmDelPanel(r[0], mes);
  var esPrev = cmIguales(panel, r[1] && r[1].valores), esMes = cmIguales(panel, r[2] && r[2].valores);
  if (esPrev === esMes) throw new Error('no pude confirmar en qué columna de la planilla va el Centro Médico de ' + periodoNombre(mes) + ': no se grabó nada');
  return (_cmClaves[mes] = esPrev ? prev : mes);
}
// Lo que la lectura general da como CEM de un período, o null si está pendiente.
function cmDelPanel(data, mes) {
  var chq = data && data[mes] && data[mes].cheques ? data[mes].cheques.filter(function(c) { return c.tipo === 'cm'; })[0] : null;
  return chq && !chq.pendiente && chq.m ? chq.m : null;
}
function cmIguales(a, b) {
  if (!a || !b) return false;
  var ks = Object.keys(a).concat(Object.keys(b)), hay = false;
  return ks.every(function(k) {
    var x = parseFloat(a[k]) || 0, y = parseFloat(b[k]) || 0;
    if (x || y) hay = true;
    return Math.abs(x - y) <= 1;
  }) && hay;
}

// Datos completos del endpoint — usados para Historial
var liquidacionData = {};
var FACTURAS_DATA = { colon: [], cem: [] };

// Override de Retención Ganancias por profesional — compartido en el Script
// (antes vivía en localStorage y solo le llegaba a quien lo hubiera cargado
// en su propio navegador; ver getAporteCeotPct más abajo).
var APORTE_PCT_REMOTO = {};
async function cargarAportePctRemoto() {
  try {
    var resp = await fetch(authURL(LIQUIDACION_ENDPOINT + '?action=leerAportePct'));
    var data = await resp.json();
    if (data.ok) APORTE_PCT_REMOTO = data.valores || {};
  } catch (e) { /* mantiene lo que ya había cargado */ }
}

async function cargarLiquidacionRemota() {
  if (!LIQUIDACION_ENDPOINT) return;
  // Mismo motivo que en cargarGastosARemoto: guardar el token de ESTE pedido
  // en vez de mirar el AUTH_TOKEN "de ahora" al volver la respuesta — evita
  // el falso aviso de "no se pudo actualizar" cuando el login termina
  // mientras un pedido previo (sin token) todavía está en camino.
  var tokenUsado = AUTH_TOKEN;
  // Esta función corre en el Promise.all del login, recién puesto el token:
  // es el momento de mandar los syncPull que quedaron en cola antes del login.
  if (AUTH_TOKEN) syncTrasLogin();
  try {
    var resp = await fetch(authURL(LIQUIDACION_ENDPOINT));
    var data = await resp.json();
    // "unauthorized" sin AUTH_TOKEN es esperado (llamada automática al cargar
    // la página, antes de loguearse) — no avisar; se vuelve a llamar ya
    // logueado (Promise.all del login) y ahí cualquier error sí es real.
    if (data.error) { if (tokenUsado) marcarEndpointStatus("liquidacion", false, data.error); return; }

    // Guardar datos completos para Historial
    liquidacionData = data;
    // Sello de tiempo de la última sincronización exitosa con la planilla
    // (lo muestra el "indicador de sync" del portal profesional).
    window.__syncLiquidacionTs = Date.now();

    // ── Extraer OSDE y CM para cada período ────────────────
    // "diciembre" entra desde el 29/10/2026: ese día se cargó la pestaña
    // Dic-2026 del Sheet y el endpoint pasó a devolver "Diciembre 2026" con
    // sus 5 cheques. Dic-2025 no la pisa: su tabla de distribución no tiene
    // fechas, así que parsearHoja la descarta, y además Dic-2026 va después
    // en el orden de pestañas, con lo cual gana aunque algún día se complete.
    ["mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"].concat(PERIODOS_2027).forEach(function(pid) {
      if (!data[pid] || !data[pid].cheques) return;
      var cheques = data[pid].cheques;

      ["osde","cm"].forEach(function(tipo) {
        var chq = cheques.find(function(c){ return c.tipo === tipo; });
        if (!chq || !chq.m) return;
        var pe = PERIOD_EXTRAS[pid] && PERIOD_EXTRAS[pid][tipo];
        if (!pe) return;
        if (!chq.pendiente) {
          Object.keys(chq.m).forEach(function(k){
            var v = chq.m[k];
            if (v != null && typeof v === "number") pe.m[k] = v;
          });
          pe.pendiente = false;
        }
      });
    });

    // ── IIBB y CPSM por profesional desde endpoint ───────────
    // Mayo/junio/julio: marcar como "cargado" aunque no haya dato (= 0, no fallback 3.5%)
    ["mayo","junio","julio"].forEach(function(pid) {
      if (!data[pid] || !data[pid].cheques) return;
      PERIODO_IIBB[pid] = {};
      PERIODO_CPSM[pid] = {};

      ["iibb","cpsm"].forEach(function(tipo) {
        var chq = data[pid].cheques.find(function(c){ return c.tipo === tipo; });
        if (!chq || chq.pendiente || !chq.m) return;
        var map = {};
        Object.keys(chq.m).forEach(function(k) {
          var entry = chq.m[k];
          if (typeof entry === "object" && entry !== null && "desc" in entry) {
            map[k] = entry.desc;
          }
        });
        if (Object.keys(map).length > 0) {
          if (tipo === "iibb") PERIODO_IIBB[pid] = map;
          else                 PERIODO_CPSM[pid] = map;
        }
      });
    });

    // Agosto: solo cargar si hay datos reales; si no, mantener null → fallback 3.5%/5%
    if (data.agosto && data.agosto.cheques) {
      ["iibb","cpsm"].forEach(function(tipo) {
        var chq = data.agosto.cheques.find(function(c){ return c.tipo === tipo; });
        if (!chq || chq.pendiente || !chq.m) return;
        var map = {};
        Object.keys(chq.m).forEach(function(k) {
          var entry = chq.m[k];
          if (typeof entry === "object" && entry !== null && "desc" in entry) {
            map[k] = entry.desc;
          }
        });
        if (Object.keys(map).length > 0) {
          if (tipo === "iibb") PERIODO_IIBB.agosto = map;
          else                 PERIODO_CPSM.agosto = map;
        }
      });
    }

    // ── Junio: reconstruir JUNIO_RAW y JUNIO_FECHAS ─────────
    if (data.junio && data.junio.cheques) {
      var colonJunio = data.junio.cheques.filter(function(c){ return c.tipo !== "osde" && c.tipo !== "cm"; });
      if (colonJunio.length > 0) {
        JUNIO_FECHAS.length = 0;
        colonJunio.forEach(function(c){ JUNIO_FECHAS.push(c.fecha); });
        JUNIO_RAW.length = 0;
        Object.keys(colonJunio[0].m).forEach(function(apiKey) {
          var doc = DOCTORES.find(function(d){ return d.apellido === apiKey; });
          var k = doc ? doc.junioKey : apiKey;
          if (!k) return; // externos no tienen junioKey
          var row = { k: k };
          colonJunio.forEach(function(chq, idx) {
            var v = chq.m[apiKey];
            row["f"+(idx+1)] = v == null ? 0 : (typeof v === "object" ? (v.bruto || 0) : v);
          });
          JUNIO_RAW.push(row);
        });
        // CPSM Julio = 5% fact. Junio, distribuido por participacion ponderada
        if (!PERIODO_CPSM.julio) {
          var junioByAp = JUNIO_RAW.map(function(r) {
            var d = DOCTORES.find(function(x){ return x.junioKey === r.k; });
            return Object.assign({}, r, { k: d ? d.apellido : r.k });
          });
          PERIODO_CPSM.julio = calcularCPSMDesde(junioByAp, PERIOD_EXTRAS.junio.osde.m);
        }
      }
    }

    // ── Julio: reconstruir JULIO_RAW y JULIO_FECHAS ─────────
    if (data.julio && data.julio.cheques) {
      var colonJulio = data.julio.cheques.filter(function(c){ return c.tipo !== "osde" && c.tipo !== "cm"; });
      if (colonJulio.length > 0) {
        JULIO_FECHAS.length = 0;
        colonJulio.forEach(function(c){ JULIO_FECHAS.push(c.fecha); });
        JULIO_RAW.length = 0;
        Object.keys(colonJulio[0].m).forEach(function(apiKey) {
          var row = { k: apiKey };
          colonJulio.forEach(function(chq, idx) {
            var v = chq.m[apiKey];
            row["f"+(idx+1)] = v == null ? 0 : (typeof v === "object" ? (v.bruto || 0) : v);
          });
          JULIO_RAW.push(row);
        });
      }
    }

    // ── Reconstruir RAW/FECHAS para agosto en adelante ──────
    // "diciembre" también entra (ver nota más arriba).
    var mesesDin = {
      agosto:     { RAW: AGOSTO_RAW,     FECHAS: AGOSTO_FECHAS     },
      septiembre: { RAW: SEPTIEMBRE_RAW, FECHAS: SEPTIEMBRE_FECHAS },
      octubre:    { RAW: OCTUBRE_RAW,    FECHAS: OCTUBRE_FECHAS    },
      noviembre:  { RAW: NOVIEMBRE_RAW,  FECHAS: NOVIEMBRE_FECHAS  },
      diciembre:  { RAW: DICIEMBRE_RAW,  FECHAS: DICIEMBRE_FECHAS  },
      enero2027:    { RAW: ENERO2027_RAW,    FECHAS: ENERO2027_FECHAS    },
      febrero2027:  { RAW: FEBRERO2027_RAW,  FECHAS: FEBRERO2027_FECHAS  },
      marzo2027:    { RAW: MARZO2027_RAW,    FECHAS: MARZO2027_FECHAS    },
      abril2027:    { RAW: ABRIL2027_RAW,    FECHAS: ABRIL2027_FECHAS    },
      mayo2027:     { RAW: MAYO2027_RAW,     FECHAS: MAYO2027_FECHAS     },
      junio2027:    { RAW: JUNIO2027_RAW,    FECHAS: JUNIO2027_FECHAS    },
      julio2027: { RAW: JULIO2027_RAW, FECHAS: JULIO2027_FECHAS },
      agosto2027: { RAW: AGOSTO2027_RAW, FECHAS: AGOSTO2027_FECHAS },
      septiembre2027: { RAW: SEPTIEMBRE2027_RAW, FECHAS: SEPTIEMBRE2027_FECHAS },
      octubre2027: { RAW: OCTUBRE2027_RAW, FECHAS: OCTUBRE2027_FECHAS },
      noviembre2027: { RAW: NOVIEMBRE2027_RAW, FECHAS: NOVIEMBRE2027_FECHAS },
      diciembre2027: { RAW: DICIEMBRE2027_RAW, FECHAS: DICIEMBRE2027_FECHAS },
    };
    Object.keys(mesesDin).forEach(function(pid) {
      if (!data[pid] || !data[pid].cheques) return;
      var colon = data[pid].cheques.filter(function(c){ return c.tipo !== "osde" && c.tipo !== "cm"; });
      if (!colon.length) return;
      var ref = mesesDin[pid];
      ref.FECHAS.length = 0; colon.forEach(function(c){ ref.FECHAS.push(c.fecha); });
      ref.RAW.length = 0;
      Object.keys(colon[0].m).forEach(function(apiKey) {
        var row = { k: apiKey };
        colon.forEach(function(chq, idx) {
          var v = chq.m[apiKey];
          row["f"+(idx+1)] = v == null ? 0 : (typeof v === "object" ? (v.bruto || 0) : v);
        });
        ref.RAW.push(row);
      });
      // IIBB / CPSM
      ["iibb","cpsm"].forEach(function(tipo) {
        var chq = data[pid].cheques.find(function(c){ return c.tipo === tipo; });
        if (!chq || chq.pendiente || !chq.m) return;
        var map = {};
        Object.keys(chq.m).forEach(function(k) {
          var entry = chq.m[k];
          if (typeof entry === "object" && entry !== null && "desc" in entry) map[k] = entry.desc;
        });
        if (Object.keys(map).length > 0) {
          if (tipo === "iibb") PERIODO_IIBB[pid] = map;
          else                 PERIODO_CPSM[pid] = map;
        }
      });
    });

    // ── FACTURAS ─────────────────────────────────────────────────
    if (data.facturas) {
      FACTURAS_DATA = data.facturas;
      var sfBtn = document.getElementById("adm-sidenav-facturas");
      if (sfBtn && sfBtn.classList.contains("active")) renderFacturas();
    }

    // El endpoint recién pisó PERIODO_CPSM: re-aplicar el CPSM calculado a mano
    // si el mes quedó vacío (antes solo se aplicaba antes de que llegue el endpoint).
    if (typeof respaldosLocalesAplicar === "function") respaldosLocalesAplicar();

    // Si ya hay un doctor logueado, actualizar el historial con los nuevos datos
    if (doctorActual) renderHistorial(doctorActual);

    console.log("Liquidación actualizada desde el sheet ✓");
    marcarEndpointStatus("liquidacion", true);
  } catch(e) {
    console.warn("No se pudo cargar liquidación remota — usando valores locales:", e.message);
    if (tokenUsado) marcarEndpointStatus("liquidacion", false, e.message);
  }
}
