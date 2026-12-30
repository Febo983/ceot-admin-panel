// importar-liquidacion.js — extraído de index.html. Modal de importación
// de liquidación (parseo de Excel/CSV pegado, MAPE_MAP, validación,
// preview y guardado). Solo definiciones.

// ══════ IMPORTAR LIQUIDACIÓN ════════════════════════════════════

// GARMENDIA se suma como socia desde agosto 2026 (ver [[project_ceot_garmendia]]) —
// mismo tratamiento que el resto para OSDE/Diferidos y reparto de cheques Colón.
const SOCIOS_IMP = ['BRUNI','CORELICH','DE LA COLINA','DEGANUTTI','LABAYEN',
                    'LEON','MAZZOLA','PERLASCO','SOULE','TRIVELLINI','GARMENDIA'];

const MAPE_MAP = {
  '40796362':'BRUNI',      '41796362':'CORELICH',    '42796362':'DEGANUTTI',
  '43796362':'LABAYEN',    '44796362':'TRIVELLINI',  '45796362':'MAZZOLA',
  '46796362':'DE LA COLINA','47796362':'PERLASCO',   '48796362':'LEON',
  '49796362':'SOULE',      '50796362':'GARMENDIA'
};

var impOsdeBilling = {}, impDifBilling = {}, impOsdeNeto = {};
var impColonCheques = [], impArtTotal = 0, impArtGasEquipo = 0;

// ART (grupo 9008): la liquidación no dice qué profesional operó, así que el
// total se reparte con porcentajes fijos. Pedido de Marcelo, 01/12/2026: los
// honorarios por gastos de equipo de ART son de los dueños del equipo — se
// reparten igual que los honorarios (35/35/30), pero como Mazzola no es dueño,
// su 30% va en partes iguales a los 3 dueños (+10% cada uno).
var ART_HON_PCT   = { DEGANUTTI: 0.35, TRIVELLINI: 0.35, MAZZOLA: 0.30 };
var ART_GASEQ_PCT = { DEGANUTTI: 0.45, TRIVELLINI: 0.45, CORELICH: 0.10 }; // 35% + 10% / 35% + 10% / 10%
// bill/gasEqAjenoOsde/gasEqAjenoDif: resultado de billingDesdeRegistros() del
// último "Procesar archivos" — calcularDistribucionFinal() los necesita para
// el historial de Gasto de Equipos (ver gastoEquipoGuardarMes), pero es una
// función separada que corre después, así que tienen que vivir acá (no como
// "var" local dentro de procesarArchivosImport, que quedaría inaccesible).
var bill = null, gasEqAjenoOsde = 0, gasEqAjenoDif = 0;
// Fondo de gastos laparoscópicos (js/fondo-laparoscopico.js): si está activo
// para el mes que se importa, el GAS. EQUIPO de los no dueños no se reparte
// entre los dueños; su parte de cada cheque se separa antes del reparto.
// { billOsde, billDif, porProf, osde, colon, chequesColon } o null si no aplica.
var impFondoLap = null;
// Fondo CEOT separado de los cheques (ver FONDO_CEOT_SEPARA_DESDE): lo que se
// separó de cada cheque este mes, { osde, colon } o null si no se separa.
var impFondoCeotChq = null;
// Deshacer de la última "Cargar en el Sheet": una entrada por cada cosa que se
// escribió ({tipo, mes, data} con lo que había antes), se restauran todas juntas.
var impUndoLista = [];
var impCMTotales = {};
var impCeotAyudantiaOsde = 0, impCeotAyudantiaDif = 0, impCeotAyudantiaDetalle = [], impCeotAyudantiaSinEspDetalle = [];
var impPeriodoActual = '';
// Lo que sale de procesar el archivo CEOT y se guarda recién al confirmar la
// carga (antes Débitos, REDSOM y el Fondo CEOT se guardaban apenas se subía el
// archivo, con el mes que estuviera elegido en ese momento — si era el
// equivocado, quedaban guardados en otro período).
var impPendienteArchivo = null;
// Gasto de Equipos del mes, calculado en vivo; se guarda al cargar los cheques Colón.
var impGastoEquipoPendiente = null;
// Cheques Colón con importe pero sin fecha válida (no se cuentan, y frenan la carga de Colón).
var impColonInvalidos = [];
var impMesManual = false;        // true si se tocó "Mes a importar" a mano (el archivo ya no lo cambia solo)
var impMesDetectado = null;      // { id, consistente, fRaw, pRaw } según F.PERIO/P.PERIO del archivo
var impCargaExcluidos = {};      // tipos que se destildaron en la lista de "Cargar en el Sheet"
var IMP_ULTIMO_MES_KEY = 'ceot_imp_ultimo_mes';
var FAC_SWISS_DOCTOR_KEY = 'ceot_fac_swiss_doctor';

function abrirImportModal() {
  impOsdeBilling = {}; impDifBilling = {}; impOsdeNeto = {};
  impColonCheques = []; impArtTotal = 0; impArtGasEquipo = 0;
  impCMTotales = {}; impPendienteArchivo = null; impGastoEquipoPendiente = null; impFondoLap = null; impFondoCeotChq = null;
  impColonInvalidos = []; impMesManual = false; impMesDetectado = null; impCargaExcluidos = {};
  impUndoLista = [];
  window.facParsed = null;
  document.getElementById('impStep2').style.display      = 'none';
  document.getElementById('impResultados').style.display = 'none';
  document.getElementById('impColonFields').innerHTML    = '';
  document.getElementById('impChqOSDE').value            = '';
  document.getElementById('facWarnings').innerHTML       = '';
  document.getElementById('facResumen').innerHTML        = '';
  document.getElementById('fileFAC').value               = '';
  facBuzonLimpiar();
  document.getElementById('impArtTotalRow').style.display = 'none';
  document.getElementById('impArtManual').value          = '';
  document.getElementById('impArtGasManual').value       = '';
  document.getElementById('impSheetMsg').innerHTML       = '';
  document.getElementById('impSheetMsg').className       = 'imp-sheet-msg';
  document.getElementById('impUndoArea').style.display   = 'none';
  document.getElementById('impGdAviso').innerHTML        = '';
  document.getElementById('impError').style.display      = 'none';
  document.getElementById('impCMResultados').style.display = 'none';
  document.getElementById('impCMError').style.display    = 'none';
  document.getElementById('impCMTotalReal').value        = '';
  document.getElementById('fileCEOT').value = '';
  document.getElementById('fileART').value  = '';
  document.getElementById('fileCM').value   = '';
  document.getElementById('importModal').style.display = 'flex';
  document.body.style.overflow = 'hidden';
  impMesPreseleccionar();
  actualizarMesColonAuto();
  cmMesAutoSeleccionar();
  gastosExtraDefaultCargar();
  if (typeof flapCargar === 'function') flapCargar();
  if (typeof gdInicializarForm === 'function') gdInicializarForm();
  impChequesHistCargar();
  impInstalarListenersVivos();
  syncPull(FAC_SWISS_DOCTOR_KEY, function() { facSwissPreseleccionar(); });
  syncPull(IMP_ULTIMO_MES_KEY, function() { if (!impMesManual && !impPendienteArchivo) { impMesPreseleccionar(); actualizarMesColonAuto(); } });
  impRenderBarraCarga();
  // El Fondo CEOT se escribe desde acá (procesarArchivosImport) pero se
  // mostraba solo en Sueldo Director, así que esta pantalla nunca lo cargaba:
  // se carga también acá para tener los períodos viejos (locales y los que
  // llegan del Sheet) en memoria antes de guardar el del archivo.
  ceotAyudCruzadaCargar(function() {});
}

// ══════ OTROS GASTOS DEL MES (plantillas de reparto, persistentes) ══════
// Reemplaza los campos sueltos que había antes (Equipo laparoscopia
// hardcodeado a 3 socios en el código) por una lista editable de "gastos"
// — cada uno con su concepto y a qué profesional(es) le corresponde — que
// se guarda una sola vez y se reusa todos los meses. Solo el IMPORTE de
// cada uno se tipea de nuevo cada mes (como el cheque OSDE o los de Colón);
// el reparto en sí queda resuelto sin tener que acordarse de nada.
// Persistencia: mismo mecanismo que TRANSF_FAM_DEFAULT (localStorage +
// syncPull/syncPush contra el Sheet compartido, no algo por-navegador).
var GASTOS_EXTRA_DEFAULT = [
  { id: 'storz-compra', concepto: 'Storz — compra equipo de laparoscopia', socios: ['CORELICH','TRIVELLINI','DEGANUTTI'] },
  { id: 'storz-torre',  concepto: 'Storz — gasto torre laparoscópica',      socios: ['CORELICH','TRIVELLINI','DEGANUTTI'] }
];
var _gastosExtraCargado = false; // false = todavía no se confirmó si hay algo guardado (local o remoto); mientras tanto se muestra la plantilla de arranque de arriba, sin persistirla

function gastosExtraDefaultCargar() {
  try {
    var raw = localStorage.getItem('ceot_gastos_extra_default');
    if (raw) { GASTOS_EXTRA_DEFAULT = JSON.parse(raw) || []; _gastosExtraCargado = true; }
  } catch (e) {}
  gastosExtraRenderLista();
  syncPull('ceot_gastos_extra_default', function() {
    gastosExtraDefaultCargar();
  });
}

function gastosExtraDefaultGuardarTodo() {
  _gastosExtraCargado = true;
  localStorage.setItem('ceot_gastos_extra_default', JSON.stringify(GASTOS_EXTRA_DEFAULT));
  syncPush('ceot_gastos_extra_default');
}

function gastosExtraRenderLista() {
  var wrap = document.getElementById('impGastosExtraList');
  if (!wrap) return;
  if (!GASTOS_EXTRA_DEFAULT.length) {
    wrap.innerHTML = '<div style="font-size:.72rem;color:rgba(32,36,31,.45);font-style:italic;padding:4px 0">Todavía no hay ningún gasto configurado — agregá el primero abajo.</div>';
    return;
  }
  wrap.innerHTML = GASTOS_EXTRA_DEFAULT.map(function(g) {
    return '<div style="display:flex;gap:8px;align-items:flex-start;margin-bottom:8px">'
      + '<div style="flex:1;min-width:0">'
      +   '<div style="font-weight:600;font-size:.82rem">' + escAttr(g.concepto) + '</div>'
      +   '<div style="font-size:.65rem;color:rgba(32,36,31,.5)">' + (g.socios || []).join(' / ') + '</div>'
      +   '<a href="javascript:void(0)" onclick="gastosExtraAbrirFormEditar(\'' + g.id + '\')" style="font-size:.62rem;color:#1f3a2e;text-decoration:underline;margin-right:8px">editar</a>'
      +   '<a href="javascript:void(0)" onclick="gastosExtraQuitar(\'' + g.id + '\')" style="font-size:.62rem;color:#b13a2c;text-decoration:underline">borrar</a>'
      + '</div>'
      + '<input type="text" id="impGastoExtra_' + g.id + '" class="imp-colon-input" placeholder="Importe $ este mes" style="max-width:140px;flex-shrink:0">'
      + '</div>';
  }).join('');
}

var _gastosExtraEditId = null;

function gastosExtraAbrirFormNuevo() {
  _gastosExtraEditId = null;
  document.getElementById('gexForm_concepto').value = '';
  gastosExtraRenderChecksSocios([]);
  document.getElementById('impGastosExtraForm').style.display = 'block';
}

function gastosExtraAbrirFormEditar(id) {
  var g = GASTOS_EXTRA_DEFAULT.filter(function(x){ return x.id === id; })[0];
  if (!g) return;
  _gastosExtraEditId = id;
  document.getElementById('gexForm_concepto').value = g.concepto;
  gastosExtraRenderChecksSocios(g.socios || []);
  document.getElementById('impGastosExtraForm').style.display = 'block';
}

function gastosExtraCerrarForm() {
  document.getElementById('impGastosExtraForm').style.display = 'none';
  _gastosExtraEditId = null;
}

function gastosExtraRenderChecksSocios(marcados) {
  var wrap = document.getElementById('gexForm_socios');
  wrap.innerHTML = SOCIOS_IMP.map(function(k) {
    var checked = marcados.indexOf(k) !== -1;
    return '<label style="display:inline-flex;align-items:center;gap:4px;background:rgba(32,36,31,.05);border:1px solid rgba(32,36,31,.15);border-radius:6px;padding:4px 8px;font-size:.72rem;cursor:pointer">'
      + '<input type="checkbox" value="' + k + '"' + (checked ? ' checked' : '') + '> ' + k
      + '</label>';
  }).join('');
}

function gastosExtraGuardarForm() {
  var concepto = document.getElementById('gexForm_concepto').value.trim();
  if (!concepto) { alert('Ponele un concepto a este gasto.'); return; }
  var socios = [];
  document.querySelectorAll('#gexForm_socios input[type=checkbox]:checked').forEach(function(chk) { socios.push(chk.value); });
  if (!socios.length) { alert('Elegí a qué profesional(es) le corresponde.'); return; }

  if (_gastosExtraEditId) {
    var g = GASTOS_EXTRA_DEFAULT.filter(function(x){ return x.id === _gastosExtraEditId; })[0];
    if (g) { g.concepto = concepto; g.socios = socios; }
  } else {
    var id = 'gex-' + Date.now();
    GASTOS_EXTRA_DEFAULT.push({ id: id, concepto: concepto, socios: socios });
  }
  gastosExtraDefaultGuardarTodo();
  gastosExtraRenderLista();
  gastosExtraCerrarForm();
}

function gastosExtraQuitar(id) {
  var g = GASTOS_EXTRA_DEFAULT.filter(function(x){ return x.id === id; })[0];
  if (!g) return;
  if (!confirm('¿Borrar "' + g.concepto + '" de la lista de gastos? (no afecta meses ya cargados al Sheet)')) return;
  GASTOS_EXTRA_DEFAULT = GASTOS_EXTRA_DEFAULT.filter(function(x){ return x.id !== id; });
  gastosExtraDefaultGuardarTodo();
  gastosExtraRenderLista();
}

// ══════ GASTO DE EQUIPOS (Storz) — historial Gasto vs. Recuperado ══════
// Pedido de Marcelo, 24/09/2026: hoy el gasto (Storz compra + torre, ver
// GASTOS_EXTRA_DEFAULT) y lo recuperado en honorarios (GAS.EQUIPO, ver
// billingDesdeRegistros) se calculan cada mes al importar, pero no quedan
// guardados en ningún lado — se usan una vez para el reparto y se pierden.
// Este historial guarda ambos montos por período (persistente, como
// TRANSF_FAM) para poder ver mes a mes cuánto se gastó en equipamiento de
// Deganutti/Trivellini/Corelich contra cuánto se recuperó vía honorarios.
// Se completa solo al correr el import (ver el final de
// procesarArchivosImport), pero también se puede cargar/corregir un mes a
// mano desde el acordeón "Gasto de Equipos" (por si falta un mes viejo).
var GASTO_EQUIPO_HIST = {};
function gastoEquipoCargar() {
  try {
    var raw = localStorage.getItem('ceot_gasto_equipo_hist');
    GASTO_EQUIPO_HIST = raw ? (JSON.parse(raw) || {}) : {};
  } catch (e) { GASTO_EQUIPO_HIST = {}; }
  syncPull('ceot_gasto_equipo_hist', function() {
    gastoEquipoCargar();
    var el = document.getElementById('gastoEquipoBody');
    if (el) el.innerHTML = gastoEquipoSectionHtml();
  });
}
function gastoEquipoGuardarTodo() {
  localStorage.setItem('ceot_gasto_equipo_hist', JSON.stringify(GASTO_EQUIPO_HIST));
  syncPush('ceot_gasto_equipo_hist');
}
// datos: { gasto, gastoDetalle:[{concepto,importe}], recuperadoOsde, recuperadoDif, recuperadoArt }
function gastoEquipoGuardarMes(periodo, datos) {
  if (!periodo) return;
  GASTO_EQUIPO_HIST[periodo] = {
    gasto: datos.gasto || 0,
    gastoDetalle: datos.gastoDetalle || [],
    recuperadoOsde: datos.recuperadoOsde || 0,
    recuperadoDif: datos.recuperadoDif || 0,
    // Gastos de equipo de ART (neto), parte que va a los dueños — desde 01/12/2026.
    recuperadoArt: datos.recuperadoArt || 0
  };
  gastoEquipoGuardarTodo();
}

function gastoEquipoSectionHtml() {
  var periodos = Object.keys(GASTO_EQUIPO_HIST).sort(function(a, b) {
    return MESES_IMP_ORD.indexOf(a) - MESES_IMP_ORD.indexOf(b);
  });
  var filas = '', totGasto = 0, totRecup = 0;
  periodos.forEach(function(p) {
    var e = GASTO_EQUIPO_HIST[p];
    var recup = (e.recuperadoOsde || 0) + (e.recuperadoDif || 0) + (e.recuperadoArt || 0);
    var dif = recup - (e.gasto || 0);
    totGasto += (e.gasto || 0); totRecup += recup;
    var pEsc = p.replace(/'/g, "\\'");
    filas += '<tr>'
      + '<td style="text-transform:capitalize">' + p + '</td>'
      + '<td class="ipt-num">' + fmtImp(e.gasto || 0) + '</td>'
      + '<td class="ipt-num">' + fmtImp(recup) + '</td>'
      + '<td class="ipt-num" style="font-weight:700;' + (dif < 0 ? 'color:#b13a2c' : 'color:#16a34a') + '">' + fmtImp(dif) + '</td>'
      + '<td><a href="javascript:void(0)" onclick="gastoEquipoAbrirForm(\'' + pEsc + '\')" style="font-size:.68rem;color:#1f3a2e;text-decoration:underline">editar</a></td>'
      + '</tr>';
  });
  var difTotal = totRecup - totGasto;

  // Acumulado — pedido de Marcelo, 24/09/2026: quería el total acumulado
  // adelante, como número principal, no solo perdido al pie de la tabla
  // mes a mes (que queda como detalle/auditoría abajo).
  var acumHtml = '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px">'
    + '<div style="flex:1;min-width:120px;padding:8px 10px;background:rgba(32,36,31,.05);border-radius:8px">'
    +   '<div style="font-size:.62rem;color:rgba(32,36,31,.5);text-transform:uppercase;letter-spacing:.03em">Gasto acumulado</div>'
    +   '<div style="font-size:1.05rem;font-weight:800">' + fmtImp(totGasto) + '</div></div>'
    + '<div style="flex:1;min-width:120px;padding:8px 10px;background:rgba(32,36,31,.05);border-radius:8px">'
    +   '<div style="font-size:.62rem;color:rgba(32,36,31,.5);text-transform:uppercase;letter-spacing:.03em">Recuperado acumulado</div>'
    +   '<div style="font-size:1.05rem;font-weight:800">' + fmtImp(totRecup) + '</div></div>'
    + '<div style="flex:1;min-width:120px;padding:8px 10px;background:' + (difTotal < 0 ? 'rgba(177,58,44,.1)' : 'rgba(22,163,74,.1)') + ';border-radius:8px">'
    +   '<div style="font-size:.62rem;color:rgba(32,36,31,.5);text-transform:uppercase;letter-spacing:.03em">Diferencia acumulada</div>'
    +   '<div style="font-size:1.05rem;font-weight:800;' + (difTotal < 0 ? 'color:#b13a2c' : 'color:#16a34a') + '">' + fmtImp(difTotal) + '</div></div>'
    + '</div>';

  var tablaHtml = periodos.length
    ? '<details style="margin-top:2px"><summary style="cursor:pointer;font-size:.68rem;color:rgba(32,36,31,.55);margin-bottom:6px">Ver detalle mes a mes</summary>'
      + '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>'
      + '<th style="text-align:left">Período</th><th>Gasto</th><th>Recuperado</th><th>Diferencia</th><th></th>'
      + '</tr></thead><tbody>' + filas + '</tbody></table></div></details>'
    : '<div style="font-size:.72rem;color:rgba(32,36,31,.45);font-style:italic;padding:6px 0">Todavía no hay ningún mes registrado — se completa solo al correr el import, o cargalo a mano abajo.</div>';

  var mesOpts = MESES_IMP_ORD.map(function(m) {
    return '<option value="' + m + '">' + periodoNombre(m) + '</option>';
  }).join('');

  return '<div style="font-size:.65rem;color:rgba(32,36,31,.5);margin-bottom:8px">'
    + 'Gasto = Storz compra + torre laparoscópica (ver "Otros gastos del mes" del importador). Recuperado = honorarios facturados '
    + 'como GAS.EQUIPO ese mes, menos DEB. GASTOS, + gastos de equipo de ART (neto). Ambos son de ' + GASEQ_SOCIOS_CEOT.join(' / ') + '.</div>'
    + '<div style="margin:-4px 0 8px"><a href="javascript:void(0)" onclick="renderGastoEquipoAnual()" style="font-size:.7rem;color:#1f3a2e;font-weight:700;text-decoration:underline">Ver informe anual por profesional (cuánto entra, a dónde va y control de artroscopías) →</a></div>'
    + acumHtml
    + tablaHtml
    + '<div id="gastoEquipoForm" style="display:none;margin-top:10px;padding:8px;border:1px dashed rgba(32,36,31,.3);border-radius:6px">'
    +   '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">'
    +     '<select id="geFormMes" class="imp-select" style="width:auto">' + mesOpts + '</select>'
    +     '<input type="text" inputmode="decimal" id="geFormGasto" placeholder="Gasto $" style="width:110px;font-size:.75rem;padding:5px 7px;border:1px solid rgba(32,36,31,.2);border-radius:4px">'
    +     '<input type="text" inputmode="decimal" id="geFormRecuperado" placeholder="Recuperado $" style="width:120px;font-size:.75rem;padding:5px 7px;border:1px solid rgba(32,36,31,.2);border-radius:4px">'
    +     '<button type="button" onclick="gastoEquipoGuardarForm()" style="font-size:.7rem;padding:5px 10px;border:none;border-radius:4px;background:#1f3a2e;color:#fff;cursor:pointer">Guardar</button>'
    +     '<button type="button" onclick="gastoEquipoCerrarForm()" style="font-size:.7rem;padding:5px 10px;border:1px solid rgba(32,36,31,.25);border-radius:4px;background:none;cursor:pointer">Cancelar</button>'
    +   '</div>'
    + '</div>'
    + '<button type="button" onclick="gastoEquipoAbrirForm()" style="margin-top:8px;font-size:.68rem;padding:4px 10px;border:1px dashed rgba(32,36,31,.3);background:none;border-radius:5px;cursor:pointer;color:rgba(32,36,31,.55)">+ cargar/corregir un mes a mano</button>';
}

function gastoEquipoAbrirForm(periodo) {
  document.getElementById('gastoEquipoForm').style.display = 'block';
  var e = periodo ? GASTO_EQUIPO_HIST[periodo] : null;
  document.getElementById('geFormMes').value = periodo || periodoDeFecha(new Date());
  document.getElementById('geFormGasto').value = e ? e.gasto : '';
  document.getElementById('geFormRecuperado').value = e ? ((e.recuperadoOsde || 0) + (e.recuperadoDif || 0) + (e.recuperadoArt || 0)) : '';
}
function gastoEquipoCerrarForm() {
  document.getElementById('gastoEquipoForm').style.display = 'none';
}
function gastoEquipoGuardarForm() {
  var periodo = document.getElementById('geFormMes').value;
  var gasto = parsearMontoImp(document.getElementById('geFormGasto').value) || 0;
  var recuperado = parsearMontoImp(document.getElementById('geFormRecuperado').value) || 0;
  // Carga manual: el detalle/desglose OSDE-Diferidos no aplica, todo va a
  // "recuperadoDif" (columna Recuperado suma igual los dos campos).
  gastoEquipoGuardarMes(periodo, { gasto: gasto, gastoDetalle: [], recuperadoOsde: 0, recuperadoDif: recuperado });
  gastoEquipoCerrarForm();
  var el = document.getElementById('gastoEquipoBody');
  if (el) el.innerHTML = gastoEquipoSectionHtml();
}

// ══════ CHEQUES DEL IMPORT — historial por período ══════
// Pedido de Marcelo, 02/10/2026: al reprocesar un archivo ya importado (para
// corregir/agregar algo, ej. un gasto extra nuevo) los campos de Cheque OSDE
// y Cheques Colón 1-5 (con fecha) se vaciaban porque nunca quedaban guardados
// en ningún lado — había que retipear todo de memoria. Ahora, cada vez que se
// calcula la distribución final (calcularDistribucionFinal), se guarda un
// snapshot de esos campos por período (mismo mecanismo que GASTOS_EXTRA_DEFAULT:
// localStorage + syncPull/syncPush); al reprocesar ese mismo período, se
// restauran solos — corregís lo que haga falta y volvés a calcular.
var IMP_CHEQUES_HIST = {};
function impChequesHistCargar() {
  try {
    var raw = localStorage.getItem('ceot_imp_cheques_hist');
    if (raw) IMP_CHEQUES_HIST = JSON.parse(raw) || {};
  } catch (e) {}
  syncPull('ceot_imp_cheques_hist', function() { impChequesHistCargar(); });
}
function impChequesHistGuardarTodo() {
  localStorage.setItem('ceot_imp_cheques_hist', JSON.stringify(IMP_CHEQUES_HIST));
  syncPush('ceot_imp_cheques_hist');
}
function impChequesGuardarPeriodo(periodoKey) {
  if (!periodoKey) return;
  var colon = [];
  for (var i = 1; i <= 5; i++) {
    var montoEl = document.getElementById('impChqColon' + i);
    var fechaEl = document.getElementById('impFechaColon' + i);
    colon.push({ monto: montoEl ? montoEl.value : '', fecha: fechaEl ? fechaEl.value : '' });
  }
  var osdeEl = document.getElementById('impChqOSDE');
  IMP_CHEQUES_HIST[periodoKey] = { chqOSDE: osdeEl ? osdeEl.value : '', colon: colon };
  impChequesHistGuardarTodo();
}
// Restaura solo campos vacíos — no pisa algo que ya se haya retipeado distinto
// en la misma sesión (ej. corrigiendo un importe antes de volver a calcular).
function impChequesRestaurarPeriodo(periodoKey) {
  var e = periodoKey && IMP_CHEQUES_HIST[periodoKey];
  if (!e) return false;
  var osdeEl = document.getElementById('impChqOSDE');
  if (osdeEl && !osdeEl.value) osdeEl.value = e.chqOSDE || '';
  (e.colon || []).forEach(function(c, idx) {
    var montoEl = document.getElementById('impChqColon' + (idx + 1));
    var fechaEl = document.getElementById('impFechaColon' + (idx + 1));
    if (montoEl && !montoEl.value && c.monto) montoEl.value = c.monto;
    if (fechaEl && !fechaEl.value && c.fecha) fechaEl.value = c.fecha;
  });
  return true;
}

// Los cheques Colón se depositan ~2 meses después del mes facturado (CEOT.xlsx).
// Sugiere automáticamente ese mes en el selector propio de Cheques Colón cada vez
// que cambia "Mes a importar" — evita escribir con fechas de depósito reales
// (ej. septiembre) en la pestaña del mes facturado (julio), que no tiene esas
// columnas y termina escribiendo 0 celdas en silencio.
const MESES_IMP_ORD = PERIODOS_TODOS;   // incluye ene–dic 2027 (ids "enero2027" …)
// ── Mes CM: elegirlo solo y decir en palabras qué se está cargando ──
// El CEM se guarda indexado por el mes en que el Centro Médico ACREDITA la
// plata, no por el mes de la liquidación: lo que se carga a fin de octubre es
// la liquidación de octubre, que se deposita la 1ra semana de noviembre y por
// eso va en "noviembre". Antes el selector arrancaba siempre en un mes fijo y
// solo decía el mes de acreditación, así que no se veía cuál de los dos era.
// Ahora se posiciona por la fecha de hoy y el aviso nombra los dos meses.
var CM_MES_PREV = {
  mayo:"Abril", junio:"Mayo", julio:"Junio", agosto:"Julio",
  septiembre:"Agosto", octubre:"Septiembre", noviembre:"Octubre", diciembre:"Noviembre",
  enero2027:"Diciembre", febrero2027:"Enero", marzo2027:"Febrero",
  abril2027:"Marzo", mayo2027:"Abril", junio2027:"Mayo",
  julio2027:"Junio", agosto2027:"Julio", septiembre2027:"Agosto", octubre2027:"Septiembre", noviembre2027:"Octubre", diciembre2027:"Noviembre"
};

// Mes de acreditación que corresponde a lo que se carga hoy: pasada la mitad
// del mes ya se está cargando la liquidación del mes en curso (se acredita el
// que viene); antes del 15 todavía se carga la del mes anterior.
function cmMesAcreditacionHoy() {
  var hoy = new Date();
  if (hoy.getDate() >= 15) hoy = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1);
  return periodoDeFecha(hoy);
}

function cmAvisoActualizar() {
  var sel = document.getElementById('impMesCM');
  var el  = document.getElementById('impCMAviso');
  if (!sel || !el) return;
  var acred = sel.value;
  var prev  = CM_MES_PREV[acred];
  var cap   = periodoNombre(acred);
  if (!prev) { el.textContent = ''; return; }
  el.innerHTML = 'Estás cargando la <b>liquidación de ' + prev + '</b>. '
    + 'El Centro Médico la acredita en <b>' + cap + '</b>, así que va a figurar '
    + 'en el período ' + cap + ' de los portales.';
}

function cmMesAutoSeleccionar() {
  var sel = document.getElementById('impMesCM');
  if (!sel) return;
  var mes = cmMesAcreditacionHoy();
  if (sel.querySelector('option[value="' + mes + '"]')) sel.value = mes;
  cmAvisoActualizar();
}

function actualizarMesColonAuto() {
  var mesSel = document.getElementById('impMes').value;
  var idx = MESES_IMP_ORD.indexOf(mesSel);
  if (idx !== -1) {
    var mesColon = MESES_IMP_ORD[idx + 2];   // se deposita ~2 meses después (puede cruzar a 2027)
    var sel = document.getElementById('impMesColon');
    if (mesColon && sel && sel.querySelector('option[value="' + mesColon + '"]')) sel.value = mesColon;
  }
  impMesAvisoActualizar();
}

// ── Mes a importar: se elige solo ──
// Antes arrancaba siempre en "Julio 26" (fijo en el HTML) y, como el Diferidos
// se grababa apenas se subía el archivo, era fácil grabarlo en la pestaña
// equivocada. Ahora: al abrir, el último mes importado (o el anterior a hoy);
// al subir el archivo, el mes de facturación que trae (F.PERIO), siempre que
// no se haya elegido otro a mano.
function impMesPreseleccionar() {
  var sel = document.getElementById('impMes');
  if (!sel) return;
  var mes = null;
  try { mes = localStorage.getItem(IMP_ULTIMO_MES_KEY); } catch (e) {}
  if (!mes || !sel.querySelector('option[value="' + mes + '"]')) {
    var h = new Date();
    mes = periodoDeFecha(new Date(h.getFullYear(), h.getMonth() - 1, 1));
  }
  if (sel.querySelector('option[value="' + mes + '"]')) sel.value = mes;
}

// F.PERIO = mes facturado, P.PERIO = mes en que Colón lo acredita (~2 meses
// después). Se toma el F.PERIO más frecuente (los débitos traen períodos
// viejos sueltos) y se confirma que el P.PERIO más frecuente quede 1 a 3
// meses después; si no cierra, no se cambia nada solo, solo se avisa.
function impDetectarMesArchivo(registros) {
  var cF = {}, cP = {};
  registros.forEach(function(r) {
    if (/^\d{6}$/.test(r.fPerio)) cF[r.fPerio] = (cF[r.fPerio] || 0) + 1;
    if (/^\d{6}$/.test(r.pPerio)) cP[r.pPerio] = (cP[r.pPerio] || 0) + 1;
  });
  var top = function(o) { return Object.keys(o).sort(function(a, b) { return o[b] - o[a]; })[0]; };
  var f = top(cF), p = top(cP);
  if (!f) return null;
  var id = periodoIdDe(parseInt(f.slice(0, 4), 10), parseInt(f.slice(4, 6), 10) - 1);
  if (!id) return null;
  var consistente = true;
  if (p) {
    var mesesF = parseInt(f.slice(0, 4), 10) * 12 + parseInt(f.slice(4, 6), 10);
    var mesesP = parseInt(p.slice(0, 4), 10) * 12 + parseInt(p.slice(4, 6), 10);
    consistente = mesesP - mesesF >= 1 && mesesP - mesesF <= 3;
  }
  return { id: id, consistente: consistente, fRaw: f, pRaw: p };
}

function impMesCambioManual() {
  impMesManual = true;
  actualizarMesColonAuto();
  // Nada se grabó todavía: se reprocesa con el mes nuevo (licencias, períodos
  // de Débitos/REDSOM/Fondo y la restauración de cheques dependen del mes).
  if (document.getElementById('fileCEOT').files.length) procesarArchivosImport();
}

function impMesAvisoActualizar() {
  var el = document.getElementById('impMesAviso');
  if (!el) return;
  var mes = document.getElementById('impMes').value;
  var mesColon = document.getElementById('impMesColon').value;
  var html = 'Diferidos y OSDE van a la pestaña <b>' + periodoNombre(mes) + '</b>; los cheques Colón, a <b>'
    + periodoNombre(mesColon) + '</b>.';
  var d = impMesDetectado;
  if (d) {
    var fTxt = d.fRaw.slice(4, 6) + '/' + d.fRaw.slice(0, 4);
    if (d.id === mes) {
      html += ' <span style="color:#16a34a">✓ Coincide con el archivo (facturación ' + fTxt + ').</span>';
    } else {
      html += '<br><span style="color:#b13a2c;font-weight:700">⚠ El archivo parece ser de ' + periodoNombre(d.id)
        + ' (facturación ' + fTxt + (d.consistente ? '' : ', con acreditaciones raras') + ') y está elegido '
        + periodoNombre(mes) + '. Revisá el mes antes de cargar.</span>';
    }
  }
  el.innerHTML = html;
}

function cerrarImportModal() {
  document.getElementById('importModal').style.display = 'none';
  document.body.style.overflow = '';
}

function normDocImp(nombre) {
  var up = String(nombre).toUpperCase().trim();
  var coma = up.indexOf(',');
  var ap = coma !== -1 ? up.substring(0, coma).trim() : up.split(/\s+/)[0];
  var MAPA = {
    'DE LA COLINA':'DE LA COLINA','BRUNI':'BRUNI','CORELICH':'CORELICH',
    'DEGANUTTI':'DEGANUTTI','LABAYEN':'LABAYEN','LEON':'LEON',
    'MAZZOLA':'MAZZOLA','PERLASCO':'PERLASCO','SOULE':'SOULE','TRIVELLINI':'TRIVELLINI',
    'GARMENDIA':'GARMENDIA'
  };
  if (MAPA[ap]) return MAPA[ap];
  for (var k in MAPA) {
    if (ap.indexOf(k) !== -1 || k.indexOf(ap) !== -1) return MAPA[k];
  }
  return null;
}

function fmtImp(n) {
  return '$ ' + Math.round(n).toLocaleString('es-AR');
}

function parsearMontoImp(str) {
  if (!str) return 0;
  var s = String(str).replace(/\$\s*/g,'').replace(/\./g,'').replace(',','.').trim();
  return parseFloat(s) || 0;
}

// ── CEOT (crudo ART .xlsx, o .txt de Colón "Liquidación a Profesionales") ──
// Las dos fuentes son el MISMO reporte de la ART: el .xlsx trae columnas
// separadas, el .txt es la versión impresa de ancho fijo (offsets verificados
// contra el reporte real). `leerRegistrosCeot` normaliza cualquiera de las dos
// a la misma forma de "registro" — así el cálculo de OSDE/Diferidos y la
// extracción de Débitos corren con un solo código, sin importar el formato.
async function leerRegistrosCeot(file) {
  if (/\.txt$/i.test(file.name)) {
    var texto = await leerTextoArchivo(file);
    return registrosDesdeTXT(texto);
  }
  var rows = await leerXLSX(file, { csvTexto: true });
  return registrosDesdeXLSXCrudo(rows);
}

var reDatoTXTCeot    = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)/;                    // TMOV CUEN S NRO-F.MOV
var reImporteTXTCeot = /(-?[\d.]+,\d{2})\s+[A-Z-]\s+[A-Z]\s+(\d{6})\s+(\d{6})/; // IMPORTE .. F.PERIO P.PERIO

function registroDesdeLineaTXTCeot(l) {
  var md = reDatoTXTCeot.exec(l);
  if (!md) return null;
  var mi = reImporteTXTCeot.exec(l);
  if (!mi) return null;
  var importe = parseFloat(mi[1].replace(/\./g, '').replace(',', '.'));
  if (!importe) return null;
  var practicaRaw = l.length >= 134 ? l.slice(83, 134).trim() : '';
  var profRaw     = l.length >= 185 ? l.slice(138, 185).trim() : '';
  var pacRaw      = l.length >= 246 ? l.slice(185, 246).trim() : '';
  var pacM        = pacRaw.match(/^(\d+)\s+(.*)$/);
  return {
    tmov: md[1], factura: md[3] + '-' + md[4],       // talón-nro (el nro solo no es único)
    fPerio: mi[2], pPerio: mi[3],
    nprest: l.length >= 74  ? l.slice(67, 74).trim()  : '',
    os:     l.length >= 83  ? l.slice(74, 83).trim()  : '',
    practicaCod: (practicaRaw.match(/^\d+/) || [''])[0],
    practicaDesc: practicaRaw.replace(/^\d+\s*/, '').trim(),
    rol: l.length >= 138 ? l.slice(134, 138).trim() : '',
    profNombre: profRaw.replace(/^\d+\s*/, '').trim(),
    pacienteDni: pacM ? pacM[1] : '', pacienteNombre: pacM ? pacM[2].trim() : pacRaw,
    obs: l.length >= 246 ? l.slice(246).trim().toUpperCase() : '',
    importe: importe
  };
}

function registrosDesdeTXT(text) {
  var out = [];
  String(text || '').split(/\r?\n/).forEach(function(l) {
    var reg = registroDesdeLineaTXTCeot(l);
    if (reg) out.push(reg);
  });
  return out;
}

// XLSX crudo ART: mismas columnas que el .txt, pero separadas y con headers —
// se detectan por NOMBRE (no posición fija), robusto a que la ART reordene columnas.
function registrosDesdeXLSXCrudo(rows) {
  if (!rows.length) throw new Error('Archivo vacío.');
  var headers = rows[0].map(function(h){ return String(h || '').replace(/\s+/g,'').toUpperCase(); });
  var idxOf = function(needle) {
    for (var i = 0; i < headers.length; i++) if (headers[i] && headers[i].indexOf(needle) !== -1) return i;
    return -1;
  };
  var iImp = idxOf('IMPORTE'), iInst = idxOf('INST.'), iProfNom = idxOf('.Q.REALIZA'), iObs = idxOf('OBSERVACIONES');
  if (iImp === -1 || iInst === -1 || iProfNom === -1 || iObs === -1) {
    throw new Error('No reconozco las columnas de este archivo (falta IMPORTE, INST., PROF/.Q.REALIZA u OBSERVACIONES). ¿Es el formato crudo de la ART?');
  }
  var iTmov = idxOf('TMOV'), iFactura = idxOf('NROF.MOV'), iFPerio = idxOf('F.PERIO'), iPPerio = idxOf('P.PERIO'),
      iNprest = idxOf('NPREST'), iPracti = idxOf('PRACTI'), iCA = idxOf('CA'), iRol = idxOf('ROL'),
      iPac = idxOf('PACIENTE'), iPacNom = idxOf('NOMBREYAPELLIDO');

  var out = [];
  for (var r = 1; r < rows.length; r++) {
    var row = rows[r];
    if (!row || !row.length) continue;
    var imp = typeof row[iImp] === 'number' ? row[iImp] : parsearMontoImp(row[iImp]);
    if (!imp) continue;
    var facturaRaw = iFactura !== -1 ? String(row[iFactura] || '').trim().split(/\s+/) : [];
    out.push({
      tmov: iTmov !== -1 ? String(row[iTmov] || '').trim() : '',
      factura: facturaRaw.length === 2 ? facturaRaw.join('-') : '',
      fPerio: iFPerio !== -1 ? String(row[iFPerio] || '').trim() : '',
      pPerio: iPPerio !== -1 ? String(row[iPPerio] || '').trim() : '',
      nprest: iNprest !== -1 ? String(row[iNprest] || '').trim() : '',
      os: String(row[iInst] || '').trim(),
      practicaCod: iPracti !== -1 ? String(row[iPracti] || '').trim() : '',
      practicaDesc: iCA !== -1 ? String(row[iCA] || '').trim() : '',
      rol: iRol !== -1 ? String(row[iRol] || '').trim() : '',
      profNombre: String(row[iProfNom] || '').trim(),
      pacienteDni: iPac !== -1 ? String(row[iPac] || '').trim() : '',
      pacienteNombre: iPacNom !== -1 ? String(row[iPacNom] || '').trim() : '',
      obs: String(row[iObs] || '').trim().toUpperCase(),
      importe: imp
    });
  }
  return out;
}

// ── OSDE/Diferidos por profesional, a partir de "registros" (xlsx o txt, mismo código) ──
// GAS.EQUIPO cargado a alguien fuera de Trivellini/Corelich/Deganutti se reparte
// en 3 partes iguales entre esos 3.
var GASEQ_SOCIOS_CEOT = ['TRIVELLINI', 'CORELICH', 'DEGANUTTI'];

// Ayudantía cruzada: si el AY2 de una práctica es uno de estos 4 y el ESP **o
// AY1** de esa MISMA práctica (misma factura + paciente — NPREST es el código
// de la prestación, no un ID único de la cirugía, así que 2 pacientes
// distintos con la misma práctica en la misma facturación podrían
// compartirlo) es del "equipo" contrario, ese importe no se le paga al AY2 —
// queda acreditado al fondo de CEOT en vez de a su propia cuenta. Si el
// responsable (ESP o AY1) es del mismo equipo que el AY2 (ej. BRUNI/DE LA
// COLINA), o ninguno de los 2 roles es de los 4, el importe sigue normal.
// Confirmado por Marcelo (20/11/2026): el AY1 SÍ cuenta para el cruce (ej. AY2
// BRUNI con AY1 GARMENDIA → fondo), pero lo que cobra el propio AY1 es suyo,
// nunca va al fondo — solo se desvía el importe del AY2.
// Regla fija (pedido de Marcelo, 30/11/2026): "cada vez que salga como AY2
// De la Colina es para el fondo CEOT" — en cualquier período, sin importar
// ESP/AY1 y sin cargar licencia. Lo que cobra como ESP/AY1 sigue siendo suyo.
var AYUD_AY2_SIEMPRE_FONDO = ['DE LA COLINA'];
var AYUD_CRUZADA_A = ['BRUNI', 'DE LA COLINA'];
var AYUD_CRUZADA_B = ['GARMENDIA', 'PERLASCO'];

// factura + DNI (o nombre si no hay DNI) del paciente — misma práctica que se
// usa para emparejar AY2 contra ESP/AY1, evita depender de NPREST.
function ayudPacienteKey(reg) {
  var dni = String(reg.pacienteDni || '').trim();
  if (dni) return reg.factura + '|dni:' + dni;
  return reg.factura + '|nom:' + String(reg.pacienteNombre || '').trim().toUpperCase();
}

function billingDesdeRegistros(registros, opts) {
  var osdeBill = {}, difBill = {};
  SOCIOS_IMP.forEach(function(k){ osdeBill[k] = 0; difBill[k] = 0; });
  var gasEqAjenoOsde = 0, gasEqAjenoDif = 0, gasEqAjenoPorProf = {};
  // opts.fondoGasEq: el GAS.EQUIPO de los no dueños va al Fondo de gastos
  // laparoscópicos en vez de repartirse en tercios (ver fondo-laparoscopico.js).
  var fondoGasEq = !!(opts && opts.fondoGasEq);
  // GAS.EQUIPO que ya viene tageado a uno de los 3 (no se redistribuye, se
  // suma normal a su facturación) — se separa acá SOLO para el reporte de
  // Gasto vs. Recuperado por equipos (ver gastoEquipoSectionHtml), no cambia
  // en nada el cálculo de osdeBill/difBill de abajo.
  var gasEqPropioOsde = 0, gasEqPropioDif = 0;
  var ceotAyudantiaOsde = 0, ceotAyudantiaDif = 0, ceotAyudantiaDetalle = [];
  var ceotAyudantiaSinEspDetalle = [];

  // Mapa factura|paciente → apellidos normalizados de ESP y AY1 de esa
  // práctica (puede haber más de uno), para cruzarlos contra cada AY2 del
  // mismo paciente/factura sin importar cuál de los 2 roles ocupe el rival.
  var responsablesPorPractica = {};
  registros.forEach(function(reg) {
    var rolReg = String(reg.rol || '').trim().toUpperCase();
    if (rolReg !== 'ESP' && rolReg !== 'AY1') return;
    if (!reg.factura || (!reg.pacienteDni && !reg.pacienteNombre)) return;
    var respKey = normDocImp(reg.profNombre);
    if (!respKey) return;
    var pk = ayudPacienteKey(reg);
    if (!responsablesPorPractica[pk]) responsablesPorPractica[pk] = [];
    if (responsablesPorPractica[pk].indexOf(respKey) === -1) responsablesPorPractica[pk].push(respKey);
  });

  registros.forEach(function(reg) {
    var imp = reg.importe;
    if (!imp) return;
    var inst = reg.os.toUpperCase();
    var obs  = reg.obs;
    var key  = normDocImp(reg.profNombre);
    if (!key) return;
    // Todo débito resta: DEB. HONORARIOS y también DEB. GASTOS (débito de gastos
    // de equipo). Los dos vienen con importe positivo en el archivo; antes solo
    // se restaba DEB. HONORARIOS y los DEB. GASTOS se SUMABAN a la facturación
    // (corregido 01/12/2026).
    var sgn  = obs.indexOf('DEB') !== -1 ? -1 : 1;

    var esAy2 = String(reg.rol || '').trim().toUpperCase() === 'AY2';
    var ay2Fijo = esAy2 && AYUD_AY2_SIEMPRE_FONDO.indexOf(key) !== -1;
    if (ay2Fijo) {
      if (inst === 'OSDE') ceotAyudantiaOsde += imp * sgn;
      else                 ceotAyudantiaDif  += imp * sgn;
      ceotAyudantiaDetalle.push({ esp: '', ay2: key, fijo: ay2Fijo, importe: imp * sgn, os: inst, factura: reg.factura, paciente: reg.pacienteNombre || reg.pacienteDni || '' });
      return;
    }
    if (esAy2 && (AYUD_CRUZADA_A.indexOf(key) !== -1 || AYUD_CRUZADA_B.indexOf(key) !== -1)) {
      var responsables = (reg.factura && (reg.pacienteDni || reg.pacienteNombre)) ? (responsablesPorPractica[ayudPacienteKey(reg)] || []) : [];
      var rivalEncontrado = null;
      var esCruce = responsables.some(function(r) {
        var cruce = (AYUD_CRUZADA_A.indexOf(key) !== -1 && AYUD_CRUZADA_B.indexOf(r) !== -1) ||
                    (AYUD_CRUZADA_B.indexOf(key) !== -1 && AYUD_CRUZADA_A.indexOf(r) !== -1);
        if (cruce) rivalEncontrado = r;
        return cruce;
      });
      if (esCruce) {
        if (inst === 'OSDE') ceotAyudantiaOsde += imp * sgn;
        else                 ceotAyudantiaDif  += imp * sgn;
        ceotAyudantiaDetalle.push({ esp: rivalEncontrado, ay2: key, importe: imp * sgn, os: inst, factura: reg.factura, paciente: reg.pacienteNombre || reg.pacienteDni || '' });
        return;
      }
      // No se encontró ESP ni AY1 para esta práctica en el archivo (puede
      // facturarse en otra factura/período) — no se puede confirmar si es
      // cruce o no, así que se paga normal (no se asume nada), pero se avisa
      // para revisar a mano.
      if (!responsables.length) {
        ceotAyudantiaSinEspDetalle.push({ ay2: key, importe: imp * sgn, os: inst, factura: reg.factura, paciente: reg.pacienteNombre || reg.pacienteDni || '' });
      }
    }

    // DEB. GASTOS se trata igual que GAS. EQUIPO (resta de lo mismo): si es de
    // alguien fuera de los 3 dueños, el débito también se reparte en tercios.
    var obsSinEsp = obs.replace(/\s+/g, '');
    var esGasEquipo = obsSinEsp.indexOf('GAS.EQUIPO') !== -1 || obsSinEsp.indexOf('DEB.GAS') !== -1;
    var esGasEquipoAjeno = esGasEquipo && GASEQ_SOCIOS_CEOT.indexOf(key) === -1;
    if (esGasEquipoAjeno) {
      if (inst === 'OSDE') gasEqAjenoOsde += imp * sgn;
      else                 gasEqAjenoDif  += imp * sgn;
      gasEqAjenoPorProf[key] = (gasEqAjenoPorProf[key] || 0) + imp * sgn;
      return;
    }
    if (esGasEquipo) {
      if (inst === 'OSDE') gasEqPropioOsde += imp * sgn;
      else                 gasEqPropioDif  += imp * sgn;
    }
    if (inst === 'OSDE') osdeBill[key] += imp * sgn;
    else                 difBill[key]  += imp * sgn;
  });
  if ((gasEqAjenoOsde || gasEqAjenoDif) && !fondoGasEq) {
    GASEQ_SOCIOS_CEOT.forEach(function(k) {
      osdeBill[k] += gasEqAjenoOsde / 3;
      difBill[k]  += gasEqAjenoDif  / 3;
    });
  }
  return { osdeBill: osdeBill, difBill: difBill, gasEqAjenoOsde: gasEqAjenoOsde, gasEqAjenoDif: gasEqAjenoDif,
           gasEqAjenoPorProf: gasEqAjenoPorProf, fondoGasEq: fondoGasEq,
           gasEqPropioOsde: gasEqPropioOsde, gasEqPropioDif: gasEqPropioDif,
           ceotAyudantiaOsde: ceotAyudantiaOsde, ceotAyudantiaDif: ceotAyudantiaDif, ceotAyudantiaDetalle: ceotAyudantiaDetalle,
           ceotAyudantiaSinEspDetalle: ceotAyudantiaSinEspDetalle };
}

// Mensajes de Ayudantía cruzada, sin markup — se usa tanto en el preview
// (impPreviewTable, apenas se sube el archivo, como filas de tabla) como en
// el resultado final (impResultBody, con los cheques Colón ya cargados, como
// divs sueltos), para que el aviso no dependa de que Marcelo lo haya visto
// solo en el paso 1.
// "ESP/AY1 X / AY2 Y" para un cruce entre equipos, "AY2 Y (licencia)" para
// un AY2 de alguien de licencia — compartido con la tabla del Fondo CEOT.
function ayudCruzadaDetalleQuien(d) {
  if (d.fijo) return 'AY2 ' + d.ay2 + ' (siempre al fondo)';
  if (d.licencia) return 'AY2 ' + d.ay2 + ' (licencia)';
  return 'ESP/AY1 ' + d.esp + ' / AY2 ' + d.ay2;
}
function ayudantiaCruzadaMensajes(osde, dif, detalle, sinEspDetalle) {
  var msgs = [];
  if (osde || dif) {
    var total = osde + dif;
    var det = (detalle || []).map(function(d) {
      return ayudCruzadaDetalleQuien(d) + ': ' + fmtImp(d.importe) + ' (' + d.os + (d.paciente ? ', ' + d.paciente : '') + ')';
    }).join('<br>');
    msgs.push({ bg: '#fee2e2', color: '#991b1b', texto: '🏛 Ayudantía cruzada acreditada a CEOT (no se paga al AY2): ' + fmtImp(total) +
      ' — OSDE ' + fmtImp(osde) + ' + Diferidos ' + fmtImp(dif) + '.<br>' + det });
  }
  if (sinEspDetalle && sinEspDetalle.length) {
    var sinEspTotal = sinEspDetalle.reduce(function(s,d){ return s + d.importe; }, 0);
    var sinEsp = sinEspDetalle.map(function(d) {
      return 'AY2 ' + d.ay2 + ': ' + fmtImp(d.importe) + ' (' + d.os + (d.paciente ? ', ' + d.paciente : '') + ', factura ' + d.factura + ')';
    }).join('<br>');
    msgs.push({ bg: '#ffedd5', color: '#9a3412', texto: '⚠ AY2 de Bruni/De la Colina/Garmendia/Perlasco sin ESP/AY1 identificable en este archivo (se pagó normal, revisar a mano si corresponde a CEOT): ' +
      fmtImp(sinEspTotal) + '.<br>' + sinEsp });
  }
  return msgs;
}
function ayudantiaCruzadaFootnoteRowsHtml(osde, dif, detalle, sinEspDetalle) {
  return ayudantiaCruzadaMensajes(osde, dif, detalle, sinEspDetalle).map(function(m) {
    return '<tr style="background:' + m.bg + '"><td colspan="4" style="padding:6px 10px;font-size:0.7rem;color:' + m.color + ';font-weight:600;">' + m.texto + '</td></tr>';
  }).join('');
}
function ayudantiaCruzadaFootnoteDivHtml(osde, dif, detalle, sinEspDetalle) {
  return ayudantiaCruzadaMensajes(osde, dif, detalle, sinEspDetalle).map(function(m) {
    return '<div style="font-size:.65rem;color:' + m.color + ';padding:6px 8px;margin-top:6px;background:' + m.bg + ';border-radius:6px;font-weight:600">' + m.texto + '</div>';
  }).join('');
}

// ── Fondo CEOT — Ayudantía cruzada: registro acumulado por período ──
// Cada vez que se importa una liquidación y se detecta al menos un cruce (o un
// caso sin ESP/AY1 identificable), se guarda acá — mismo mecanismo que
// GASTOS_EXTRA_DEFAULT (localStorage + syncPull/syncPush, visible en
// cualquier dispositivo). Reimportar el mismo período reemplaza su entrada
// entera (idempotente), no la suma dos veces.
var CEOT_AYUD_CRUZADA = {};
// Separar el Fondo CEOT de los cheques (pedido de Marcelo, 14/12/2026). Hasta
// ahora la ayudantía cruzada se sacaba de la facturación del AY2 y se anotaba
// en el fondo, pero el cheque se repartía ENTERO entre los profesionales según
// su facturación: esa plata terminaba repartida entre todos y además figuraba
// como saldo del fondo. Desde la liquidación que se carga en esta pestaña, su
// parte de cada cheque (OSDE y Colón) se separa antes del reparto, igual que el
// Fondo de gastos laparoscópicos, y el fondo suma esa plata (chequeOsde +
// chequeColon). Los períodos anteriores no cambian: ya se pagaron así.
var FONDO_CEOT_SEPARA_DESDE = 'diciembre';
function fondoCeotSepara(periodoId) {
  var i = PERIODOS_TODOS.indexOf(periodoId), j = PERIODOS_TODOS.indexOf(FONDO_CEOT_SEPARA_DESDE);
  return i >= 0 && j >= 0 && i >= j;
}
// Lo que cuenta para el fondo de un período: lo separado de los cheques si ese
// período ya se separa; si no, lo anotado de la facturación (como siempre).
function ceotAyudCruzadaIngreso(e) {
  e = e || {};
  if (e.separa) return (e.chequeOsde || 0) + (e.chequeColon || 0);
  return (e.osde || 0) + (e.dif || 0);
}
var _ceotAyudPulled = false;
// Une dos mapas período→entry. Nunca borra un período: el módulo no tiene
// forma de eliminar nada, así que cualquier período que exista de un lado
// tiene que sobrevivir. Si el mismo período está en los dos, gana el de
// "actualizado" más nuevo (una reimportación es más reciente que lo guardado).
function ceotAyudCruzadaMerge_(base, extra) {
  var out = {};
  Object.keys(base || {}).forEach(function(p) { out[p] = base[p]; });
  Object.keys(extra || {}).forEach(function(p) {
    var a = out[p], b = extra[p];
    if (!a) { out[p] = b; return; }
    var ta = String((a && a.actualizado) || ''), tb = String((b && b.actualizado) || '');
    out[p] = tb > ta ? b : a;
  });
  return out;
}
function ceotAyudCruzadaCargar(onDone) {
  try {
    var raw = localStorage.getItem('ceot_ayud_cruzada');
    // MERGE, no reemplazo: si esta pantalla ya tenía períodos en memoria (p.ej.
    // se acaba de importar uno) y lo que llega de localStorage/Sheet no los
    // trae, no se pierden. Si el merge agrega algo que el lado remoto no tenía,
    // se vuelve a guardar y pushear, así un período que se perdió en el Sheet
    // se recupera solo desde cualquier equipo que todavía lo tenga local.
    var guardado = raw ? (JSON.parse(raw) || {}) : {};
    var unido = ceotAyudCruzadaMerge_(CEOT_AYUD_CRUZADA, guardado);
    CEOT_AYUD_CRUZADA = unido;
    var unidoJson = JSON.stringify(unido);
    if (raw !== null && unidoJson !== raw) {
      localStorage.setItem('ceot_ayud_cruzada', unidoJson);
      syncPush('ceot_ayud_cruzada');
    }
  } catch (e) {}
  ceotAyudExtrCargarLocal_();
  if (onDone) onDone();
  if (!_ceotAyudPulled) {
    _ceotAyudPulled = true;
    syncPull('ceot_ayud_cruzada', function() { ceotAyudCruzadaCargar(onDone); });
    syncPull(CEOT_AYUD_EXTR_KEY, function() { ceotAyudCruzadaCargar(onDone); });
  }
}

// ── Extracciones del Fondo CEOT ──
// Pedido de Marcelo, 25/11/2026: "cada tanto voy a usar ese dinero" — cada
// extracción lleva fecha, monto y motivo, y el saldo del fondo es lo ingresado
// por ayudantías cruzadas menos lo extraído. Nada se borra: anular una
// extracción la marca como anulada (deja de restar) pero queda en el historial.
// Se guarda en su propia clave (localStorage + Sheet) para no mezclarse con los
// períodos que reescribe el importador.
var CEOT_AYUD_EXTR_KEY = 'ceot_ayud_cruzada_extr';
var CEOT_AYUD_EXTRACCIONES = [];
// Une por id (nunca pierde un registro de ningún lado); si el mismo id está en
// los dos, gana el de "actualizado" más nuevo (ej. una anulación).
function ceotAyudExtrMerge_(base, extra) {
  var porId = {}, orden = [];
  (base || []).concat(extra || []).forEach(function(r) {
    if (!r || !r.id) return;
    var a = porId[r.id];
    if (!a) { porId[r.id] = r; orden.push(r.id); return; }
    if (String(r.actualizado || '') > String(a.actualizado || '')) porId[r.id] = r;
  });
  return orden.map(function(id) { return porId[id]; });
}
function ceotAyudExtrCargarLocal_() {
  try {
    var raw = localStorage.getItem(CEOT_AYUD_EXTR_KEY);
    var guardado = raw ? (JSON.parse(raw) || []) : [];
    var unido = ceotAyudExtrMerge_(CEOT_AYUD_EXTRACCIONES, guardado);
    CEOT_AYUD_EXTRACCIONES = unido;
    var unidoJson = JSON.stringify(unido);
    if (unido.length && unidoJson !== raw) {
      localStorage.setItem(CEOT_AYUD_EXTR_KEY, unidoJson);
      syncPush(CEOT_AYUD_EXTR_KEY);
    }
  } catch (e) {}
}
function ceotAyudExtrGuardar_() {
  try { localStorage.setItem(CEOT_AYUD_EXTR_KEY, JSON.stringify(CEOT_AYUD_EXTRACCIONES)); } catch (e) {}
  syncPush(CEOT_AYUD_EXTR_KEY);
}
function ceotAyudExtrAgregar(fecha, monto, motivo) {
  ceotAyudExtrCargarLocal_();
  var ahora = new Date().toISOString();
  CEOT_AYUD_EXTRACCIONES.push({ id: 'extr_' + Date.now(), fecha: fecha, monto: monto, motivo: motivo, creado: ahora, actualizado: ahora });
  ceotAyudExtrGuardar_();
}
function ceotAyudExtrAnular(id, anular) {
  ceotAyudExtrCargarLocal_();
  CEOT_AYUD_EXTRACCIONES = CEOT_AYUD_EXTRACCIONES.map(function(r) {
    if (r.id !== id) return r;
    var c = {}; Object.keys(r).forEach(function(k) { c[k] = r[k]; });
    c.anulada = !!anular;
    c.actualizado = new Date().toISOString();
    return c;
  });
  ceotAyudExtrGuardar_();
}
function ceotAyudExtraidoTotal() {
  return CEOT_AYUD_EXTRACCIONES.reduce(function(s, r) { return s + (r.anulada ? 0 : (r.monto || 0)); }, 0);
}
// Lo que queda en el fondo: ingresado por ayudantías cruzadas − extracciones.
function ceotAyudCruzadaSaldo() {
  return ceotAyudCruzadaTotal() - ceotAyudExtraidoTotal();
}
// Total acumulado histórico de todos los períodos — usado tanto en el panel
// admin (detalle completo) como para calcular el saldo (que es lo que muestra
// la home del portal profesional, sin desglose).
function ceotAyudCruzadaTotal() {
  return Object.keys(CEOT_AYUD_CRUZADA).reduce(function(s, p) {
    return s + ceotAyudCruzadaIngreso(CEOT_AYUD_CRUZADA[p]);
  }, 0);
}
function ceotAyudCruzadaGuardarPeriodo(periodoKey, entry) {
  if (!periodoKey) return;
  // El importador NO pasa por ceotAyudCruzadaCargar (el fondo solo se carga al
  // entrar a Sueldo Director o a la home del portal), así que acá
  // CEOT_AYUD_CRUZADA puede estar vacío aunque localStorage tenga períodos
  // viejos. Sin este merge, guardar un período pisaba el objeto entero en
  // localStorage y syncPush mandaba ESO al Sheet compartido, borrando los
  // períodos anteriores en todos los equipos (pasó con septiembre 2026).
  try {
    var raw = localStorage.getItem('ceot_ayud_cruzada');
    if (raw) CEOT_AYUD_CRUZADA = ceotAyudCruzadaMerge_(CEOT_AYUD_CRUZADA, JSON.parse(raw) || {});
  } catch (e) {}
  CEOT_AYUD_CRUZADA[periodoKey] = entry;
  try { localStorage.setItem('ceot_ayud_cruzada', JSON.stringify(CEOT_AYUD_CRUZADA)); } catch (e) {}
  syncPush('ceot_ayud_cruzada');
}

// ── Débitos, a partir de "registros" (xlsx o txt, mismo código) ──
// Levanta SOLO las filas DEB. HONORARIOS / DEB. GASTOS (TMOV 34), saltea
// consultas y débitos <= $50.000, y agrupa por (talón-factura, nprest)
// colapsando roles (ESP/AY1/AY2). Devuelve ítems con el shape que consume la
// pestaña Débitos (renderDebitos modo import) y el auditor NUN.
var DEB_MIN_IMPORTE = 50000;
var DEB_OS_LABEL = {
  'U.PERSON': 'Unión Personal', 'PROV.ART': 'Provincia ART', 'MEDIFEAS': 'Medifé',
  'PREVENCI': 'Prevención Salud', 'SWISS ME': 'Swiss Medical', 'SANCORME': 'Sancor Salud'
};
var DEB_MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
var reConsultaDeb = /CONSULTA|ATENCION\s+MEDICA/i;

function extraerDebitosDeRegistros(registros) {
  var grupos = {};
  registros.forEach(function(reg) {
    if (reg.obs.indexOf('DEB') === -1) return;      // solo DEB. HONORARIOS / DEB. GASTOS
    if (reg.tmov !== '34') return;                  // TMOV 34 = movimiento de débito/ajuste
    if (!reg.importe) return;
    if (reConsultaDeb.test(reg.practicaDesc)) return; // sin consultas
    if (!reg.factura || !reg.nprest) return;         // sin clave de agrupación, no se puede armar el grupo

    var k = reg.factura + '|' + reg.nprest;
    if (!grupos[k]) {
      var cplx = (reg.practicaDesc.match(/NUN[- ]*COMPLEJIDAD\s*(\d+)/i) || [])[1];
      grupos[k] = {
        fact: reg.factura, nprest: reg.nprest,
        periodo: debFmtPeriodo(reg.pPerio), periodoFact: debFmtPeriodo(reg.fPerio), pperioRaw: reg.pPerio,
        os: DEB_OS_LABEL[reg.os] || reg.os,
        prac: reg.practicaDesc, practicaCod: reg.practicaCod,
        complejidadNUN: cplx ? parseInt(cplx, 10) : null,
        dni: reg.pacienteDni, paciente: reg.pacienteNombre,
        prof: '', roles: {}, tipo: 'GAS', fuente: 'colon'
      };
    }
    var g = grupos[k];
    g.roles[reg.rol || '—'] = (g.roles[reg.rol || '—'] || 0) + reg.importe;
    if (reg.obs.indexOf('HONORARIOS') !== -1) g.tipo = 'HON';
    if (reg.rol === 'ESP' || !g.prof) g.prof = reg.profNombre;
  });

  var out = [];
  Object.keys(grupos).forEach(function(k) {
    var g = grupos[k];
    g.imp = Object.keys(g.roles).reduce(function(s, r) { return s + g.roles[r]; }, 0);
    if (g.imp <= DEB_MIN_IMPORTE) return;
    g.rol = Object.keys(g.roles).join('+');
    g.rolesDetalle = g.roles;
    delete g.roles;
    out.push(g);
  });
  out.sort(function(a, b) { return b.imp - a.imp; });
  return out;
}

// Guarda los débitos importados como un período de la pestaña Débitos
// (mismo mecanismo que debGuardarImport: deb_imp_<key> + deb_guardados).
// periodoHint (ej. "julio-2026") ancla la key al mes de liquidación que eligió
// el usuario; si no viene, se infiere del P.PERIO más frecuente.
function guardarDebitosImportados(items, periodoHint) {
  if (!items || !items.length) return { n: 0 };
  var periodoKey = (periodoHint || '').trim().toLowerCase();
  if (!/^[a-zñ]+-\d{4}$/.test(periodoKey)) {
    var cuenta = {};
    items.forEach(function(it) {
      var m = String(it.pperioRaw || '').match(/^(\d{4})(\d{2})$/);
      var key = m ? (DEB_MESES[parseInt(m[2], 10) - 1] + '-' + m[1]) : 'sin-periodo';
      cuenta[key] = (cuenta[key] || 0) + 1;
    });
    periodoKey = Object.keys(cuenta).sort(function(a, b) { return cuenta[b] - cuenta[a]; })[0];
  }
  try {
    localStorage.setItem('deb_imp_' + periodoKey, JSON.stringify(items));
    var guard = [];
    try { guard = JSON.parse(localStorage.getItem('deb_guardados') || '[]'); } catch (e) {}
    if (guard.indexOf(periodoKey) === -1) { guard.unshift(periodoKey); localStorage.setItem('deb_guardados', JSON.stringify(guard)); }
  } catch (e) { return { n: 0, error: e.message }; }
  // Guardado compartido (como REDSOM): claves separadas para no mandar todos los meses juntos.
  try { if (typeof syncPush === 'function') { syncPush('deb_imp_' + periodoKey); syncPush('deb_guardados'); } } catch (e) {}
  // Que un pull viejo del índice no lo borre, y que Débitos abra este período
  // la próxima vez (antes seguía en el que se hubiera mirado antes en la sesión).
  try {
    if (typeof debMarcarPendiente === 'function') debMarcarPendiente(periodoKey);
    if (typeof debMesActual !== 'undefined') { debMesActual = '__g__' + periodoKey; _debInicialHecho = true; }
  } catch (e) {}
  var total = items.reduce(function(s, it) { return s + (it.imp || 0); }, 0);
  return { n: items.length, periodoKey: periodoKey, total: total };
}

// ── Seguimiento liquidaciones REDSOM, a partir de "registros" (xlsx o txt, mismo código) ──
// A diferencia de Débitos (que filtra DEB. HONORARIOS/GASTOS > $50.000), acá
// entra CADA línea facturada a REDSOM tal cual viene en el archivo —
// consultas, cirugías, débitos, lo que sea — sin importar tipo ni importe.
// No es un filtro de casos a revisar, es un listado de seguimiento completo
// por profesional y paciente.
function extraerRedsomDeRegistros(registros) {
  var out = [];
  registros.forEach(function(reg) {
    if (!reg.importe) return;
    if (String(reg.os || '').toUpperCase().indexOf('REDSOM') === -1) return;
    out.push({
      factura: reg.factura, nprest: reg.nprest,
      periodo: debFmtPeriodo(reg.pPerio), periodoFact: debFmtPeriodo(reg.fPerio), pperioRaw: reg.pPerio,
      prof: reg.profNombre, rol: reg.rol,
      dni: reg.pacienteDni, paciente: reg.pacienteNombre,
      practicaCod: reg.practicaCod, practica: reg.practicaDesc,
      tipo: reg.obs.indexOf('DEB') !== -1 ? 'DÉBITO' : (reg.obs.indexOf('GAS') !== -1 ? 'GASTOS' : 'HONORARIOS'),
      imp: reg.importe
    });
  });
  out.sort(function(a, b) { return (a.prof || '').localeCompare(b.prof || '') || (a.paciente || '').localeCompare(b.paciente || ''); });
  return out;
}

// Guarda el detalle de un período (mismo mecanismo que guardarDebitosImportados:
// redsom_imp_<key> + redsom_guardados). Reimportar el mismo período reemplaza
// su entrada entera (idempotente, no duplica).
function guardarRedsomImportados(items, periodoHint) {
  if (!items || !items.length) return { n: 0 };
  var periodoKey = (periodoHint || '').trim().toLowerCase();
  if (!/^[a-zñ]+-\d{4}$/.test(periodoKey)) {
    var cuenta = {};
    items.forEach(function(it) {
      var m = String(it.pperioRaw || '').match(/^(\d{4})(\d{2})$/);
      var key = m ? (DEB_MESES[parseInt(m[2], 10) - 1] + '-' + m[1]) : 'sin-periodo';
      cuenta[key] = (cuenta[key] || 0) + 1;
    });
    periodoKey = Object.keys(cuenta).sort(function(a, b) { return cuenta[b] - cuenta[a]; })[0];
  }
  try {
    localStorage.setItem('redsom_imp_' + periodoKey, JSON.stringify(items));
    var guard = [];
    try { guard = JSON.parse(localStorage.getItem('redsom_guardados') || '[]'); } catch (e) {}
    if (guard.indexOf(periodoKey) === -1) { guard.unshift(periodoKey); localStorage.setItem('redsom_guardados', JSON.stringify(guard)); }
    // Espejado al guardado compartido para que el detalle no quede atrapado en
    // la PC que importó (ver redsom.js): el período que se acaba de guardar y
    // el índice, cada uno en su clave.
    if (typeof syncPush === 'function') { syncPush('redsom_imp_' + periodoKey); syncPush('redsom_guardados'); }
  } catch (e) { return { n: 0, error: e.message }; }
  var total = items.reduce(function(s, it) { return s + (it.imp || 0); }, 0);
  return { n: items.length, periodoKey: periodoKey, total: total };
}

async function leerTextoArchivo(file) {
  return new Promise(function(resolve, reject) {
    var reader = new FileReader();
    reader.onload = function(ev) { resolve(ev.target.result); };
    reader.onerror = function() { reject(new Error('No se pudo leer el archivo')); };
    reader.readAsText(file, 'ISO-8859-1');
  });
}

// ── CSV de la clínica (ART / CEOT crudo): se parsea a mano ─────────
// Estos .csv vienen separados por ';', en latin-1 y con **coma decimal**
// (`  23664,71`). Si se los pasa por SheetJS, su parser toma esa coma como
// separador de miles y devuelve 2366471: todos los importes quedan ×100.
// Detectado el 29/10/2026 — el total del ART de septiembre dio
// $1.138.506.389 en vez de $11.385.063,89, y eso se cargó en el Sheet
// inflando a Deganutti/Trivellini/Mazzola. Acá se devuelven las celdas como
// TEXTO para que las interprete `parsearMontoImp` (criterio es-AR).
// Los CSV de Centro Médico NO pasan por acá: usan punto decimal y los lee
// `parsearImporteCM`, que espera el formato de SheetJS.
function partirLineaCSV(linea, sep) {
  var out = [], i = 0, n = linea.length, val = '';
  while (i < n) {
    if (linea[i] === '"') {
      i++;
      while (i < n) {
        if (linea[i] === '"') {
          if (linea[i+1] === '"') { val += '"'; i += 2; continue; }
          i++; break;
        }
        val += linea[i]; i++;
      }
    } else if (linea[i] === sep) {
      out.push(val); val = ''; i++;
    } else {
      val += linea[i]; i++;
    }
  }
  out.push(val);
  return out;
}

function detectarSepCSV(primeraLinea) {
  // El ';' manda: es el que usa la clínica y además convive con la coma
  // decimal. Si no hay, se prueba tab y por último coma.
  if (primeraLinea.indexOf(';') !== -1) return ';';
  if (primeraLinea.indexOf('\t') !== -1) return '\t';
  return ',';
}

async function leerCSVTextoLatin1(file) {
  var texto = await new Promise(function(resolve, reject) {
    var reader = new FileReader();
    reader.onload = function(ev) { resolve(ev.target.result); };
    reader.onerror = function() { reject(new Error('No se pudo leer el archivo')); };
    reader.readAsText(file, 'ISO-8859-1');
  });
  var lineas = String(texto || '').split('\n')
    .map(function(l) { return l.replace(/\s+$/, ''); })
    .filter(function(l) { return l.trim(); });
  if (!lineas.length) return [];
  var sep = detectarSepCSV(lineas[0]);
  return lineas.map(function(l) { return partirLineaCSV(l, sep); });
}

async function leerXLSX(file, opts) {
  // opts.csvTexto: para los CSV de la clínica — ver nota en leerCSVTextoLatin1.
  if (opts && opts.csvTexto && /\.csv$/i.test(file.name)) return leerCSVTextoLatin1(file);
  return new Promise(function(resolve, reject) {
    var esCSV = /\.csv$/i.test(file.name);
    var reader = new FileReader();
    reader.onload = function(ev) {
      try {
        var wb = esCSV
          ? XLSX.read(ev.target.result, { type: 'string' })
          : XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
        resolve(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header:1, raw:true }));
      } catch(e) { reject(e); }
    };
    reader.onerror = function() { reject(new Error('No se pudo leer el archivo')); };
    if (esCSV) reader.readAsText(file, 'UTF-8');
    else       reader.readAsArrayBuffer(file);
  });
}

function mostrarImpError(msg) {
  var el = document.getElementById('impError');
  el.textContent = msg; el.style.display = 'block';
}

async function detectarTotalART() {
  var fileART = document.getElementById('fileART').files[0];
  if (!fileART) return;
  var row = document.getElementById('impArtTotalRow');
  var inp = document.getElementById('impArtManual');
  var gasInp = document.getElementById('impArtGasManual');
  row.style.display = 'block';
  inp.value = 'Leyendo...';
  if (gasInp) gasInp.value = 'Leyendo...';
  try {
    var artRows = await leerXLSX(fileART, { csvTexto: true });
    // Sumar todos los valores numéricos de columna P (índice 15), saltar encabezado
    var totalVal = 0;
    for (var r = 0; r < artRows.length; r++) {
      var v = artRows[r] && artRows[r][15];
      var val = typeof v === 'number' ? v : parsearMontoImp(v);
      if (val > 0) totalVal += val;
    }
    inp.value = totalVal > 0 ? fmtMontoArt(totalVal) : '';
    var gasNeto = artGasEquipoDeFilas(artRows);
    if (gasInp) gasInp.value = gasNeto > 0 ? fmtMontoArt(gasNeto) : '';
  } catch(e) {
    inp.value = '';
    if (gasInp) gasInp.value = '';
  }
}

function fmtMontoArt(v) {
  return v.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Gastos de equipo netos del archivo ART: columna GAS.EQUIP menos
// DEB.GAS/EQUIPOS (por nombre de encabezado; si no están, posiciones 11 y 13
// del formato actual de Colón). Ya están incluidos en el TOTAL de la
// columna P, así que no se suman aparte: solo se separan para repartirlos
// distinto (ver ART_GASEQ_PCT).
function artGasEquipoDeFilas(rows) {
  if (!rows || !rows.length) return 0;
  var hdr = (rows[0] || []).map(function(h) { return String(h || '').replace(/\s+/g, '').toUpperCase(); });
  var iGas = -1, iDeb = -1;
  hdr.forEach(function(h, i) {
    if (iDeb === -1 && h.indexOf('DEB.GAS') === 0) iDeb = i;
    else if (iGas === -1 && h.indexOf('GAS.EQUIP') === 0) iGas = i;
  });
  if (iGas === -1) iGas = 11;
  if (iDeb === -1) iDeb = 13;
  var num = function(v) { return typeof v === 'number' ? v : (parsearMontoImp(v) || 0); };
  var tot = 0;
  for (var r = 1; r < rows.length; r++) {
    if (!rows[r]) continue;
    tot += num(rows[r][iGas]) - num(rows[r][iDeb]);
  }
  return Math.round(tot * 100) / 100;
}

async function procesarArchivosImport() {
  var fileCEOT = document.getElementById('fileCEOT').files[0];
  if (!fileCEOT) { mostrarImpError('Seleccioná el archivo CEOT.xlsx'); return false; }
  var btn = document.getElementById('btnProcesarArchivos');
  btn.textContent = 'Procesando…'; btn.disabled = true;
  document.getElementById('impError').style.display = 'none';
  var ok = false;

  try {
    // ── CEOT: crudo ART (.xlsx) o .txt de Colón — se normalizan los dos a
    // "registros" con el mismo shape, así el cálculo de OSDE/Diferidos y la
    // extracción de Débitos corren igual sin importar qué formato subió Marcelo.
    var registros = await leerRegistrosCeot(fileCEOT);
    if (!registros.length) throw new Error('Archivo vacío o sin filas reconocibles.');

    // Período detectado del archivo — se usa tanto para Débitos como para el
    // Fondo CEOT de Ayudantía cruzada (independiente de si hay débitos o no),
    // y antes del billing para saber quién está de licencia en este período.
    // El pPerio de cada registro es el período de ACREDITACIÓN de esa línea
    // puntual (Colón deposita ~2 meses después de lo facturado), no el mes
    // que representa el archivo — por eso el mes elegido en el selector
    // (impMes) manda siempre que esté cargado; el pPerio solo es un
    // fallback aproximado (por mayoría, no el primero que aparece).
    var mesSel = document.getElementById('impMes');
    impMesDetectado = impDetectarMesArchivo(registros);
    if (impMesDetectado && impMesDetectado.consistente && !impMesManual &&
        mesSel.querySelector('option[value="' + impMesDetectado.id + '"]') && mesSel.value !== impMesDetectado.id) {
      mesSel.value = impMesDetectado.id;
      actualizarMesColonAuto();
    }
    impMesAvisoActualizar();
    var regConPeriodo = registros.find(function(r) { return /^\d{6}$/.test(r.pPerio); });
    var yr = regConPeriodo ? regConPeriodo.pPerio.slice(0, 4) : String(new Date().getFullYear());
    var infSel = mesSel && mesSel.value ? periodoInfo(mesSel.value) : null;
    // Los ids de 2027 ya traen su año; los de 2026 lo toman del archivo (como siempre).
    var periodoHint = infSel ? (infSel.nombre + '-' + (infSel.anio !== PERIODOS_ANIO_BASE ? infSel.anio : yr)) : '';
    var periodoKeyArchivo = periodoHint;
    if (!/^[a-zñ]+-\d{4}$/i.test(periodoKeyArchivo)) {
      var cuentaPPerio = {};
      registros.forEach(function(r) {
        if (/^\d{6}$/.test(r.pPerio)) cuentaPPerio[r.pPerio] = (cuentaPPerio[r.pPerio] || 0) + 1;
      });
      var pPerioMasComun = Object.keys(cuentaPPerio).sort(function(a,b){ return cuentaPPerio[b]-cuentaPPerio[a]; })[0];
      periodoKeyArchivo = pPerioMasComun ? (DEB_MESES[parseInt(pPerioMasComun.slice(4,6),10)-1] + '-' + pPerioMasComun.slice(0,4)) : '';
    } else {
      periodoKeyArchivo = periodoKeyArchivo.toLowerCase();
    }
    impPeriodoActual = periodoKeyArchivo;

    var fondoLapActivo = typeof flapActivo === 'function' && flapActivo(mesSel.value);
    bill = billingDesdeRegistros(registros, { fondoGasEq: fondoLapActivo });
    impFondoLap = fondoLapActivo ? { billOsde: bill.gasEqAjenoOsde, billDif: bill.gasEqAjenoDif, porProf: bill.gasEqAjenoPorProf, osde: 0, colon: 0, chequesColon: [] } : null;
    var osdeBill = bill.osdeBill, difBill = bill.difBill;
    gasEqAjenoOsde = bill.gasEqAjenoOsde; gasEqAjenoDif = bill.gasEqAjenoDif;
    var ceotAyudantiaOsde = bill.ceotAyudantiaOsde, ceotAyudantiaDif = bill.ceotAyudantiaDif, ceotAyudantiaDetalle = bill.ceotAyudantiaDetalle;
    var ceotAyudantiaSinEspDetalle = bill.ceotAyudantiaSinEspDetalle;
    var GASEQ_SOCIOS = GASEQ_SOCIOS_CEOT;

    // ── ART: usar el total del campo editable (detectado o ingresado manualmente)
    // El total ART incluye los gastos de equipo; esa parte se separa y se
    // reparte con ART_GASEQ_PCT (ver arriba), el resto con ART_HON_PCT.
    var artTotal = 0, artGasEq = 0;
    var fileART = document.getElementById('fileART').files[0];
    if (fileART) {
      artTotal = parsearMontoImp(document.getElementById('impArtManual').value) || 0;
      var artGasEl = document.getElementById('impArtGasManual');
      artGasEq = artGasEl ? (parsearMontoImp(artGasEl.value) || 0) : 0;
      if (artGasEq < 0) artGasEq = 0;
      if (artGasEq > artTotal) artGasEq = artTotal;
      if (artTotal > 0) {
        var artHon = artTotal - artGasEq;
        Object.keys(ART_HON_PCT).forEach(function(k)   { difBill[k] = (difBill[k] || 0) + artHon   * ART_HON_PCT[k]; });
        Object.keys(ART_GASEQ_PCT).forEach(function(k) { difBill[k] = (difBill[k] || 0) + artGasEq * ART_GASEQ_PCT[k]; });
      }
    }

    impOsdeBilling = osdeBill;
    impDifBilling  = difBill;
    impArtTotal    = artTotal;
    impArtGasEquipo = artGasEq;


    // ── Débitos > $50k, REDSOM y Fondo CEOT: se calculan acá pero se GUARDAN
    // recién al confirmar "Cargar en el Sheet" junto con Diferidos (ver
    // impGuardarPendienteArchivo), así quedan en el mes que se confirmó.
    // Cada extracción va aislada: si algo falla, no rompe el cálculo de cheques.
    var pend = { periodoHint: periodoHint, periodoKeyArchivo: periodoKeyArchivo,
                 debs: [], debError: '', redsom: [], redsomError: '', ayud: null };
    try { pend.debs = extraerDebitosDeRegistros(registros); } catch (e) { pend.debError = e.message; }
    try { pend.redsom = extraerRedsomDeRegistros(registros); } catch (e) { pend.redsomError = e.message; }
    // Seguimiento de cobro (js/seguimiento-cobro.js): todas las prácticas
    // liquidadas (sin consultas) de CEOT y, si vino, del archivo ART.
    pend.cobro = []; pend.cobroError = ''; pend.cobroArtError = '';
    if (typeof cobroExtraerLiq === 'function') {
      try { pend.cobro = cobroExtraerLiq(registros, 'C'); } catch (e) { pend.cobroError = e.message; }
      var fileArtCobro = document.getElementById('fileART').files[0];
      if (fileArtCobro) {
        try {
          var artRowsCobro = await leerXLSX(fileArtCobro, { csvTexto: true });
          pend.cobro = pend.cobro.concat(cobroExtraerLiq(cobroRegistrosArt(artRowsCobro), 'A'));
        } catch (e) { pend.cobroArtError = e.message; }
      }
    }

    // Fondo CEOT — Ayudantía cruzada: se guarda SIEMPRE, aunque dé cero: si un
    // mes se había importado con cruces y al reimportarlo ya no hay, la entrada
    // vieja tiene que quedar pisada en cero (con "actualizado" más nuevo gana el
    // merge entre equipos); si no, seguía sumando al acumulado del fondo y del
    // Portal. Los períodos en cero no se muestran en la tabla de Sueldo Director.
    impCeotAyudantiaOsde = ceotAyudantiaOsde;
    impCeotAyudantiaDif  = ceotAyudantiaDif;
    impCeotAyudantiaDetalle = ceotAyudantiaDetalle;
    impCeotAyudantiaSinEspDetalle = ceotAyudantiaSinEspDetalle;
    if (periodoKeyArchivo) {
      pend.ayud = { osde: ceotAyudantiaOsde, dif: ceotAyudantiaDif,
                    detalle: ceotAyudantiaDetalle, sinEsp: ceotAyudantiaSinEspDetalle };
    }
    impPendienteArchivo = pend;
    impMsgsPendienteArchivo(false);

    // ── Preview table
    var totOSDE = SOCIOS_IMP.reduce(function(s,k){ return s+(osdeBill[k]||0); }, 0);
    var totDIF  = SOCIOS_IMP.reduce(function(s,k){ return s+(difBill[k]||0);  }, 0);

    var tbody = document.getElementById('impPreviewBody');
    tbody.innerHTML = '';
    SOCIOS_IMP.forEach(function(k) {
      var pO = totOSDE > 0 ? (osdeBill[k]||0)/totOSDE*100 : 0;
      var pD = totDIF  > 0 ? (difBill[k]||0)/totDIF*100   : 0;
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td class="ipt-name">' + k + '</td>' +
        '<td class="ipt-num">' + pO.toFixed(2) + '%</td>' +
        '<td class="ipt-num">' + fmtImp(difBill[k]||0) + '</td>' +
        '<td class="ipt-num">' + pD.toFixed(2) + '%</td>';
      tbody.appendChild(tr);
    });

    // ART / GAS.EQUIPO footnotes
    var prevTfoot = document.getElementById('impPreviewTable').querySelector('tfoot');
    if (prevTfoot) prevTfoot.remove();
    var tfootRows = '';
    if (artTotal > 0) {
      tfootRows += '<tr style="background:#f0fdf4"><td colspan="4" style="padding:6px 10px;font-size:0.7rem;color:#16a34a;font-weight:600;">' +
        'ART incluida: ' + fmtImp(artTotal) + '. Honorarios ' + fmtImp(artTotal - artGasEq) + ' → DEG 35% + TRI 35% + MAZ 30%' +
        (artGasEq > 0 ? '. Gastos de equipo ' + fmtImp(artGasEq) + ' → DEG 35% + TRI 35%, y el 30% de MAZ va a los dueños: +10% DEG, +10% TRI, +10% COR' : '') +
        '</td></tr>';
    }
    if ((gasEqAjenoOsde || gasEqAjenoDif) && impFondoLap) {
      tfootRows += '<tr style="background:#dcfce7"><td colspan="4" style="padding:6px 10px;font-size:0.7rem;color:#166534;font-weight:600;">' +
        '🩺 GAS.EQUIPO de no dueños ' + fmtImp(gasEqAjenoOsde + gasEqAjenoDif) + ' → Fondo de gastos laparoscópicos (activo desde ' + periodoNombre(flapDesde()) + '): ' +
        'no se reparte entre TRI/COR/DEG; su parte de los cheques se separa antes del reparto.<br>' +
        Object.keys(impFondoLap.porProf).map(function(k) { return k + ' ' + fmtImp(impFondoLap.porProf[k]); }).join(' · ') + '</td></tr>';
    } else if (gasEqAjenoOsde || gasEqAjenoDif) {
      var gasEqTotal = gasEqAjenoOsde + gasEqAjenoDif;
      var gasEqShare = gasEqTotal / 3;
      var gasEqDetalle = GASEQ_SOCIOS.map(function(k) {
        var totalPropio = (osdeBill[k]||0) + (difBill[k]||0);
        var pctPropio = totalPropio > 0 ? (gasEqShare / totalPropio * 100) : 0;
        return k + ' ' + fmtImp(gasEqShare) + ' (' + pctPropio.toFixed(2) + '% de su propio total)';
      }).join(' · ');
      tfootRows += '<tr style="background:#fef9c3"><td colspan="4" style="padding:6px 10px;font-size:0.7rem;color:#92610f;font-weight:600;">' +
        'GAS.EQUIPO redistribuido (cargado a otro profesional en el xlsx): ' + fmtImp(gasEqTotal) +
        ' → 33.33% c/u a TRI/COR/DEG.<br>' + gasEqDetalle + '</td></tr>';
    }
    tfootRows += ayudantiaCruzadaFootnoteRowsHtml(ceotAyudantiaOsde, ceotAyudantiaDif, ceotAyudantiaDetalle, ceotAyudantiaSinEspDetalle);
    if (tfootRows) {
      var tfoot = document.getElementById('impPreviewTable').createTFoot();
      tfoot.innerHTML = tfootRows;
    }

    // ── Colón cheque rows — se arman una sola vez por apertura del modal: al
    // reprocesar (cambio de mes, ART, etc.) no se pierde lo ya tipeado.
    var colonDiv = document.getElementById('impColonFields');
    if (!colonDiv.children.length) {
      var filas = '';
      for (var i = 1; i <= 5; i++) {
        filas +=
          '<div class="imp-colon-row">' +
          '<span class="imp-colon-lbl">Colón ' + i + '</span>' +
          '<input type="text" inputmode="decimal" id="impChqColon' + i + '" class="imp-colon-input" placeholder="Importe bruto $">' +
          '<input type="text" inputmode="numeric" id="impFechaColon' + i + '" class="imp-colon-fecha" placeholder="DD/MM" maxlength="5">' +
          '</div>';
      }
      colonDiv.innerHTML = filas;
    }

    var chequesMsgEl = document.getElementById('impChequesRestMsg');
    if (chequesMsgEl) {
      var huboRestauro = impChequesRestaurarPeriodo(impPeriodoActual);
      chequesMsgEl.style.display = huboRestauro ? 'block' : 'none';
      chequesMsgEl.textContent = huboRestauro
        ? '↺ Se restauraron los cheques ya cargados para «' + impPeriodoActual + '» — corregí lo que haga falta y volvé a Calcular distribución.'
        : '';
    }

    document.getElementById('impStep2').style.display = 'block';
    ok = true;
    calcularDistribucionFinal();

  } catch(err) {
    mostrarImpError('Error procesando archivos: ' + err.message);
  }

  btn.textContent = 'Reprocesar ▸'; btn.disabled = false;
  impRenderBarraCarga();
  return ok;
}

// Se dispara solo al subir el CEOT o el ART (y al corregir los totales del
// ART). Ya NO graba nada en el Sheet: antes grababa Diferidos al subir el
// CEOT y otra vez al subir el ART, con el mes que estuviera elegido. Ahora
// todo se graba una sola vez con "Cargar en el Sheet", abajo de todo.
async function autoProcesarArchivos() {
  if (!document.getElementById('fileCEOT').files.length) return;
  await procesarArchivosImport();
}
var _impArtTimer = null;
function impArtManualCambio() {
  clearTimeout(_impArtTimer);
  _impArtTimer = setTimeout(autoProcesarArchivos, 600);
}

// Prácticas para el Seguimiento de cobro: las del CEOT y las de ART. Si se
// soltó el PDF de detalle de ART (DPR9008G…), manda ese y se descarta lo que
// haya salido de la planilla ART (son las mismas prácticas).
function cobroItemsPendientes(p) {
  var items = (p && p.cobro) || [];
  var dpr = (typeof impCobroDpr !== 'undefined') ? impCobroDpr : null;
  if (dpr && dpr.items && dpr.items.length) {
    items = items.filter(function(it) { return it.src !== 'A'; }).concat(dpr.items);
  }
  return items;
}

// Avisos de Débitos / REDSOM del archivo procesado. guardado=false: lo que se
// va a guardar al cargar; guardado=true: lo que quedó guardado, con link.
function impMsgsPendienteArchivo(guardado, resDeb, resRedsom) {
  var p = impPendienteArchivo;
  var debMsgEl = document.getElementById('impDebitosMsg');
  var redsomMsgEl = document.getElementById('impRedsomMsg');
  if (!p) return;
  var cobroMsgEl = document.getElementById('impCobroMsg');
  if (cobroMsgEl && p.cobro) {
    cobroMsgEl.style.display = 'block';
    var cobroItems = cobroItemsPendientes(p);
    var nArt = cobroItems.filter(function(it) { return it.src === 'A'; }).length;
    var dpr = (typeof impCobroDpr !== 'undefined') ? impCobroDpr : null;
    var artTxt = nArt ? ' (' + nArt + ' de ART' + (dpr && dpr.items ? ', del PDF de detalle' : '') + ')'
      : (dpr && dpr.error) ? ' (detalle ART: ' + dpr.error + ')'
      : ' (sin ART: soltá el PDF «DPR9008G…» para sumarlo)';
    var rc = p.resCobro;
    if (p.cobroError) {
      cobroMsgEl.textContent = '💰 No se pudo preparar el Seguimiento de cobro: ' + p.cobroError;
    } else if (!cobroItems.length) {
      cobroMsgEl.textContent = '💰 Sin prácticas (fuera de consultas) para el Seguimiento de cobro' + artTxt + '.';
    } else if (guardado && rc && rc.n) {
      cobroMsgEl.innerHTML = '💰 ' + rc.n + ' práctica(s) liquidada(s)' + artTxt + ' cargadas al «Seguimiento de cobro» — liquidación «' + rc.periodo + '». '
        + '<a href="#" onclick="event.preventDefault(); if (typeof cerrarImportModal === \'function\') cerrarImportModal(); renderSeguimientoCobro()" style="color:#1f3a2e;font-weight:700;text-decoration:underline">Ver qué falta cobrar</a>';
    } else if (guardado && rc && rc.error) {
      cobroMsgEl.textContent = '💰 No se guardó el Seguimiento de cobro: ' + rc.error;
    } else {
      cobroMsgEl.textContent = '💰 ' + cobroItems.length + ' práctica(s) liquidada(s)' + artTxt + ' — se guardan en «Seguimiento de cobro» al cargar en el Sheet.';
    }
  }
  if (debMsgEl) {
    debMsgEl.style.display = 'block';
    var debTotal = p.debs.reduce(function(s, it) { return s + (it.imp || 0); }, 0);
    if (p.debError) {
      debMsgEl.textContent = '🩺 No se pudieron extraer los débitos: ' + p.debError;
    } else if (!p.debs.length) {
      debMsgEl.textContent = '🩺 Sin débitos > $50.000 fuera de consultas en este archivo.';
    } else if (guardado && resDeb && resDeb.n) {
      debMsgEl.innerHTML = '🩺 ' + resDeb.n + ' débito(s) > $50.000 (' + fmtImp(resDeb.total) +
        ') cargados a la pestaña Débitos — período «' + resDeb.periodoKey + '». '
        + '<a href="#" onclick="event.preventDefault(); if (typeof cerrarImportModal === \'function\') cerrarImportModal(); debSelMes(\'__g__' + resDeb.periodoKey + '\')" style="color:#1f3a2e;font-weight:700;text-decoration:underline">Ver los débitos</a>';
    } else {
      debMsgEl.textContent = '🩺 ' + p.debs.length + ' débito(s) > $50.000 (' + fmtImp(debTotal) +
        ') — se guardan en la pestaña Débitos al cargar en el Sheet.';
    }
  }
  if (redsomMsgEl) {
    redsomMsgEl.style.display = 'block';
    var rTotal = p.redsom.reduce(function(s, it) { return s + (it.imp || 0); }, 0);
    if (p.redsomError) {
      redsomMsgEl.textContent = '📋 No se pudo procesar REDSOM: ' + p.redsomError;
    } else if (!p.redsom.length) {
      redsomMsgEl.textContent = '📋 Sin registros de REDSOM en este archivo.';
    } else if (guardado && resRedsom && resRedsom.n) {
      // El período viaja en data-periodo y lo lee redsomDesdeImport() (redsom.js).
      redsomMsgEl.innerHTML = '📋 ' + resRedsom.n + ' registro(s) de REDSOM (' + fmtImp(resRedsom.total) +
        ') cargados a «Seguimiento liquidaciones REDSOM» — período «' + resRedsom.periodoKey + '». '
        + '<a href="#" onclick="event.preventDefault(); redsomDesdeImport(this)" data-periodo="'
        + resRedsom.periodoKey + '" style="color:#1f3a2e;font-weight:700;text-decoration:underline">Ver el detalle</a>';
    } else {
      redsomMsgEl.textContent = '📋 ' + p.redsom.length + ' registro(s) de REDSOM (' + fmtImp(rTotal) +
        ') — se guardan en «Seguimiento liquidaciones REDSOM» al cargar en el Sheet.';
    }
  }
}

// Guarda Débitos, REDSOM y Fondo CEOT del archivo procesado — se llama solo
// cuando Diferidos se grabó bien en el Sheet.
function impGuardarPendienteArchivo() {
  var p = impPendienteArchivo;
  if (!p) return;
  var resDeb = null, resRedsom = null;
  try { if (p.debs.length) resDeb = guardarDebitosImportados(p.debs, p.periodoHint); } catch (e) { p.debError = e.message; }
  try { if (p.redsom.length) resRedsom = guardarRedsomImportados(p.redsom, p.periodoHint); } catch (e) { p.redsomError = e.message; }
  var resCobro = null;
  try {
    var cobroItems = cobroItemsPendientes(p);
    if (cobroItems.length) resCobro = cobroGuardarLiq(p.periodoKeyArchivo || p.periodoHint, cobroItems, { conservarDpr: true });
  } catch (e) { p.cobroError = e.message; }
  p.resCobro = resCobro;
  if (p.ayud && p.periodoKeyArchivo) {
    var entrada = { osde: p.ayud.osde, dif: p.ayud.dif, detalle: p.ayud.detalle, sinEsp: p.ayud.sinEsp,
      actualizado: new Date().toISOString() };
    // Si el período ya se separa de los cheques, se conserva lo separado
    // (lo escriben OSDE y Colón al grabarse, ver impFondoCeotGuardarCheques).
    if (fondoCeotSepara(document.getElementById('impMes').value)) {
      var previa = {};
      try { previa = (JSON.parse(localStorage.getItem('ceot_ayud_cruzada') || '{}') || {})[p.periodoKeyArchivo] || {}; } catch (e) {}
      entrada.separa = true;
      if (previa.chequeOsde != null) entrada.chequeOsde = previa.chequeOsde;
      if (previa.chequeColon != null) entrada.chequeColon = previa.chequeColon;
    }
    ceotAyudCruzadaGuardarPeriodo(p.periodoKeyArchivo, entrada);
  }
  impMsgsPendienteArchivo(true, resDeb, resRedsom);
}

// ── Importador PDF "FAC" (Factura Clínica Colón — Gastos Generales) ──────
var FAC_SOCIOS_ADSCRIPTOS = ['DE LA COLINA', 'MAZZOLA', 'PERLASCO', 'SOULE', 'LEON'];

// Conceptos esperados en la factura de Colón, uno por línea con columnas Gravado / Exento-No Gravado
// (se suman ambas al extraer — cada concepto usa solo una de las dos, pero cuál varía según el concepto).
var FAC_CONCEPTOS = [
  { label:'Abono Telefónico',            key:'abonoTelefonico' },
  { label:'Gtos.Adm.',                   key:'gtosAdm' },
  { label:'Residuos Patológicos',        key:'residuosPatologicos' },
  { label:'Plan Swiss Medical',          key:'planSwissMedical' },
  { label:'Derechos Adscriptos',         key:'derechosAdscriptos' },
  { label:'Medicamentos y Descartables', key:'medicamentosDescartables' },
  { label:'Recetarios y Fotocopias',     key:'recetariosFotocopias' },
  { label:'Seguro de Mala Praxis SMG',   key:'seguroMalaPraxis' },
  { label:'Retención Centro Médico',     key:'retencionCM' },
  { label:'Contribuciones p/ Gastos',    key:'contribucionesGastos' }
];

function facExtraerImporte(linea) {
  var m = linea.match(/(-?[\d.]+,\d{2})\s*$/);
  return m ? parsearMontoImp(m[1]) : null;
}
function facExtraerParImportes(linea) {
  var m = linea.match(/(-?[\d.]+,\d{2})\s+(-?[\d.]+,\d{2})\s*$/);
  return m ? [parsearMontoImp(m[1]), parsearMontoImp(m[2])] : null;
}

async function facTextoAPaginas(file) {
  var buf = await file.arrayBuffer();
  var pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  var lineas = [];
  for (var p = 1; p <= pdf.numPages; p++) {
    var page = await pdf.getPage(p);
    var content = await page.getTextContent();
    var filas = {};
    content.items.forEach(function(it) {
      var y = Math.round(it.transform[5] / 2) * 2; // agrupa items de la misma fila
      (filas[y] = filas[y] || []).push(it);
    });
    Object.keys(filas).map(Number).sort(function(a,b){ return b-a; }).forEach(function(y) {
      var fila = filas[y].sort(function(a,b){ return a.transform[4]-b.transform[4]; });
      lineas.push(fila.map(function(it){ return it.str; }).join(' ').replace(/\s+/g,' ').trim());
    });
  }
  return lineas.filter(function(l){ return l; });
}

function facWarnBox(list) {
  if (!list.length) return '';
  return '<div style="background:#fef3c7;border:1px solid #92610f;border-radius:7px;padding:8px 10px;' +
    'margin:6px 0;font-size:.72rem;color:#92610f"><strong>⚠ ' + list.length + ' aviso' +
    (list.length > 1 ? 's' : '') + ':</strong><ul style="margin:4px 0 0 16px;padding:0">' +
    list.map(function(w){ return '<li style="margin-bottom:2px">' + w + '</li>'; }).join('') +
    '</ul></div>';
}

function facRenderResumen(d) {
  if (!d.totalFactura && !Object.keys(d.conceptos).length) {
    return '<div style="font-size:.75rem;color:rgba(32,36,31,.5);padding:6px 0">No se pudo extraer ningún dato reconocible de este PDF.</div>';
  }
  var c = d.conceptos;
  // "Resto de descuentos" — solo se muestran, sin ningún cálculo de distribución.
  var rows = [
    ['Abono Telefónico', c.abonoTelefonico],
    ['Gtos.Adm.', c.gtosAdm],
    ['Residuos Patológicos', c.residuosPatologicos],
    ['Medicamentos y Descartables', c.medicamentosDescartables],
    ['Recetarios y Fotocopias', c.recetariosFotocopias],
    ['Seguro de Mala Praxis SMG', c.seguroMalaPraxis],
    ['Retención Centro Médico', c.retencionCM],
    ['Contribuciones p/ Gastos', c.contribucionesGastos],
    ['Subtotal Gravado', d.subtotales.gravado],
    ['Subtotal Exento / No Gravado', d.subtotales.exento],
    ['IVA 21%', d.cargas.iva],
    ['Percepción IIBB', d.cargas.iibb],
    ['TOTAL FACTURA', d.totalFactura]
  ];
  var html = '<div style="font-size:.72rem;color:rgba(32,36,31,.5);margin:4px 0 6px">Factura Colón' +
    (d.facturaNro ? ' Nº <strong>' + d.facturaNro + '</strong>' : '') +
    (d.fecha ? ' — <strong>' + d.fecha + '</strong>' : '') +
    '</div><div class="imp-table-wrap"><table class="imp-table"><tbody>';
  rows.forEach(function(r) {
    if (r[1] === null || r[1] === undefined) return;
    html += '<tr><td style="text-align:left;padding:4px 8px">' + r[0] + '</td>' +
      '<td class="ipt-num">' + fmtImp(r[1]) + '</td></tr>';
  });
  html += '</tbody></table></div>';

  if (c.derechosAdscriptos) {
    var perSocio = Math.abs(c.derechosAdscriptos) / 5;
    html += '<div style="background:#eef2ea;border:1px solid #1f3a2e;border-radius:7px;padding:8px 10px;' +
      'margin-top:6px;font-size:.74rem;color:#1f3a2e"><strong>Derechos Adscriptos:</strong> ' +
      fmtImp(Math.abs(c.derechosAdscriptos)) + ' ÷ 5 socios = ' + fmtImp(perSocio) + ' c/u ÷ cheques diferidos — se aplica ' +
      'automático a ' + FAC_SOCIOS_ADSCRIPTOS.join(' / ') + ' al calcular distribución.</div>';
  }
  if (c.planSwissMedical) {
    html += '<div class="imp-field" style="margin-top:8px">' +
      '<label class="imp-label">Plan Swiss Medical (' + fmtImp(Math.abs(c.planSwissMedical)) +
      ') — descontar a</label>' +
      '<select id="facSwissMedicalDoctor" class="imp-select" onchange="facSwissGuardar(this.value)">' +
      '<option value="">Elegir profesional…</option>' +
      SOCIOS_IMP.map(function(k){ return '<option value="' + k + '">' + k + '</option>'; }).join('') +
      '</select></div>';
  }
  return html;
}

// ── Factura Colón desde el Buzón (r2-7) ──────────────────────────
// El Buzón (js/buzon.js) junta solo los archivos de liquidación de coloncc
// por mes y cuenta (9042P individual / 9008G grupal). Esto lista las
// "Factura al profesional" (tipo FAC), más nueva primero, y la elegida se
// baja del Apps Script y pasa por facCargarPDF() como si se hubiera subido.
function facBuzonLimpiar() {
  var el = document.getElementById('facBuzonPick');
  if (el) el.innerHTML = '';
}
async function facBuzonListar(btn) {
  var el = document.getElementById('facBuzonPick');
  if (!el) return;
  if (typeof bzCargar !== 'function') { el.innerHTML = facWarnBox(['El módulo Buzón no está cargado.']); return; }
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Buscando…'; }
  try {
    var j = buzonDatos || await bzCargar();
    var facs = (j.liq || []).filter(function(l) { return l.tipo === 'FAC'; })
      .sort(function(a, b) { return a.per === b.per ? (a.cta === '9042P' ? -1 : 1) : (a.per < b.per ? 1 : -1); });
    if (!facs.length) {
      el.innerHTML = '<div style="font-size:.74rem;color:rgba(32,36,31,.55);margin-top:6px">El Buzón todavía no tiene facturas de Colón.</div>';
    } else {
      el.innerHTML = '<div style="font-size:.72rem;color:rgba(32,36,31,.55);margin:6px 0 4px">Elegí la factura (la más nueva primero):</div>'
        + '<div style="display:flex;flex-wrap:wrap;gap:6px">' + facs.slice(0, 8).map(function(l, i) {
          var id = l.per + '|' + l.cta + '|' + l.tipo;
          var lbl = bzLiqMesLargo(l.per) + ' · ' + (l.cta === '9042P' ? 'Individual' : l.cta === '9008G' ? 'Grupal' : l.cta);
          return '<button type="button" onclick="facBuzonUsar(\'' + id + '\', this)" style="cursor:pointer;font-family:inherit;font-size:.72rem;font-weight:' + (i === 0 ? '700' : '600') + ';padding:4px 10px;border-radius:14px;border:1px solid ' + (i === 0 ? '#1f3a2e' : 'rgba(32,36,31,.2)') + ';background:' + (i === 0 ? 'rgba(31,58,46,.08)' : '#fff') + ';color:#1f3a2e">' + lbl + '</button>';
        }).join('') + '</div>';
    }
  } catch (e) {
    el.innerHTML = facWarnBox(['No se pudo leer el Buzón: ' + e.message]);
  }
  if (btn) { btn.disabled = false; btn.textContent = '📥 Traer del Buzón'; }
}
async function facBuzonUsar(id, btn) {
  var el = document.getElementById('facBuzonPick');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Bajando…'; }
  try {
    var j = await bzPedir({ accion: 'bzliq', id: id });
    var file = new File([bzB64Blob(j.b64, j.mime || 'application/pdf')], j.name || 'factura-colon.pdf', { type: 'application/pdf' });
    document.getElementById('fileFAC').value = '';
    var p = id.split('|');
    if (el) el.innerHTML = '<div style="font-size:.74rem;color:#16a34a;margin-top:6px">✓ Usando del Buzón: <b>' + bzLiqMesLargo(p[0]) + ' · ' + (p[1] === '9042P' ? 'Individual' : p[1] === '9008G' ? 'Grupal' : p[1]) + '</b> (' + (j.name || 'PDF') + ')</div>';
    await facCargarPDF(file);
  } catch (e) {
    if (el) el.innerHTML = facWarnBox(['No se pudo bajar la factura del Buzón: ' + e.message]);
  }
}
async function facCargarPDF(file) {
  var warnEl = document.getElementById('facWarnings');
  var resEl  = document.getElementById('facResumen');
  if (!file) return;
  if (!window.pdfjsLib) {
    warnEl.innerHTML = facWarnBox(['La librería de lectura de PDF todavía se está cargando — esperá un segundo y volvé a intentar.']);
    return;
  }
  resEl.innerHTML = '<div style="padding:8px 0;color:rgba(32,36,31,.5);font-size:.8rem">Leyendo PDF…</div>';
  warnEl.innerHTML = '';

  var lineas;
  try {
    lineas = await facTextoAPaginas(file);
  } catch (err) {
    resEl.innerHTML = '';
    warnEl.innerHTML = facWarnBox(['No se pudo leer el PDF: ' + err.message]);
    return;
  }

  var d = { facturaNro: null, fecha: null, conceptos: {}, subtotales: { gravado:null, exento:null },
            cargas: { iva:null, iibb:null }, totalFactura: null };
  var warnings = [], extra = [], encontrados = {}, gravadoSum = 0, exentoSum = 0;

  lineas.forEach(function(linea) {
    var mFact = linea.match(/Factura\s*N[ªa°]\s*(\d+\s+\d+)/i);
    if (mFact && !d.facturaNro) d.facturaNro = mFact[1];
    var mFecha = linea.match(/(\d{2}\/\d{2}\/\d{4})/);
    if (mFecha && !d.fecha) d.fecha = mFecha[1];

    if (linea.indexOf('Gravado') === 0)              { d.subtotales.gravado = facExtraerImporte(linea); return; }
    if (linea.indexOf('Exento / No Gravado') === 0)  { d.subtotales.exento  = facExtraerImporte(linea); return; }
    if (linea.indexOf('Impuesto al Valor Agregado') === 0) { d.cargas.iva  = facExtraerImporte(linea); return; }
    if (linea.indexOf('Percepción Ingresos Brutos') === 0) { d.cargas.iibb = facExtraerImporte(linea); return; }
    if (linea.indexOf('TOTAL FACTURA') === 0)        { d.totalFactura = facExtraerImporte(linea); return; }

    var match = null;
    FAC_CONCEPTOS.forEach(function(x) {
      if (!match && linea.indexOf(x.label) === 0) match = x;
    });
    if (match) {
      var par = facExtraerParImportes(linea);
      if (par) {
        d.conceptos[match.key] = par[0] + par[1];
        gravadoSum += par[0]; exentoSum += par[1];
        encontrados[match.key] = true;
      }
      return;
    }

    var par2 = facExtraerParImportes(linea);
    if (par2 && (par2[0] || par2[1])) extra.push(linea);
  });

  // ── Anomalías: estructura ──
  FAC_CONCEPTOS.forEach(function(x) {
    if (!encontrados[x.key]) warnings.push('No se encontró la línea esperada "' + x.label + '".');
  });
  if (d.subtotales.gravado === null) warnings.push('No se encontró el subtotal "Gravado".');
  if (d.subtotales.exento === null)  warnings.push('No se encontró el subtotal "Exento / No Gravado".');
  if (d.cargas.iva === null)  warnings.push('No se encontró "Impuesto al Valor Agregado".');
  if (d.cargas.iibb === null) warnings.push('No se encontró "Percepción Ingresos Brutos".');
  if (d.totalFactura === null) warnings.push('No se encontró "TOTAL FACTURA".');
  extra.forEach(function(l) { warnings.push('Línea nueva no reconocida en el PDF (revisar si hay que sumarla a algún cálculo): "' + l + '"'); });

  function cerca(a, b) { return Math.abs((a||0) - (b||0)) < 1; }
  if (d.subtotales.gravado !== null && !cerca(gravadoSum, d.subtotales.gravado))
    warnings.push('La suma de la columna Gravado no cierra con el subtotal (' + fmtImp(gravadoSum) + ' vs ' + fmtImp(d.subtotales.gravado) + ').');
  if (d.subtotales.exento !== null && !cerca(exentoSum, d.subtotales.exento))
    warnings.push('La suma de la columna Exento/No Gravado no cierra con el subtotal (' + fmtImp(exentoSum) + ' vs ' + fmtImp(d.subtotales.exento) + ').');
  if (d.subtotales.gravado !== null && d.subtotales.exento !== null &&
      d.cargas.iva !== null && d.cargas.iibb !== null && d.totalFactura !== null &&
      !cerca(d.subtotales.gravado + d.subtotales.exento + d.cargas.iva + d.cargas.iibb, d.totalFactura))
    warnings.push('TOTAL FACTURA no cierra con Gravado + Exento + IVA + Percepción IIBB.');

  // ── Anomalías: variación fuerte vs. la última factura cargada ──
  try {
    var prev = JSON.parse(localStorage.getItem('ceot_fac_last') || 'null');
    if (prev) {
      var chk = function(label, curVal, prevVal) {
        if (curVal == null || prevVal == null || !prevVal) return;
        var pct = Math.abs(curVal - prevVal) / Math.abs(prevVal) * 100;
        if (pct > 15) warnings.push(label + ' varió ' + pct.toFixed(0) + '% respecto a la última factura cargada (' +
          fmtImp(Math.abs(prevVal)) + ' → ' + fmtImp(Math.abs(curVal)) + ').');
      };
      chk('Derechos Adscriptos', d.conceptos.derechosAdscriptos, prev.derechosAdscriptos);
      chk('Plan Swiss Medical', d.conceptos.planSwissMedical, prev.planSwissMedical);
      chk('TOTAL FACTURA', d.totalFactura, prev.totalFactura);
    }
  } catch (e) {}

  try {
    localStorage.setItem('ceot_fac_last', JSON.stringify({
      derechosAdscriptos: d.conceptos.derechosAdscriptos, planSwissMedical: d.conceptos.planSwissMedical,
      totalFactura: d.totalFactura, timestamp: Date.now()
    }));
  } catch (e) {}

  window.facParsed = d;
  warnEl.innerHTML = facWarnBox(warnings);
  resEl.innerHTML = facRenderResumen(d);
  facSwissPreseleccionar();
  calcularDistribucionFinal();
}

// Plan Swiss Medical: se recuerda a quién se le descontó la última vez y queda
// elegido solo (localStorage + Sheet, como el resto de las preferencias del importador).
function facSwissGuardar(prof) {
  try { localStorage.setItem(FAC_SWISS_DOCTOR_KEY, prof || ''); } catch (e) {}
  syncPush(FAC_SWISS_DOCTOR_KEY);
}
function facSwissPreseleccionar() {
  var sel = document.getElementById('facSwissMedicalDoctor');
  if (!sel || sel.value) return;
  var prof = '';
  try { prof = localStorage.getItem(FAC_SWISS_DOCTOR_KEY) || ''; } catch (e) {}
  if (prof && sel.querySelector('option[value="' + prof + '"]')) {
    sel.value = prof;
    calcularDistribucionFinal();
  }
}

// Se recalcula sola mientras se tipean los cheques, gastos o se elige el
// profesional de Swiss Medical (ver impInstalarListenersVivos) — ya no hay
// botón "Calcular distribución". No guarda nada: el snapshot de cheques se
// guarda aparte (con demora, impChequesGuardarDiferido) y el Gasto de Equipos
// al cargar los cheques Colón en el Sheet.
function calcularDistribucionFinal() {
  if (!impPendienteArchivo) { impRenderBarraCarga(); return; }
  var totOSDE = SOCIOS_IMP.reduce(function(s,k){ return s+(impOsdeBilling[k]||0); }, 0);
  var totDIF  = SOCIOS_IMP.reduce(function(s,k){ return s+(impDifBilling[k]||0);  }, 0);
  // Fondo de gastos laparoscópicos: lo facturado por los no dueños entra en el
  // total del reparto como si fuera un profesional más, y esa parte de cada
  // cheque queda para el fondo (no se le paga a nadie).
  var fondoOsdeBill = impFondoLap ? (impFondoLap.billOsde || 0) : 0;
  var fondoDifBill  = impFondoLap ? (impFondoLap.billDif  || 0) : 0;
  // Fondo CEOT (ayudantía cruzada): mismo criterio, desde FONDO_CEOT_SEPARA_DESDE.
  var separaCeot = fondoCeotSepara(document.getElementById('impMes').value);
  var ceotOsdeBill = separaCeot ? (impCeotAyudantiaOsde || 0) : 0;
  var ceotDifBill  = separaCeot ? (impCeotAyudantiaDif  || 0) : 0;
  if (totOSDE + fondoOsdeBill <= 0) fondoOsdeBill = 0;
  if (totDIF + fondoDifBill <= 0) fondoDifBill = 0;
  if (totOSDE + fondoOsdeBill + ceotOsdeBill <= 0) ceotOsdeBill = 0;
  if (totDIF + fondoDifBill + ceotDifBill <= 0) ceotDifBill = 0;
  var totOSDEReparto = totOSDE + fondoOsdeBill + ceotOsdeBill, totDIFReparto = totDIF + fondoDifBill + ceotDifBill;
  impFondoCeotChq = separaCeot ? { osde: 0, colon: 0 } : null;

  // OSDE neto por profesional
  var chqOSDE  = parsearMontoImp(document.getElementById('impChqOSDE').value);
  var netoOSDE = chqOSDE * 0.96;
  impOsdeNeto  = {};
  SOCIOS_IMP.forEach(function(k) {
    impOsdeNeto[k] = totOSDEReparto > 0 ? netoOSDE * (impOsdeBilling[k]||0) / totOSDEReparto : 0;
  });
  if (impFondoLap) { impFondoLap.osde = totOSDEReparto > 0 ? netoOSDE * fondoOsdeBill / totOSDEReparto : 0; impFondoLap.colon = 0; impFondoLap.chequesColon = []; }
  if (impFondoCeotChq) impFondoCeotChq.osde = totOSDEReparto > 0 ? netoOSDE * ceotOsdeBill / totOSDEReparto : 0;

  // Colón cheques con fecha. Un cheque con importe y sin fecha válida antes se
  // descartaba en silencio (el total quedaba corto sin ningún aviso): ahora se
  // marca en rojo, se avisa y frena la carga de Colón hasta corregirlo.
  impColonCheques = [];
  impColonInvalidos = [];
  var colonAvisosMes = [];
  var infColon = periodoInfo(document.getElementById('impMesColon').value);
  for (var i = 1; i <= 5; i++) {
    var montoEl = document.getElementById('impChqColon' + i);
    var fechaEl = document.getElementById('impFechaColon' + i);
    if (!montoEl || !fechaEl) continue;
    var monto = parsearMontoImp(montoEl.value);
    var fecha = impFechaNormalizar(fechaEl.value);
    var fechaMal = monto > 0 && !fecha;
    fechaEl.style.borderColor = fechaMal ? '#b13a2c' : '';
    fechaEl.style.background  = fechaMal ? 'rgba(177,58,44,.08)' : '';
    if (fechaMal) impColonInvalidos.push(i);
    if (monto > 0 && fecha) {
      if (infColon && parseInt(fecha.slice(3, 5), 10) !== infColon.idx + 1) colonAvisosMes.push('Colón ' + i + ' (' + fecha + ')');
      var neto = monto * 0.96;
      var d = {};
      SOCIOS_IMP.forEach(function(k) {
        d[k] = totDIFReparto > 0 ? neto * (impDifBilling[k]||0) / totDIFReparto : 0;
      });
      impColonCheques.push({ fecha: fecha, d: d });
      if (impFondoLap) {
        var alFondo = totDIFReparto > 0 ? neto * fondoDifBill / totDIFReparto : 0;
        impFondoLap.colon += alFondo;
        impFondoLap.chequesColon.push({ fecha: fecha, imp: Math.round(alFondo * 100) / 100 });
      }
      if (impFondoCeotChq && totDIFReparto > 0) impFondoCeotChq.colon += neto * ceotDifBill / totDIFReparto;
    }
  }

  // Derechos Adscriptos (PDF FAC importado) — descuento solo a los 5 socios adscriptos,
  // repartido equitativo entre ellos y luego entre sus cheques Colón del mes.
  var facDerechosFootnote = '';
  if (window.facParsed && window.facParsed.conceptos.derechosAdscriptos && impColonCheques.length > 0) {
    var daTotal    = Math.abs(window.facParsed.conceptos.derechosAdscriptos);
    var daPerSocio = daTotal / 5;
    var daPerCheque = daPerSocio / impColonCheques.length;
    impColonCheques.forEach(function(c) {
      FAC_SOCIOS_ADSCRIPTOS.forEach(function(k) {
        if (c.d[k] !== undefined) c.d[k] -= daPerCheque;
      });
    });
    facDerechosFootnote = '<div style="font-size:.65rem;color:#92610f;padding:6px 0 0 8px">⚑ Derechos Adscriptos ' +
      fmtImp(daTotal) + ' ÷ 5 socios = ' + fmtImp(daPerSocio) + ' c/u, repartido en ' + impColonCheques.length +
      ' cheque(s) (' + fmtImp(daPerCheque) + ' c/u) — ya descontado de ' + FAC_SOCIOS_ADSCRIPTOS.join('/') + ' arriba.' +
      (impColonCheques.length !== 5 ? ' <strong>⚠ se calcularon ' + impColonCheques.length + ' cheques, no 5 — revisar.</strong>' : '') +
      '</div>';
  }

  // Plan Swiss Medical (PDF FAC importado) — se descuenta al profesional elegido en el selector;
  // el total se redistribuye entre los 9 restantes, proporcional a su facturación Diferidos del período,
  // repartido luego entre sus cheques Colón del mes (mismo criterio de reparto por cheque que arriba).
  var facSwissFootnote = '';
  var swissTotal = (window.facParsed && window.facParsed.conceptos.planSwissMedical)
    ? Math.abs(window.facParsed.conceptos.planSwissMedical) : 0;
  var swissDoctorEl = document.getElementById('facSwissMedicalDoctor');
  var swissDoctor = swissDoctorEl ? swissDoctorEl.value : '';
  if (swissTotal > 0 && swissDoctor && impColonCheques.length > 0) {
    var swissRestantes = SOCIOS_IMP.filter(function(k){ return k !== swissDoctor; });
    var totDIFRestantes = swissRestantes.reduce(function(s,k){ return s + (impDifBilling[k]||0); }, 0);
    var swissShare = {};
    swissRestantes.forEach(function(k) {
      swissShare[k] = totDIFRestantes > 0 ? swissTotal * (impDifBilling[k]||0) / totDIFRestantes : 0;
    });
    impColonCheques.forEach(function(c) {
      swissRestantes.forEach(function(k) {
        if (c.d[k] !== undefined) c.d[k] -= swissShare[k] / impColonCheques.length;
      });
    });
    facSwissFootnote = '<div style="font-size:.65rem;color:#92610f;padding:6px 0 0 8px">⚑ Plan Swiss Medical ' +
      fmtImp(swissTotal) + ' descontado a ' + swissDoctor + ', redistribuido proporcional a facturación ' +
      'Diferidos entre los 9 restantes, repartido en ' + impColonCheques.length + ' cheque(s).</div>';
  } else if (swissTotal > 0 && !swissDoctor) {
    facSwissFootnote = '<div style="font-size:.65rem;color:#b13a2c;padding:6px 0 0 8px">⚠ Plan Swiss Medical ' +
      fmtImp(swissTotal) + ' detectado en la factura pero no se eligió a qué profesional descontarlo — no se aplicó ningún descuento.</div>';
  }

  // Otros gastos del mes (plantillas de GASTOS_EXTRA_DEFAULT) — mismo criterio
  // que Derechos Adscriptos/Swiss arriba: se reparte en partes iguales entre
  // los profesionales de la plantilla, y esa parte se reparte a su vez entre
  // sus cheques Colón del mes. Reemplaza el "Equipo laparoscopia" que antes
  // estaba hardcodeado a 3 socios fijos en el código.
  var gastosExtraFootnote = '';
  // Detalle de los gastos asignados exactamente al grupo Storz (Deganutti/
  // Trivellini/Corelich) — para el historial de Gasto de Equipos (ver abajo,
  // después de "Render resultado"). Cualquier gasto futuro que se agregue a
  // ese mismo trío (no solo "Storz" por nombre) entra acá automáticamente.
  var gastosExtraDetalleEquipo = [];
  if (impColonCheques.length > 0) {
    GASTOS_EXTRA_DEFAULT.forEach(function(g) {
      var inputEl = document.getElementById('impGastoExtra_' + g.id);
      var importe = inputEl ? Math.abs(parsearMontoImp(inputEl.value)) : 0;
      if (!importe || !g.socios || !g.socios.length) return;
      var perSocio  = importe / g.socios.length;
      var perCheque = perSocio / impColonCheques.length;
      impColonCheques.forEach(function(c) {
        g.socios.forEach(function(k) {
          if (c.d[k] !== undefined) c.d[k] -= perCheque;
        });
      });
      gastosExtraFootnote += '<div style="font-size:.65rem;color:#92610f;padding:2px 0 6px 8px">⚑ ' + escAttr(g.concepto) + ' ' +
        fmtImp(importe) + ' ÷ ' + g.socios.length + ' socio(s) (' + g.socios.join('/') + ') = ' + fmtImp(perSocio) +
        ' c/u, repartido en ' + impColonCheques.length + ' cheque(s) (' + fmtImp(perCheque) + ' c/u).</div>';
      if (transfFamMismoGrupo(g.socios, GASEQ_SOCIOS_CEOT)) {
        gastosExtraDetalleEquipo.push({ concepto: g.concepto, importe: importe });
      }
    });
  }

  // Gasto de Equipos (Storz) — historial del mes (ver gastoEquipoGuardarMes).
  // Se calcula acá pero se guarda al cargar los cheques Colón en el Sheet
  // (impGastoEquipoGuardarPendiente): sin cheques los gastos extra no se
  // aplican, y guardar en ese momento pisaba el mes con gasto $0.
  impGastoEquipoPendiente = {
    mes: document.getElementById('impMes').value,
    datos: {
      gasto: gastosExtraDetalleEquipo.reduce(function(s, g) { return s + g.importe; }, 0),
      gastoDetalle: gastosExtraDetalleEquipo,
      // Con el fondo activo, lo de los no dueños ya no lo recuperan los dueños.
      recuperadoOsde: (impFondoLap ? 0 : gasEqAjenoOsde) + (bill ? bill.gasEqPropioOsde : 0),
      recuperadoDif: (impFondoLap ? 0 : gasEqAjenoDif) + (bill ? bill.gasEqPropioDif : 0),
      alFondoLap: impFondoLap ? (gasEqAjenoOsde + gasEqAjenoDif) : 0,
      recuperadoArt: impArtGasEquipo || 0
    }
  };

  // Render resultado
  var totColon = {};
  SOCIOS_IMP.forEach(function(k) {
    totColon[k] = impColonCheques.reduce(function(s,c){ return s+(c.d[k]||0); }, 0);
  });

  var sumOSDE = 0, sumDIF = 0;
  var html = '<div class="imp-table-wrap"><table class="imp-table"><thead><tr>' +
    '<th style="text-align:left">Profesional</th><th>OSDE neto</th><th>Total Colón</th><th>Total neto</th>' +
    '</tr></thead><tbody>';
  SOCIOS_IMP.forEach(function(k) {
    var osde = impOsdeNeto[k]||0, col = totColon[k]||0, tot = osde + col;
    sumOSDE += osde; sumDIF += col;
    html += '<tr><td class="ipt-name">' + k + '</td>' +
      '<td class="ipt-num">' + fmtImp(osde) + '</td>' +
      '<td class="ipt-num">' + fmtImp(col) + '</td>' +
      '<td class="ipt-num" style="font-weight:800;color:#20241f">' + fmtImp(tot) + '</td></tr>';
  });
  html += '<tr style="background:rgba(32,36,31,.04);border-top:2px solid rgba(32,36,31,.15)">' +
    '<td style="padding:6px 10px;font-weight:800">TOTAL</td>' +
    '<td class="ipt-num" style="font-weight:700">' + fmtImp(sumOSDE) + '</td>' +
    '<td class="ipt-num" style="font-weight:700">' + fmtImp(sumDIF) + '</td>' +
    '<td class="ipt-num" style="font-weight:800;color:#20241f">' + fmtImp(sumOSDE+sumDIF) + '</td></tr>';
  html += '</tbody></table></div>';
  var ayudantiaCruzadaFootnote = ayudantiaCruzadaFootnoteDivHtml(impCeotAyudantiaOsde, impCeotAyudantiaDif, impCeotAyudantiaDetalle, impCeotAyudantiaSinEspDetalle);
  var chequesFootnote = '';
  if (impColonInvalidos.length) {
    chequesFootnote += '<div style="font-size:.7rem;color:#b13a2c;font-weight:700;padding:6px 8px;margin-top:6px;background:rgba(177,58,44,.08);border-radius:6px">⚠ '
      + impColonInvalidos.map(function(n) { return 'Colón ' + n; }).join(', ')
      + ' tiene importe pero falta la fecha (DD/MM) — no se cuenta hasta completarla.</div>';
  }
  if (colonAvisosMes.length && infColon) {
    chequesFootnote += '<div style="font-size:.68rem;color:#92610f;padding:6px 8px;margin-top:6px;background:#fef3c7;border-radius:6px">⚑ '
      + colonAvisosMes.join(', ') + ': la fecha no es de ' + infColon.labelLargo
      + ' (mes de depósito elegido). Si el cheque es de otro mes, el Sheet no va a encontrar su columna.</div>';
  }
  var hayCheques = chqOSDE > 0 || impColonCheques.length > 0 || impColonInvalidos.length > 0;
  var fondoLapFootnote = '';
  if (impFondoCeotChq && (impFondoCeotChq.osde || impFondoCeotChq.colon)) {
    fondoLapFootnote += '<div style="font-size:.68rem;color:#1c4f7a;padding:6px 8px;margin-top:6px;background:#e0efff;border-radius:6px;font-weight:600">🏛 Fondo CEOT (ayudantía cruzada): '
      + fmtImp(impFondoCeotChq.osde + impFondoCeotChq.colon) + ' (OSDE ' + fmtImp(impFondoCeotChq.osde) + ' + Colón ' + fmtImp(impFondoCeotChq.colon)
      + ') se separa de los cheques antes del reparto y no se le paga a nadie. Se registra en el Fondo CEOT al cargar en el Sheet.</div>';
  }
  if (impFondoLap && (impFondoLap.osde || impFondoLap.colon)) {
    fondoLapFootnote = '<div style="font-size:.68rem;color:#166534;padding:6px 8px;margin-top:6px;background:#dcfce7;border-radius:6px;font-weight:600">🩺 Fondo de gastos laparoscópicos: '
      + fmtImp(impFondoLap.osde + impFondoLap.colon) + ' (OSDE ' + fmtImp(impFondoLap.osde) + ' + Colón ' + fmtImp(impFondoLap.colon)
      + ') — es la parte de los cheques del gasto de equipo de los no dueños; no se le paga a nadie (por eso el TOTAL de arriba da menos que los cheques). Se registra en el fondo al cargar en el Sheet.</div>';
  }
  document.getElementById('impResultBody').innerHTML = html + chequesFootnote + facDerechosFootnote + facSwissFootnote + gastosExtraFootnote + ayudantiaCruzadaFootnote + fondoLapFootnote;
  document.getElementById('impResultados').style.display = hayCheques ? 'block' : 'none';
  impRenderBarraCarga();
}

// "1509" → "15/09", "1/9" → "01/09". Devuelve '' si no es una fecha DD/MM válida.
function impFechaNormalizar(v) {
  var m = String(v || '').trim().match(/^(\d{1,2})\/(\d{1,2})$/);
  if (!m) return '';
  var d = parseInt(m[1], 10), mm = parseInt(m[2], 10);
  if (d < 1 || d > 31 || mm < 1 || mm > 12) return '';
  return String(d).padStart(2, '0') + '/' + String(mm).padStart(2, '0');
}
// Mientras se tipea: solo números y la barra; después de 2 dígitos se pone la
// barra sola ("1509" → "15/09"). Si se escribe la barra a mano, se respeta.
function impFechaAutoFormato(el) {
  var v = el.value.replace(/[^\d\/]/g, '');
  if (v.indexOf('/') === -1 && v.length > 2) v = v.slice(0, 2) + '/' + v.slice(2, 4);
  if (v !== el.value) el.value = v;
}

// Escucha (delegado, una sola vez) todo lo que cambia el resultado: cheques,
// fechas, gastos del mes, Swiss Medical, mes de depósito, totales ART y CM.
var _impListenersListos = false, _impRecalcTimer = null, _impChqHistTimer = null, _impCMTimer = null;
function impInstalarListenersVivos() {
  if (_impListenersListos) return;
  var modal = document.getElementById('importModal');
  if (!modal) return;
  _impListenersListos = true;
  modal.addEventListener('input', function(ev) {
    var id = (ev.target && ev.target.id) || '';
    if (/^impFechaColon\d$/.test(id)) impFechaAutoFormato(ev.target);
    if (id === 'impChqOSDE' || /^impChqColon\d$/.test(id) || /^impFechaColon\d$/.test(id) || id.indexOf('impGastoExtra_') === 0) {
      clearTimeout(_impRecalcTimer);
      _impRecalcTimer = setTimeout(calcularDistribucionFinal, 250);
      if (id.indexOf('impGastoExtra_') !== 0) {
        clearTimeout(_impChqHistTimer);
        _impChqHistTimer = setTimeout(function() { impChequesGuardarPeriodo(impPeriodoActual); }, 1500);
      }
    }
    if (id === 'impCMTotalReal') {
      clearTimeout(_impCMTimer);
      _impCMTimer = setTimeout(procesarCentroMedico, 400);
    }
  });
  modal.addEventListener('focusout', function(ev) {
    var id = (ev.target && ev.target.id) || '';
    if (/^impFechaColon\d$/.test(id)) {
      var n = impFechaNormalizar(ev.target.value);
      if (n && n !== ev.target.value) { ev.target.value = n; calcularDistribucionFinal(); }
    }
  });
  modal.addEventListener('change', function(ev) {
    var id = (ev.target && ev.target.id) || '';
    if (id === 'facSwissMedicalDoctor' || id === 'impMesColon') {
      impMesAvisoActualizar();
      calcularDistribucionFinal();
    }
    if (id === 'impMesCM') impRenderBarraCarga();
  });
}

// ══════ CARGAR EN EL SHEET — un solo botón para todo ══════
// Antes había 4 botones (Diferidos, OSDE, Colón, CM), cada uno con su backup y
// su "Deshacer", y Diferidos además se grababa solo al subir el archivo. Ahora
// una lista (siempre visible abajo del modal) muestra qué está listo para
// grabar y en qué pestaña; se destilda lo que no se quiera y un solo click
// graba todo. "Deshacer" restaura todo lo de esa carga junto.
function impItemsCarga() {
  var items = [];
  var mes = document.getElementById('impMes').value;
  var mesColon = document.getElementById('impMesColon').value;
  var mesCM = document.getElementById('impMesCM').value;
  var p = impPendienteArchivo;

  var totDif = SOCIOS_IMP.reduce(function(s, k) { return s + (impDifBilling[k] || 0); }, 0);
  items.push({ tipo: 'diferidos', label: 'Diferidos', mes: mes,
    listo: !!p,
    detalle: p ? ('pestaña ' + periodoNombre(mes) + ' · ' + fmtImp(totDif) + ' · + Débitos, REDSOM y Fondo CEOT')
               : 'falta subir el archivo CEOT' });

  var totOsde = Object.keys(impOsdeNeto).reduce(function(s, k) { return s + (impOsdeNeto[k] || 0); }, 0);
  items.push({ tipo: 'osde', label: 'OSDE', mes: mes,
    listo: !!p && totOsde > 0,
    detalle: !p ? 'falta subir el archivo CEOT' : (totOsde > 0 ? ('pestaña ' + periodoNombre(mes) + ' · neto ' + fmtImp(totOsde)) : 'falta el cheque OSDE') });

  var totColon = impColonCheques.reduce(function(s, c) {
    return s + Object.keys(c.d).reduce(function(t, k) { return t + (c.d[k] || 0); }, 0);
  }, 0);
  var colonDet;
  if (!p) colonDet = 'falta subir el archivo CEOT';
  else if (impColonInvalidos.length) colonDet = 'falta la fecha de ' + impColonInvalidos.map(function(n) { return 'Colón ' + n; }).join(', ');
  else if (!impColonCheques.length) colonDet = 'faltan los cheques';
  else colonDet = 'pestaña ' + periodoNombre(mesColon) + ' · ' + impColonCheques.length + ' cheque(s) ('
    + impColonCheques.map(function(c) { return c.fecha; }).join(', ') + ') · neto ' + fmtImp(totColon);
  items.push({ tipo: 'dist', label: 'Cheques Colón', mes: mesColon,
    listo: !!p && impColonCheques.length > 0 && !impColonInvalidos.length, detalle: colonDet });

  // CM: además de los CSV, exige el importe real acreditado (los CSV solo dan el %).
  var hayCM = Object.keys(impCMTotales).length > 0;
  var cmReal = parsearMontoImp(document.getElementById('impCMTotalReal').value);
  items.push({ tipo: 'cm', label: 'Centro Médico', mes: mesCM,
    listo: hayCM && cmReal > 0,
    detalle: !hayCM ? 'faltan los CSV de CM' : (cmReal > 0 ? ('acredita ' + periodoNombre(mesCM) + ' · ' + fmtImp(cmReal))
                                                              : 'falta el total real acreditado') });
  return items;
}

function impRenderBarraCarga() {
  var wrap = document.getElementById('impCargaItems');
  var btn = document.getElementById('btnCargarTodo');
  if (!wrap || !btn) return;
  var items = impItemsCarga();
  var n = 0;
  wrap.innerHTML = items.map(function(it) {
    var marcado = it.listo && !impCargaExcluidos[it.tipo];
    if (marcado) n++;
    return '<label class="imp-carga-item' + (it.listo ? '' : ' imp-carga-off') + '">'
      + '<input type="checkbox"' + (marcado ? ' checked' : '') + (it.listo ? '' : ' disabled')
      + ' onchange="impCargaExcluidos[\'' + it.tipo + '\'] = !this.checked; impRenderBarraCarga()">'
      + '<span><b>' + it.label + '</b> <span class="imp-carga-det">— ' + it.detalle + '</span></span></label>';
  }).join('');
  btn.disabled = !n;
  btn.textContent = n ? ('⬆ Cargar en el Sheet (' + n + ')') : '⬆ Cargar en el Sheet';
}

function impPayloadCarga(tipo) {
  if (tipo === 'diferidos') return { valores: impDifBilling };
  if (tipo === 'osde')      return { valores: impOsdeNeto };
  if (tipo === 'dist')      return { cheques: impColonCheques };
  if (tipo === 'cm')        return { valores: impCMTotales };
  return {};
}

async function impEscribirSheet(tipo, mes, payload) {
  // El CEM se graba en la columna de la liquidación, no en la de acreditación.
  if (tipo === 'cm') mes = await cmClaveSheet(mes);
  var url = LIQUIDACION_ENDPOINT + '?action=import&tipo=' + tipo + '&mes=' + mes;
  if (payload.cheques) url += '&cheques=' + encodeURIComponent(JSON.stringify(payload.cheques));
  else                 url += '&valores=' + encodeURIComponent(JSON.stringify(payload.valores || {}));
  return await (await fetch(authURL(url))).json();
}

async function cargarTodoEnSheet() {
  var items = impItemsCarga().filter(function(it) { return it.listo && !impCargaExcluidos[it.tipo]; });
  if (!items.length) return;
  var msgEl = document.getElementById('impSheetMsg');
  var undoArea = document.getElementById('impUndoArea');
  var btn = document.getElementById('btnCargarTodo');
  btn.disabled = true;
  undoArea.style.display = 'none';
  msgEl.className = 'imp-sheet-msg';
  msgEl.textContent = 'Guardando backup…';

  // Backups (lo que hay hoy en el Sheet, para Deshacer) — en paralelo.
  var backups = await Promise.all(items.map(function(it) {
    return (it.tipo === 'cm' ? cmClaveSheet(it.mes) : Promise.resolve(it.mes))
      .then(function(mesSheet) { return fetch(authURL(LIQUIDACION_ENDPOINT + '?action=leer&tipo=' + it.tipo + '&mes=' + mesSheet)); })
      .then(function(r) { return r.json(); })
      .then(function(d) { return d && d.ok ? (d.valores || d.cheques || (it.tipo === 'dist' ? [] : {})) : null; })
      .catch(function() { return null; });
  }));

  // Escrituras de a una (misma planilla).
  var lineas = [], hayError = false, undo = [];
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    msgEl.textContent = 'Cargando ' + it.label + '… (' + (i + 1) + '/' + items.length + ')';
    try {
      var data = await impEscribirSheet(it.tipo, it.mes, impPayloadCarga(it.tipo));
      if (data.ok && (data.escritos || 0) > 0) {
        var noEnc = data.chequesNoEncontrados || [];
        if (noEnc.length) {
          hayError = true;
          lineas.push('⚠ ' + it.label + ' (' + periodoNombre(it.mes) + '): ' + data.escritos + ' celdas, pero NO encontré columna para '
            + noEnc.join(', ') + ' — columnas del Sheet: ' + (data.columnasDisponibles || []).join(', '));
        } else {
          lineas.push('✓ ' + it.label + ' (' + periodoNombre(it.mes) + '): ' + data.escritos + ' celdas');
        }
        // Los gastos a destiempo restados de estos cheques se acaban de pisar.
        var gdLote = null;
        if (it.tipo === 'dist' || it.tipo === 'cm') {
          gdLote = gdMarcarPisados(it.tipo, it.mes, impColonCheques.map(function(c) { return c.fecha; })
            .filter(function(f) { return noEnc.map(tsFechaDM).indexOf(tsFechaDM(f)) === -1; }));
        }
        if (backups[i] !== null) undo.push({ tipo: it.tipo, mes: it.mes, label: it.label, data: backups[i], gdLote: gdLote });
        impPostCarga(it);
        if (it.tipo === 'cm') {
          msgEl.textContent = 'Verificando el Centro Médico en el panel…';
          var avisoCM = await impVerificarCM(it.mes);
          if (avisoCM) { hayError = true; lineas.push(avisoCM); }
        }
      } else if (data.ok) {
        hayError = true;
        lineas.push('⚠ ' + it.label + ' (' + periodoNombre(it.mes) + '): 0 celdas escritas — revisá que el mes/fecha coincida con las columnas de esa pestaña');
      } else {
        hayError = true;
        lineas.push('✗ ' + it.label + ': ' + (data.error || 'Error'));
      }
    } catch (err) {
      hayError = true;
      lineas.push('✗ ' + it.label + ': ' + err.message);
    }
  }
  msgEl.innerHTML = lineas.map(function(l) { return '<div>' + escAttr(l) + '</div>'; }).join('');
  document.getElementById('impGdAviso').innerHTML = gdPerdidosAvisoHtml(true);
  msgEl.className = 'imp-sheet-msg ' + (hayError ? 'imp-err' : 'imp-ok');
  impUndoLista = undo;
  if (undo.length) {
    document.getElementById('impUndoLabel').textContent = undo.map(function(u) { return u.label + ' ' + periodoNombre(u.mes); }).join(', ');
    undoArea.style.display = 'block';
  }
  impRenderBarraCarga();
}

// Relee la planilla y controla que el panel muestre en ese período lo que se
// acaba de cargar. Devuelve un aviso, o '' si está bien.
async function impVerificarCM(mes) {
  try {
    if (typeof CEM_CRUDO_CACHE !== 'undefined') delete CEM_CRUDO_CACHE[mes];
    var data = await (await fetch(authURL(LIQUIDACION_ENDPOINT))).json();
    if (data.error) throw new Error(data.error);
    var ve = cmDelPanel(data, mes);
    if (typeof cargarLiquidacionRemota === 'function') cargarLiquidacionRemota();
    if (cmIguales(ve, impCMTotales)) return '';
    var suma = ve ? Object.keys(ve).reduce(function(s, k) { return s + (parseFloat(ve[k]) || 0); }, 0) : 0;
    return '⚠ Centro Médico: se grabó, pero el panel muestra ' + (ve ? fmtImp(suma) : 'pendiente') + ' en ' + periodoNombre(mes) + '. Revisá la planilla antes de distribuir.';
  } catch (e) {
    return '⚠ Centro Médico: se grabó, pero no pude controlar cómo lo muestra el panel (' + e.message + '). Actualizá y revisá ' + periodoNombre(mes) + ' antes de distribuir.';
  }
}

// Lo que se guarda en el panel cuando cada cosa se grabó bien en el Sheet.
function impPostCarga(it) {
  if (it.tipo === 'diferidos') {
    impGuardarPendienteArchivo();
    try { localStorage.setItem(IMP_ULTIMO_MES_KEY, it.mes); } catch (e) {}
    syncPush(IMP_ULTIMO_MES_KEY);
  }
  if (it.tipo === 'osde' || it.tipo === 'dist') impChequesGuardarPeriodo(impPeriodoActual);
  if (it.tipo === 'dist') impGastoEquipoGuardarPendiente();
  if (it.tipo === 'osde' || it.tipo === 'dist') impFondoLapGuardar(it.tipo);
  if (it.tipo === 'osde' || it.tipo === 'dist') impFondoCeotGuardarCheques(it.tipo);
}

// Fondo CEOT: lo separado de los cheques se agrega al período del Fondo CEOT
// (el que escribió impGuardarPendienteArchivo al grabar Diferidos).
function impFondoCeotGuardarCheques(tipo) {
  var p = impPendienteArchivo;
  if (!p || !p.periodoKeyArchivo || !fondoCeotSepara(document.getElementById('impMes').value)) return;
  try {
    var raw = localStorage.getItem('ceot_ayud_cruzada');
    if (raw) CEOT_AYUD_CRUZADA = ceotAyudCruzadaMerge_(CEOT_AYUD_CRUZADA, JSON.parse(raw) || {});
  } catch (e) {}
  var e = Object.assign({}, CEOT_AYUD_CRUZADA[p.periodoKeyArchivo] || {});
  if (!e.actualizado && p.ayud) { e.osde = p.ayud.osde; e.dif = p.ayud.dif; e.detalle = p.ayud.detalle; e.sinEsp = p.ayud.sinEsp; }
  var f = impFondoCeotChq || { osde: 0, colon: 0 };
  e.separa = true;
  if (tipo === 'osde') e.chequeOsde = Math.round(f.osde * 100) / 100;
  else e.chequeColon = Math.round(f.colon * 100) / 100;
  e.actualizado = new Date().toISOString();
  ceotAyudCruzadaGuardarPeriodo(p.periodoKeyArchivo, e);
}

// Fondo de gastos laparoscópicos: lo que se separó de los cheques se registra
// al grabarlos en el Sheet (OSDE y Colón por separado). Si el mes se reimporta
// sin el fondo y ya tenía un ingreso, queda pisado en cero (como el Fondo CEOT).
function impFondoLapGuardar(tipo) {
  if (typeof flapGuardarIngreso !== 'function') return;
  var mes = document.getElementById('impMes').value;
  var ya = (flapCargar().periodos || {})[mes];
  if (!impFondoLap && !ya) return;
  var f = impFondoLap || { billOsde: 0, billDif: 0, porProf: {}, osde: 0, colon: 0, chequesColon: [] };
  var redondo = function(n) { return Math.round((n || 0) * 100) / 100; };
  var datos = { billOsde: redondo(f.billOsde), billDif: redondo(f.billDif), porProf: {} };
  Object.keys(f.porProf || {}).forEach(function(k) { datos.porProf[k] = redondo(f.porProf[k]); });
  if (tipo === 'osde') datos.osde = redondo(f.osde);
  else { datos.colon = redondo(f.colon); datos.chequesColon = f.chequesColon || []; datos.mesColon = document.getElementById('impMesColon').value; }
  flapGuardarIngreso(mes, datos);
}

function impGastoEquipoGuardarPendiente() {
  var g = impGastoEquipoPendiente;
  if (!g || !g.mes) return;
  gastoEquipoGuardarMes(g.mes, g.datos);
  var el = document.getElementById('gastoEquipoBody');
  if (el) el.innerHTML = gastoEquipoSectionHtml();
}

// Formato B (CSV de CEM) trae el importe ya escalado con "." como separador decimal
// (ej. "83241.00", "397156.14") — NO en centavos como el Formato A. Si SheetJS lo lee
// como number, se usa tal cual; si llega como string, se parsea como decimal con punto
// (no con la convención argentina de parsearMontoImp, que asumiría "." como miles).
function parsearImporteCM(v) {
  if (typeof v === 'number') return v;
  if (!v) return 0;
  var s = String(v).trim().replace(/[^0-9.\-]/g, '');
  return parseFloat(s) || 0;
}

async function procesarCentroMedico() {
  var files = document.getElementById('fileCM').files;
  var errEl = document.getElementById('impCMError');
  errEl.style.display = 'none';
  if (!files.length) {
    impCMTotales = {};
    document.getElementById('impCMResultados').style.display = 'none';
    impRenderBarraCarga();
    return;
  }

  var totales = {};
  SOCIOS_IMP.forEach(function(k){ totales[k] = 0; });
  // Garmendia (MAPE 50796362) u otro profesional mapeado fuera de SOCIOS_IMP:
  // si su MAPE aparece en el CSV, el importe se le atribuye a esa persona.
  Object.keys(MAPE_MAP).forEach(function(m){ if (totales[MAPE_MAP[m]] === undefined) totales[MAPE_MAP[m]] = 0; });

  try {
    for (var f = 0; f < files.length; f++) {
      var rows = await leerXLSX(files[f]);
      for (var r = 0; r < rows.length; r++) {
        var row = rows[r];
        if (!row) continue;
        // Formato A: col N(13)=matrícula. El importe puede venir en col Q(16) o en
        // col R(17) según el rubro de esa línea (ej. rubro 121801 factura por R en vez
        // de Q) — confirmado por Marcelo (30/09/2026): las dos son honorarios reales
        // del profesional, se suman. Los valores ya vienen en pesos con "." decimal
        // (nunca en centavos) — sin dividir por nada.
        var mapeA = String(row[13] || '').trim();
        var profA = MAPE_MAP[mapeA];
        if (profA) {
          var valA = parsearImporteCM(row[16]) + parsearImporteCM(row[17]);
          totales[profA] += valA;
          continue;
        }
        // Formato B: col H(7)=matrícula, col J(9)=importe
        var mapeB = String(row[7] || '').trim();
        var profB = MAPE_MAP[mapeB];
        if (profB) {
          var vB = row[9];
          var valB = parsearImporteCM(vB);
          totales[profB] += valB;
        }
      }
    }

    // Total real depositado (opcional): si se carga, se usa como el "cheque" real y se
    // prorratea entre los profesionales según el % que cada uno sacó de los CSV — mismo
    // criterio que ya se usa para el cheque OSDE/Colón (el archivo da el %, el depósito
    // real da el monto a repartir).
    // SOCIOS_IMP + cualquier profesional mapeado (ej. Garmendia) que tenga importe en el CSV
    var profsCM = SOCIOS_IMP.concat(Object.keys(totales).filter(function(k){
      return SOCIOS_IMP.indexOf(k) < 0 && (totales[k] || 0) > 0;
    }));

    var totalCSV = profsCM.reduce(function(s,k){ return s+(totales[k]||0); }, 0);
    var totalReal = parsearMontoImp(document.getElementById('impCMTotalReal').value);
    var usarTotalReal = totalReal > 0 && totalCSV > 0;

    var montos = {};
    profsCM.forEach(function(k) {
      montos[k] = usarTotalReal ? totalReal * (totales[k]||0) / totalCSV : (totales[k]||0);
    });
    impCMTotales = montos;
    var total = profsCM.reduce(function(s,k){ return s+(montos[k]||0); }, 0);

    var tbody = document.getElementById('impCMBody');
    tbody.innerHTML = '';
    profsCM.forEach(function(k) {
      var imp = montos[k]||0;
      var pct = total > 0 ? (imp/total*100) : 0;
      var tr = document.createElement('tr');
      tr.innerHTML = '<td class="ipt-name">' + k + '</td>' +
        '<td class="ipt-num">' + fmtImp(imp) + '</td>' +
        '<td class="ipt-num">' + pct.toFixed(2) + '%</td>';
      tbody.appendChild(tr);
    });
    var tf = document.createElement('tr');
    tf.style.cssText = 'background:rgba(32,36,31,.04);border-top:2px solid #e5e7eb';
    tf.innerHTML = '<td style="padding:6px 10px;font-weight:800">TOTAL</td>' +
      '<td class="ipt-num" style="font-weight:700">' + fmtImp(total) + '</td>' +
      '<td class="ipt-num" style="font-weight:700">100%</td>';
    tbody.appendChild(tf);

    var notaTotal = document.getElementById('impCMNotaTotal');
    notaTotal.innerHTML = usarTotalReal
      ? '💰 Usando total real acreditado: ' + fmtImp(totalReal) + ' (los CSV sumaban ' + fmtImp(totalCSV) + ', prorrateado por %).'
      : '<span style="color:#b13a2c;font-weight:700">⚠ Falta el total real acreditado: por ahora se muestra la suma de los CSV ('
        + fmtImp(totalCSV) + '). Cargalo arriba para poder grabar CM en el Sheet.</span>';

    document.getElementById('impCMResultados').style.display = 'block';
  } catch(err) {
    impCMTotales = {};
    errEl.textContent = 'Error procesando CM: ' + err.message;
    errEl.style.display = 'block';
  }
  impRenderBarraCarga();
}

async function deshacerImport() {
  if (!impUndoLista.length) return;
  var msgEl    = document.getElementById('impSheetMsg');
  var undoArea = document.getElementById('impUndoArea');
  msgEl.textContent = 'Deshaciendo…';
  msgEl.className   = 'imp-sheet-msg';
  undoArea.style.display = 'none';
  // Al revés del orden en que se grabó.
  var pendientes = impUndoLista.slice().reverse(), fallidos = [], lineas = [];
  for (var i = 0; i < pendientes.length; i++) {
    var u = pendientes[i];
    try {
      var data = await impEscribirSheet(u.tipo, u.mes, u.tipo === 'dist' ? { cheques: u.data } : { valores: u.data });
      if (data.ok) {
        lineas.push('✓ ' + u.label + ' (' + periodoNombre(u.mes) + ') restaurado');
        if (u.gdLote) gdRestaurarLote(u.gdLote);
      }
      else { fallidos.push(u); lineas.push('✗ ' + u.label + ': ' + (data.error || 'error al deshacer')); }
    } catch (err) {
      fallidos.push(u); lineas.push('✗ ' + u.label + ': ' + err.message);
    }
  }
  impUndoLista = fallidos.reverse();
  document.getElementById('impGdAviso').innerHTML = gdPerdidosAvisoHtml(true);
  msgEl.innerHTML = lineas.map(function(l) { return '<div>' + escAttr(l) + '</div>'; }).join('')
    + '<div style="font-size:.7rem;color:rgba(32,36,31,.5)">Débitos, REDSOM, Fondo CEOT y Fondo laparoscópico no se deshacen: se corrigen reimportando.</div>';
  msgEl.className = 'imp-sheet-msg ' + (fallidos.length ? 'imp-err' : 'imp-ok');
  if (fallidos.length) {
    document.getElementById('impUndoLabel').textContent = fallidos.map(function(u) { return u.label; }).join(', ');
    undoArea.style.display = 'block';
  }
}
