// ═══════════════════════════════════════════════════════════════════
// admin-home.js — extraído de index.html.
// Home de accesos del admin + fondo animado retro + checklist mensual
// + pendientes admin. Solo definiciones (se carga antes del principal).
// ═══════════════════════════════════════════════════════════════════

// ══════ ADMIN HOME ═══════════════════════════════════════════════

var homeSearchQ = "";
var homeSearchCat = "Todos";
var USAGE_COUNT = {};

// ── Las categorías del panel ──────────────────────────────────────
// Una sola taxonomía para módulos Y accesos. Antes convivían tres: el `cat`
// de cada módulo (que solo pintaba el color del mosaico), los grupos
// Honorarios/Gestión de la home, y el `cat` de los accesos — que era el único
// que filtraba, así que tocar "Finanzas" escondía los 7 módulos financieros.
// Las cinco de aca valen para todo: agrupan, filtran y dan el color.
// "El mes" es el circuito del checklist (01-10, 10-20, 20-30). Transferencias,
// Débitos y Facturas caen en los tres tramos, por eso la categoría es el mes
// entero y no un tramo.
var ADM_HOME_CATS = [
  { k:"mes",     t:"El mes",        c:"rgba(29,158,117,0.9)",  tile:"rgba(29,158,117,0.22)" },
  { k:"gente",   t:"Personal",        c:"rgba(127,119,221,0.9)", tile:"rgba(127,119,221,0.22)" },
  { k:"casa",    t:"Casa y gastos", c:"rgba(216,90,48,0.9)",   tile:"rgba(216,90,48,0.22)" },
  { k:"clinica", t:"Clínica",       c:"rgba(55,138,221,0.9)",  tile:"rgba(55,138,221,0.22)" },
  { k:"sistema", t:"Sistema",       c:"rgba(32,36,31,0.45)",   tile:"rgba(32,36,31,0.1)" }
];
// Lo que no se reconoce cae en Sistema en vez de desaparecer de la home.
function admHomeCat(k) {
  for (var i = 0; i < ADM_HOME_CATS.length; i++) if (ADM_HOME_CATS[i].k === k) return ADM_HOME_CATS[i];
  return ADM_HOME_CATS[ADM_HOME_CATS.length - 1];
}
function admHomeCatColor(k) { return admHomeCat(k).tile; }

// ── Sub-pestañas ──────────────────────────────────────────────────
// Los módulos del mismo tema comparten una tira arriba del contenido en vez de
// un mosaico cada uno en la home. Cada uno conserva su propia función de
// render y su botón del menú lateral: lo que se unifica es cómo se llega.
// La tira vive en #adm-subtabs, fuera de #adm-content, así no se la lleva
// puesta el innerHTML de cada módulo; admDesactivarSidebar la limpia y los
// módulos del grupo la vuelven a poner.
var ADM_SUBTABS = {
  // "Liquidación" junta Del mes y Total CEOT (este último como "Acumulado"):
  // ver ADM_SUBVISTAS. CPSM y Seguimiento REDSOM son módulos aparte (con su
  // mosaico y su botón en el menú). Pedido de Marcelo, 10/12/2026.
  liquidaciones: [
    { k:"liquidaciones", lbl:"Liquidación",        fn:"renderAdminPanelPage(tabMesActual())", tambien:["totalceot","fondoiibb"] }
  ],
  // 24/12/2026: Gastos A dejó de ser un módulo aparte (pedido de Marcelo). Se
  // cargan los gastos y, al lado, se reparten contra los cheques.
  gastos: [
    { k:"gastospagos",  lbl:"Gastos del mes",       fn:"gastosTabDelMes()" },
    { k:"gastosa",      lbl:"Reparto (Gastos A)",   fn:"gastosTabReparto()" }
  ],
  licencias: [
    { k:"licencias",    lbl:"Del personal", fn:"renderLicencias()" },
    { k:"coberturas",   lbl:"Coberturas",   fn:"renderCoberturas()" }
  ]
};
// Segundo nivel dentro de una sub-pestaña: dos vistas de lo mismo.
var ADM_SUBVISTAS = {
  liquidaciones: [
    { k:"liquidaciones", lbl:"Del mes",   fn:"renderAdminPanelPage(adminPeriodoAct || tabMesActual())" },
    { k:"totalceot",     lbl:"Acumulado", fn:"renderTotalCeot()" },
    // 21/12/2026: registro del IIBB retenido y pagado (js/fondo-iibb.js).
    { k:"fondoiibb",     lbl:"Fondo IIBB", fn:"renderFondoIibb()" }
  ]
};
function admSubtabs(grupo, activa) {
  var el = document.getElementById("adm-subtabs");
  if (!el) return;
  var tabs = ADM_SUBTABS[grupo] || [];
  var madre = tabs.filter(function(s) { return s.k === activa || (s.tambien || []).indexOf(activa) !== -1; })[0];
  var vistas = madre ? ADM_SUBVISTAS[madre.k] : null;
  // Con una sola pestaña no hace falta la píldora: queda solo el selector.
  var pildoras = tabs.length > 1 || !vistas;
  el.innerHTML = '<div style="display:flex;gap:6px;align-items:center;overflow-x:auto;scrollbar-width:none;padding:12px 16px 0">'
    + (!pildoras ? '' : tabs.map(function(s) {
        var on = s === madre;
        return '<span onclick="' + s.fn + '" style="flex-shrink:0;cursor:pointer;font-size:0.72rem;padding:5px 13px;border-radius:20px;white-space:nowrap;font-weight:700;border:1px solid '
          + (on ? '#1f3a2e;background:#1f3a2e;color:#fff' : 'rgba(32,36,31,.15);background:rgba(32,36,31,.04);color:rgba(32,36,31,.55)')
          + '">' + s.lbl + '</span>';
      }).join(""))
    + (vistas ? (pildoras ? '<span style="flex-shrink:0;width:1px;height:18px;background:rgba(32,36,31,.15);margin:0 4px"></span>' : '')
      + '<span style="flex-shrink:0;display:inline-flex;border:1px solid rgba(32,36,31,.18);border-radius:6px;overflow:hidden">'
      + vistas.map(function(v) {
          var on = v.k === activa;
          return '<span onclick="' + v.fn + '" style="cursor:pointer;font-size:0.68rem;padding:4px 11px;white-space:nowrap;font-weight:700;'
            + (on ? 'background:rgba(31,58,46,.12);color:#1f3a2e' : 'background:none;color:rgba(32,36,31,.5)') + '">' + v.lbl + '</span>';
        }).join('<span style="width:1px;background:rgba(32,36,31,.18)"></span>')
      + '</span>' : '')
    + '</div>';
}
function admSubtabsLimpiar() {
  var el = document.getElementById("adm-subtabs");
  if (el) el.innerHTML = "";
}
function admHomeCatLabel(k) { return k === "Todos" ? "Todos" : admHomeCat(k).t; }
// Los módulos con home:false no tienen mosaico propio: se llega a ellos por el
// menú lateral o por la tira de sub-pestañas del módulo con el que comparten
// tema (ver ADM_SUBTABS). Siguen en ADM_HOME_MODULOS para que el renombrado y
// la búsqueda los sigan encontrando: admHomeRenderResults filtra sobre la lista
// completa, no sobre admHomeModulosEnHome().
function admHomeModulosEnHome() {
  return ADM_HOME_MODULOS.filter(function(m) { return m.home !== false; });
}

// 20/11/2026: Gastos A, Inversiones, Préstamos Casa, Fondo CEOT, Gasto de
// Equipos, Facturas y Copia de seguridad salieron del Inicio (home:false) por
// poco uso según el contador; siguen en el buscador y al filtrar por grupo.
// 25/12/2026 (pedido de Marcelo): el orden de esta lista ES el orden de los
// mosaicos dentro de cada grupo del Inicio y al filtrar por grupo. Ya no se
// mueven según el uso; el uso solo arma "Lo que más usás" y ordena la búsqueda.
var ADM_HOME_MODULOS = [
  // ── El mes ──
  { key:"liquidaciones",    ico:"bar-chart-3",     lbl:"Liquidaciones", cat:"mes", fn:"renderAdminPanelPage(tabMesActual())" },
  { key:"sueldodirector",   ico:"banknote",        lbl:"Transferencias del Mes", cat:"mes", fn:"abrirSueldoDirectorMesActual()" },
  { key:"pendientes",       ico:"clipboard-list",  lbl:"Pendientes",    cat:"mes", fn:"renderPendientes()" },
  { key:"facturas",         ico:"receipt",         lbl:"Facturas",      cat:"mes", home:false, fn:"renderFacturas()" },
  // Gastos A, Inversiones, Préstamos Casa, Fondo CEOT y Gasto de Equipos: antes eran secciones plegables dentro de "Transferencias del Mes" (ver SD_VISTAS en index.html).
  { key:"gastosa",          ico:"file-text",       lbl:"Gastos A",      cat:"mes", home:false, fn:"abrirSdVista('gastosa')" },
  { key:"debitos",          ico:"alert-triangle",  lbl:"Débitos",       cat:"mes", fn:"renderDebitos()" },
  // 21/12/2026: cirugías realizadas (Estadísticas) ↔ liquidado (CEOT + ART):
  // qué se cobró y qué falta (js/seguimiento-cobro.js).
  { key:"cobro",            ico:"hand-coins",      lbl:"Seguimiento de cobro", cat:"mes", fn:"renderSeguimientoCobro()" },
  { key:"redsom",           ico:"stethoscope",     lbl:"Seguimiento REDSOM", cat:"mes", fn:"renderSeguimientoRedsom()" },
  { key:"cpsm",             ico:"landmark",        lbl:"CPSM",          cat:"mes", fn:"renderCpsm()" },
  { key:"aporteceot",       ico:"percent",         lbl:"Retención Ganancias",   cat:"mes", fn:"renderAporteCeot()" },
  { key:"fondoiibb",        ico:"landmark",        lbl:"Fondo IIBB",    cat:"mes", home:false, fn:"renderFondoIibb()" },
  { key:"fondoceot",        ico:"landmark",        lbl:"Fondo CEOT",    cat:"mes", home:false, fn:"abrirSdVista('fondoceot')" },
  { key:"inv",              ico:"piggy-bank",      lbl:"Inversiones",   cat:"mes", home:false, fn:"abrirSdVista('inv')" },
  { key:"notas",            ico:"notebook-pen",    lbl:"Mis notas",     cat:"mes", fn:"renderNotas()" },
  // ── Personal ──
  { key:"sueldob",          ico:"briefcase",       lbl:"Sueldo B",      cat:"gente", fn:"renderSueldoB()" },
  { key:"premios",          ico:"award",           lbl:"Premios",       cat:"gente", fn:"renderPremios()" },
  { key:"aguinaldo",        ico:"gift",            lbl:"Aguinaldo",     cat:"gente", fn:"renderAguinaldo()" },
  { key:"licencias",        ico:"calendar-heart",  lbl:"Licencias",     cat:"gente", fn:"renderLicencias()" },
  // 15/12/2026: pedido de Marcelo, "ponelo como una opción más ahí". Se abre
  // dentro del panel; desde ahí el botón ↗ lo pasa a la página aparte para la TV.
  { key:"encuestastv",      ico:"tv",              lbl:"Encuestas en vivo", cat:"gente", fn:"abrirEncuestasTv()" },
  // ── Casa y gastos ──
  { key:"gastospagos",      ico:"wallet",          lbl:"Gastos y Pagos",cat:"casa", fn:"renderGastosPagos()" },
  // No es una pantalla: abre el importador en su formulario (js/importador-pasos.js).
  { key:"gastodestiempo",   ico:"calendar-minus",  lbl:"Gasto a destiempo", cat:"casa", fn:"abrirGastoDestiempo()" },
  { key:"gastoscasa",       ico:"home",            lbl:"Gastos Casa",   cat:"casa", fn:"renderGastosCasa()" },
  { key:"conciliacion",     ico:"scale",           lbl:"Conciliación bancaria", cat:"casa", fn:"renderConciliacion()" },
  { key:"retiro",           ico:"coins",           lbl:"Retiro de efectivo", cat:"casa", fn:"renderRetiroEfectivo()" },
  { key:"prestamoscasa",    ico:"building-2",      lbl:"Préstamos Casa", cat:"casa", home:false, fn:"abrirSdVista('prestamos')" },
  // ── Clínica ──
  { key:"cxprog",           ico:"calendar-clock",  lbl:"Cirugías programadas", cat:"clinica", fn:"renderCxProgramadas()" },
  // 21/12/2026: estado de cada cirugía según el color de la planilla de
  // quirófano + pendientes (js/control-cx.js).
  { key:"ctrlcx",           ico:"list-checks",     lbl:"Control de cirugías", cat:"clinica", fn:"renderControlCx()" },
  { key:"protocolos",       ico:"clipboard-check", lbl:"Protocolos NUN", cat:"clinica", fn:"renderProtocolosNun()" },
  { key:"convenios",        ico:"file-check",      lbl:"Convenios",     cat:"clinica", fn:"renderConvenios()" },
  // 22/12/2026: grilla semanal de consultorios por sede (js/horarios-consultorios.js).
  { key:"horarios",         ico:"clock",           lbl:"Horarios de consultorios", cat:"clinica", fn:"renderHorariosConsultorios()" },
  { key:"gastoequipo",      ico:"settings",        lbl:"Gasto de Equipos", cat:"clinica", home:false, fn:"abrirSdVista('gastoequipo')" },
  { key:"gastoequipoanual", ico:"wrench",          lbl:"Gastos de equipo (anual)", cat:"clinica", fn:"renderGastoEquipoAnual()" },
  { key:"estadisticas",     ico:"line-chart",      lbl:"Estadísticas CEOT", cat:"clinica", fn:"renderEstadisticasCeot()" },
  { key:"buzon",            ico:"mail",            lbl:"Buzón",         cat:"clinica", fn:"renderBuzon()" },
  // ── Sistema ──
  { key:"totalceot",        ico:"trending-up",     lbl:"Total CEOT",    cat:"sistema", home:false, fn:"renderTotalCeot()" },
  { key:"backup",           ico:"download",        lbl:"Copia de seguridad", cat:"sistema", home:false, fn:"backupExportar()" },
];

var LUCIDE_ACC_ICON = {
  "Liquidaciones Clínica":"file-spreadsheet","Liquidaciones CEM":"file-spreadsheet","Gastos y Sueldos":"wallet",
  "Caja Gerling":"piggy-bank","Liquidaciones Detalles":"file-text","Valores Convenios":"file-check",
  "Normas Convenios OOSS":"book-text",
  "Buscador NUN por voz":"mic",
  "Nomenclador Nacional":"book-open",
  "Liquidaciones 2026":"bar-chart-3","CC Clínica Colón":"building-2","CC CEM MDP":"building-2",
  "Programación CX (Sheet)":"calendar-days","Estadísticas CX":"line-chart","Órdenes CX":"clipboard-list",
  "Fichas CX":"folder","Programación CX v2":"calendar-days","Evoluciones":"edit-3",
  "Cirugías Programadas":"calendar-clock","Estadísticas CX 2026":"bar-chart-3","Historial CX":"history",
  "Estadísticas CX 26 v2":"line-chart","Portal Profesionales":"stethoscope","Panel Mensajes WA":"message-circle",
  "Admin Liquidaciones":"settings","Admin Panel CEOT":"settings-2","Agendas CEOT":"calendar",
  "Permisos ART":"shield-check","Panel Adm. Marce":"user-cog","Horarios y Asistencias":"clock",
  "Documentación CEOT":"folder-open","Archivos Reuniones":"file-text","Encuesta Secretarias":"star",
  "Encuesta Satisfacción":"smile","Caja de Médicos":"landmark","Banco Francés CEOT":"landmark",
  "WhatsApp Web":"message-circle","Mi Google Calendar":"calendar-days"
};

var homeEditMode = false;
var modHomeEditingKey = null;
var MOD_LABELS_CUSTOM = {};
var admHomeTheme = "clasico";

function admHomeCargarModLabels() {
  try {
    var raw = localStorage.getItem("ceot_home_mod_labels");
    MOD_LABELS_CUSTOM = raw ? (JSON.parse(raw) || {}) : {};
  } catch (e) { MOD_LABELS_CUSTOM = {}; }
  syncPull("ceot_home_mod_labels", function() {
    admHomeCargarModLabels();
    admHomeRenderResults();
  });
}

function admHomeCargarUsage() {
  try {
    var raw = localStorage.getItem("ceot_usage_count");
    USAGE_COUNT = raw ? (JSON.parse(raw) || {}) : {};
  } catch (e) { USAGE_COUNT = {}; }
  syncPull("ceot_usage_count", function() {
    admHomeCargarUsage();
    admHomeRenderResults();
  });
}

// ── Fijados ─────────────────────────────────────────────────────────
// "Lo que más usás" sale solo del contador de aperturas, así que un módulo
// nuevo (o uno que se abre poco pero importa) queda detrás de "Ver todo".
// Con la estrella del modo edición se lo fija arriba a mano: los fijados van
// primero y el resto de la franja se completa por uso. Se guarda como
// { "mod:clave": 1, "acc:id": 1 } y se sincroniza igual que los nombres.
var HOME_FIJADOS = {};
function admHomeCargarFijados() {
  try {
    var raw = localStorage.getItem("ceot_home_fijados");
    HOME_FIJADOS = raw ? (JSON.parse(raw) || {}) : {};
  } catch (e) { HOME_FIJADOS = {}; }
  syncPull("ceot_home_fijados", function() {
    try { HOME_FIJADOS = JSON.parse(localStorage.getItem("ceot_home_fijados") || "{}") || {}; } catch (e) {}
    admHomeRenderResults();
  });
}
function admHomeEsFijado(key) { return !!HOME_FIJADOS[key]; }
function admHomeToggleFijado(key) {
  if (HOME_FIJADOS[key]) delete HOME_FIJADOS[key]; else HOME_FIJADOS[key] = 1;
  try { localStorage.setItem("ceot_home_fijados", JSON.stringify(HOME_FIJADOS)); } catch (e) {}
  syncPush("ceot_home_fijados");
  admHomeRenderResults();
}

function admHomeRegistrarUso(key) {
  try {
    USAGE_COUNT[key] = (USAGE_COUNT[key] || 0) + 1;
    localStorage.setItem("ceot_usage_count", JSON.stringify(USAGE_COUNT));
    syncPush("ceot_usage_count");
  } catch (e) {}
}

// Orden estable, más usado primero; sin uso registrado mantiene el orden original.
function admHomeOrdenarPorUso(lista, keyFn) {
  return lista.map(function(item, i) { return { item: item, i: i }; })
    .sort(function(a, b) {
      var ua = USAGE_COUNT[keyFn(a.item)] || 0;
      var ub = USAGE_COUNT[keyFn(b.item)] || 0;
      if (ub !== ua) return ub - ua;
      return a.i - b.i;
    })
    .map(function(x) { return x.item; });
}

// La vista clásica quedó retirada (Marcelo solo usa la retro, "la de Mario
// Bros"). El 20/11/2026 se borró también su HTML de renderAdmHome.
function admHomeCargarTema() {
  admHomeTheme = "retro";
  try { localStorage.setItem("ceot_home_theme", "retro"); } catch (e) {}
}


function admHomeModLabel(m) {
  return MOD_LABELS_CUSTOM[m.key] || m.lbl;
}

function admHomeToggleEdit() {
  homeEditMode = !homeEditMode;
  var btn = document.getElementById("admHomeEditBtn");
  if (btn) {
    btn.style.background = homeEditMode ? "#dc2626" : "rgba(32,36,31,.06)";
    btn.style.borderColor = homeEditMode ? "#dc2626" : "rgba(32,36,31,.12)";
    btn.style.color = homeEditMode ? "#fff" : "rgba(32,36,31,.6)";
    btn.innerHTML = homeEditMode ? "✕ Listo" : "✏ Editar nombres";
  }
  admHomeRenderResults();
}

function admHomeTile(ico, lbl, colorRgba, opts) {
  opts = opts || {};
  var editing = homeEditMode && opts.editFn;
  var tag = (opts.href && !editing) ? "a" : "div";
  var track = (!editing && opts.usageKey) ? "admHomeRegistrarUso('" + opts.usageKey + "');" : "";
  var attrs;
  if (editing) attrs = ' onclick="' + opts.editFn + '"';
  else if (opts.href) attrs = ' href="' + opts.href + '" target="_blank" onclick="' + track + '"';
  else if (opts.fn) attrs = ' onclick="' + track + opts.fn + '"';
  else attrs = "";
  var cursor = (opts.href || opts.fn || editing) ? "pointer" : "default";
  var retro = admHomeTheme === "retro";

  if (!retro) {
    var del = (editing && opts.delFn)
      ? '<span onclick="event.stopPropagation();' + opts.delFn + '" title="Eliminar" style="position:absolute;top:6px;right:6px;width:18px;height:18px;border-radius:5px;background:rgba(177,72,63,.12);color:var(--co-margin,#b1483f);font-size:10px;line-height:18px;text-align:center;cursor:pointer;flex-shrink:0">✕</span>'
      : "";
    var pencil = editing ? '<i data-lucide="pencil" style="position:absolute;top:7px;right:' + (opts.delFn ? '28px' : '7px') + ';width:12px;height:12px;color:var(--co-gold,#c9933a);flex-shrink:0" stroke-width="2"></i>' : "";
    return "<" + tag + attrs + " class=\"adm-home-tile\" style=\"position:relative;text-decoration:none;display:flex;flex-direction:column;align-items:flex-start;gap:8px;padding:11px;min-height:64px;background:var(--co-card,#fbf8f0);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;cursor:" + cursor + "\">"
      + pencil + del
      + '<span style="width:26px;height:26px;border-radius:7px;background:' + colorRgba + ';display:flex;align-items:center;justify-content:center;flex-shrink:0;color:var(--co-accent,#1f3a2e)"><i data-lucide="' + ico + '" style="width:13px;height:13px" stroke-width="1.75"></i></span>'
      + '<span style="font-size:0.76rem;font-weight:600;color:var(--co-ink,#20241f);line-height:1.25">' + lbl + '</span>'
      + "</" + tag + ">";
  }

  // Mosaico retro: bloque compacto y horizontal (ícono a la izquierda, nombre
  // al lado). El contenedor es una grilla de columnas iguales (ver tileWrap en
  // admHomeRenderResults) y cada bloque tiene alto fijo, así todos miden lo
  // mismo en todas las secciones. El nombre corta a dos renglones; el completo
  // queda en el title.
  var boxBg      = "#fffaf1";
  var boxBgHover = "#ffffff";
  var border      = editing ? "2px dashed #b8447a" : "2px solid #0f1c28";
  var labelStyle = "flex:1;min-width:0;font-size:12.5px;color:#1c2b3a;text-align:left;font-weight:700;line-height:1.25;overflow-wrap:break-word;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden";

  var del = (editing && opts.delFn)
    ? '<div onclick="event.stopPropagation();' + opts.delFn + '" title="Eliminar" style="position:absolute;top:3px;right:3px;width:16px;height:16px;border-radius:4px;background:rgba(220,38,38,.85);color:#fff;font-size:9px;line-height:16px;text-align:center;cursor:pointer">✕</div>'
    : "";
  var pencil = editing ? '<div style="position:absolute;top:2px;left:4px;font-size:9px;opacity:.6">✏</div>' : "";
  // Estrella: en modo edición es el botón para fijar/soltar; fuera de él, una
  // marca chica en los que están fijados.
  var fijado = opts.usageKey && admHomeEsFijado(opts.usageKey);
  var estrella = "";
  if (editing && opts.usageKey) {
    estrella = '<div onclick="event.stopPropagation();event.preventDefault();admHomeToggleFijado(\'' + opts.usageKey + '\')" title="' + (fijado ? 'Soltar de arriba' : 'Fijar arriba') + '" style="flex-shrink:0;width:26px;height:26px;border-radius:8px;border:2px solid #0f1c28;background:' + (fijado ? '#f5c542' : '#fffaf1') + ';color:#0f1c28;font-size:14px;line-height:22px;text-align:center;cursor:pointer;margin-right:' + (opts.delFn ? '14px' : '0') + '">' + (fijado ? '★' : '☆') + '</div>';
  } else if (fijado) {
    estrella = '<span aria-label="Fijado" title="Fijado arriba" style="flex-shrink:0;font-size:12px;color:#c9933a">★</span>';
  }
  var afuera = (opts.href && !editing) ? '<span aria-hidden="true" style="flex-shrink:0;font-size:12px;font-weight:700;color:rgba(28,43,58,.4)">↗</span>' : "";
  return "<" + tag + attrs + " class=\"adm-home-tile-retro\" title=\"" + admHomeHudEsc(String(lbl).replace(/<[^>]*>/g, "")) + "\" style=\"position:relative;min-width:0;text-decoration:none;background:" + boxBg + ";border:" + border + ";border-radius:12px;box-shadow:0 3px 0 #0f1c28;padding:8px 10px;height:58px;box-sizing:border-box;display:flex;align-items:center;gap:10px;cursor:" + cursor + "\" onmouseover=\"this.style.background='" + boxBgHover + "'\" onmouseout=\"this.style.background='" + boxBg + "'\">"
    + pencil + del
    + '<div style="flex-shrink:0;width:36px;height:36px;border-radius:9px;background:' + colorRgba + ';border:2px solid #0f1c28;display:flex;align-items:center;justify-content:center"><i data-lucide="' + ico + '" style="width:18px;height:18px;color:#1c2b3a" stroke-width="1.9"></i></div>'
    + '<div style="' + labelStyle + '">' + lbl + '</div>'
    + estrella
    + afuera
    + "</" + tag + ">";
}

function admHomeEditarModulo(key) {
  var m = ADM_HOME_MODULOS.find(function(x){ return x.key === key; });
  if (!m) return;
  modHomeEditingKey = key;
  document.getElementById("modHomeFormNombre").value = admHomeModLabel(m);
  document.getElementById("modHomeModalBg").classList.add("open");
}

function admHomeCerrarModModal() {
  document.getElementById("modHomeModalBg").classList.remove("open");
  modHomeEditingKey = null;
}

function admHomeGuardarModulo() {
  var val = document.getElementById("modHomeFormNombre").value.trim();
  if (!val) { alert("El nombre no puede estar vacío."); return; }
  if (modHomeEditingKey) {
    MOD_LABELS_CUSTOM[modHomeEditingKey] = val;
    localStorage.setItem("ceot_home_mod_labels", JSON.stringify(MOD_LABELS_CUSTOM));
    syncPush("ceot_home_mod_labels");
  }
  admHomeCerrarModModal();
  admHomeRenderResults();
}

function admHomeRestablecerModulo() {
  if (modHomeEditingKey) {
    delete MOD_LABELS_CUSTOM[modHomeEditingKey];
    localStorage.setItem("ceot_home_mod_labels", JSON.stringify(MOD_LABELS_CUSTOM));
    syncPush("ceot_home_mod_labels");
  }
  admHomeCerrarModModal();
  admHomeRenderResults();
}

function admHomeEditarAcceso(id) {
  var item = ACCESOS_DATA.find(function(a){ return a.id === id; });
  if (!item) return;
  accModalOrigin = "home";
  accAbrirModal(item);
}

function admHomeNuevoAcceso(catDefault) {
  accModalOrigin = "home";
  accAbrirModal(null);
  var sel = document.getElementById("accFormCat");
  if (sel && catDefault) sel.value = catDefault;
}

function admHomeEliminarAcceso(id) {
  if (!confirm("¿Eliminar este acceso?")) return;
  ACCESOS_DATA = ACCESOS_DATA.filter(function(a){ return a.id !== id; });
  accGuardarTodo();
  admHomeRenderResults();
}

function admHomeBuscar(q) {
  homeSearchQ = q || "";
  admHomeRenderResults();
}

function admHomeSetCat(cat) {
  homeSearchCat = cat;
  admHomeRenderResults();
  var inp = document.getElementById("admHomeSearchInput");
  if (inp) inp.focus();
}

// ── Home: franja fija con lo más usado + el resto plegado ───────────
// La home mostraba los 17 módulos y los 26 accesos juntos (43 tiles). El
// contador de uso real (USAGE_COUNT, sincronizado entre equipos) dice que 2
// módulos concentran más de la mitad de las aperturas, así que arriba va una
// franja con los más usados y lo demás queda detrás de "Ver todo": no se
// esconde nada ni se borra nada, se ordena por lo que Marcelo realmente abre.
var ADM_HOME_DESTACADOS_N = 6;
var homeVerTodo = false;
try { homeVerTodo = localStorage.getItem("ceot_home_ver_todo") === "1"; } catch (e) {}

function admHomeToggleVerTodo() {
  homeVerTodo = !homeVerTodo;
  try { localStorage.setItem("ceot_home_ver_todo", homeVerTodo ? "1" : "0"); } catch (e) {}
  admHomeRenderResults();
}

// Los accesos (links externos) más abiertos. Van en una tira aparte abajo de
// los módulos: con todo plegado quedaban detrás de "Ver todo" aunque el Sheet
// de liquidaciones o Valores Convenios se abran más que varios módulos.
var ADM_HOME_ATAJOS_N = 5;
function admHomeAtajos() {
  var fijos = ACCESOS_DATA.filter(function(a) { return admHomeEsFijado("acc:" + a.id); });
  var conUso = ACCESOS_DATA.filter(function(a) { return (USAGE_COUNT["acc:" + a.id] || 0) > 0 && !admHomeEsFijado("acc:" + a.id); });
  var porUso = (conUso.length + fijos.length) <= ADM_HOME_ATAJOS_N ? []
    : admHomeOrdenarPorUso(conUso, function(a) { return "acc:" + a.id; }).slice(0, Math.max(0, ADM_HOME_ATAJOS_N - fijos.length));
  return fijos.concat(porUso);
}

// Los N módulos con más aperturas reales. Devuelve [] —y la home queda como
// estaba, con todos los grupos a la vista— mientras no haya uso suficiente
// registrado: navegador nuevo, contador todavía sin llegar del Sheet, o tan
// pocos módulos usados que separarlos no ordenaría nada.
function admHomeDestacados() {
  // Los fijados van siempre, primero y aunque no tengan uso (pueden ser
  // home:false). El resto de la franja se completa por uso, como antes.
  var fijos = ADM_HOME_MODULOS.filter(function(m) { return admHomeEsFijado("mod:" + m.key); });
  var conUso = admHomeModulosEnHome().filter(function(m) { return (USAGE_COUNT["mod:" + m.key] || 0) > 0 && !admHomeEsFijado("mod:" + m.key); });
  var porUso = (conUso.length + fijos.length) <= ADM_HOME_DESTACADOS_N ? []
    : admHomeOrdenarPorUso(conUso, function(m) { return "mod:" + m.key; }).slice(0, Math.max(0, ADM_HOME_DESTACADOS_N - fijos.length));
  return fijos.concat(porUso);
}

function admHomeRenderResults() {
  var root = document.getElementById("admHomeDynamic");
  if (!root) return;
  var q = homeSearchQ.trim().toLowerCase();

  var retroChips = admHomeTheme === "retro";
  var tileWrap = retroChips
    ? "display:grid;grid-template-columns:repeat(auto-fill,minmax(var(--adm-tile-min,210px),1fr));gap:10px 9px"
    : "display:grid;grid-template-columns:repeat(auto-fill,minmax(126px,1fr));gap:8px";
  var cats = ["Todos"].concat(ADM_HOME_CATS.map(function(x) { return x.k; }));
  var chips = cats.map(function(c) {
    var on = homeSearchCat === c;
    var onBg     = retroChips ? '#ef6fa2' : '#1f3a2e';
    var onText   = retroChips ? '#1c2b3a' : '#fff';
    var onBorder = retroChips ? '2px solid #0f1c28' : ('1px solid ' + onBg);
    var offBg     = retroChips ? '#fffaf1' : 'rgba(32,36,31,.04)';
    var offText   = retroChips ? 'rgba(28,43,58,.6)' : 'rgba(32,36,31,.55)';
    var offBorder = retroChips ? '2px solid #0f1c28' : '1px solid rgba(32,36,31,.15)';
    return '<span onclick="admHomeSetCat(\'' + c + '\')" style="flex-shrink:0;cursor:pointer;font-size:0.74rem;padding:' + (retroChips ? '7px 13px' : '5px 12px') + ';border-radius:20px;border:' + (on ? onBorder : offBorder) + ';background:' + (on ? onBg : offBg) + ';color:' + (on ? onText : offText) + ';font-weight:700;white-space:nowrap">' + admHomeCatLabel(c) + '</span>';
  }).join("");

  // Buscar y filtrar por categoría miran TODOS los módulos, también los
  // home:false: lo que no tiene mosaico propio igual tiene que aparecer cuando
  // se lo escribe. Antes "redsom", "cpsm" o "correos" no daban resultados y el
  // único camino era acordarse del menú lateral. La franja de destacados sigue
  // saliendo de admHomeModulosEnHome(), así un home:false no se gana un mosaico
  // en la home por mucho que se lo busque.
  var modMatch = ADM_HOME_MODULOS.filter(function(m) {
    return (homeSearchCat === "Todos" || homeSearchCat === m.cat) && (!q || admHomeModLabel(m).toLowerCase().indexOf(q) !== -1);
  });
  // Al buscar, primero lo más usado; al filtrar por grupo, el orden fijo de la lista.
  if (q) modMatch = admHomeOrdenarPorUso(modMatch, function(m) { return "mod:" + m.key; });
  var accMatch = admHomeOrdenarPorUso(ACCESOS_DATA.filter(function(a) {
    return (homeSearchCat === "Todos" || homeSearchCat === admHomeCat(a.cat).k) && (!q || a.title.toLowerCase().indexOf(q) !== -1 || (a.desc || "").toLowerCase().indexOf(q) !== -1);
  }), function(a) { return "acc:" + a.id; });

  var flatMode = !!q || homeSearchCat !== "Todos";
  // En la home retro los filtros comparten fila con el buscador: van a
  // #admHomeChips (lo arma renderAdmHome) y envuelven en vez de scrollear.
  var chipsSlot = document.getElementById("admHomeChips");
  var html = "";
  if (chipsSlot) chipsSlot.innerHTML = chips;
  else html = '<div class="adm-sf-wrap" id="admCatChipsWrap" style="margin-bottom:12px"><div id="admCatChipsScroll" style="display:flex;gap:6px;overflow-x:auto;scrollbar-width:none">' + chips + '</div></div>';

  if (homeEditMode) {
    html += '<div style="font-size:0.68rem;color:rgba(31,58,46,.85);margin-bottom:12px;padding:8px 10px;background:rgba(31,58,46,.08);border:1px solid rgba(31,58,46,.25);border-radius:8px">✏ Modo edición: tocá cualquier bloque para renombrarlo' + (flatMode ? '' : ' o eliminarlo') + '. Con la ☆ lo fijás arriba, en "Lo que más usás".</div>';
  }

  if (flatMode) {
    var total = modMatch.length + accMatch.length;
    html += '<div style="font-size:0.68rem;color:rgba(31,58,46,.8);margin-bottom:10px">'
      + (q ? (total + ' resultado' + (total === 1 ? '' : 's') + ' para "' + homeSearchQ.trim() + '"') : (total + ' resultado' + (total === 1 ? '' : 's')))
      + '</div>';
    if (!total) {
      html += '<div style="padding:26px 10px;text-align:center;color:rgba(32,36,31,.3);font-size:0.8rem">Sin resultados.</div>';
    } else {
      var tiles = modMatch.map(function(m) {
        return admHomeTile(m.ico, admHomeModLabel(m), admHomeCatColor(m.cat), { fn: m.fn, editFn: "admHomeEditarModulo('" + m.key + "')", usageKey: "mod:" + m.key });
      }).concat(accMatch.map(function(a) {
        var ico = LUCIDE_ACC_ICON[a.title] || "link";
        var nav = a.fn ? { fn: a.fn } : { href: a.url };
        return admHomeTile(ico, a.title, admHomeCatColor(a.cat), Object.assign(nav, { editFn: "admHomeEditarAcceso(" + a.id + ")", delFn: "admHomeEliminarAcceso(" + a.id + ")", usageKey: "acc:" + a.id }));
      }));
      html += '<div style="' + tileWrap + ';margin-bottom:6px">' + tiles.join("") + '</div>';
    }
  } else {
    // 20/11/2026 (pedido de Marcelo: "no me gusta que queden espacios
    // vacíos"): antes cada grupo arrancaba fila nueva y los de 1–2 mosaicos
    // dejaban la fila a medio llenar. Ahora todo va en UNA grilla continua: el
    // nombre de cada grupo es una etiqueta sobre su primer mosaico, y el botón
    // "Ver todo / Ver menos" es la última celda y se estira hasta cerrar la
    // fila (admHomeAjustarRelleno).
    var secciones = [];
    var tileMod = function(m) { return admHomeTile(m.ico, admHomeModLabel(m), admHomeCatColor(m.cat), { fn: m.fn, editFn: "admHomeEditarModulo('" + m.key + "')", usageKey: "mod:" + m.key }); };
    var tileAcc = function(a) {
      var ico = LUCIDE_ACC_ICON[a.title] || "link";
      var nav = a.fn ? { fn: a.fn } : { href: a.url };
      return admHomeTile(ico, a.title, admHomeCatColor(a.cat), Object.assign(nav, { editFn: "admHomeEditarAcceso(" + a.id + ")", delFn: "admHomeEliminarAcceso(" + a.id + ")", usageKey: "acc:" + a.id }));
    };

    // Los módulos más abiertos y los accesos más usados. En modo edición no se
    // arman (hay que poder renombrar y borrar todo desde su grupo).
    var destacados = homeEditMode ? [] : admHomeDestacados();
    var destKeys = destacados.map(function(m) { return m.key; });
    if (destacados.length) secciones.push({ t: "Lo que más usás", c: "#ef6fa2", tiles: destacados.map(tileMod) });

    var hayAccFijos = ACCESOS_DATA.some(function(a) { return admHomeEsFijado("acc:" + a.id); });
    var atajos = (homeEditMode || (!destacados.length && !hayAccFijos)) ? [] : admHomeAtajos();
    var atajoIds = atajos.map(function(a) { return a.id; });
    if (atajos.length) secciones.push({ t: "Atajos", c: "rgba(55,138,221,0.9)", tiles: atajos.map(tileAcc) });

    // El resto, por categoría: cada una trae primero sus módulos y después sus
    // accesos. Va plegado mientras haya franja de destacados.
    var hayFranja = destacados.length || atajos.length;
    var mostrarResto = !hayFranja || homeVerTodo;
    var ocultos = 0;
    ADM_HOME_CATS.forEach(function(g) {
      var mods = admHomeModulosEnHome().filter(function(m) { return m.cat === g.k && destKeys.indexOf(m.key) === -1; });
      var accs = admHomeOrdenarPorUso(ACCESOS_DATA.filter(function(a) { return admHomeCat(a.cat).k === g.k && atajoIds.indexOf(a.id) === -1; }), function(a) { return "acc:" + a.id; });
      ocultos += mods.length + accs.length;
      if (!mostrarResto) return;
      if (!mods.length && !accs.length && !homeEditMode) return;
      var tiles = mods.map(tileMod).concat(accs.map(tileAcc));
      if (homeEditMode) {
        tiles.push('<div onclick="admHomeNuevoAcceso(\'' + g.k + '\')" style="cursor:pointer;background:rgba(32,36,31,0.03);border:2px dashed rgba(32,36,31,.3);border-radius:10px;padding:8px 12px;display:flex;align-items:center;gap:8px;min-height:64px">'
          + '<i data-lucide="plus" style="width:18px;height:18px;color:rgba(31,58,46,.8)" stroke-width="1.75"></i>'
          + '<div style="font-size:11px;color:rgba(31,58,46,.8);font-weight:500">Nuevo</div>'
          + '</div>');
      }
      secciones.push({ t: g.t, c: g.c, n: mods.length + accs.length, tiles: tiles });
    });

    var celdas = [];
    secciones.forEach(function(sec) {
      sec.tiles.forEach(function(t, k) {
        if (k > 0) { celdas.push(t); return; }
        celdas.push('<div style="position:relative;display:grid">' + t
          + '<span style="position:absolute;top:-10px;left:12px;z-index:2;display:flex;align-items:center;gap:5px;padding:1px 7px;border-radius:6px;background:#fffaf1;border:2px solid #0f1c28;font-size:0.56rem;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:#1c2b3a;white-space:nowrap;pointer-events:none">'
          +   '<span style="width:7px;height:7px;border-radius:2px;background:' + sec.c + ';border:1.5px solid #0f1c28"></span>'
          +   sec.t + (sec.n ? ' <span style="opacity:.45;font-weight:600">· ' + sec.n + '</span>' : '')
          + '</span></div>');
      });
    });
    if (hayFranja) {
      var txt = mostrarResto ? "Ver menos ▲" : ("Ver todo (" + ocultos + ") ▼");
      celdas.push('<div id="admHomeFill" onclick="admHomeToggleVerTodo()" style="cursor:pointer;background:#fffaf1;border:2px solid #0f1c28;border-radius:12px;box-shadow:0 3px 0 #0f1c28;display:flex;align-items:center;justify-content:center;min-height:56px;font-size:0.78rem;font-weight:800;color:#1c2b3a">' + txt + '</div>');
    }
    html += '<div id="admHomeGrid" style="' + tileWrap.replace("gap:10px 9px", "gap:18px 9px") + ';padding-top:10px;margin-bottom:16px">' + celdas.join("") + '</div>';
  }

  root.innerHTML = html;
  coInitScrollFade("admCatChipsScroll", "admCatChipsWrap");
  if (window.lucide) lucide.createIcons();
  admHomeAjustarRelleno();
}

// El botón "Ver todo / Ver menos" es la última celda de la grilla: ocupa las
// columnas que sobran en la última fila; si la fila está completa, va solo en
// una fila entera. Se recalcula al cambiar el ancho de la ventana.
function admHomeAjustarRelleno() {
  var grid = document.getElementById("admHomeGrid"), fill = document.getElementById("admHomeFill");
  if (!grid || !fill) return;
  var cols = getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length || 1;
  var n = grid.children.length - 1;                      // celdas antes del botón
  var libres = (cols - (n % cols)) % cols;
  fill.style.gridColumn = libres ? ("span " + libres) : "1 / -1";
}
var _admHomeReszT = null;
window.addEventListener("resize", function() {
  clearTimeout(_admHomeReszT);
  _admHomeReszT = setTimeout(admHomeAjustarRelleno, 120);
});

// La Dra. Garmendia se incorporó en agosto 2026. El cartel de "Socios
// activos" decía "1er mes" fijo y quedó viejo apenas pasó septiembre, así que
// el mes se cuenta desde el alta. Pasado el año deja de ser novedad y el
// renglón no se dibuja (devuelve "").
var GARMENDIA_ALTA = { anio: 2026, mes: 8 };
function admHomeGarmendiaNota() {
  var hoy = new Date();
  var n = (hoy.getFullYear() - GARMENDIA_ALTA.anio) * 12 + (hoy.getMonth() + 1 - GARMENDIA_ALTA.mes) + 1;
  if (n < 1 || n > 12) return "";
  return "Garmendia: " + (n === 1 ? "1er" : n + "º") + " mes";
}

// ── Tablero del mes en la home ──────────────────────────────────────
// El checklist pasa a ser lo primero que se ve: hechas/total, un casillero por
// tarea agrupado en los tres tramos (se prenden como monedas al tildar; en rojo
// las atrasadas) y las próximas pendientes para tildar sin salir de la home.
var ADM_HOME_HUD_PROX = 3;
// Alerta de retenciones que no alcanzan para el vencimiento (retencion-reporte.js).
// Los pagos tildados y el plan llegan por syncPull: se vuelve a dibujar cuando entran.
function admHomeAlertaRetRender() {
  var el = document.getElementById("admHomeAlertaRet");
  if (!el || typeof retRepAlertasHtml !== "function") return;
  try { incidenciaPagosCargar(); incidenciaPlanCargar(); } catch (e) {}
  el.innerHTML = retRepAlertasHtml();
}
function admHomeHudEsc(t) {
  return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
// El checklist de la home se puede plegar (igual que el calendario): queda solo
// el contador hechas/total. Preferencia de pantalla, por navegador.
var HUD_CHECKLIST_ABIERTO_KEY = "ceot_home_checklist_abierto";
// Desde el 20/11/2026 arranca plegado (solo el contador): la lista de
// pendientes ya sale en "Tareas de hoy". "Mostrar" la abre y queda recordado.
var HUD_CHECKLIST_ABIERTO_KEY_V2 = "ceot_home_checklist_abierto_v2";
function admHomeChecklistAbierto() {
  try { return localStorage.getItem(HUD_CHECKLIST_ABIERTO_KEY_V2) === "1"; } catch (e) { return false; }
}
function admHomeChecklistPlegar(ev) {
  if (ev) ev.stopPropagation();
  try { localStorage.setItem(HUD_CHECKLIST_ABIERTO_KEY_V2, admHomeChecklistAbierto() ? "0" : "1"); } catch (e) {}
  admHomeHudRender();
}
function admHomeHudRender() {
  var el = document.getElementById("admHomeHud");
  if (!el) return;
  var hoy = new Date(), dia = hoy.getDate();
  var mesNombre = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"][hoy.getMonth()];
  var total = CHECKLIST_ITEMS.length;
  var done = CHECKLIST_ITEMS.filter(function(it) { return checklistItemDone(it.id); }).length;
  var vencidos = checklistVencidos().length;
  var plegarBtn = "border:2px solid #0f1c28;background:#fffaf1;color:#1c2b3a;font-size:0.72rem;font-weight:700;padding:4px 11px;border-radius:16px;cursor:pointer;font-family:inherit";

  if (!admHomeChecklistAbierto()) {
    el.innerHTML =
        '<div class="adm-home-hud-cell" onclick="renderChecklist()" style="cursor:pointer">'
      +   '<div class="adm-home-hud-lab">Checklist · ' + mesNombre + '</div>'
      +   '<div style="display:flex;align-items:center;gap:10px">'
      +     '<span style="font-size:1.2rem;font-weight:800;line-height:1;color:#1c2b3a;font-variant-numeric:tabular-nums;white-space:nowrap">' + done + '/' + total + '</span>'
      +     (vencidos ? '<span style="font-size:10.5px;font-weight:700;color:#c0392b;white-space:nowrap">' + vencidos + ' atrasada' + (vencidos === 1 ? '' : 's') + '</span>' : '')
      +     '<button style="' + plegarBtn + '" onclick="admHomeChecklistPlegar(event)">Mostrar</button>'
      +   '</div>'
      + '</div>';
    return;
  }

  var tramoActual = null;
  var tramos = Object.keys(CHECKLIST_RANGOS).map(function(rk) {
    var r = CHECKLIST_RANGOS[rk];
    var ahora = tramoActual === null && dia <= r.diaHasta;
    if (ahora) tramoActual = rk;
    var cells = CHECKLIST_ITEMS.filter(function(it) { return it.rango === rk; }).map(function(it) {
      var ok = checklistItemDone(it.id);
      var cls = ok ? " on" : (dia > r.diaHasta ? " late" : "");
      return '<i class="adm-home-hud-c' + cls + '" title="' + admHomeHudEsc(it.texto) + '"></i>';
    }).join("");
    return '<div class="adm-home-hud-tramo' + (ahora ? ' now' : '') + '"><span>' + r.label.replace("Del ", "").replace(" al ", "–") + (ahora ? ' · ahora' : '') + '</span><div class="adm-home-hud-cells">' + cells + '</div></div>';
  }).join("");

  // Todas las pendientes (no solo las 3 primeras), en una lista con scroll.
  var prox = CHECKLIST_ITEMS.filter(function(it) { return !checklistItemDone(it.id); });
  var proxHtml = prox.length
    ? '<div style="display:flex;flex-direction:column;gap:5px;max-height:170px;overflow-y:auto;padding-right:4px">'
      + prox.map(function(it) {
        return '<label class="adm-home-hud-task" title="' + admHomeHudEsc(it.texto) + '">'
          + '<input type="checkbox" onchange="admHomeChecklistToggle(\'' + it.id + '\')">'
          + '<span>' + admHomeHudEsc(it.texto) + '</span>' + checklistIrHtml(it.id) + '</label>';
      }).join("") + '</div>'
    : '<div style="font-size:0.82rem;font-weight:700;color:#1c2b3a">¡Todo listo este mes! 🎉</div>';

  el.innerHTML =
      '<div class="adm-home-hud-cell" onclick="renderChecklist()" style="cursor:pointer">'
    +   '<div class="adm-home-hud-lab">Checklist · ' + mesNombre + '</div>'
    +   '<div style="font-size:1.7rem;font-weight:800;line-height:1;color:#1c2b3a;font-variant-numeric:tabular-nums;white-space:nowrap">' + done + '/' + total + '</div>'
    +   (vencidos ? '<div style="font-size:10.5px;font-weight:700;color:#c0392b;margin-top:3px">' + vencidos + ' atrasada' + (vencidos === 1 ? '' : 's') + '</div>' : '')
    + '</div>'
    + '<div class="adm-home-hud-cell">'
    +   '<div class="adm-home-hud-lab">Avance por tramo</div>'
    +   '<div class="adm-home-hud-tramos">' + tramos + '</div>'
    + '</div>'
    + '<div class="adm-home-hud-cell adm-home-hud-prox">'
    +   '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px">'
    +     '<div class="adm-home-hud-lab">Pendientes · ' + prox.length + '</div>'
    +     '<button style="' + plegarBtn + '" onclick="admHomeChecklistPlegar(event)">Ocultar</button>'
    +   '</div>'
    +   proxHtml
    +   '<span onclick="renderChecklist()" style="cursor:pointer;font-size:0.74rem;font-weight:700;color:#1c2b3a;text-decoration:underline;text-underline-offset:3px;margin-top:3px;align-self:flex-start">Ver las ' + total + ' tareas</span>'
    + '</div>';
}
// ── Google Calendar arriba de la home ───────────────────────────────
// Calendario embebido (vista agenda). La cuenta/ID del calendario NO va escrita
// en el código (el repo es público): se carga una vez con "Conectar" y queda en
// ceot_gcal_src, que se sincroniza para verlo igual en cualquier PC. El embed
// de un calendario privado solo se ve si en ese navegador estás con la sesión
// de Google de esa cuenta iniciada.
var GCAL_KEY = "ceot_gcal_src", GCAL_ABIERTO_KEY = "ceot_gcal_abierto";
var _gcalPulled = false;
function admHomeCalRender() {
  var el = document.getElementById("admHomeCal");
  if (!el) return;
  if (!_gcalPulled) {
    _gcalPulled = true;
    syncPull(GCAL_KEY, function() { admHomeCalRender(); });
  }
  var src = "", abierto = true;
  try { src = localStorage.getItem(GCAL_KEY) || ""; } catch (e) {}
  try { abierto = localStorage.getItem(GCAL_ABIERTO_KEY) !== "0"; } catch (e) {}
  var btn = "border:2px solid #0f1c28;background:#fffaf1;color:#1c2b3a;font-size:0.72rem;font-weight:700;padding:4px 11px;border-radius:16px;cursor:pointer;font-family:inherit";
  var cab = '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 14px">'
    + '<div class="adm-home-hud-lab">Google Calendar</div><div style="display:flex;gap:6px">'
    + (src ? '<button style="' + btn + '" onclick="admHomeCalToggle()">' + (abierto ? 'Ocultar' : 'Mostrar') + '</button>' : '')
    + '<button style="' + btn + '" onclick="admHomeCalConfigurar()">' + (src ? 'Cambiar' : 'Conectar') + '</button>'
    + '<button style="' + btn + '" onclick="admHomeAgendaConfigurar()" title="Enlace del script que lee los eventos de hoy">Hoy ⚙</button>'
    + '</div></div>';
  var cuerpo = '<div id="admHomeAgendaHoy">' + admHomeAgendaHoyHtml() + '</div>';
  if (!src) {
    cuerpo += '<div style="padding:4px 14px 14px;font-size:0.82rem;color:#4d5b68">Conectá tu calendario para ver la agenda acá arriba.</div>';
  } else if (abierto) {
    var url = "https://calendar.google.com/calendar/embed?src=" + encodeURIComponent(src)
      + "&mode=AGENDA&showTitle=0&showNav=0&showDate=0&showPrint=0&showTabs=0&showCalendars=0&showTz=0&hl=es&ctz=America%2FArgentina%2FBuenos_Aires";
    cuerpo += '<iframe title="Google Calendar" src="' + url + '" style="width:100%;height:230px;border:0;border-top:2px dashed rgba(15,28,40,.14);display:block;background:#fff"></iframe>';
  }
  el.innerHTML = '<div class="adm-home-hud" style="display:block">' + cab + cuerpo + '</div>';
  admHomeAgendaHoyTraer();
}

// ── Franja "Hoy": eventos del día remarcados y titilando ────────────
// El iframe de Google no se puede estilizar, así que los eventos de hoy los
// trae un Apps Script propio (agenda-hoy.gs, cuenta dueña del calendario).
// El enlace no va en el código (repo público): se pega una vez en "Hoy ⚙" y
// queda en ceot_agenda_hoy_url, sincronizado.
var AGENDA_HOY_KEY = "ceot_agenda_hoy_url";
var _agendaHoy = null, _agendaPulled = false, _agendaTimer = null;
function admHomeAgendaUrl() { try { return localStorage.getItem(AGENDA_HOY_KEY) || ""; } catch (e) { return ""; } }
function admHomeAgendaHoyHtml() {
  if (!admHomeAgendaUrl() || !_agendaHoy) return "";
  var ahora = new Date(), min = ahora.getHours() * 60 + ahora.getMinutes();
  var hm = function(s) { var p = (s || "").split(":"); return (+p[0]) * 60 + (+p[1]); };
  if (!document.getElementById("agendaHoyCss")) {
    var st = document.createElement("style"); st.id = "agendaHoyCss";
    st.textContent = "@keyframes agendaTitila{0%,100%{box-shadow:0 0 0 0 rgba(217,48,37,.55);background:#fff1ef}50%{box-shadow:0 0 0 6px rgba(217,48,37,0);background:#ffe1dc}}"
      + ".agenda-hoy-ev{animation:agendaTitila 1.6s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.agenda-hoy-ev{animation:none;background:#ffe1dc}}";
    document.head.appendChild(st);
  }
  if (!_agendaHoy.length) return '<div style="padding:2px 14px 10px;font-size:0.8rem;color:#4d5b68">Hoy no hay eventos en el calendario.</div>';
  var filas = _agendaHoy.map(function(e) {
    var pasado = !e.todoElDia && hm(e.fin) <= min;
    var hora = e.todoElDia ? "Todo el día" : e.inicio + "–" + e.fin;
    return '<div class="' + (pasado ? "" : "agenda-hoy-ev") + '" style="display:flex;gap:10px;align-items:baseline;border:2px solid ' + (pasado ? "rgba(15,28,40,.18)" : "#d93025") + ';border-radius:10px;padding:6px 10px;font-size:0.84rem;color:#1c2b3a;' + (pasado ? "opacity:.5;text-decoration:line-through" : "font-weight:700") + '">'
      + '<span style="font-variant-numeric:tabular-nums;white-space:nowrap">' + admHomeHudEsc(hora) + '</span><span>' + admHomeHudEsc(e.titulo) + '</span></div>';
  }).join("");
  return '<div style="padding:2px 14px 12px"><div class="adm-home-hud-lab" style="margin-bottom:6px">Hoy · ' + _agendaHoy.length + (_agendaHoy.length === 1 ? ' evento' : ' eventos') + '</div>'
    + '<div style="display:flex;flex-direction:column;gap:6px">' + filas + '</div></div>';
}
function admHomeAgendaHoyTraer() {
  if (!_agendaPulled) { _agendaPulled = true; syncPull(AGENDA_HOY_KEY, function() { admHomeAgendaHoyTraer(); }); }
  var url = admHomeAgendaUrl();
  if (!url) return;
  fetch(url).then(function(r) { return r.json(); }).then(function(d) {
    if (!d || !d.ok) return;
    _agendaHoy = d.items || [];
    var c = document.getElementById("admHomeAgendaHoy");
    if (c) c.innerHTML = admHomeAgendaHoyHtml();
    if (typeof tareasHoyRepintar === "function") tareasHoyRepintar();
  }).catch(function() {});
  // Cada 5 min: trae de nuevo y apaga lo que ya pasó.
  if (!_agendaTimer) _agendaTimer = setInterval(function() { if (document.getElementById("admHomeAgendaHoy")) admHomeAgendaHoyTraer(); }, 300000);
}
function admHomeAgendaConfigurar() {
  var v = prompt("Pegá el enlace (…/exec) del script que lee los eventos de hoy.\nDejalo vacío para desactivar.", admHomeAgendaUrl());
  if (v === null) return;
  v = v.trim();
  try { if (v) localStorage.setItem(AGENDA_HOY_KEY, v); else localStorage.removeItem(AGENDA_HOY_KEY); } catch (e) {}
  if (v) syncPush(AGENDA_HOY_KEY);
  _agendaHoy = null;
  admHomeCalRender();
}
function admHomeCalToggle() {
  var abierto = true;
  try { abierto = localStorage.getItem(GCAL_ABIERTO_KEY) !== "0"; localStorage.setItem(GCAL_ABIERTO_KEY, abierto ? "0" : "1"); } catch (e) {}
  admHomeCalRender();
}
function admHomeCalConfigurar() {
  var actual = ""; try { actual = localStorage.getItem(GCAL_KEY) || ""; } catch (e) {}
  var v = prompt("Mail de la cuenta de Google (o ID del calendario) que querés ver arriba.\nDejalo vacío para desconectar.", actual);
  if (v === null) return;
  v = v.trim();
  try { if (v) localStorage.setItem(GCAL_KEY, v); else localStorage.removeItem(GCAL_KEY); } catch (e) {}
  if (v) syncPush(GCAL_KEY);
  admHomeCalRender();
}

// ── WhatsApp Web al costado ─────────────────────────────────────────
// WhatsApp no deja cargarse dentro de un iframe, así que se abre en una ventana
// angosta pegada al borde derecho de la pantalla. La ventana tiene nombre: si
// ya está abierta, el botón la trae al frente en vez de abrir otra. La sesión
// es la del navegador (QR la primera vez); acá no se guarda ningún número.
var WA_VENTANA_ANCHO = 480;
function admHomeAbrirWhatsApp() {
  var sw = screen.availWidth || 1440, sh = screen.availHeight || 900;
  var sx = screen.availLeft || 0, sy = screen.availTop || 0;
  var w = Math.min(WA_VENTANA_ANCHO, sw);
  var win = window.open("https://web.whatsapp.com/", "ceotWhatsApp",
    "popup=yes,width=" + w + ",height=" + sh + ",left=" + (sx + sw - w) + ",top=" + sy);
  if (win) { try { win.focus(); } catch (e) {} }
  else alert("El navegador bloqueó la ventana de WhatsApp. Permití las ventanas emergentes para este sitio y probá de nuevo.");
}

// Tildar desde la home: mismo guardado que toggleChecklistItem(), pero sin
// renderChecklistBody() — que pisa #adm-content con la pantalla del checklist.
function admHomeChecklistToggle(itemId) {
  var estado = checklistCargarEstado();
  var mk = checklistMesKey();
  if (!estado[mk]) estado[mk] = {};
  estado[mk][itemId] = !estado[mk][itemId];
  try { localStorage.setItem("ceot_checklist_done", JSON.stringify(estado)); } catch (e) {}
  syncPush("ceot_checklist_done");
  checklistActualizarBadge();
  admHomeHudRender();
}

// Cantidad de socios activos: se cuenta de la nómina (los DOCTORES con % de
// aporte a CEOT, igual que en "Retención Ganancias") en vez de estar escrita a
// mano — decía "10" fijo y quedó viejo cuando se sumó Garmendia.
function admHomeSociosActivos() {
  try {
    return DOCTORES.filter(function(d) { return APORTE_CEOT_PCT[d.apellido] !== null; }).length;
  } catch (e) { return "—"; }
}

// ── Total CEOT con contexto ─────────────────────────────────────────
// El recuadro mostraba el total del mes en curso y, hasta que se cargaba la
// primera liquidación del mes, una raya. Ahora muestra el último mes que tiene
// datos (el actual si ya los tiene) y cuánto se movió contra el mes con datos
// anterior. Devuelve null solo si no hay ningún mes cargado.
function admHomeTotalCeotMes(id) {
  // NETO del mes: suma del NETO de cada profesional (misma cuenta que la fila
  // TOTAL de "Detalle por profesional"), no el total liquidado CEOT.
  try {
    var t = 0, hay = false;
    DOCTORES.forEach(function(d) {
      var c = calcularNetoLocal(id, d);
      if (c && c.neto) { t += c.neto; hay = true; }
    });
    if (hay) return t;
  } catch (e) {}
  return 0;
}
function admHomeTotalCeotInfo(mesAct) {
  var desde = PERIODOS_TODOS.indexOf(mesAct);
  if (desde === -1) desde = PERIODOS_TODOS.length - 1;
  var info = null;
  for (var i = desde; i >= 0; i--) {
    var t = admHomeTotalCeotMes(PERIODOS_TODOS[i]);
    if (!t) continue;
    if (!info) info = { id: PERIODOS_TODOS[i], total: t, esActual: i === desde, prevId: null, prevTotal: 0 };
    else { info.prevId = PERIODOS_TODOS[i]; info.prevTotal = t; break; }
  }
  return info;
}
function admHomeTotalCeotHtml(info, color) {
  if (!info) return '<span style="font-size:1.2rem;color:rgba(32,36,31,0.3)">—</span><div style="font-size:10.5px;color:#4d5b68;margin-top:2px">todavía sin liquidaciones</div>';
  var html = '<span class="num-cuenta" style="font-size:1.2rem;font-weight:800;color:' + color + ';font-variant-numeric:tabular-nums;white-space:nowrap">' + fmt(info.total) + '</span>';
  if (info.prevId && info.prevTotal) {
    var pct = (info.total - info.prevTotal) / Math.abs(info.prevTotal) * 100;
    var sube = pct >= 0;
    html += '<div style="font-size:10.5px;font-weight:700;margin-top:2px;white-space:nowrap;color:' + (sube ? '#1d8a5f' : '#c0392b') + '">'
      + (sube ? '▲ +' : '▼ −') + Math.abs(pct).toFixed(1).replace('.', ',') + '% <span style="font-weight:500;color:#4d5b68">vs ' + periodoInfo(info.prevId).label + '</span></div>';
  }
  if (!info.esActual) html += '<div style="font-size:10.5px;color:#4d5b68;margin-top:1px">último mes cargado</div>';
  return html;
}

// ── Curvita del NETO: últimos 12 meses ──────────────────────────────
// Al lado del número del mes: la tendencia de un vistazo. Toma hasta 12
// períodos terminando en el mes que muestra el recuadro y saltea los que no
// tienen liquidación cargada. Pasando el mouse por cada punto se ve el mes y
// el monto. Con menos de 3 meses cargados no se dibuja.
function admHomeNetoSpark(info) {
  if (!info) return "";
  var hasta = PERIODOS_TODOS.indexOf(info.id);
  if (hasta === -1) return "";
  var pts = [];
  for (var i = Math.max(0, hasta - 11); i <= hasta; i++) {
    var v = PERIODOS_TODOS[i] === info.id ? info.total : admHomeTotalCeotMes(PERIODOS_TODOS[i]);
    if (v) pts.push({ id: PERIODOS_TODOS[i], v: v });
  }
  if (pts.length < 3) return "";
  var W = 132, H = 38, pad = 4;
  var min = Infinity, max = -Infinity;
  pts.forEach(function(p) { if (p.v < min) min = p.v; if (p.v > max) max = p.v; });
  var rango = (max - min) || 1;
  var xy = pts.map(function(p, k) {
    return [pad + k * (W - pad * 2) / (pts.length - 1), pad + (1 - (p.v - min) / rango) * (H - pad * 2)];
  });
  var linea = xy.map(function(q, k) { return (k ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1); }).join(" ");
  var area = linea + " L" + xy[xy.length - 1][0].toFixed(1) + " " + H + " L" + xy[0][0].toFixed(1) + " " + H + " Z";
  var puntos = pts.map(function(p, k) {
    var ult = k === pts.length - 1;
    return '<circle cx="' + xy[k][0].toFixed(1) + '" cy="' + xy[k][1].toFixed(1) + '" r="' + (ult ? 3.6 : 6) + '"'
      + (ult ? ' fill="#ef6fa2" stroke="#1c2b3a" stroke-width="1.6"' : ' fill="transparent"')
      + '><title>' + periodoInfo(p.id).label + ': ' + fmt(p.v) + '</title></circle>';
  }).join("");
  var resumen = "NETO de los últimos " + pts.length + " meses cargados: mínimo " + fmt(min) + ", máximo " + fmt(max);
  var etiquetas = '<text x="' + pad + '" y="' + (H + 10) + '" font-size="9" fill="#4d5b68">' + periodoInfo(pts[0].id).label + '</text>'
    + '<text x="' + (W - pad) + '" y="' + (H + 10) + '" font-size="9" fill="#4d5b68" text-anchor="end">' + periodoInfo(pts[pts.length - 1].id).label + '</text>';
  return '<svg class="adm-home-spark" width="' + W + '" height="' + (H + 12) + '" viewBox="0 0 ' + W + ' ' + (H + 12) + '" role="img" aria-label="' + resumen + '" style="flex-shrink:0;display:block;overflow:visible">'
    + '<title>' + resumen + '</title>'
    + '<path d="' + area + '" fill="rgba(239,111,162,.16)"/>'
    + '<path d="' + linea + '" fill="none" stroke="#1c2b3a" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>'
    + puntos + etiquetas
    + '</svg>';
}

// ── Mes actual marcado en las pestañas ──────────────────────────────
// Las pestañas resaltan el mes que se está MIRANDO (adm-tab-act); esto marca
// además el mes de HOY con un punto, también en el Inicio, donde no hay
// ninguno activo. Va como atributo (data-hoy) y no como clase porque todas las
// pantallas reescriben className al cambiar de período.
function admMarcarMesHoy(centrar) {
  var hoy = tabMesActual(), tabHoy = null;
  PERIODOS_TODOS.forEach(function(p) {
    var t = document.getElementById("adm-tab-" + p);
    if (!t) return;
    if (p === hoy) { t.setAttribute("data-hoy", "1"); t.title = "Mes actual"; tabHoy = t; }
    else t.removeAttribute("data-hoy");
  });
  if (centrar && tabHoy && tabHoy.parentElement) {
    var caja = tabHoy.parentElement;
    caja.scrollLeft = Math.max(0, tabHoy.offsetLeft - caja.clientWidth / 2 + tabHoy.offsetWidth / 2);
  }
}

function renderAdmHome() {
  admDesactivarSidebar();
  var hb = document.getElementById("admHomeBtn");
  if (hb) hb.style.display = "none";
  var ap = document.getElementById("admAparteBtn");
  if (ap) ap.style.display = "none";
  var sn = document.getElementById("admSidenav");
  if (sn) sn.style.display = "none";
  var hbg = document.getElementById("admHamburgerBtn");
  if (hbg) hbg.style.display = "none";
  PERIODOS_TODOS.forEach(function(p) {
    var t = document.getElementById("adm-tab-" + p);
    if (t) t.className = "adm-tab";
  });

  homeSearchQ = "";
  homeSearchCat = "Todos";
  homeEditMode = false;
  admHomeCargarModLabels();
  admHomeCargarUsage();
  admHomeCargarFijados();
  admHomeCargarTema();
  checklistSincronizar();
  checklistActualizarBadge();
  var retro = admHomeTheme === "retro";

  var h = new Date().getHours();
  var saludo = h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
  var mesAct = tabMesActual();
  var garmNota = admHomeGarmendiaNota();
  var MESES_CORTO = {};
  PERIODOS_TODOS.forEach(function(id) { var i = periodoInfo(id); MESES_CORTO[id] = i.corto + " " + String(i.anio).slice(2); });

  var mesStrip = PERIODOS_TODOS.map(function(m) {
    var act = m === mesAct;
    var chipClass = retro ? "adm-home-mes-chip-retro" : "adm-home-mes-chip";
    var style = retro
      ? (act ? "flex-shrink:0;font-size:10px;padding:5px 12px;border-radius:20px;border:2px solid #0f1c28;background:#ef6fa2;color:#1c2b3a;font-weight:800;cursor:pointer;font-family:inherit"
             : "flex-shrink:0;font-size:10px;padding:5px 12px;border-radius:20px;border:2px solid #0f1c28;background:#fffaf1;color:rgba(28,43,58,.55);cursor:pointer;font-family:inherit")
      : (act ? "flex-shrink:0;font-size:10px;padding:4px 11px;border-radius:20px;border:0.5px solid #1f3a2e;background:#1f3a2e;color:#fff;font-weight:600;cursor:pointer;font-family:inherit"
             : "flex-shrink:0;font-size:10px;padding:4px 11px;border-radius:20px;border:0.5px solid rgba(32,36,31,0.15);background:rgba(32,36,31,0.06);color:rgba(32,36,31,0.45);cursor:pointer;font-family:inherit");
    return '<button class="' + chipClass + '" onclick="renderAdminPanelPage(\'' + m + '\')" style="' + style + '">' + MESES_CORTO[m] + '</button>';
  }).join("");

  // Stats de totalCeot para el mes actual
  var tc = liquidacionData.totalCeot;
  var totalMes = 0;
  if (tc && tc[mesAct]) {
    Object.values(tc[mesAct]).forEach(function(v){ totalMes += (v||0); });
  }
  var tcInfo = admHomeTotalCeotInfo(mesAct);
  var statNeto = admHomeTotalCeotHtml(tcInfo, retro ? '#1c2b3a' : '#20241f');
  var statNetoLab = tcInfo ? periodoInfo(tcInfo.id).labelLargo : periodoInfo(mesAct).labelLargo;


  var html;

  if (retro) {
    // Una sola cabecera (la barra negra de arriba ya dice CEOT ADMIN y la tira
    // de meses ya está en las pestañas): acá van el título, el tablero del mes
    // (checklist + totales), buscador y filtros en una fila, los bloques y el piso.
    html = '<div class="adm-home-retro adm-home-retro-wrap"><canvas id="admHomeBg" aria-hidden="true"></canvas><div class="adm-home-retro-inner">'
      + '<div style="display:flex;align-items:baseline;justify-content:space-between;gap:6px 12px;flex-wrap:wrap;margin-bottom:10px">'
      +   '<h1 class="adm-home-sky-txt" style="font-size:20px;font-weight:800;letter-spacing:.2px;color:#1c2b3a;margin:0">Inicio</h1>'
      +   '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span id="admHomeTareasBtn"></span><span class="adm-home-sky-txt" style="font-size:0.78rem;color:#4d5b68">' + saludo + ', Marcelo</span></div>'
      + '</div>'

      + '<div id="admHomeCal" style="position:relative;z-index:1;margin-bottom:14px"></div>'
      + '<div id="admHomeAlertaRet" style="position:relative;z-index:1"></div>'
      + '<div class="adm-home-hud" id="admHeroCard">'
      +   '<div id="admHomeHud" style="display:contents"></div>'
      +   '<div class="adm-home-hud-cell">'
      +     '<div class="adm-home-hud-lab">Neto del mes · ' + statNetoLab + '</div>'
      +     '<div style="display:flex;align-items:center;gap:6px 16px;flex-wrap:wrap"><div>' + statNeto + '</div>' + admHomeNetoSpark(tcInfo) + '</div>'
      +   '</div>'
      +   '<div class="adm-home-hud-cell" onclick="renderPendientes()" style="cursor:pointer">'
      +     '<div class="adm-home-hud-lab">Socios activos</div>'
      +     '<span class="num-cuenta" style="font-size:1.2rem;font-weight:800;color:#1c2b3a">' + admHomeSociosActivos() + '</span>'
      +     (garmNota ? '<div style="font-size:10.5px;color:#4d5b68;margin-top:2px">' + garmNota + '</div>' : '')
      +   '</div>'
      + '</div>'

      + '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px">'
      +   '<div class="adm-home-search" style="flex:1 1 260px;min-width:0;display:flex;align-items:center;gap:10px;background:#fffaf1;border:2px solid #0f1c28;border-radius:12px;padding:9px 14px;box-shadow:0 3px 0 #0f1c28">'
      +     '<span style="opacity:.5">🔍</span>'
      +     '<input id="admHomeSearchInput" oninput="admHomeBuscar(this.value)" placeholder="Buscar módulos, liquidaciones, accesos…" style="background:none;border:none;outline:none;color:#1c2b3a;font-size:16px;font-family:inherit;flex:1;min-width:0">'
      +   '</div>'
      +   '<div id="admHomeChips" style="display:flex;gap:6px;flex-wrap:wrap"></div>'
      +   '<button onclick="admHomeAbrirWhatsApp()" title="Abrir WhatsApp Web en una ventana al costado" style="flex-shrink:0;background:#d6f5df;border:2px solid #0f1c28;color:#1c2b3a;font-size:0.74rem;font-weight:700;padding:7px 13px;border-radius:20px;cursor:pointer;font-family:inherit">💬 WhatsApp</button>'
      +   '<button id="admHomeEditBtn" onclick="admHomeToggleEdit()" style="flex-shrink:0;background:#fffaf1;border:2px solid #0f1c28;color:#1c2b3a;font-size:0.74rem;font-weight:700;padding:7px 13px;border-radius:20px;cursor:pointer;font-family:inherit">✏ Editar nombres</button>'
      + '</div>'

      + '<div id="admHomeDynamic"></div>'

      + '<div class="adm-home-sky-txt adm-home-pie" style="display:flex;justify-content:space-between;font-size:10.5px;color:#4d5b68;padding-top:10px;margin-top:8px">'
      +   '<span><span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#2f9e63;border:1.5px solid #0f1c28;margin-right:5px;vertical-align:1px"></span>Conectado</span>'
      +   '<span>Admin CEOT · ' + new Date().getFullYear() + '</span>'
      + '</div>'

      + '</div><div class="adm-home-ground" id="admHomeGround" aria-hidden="true"></div></div>';
  }

  document.getElementById("adm-content").innerHTML = html;
  admMarcarMesHoy(true);
  admHomeHudRender();
  admHomeAlertaRetRender();
  admHomeCalRender();
  if (typeof tareasHoyAlEntrar === "function") tareasHoyAlEntrar();
  admHomeRenderResults();
  if (typeof backupAvisoRender === "function") backupAvisoRender();
  coInitScrollFade("admMesStripScroll", "admMesStripWrap");
  if (retro) initAdmHomeBg(); else stopAdmHomeBg();
}

// ══════ FONDO ANIMADO — VISTA RETRO (paisaje pixelado + personajes + cielo según la hora) ═════
// Cielo que cambia con la hora (día / atardecer / noche con estrellas), nubes y
// colinas en capas dibujadas a "pixeles" de 3px, y tres personajes propios en
// pixel art (bichito, caracol, pajarito). El home admin se re-renderiza seguido
// (cambio de mes, editar nombres), así que el canvas se recrea cada vez — hay
// que cortar el rAF previo antes de arrancar uno nuevo o se acumulan loops.
var _admHomeBgRaf = null;
var _admHomeBgRO = null;   // un solo ResizeObserver vivo: al cambiar de fondo sobre el mismo canvas no se apilan
function stopAdmHomeBg() {
  if (_admHomeBgRaf) { cancelAnimationFrame(_admHomeBgRaf); _admHomeBgRaf = null; }
  if (_admHomeBgRO) { _admHomeBgRO.disconnect(); _admHomeBgRO = null; }
}

// ══════ BOTÓN "CAMBIAR FONDO" — pixel art + tres fondos estilo Mac ═════
// El botón del encabezado rota entre los cuatro. En el Inicio cambia el
// dibujo animado del canvas; en el resto de las pantallas cambia el papel de
// fondo y, en los estilo Mac, los bloques pasan a vidrio esmerilado (CSS:
// body.fondo-mac + body[data-fondo]). La elección queda guardada en el navegador.
var ADM_FONDOS = [
  { id: "retro",   nombre: "Pixel art" },
  { id: "ondas",   nombre: "Ondas" },
  { id: "aurora",  nombre: "Aurora" },
  { id: "medanos", nombre: "Médanos" }
];
var admFondo = "retro";
function admFondoInfo(id) {
  for (var i = 0; i < ADM_FONDOS.length; i++) if (ADM_FONDOS[i].id === id) return ADM_FONDOS[i];
  return null;
}
function admFondoAplicar() {
  var mac = admFondo !== "retro";
  document.body.setAttribute("data-fondo", admFondo);
  document.body.classList.toggle("fondo-mac", mac);
  var btn = document.getElementById("admFondoBtn");
  if (btn) btn.title = "Cambiar fondo (ahora: " + admFondoInfo(admFondo).nombre + ")";
}
function admFondoCargar() {
  try {
    var f = localStorage.getItem("ceot_admin_fondo");
    if (admFondoInfo(f)) admFondo = f;
  } catch (e) {}
  admFondoAplicar();
}
function admFondoCambiar() {
  var i = 0;
  for (; i < ADM_FONDOS.length; i++) if (ADM_FONDOS[i].id === admFondo) break;
  admFondo = ADM_FONDOS[(i + 1) % ADM_FONDOS.length].id;
  try { localStorage.setItem("ceot_admin_fondo", admFondo); } catch (e) {}
  admFondoAplicar();
  if (document.getElementById("admHomeBg")) initAdmHomeBg();
  admFondoAviso("Fondo: " + admFondoInfo(admFondo).nombre);
}
// Cartelito que dice qué fondo quedó puesto y se va solo.
var _admFondoAvisoT = null;
function admFondoAviso(txt) {
  var el = document.getElementById("admFondoAviso");
  if (!el) {
    el = document.createElement("div");
    el.id = "admFondoAviso";
    el.setAttribute("role", "status");
    document.body.appendChild(el);
  }
  el.textContent = txt;
  el.classList.add("on");
  clearTimeout(_admFondoAvisoT);
  _admFondoAvisoT = setTimeout(function () { el.classList.remove("on"); }, 1600);
}
if (document.body) admFondoCargar();
else document.addEventListener("DOMContentLoaded", admFondoCargar);

// Paletas por momento del día. "cielo" pinta el fondo del contenedor (CSS);
// el resto lo usa el canvas. "noche" además aclara los textos sueltos sobre el cielo.
var ADM_HOME_CIELOS = {
  dia: {
    cielo: "linear-gradient(180deg, #9fd8f7 0%, #cdeefc 100%)",
    nube: "#ffffff", nubeSombra: "rgba(15,28,40,.10)",
    lejos: ["#a5dcb2", "#7fbf91"], cerca: ["#6fcb83", "#3f9a4f"], arbusto: ["#3f9a4f", "#58c26f"]
  },
  atardecer: {
    cielo: "linear-gradient(180deg, #f59a7a 0%, #fbc98b 55%, #ffe3b0 100%)",
    nube: "#ffe9de", nubeSombra: "rgba(120,50,40,.14)",
    lejos: ["#c9a98f", "#a88a73"], cerca: ["#7fae6e", "#55834d"], arbusto: ["#4d7a45", "#6a9a5c"]
  },
  noche: {
    cielo: "linear-gradient(180deg, #0e1a33 0%, #1f3157 100%)",
    nube: "#3a4d72", nubeSombra: "rgba(0,0,0,.25)",
    lejos: ["#22385a", "#1a2c49"], cerca: ["#1f4a3d", "#163a30"], arbusto: ["#163a30", "#225546"]
  }
};
function admHomeMomentoDelDia() {
  var h = new Date().getHours();
  if (h >= 7 && h < 18) return "dia";
  if (h >= 18 && h < 20) return "atardecer";
  return "noche";
}

function initAdmHomeBg() {
  stopAdmHomeBg();
  var canvas = document.getElementById("admHomeBg");
  if (!canvas) return;
  var ctx = canvas.getContext("2d");
  if (!ctx) return;
  var wrap = canvas.parentElement;
  var mac = admFondo !== "retro";
  wrap.classList.toggle("fondo-mac", mac);
  if (mac) { initAdmHomeBgMac(canvas, ctx, wrap, admFondo); return; }

  var reduceMotion = !window.matchMedia("(prefers-reduced-motion: no-preference)").matches;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var P = 3;                       // tamaño de un "pixel" del dibujo
  var width = 0, height = 0, groundY = 110, t = 0;
  var clouds = [], stars = [], walkers = [];
  var momento = null, pal = null;

  function aplicarMomento() {
    var m = admHomeMomentoDelDia();
    if (m === momento) return;
    momento = m; pal = ADM_HOME_CIELOS[m];
    wrap.style.background = pal.cielo;
    wrap.classList.toggle("cielo-noche", m === "noche");
  }

  // Personajes propios, como grillas de caracteres (cada letra = un color).
  // Dos cuadros por personaje para la animación de caminar / aletear.
  var SPR = {
    bichito: [
      ["...KKKKK...","..KGGGGGK..",".KGGGGGGGK.",".KGWKGWKGK.","KGGWKGWKGGK","KGGGGGGGGGK","KGLGGGGGLGK",".KKKKKKKKK.","..KK...KK.."],
      ["...KKKKK...","..KGGGGGK..",".KGGGGGGGK.",".KGWKGWKGK.","KGGWKGWKGGK","KGGGGGGGGGK","KGLGGGGGLGK",".KKKKKKKKK.","...KK.KK..."]
    ],
    caracol: [
      ["....KKKK....","...KPPPPK...","..KPKKKPPK..","..KPKPKPPK..","..KPKKPPPK.K","KKKKPPPPKK.K","KYYYKKKKYYYK","KYYYYYYYYYYK",".KKKKKKKKKK."],
      ["....KKKK....","...KPPPPK...","..KPKKKPPK..","..KPKPKPPK..","..KPKKPPPK.K","KKKKPPPPKKKK","KYYYKKKKYYYK","KYYYYYYYYYYK",".KKKKKKKKKK."]
    ],
    pajarito: [
      ["..KKK.....",".KBBBK....","KBWKBBKKK.","KBBBBBBOOK",".KBBBBBKK.","..KKKKK..."],
      ["..........","..KKK.....",".KBBBKKKK.","KBWKBBBOOK","KBBBBBBKK.",".KKKKKK..."]
    ]
  };
  var COL = { K:"#0f1c28", G:"#6cc36b", L:"#3f9a4f", W:"#ffffff", P:"#ef6fa2", Y:"#f2d9a6", B:"#7ec4f2", O:"#f5c542" };

  function drawSprite(rows, x, y, flip) {
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r], n = row.length;
      for (var c = 0; c < n; c++) {
        var ch = row.charAt(flip ? n - 1 - c : c);
        if (ch === ".") continue;
        ctx.fillStyle = COL[ch];
        ctx.fillRect(Math.round(x) + c * P, Math.round(y) + r * P, P, P);
      }
    }
  }
  // Círculo relleno en escalones de P (para nubes y arbustos).
  function pixBlob(x, y, r) {
    for (var dy = -r; dy <= r; dy += P) {
      var w = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)) / P) * P;
      ctx.fillRect(Math.round((x - w) / P) * P, Math.round((y + dy) / P) * P, w * 2, P);
    }
  }
  // Colina semicircular escalonada: primero la silueta en el tono oscuro
  // (queda como borde) y encima la misma silueta un pixel más chica.
  function pixHill(cx, base, r, cols) {
    var step = P * 2;
    function silueta(rad) {
      for (var x = -rad; x < rad; x += step) {
        var mid = x + step / 2;
        var h = Math.round(Math.sqrt(Math.max(0, rad * rad - mid * mid)) / P) * P;
        ctx.fillRect(Math.round(cx + x), base - h, step, h);
      }
    }
    ctx.fillStyle = cols[1]; silueta(r);
    ctx.fillStyle = cols[0]; silueta(r - P);
  }
  function pixCloud(x, y, s) {
    var puffs = [[0, 6, 6], [8, 0, 9], [20, 4, 7], [28, 8, 5]];
    ctx.fillStyle = pal.nubeSombra;
    puffs.forEach(function (p) { pixBlob(x + p[0] * s + P, y + p[1] * s + P, p[2] * s); });
    ctx.fillStyle = pal.nube;
    puffs.forEach(function (p) { pixBlob(x + p[0] * s, y + p[1] * s, p[2] * s); });
  }

  function updateGroundY() {
    var piso = document.getElementById("admHomeGround");
    if (piso) groundY = piso.getBoundingClientRect().top - canvas.getBoundingClientRect().top;
    else groundY = height - 14;
  }

  function makeScene() {
    clouds = [];
    var nc = Math.max(3, Math.round(width / 260));
    for (var i = 0; i < nc; i++) {
      clouds.push({ x: Math.random() * width, y: 24 + Math.random() * Math.min(160, height * 0.25),
                    s: 0.6 + Math.random() * 0.5, v: 0.08 + Math.random() * 0.1 });
    }
    stars = [];
    var ns = Math.round(width * Math.min(height, 500) / 9000);
    for (var j = 0; j < ns; j++) {
      stars.push({ x: Math.round(Math.random() * width / P) * P, y: Math.round(Math.random() * Math.min(height, 500) / P) * P,
                   ph: Math.random() * 6.28, big: Math.random() < 0.2 });
    }
    walkers = [
      { k: "bichito",  x: width * 0.2, dir: 1,  v: 0.35 },
      { k: "caracol",  x: width * 0.65, dir: -1, v: 0.15 },
      { k: "pajarito", x: width * 0.4, dir: 1,  v: 0.5, vuela: true }
    ];
    if (width < 500) walkers.pop();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    updateGroundY();

    if (momento === "noche") {
      for (var s = 0; s < stars.length; s++) {
        var st = stars[s];
        var a = reduceMotion ? 0.8 : 0.45 + 0.45 * Math.sin(t * 0.04 + st.ph);
        ctx.fillStyle = "rgba(255,246,214," + a.toFixed(2) + ")";
        ctx.fillRect(st.x, st.y, P, P);
        if (st.big) { ctx.fillRect(st.x - P, st.y, P * 3, P); ctx.fillRect(st.x, st.y - P, P, P * 3); }
      }
    }
    for (var c = 0; c < clouds.length; c++) pixCloud(clouds[c].x, clouds[c].y, clouds[c].s);

    // Colinas lejanas y cercanas, con un corrimiento lento (efecto de profundidad)
    var far = (t * 0.05) % 360, near = (t * 0.12) % 300, x;
    for (x = -360; x < width + 360; x += 360) pixHill(x - far + 120, groundY, 120, pal.lejos);
    for (x = -300; x < width + 300; x += 300) pixHill(x - near + 40, groundY, 70, pal.cerca);
    for (x = -260; x < width + 260; x += 260) {
      var bx = x - near + 200;
      ctx.fillStyle = pal.arbusto[0];
      pixBlob(bx, groundY - 6, 14); pixBlob(bx + 20, groundY - 10, 16); pixBlob(bx + 42, groundY - 6, 12);
      ctx.fillStyle = pal.arbusto[1];
      pixBlob(bx, groundY - 8, 11); pixBlob(bx + 20, groundY - 12, 13); pixBlob(bx + 42, groundY - 8, 9);
    }

    for (var k = 0; k < walkers.length; k++) {
      var w = walkers[k];
      var frame = SPR[w.k][Math.floor(t / (w.vuela ? 10 : 14)) % 2];
      var y = w.vuela ? 70 + Math.sin(t * 0.03 + w.x * 0.01) * 14 : groundY - frame.length * P;
      drawSprite(frame, w.x, y, w.dir < 0);
    }
  }

  function resize(w, h) {
    if (!(w > 20) || !(h > 20)) return;
    width = Math.round(w); height = Math.round(h);
    canvas.width = width * dpr; canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    makeScene();
    draw();
  }

  aplicarMomento();
  resize(wrap.clientWidth, wrap.clientHeight);
  if (window.ResizeObserver) {
    // clientWidth/clientHeight (con padding), no contentRect: el canvas cubre
    // todo el contenedor y si no se estira y los personajes se hunden en el piso.
    _admHomeBgRO = new ResizeObserver(function () { resize(wrap.clientWidth, wrap.clientHeight); });
    _admHomeBgRO.observe(wrap);
  }

  if (reduceMotion) return;

  function tick() {
    if (!canvas.isConnected) { stopAdmHomeBg(); return; }
    t++;
    if (t % 1800 === 0) aplicarMomento();   // ~cada 30 s revisa si cambió el momento del día
    for (var i = 0; i < clouds.length; i++) {
      clouds[i].x -= clouds[i].v;
      if (clouds[i].x < -140) clouds[i].x = width + 20;
    }
    for (var k = 0; k < walkers.length; k++) {
      var w = walkers[k];
      w.x += w.dir * w.v;
      if (w.x > width + 40) w.x = -40;
      else if (w.x < -40) w.x = width + 40;
      if (Math.random() < 0.0009) w.dir *= -1;
    }
    draw();
    _admHomeBgRaf = requestAnimationFrame(tick);
  }
  _admHomeBgRaf = requestAnimationFrame(tick);
}

// ══════ FONDOS ESTILO MAC (Ondas · Aurora · Médanos) ═════════════
// Se dibujan en un canvas chico (1/3 a 1/8 del tamaño real) y el navegador lo
// agranda con suavizado: los degradados salen difuminados casi gratis y cada
// cuadro cuesta poco. La escena ocupa la primera pantalla del Inicio; más
// abajo se funde con el papel de fondo (el mismo de las demás pantallas), así
// los bloques de abajo no quedan sobre una mancha de color plano.
var ADM_MAC_ONDAS = [
  ["#5b3fd1", "#8b5cf6"], ["#8b4fd8", "#d65db1"], ["#c9509f", "#f2708a"],
  ["#ee6f7a", "#ff9a6b"], ["#ff8f5e", "#ffc46b"]
];
var ADM_MAC_BLOBS = [
  { c: "rgba(45,212,191,.85)", r: .55, ax: .32, ay: .3,  fx: .07, fy: .05, p: 0 },
  { c: "rgba(59,130,246,.80)", r: .6,  ax: .7,  ay: .55, fx: .05, fy: .08, p: 2 },
  { c: "rgba(168,85,247,.75)", r: .5,  ax: .5,  ay: .85, fx: .06, fy: .04, p: 4 },
  { c: "rgba(16,185,129,.65)", r: .45, ax: .15, ay: .75, fx: .08, fy: .06, p: 1 },
  { c: "rgba(236,72,153,.45)", r: .4,  ax: .88, ay: .2,  fx: .05, fy: .07, p: 3 }
];
var ADM_MAC_MEDANOS = {
  manana: { cielo: ["#f7c8b0", "#fbe3c8", "#cfe3f2"], sol: "#fff3d6", lejos: "#e5b8a6", medio: "#d99a86", cerca: "#c27c6b", luz: .5 },
  dia:    { cielo: ["#7fb6ea", "#a9d0f2", "#e6f1fb"], sol: "#ffffff", lejos: "#e9cfa5", medio: "#ddb37f", cerca: "#c9955e", luz: .35 },
  tarde:  { cielo: ["#3d2c6b", "#c45a6a", "#f6a65e"], sol: "#ffd28a", lejos: "#b0607a", medio: "#8a4a6e", cerca: "#5e3460", luz: .55 },
  noche:  { cielo: ["#060b1f", "#14204a", "#2b3a6b"], sol: "#dfe6ff", lejos: "#26305a", medio: "#1c2548", cerca: "#121a36", luz: .2 }
};
function admMacMomento() {
  var h = new Date().getHours();
  return h >= 6 && h < 10 ? "manana" : h >= 10 && h < 18 ? "dia" : h >= 18 && h < 21 ? "tarde" : "noche";
}
function admMacMix(a, b, k) {
  var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  var r = Math.round(((pa >> 16) & 255) * (1 - k) + ((pb >> 16) & 255) * k);
  var g = Math.round(((pa >> 8) & 255) * (1 - k) + ((pb >> 8) & 255) * k);
  var bl = Math.round((pa & 255) * (1 - k) + (pb & 255) * k);
  return "rgb(" + r + "," + g + "," + bl + ")";
}

function initAdmHomeBgMac(canvas, ctx, wrap, id) {
  wrap.style.background = "";
  wrap.classList.remove("cielo-noche");
  var reduceMotion = !window.matchMedia("(prefers-reduced-motion: no-preference)").matches;
  var escala = id === "aurora" ? 8 : id === "ondas" ? 4 : 3;
  var W = 0, H = 0, Hv = 0, t0 = performance.now();

  // Médanos: el color sigue la hora real, con un fundido de 1,2 s al cambiar.
  var mActual = null, mPrev = null, mCambio = 0;

  function ondas(W, H, t) {
    var bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#2a1b6e"); bg.addColorStop(.55, "#4b2a9a"); bg.addColorStop(1, "#7a3aa8");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < ADM_MAC_ONDAS.length; i++) {
      var base = H * (.28 + i * .15), amp = H * (.09 + i * .012), sp = .45 + i * .1, f = (1.6 + i * .35) / W * Math.PI;
      var g = ctx.createLinearGradient(0, base - amp, W, base + H * .3);
      g.addColorStop(0, ADM_MAC_ONDAS[i][0]); g.addColorStop(1, ADM_MAC_ONDAS[i][1]);
      ctx.beginPath(); ctx.moveTo(0, H);
      for (var x = 0; x <= W; x += 2) {
        ctx.lineTo(x, base + Math.sin(x * f + t * sp + i * 1.7) * amp + Math.sin(x * f * .47 - t * sp * .6 + i) * amp * .6);
      }
      ctx.lineTo(W, H); ctx.closePath();
      ctx.shadowColor = "rgba(20,0,40,.35)"; ctx.shadowBlur = 6; ctx.shadowOffsetY = -2;
      ctx.fillStyle = g; ctx.fill();
    }
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    var hl = ctx.createRadialGradient(W * .2, H * .1, 0, W * .2, H * .1, W * .5);
    hl.addColorStop(0, "rgba(255,255,255,.18)"); hl.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = hl; ctx.fillRect(0, 0, W, H);
  }

  function aurora(W, H, t) {
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#071226"); bg.addColorStop(1, "#0d1f45");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    var D = Math.max(W, H);
    ADM_MAC_BLOBS.forEach(function (b) {
      var x = W * (b.ax + .25 * Math.sin(t * b.fx * 5 + b.p)), y = H * (b.ay + .25 * Math.cos(t * b.fy * 5 + b.p * 1.3));
      var r = D * b.r * (1 + .18 * Math.sin(t * .7 + b.p));
      var g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, b.c); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    });
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "rgba(5,10,30,.18)"; ctx.fillRect(0, 0, W, H);
  }

  function medanos(W, H, t) {
    var m = admMacMomento();
    if (m !== mActual) { mPrev = mActual || m; mActual = m; mCambio = t; }
    var k = Math.min(1, (t - mCambio) / 1.2), A = ADM_MAC_MEDANOS[mPrev], B = ADM_MAC_MEDANOS[mActual];
    function col(key, i) { return i == null ? admMacMix(A[key], B[key], k) : admMacMix(A[key][i], B[key][i], k); }
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, col("cielo", 0)); sky.addColorStop(.55, col("cielo", 1)); sky.addColorStop(1, col("cielo", 2));
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // sol / luna con halo
    var sx = W * .74, sy = H * (.28 + .03 * Math.sin(t * .1));
    var halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, H * .9);
    halo.addColorStop(0, "rgba(255,255,255," + (A.luz * (1 - k) + B.luz * k) + ")"); halo.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = halo; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = col("sol"); ctx.beginPath(); ctx.arc(sx, sy, H * .07, 0, 7); ctx.fill();
    if (mActual === "noche") {
      ctx.fillStyle = "rgba(255,255,255,.7)";
      for (var s = 0; s < 40; s++) {
        ctx.globalAlpha = .4 + .4 * Math.sin(t * .8 + s);
        ctx.fillRect((s * 97.3 % 100) / 100 * W, (s * 53.7 % 100) / 100 * H * .5, 1, 1);
      }
      ctx.globalAlpha = 1;
    }
    // nubes suaves que cruzan el cielo
    var nubeCol = mActual === "noche" ? "rgba(140,160,210,.18)" : "rgba(255,255,255,.55)";
    for (var n = 0; n < 4; n++) {
      var nx = ((n * .31 + t * (.025 + n * .008)) % 1.4 - .2) * W, ny = H * (.12 + n * .09), nr = H * (.08 + n * .02);
      var ng = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr * 2.4);
      ng.addColorStop(0, nubeCol); ng.addColorStop(1, "rgba(255,255,255,0)");
      ctx.save(); ctx.translate(nx, ny); ctx.scale(2.2, 1); ctx.translate(-nx, -ny);
      ctx.fillStyle = ng; ctx.fillRect(nx - nr * 2.4, ny - nr * 2.4, nr * 4.8, nr * 4.8); ctx.restore();
    }
    // tres filas de médanos que se desplazan (las cercanas más rápido: profundidad)
    [["lejos", .58, .07, .012, 1.4], ["medio", .7, .09, .02, 1.1], ["cerca", .84, .1, .032, .8]].forEach(function (L, i) {
      var base = H * L[1], amp = H * L[2], off = t * L[3] * W * 2.4, f = L[4] / W * Math.PI * 2;
      var g = ctx.createLinearGradient(0, base - amp, 0, H);
      g.addColorStop(0, col(L[0])); g.addColorStop(1, col(L[0]).replace("rgb", "rgba").replace(")", ",.85)"));
      ctx.beginPath(); ctx.moveTo(0, H);
      for (var x = 0; x <= W; x += 2) {
        var xx = x + off;
        ctx.lineTo(x, base - amp * (.6 * Math.sin(xx * f + i) + .4 * Math.sin(xx * f * 2.3 + i * 2)));
      }
      ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
    });
  }

  var escena = id === "aurora" ? aurora : id === "medanos" ? medanos : ondas;

  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    escena(W, Hv, t);
    // Borde inferior de la escena: se desvanece hacia el papel de fondo.
    if (H > Hv) {
      var fade = Math.round(Hv * .22);
      ctx.globalCompositeOperation = "destination-out";
      var g = ctx.createLinearGradient(0, Hv - fade, 0, Hv);
      g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,1)");
      ctx.fillStyle = g; ctx.fillRect(0, Hv - fade, W, fade);
      ctx.globalCompositeOperation = "source-over";
    }
  }

  function resize() {
    var w = wrap.clientWidth, h = wrap.clientHeight;
    if (!(w > 20) || !(h > 20)) return;
    W = Math.max(40, Math.round(w / escala));
    H = Math.max(40, Math.round(h / escala));
    // La escena llena la primera pantalla (sin el encabezado), no todo el Inicio.
    Hv = Math.min(H, Math.round(Math.max(460, window.innerHeight - 70) / escala));
    canvas.width = W; canvas.height = H;
    draw((performance.now() - t0) / 1000);
  }

  resize();
  if (window.ResizeObserver) {
    _admHomeBgRO = new ResizeObserver(resize);
    _admHomeBgRO.observe(wrap);
  }
  if (reduceMotion) return;

  function tick(now) {
    // Si se fue del Inicio, el canvas ya no está en la página: cortar el loop.
    if (!canvas.isConnected) { stopAdmHomeBg(); return; }
    draw((now - t0) / 1000);
    _admHomeBgRaf = requestAnimationFrame(tick);
  }
  _admHomeBgRaf = requestAnimationFrame(tick);
}

// ══════ RECORDATORIO WHATSAPP — HORARIOS Y ASISTENCIA ═══════════
// Del 24 al fin de mes, Marce le pasa por WhatsApp al estudio (2236796006) el
// Sheet de horarios y asistencia (r3-1 del checklist). Esto no manda nada solo
// —WhatsApp Web no deja adjuntar un archivo por link—, pero deja todo servido:
// un botón abre el Sheet ya exportado como .xlsx, otro abre el chat de
// WhatsApp con el mensaje escrito. Se descarta solo al mes siguiente.
var WA_HORARIOS_NUMERO = "5492236796006"; // 54 + 9 (celular AR) + 223 (Mar del Plata) + 6796006
var WA_HORARIOS_SHEET_ID = "1M-l1KHAoRRFL7MLpmQY4tXCtY0SLj14Dm0ucQWsR5fA";

// Los dos links que daba el cartel flotante (retirado el 20/11/2026: la tarea
// ya sale en "Tareas de hoy"), ahora al lado de la tarea r3-1.
function waHorariosLinksHtml() {
  var MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
  var mensaje = "Hola! Te paso el Sheet de horarios y asistencia de " + MESES[new Date().getMonth()] + ".";
  var waUrl = "https://wa.me/" + WA_HORARIOS_NUMERO + "?text=" + encodeURIComponent(mensaje);
  // Sheet del año en curso (uno por año, ver horasSheets en js/sueldo-b.js);
  // si el de este año todavía no se cargó, el último que haya.
  var anioHoy = new Date().getFullYear(), sheetId = WA_HORARIOS_SHEET_ID, avisoAnio = "";
  if (typeof horasSheetId === "function") {
    var ult = horasSheetUltimo();
    sheetId = horasSheetId(anioHoy) || (ult && ult.id) || WA_HORARIOS_SHEET_ID;
    if (!horasSheetId(anioHoy)) avisoAnio = " — OJO: no hay Sheet de " + anioHoy + " cargado, es el de " + (ult ? ult.anio : "?") + " (pegá el nuevo en Sueldo B)";
  }
  var sheetUrl = "https://docs.google.com/spreadsheets/d/" + sheetId + "/export?format=xlsx";
  var st = "flex-shrink:0;white-space:nowrap;text-decoration:none;font-size:0.68rem;font-weight:700;padding:3px 9px;border-radius:12px;border:1.5px solid #1c2b3a;background:#fff;color:#1c2b3a";
  return '<a href="' + sheetUrl + '" target="_blank" rel="noopener" onclick="event.stopPropagation()" style="' + st + '" title="Descargá el archivo y arrastralo al chat' + avisoAnio + '">Sheet ↓' + (avisoAnio ? ' ⚠' : '') + '</a>'
    + '<a href="' + waUrl + '" target="_blank" rel="noopener" onclick="event.stopPropagation()" style="' + st + '">WhatsApp ↗</a>';
}

// ══════ CUÁNTO RETIRAR (r1-1) ═══════════════════════════════════
// A principio de mes se retira efectivo del banco para pagar lo del mes
// ANTERIOR: Sueldos B + fondo de caja chica + servicios que se pagan en
// efectivo o Pago Fácil. Todo sale del bloque del mes anterior del sheet
// Gastos y Pagos (GASTOS MENSUALES, js/gastos-obra.js): Sueldo B = suma de la
// columna B por empleado; caja chica = "FONDO CAJA CHICA"; servicios =
// gpAPagar() (sin débitos automáticos; si un importe falta usa el último
// conocido y lo marca como estimado). Solo lectura.
function retiroMesId(d) {
  var x = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  return MESES_NOMBRES[x.getMonth()] + (x.getFullYear() === PERIODOS_ANIO_BASE ? "" : String(x.getFullYear()));
}
function retiroCalcular(mes) {
  var d = GP_DATA && GP_DATA.porMes[mes];
  if (!d) return null;
  var sc = d.sec || {}, emp = (d.emp || []).filter(function (e) { return e.sb != null && e.sb > 0; });
  var sb = emp.reduce(function (a, e) { return a + e.sb; }, 0);
  var g = gpAPagar(mes);
  var ef = gpSuma(g.efectivo), pf = gpSuma(g.pagofacil);
  // La caja chica es un monto fijo: si el bloque todavía no la tiene, la del
  // último mes anterior que sí la tenga.
  var caja = sc.cajaChica, cajaDe = null;
  if (caja == null) {
    for (var i = GP_DATA.meses.indexOf(mes) - 1; i >= 0; i--) {
      var s2 = GP_DATA.porMes[GP_DATA.meses[i]].sec || {};
      if (s2.cajaChica != null) { caja = s2.cajaChica; cajaDe = GP_DATA.meses[i]; break; }
    }
  }
  return {
    mes: mes, emp: emp, sb: sb, caja: caja || 0, cajaFalta: caja == null, cajaDe: cajaDe,
    efectivo: g.efectivo, pagofacil: g.pagofacil, ef: ef, pf: pf,
    estim: gpHayEstim(g.efectivo) || gpHayEstim(g.pagofacil), proyectado: !!d.proyectado,
    total: sb + caja + ef + pf
  };
}
function retiroHtml(r, err) {
  var cab = '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px">'
    + '<div style="font-size:1.1rem;font-weight:800;color:#1c2b3a">Cuánto retirar</div>'
    + '<button type="button" onclick="retiroCerrar()" title="Cerrar" style="border:none;background:none;cursor:pointer;font-size:1.3rem;line-height:1;color:#4d5b68">✕</button></div>';
  if (err) return cab + '<div style="margin-top:12px;font-size:.85rem;color:#b13a2c">' + err + '</div>';
  if (!r) return cab + '<div style="margin-top:12px;font-size:.85rem;color:#4d5b68">⏳ Trayendo el sheet Gastos y Pagos…</div>';
  var nom = (typeof periodoNombre === "function") ? periodoNombre(r.mes) : r.mes;
  var lin = function (lbl, val, sub) {
    return '<div style="display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-top:1px dashed rgba(15,28,40,.12);font-size:.86rem">'
      + '<span>' + lbl + (sub ? '<div style="font-size:.7rem;color:#4d5b68">' + sub + '</div>' : '') + '</span>'
      + '<b style="white-space:nowrap">' + fmt(val) + '</b></div>';
  };
  var det = function (arr) {
    return arr.map(function (f) {
      var nota = gpNotaImp(f);
      return '<div style="display:flex;justify-content:space-between;gap:8px;font-size:.74rem;padding:2px 0;color:#4d5b68">'
        + '<span>' + gpLimpio(f.rubro) + (nota ? ' <i>(' + nota + ')</i>' : '') + '</span><span>' + (gpImp(f) != null ? fmt(gpImp(f)) : '—') + '</span></div>';
    }).join("");
  };
  return cab
    + '<div style="font-size:.78rem;color:#4d5b68;margin-top:2px">Lo de <b>' + nom + '</b> (bloque del sheet Gastos y Pagos)</div>'
    + '<div style="margin-top:10px">'
    + lin('Sueldos B', r.sb, r.emp.length ? r.emp.length + ' empleado(s)' : '⚠ Todavía no hay Sueldo B cargado en el sheet')
    + lin('Fondo caja chica', r.caja, r.cajaFalta ? '⚠ No está en el sheet' : (r.cajaDe ? 'monto fijo (el de ' + ((typeof periodoNombre === "function") ? periodoNombre(r.cajaDe) : r.cajaDe) + ')' : 'monto fijo'))
    + lin('Servicios en efectivo', r.ef, r.efectivo.length + ' ítem(s)')
    + lin('Servicios en Pago Fácil', r.pf, r.pagofacil.length + ' ítem(s)')
    + '<div style="display:flex;justify-content:space-between;padding:10px 0 4px;margin-top:4px;border-top:2px solid #1c2b3a;font-size:1rem;font-weight:800;color:#1c2b3a"><span>Total a retirar' + (r.estim ? ' (aprox.)' : '') + '</span><span>' + fmt(r.total) + '</span></div>'
    + (r.estim || r.proyectado ? '<div style="font-size:.72rem;color:#a06e00">Algunos servicios todavía no tienen importe en el sheet: se usa el último conocido.</div>' : '')
    + '</div>'
    + '<details style="margin-top:10px"><summary style="cursor:pointer;font-size:.78rem;font-weight:700;color:#4d5b68">Ver detalle</summary>'
    + (r.emp.length ? '<div style="font-size:.72rem;font-weight:700;margin-top:6px">Sueldos B</div>' + r.emp.map(function (e) { return '<div style="display:flex;justify-content:space-between;font-size:.74rem;padding:2px 0;color:#4d5b68"><span>' + gpLimpio(e.nombre) + '</span><span>' + fmt(e.sb) + '</span></div>'; }).join("") : '')
    + (r.efectivo.length ? '<div style="font-size:.72rem;font-weight:700;margin-top:6px">Efectivo</div>' + det(r.efectivo) : '')
    + (r.pagofacil.length ? '<div style="font-size:.72rem;font-weight:700;margin-top:6px">Pago Fácil</div>' + det(r.pagofacil) : '')
    + '</details>'
    + '<div style="margin-top:14px;display:flex;justify-content:flex-end;gap:8px">'
    + '<button type="button" onclick="retiroCerrar();renderGastosPagos()" style="cursor:pointer;font-family:inherit;font-weight:700;font-size:.8rem;padding:7px 14px;border-radius:10px;border:1.5px solid #1c2b3a;background:#fff;color:#1c2b3a">Gastos y Pagos →</button>'
    + '<button type="button" onclick="retiroCerrar()" style="cursor:pointer;font-family:inherit;font-weight:700;font-size:.8rem;padding:7px 18px;border-radius:10px;border:2px solid #0f1c28;background:#1c2b3a;color:#fff">Listo</button>'
    + '</div>';
}
function retiroAbrir() {
  var ov = document.getElementById("retiroOverlay");
  if (!ov) {
    ov = document.createElement("div");
    ov.id = "retiroOverlay";
    ov.style.cssText = "position:fixed;inset:0;z-index:9001;background:rgba(15,28,40,.45);display:flex;align-items:flex-start;justify-content:center;padding:40px 16px;overflow-y:auto";
    ov.onclick = function (e) { if (e.target === ov) retiroCerrar(); };
    ov.innerHTML = '<div id="retiroCaja" role="dialog" aria-label="Cuánto retirar" style="width:100%;max-width:480px;background:#fffaf1;border:2px solid #0f1c28;border-radius:14px;padding:18px 20px;box-shadow:0 10px 40px rgba(0,0,0,.25);font-family:inherit"></div>';
    document.body.appendChild(ov);
  }
  ov.style.display = "flex";
  var caja = document.getElementById("retiroCaja");
  var mes = retiroMesId(new Date());
  var pintar = function () {
    var r = retiroCalcular(mes);
    caja.innerHTML = r ? retiroHtml(r) : retiroHtml(null, 'El sheet Gastos y Pagos no tiene el bloque de <b>' + ((typeof periodoNombre === "function") ? periodoNombre(mes) : mes) + '</b>.');
  };
  if (GP_DATA) { pintar(); return; }
  caja.innerHTML = retiroHtml(null);
  gpFetch(function (data, err) {
    if (!document.getElementById("retiroCaja")) return;
    if (!data) { caja.innerHTML = retiroHtml(null, 'No se pudo traer el sheet (' + (err || '?') + ').'); return; }
    pintar();
  });
}
function retiroCerrar() {
  var ov = document.getElementById("retiroOverlay");
  if (ov) ov.style.display = "none";
}

// ══════ CHECKLIST MENSUAL ═══════════════════════════════════════
// Rutina administrativa fija (01-10 / 10-20 / 20-30 de cada mes). El estado de
// tildado se guarda en localStorage por año-mes, así se reinicia solo cada mes.

var CHECKLIST_RANGOS = {
  r1: { label: "Del 01 al 10", diaHasta: 10 },
  r2: { label: "Del 10 al 20", diaHasta: 20 },
  r3: { label: "Del 20 al 30", diaHasta: 31 }
};

var CHECKLIST_ITEMS = [
  { id:"r1-1", rango:"r1", texto:"Retiro efectivo del banco (Sueldos B, caja chica y servicios) desde la CC 094-351474/7" },
  { id:"r1-2", rango:"r1", texto:"Cargo las horas extras en el panel admin (según Sheet), emito los recibos de Sueldos B" },
  { id:"r1-3", rango:"r1", texto:"Pago Sueldos, cargas y sindicatos (el estudio me envía todo — Lorena)" },
  { id:"r1-4", rango:"r1", texto:"Cargo en el panel los archivos CSV que descargo de la página de CEM, transfiero lo que corresponda a los profesionales" },
  { id:"r1-5", rango:"r1", texto:"Descargo servicios para pagar en efectivo / Pago Fácil" },
  { id:"r1-6", rango:"r1", texto:"Transfiero según facturas recibidas los importes a los distintos proveedores" },
  { id:"r1-7", rango:"r1", texto:"Los miércoles reviso Débitos en la oficina de Convenios/Facturación" },
  { id:"r1-8", rango:"r1", texto:"Transfiero en concepto de dividendos y sueldos honorarios médicos" },
  { id:"r1-9", rango:"r1", texto:"Depósito de cheque semanal" },
  { id:"r1-10", rango:"r1", texto:"Tareas asignadas por profesionales" },

  { id:"r2-1", rango:"r2", texto:"Valores convenio (actualizaciones)" },
  { id:"r2-2", rango:"r2", texto:"Transfiero en concepto de dividendos honorarios médicos — en el 4to cheque descuento IIBB (si correspondiese)" },
  { id:"r2-3", rango:"r2", texto:"Depósito de cheque semanal" },
  { id:"r2-4", rango:"r2", texto:"Tareas asignadas por profesionales" },
  { id:"r2-5", rango:"r2", texto:"Actualizo listado de débitos" },
  { id:"r2-6", rango:"r2", texto:"CC Colón (factura a la Clínica) de CEOT y de Garmendia / Fisser y Guilera (Elizabeth)" },
  { id:"r2-7", rango:"r2", texto:"Desde el Panel Admin, subo archivos CEOT + ART + Factura Colón (FAC) y proceso para obtener los importes a distribuir en el cheque de OSDE y en los diferidos" },

  { id:"r3-1", rango:"r3", texto:"Envío información de horarios e inasistencias al estudio" },
  { id:"r3-2", rango:"r3", texto:"Desde el panel descargo lo que corresponde pagar de CPSM y lo subo al portal de ellos" },
  { id:"r3-3", rango:"r3", texto:"Transfiero en concepto de dividendos honorarios médicos — en el 5to cheque descuento CPSM" },
  { id:"r3-4", rango:"r3", texto:"CC CEM y emito la factura correspondiente" },
  { id:"r3-5", rango:"r3", texto:"Una vez cargadas todas las acreditaciones y calculado el % que guardamos para retenciones (después de la acreditación del cheque de OSDE)" }
];

// ── Atajo de cada tarea al lugar donde se hace ──────────────────────
// Una tarea del checklist dice QUÉ hay que hacer; esto dice DÓNDE: un botón al
// lado que abre el módulo (fn) o el acceso externo (acc = título en
// ACCESOS_DATA). Las tareas que se hacen fuera del panel (banco, estudio,
// depósito de cheques) no llevan atajo. Si un acceso se renombra o se borra,
// su atajo simplemente no se dibuja.
var CHECKLIST_IR = {
  "r1-1": { lbl: "Cuánto retirar",      fn: "retiroAbrir()" },
  "r1-2": { lbl: "Sueldo B",            fn: "renderSueldoB()" },
  "r1-4": { lbl: "Importar",            fn: "abrirImportModal()" },
  "r1-6": { lbl: "Facturas",            fn: "renderFacturas()" },
  "r1-7": { lbl: "Débitos",             fn: "renderDebitos()" },
  "r1-8": { lbl: "Transferencias",      fn: "abrirSueldoDirectorMesActual()" },
  "r2-1": { lbl: "Convenios",           fn: "renderConvenios()" },
  "r2-2": { lbl: "Transferencias",      fn: "abrirSueldoDirectorMesActual()" },
  "r2-5": { lbl: "Débitos",             fn: "renderDebitos()" },
  "r2-6": { lbl: "CC Clínica Colón",    acc: "CC Clínica Colón" },
  "r2-7": { lbl: "Importar",            fn: "abrirImportModal()" },
  "r3-2": { lbl: "CPSM",                fn: "renderCpsm()" },
  "r3-3": { lbl: "Transferencias",      fn: "abrirSueldoDirectorMesActual()" },
  "r3-4": { lbl: "CC CEM MDP",          acc: "CC CEM MDP" },
  "r3-5": { lbl: "Retención Ganancias", fn: "renderAporteCeot()" }
};
// Va adentro de un <label>: <button>/<a> son contenido interactivo, así que
// tocarlos no tilda la tarea.
function checklistIrHtml(itemId) {
  var ir = CHECKLIST_IR[itemId];
  if (!ir) return "";
  var st = "flex-shrink:0;display:inline-flex;align-items:center;gap:3px;white-space:nowrap;text-decoration:none;cursor:pointer;font-family:inherit;font-size:0.68rem;font-weight:700;line-height:1.2;padding:3px 9px;border-radius:12px;border:1.5px solid #0f1c28;background:#fffaf1;color:#1c2b3a";
  if (ir.fn) return '<button type="button" class="chk-ir" onclick="event.stopPropagation();' + ir.fn + '" style="' + st + '">' + ir.lbl + ' →</button>';
  var acc = (typeof ACCESOS_DATA !== "undefined" ? ACCESOS_DATA : []).filter(function(a) { return a.title === ir.acc && a.url; })[0];
  if (!acc) return "";
  return '<a class="chk-ir" href="' + acc.url + '" target="_blank" rel="noopener" onclick="event.stopPropagation()" style="' + st + '">' + ir.lbl + ' ↗</a>';
}

function checklistMesKey(d) {
  d = d || new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
}
function checklistCargarEstado() {
  try { return JSON.parse(localStorage.getItem("ceot_checklist_done") || "{}"); }
  catch (e) { return {}; }
}
// Estado compartido entre dispositivos (y legible por el recordatorio diario):
// se trae del Sheet al abrir el home/checklist y se sube con cada tildado.
// La primera vez sube lo que ya había en este navegador para sembrar el Sheet.
var _checklistSincronizado = false;
function checklistSincronizar() {
  if (_checklistSincronizado) return;
  _checklistSincronizado = true;
  syncPull("ceot_checklist_done", function() {
    checklistActualizarBadge();
    admHomeHudRender();
    if (typeof tareasHoyRepintar === "function") tareasHoyRepintar();
    if (document.getElementById("adm-content") && document.querySelector("#adm-content .adm-sec-title") &&
        /Checklist mensual/.test(document.querySelector("#adm-content .adm-sec-title").textContent)) renderChecklistBody();
  });
  try {
    if (!localStorage.getItem("ceot_checklist_seeded") && localStorage.getItem("ceot_checklist_done")) {
      setTimeout(function() {
        syncPush("ceot_checklist_done");
        try { localStorage.setItem("ceot_checklist_seeded", "1"); } catch (e) {}
      }, 4000);
    }
  } catch (e) {}
}
function checklistItemDone(itemId) {
  var estado = checklistCargarEstado();
  var mk = checklistMesKey();
  return !!(estado[mk] && estado[mk][itemId]);
}
function toggleChecklistItem(itemId) {
  var estado = checklistCargarEstado();
  var mk = checklistMesKey();
  if (!estado[mk]) estado[mk] = {};
  estado[mk][itemId] = !estado[mk][itemId];
  try { localStorage.setItem("ceot_checklist_done", JSON.stringify(estado)); } catch (e) {}
  syncPush("ceot_checklist_done");
  renderChecklistBody();
  checklistActualizarBadge();
}
function checklistVencidos() {
  var dia = new Date().getDate();
  return CHECKLIST_ITEMS.filter(function(it) {
    return dia > CHECKLIST_RANGOS[it.rango].diaHasta && !checklistItemDone(it.id);
  });
}
// Botón "Checklist" del header — aro de progreso (hechas/total del mes), con el
// mismo lenguaje visual del tema Home activo (papel/verde vs. pixel/retro). El
// aro se pone rojo si hay tareas atrasadas — es el "aviso" pedido.
function checklistActualizarBadge() {
  var btn = document.getElementById("btnChecklist");
  var inner = document.getElementById("checklistBtnInner");
  if (!btn || !inner) return;

  var total = CHECKLIST_ITEMS.length;
  var done = CHECKLIST_ITEMS.filter(function(it) { return checklistItemDone(it.id); }).length;
  var vencidos = checklistVencidos().length;
  var pct = total ? done / total : 0;
  var r = 7, circ = 2 * Math.PI * r;
  var offset = circ * (1 - pct);

  var retro = (typeof admHomeTheme !== "undefined") && admHomeTheme === "retro";
  var ringColor  = vencidos > 0 ? (retro ? "#c0392b" : "#b13a2c") : (retro ? "#0f1c28" : "#1f3a2e");
  var trackColor = retro ? "rgba(15,28,40,.25)" : "rgba(31,58,46,.18)";
  var textColor  = retro ? "#1c2b3a" : "#1f3a2e";

  if (retro) {
    btn.style.cssText = "background:#f5c542;color:" + textColor + ";border:2px solid #0f1c28;border-radius:16px;padding:4px 12px;font-weight:700;font-family:inherit;cursor:pointer";
  } else {
    btn.style.cssText = "background:#fbf8f0;color:" + textColor + ";border:none;border-radius:8px;padding:6px 12px;font-weight:500;font-family:inherit;cursor:pointer";
  }

  inner.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 18 18">' +
      '<circle cx="9" cy="9" r="' + r + '" fill="none" stroke="' + trackColor + '" stroke-width="3"></circle>' +
      '<circle cx="9" cy="9" r="' + r + '" fill="none" stroke="' + ringColor + '" stroke-width="3" stroke-dasharray="' + circ.toFixed(2) + '" stroke-dashoffset="' + offset.toFixed(2) + '" stroke-linecap="round" transform="rotate(-90 9 9)"></circle>' +
    '</svg>' +
    '<span style="font-size:12px">Checklist · ' + done + '/' + total + '</span>';
}

function renderChecklist() {
  checklistSincronizar();
  cerrarAdmSidenav();
  admDesactivarSidebar();
  PERIODOS_TODOS.forEach(function(p) {
    var t = document.getElementById("adm-tab-" + p);
    if (t) t.className = "adm-tab";
  });
  renderChecklistBody();
}

// Solo redibuja el contenido (sin tocar sidebar/scroll) — la usa toggleChecklistItem()
// para que tildar un ítem no dispare el scrollTo(0,0) de admDesactivarSidebar().
function renderChecklistBody() {
  var dia = new Date().getDate();
  var html = '<div class="adm-sec-title">Checklist mensual</div>'
    + '<div style="font-size:.72rem;color:rgba(32,36,31,.45);margin:-6px 0 14px">Se reinicia solo cada mes — lo tildado acá no afecta lo tildado el mes pasado.</div>'
    + '<a href="img/mapa-tareas-mes.png" target="_blank" rel="noopener" style="display:inline-block;margin:-4px 0 14px;font-size:.78rem;font-weight:600;color:#1f3a2e;background:#E1F5EE;border:1px solid #5DCAA5;border-radius:8px;padding:6px 10px;text-decoration:none">🗺️ Ver mapa del mes (quién hace qué)</a> '
    // Tablero de tareas (artifact privado de Claude, hay que estar logueado en claude.ai):
    // estado de las tareas programadas + checklist por quién la hace.
    + '<a href="https://claude.ai/artifact/ANJSyD3aBsx6RD5ZUFi7xM" target="_blank" rel="noopener" style="display:inline-block;margin:-4px 0 14px;font-size:.78rem;font-weight:600;color:#141414;background:#fff;border:2px solid #141414;border-radius:8px;padding:5px 10px;text-decoration:none">📋 Tablero de tareas (qué corrió solo) ↗</a>';

  Object.keys(CHECKLIST_RANGOS).forEach(function(rk) {
    var r = CHECKLIST_RANGOS[rk];
    var vencidoRango = dia > r.diaHasta;
    var items = CHECKLIST_ITEMS.filter(function(it) { return it.rango === rk; });
    html += '<div style="margin-bottom:18px">'
      + '<div style="background:#1f3a2e;color:#fff;font-weight:700;font-size:.85rem;padding:8px 12px;border-radius:8px 8px 0 0">' + r.label + ' de cada mes</div>'
      + '<div style="border:1px solid rgba(32,36,31,.12);border-top:none;border-radius:0 0 8px 8px;overflow:hidden">';
    items.forEach(function(it) {
      var done = checklistItemDone(it.id);
      var atrasada = vencidoRango && !done;
      html += '<label style="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;border-bottom:1px solid rgba(32,36,31,.08);cursor:pointer;'
        + (atrasada ? 'background:#fef2f2' : '') + '">'
        + '<input type="checkbox" ' + (done ? 'checked' : '') + ' onchange="toggleChecklistItem(\'' + it.id + '\')" style="margin-top:3px;flex-shrink:0">'
        + '<span style="flex:1;font-size:.85rem;' + (done ? 'text-decoration:line-through;color:rgba(32,36,31,.4)' : 'color:#20241f') + '">' + it.texto + '</span>'
        + (atrasada ? '<span style="font-size:.65rem;color:#b13a2c;font-weight:700;white-space:nowrap;flex-shrink:0">⚠ atrasada</span>' : '')
        + checklistIrHtml(it.id)
        + '</label>';
    });
    html += '</div></div>';
  });

  document.getElementById("adm-content").innerHTML = html;
}

// ══════ PENDIENTES ADMIN ═══════════════════════════════════════

function renderPendientes() {
  cerrarAdmSidenav();
  admDesactivarSidebar();
  PERIODOS_TODOS.forEach(function(p) {
    var t = document.getElementById("adm-tab-" + p);
    if (t) t.className = "adm-tab";
  });
  var sp = document.getElementById("adm-sidenav-pendientes");
  if (sp) sp.className = "adm-sidenav-btn active";

  var periodos = PERIODOS_TODOS;
  var rawMap   = {febrero:FEBRERO_RAW,marzo:MARZO_RAW,abril:ABRIL_RAW,mayo:MAYO_RAW,junio:JUNIO_RAW,julio:JULIO_RAW,agosto:AGOSTO_RAW,
                  septiembre:SEPTIEMBRE_RAW,octubre:OCTUBRE_RAW,noviembre:NOVIEMBRE_RAW,diciembre:DICIEMBRE_RAW,
                  enero2027:ENERO2027_RAW,febrero2027:FEBRERO2027_RAW,marzo2027:MARZO2027_RAW,abril2027:ABRIL2027_RAW,mayo2027:MAYO2027_RAW,junio2027:JUNIO2027_RAW,julio2027:JULIO2027_RAW,agosto2027:AGOSTO2027_RAW,septiembre2027:SEPTIEMBRE2027_RAW,octubre2027:OCTUBRE2027_RAW,noviembre2027:NOVIEMBRE2027_RAW,diciembre2027:DICIEMBRE2027_RAW};

  function cel(ok, txt) {
    return ok
      ? '<td style="text-align:center;color:#16a34a;font-weight:700">' + (txt||'✓') + '</td>'
      : '<td style="text-align:center;color:#d1d5db">·</td>';
  }
  // Celda de 3 estados para Colón/OSDE/CEM: cargado completo / parcial (faltan
  // profesionales) / nada. El parcial es el que antes pasaba silencioso — la
  // celda daba ✓ aunque faltara la mitad de los profesionales.
  function cel3(cargados, ref) {
    if (!cargados) return '<td style="text-align:center;color:#d1d5db">·</td>';
    if (ref && cargados < ref) return '<td style="text-align:center;color:#92610f;font-weight:700" title="Parcial: ' + cargados + '/' + ref + ' profesionales">◐</td>';
    return '<td style="text-align:center;color:#16a34a;font-weight:700">✓</td>';
  }
  function contarMap(m) {
    if (!m) return 0;
    return Object.keys(m).filter(function(k){ return m[k]; }).length;
  }

  var html = '<div class="adm-sec-title">Estado de carga por período</div>';
  html += '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>';
  html += '<th>Período</th><th>Colón</th><th>OSDE</th><th>CEM</th><th>IIBB</th><th>CPSM</th><th>Gastos A</th></tr></thead><tbody>';

  periodos.forEach(function(pid) {
    var raw        = rawMap[pid];
    var colonN     = raw ? raw.filter(function(r){ return (r.f1||r.f2||r.f3||r.f4||r.f5); }).length : 0;
    var ref        = colonN || 10;   // universo de referencia del mes (los que tienen cheque Colón)
    var pe         = PERIOD_EXTRAS[pid];
    var osdeN      = (pe && pe.osde && !pe.osde.pendiente) ? contarMap(pe.osde.m) : 0;
    var cmN        = (pe && pe.cm   && !pe.cm.pendiente)   ? contarMap(pe.cm.m)   : 0;
    var tieneColon = colonN > 0;
    var tieneOsde  = osdeN > 0;
    var tieneCM    = cmN > 0;
    var tieneIIBB  = PERIODO_IIBB[pid] !== null;
    var tieneCPSM  = PERIODO_CPSM[pid] !== null;
    var tieneGA    = GASTOS_A[pid] != null;
    var todo       = tieneColon && colonN >= ref && osdeN >= ref && cmN >= ref && tieneIIBB && tieneCPSM && tieneGA;
    html += '<tr' + (todo ? ' style="background:rgba(74,222,128,.08)"' : '') + '>';
    html += '<td style="font-weight:700">' + periodoInfo(pid).label + '</td>';
    html += cel3(colonN, ref) + cel3(osdeN, ref) + cel3(cmN, ref) + cel(tieneIIBB) + cel(tieneCPSM) + cel(tieneGA);
    html += '</tr>';
  });

  html += '</tbody></table></div>';
  html += '<div style="font-size:0.7rem;color:rgba(32,36,31,.4);margin-top:10px">✓ completo &nbsp;·&nbsp; <span style="color:#92610f">◐</span> parcial (faltan profesionales) &nbsp;·&nbsp; · sin cargar</div>';
  document.getElementById("adm-content").innerHTML = html;
}


// ══════ RECORDAR LA PANTALLA AL RECARGAR (F5) ═════════════════════
// Pedido de Marcelo, 02/12/2026: al actualizar la página volvía siempre al
// arranque, en vez de quedarse en el módulo donde estaba. Se envuelven las
// funciones que abren cada módulo (menú lateral y mosaicos del Inicio) para
// anotar cuál fue la última, con sus argumentos, en sessionStorage (dura lo
// que la pestaña: sobrevive al F5 y muere al cerrarla, igual que la sesión).
// Al restaurar la sesión tras un F5 se vuelve a llamar a esa función.
// Abrir el Inicio borra lo anotado.
var ADM_PANTALLA_KEY = "ceot_adm_pantalla";
var ADM_PANTALLA_FNS = [
  "renderAdminPanelPage", "renderAguinaldo", "renderAporteCeot", "renderBuzon", "renderCoberturas", "renderConciliacion",
  "renderControlCx", "renderConvenios", "renderCpsm", "renderCxProgramadas", "renderDebitos", "renderEstadisticasCeot",
  "renderFacturas", "renderGastosCasa", "renderGastosPagos", "renderHorariosConsultorios", "renderLicencias", "renderNotas",
  "renderPendientes", "renderPremios", "renderPresentacion", "renderGastoEquipoAnual", "renderProtocolosNun", "renderRetiroEfectivo",
  "renderChecklist", "renderFondoIibb",
  "renderSeguimientoCobro", "renderSeguimientoRedsom", "renderSueldoB", "renderTotalCeot", "abrirSdVista", "abrirSueldoDirectorMesActual"
];
var _admPantallaInstalada = false;
function admPantallaInstalar() {
  if (_admPantallaInstalada) return;
  _admPantallaInstalada = true;
  ADM_PANTALLA_FNS.forEach(function(nombre) {
    var orig = window[nombre];
    if (typeof orig !== "function") return;
    window[nombre] = function() {
      try {
        var args = Array.prototype.slice.call(arguments).filter(function(a) {
          return a == null || typeof a === "string" || typeof a === "number" || typeof a === "boolean";
        });
        sessionStorage.setItem(ADM_PANTALLA_KEY, JSON.stringify({ fn: nombre, args: args }));
      } catch (e) {}
      return orig.apply(this, arguments);
    };
  });
  var home = window.renderAdmHome;
  if (typeof home === "function") {
    window.renderAdmHome = function() {
      try { sessionStorage.removeItem(ADM_PANTALLA_KEY); } catch (e) {}
      return home.apply(this, arguments);
    };
  }
}
// Vuelve a la última pantalla anotada. Devuelve true si abrió algo.
function admPantallaRestaurar() {
  var s = null;
  try { s = JSON.parse(sessionStorage.getItem(ADM_PANTALLA_KEY) || "null"); } catch (e) { s = null; }
  if (!s || ADM_PANTALLA_FNS.indexOf(s.fn) < 0 || typeof window[s.fn] !== "function") return false;
  try { window[s.fn].apply(null, s.args || []); return true; }
  catch (e) { try { sessionStorage.removeItem(ADM_PANTALLA_KEY); } catch (e2) {} return false; }
}
