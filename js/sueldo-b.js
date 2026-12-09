// ═══════════════════════════════════════════════════════════════════
// sueldo-b.js — extraído de index.html.
// Sueldo B: personal, tarifas, cálculo de recibos e impresión.
// Solo definiciones.
// ═══════════════════════════════════════════════════════════════════

// ══════ SUELDO B ══════════════════════════════════════════════════

var SB_PERSONAL = [
  { legajo:"001", nombre:"Catania, Julieta",       cuil:"27-34851315-5", ingreso:"—",          tarifa:null,  facturacion:true,  mensualidad:null },
  { legajo:"002", nombre:"Falaschini, Laura",       cuil:"27-23478563-5", ingreso:"—",          tarifa:null,  facturacion:true,  mensualidad:null },
  { legajo:"003", nombre:"Caminos, Paula",           cuil:"27-21750873-3", ingreso:"—",          tarifa:14437, facturacion:true,  mensualidad:null },
  { legajo:"004", nombre:"Salgan, Elizabeth",        cuil:"27-20330902-9", ingreso:"01/10/2025", tarifa:14437, facturacion:true,  mensualidad:null },
  { legajo:"005", nombre:"Catania, Josefina",        cuil:"27-37719584-7", ingreso:"—",          tarifa:9300,  facturacion:false, mensualidad:null },
  { legajo:"006", nombre:"Balliro, Victoria",        cuil:"—",             ingreso:"—",          tarifa:9300,  facturacion:false, mensualidad:null },
  { legajo:"007", nombre:"Kienitz, Tobias",          cuil:"—",             ingreso:"—",          tarifa:9300,  facturacion:false, mensualidad:null },
  { legajo:"008", nombre:"Del Pozo, Evelina",        cuil:"—",             ingreso:"07/07/2026", tarifa:9300,  facturacion:false, mensualidad:null },
  { legajo:"009", nombre:"Pensa, Jimena",            cuil:"—",             ingreso:"01/05/2026", tarifa:9300,  facturacion:false, mensualidad:null },
  { legajo:"010", nombre:"Programacion CX, Marcela", cuil:"—",            ingreso:"06/07/2026", tarifa:9300,  facturacion:false, mensualidad:1343000 },
];

var SB_FACTURACION = 130000;

// Valor de la hora editable por persona — SB_PERSONAL queda como el valor de
// referencia (hardcodeado en el archivo); las ediciones se guardan aparte en
// localStorage, mismo patrón que NETO_OVERRIDE.
var SB_TARIFA_OVERRIDE = {};
function sbTarifaCargar() {
  try {
    var raw = localStorage.getItem("ceot_sb_tarifa_override");
    if (raw) SB_TARIFA_OVERRIDE = JSON.parse(raw) || {};
  } catch (e) { SB_TARIFA_OVERRIDE = {}; }
}
function sbTarifaGuardarTodo() {
  localStorage.setItem("ceot_sb_tarifa_override", JSON.stringify(SB_TARIFA_OVERRIDE));
}
function sbTarifaEfectiva(p) {
  return SB_TARIFA_OVERRIDE.hasOwnProperty(p.legajo) ? SB_TARIFA_OVERRIDE[p.legajo] : p.tarifa;
}

var SB_STATE = {}; // { legajo: { horas, usaMensualidad } }

// ══════ HORAS EXTRA — auto-carga desde "2026 Horarios secretarias" ═══════
// Sheet público (Cualquiera con el enlace → Solo ver), una fila por persona,
// una columna por día del mes. Confirmado por Marcelo (13/09/2026): el
// número cargado en la celda de un día YA ES la hora extra de ese día — no
// hay que restarle "HORAS FIJAS DIARIAS" a nada, se suman tal cual. El Sheet
// además trae su propia columna de total por fila (verificado que coincide
// con sumar las celdas a mano), así que se lee esa columna directamente.
var SB_HORAS_SHEET_ID = "1M-l1KHAoRRFL7MLpmQY4tXCtY0SLj14Dm0ucQWsR5fA";
var SB_MES_TAB = ["", "ENERO","FEB","MAR","ABR","MAY","JUN","JUL","AGOST","SEPT","OCT","NOV","DIC"];
// El Sheet es de un año puntual (lo arma el estudio): uno por año. El de 2026
// está fijo acá; los siguientes se pegan desde Sueldo B ("pegá el link") y se
// guardan en ceot_horas_sheets ({ "2027": "<id>" }), sincronizado entre PCs.
// También lo usa el link "Sheet ↓" de la tarea r3-1 (js/admin-home.js).
var HORAS_SHEETS_KEY = "ceot_horas_sheets";
var HORAS_SHEETS_BASE = {
  "2026": SB_HORAS_SHEET_ID,
  "2027": "1e2B1AEx24SGlgh5UR_v_v-y5OXb-DBdIRBMQx6pKS30"   // pasado por Marcelo 09/12/2026
};
function horasSheets() {
  var m = {}, k;
  for (k in HORAS_SHEETS_BASE) m[k] = HORAS_SHEETS_BASE[k];
  try { var g = JSON.parse(localStorage.getItem(HORAS_SHEETS_KEY) || "{}"); for (k in g) if (g[k]) m[k] = g[k]; } catch (e) {}
  return m;
}
function horasSheetId(anio) { return horasSheets()[String(anio)] || null; }
function horasSheetUltimo() {
  var m = horasSheets(), anios = Object.keys(m).sort();
  return anios.length ? { anio: +anios[anios.length - 1], id: m[anios[anios.length - 1]] } : null;
}
function horasSheetExtraerId(txt) {
  txt = String(txt || "").trim();
  var mm = txt.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/);
  if (mm) return mm[1];
  return /^[a-zA-Z0-9_-]{20,}$/.test(txt) ? txt : null;
}
function horasSheetGuardar(anio) {
  var inp = document.getElementById("sb-horas-link");
  var id = horasSheetExtraerId(inp ? inp.value : "");
  if (!id) { alert("Eso no parece un link de Google Sheets. Copiá la dirección completa del Sheet (docs.google.com/spreadsheets/d/…)."); return; }
  var g = {};
  try { g = JSON.parse(localStorage.getItem(HORAS_SHEETS_KEY) || "{}"); } catch (e) {}
  g[String(anio)] = id;
  localStorage.setItem(HORAS_SHEETS_KEY, JSON.stringify(g));
  if (typeof syncPush === "function") syncPush(HORAS_SHEETS_KEY);
  SB_HORAS_SHEET_CACHE = {};
  sbAutoCargarHoras();
}
if (typeof syncPull === "function") syncPull(HORAS_SHEETS_KEY);

// Nombre de pila (tal cual aparece en la columna A del Sheet) -> legajo de SB_PERSONAL.
var SB_NOMBRE_A_LEGAJO = {
  "julieta": "001", "laura": "002", "paula": "003", "elizabeth": "004",
  "josefina": "005", "victoria": "006", "tobias": "007", "evelina": "008",
  "jimena": "009", "marcela": "010"
};

var SB_HORAS_SHEET_CACHE = {}; // { "mes-anio": {legajo: horas} | null (si falló) }

// Parser mínimo de una línea CSV con todos los campos entre comillas (formato
// fijo que exporta Google Sheets vía gviz) — no hace falta una librería para esto.
function sbParsearLineaCSV(linea) {
  var out = [], i = 0, n = linea.length;
  while (i < n) {
    if (linea[i] === '"') {
      i++;
      var start = i, val = '';
      while (i < n) {
        if (linea[i] === '"') {
          if (linea[i+1] === '"') { val += '"'; i += 2; continue; }
          i++; break;
        }
        val += linea[i]; i++;
      }
      out.push(val);
      if (linea[i] === ',') i++;
    } else {
      var s = i;
      while (i < n && linea[i] !== ',') i++;
      out.push(linea.slice(s, i));
      if (linea[i] === ',') i++;
    }
  }
  return out;
}

async function sbFetchHorasSheet(mes, anio) {
  var cacheKey = mes + '-' + anio;
  if (SB_HORAS_SHEET_CACHE.hasOwnProperty(cacheKey)) return SB_HORAS_SHEET_CACHE[cacheKey];
  var sheetId = horasSheetId(anio);
  if (!sheetId || !SB_MES_TAB[mes]) return null;   // sin cachear: se puede pegar el link y reintentar

  var url = "https://docs.google.com/spreadsheets/d/" + sheetId
    + "/gviz/tq?tqx=out:csv&sheet=" + SB_MES_TAB[mes];
  try {
    var resp = await fetch(url);
    if (!resp.ok) throw new Error("HTTP " + resp.status);
    var texto = await resp.text();
    var lineas = texto.split(/\r?\n/).filter(function(l) { return l.trim(); });

    // El Sheet trae una columna por día del mes, así que la columna del total
    // se corre según cuántos días tenga: nombre(0) + horas fijas(1) + N días
    // => total en 2+N. Antes estaba fijo en 32 (mes de 30 días), por lo que en
    // los meses de 31 días (ene, mar, may, jul, ago, oct, dic) leía una celda
    // vacía y auto-cargaba 0 (detectado 29/10/2026 con octubre).
    var diasEnMes = new Date(anio, mes, 0).getDate();
    var colTotal = 2 + diasEnMes;

    var porLegajo = {};
    for (var i = 3; i < lineas.length; i++) { // fila 0=título, 1=días, 2=día de semana
      var campos = sbParsearLineaCSV(lineas[i]);
      var nombre = (campos[0] || "").trim().toLowerCase();
      if (!nombre) continue;
      var legajo = SB_NOMBRE_A_LEGAJO[nombre];
      if (!legajo) continue; // persona del Sheet sin correlato en Sueldo B (ej. no cobra por hora acá)
      // Se suman las celdas de los días (cada una ya es la hora extra de ese día,
      // confirmado por Marcelo 13/09/2026) y se usa esa suma salvo que el propio
      // Sheet traiga su total — verificado que coinciden.
      var suma = 0;
      for (var d = 2; d < colTotal; d++) {
        var v = parseFloat((campos[d] || "").replace(",", "."));
        if (!isNaN(v)) suma += v;
      }
      var total = parseFloat((campos[colTotal] || "").replace(",", "."));
      porLegajo[legajo] = isNaN(total) ? suma : total;
    }
    SB_HORAS_SHEET_CACHE[cacheKey] = porLegajo;
    return porLegajo;
  } catch (e) {
    SB_HORAS_SHEET_CACHE[cacheKey] = null;
    return null;
  }
}

// Dispara la carga para el mes/año seleccionados en el form y completa los
// inputs de horas ya renderizados. No pisa nada si la persona no tiene fila
// en el Sheet ese mes (Jimena/Marcela hoy no están, por ejemplo) — para esos
// casos sigue siendo 100% carga manual, como es hoy.
async function sbAutoCargarHoras() {
  var mesEl = document.getElementById("sb-mes"), anioEl = document.getElementById("sb-anio");
  if (!mesEl || !anioEl) return;
  var mes = parseInt(mesEl.value), anio = parseInt(anioEl.value);
  var msgEl = document.getElementById("sb-horas-msg");
  if (msgEl) msgEl.textContent = "Cargando horas del Sheet…";

  var datos = await sbFetchHorasSheet(mes, anio);

  // El usuario pudo haber cambiado de mes mientras esperaba el fetch.
  if (mesEl.value != mes || anioEl.value != anio) return;

  if (!datos) {
    if (!msgEl) return;
    if (!horasSheetId(anio)) {
      msgEl.innerHTML = '<span style="color:#a06e00;font-weight:700">No hay Sheet de horarios cargado para ' + anio + '.</span> '
        + 'Pegá el link del Sheet ' + anio + ' (el que arma el estudio) y se cargan las horas solas: '
        + '<input id="sb-horas-link" type="text" placeholder="https://docs.google.com/spreadsheets/d/…" style="width:280px;max-width:100%;font-size:.72rem;padding:3px 6px;border:1px solid rgba(32,36,31,.25);border-radius:6px"> '
        + '<button type="button" onclick="horasSheetGuardar(' + anio + ')" style="cursor:pointer;font-family:inherit;font-size:.72rem;font-weight:700;padding:3px 10px;border-radius:6px;border:1px solid #1f3a2e;background:#fff;color:#1f3a2e">Guardar</button>'
        + '<div style="margin-top:3px">Mientras tanto, cargá las horas a mano.</div>';
    } else {
      msgEl.textContent = "⚠ No se pudo conectar con el Sheet de horarios de " + anio + " (¿está compartido como \"Cualquiera con el enlace\"? ¿tiene las pestañas ENERO, FEB…?) — cargá las horas a mano.";
    }
    return;
  }
  var actualizados = 0;
  Object.keys(datos).forEach(function(legajo) {
    var input = document.getElementById("sb-h-" + legajo);
    if (!input) return;
    input.value = datos[legajo];
    sbActualizarCard(legajo);
    actualizados++;
  });
  if (msgEl) {
    msgEl.textContent = actualizados
      ? "✓ " + actualizados + " persona(s) con horas auto-cargadas del Sheet — revisá antes de generar."
      : "El Sheet no tiene horas cargadas para nadie este mes.";
  }
}

function sbNumLetras(n) {
  n = Math.floor(n);
  var UN = ["","UNO","DOS","TRES","CUATRO","CINCO","SEIS","SIETE","OCHO","NUEVE",
            "DIEZ","ONCE","DOCE","TRECE","CATORCE","QUINCE","DIECISEIS","DIECISIETE","DIECIOCHO","DIECINUEVE"];
  var DE = ["","DIEZ","VEINTE","TREINTA","CUARENTA","CINCUENTA","SESENTA","SETENTA","OCHENTA","NOVENTA"];
  var CE = ["","CIENTO","DOSCIENTOS","TRESCIENTOS","CUATROCIENTOS","QUINIENTOS","SEISCIENTOS","SETECIENTOS","OCHOCIENTOS","NOVECIENTOS"];
  function cientos(x) {
    if (x === 100) return "CIEN";
    var c = Math.floor(x/100), r = x%100, p = [];
    if (c) p.push(CE[c]);
    if (r < 20) { if (UN[r]) p.push(UN[r]); }
    else { var d=Math.floor(r/10),u=r%10; p.push(u ? DE[d]+" Y "+UN[u] : DE[d]); }
    return p.join(" ");
  }
  if (n === 0) return "CERO";
  var M = Math.floor(n/1000000), mi = Math.floor((n%1000000)/1000), re = n%1000, p = [];
  if (M) p.push(cientos(M) + (M===1 ? " MILLON" : " MILLONES"));
  if (mi) p.push((mi===1 ? "MIL" : cientos(mi)+" MIL"));
  if (re) p.push(cientos(re));
  return p.join(" ");
}

function sbMontoLetras(total) {
  var ent = Math.floor(total);
  var cts = Math.round((total - ent) * 100);
  return sbNumLetras(ent) + " PESOS CON " + (cts < 10 ? "0"+cts : cts) + "/100";
}

function sbFmt(n) {
  return "$ " + Math.round(n).toLocaleString("es-AR");
}

function sbCalcTotal(p, horas, usaMensualidad, facturacionMonto) {
  var totalHoras = 0, totalFact = 0, totalMens = 0;
  var tarifa = sbTarifaEfectiva(p);
  if (usaMensualidad && p.mensualidad) {
    totalMens = p.mensualidad;
  } else if (tarifa && horas > 0) {
    totalHoras = Math.round(horas * tarifa);
  }
  if (p.facturacion) {
    totalFact = (facturacionMonto === undefined || facturacionMonto === null) ? SB_FACTURACION : facturacionMonto;
  }
  return { totalHoras: totalHoras, totalFact: totalFact, totalMens: totalMens,
           total: totalHoras + totalFact + totalMens };
}

function sbReciboHTML(p, horas, usaMensualidad, periodo, facturacionMonto, facturacionMotivo) {
  var c = sbCalcTotal(p, horas, usaMensualidad, facturacionMonto);
  if (c.total === 0) return "";
  var conceptos = "";
  if (c.totalMens > 0) {
    conceptos += '<tr><td class="center">001</td><td class="center">1</td><td>Mensualidad</td><td class="right">'+sbFmt(c.totalMens)+'</td></tr>';
  } else if (c.totalHoras > 0) {
    conceptos += '<tr><td class="center">001</td><td class="center">'+horas+'</td><td>'+(p.conceptoHoras || 'Horas Extras')+' &mdash; '+horas+' hs</td><td class="right">'+sbFmt(c.totalHoras)+'</td></tr>';
  }
  if (c.totalFact > 0) {
    var conceptoFact = 'Facturacion' + (facturacionMotivo ? ' &mdash; ' + facturacionMotivo : '');
    conceptos += '<tr><td class="center">002</td><td class="center">1</td><td>'+conceptoFact+'</td><td class="right">'+sbFmt(c.totalFact)+'</td></tr>';
  }
  var conceptoTotal = (c.totalHoras > 0 && c.totalFact > 0) ? "Hs+Fc"
                    : (c.totalMens > 0 && c.totalFact > 0) ? "Mens+Fc"
                    : (c.totalMens > 0) ? "Mensualidad"
                    : (c.totalFact > 0) ? "Facturacion"
                    : (p.conceptoHoras || "Horas Extras");
  return '<div class="sb-recibo"><div class="recibo-wrap">'
    + '<div class="recibo-header">'
    + '<div class="recibo-titulo">CEOT &mdash; Clinica de Traumatologia Colon</div>'
    + '<div class="recibo-sub">14 de Julio 2067, Mar del Plata</div>'
    + '<div class="recibo-periodo">RECIBO DE HABERES &mdash; SUELDO B &mdash; PERIODO '+periodo+'</div>'
    + '</div>'
    + '<table class="recibo-datos">'
    + '<tr><td>Legajo</td><td>'+p.legajo+'</td><td>CUIL</td><td>'+p.cuil+'</td></tr>'
    + '<tr><td>Apellido y Nombres</td><td colspan="3">'+p.nombre+'</td></tr>'
    + '<tr><td>Ingreso</td><td>'+p.ingreso+'</td><td>Tarea</td><td>'+(p.tarea || 'Administrativo')+'</td></tr>'
    + '<tr><td>Categoria</td><td colspan="3">'+(p.categoria || 'Prof. de nivel medio Adm.')+'</td></tr>'
    + '</table>'
    + '<table class="recibo-conceptos">'
    + '<thead><tr><th>COD</th><th>CANTIDAD</th><th>CONCEPTO</th><th>IMPORTE</th></tr></thead>'
    + '<tbody>'+conceptos
    + '<tr class="recibo-total-row"><td class="center">001</td><td class="center">'+(p.esGenerico ? horas : 30)+'</td><td>'+conceptoTotal+'</td><td class="right">'+sbFmt(c.total)+'</td></tr>'
    + '</tbody></table>'
    + '<div class="recibo-son"><strong>SON:</strong> '+sbMontoLetras(c.total)+'</div>'
    + '<div class="recibo-neto"><strong>NETO A COBRAR: '+sbFmt(c.total)+'</strong></div>'
    + '<div class="recibo-pie">'
    + '<div>_______________________<br>Firma y Aclaracion</div>'
    + '<div>_______________________<br>Recibi Conforme</div>'
    + '</div></div></div>';
}

// ══════ RECIBO GENERICO ═══════════════════════════════════════════
// Para alguien que no esta en SB_PERSONAL (un reemplazo, un eventual):
// se cargan nombre, horas y valor de hora a mano y sale el mismo recibo,
// sin tocar la lista de personal ni el Sheet de horarios.
var SB_GEN_TARIFA_DEFAULT = 9300;

function sbGenCardHtml() {
  return '<div class="sb-persona" style="border-style:dashed">'
    + '<div class="sb-persona-header">'
    + '<div><span class="sb-persona-nombre">Recibo generico</span>'
    + '<span class="sb-persona-legajo"> &nbsp;reemplazo / eventual &mdash; no figura en el personal</span></div>'
    + '<span class="sb-persona-total" id="sb-total-GEN">&mdash;</span>'
    + '</div>'
    + '<div class="sb-form-grid" style="margin-bottom:0">'
    + '<div class="sb-field"><label>Apellido y nombres</label>'
    + '<input type="text" id="sb-gen-nombre" placeholder="ej. Perez, Ana" oninput="sbActualizarGen()"></div>'
    + '<div class="sb-field"><label>CUIL (opcional)</label>'
    + '<input type="text" id="sb-gen-cuil" placeholder="00-00000000-0"></div>'
    + '<div class="sb-field"><label>Horas trabajadas</label>'
    + '<input type="number" id="sb-gen-horas" min="0" step="0.5" placeholder="0" oninput="sbActualizarGen()"></div>'
    + '<div class="sb-field"><label>Valor hora $</label>'
    + '<input type="text" inputmode="decimal" id="sb-gen-tarifa" value="' + SB_GEN_TARIFA_DEFAULT + '" oninput="sbActualizarGen()"></div>'
    + '<div class="sb-field"><label>Concepto</label>'
    + '<input type="text" id="sb-gen-concepto" value="Horas trabajadas"></div>'
    + '<div class="sb-field"><label>Tarea</label>'
    + '<input type="text" id="sb-gen-tarea" value="Reemplazo administrativo"></div>'
    + '<div class="sb-field" style="grid-column:1/-1"><label>Periodo del recibo (opcional &mdash; pisa el mes/ano de arriba)</label>'
    + '<input type="text" id="sb-gen-periodo" placeholder="ej. del 13 al 24 de octubre de 2026"></div>'
    + '</div></div>';
}

// Devuelve los datos del generico, o null si todavia no alcanzan para un recibo.
function sbGenLeer() {
  var el = function(id) { return document.getElementById(id); };
  if (!el("sb-gen-nombre")) return null;
  var nombre = (el("sb-gen-nombre").value || "").trim();
  var horas  = parseFloat(el("sb-gen-horas").value) || 0;
  var tarifa = parsearMontoImp(el("sb-gen-tarifa").value) || 0;
  if (!nombre || horas <= 0 || tarifa <= 0) return null;
  return {
    nombre: nombre,
    cuil: (el("sb-gen-cuil").value || "").trim() || "\u2014",
    tarea: (el("sb-gen-tarea").value || "").trim() || "Reemplazo administrativo",
    concepto: (el("sb-gen-concepto").value || "").trim() || "Horas trabajadas",
    periodo: (el("sb-gen-periodo").value || "").trim(),
    horas: horas,
    tarifa: tarifa
  };
}

// Mismo contrato que un item de SB_PERSONAL, asi reusa sbCalcTotal/sbReciboHTML.
function sbGenPersona(g) {
  return { legajo: "\u2014", nombre: g.nombre, cuil: g.cuil, ingreso: "\u2014",
           tarifa: g.tarifa, facturacion: false, mensualidad: null,
           conceptoHoras: g.concepto, tarea: g.tarea, categoria: "Personal eventual",
           esGenerico: true };
}

function sbActualizarGen() {
  var totalEl = document.getElementById("sb-total-GEN");
  if (!totalEl) return;
  var g = sbGenLeer();
  totalEl.innerHTML = g ? sbFmt(Math.round(g.horas * g.tarifa)) : "&mdash;";
}

function sbActualizarCard(legajo) {
  var p = SB_PERSONAL.find(function(x){ return x.legajo === legajo; });
  if (!p) return;
  var horasEl = document.getElementById("sb-h-"+legajo);
  var mensEl  = document.getElementById("sb-mens-"+legajo);
  var factEl  = document.getElementById("sb-fact-"+legajo);
  var totalEl = document.getElementById("sb-total-"+legajo);
  var horas = horasEl ? parseFloat(horasEl.value)||0 : 0;
  var usaMens = mensEl ? mensEl.checked : false;
  var factMonto = factEl ? parsearMontoImp(factEl.value) : undefined;
  var c = sbCalcTotal(p, horas, usaMens, factMonto);
  if (totalEl) totalEl.textContent = c.total > 0 ? sbFmt(c.total) : "—";
  if (horasEl) horasEl.disabled = usaMens;
}

function sbTarifaTagHtml(p) {
  var overridden = SB_TARIFA_OVERRIDE.hasOwnProperty(p.legajo);
  var val = sbTarifaEfectiva(p);
  return '<span class="sb-tag" id="sb-tarifa-tag-' + p.legajo + '">' + sbFmt(val) + '/hs'
    + (overridden ? ' <span title="Valor editado a mano" style="color:#8a6423">✎</span>' : '')
    + ' <a href="javascript:void(0)" onclick="sbTarifaEditarAbrir(\'' + p.legajo + '\')" style="text-decoration:underline;cursor:pointer;margin-left:4px;font-size:.85em">editar</a>'
    + (overridden ? ' <a href="javascript:void(0)" onclick="sbTarifaRestablecer(\'' + p.legajo + '\')" style="text-decoration:underline;cursor:pointer;margin-left:4px;font-size:.85em;color:#b13a2c">restablecer</a>' : '')
    + '</span>';
}

function sbTarifaEditarAbrir(legajo) {
  var p = SB_PERSONAL.find(function(x){ return x.legajo === legajo; });
  if (!p) return;
  var tagEl = document.getElementById('sb-tarifa-tag-' + legajo);
  if (!tagEl) return;
  var actual = sbTarifaEfectiva(p);
  tagEl.innerHTML = '<input type="text" inputmode="decimal" id="sbTarifaEditInput" value="' + actual + '" style="width:80px;font-size:.8rem;padding:2px 4px">'
    + ' <button type="button" onclick="sbTarifaEditarGuardar(\'' + legajo + '\')" style="font-size:.7rem;padding:2px 6px;border:none;border-radius:4px;background:#1f3a2e;color:#fff;cursor:pointer">✓</button>'
    + ' <button type="button" onclick="renderSueldoB()" style="font-size:.7rem;padding:2px 6px;border:1px solid rgba(32,36,31,.25);border-radius:4px;background:none;cursor:pointer;margin-left:2px">✕</button>';
  document.getElementById('sbTarifaEditInput').focus();
}

function sbTarifaEditarGuardar(legajo) {
  var input = document.getElementById('sbTarifaEditInput');
  var nuevo = parseFloat((input.value + '').replace(/\./g, '').replace(',', '.'));
  if (isNaN(nuevo) || nuevo <= 0) { alert('Ingresá un valor de hora válido.'); return; }
  SB_TARIFA_OVERRIDE[legajo] = nuevo;
  sbTarifaGuardarTodo();
  renderSueldoB();
}

function sbTarifaRestablecer(legajo) {
  delete SB_TARIFA_OVERRIDE[legajo];
  sbTarifaGuardarTodo();
  renderSueldoB();
}

function renderSueldoB() {
  cerrarAdmSidenav();
  admDesactivarSidebar();
  var btn = document.getElementById("adm-sidenav-sueldob");
  if (btn) btn.className = "adm-sidenav-btn active";

  var hoy = new Date();
  var mesActual = hoy.getMonth() + 1;
  var anioActual = hoy.getFullYear();

  var MESES = ["","Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];

  // Opciones de mes
  var opsMes = "";
  for (var m = 1; m <= 12; m++) {
    var sel = m === mesActual ? " selected" : "";
    opsMes += '<option value="'+m+'"'+sel+'>'+MESES[m]+'</option>';
  }

  // Cards de personal
  var cards = "";
  SB_PERSONAL.forEach(function(p) {
    var tags = "";
    if (p.facturacion) tags += '<span class="sb-tag">Facturacion</span>';
    if (p.tarifa) tags += sbTarifaTagHtml(p);
    if (p.mensualidad) tags += '<span class="sb-tag">Mens. disponible</span>';

    var inputs = "";
    if (p.tarifa) {
      inputs += '<div class="sb-field" style="margin-bottom:6px"><label>Horas extras</label>'
             + '<input type="number" id="sb-h-'+p.legajo+'" min="0" step="0.5" placeholder="0" '
             + 'oninput="sbActualizarCard(\''+p.legajo+'\')" style="width:120px"></div>';
    }
    if (p.mensualidad) {
      inputs += '<label class="sb-toggle"><input type="checkbox" id="sb-mens-'+p.legajo+'" '
             + 'onchange="sbActualizarCard(\''+p.legajo+'\')"> Usar mensualidad ('+sbFmt(p.mensualidad)+')</label>';
    }
    if (p.facturacion) {
      inputs += '<div class="sb-field" style="margin-bottom:6px"><label>Facturacion $</label>'
             + '<input type="text" inputmode="decimal" id="sb-fact-'+p.legajo+'" value="'+SB_FACTURACION+'" '
             + 'oninput="sbActualizarCard(\''+p.legajo+'\')" style="width:120px"></div>'
             + '<div class="sb-field" style="margin-bottom:6px"><label>Motivo (opcional)</label>'
             + '<input type="text" id="sb-fact-motivo-'+p.legajo+'" placeholder="ej. medio mes" style="width:200px"></div>';
    }

    cards += '<div class="sb-persona">'
           + '<div class="sb-persona-header">'
           + '<div><span class="sb-persona-nombre">'+p.nombre+'</span>'
           + '<span class="sb-persona-legajo"> &nbsp;Leg.'+p.legajo+'</span>'+tags+'</div>'
           + '<span class="sb-persona-total" id="sb-total-'+p.legajo+'">—</span>'
           + '</div>'
           + inputs
           + '</div>';
  });

  var html = '<div class="adm-sec-title" style="margin-top:4px">Sueldo B</div>'
    + '<div style="padding:0 2px 24px">'
    + '<div class="sb-form-grid">'
    + '<div class="sb-field"><label>Mes</label><select id="sb-mes" onchange="sbAutoCargarHoras()">'+opsMes+'</select></div>'
    + '<div class="sb-field"><label>Ano</label><input type="number" id="sb-anio" value="'+anioActual+'" min="2026" onchange="sbAutoCargarHoras()"></div>'
    + '</div>'
    + '<div id="sb-horas-msg" style="font-size:.72rem;color:rgba(32,36,31,.5);margin:-6px 0 10px 2px">Cargando horas del Sheet…</div>'
    + cards
    + sbGenCardHtml()
    + '<button class="sb-calcular-btn" onclick="actionFeedback(this); sbGenerarRecibos()">Generar recibos</button>'
    + '</div>'
    + '<div id="sb-resultados" style="padding:0 2px 24px;display:none">'
    + '<hr style="border-color:rgba(32,36,31,.1);margin-bottom:16px">'
    + '<button class="sb-print-all-btn" onclick="actionFeedback(this); sbImprimirTodos()">Imprimir todos</button>'
    + '<div id="sb-lista-recibos"></div>'
    + '</div>';

  document.getElementById("adm-content").innerHTML = html;
  sbAutoCargarHoras();
}

function sbGenerarRecibos() {
  var MESES = ["","Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
  var mes  = parseInt(document.getElementById("sb-mes").value);
  var anio = parseInt(document.getElementById("sb-anio").value);
  var periodo = MESES[mes].toUpperCase() + " " + anio;

  var lista = "";
  SB_PERSONAL.forEach(function(p) {
    var horasEl = document.getElementById("sb-h-"+p.legajo);
    var mensEl  = document.getElementById("sb-mens-"+p.legajo);
    var factEl  = document.getElementById("sb-fact-"+p.legajo);
    var horas    = horasEl ? parseFloat(horasEl.value)||0 : 0;
    var usaMens  = mensEl ? mensEl.checked : false;
    var factMonto = factEl ? parsearMontoImp(factEl.value) : undefined;
    var c = sbCalcTotal(p, horas, usaMens, factMonto);
    if (c.total === 0) return;

    lista += '<div style="display:flex;justify-content:space-between;align-items:center;'
           + 'background:rgba(32,36,31,.05);border:0.5px solid rgba(32,36,31,.12);'
           + 'border-radius:8px;padding:10px 14px;margin-bottom:8px">'
           + '<div><span style="font-weight:700">'+p.nombre+'</span>'
           + '<span style="font-size:0.78rem;color:rgba(32,36,31,.45);margin-left:8px">Leg.'+p.legajo+'</span></div>'
           + '<div style="display:flex;align-items:center;gap:10px">'
           + '<span style="font-weight:700">'+sbFmt(c.total)+'</span>'
           + '<button class="sb-print-btn" onclick="actionFeedback(this); sbImprimirUno(\''+p.legajo+'\')">Imprimir</button>'
           + '</div></div>';
  });

  var gen = sbGenLeer();
  if (gen) {
    var cGen = sbCalcTotal(sbGenPersona(gen), gen.horas, false, undefined);
    lista += '<div style="display:flex;justify-content:space-between;align-items:center;'
           + 'background:rgba(32,36,31,.05);border:0.5px dashed rgba(32,36,31,.25);'
           + 'border-radius:8px;padding:10px 14px;margin-bottom:8px">'
           + '<div><span style="font-weight:700">'+gen.nombre+'</span>'
           + '<span style="font-size:0.78rem;color:rgba(32,36,31,.45);margin-left:8px">generico &mdash; '+gen.horas+' hs</span></div>'
           + '<div style="display:flex;align-items:center;gap:10px">'
           + '<span style="font-weight:700">'+sbFmt(cGen.total)+'</span>'
           + '<button class="sb-print-btn" onclick="actionFeedback(this); sbImprimirUno(\'GEN\')">Imprimir</button>'
           + '</div></div>';
  }

  document.getElementById("sb-lista-recibos").innerHTML = lista || '<div style="color:rgba(32,36,31,.35);padding:12px">Sin importes para imprimir.</div>';
  document.getElementById("sb-resultados").style.display = "block";

  // guardar estado para imprimir (uno o todos) — el motivo de facturación
  // viaja acá porque es texto libre y no es seguro meterlo en un atributo
  // onclick (comillas, acentos, etc.)
  SB_STATE = {};
  SB_PERSONAL.forEach(function(p) {
    var horasEl = document.getElementById("sb-h-"+p.legajo);
    var mensEl  = document.getElementById("sb-mens-"+p.legajo);
    var factEl  = document.getElementById("sb-fact-"+p.legajo);
    var motivoEl = document.getElementById("sb-fact-motivo-"+p.legajo);
    SB_STATE[p.legajo] = {
      horas: horasEl ? parseFloat(horasEl.value)||0 : 0,
      usaMens: mensEl ? mensEl.checked : false,
      facturacion: factEl ? parsearMontoImp(factEl.value) : undefined,
      facturacionMotivo: motivoEl ? motivoEl.value.trim() : ""
    };
  });
  SB_STATE._periodo = periodo;
  SB_STATE._gen = gen;
}

function sbAbrirVentanaImpresion(html) {
  var css = '.sb-recibo{page-break-after:always}.sb-recibo:last-child{page-break-after:avoid}'
    + '.recibo-wrap{font-family:"Segoe UI",Arial,sans-serif;font-size:11pt;color:#111;padding:1.5cm 2cm;width:21cm;box-sizing:border-box}'
    + '.recibo-header{text-align:center;border-bottom:2px solid #111;padding-bottom:8px;margin-bottom:12px}'
    + '.recibo-titulo{font-size:13pt;font-weight:700;letter-spacing:.5px}'
    + '.recibo-sub{font-size:9pt;color:#555;margin-top:2px}'
    + '.recibo-periodo{font-size:10pt;font-weight:700;margin-top:6px;text-transform:uppercase}'
    + '.recibo-datos{width:100%;border-collapse:collapse;margin-bottom:12px;font-size:9.5pt}'
    + '.recibo-datos td{padding:3px 6px;border:1px solid #ccc}'
    + '.recibo-conceptos{width:100%;border-collapse:collapse;margin-bottom:10px;font-size:9.5pt}'
    + '.recibo-conceptos th{background:#111;color:#fff;padding:4px 8px;text-align:left;font-size:8.5pt}'
    + '.recibo-conceptos td{padding:4px 8px;border-bottom:1px solid #ddd}'
    + '.recibo-total-row td{font-weight:700;border-top:2px solid #111}'
    + '.center{text-align:center}.right{text-align:right}'
    + '.recibo-son{font-size:9pt;margin-bottom:6px;padding:4px 0}'
    + '.recibo-neto{font-size:12pt;font-weight:700;text-align:right;border-top:2px solid #111;padding-top:6px;margin-bottom:20px}'
    + '.recibo-pie{display:flex;justify-content:space-between;padding-top:30px;font-size:9pt;text-align:center}';
  var w = window.open('', '_blank', 'width=900,height=700');
  w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Recibo Sueldo B</title><style>' + css + '</style></head><body>' + html + '<script>window.onload=function(){window.print();}<\/script></body></html>');
  w.document.close();
}

// HTML del recibo generico guardado al generar, o "" si no hay.
function sbGenReciboHTML() {
  var g = SB_STATE._gen;
  if (!g) return "";
  var periodo = g.periodo ? g.periodo.toUpperCase() : (SB_STATE._periodo || "");
  return sbReciboHTML(sbGenPersona(g), g.horas, false, periodo, undefined, "");
}

function sbImprimirUno(legajo) {
  if (legajo === "GEN") {
    var htmlGen = sbGenReciboHTML();
    if (htmlGen) sbAbrirVentanaImpresion(htmlGen);
    return;
  }
  var p = SB_PERSONAL.find(function(x){ return x.legajo === legajo; });
  var st = SB_STATE[legajo];
  if (!p || !st) return;
  var html = sbReciboHTML(p, st.horas, st.usaMens, SB_STATE._periodo || "", st.facturacion, st.facturacionMotivo);
  if (!html) return;
  sbAbrirVentanaImpresion(html);
}

function sbImprimirTodos() {
  var periodo = SB_STATE._periodo || "";
  var html = "";
  SB_PERSONAL.forEach(function(p) {
    var st = SB_STATE[p.legajo];
    if (!st) return;
    html += sbReciboHTML(p, st.horas, st.usaMens, periodo, st.facturacion, st.facturacionMotivo);
  });
  html += sbGenReciboHTML();
  if (!html) return;
  sbAbrirVentanaImpresion(html);
}

