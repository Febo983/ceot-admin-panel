// accesos-debitos.js — extraído de index.html.
// Accesos (hub de links), WA Gastos A, Débitos (importador + tabla) y
// Nota constancia CEM (% de acreditación CEM por profesional, para CPSM).
// Solo definiciones.

// ══════ ACCESOS ══════════════════════════════════════════════

// Semilla de Accesos — se resincronizó con lo real (04/09/2026, revisión módulo
// por módulo con Marcelo usando ceot_usage_count) porque había divergido bastante
// de lo guardado en ceot_accesos_all: 9 accesos agregados por Marcelo con el
// tiempo no estaban acá, 2 títulos estaban desactualizados, y el id 35 ni
// coincidía (acá decía "Normas Convenios OOSS", en producción es "Contable").
// Van 13 fuera (confirmados con Marcelo uno por uno: la mayoría paneles/apps
// viejas reemplazadas por este mismo panel u otra versión más nueva) y 2
// renombrados. Si volvés a desincronizar esto de ceot_accesos_all, ojo: la
// semilla es la que gana en cualquier id que ceot_accesos_all ya NO tenga
// (accCargarCustom la vuelve a agregar) — así que un id sacado en producción
// pero dejado acá, resucita solo la próxima vez que cargue el panel.
var ACCESOS_DATA = [
  // ── Finanzas
  { id:1, cat:"casa", title:"Gastos casa y liquidaciones Clínica", desc:"Control de liquidaciones y estado de cheques",               url:"https://docs.google.com/spreadsheets/d/1NjHxZTUy3hVinrhR09Cq22gjcMiHQuSG8P4sSIPJa98/edit?usp=sharing" },
  { id:3, cat:"casa", title:"Gastos y Sueldos",         desc:"Gastos fijos y planillas de sueldos del personal",           url:"https://docs.google.com/spreadsheets/d/1BjKNOWI4TpijG_56XFbSVz1u5QNWVQE53SD5gA1LPAc/edit?usp=sharing" },
  { id:4, cat:"casa", title:"Caja Gerling",             desc:"Seguimiento y control de la caja Gerling",                   url:"https://docs.google.com/spreadsheets/d/13IYGUkv2FjZ8aGUxVuly7uL14b6MyQI4C9YiISXxHUY/edit?usp=drive_link" },
  { id:6, cat:"clinica", title:"Valores Convenios",        desc:"Honorarios NUN por complejidad, por convenio y obra social",  url:"https://valores-convenios-ceot-2026.netlify.app/", fn:"renderConvenios()" },  // abre el módulo Convenios (la página de Netlify quedó en desuso)
  // ── Clínica
  { id:8,  cat:"mes", title:"CC Clínica Colón",         desc:"Sistema interno de la Clínica Colón",                        url:"https://coloncc.com.ar/" },
  { id:9,  cat:"mes", title:"CC CEM MDP",               desc:"Sistema privado del Centro Médico MDP",                     url:"https://privado.centromedicomdp.org.ar/" },
  { id:10, cat:"clinica", title:"Programación CX (Sheet)",  desc:"Calendario de cirugías — Google Sheets",                    url:"https://docs.google.com/spreadsheets/d/1VYIarOpfCgqinj5Uy2dAYCSsx6c5GL9J7YbAYKvCbdk/edit?usp=sharing" },
  { id:12, cat:"clinica", title:"Generador de Órdenes CX", desc:"PDFs de órdenes de cirugía con sello del médico",            url:"https://febo983.github.io/generador-de-ordenes-ceot/" },
  { id:16, cat:"clinica", title:"Cirugías Programadas",     desc:"Agenda de cirugías programadas",                            url:"https://cirugias-progamadas.netlify.app/", fn:"renderCxProgramadas()" },  // abre el módulo del panel (la página de Netlify no pedía login)
  // ── Administración
  { id:24, cat:"clinica", title:"App para caja GACI",         desc:"Registro de consultas: caja diaria por secretaria, cola de turnos y cierre",  url:"https://ceot-agenda.netlify.app/" },
  { id:27, cat:"gente", title:"Horarios y Asistencias",     desc:"Registro de horarios, asistencias y licencias",             url:"https://docs.google.com/spreadsheets/d/1M-l1KHAoRRFL7MLpmQY4tXCtY0SLj14Dm0ucQWsR5fA/edit?usp=sharing" },
  { id:29, cat:"sistema", title:"Archivos Reuniones",         desc:"Minutas y acuerdos de reuniones del equipo",                url:"https://drive.google.com/drive/folders/1jnwuKnJaNdR45_QfGvqOmURQL7yrLdTA?usp=drive_link" },
  { id:35, cat:"casa", title:"Contable",                   desc:"Datos contables",                                           url:"https://claude.ai/code/artifact/e7c9f19e-d865-4574-9adb-56279cb542df" },
  { id:38, cat:"sistema", title:"Mi Google Calendar",        desc:"Calendario de Google de Marce (marcelo.aime74@gmail.com)", url:"https://calendar.google.com/calendar/u/0/r?authuser=marcelo.aime74@gmail.com" },
  { id:41, cat:"sistema", title:"Diagrama de Arquitectura",  desc:"Cómo se conectan el panel admin y el portal profesional",  url:"https://febo983.github.io/ceot-admin-panel/architecture.html" },
  { id:37, cat:"clinica", title:"Normas Convenios OOSS",    desc:"Autorizaciones, coseguros, manuales de prestador y contactos por obra social", url:"https://febo983.github.io/ceot-normas-convenios/" },
  { id:40, cat:"clinica", title:"Conector de Nomencladores", desc:"Código Nacional (NN) ↔ Código NUN, según la facturación real (191 pares)", url:"https://claude.ai/code/artifact/59653f06-122f-453e-ba9b-098ba2cc0759" },
  // ── Otros
];

var accNextId = 42;
var accFilterActual = "Todos";
var accEditLinkMode = false;

function toggleEditLinks() {
  accEditLinkMode = !accEditLinkMode;
  var btn = document.getElementById("btnEditLinks");
  var add = document.getElementById("btnAddLink");
  var search = document.getElementById("accSearch");
  if (btn) btn.style.color = accEditLinkMode ? "#dc2626" : "#9a8c78";
  if (add) add.style.display = accEditLinkMode ? "block" : "none";
  if (search) search.style.display = accEditLinkMode ? "none" : "block";
  renderSidenavLinks(accEditLinkMode ? "" : (document.getElementById("accSearch")||{}).value);
}

var ACC_CAT_CLASS = {"mes":"cat-fin","clinica":"cat-cli","gente":"cat-adm","casa":"cat-otros","sistema":"cat-sis"};

function renderSidenavLinks(q) {
  var cats = ADM_HOME_CATS.map(function(c) { return c.k; });
  var html = "";
  var query = accEditLinkMode ? "" : (q || "").toLowerCase().trim();
  var hayResultados = false;
  cats.forEach(function(cat) {
    var items = ACCESOS_DATA.filter(function(a){
      return admHomeCat(a.cat).k === cat && (!query || a.title.toLowerCase().includes(query) || (a.desc || "").toLowerCase().includes(query));
    });
    if (!items.length) return;
    hayResultados = true;
    if (!query || accEditLinkMode) html += '<div class="adm-sidenav-sep" style="font-size:0.6rem">' + admHomeCatLabel(cat) + '</div>';
    items.forEach(function(a) {
      if (accEditLinkMode) {
        html += '<div style="display:flex;align-items:center;gap:3px;padding:2px 6px">'
          + '<span style="flex:1;font-size:0.7rem;color:var(--color-text,#3d2b1f);overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+a.title+'">'+a.title+'</span>'
          + '<button onclick="accSidenavEditar('+a.id+')" title="Editar" style="background:none;border:none;cursor:pointer;font-size:0.65rem;color:rgba(32,36,31,.45);padding:2px 3px;flex-shrink:0">✏</button>'
          + '<button onclick="accSidenavEliminar('+a.id+')" title="Eliminar" style="background:none;border:none;cursor:pointer;font-size:0.65rem;color:#dc2626;padding:2px 3px;flex-shrink:0">✕</button>'
          + '</div>';
      } else {
        var ico = LUCIDE_ACC_ICON[a.title] || 'link';
        var cls = ACC_CAT_CLASS[a.cat] || 'cat-otros';
        html += (a.fn ? '<a class="adm-sidenav-link" href="#" onclick="' + a.fn + ';return false" title="' + a.desc + '">' : '<a class="adm-sidenav-link" href="' + a.url + '" target="_blank" title="' + a.desc + '">')
          + '<div class="acc-ico ' + cls + '"><i data-lucide="' + ico + '" style="width:14px;height:14px" stroke-width="2"></i></div>'
          + '<span class="acc-lbl">' + a.title + '</span>'
          + '</a>';
      }
    });
  });
  if (!hayResultados) html = '<div style="font-size:0.71rem;color:#9a8c78;padding:6px 10px">Sin resultados</div>';
  var el = document.getElementById("adm-sidenav-links");
  if (el) el.innerHTML = html;
  if (window.lucide) lucide.createIcons();
}

function filtrarSidenavLinks(q) { renderSidenavLinks(q); }

function accSidenavEliminar(id) {
  if (!confirm("¿Eliminar este link del sidebar?")) return;
  ACCESOS_DATA = ACCESOS_DATA.filter(function(a) { return a.id !== id; });
  accGuardarTodo();
  renderSidenavLinks();
}

function accSidenavEditar(id) {
  var item = ACCESOS_DATA.find(function(a){ return a.id === id; });
  if (!item) return;
  accModalOrigin = "accesos";
  accAbrirModal(item);
}


// ── Categoría de cada acceso, según la taxonomía única del panel ──
// accCargarCustom pisa ACCESOS_DATA entero con la copia guardada en el Sheet /
// localStorage, y esa copia trae el cat viejo ("Finanzas", "Clínica", "Admin",
// "Otros"). Por eso la categoría se vuelve a aplicar por id en cada carga,
// igual que ya se hacía con el "fn". Un acceso que no figure acá (los que
// Marcelo agrega a mano, id >= 34) conserva el suyo; si es uno de los viejos,
// cae por nombre; y si no se reconoce, va a Sistema en vez de desaparecer.
var ACC_CAT_POR_ID = {"1":"casa", "3":"casa", "4":"casa", "6":"clinica", "8":"mes", "9":"mes", "10":"clinica", "12":"clinica", "15":"clinica", "16":"clinica", "19":"clinica", "24":"clinica", "25":"clinica", "27":"gente", "28":"sistema", "29":"sistema", "30":"gente", "31":"gente", "32":"mes", "33":"casa", "35":"casa", "37":"clinica", "38":"sistema", "39":"clinica", "40":"clinica", "41":"sistema"};
var ACC_CAT_LEGACY = { "Finanzas":"casa", "Clínica":"clinica", "Admin":"sistema", "Otros":"sistema" };
function accCatNormalizar(a) {
  if (ACC_CAT_POR_ID[a.id]) return ACC_CAT_POR_ID[a.id];
  if (ACC_CAT_LEGACY[a.cat]) return ACC_CAT_LEGACY[a.cat];
  return a.cat || "sistema";
}
function accNormalizarCats() {
  ACCESOS_DATA.forEach(function(a) { a.cat = accCatNormalizar(a); });
}

function accStorageKey() { return "ceot_accesos_custom"; }

function accCargarCustom() {
  syncPull("ceot_accesos_all", function() {
    accCargarCustom();
    admHomeRenderResults();
  });
  try {
    var rawAll = localStorage.getItem("ceot_accesos_all");
    if (rawAll) {
      var saved = JSON.parse(rawAll);
      // Acceso #36 "Premios por Desempeño" se retiró del código (quedó sólo el
      // tile del módulo en Gestión) — sacarlo también de lo ya guardado en localStorage.
      saved = saved.filter(function(a) { return a.id !== 36; });
      // 20/11/2026: se sacaron los accesos que nunca se abrieron desde el panel
      // (Evoluciones, Estadísticas CX 26 v2, Permisos ART, Documentación CEOT,
      // Encuesta Secretarias, Encuesta Satisfacción, Caja de Médicos, BBVA CEOT y
      // Portal del Profesional GACI). También de lo ya guardado, siempre (si se
      // hiciera una sola vez, un guardado viejo que llega tarde los reviviría).
      // Un acceso nuevo con el mismo destino toma otro id y no se ve afectado.
      var retirados = [15, 19, 25, 28, 30, 31, 32, 33, 39];
      var antes = saved.length;
      saved = saved.filter(function(a) { return retirados.indexOf(a.id) === -1; });
      var sacoRetirados = saved.length !== antes;
      // 19/11/2026: el link viejo de Evoluciones (evoluciones-ceot.netlify.app) quedó huérfano — la cuenta
      // real es ceot-dictado.netlify.app. Se corrige también lo ya guardado (solo si sigue siendo el viejo).
      var evoViejo = false;
      saved.forEach(function(a) {
        if (a.id === 15 && /evoluciones-ceot\.netlify\.app/.test(a.url || "")) { a.url = "https://ceot-dictado.netlify.app/"; evoViejo = true; }
      });
      // Agregar defaults que no estén en el localStorage (nuevos accesos agregados en el código)
      var savedIds = saved.map(function(a) { return a.id; });
      ACCESOS_DATA.forEach(function(def) {
        var idx = savedIds.indexOf(def.id);
        if (idx === -1) { saved.push(def); return; }
        // re-sincronizar el "wiring" interno (fn) desde el código, aunque el acceso ya esté guardado
        if (def.fn) saved[idx].fn = def.fn; else delete saved[idx].fn;
      });
      ACCESOS_DATA = saved;
      if (evoViejo || sacoRetirados) accGuardarTodo();   // lo sube al guardado compartido si la sesión es admin
      accNextId = Math.max.apply(null, ACCESOS_DATA.map(function(a){return a.id;}))+1;
      return;
    }
    var raw = localStorage.getItem(accStorageKey());
    if (raw) { var custom = JSON.parse(raw); custom.forEach(function(c){ ACCESOS_DATA.push(c); }); }
  } catch(e) {}
  accNormalizarCats();
}

function accGuardarCustom() {
  var custom = ACCESOS_DATA.filter(function(a) { return a.id >= 34; });
  localStorage.setItem(accStorageKey(), JSON.stringify(custom));
}

function renderAccesos(filtro) {
  cerrarAdmSidenav();
  if (filtro) accFilterActual = filtro;
  // desactivar tabs de período
  ["mayo","junio","julio","agosto"].forEach(function(p) {
    var t = document.getElementById("adm-tab-" + p);
    if (t) t.className = "adm-tab";
  });
  // activar sidebar
  admDesactivarSidebar();
  var sa = document.getElementById("adm-sidenav-accesos");
  if (sa) sa.className = "adm-sidenav-btn active";

  var cats = ["Todos","Finanzas","Clínica","Admin","Otros"];
  var filtros = cats.map(function(c) {
    return '<button class="acc-filter-btn'+(accFilterActual===c?' active':'')+'" onclick="renderAccesos(\''+c+'\')">' + c + '</button>';
  }).join('');

  var items = accFilterActual === "Todos"
    ? ACCESOS_DATA
    : ACCESOS_DATA.filter(function(a) { return a.cat === accFilterActual; });

  var cards = items.map(function(a) {
    return '<div class="acc-card" data-id="'+a.id+'">'
      + '<div class="acc-card-cat">'+a.cat+'</div>'
      + '<div class="acc-card-title">'+a.title+'</div>'
      + '<div class="acc-card-desc">'+a.desc+'</div>'
      + '<div class="acc-card-actions">'
      + (a.fn
          ? '<button class="acc-open-btn" onclick="'+a.fn+'">↗ Abrir</button>'
          : '<a href="'+a.url+'" target="_blank" class="acc-open-btn">↗ Abrir</a>')
      + '<button class="acc-del-btn" onclick="accModalOrigin=\'accesos\';accAbrirModal(ACCESOS_DATA.find(function(x){return x.id==='+a.id+';}))" title="Editar" style="border-color:rgba(32,36,31,.2);background:rgba(32,36,31,.06);color:#20241f">✏</button>'
      + '<button class="acc-del-btn" onclick="accEliminar('+a.id+')" title="Eliminar">✕</button>'
      + '</div></div>';
  }).join('');

  var html = '<div class="acc-toolbar">'
    + filtros
    + '<button class="acc-add-btn" onclick="accModalOrigin=\'accesos\';accAbrirModal()">+ Agregar</button>'
    + '</div>'
    + '<div class="acc-grid">' + (cards || '<div style="color:rgba(32,36,31,.35);padding:20px;text-align:center">Sin accesos en esta categoría.</div>') + '</div>';

  document.getElementById("adm-content").innerHTML = html;
}

function accEliminar(id) {
  if (!confirm("¿Eliminar este acceso?")) return;
  ACCESOS_DATA = ACCESOS_DATA.filter(function(a) { return a.id !== id; });
  accGuardarTodo();
  renderAccesos();
}

var accEditingId = null;
var accModalOrigin = "accesos";

function accAbrirModal(item) {
  accEditingId = item ? item.id : null;
  document.getElementById("accModalBg").classList.add("open");
  document.getElementById("accFormTitle").value = item ? item.title : "";
  document.getElementById("accFormUrl").value   = item ? item.url   : "";
  document.getElementById("accFormDesc").value  = item ? item.desc  : "";
  document.getElementById("accFormCat").value   = item ? item.cat   : "Admin";
  var tit = document.getElementById("accModalTitulo");
  if (tit) tit.textContent = item ? "Editar acceso" : "Nuevo acceso";
}

function accCerrarModal() {
  document.getElementById("accModalBg").classList.remove("open");
  accEditingId = null;
}

function accGuardarNuevo() {
  var title = document.getElementById("accFormTitle").value.trim();
  var url   = document.getElementById("accFormUrl").value.trim();
  var desc  = document.getElementById("accFormDesc").value.trim();
  var cat   = document.getElementById("accFormCat").value;
  if (!title || !url) { alert("Título y URL son obligatorios."); return; }
  if (accEditingId !== null) {
    var item = ACCESOS_DATA.find(function(a){ return a.id === accEditingId; });
    if (item) { item.title = title; item.url = url; item.desc = desc || "—"; item.cat = cat; }
  } else {
    ACCESOS_DATA.push({ id: accNextId++, cat: cat, title: title, desc: desc || "—", url: url });
  }
  accGuardarTodo();
  accCerrarModal();
  if (accModalOrigin === "home") { admHomeRenderResults(); accModalOrigin = "accesos"; }
  else if (accEditLinkMode) renderSidenavLinks();
  else renderAccesos(cat);
}

function accGuardarTodo() {
  localStorage.setItem("ceot_accesos_all", JSON.stringify(ACCESOS_DATA));
  syncPush("ceot_accesos_all");
}

// ══════ WA GASTOS A ══════════════════════════════════════════

function abrirWAGastosA(periodo) {
  var _gaSig = PERIODO_SIG;
  var gaTotal = GASTOS_A[_gaSig[periodo]] || null;
  if (!gaTotal) { alert("No hay datos de Gastos A para " + periodo + "."); return; }
  var gaInd = Math.round(gaTotal / 13);
  var mesLabel = periodoInfo(periodo).labelLargo;
  var gaLabel = periodoSigLabel(periodo) || mesLabel;

  var sub = document.getElementById("waModalSub");
  if (sub) sub.textContent = "OSDE " + mesLabel + " · Gastos A " + gaLabel + " · $" + fmt(gaInd) + " p/persona";

  var listado = document.getElementById("waListado");
  if (!listado) return;

  var osdeExtra = PERIOD_EXTRAS[periodo] && PERIOD_EXTRAS[periodo].osde;

  var rows = [];
  DOCTORES.forEach(function(doc) {
    if (!doc.wapp) return;
    var nombre = doc.nombre.replace(/^DR[A]?\. /i, "");

    var osdeVal = 0;
    if (osdeExtra && !osdeExtra.pendiente && osdeExtra.m) {
      osdeVal = osdeExtra.m[doc.apellido] || 0;
    }

    var diff = osdeVal - gaInd;
    var mensaje;
    if (osdeVal > 0 && diff >= 0) {
      mensaje = "Hola Dr./Dra. " + nombre
        + "! El Gastos A de " + gaLabel + " es *" + fmt(gaInd) + "*."
        + " Tu cheque de OSDE es *" + fmt(osdeVal) + "*,"
        + " te transferimos la diferencia de *$" + fmt(diff) + "*."
        + " Saludos, Marcelo.";
    } else if (osdeVal > 0 && diff < 0) {
      mensaje = "Hola Dr./Dra. " + nombre
        + "! El Gastos A de " + gaLabel + " es *" + fmt(gaInd) + "*."
        + " Tu cheque de OSDE es *" + fmt(osdeVal) + "*,"
        + " por favor transferi *$" + fmt(Math.abs(diff)) + "* a @cuenta.ceot."
        + " Saludos, Marcelo.";
    } else {
      mensaje = "Hola Dr./Dra. " + nombre
        + "! El Gastos A de " + gaLabel + " es *" + fmt(gaInd) + "*."
        + " El cheque de OSDE esta pendiente, te avisamos cuando este disponible."
        + " Saludos, Marcelo.";
    }    rows.push({ doc: doc, nombre: nombre, osdeVal: osdeVal, diff: diff, mensaje: mensaje });
  });

  listado.innerHTML = rows.map(function(r) {
    var url = "https://wa.me/" + r.doc.wapp + "?text=" + encodeURIComponent(r.mensaje);
    var preview = r.mensaje.replace(/\*([^*]+)\*/g, '<strong>$1</strong>');
    var tagColor = r.osdeVal <= 0 ? '#9a8c78' : (r.diff >= 0 ? '#16a34a' : '#dc2626');
    var tagTxt   = r.osdeVal <= 0 ? 'OSDE pendiente' : (r.diff >= 0 ? '+ Te transferimos ' + fmt(r.diff) : '- Debe transferir ' + fmt(Math.abs(r.diff)));
    return '<div style="background:#fff;border:1px solid #e2dbd0;border-radius:8px;padding:10px 12px">'
      + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">'
      + '<span style="font-size:0.78rem;font-weight:700;color:#20241f">' + r.doc.nombre + '</span>'
      + '<span style="font-size:0.65rem;font-weight:700;color:' + tagColor + ';background:' + tagColor + '18;padding:2px 7px;border-radius:4px">' + tagTxt + '</span>'
      + '</div>'
      + '<div style="font-size:0.7rem;color:rgba(32,36,31,.45);line-height:1.5;margin-bottom:8px">' + preview + '</div>'
      + '<a href="' + url + '" target="_blank" style="display:inline-flex;align-items:center;gap:5px;background:#25d366;color:#fff;border-radius:6px;padding:6px 14px;font-size:0.74rem;font-weight:700;text-decoration:none">↗ Enviar por WhatsApp</a>'
      + '</div>';
  }).join('');

  var bg = document.getElementById("waModalBg");
  if (bg) bg.style.display = "flex";
}

function cerrarWAModal() {
  var bg = document.getElementById("waModalBg");
  if (bg) bg.style.display = "none";
}

// ══════ DÉBITOS ══════════════════════════════════════════════

const DEBITOS = {
  "diciembre-2027": [], "noviembre-2027": [], "octubre-2027": [], "septiembre-2027": [], "agosto-2027": [], "julio-2027": [], "junio-2027": [], "mayo-2027": [], "abril-2027": [], "marzo-2027": [], "febrero-2027": [], "enero-2027": [],
  "diciembre-2026": [], "noviembre-2026": [], "octubre-2026": [],
  "septiembre-2026": [], "agosto-2026": [], "julio-2026": [],
  "junio-2026": [
    {f:"0028-00030425", os:"Swiss Medi", hon:1254789,  dh:1254789, dg:0,      total:1254789, pag:9},
    {f:"0048-00006532", os:"PROV.ART",   hon:16709110, dh:1886276, dg:0,      total:1886276, pag:21, nota_fija:"★ valores reconstruidos manualmente (PDF mergeado)"},
    {f:"0021-00016440", os:"OAM",        hon:1174273,  dh:1174273, dg:0,      total:1174273, pag:89},
    {f:"0048-00006571", os:"Swiss Medi", hon:4344540,  dh:962967,  dg:0,      total:962967,  pag:47},
    {f:"0021-00016322", os:"ASOCIART",   hon:2811700,  dh:648264,  dg:0,      total:648264,  pag:80},
    {f:"0048-00006533", os:"PROV.ART",   hon:9582509,  dh:642915,  dg:0,      total:642915,  pag:23},
    {f:"0048-00006522", os:"MEDICUS",    hon:3608191,  dh:533206,  dg:0,      total:533206,  pag:14},
    {f:"0048-00006630", os:"OSDE",       hon:5549554,  dh:346371,  dg:0,      total:346371,  pag:49},
    {f:"0048-00006547", os:"SEGUROS",    hon:1031135,  dh:154533,  dg:0,      total:154533,  pag:28},
    {f:"0048-00006444", os:"U.PERSONAL", hon:718508,   dh:0,       dg:141770, total:141770,  pag:11, nota_fija:"débito en gastos de equipos"},
    {f:"0048-00006569", os:"Swiss Medi", hon:2529610,  dh:136900,  dg:0,      total:136900,  pag:46},
    {f:"0021-00016150", os:"OAM",        hon:305361,   dh:97024,   dg:0,      total:97024,   pag:75},
    {f:"0048-00006568", os:"Swiss Medi", hon:1498041,  dh:93810,   dg:0,      total:93810,   pag:39},
    {f:"0028-00030356", os:"PROV.ART",   hon:351745,   dh:87830,   dg:0,      total:87830,   pag:7},
    {f:"0048-00006572", os:"Swiss Medi", hon:7055885,  dh:48089,   dg:1598,   total:49687,   pag:47},
    {f:"0028-00030424", os:"Swiss Medi", hon:35111,    dh:35111,   dg:18372,  total:53483,   pag:9},
    {f:"0048-00006581", os:"OSDE",       hon:2919156,  dh:35410,   dg:0,      total:35410,   pag:48},
    {f:"0048-00006565", os:"AVALIAN",    hon:1293961,  dh:35694,   dg:0,      total:35694,   pag:35},
    {f:"0048-00006556", os:"SEGUROS",    hon:3361985,  dh:0,       dg:51387,  total:51387,   pag:30},
    {f:"0021-00016408", os:"SANCORMED",  hon:214624,   dh:13227,   dg:0,      total:13227,   pag:81},
    {f:"0021-00016409", os:"SANCORMED",  hon:2200998,  dh:18234,   dg:0,      total:18234,   pag:85},
    {f:"0021-00016338", os:"DA.SU.TEN.", hon:62704,    dh:41803,   dg:0,      total:41803,   pag:80},
    {f:"0028-00030278", os:"Swiss Medi", hon:35447,    dh:35447,   dg:21909,  total:57356,   pag:2},
    {f:"0021-00016225", os:"PREVEN ART", hon:1639745,  dh:23141,   dg:0,      total:23141,   pag:77},
    {f:"0028-00030286", os:"Swiss Medi", hon:25378,    dh:25378,   dg:0,      total:25378,   pag:3},
    {f:"0028-00030288", os:"Swiss Medi", hon:22352,    dh:22352,   dg:0,      total:22352,   pag:3},
    {f:"0028-00030353", os:"MEDICUS",    hon:57299,    dh:17847,   dg:0,      total:17847,   pag:6},
    {f:"0028-00030279", os:"Swiss Medi", hon:16561,    dh:16561,   dg:0,      total:16561,   pag:2},
    {f:"0048-00006543", os:"MEDIFEASOC", hon:616950,   dh:11349,   dg:0,      total:11349,   pag:26},
    {f:"0048-00006525", os:"GALENO",     hon:3448760,  dh:9781,    dg:0,      total:9781,    pag:15},
    {f:"0028-00030277", os:"Swiss Medi", hon:9746,     dh:9746,    dg:0,      total:9746,    pag:1},
    {f:"0048-00006548", os:"SEGUROS",    hon:171066,   dh:7445,    dg:0,      total:7445,    pag:28},
    {f:"0021-00016410", os:"SANCORMED",  hon:1752647,  dh:4052,    dg:0,      total:4052,    pag:88},
    {f:"0048-00006535", os:"PREVENCION", hon:768584,   dh:1564,    dg:0,      total:1564,    pag:25},
    {f:"0021-00016154", os:"OAM",        hon:166312,   dh:17,      dg:0,      total:17,      pag:77},
    {f:"0021-00016155", os:"OAM",        hon:95560,    dh:10,      dg:0,      total:10,      pag:77},
    {f:"0048-00006631", os:"OSDE",       hon:1204752,  dh:448,     dg:0,      total:448,     pag:49},
    {f:"0048-00006580", os:"OSDE",       hon:6741728,  dh:0,       dg:0,      total:0,       pag:48, nota_fija:"DEB.HON $0,44 — redondeo, sin impacto real"},
  ]
};

function debStorageKey(mes, factura) {
  return "ceot_deb_nota_" + mes + "_" + factura;
}

function debGuardarNota(mes, factura, valor) {
  localStorage.setItem(debStorageKey(mes, factura), valor);
}

function debLeerNota(mes, factura) {
  return localStorage.getItem(debStorageKey(mes, factura)) || "";
}

function fmtDeb(n) {
  if (!n) return "—";
  return "$ " + n.toLocaleString("es-AR");
}

var debMesActual = "junio-2026";
var debImportData = null;

function debFmtPeriodo(p) {
  var s = String(p || '').trim();
  if (s.length === 6) return s.slice(4,6) + '/' + s.slice(0,4);
  return s;
}

// La carga manual de CEOT.xlsx/débitos crudos se sacó (2026-09-18): el modal
// Importar ya guarda los débitos en este mismo storage (deb_imp_<key> +
// deb_guardados) como efecto secundario de procesar CEOT+ART — ver
// extraerDebitosDeRegistros()/guardarDebitosImportados() en importar-liquidacion.js.
// Subir el archivo ahí alcanza; no hace falta repetirlo acá.

// Guardado compartido de los débitos importados: se traen una vez por sesión
// (índice + detalle de cada período) y, si cambió algo, se repinta la pantalla.
var _debPulled = {};
// Períodos recién importados que todavía pueden no haber llegado al servidor.
// Bug real (20/11/2026): si se abría Débitos mientras la subida del índice
// seguía en vuelo, el pull traía el índice viejo, pisaba el local y el período
// recién importado desaparecía de la lista. Ahora el pull del índice vuelve a
// sumar estos pendientes; cada uno se borra de la lista cuando el servidor ya
// lo tiene. Solo los recién importados: un período borrado en otra PC no
// reaparece.
var DEB_PEND_KEY = 'deb_guardados_pend';
function debPendientes() {
  try { return JSON.parse(localStorage.getItem(DEB_PEND_KEY) || '[]'); } catch (e) { return []; }
}
function debMarcarPendiente(key) {
  var p = debPendientes();
  if (p.indexOf(key) === -1) p.push(key);
  try { localStorage.setItem(DEB_PEND_KEY, JSON.stringify(p)); } catch (e) {}
}
function debPull(clave, alLlegar, alVacio) {
  if (_debPulled[clave] || typeof syncPull !== 'function') return;
  _debPulled[clave] = true;
  syncPull(clave, function() {
    if (clave === 'deb_guardados') {
      // Acá localStorage ya tiene el índice del servidor.
      var remoto = debGetGuardados();
      var faltan = debPendientes().filter(function(k) {
        return remoto.indexOf(k) === -1 && localStorage.getItem('deb_imp_' + k);
      });
      faltan.forEach(function(k) { remoto.unshift(k); });
      try {
        localStorage.setItem('deb_guardados', JSON.stringify(remoto));
        localStorage.setItem(DEB_PEND_KEY, JSON.stringify(faltan));   // los que el servidor ya tiene salen
      } catch (e) {}
      if (faltan.length) { syncPush('deb_guardados'); faltan.forEach(function(k) { syncPush('deb_imp_' + k); }); }
    }
    if (alLlegar) alLlegar();
    if (document.getElementById('debMesSel')) renderDebitos();
  }, alVacio);
}

// Lista de claves de localStorage que empiezan con un prefijo.
function debClavesLocales(pref) {
  var out = [];
  try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k && k.indexOf(pref) === 0) out.push(k); } } catch (e) {}
  return out;
}
function debJson(clave, def) {
  try { var v = JSON.parse(localStorage.getItem(clave) || 'null'); return v == null ? def : v; } catch (e) { return def; }
}

// Detalle de un período: si el servidor no lo tiene y este navegador sí, se
// sube. Pedido de Marcelo, 20/11/2026: julio, septiembre y octubre figuraban
// en la lista pero el detalle había quedado solo en el navegador donde se
// importaron (antes del guardado compartido). Abriendo Débitos en esa PC una
// vez, quedan para todas.
function debPullImp(k) {
  debPull('deb_imp_' + k, null, function() {
    if (localStorage.getItem('deb_imp_' + k)) syncPush('deb_imp_' + k);
  });
}
function debPullTodo() {
  // Períodos con detalle en este navegador que no están en la lista: se suman
  // (como pendientes, así el pull del índice no los saca) para que se suban.
  var lista = debGetGuardados(), sumo = false;
  debClavesLocales('deb_imp_').forEach(function(c) {
    var k = c.slice('deb_imp_'.length);
    if (lista.indexOf(k) === -1) { lista.unshift(k); debMarcarPendiente(k); sumo = true; }
  });
  if (sumo) { try { localStorage.setItem('deb_guardados', JSON.stringify(lista)); } catch (e) {} }
  debPull('deb_guardados', function() {
    debGetGuardados().forEach(debPullImp);
  }, function() { if (debGetGuardados().length) syncPush('deb_guardados'); });
  debGetGuardados().forEach(debPullImp);
  debPullEstados();
}

// ── Estados y análisis NUN, compartidos ──────────────────────────
// Antes vivían solo en el navegador (deb_est_<fact>_<nprest> y
// deb_analisis_<fact>_<nprest>). Se siguen leyendo de esas mismas claves, pero
// además:
//   - deb_estados: un mapa con TODOS los estados (chico) → se sincroniza entero.
//   - deb_analisis_idx: qué débitos tienen análisis; cada análisis se sube en
//     su propia clave (son largos) y se baja recién al abrirlo.
// La primera vez, lo que ya había en este navegador se suma y se sube.
var DEB_EST_KEY = 'deb_estados', DEB_AN_IDX_KEY = 'deb_analisis_idx';
function debEstadoGuardar(stKey, val) {
  if (val) localStorage.setItem(stKey, val); else localStorage.removeItem(stKey);
  var m = debJson(DEB_EST_KEY, {});
  m[stKey] = val || '';
  try { localStorage.setItem(DEB_EST_KEY, JSON.stringify(m)); } catch (e) {}
  syncPush(DEB_EST_KEY);
}
function debAnalisisGuardar(fact, nprest, res) {
  var k = debAnalisisKey(fact, nprest), idx = debJson(DEB_AN_IDX_KEY, {});
  if (res) { try { localStorage.setItem(k, JSON.stringify(res)); } catch (e) {} idx[k] = true; syncPush(k); }
  else { localStorage.removeItem(k); idx[k] = false; }
  try { localStorage.setItem(DEB_AN_IDX_KEY, JSON.stringify(idx)); } catch (e) {}
  syncPush(DEB_AN_IDX_KEY);
}
function debTieneAnalisis(fact, nprest) {
  var k = debAnalisisKey(fact, nprest);
  return !!localStorage.getItem(k) || !!debJson(DEB_AN_IDX_KEY, {})[k];
}
// Después de bajar (o no encontrar) el mapa del servidor: lo del servidor
// manda; lo que este navegador tenía y el servidor no, se suma y se sube.
function debEstadosAplicar() {
  var m = debJson(DEB_EST_KEY, {}), cambio = false;
  debClavesLocales('deb_est_').forEach(function(k) {
    if (!(k in m)) { m[k] = localStorage.getItem(k) || ''; cambio = true; }
  });
  Object.keys(m).forEach(function(k) {
    if (m[k]) localStorage.setItem(k, m[k]); else localStorage.removeItem(k);
  });
  try { localStorage.setItem(DEB_EST_KEY, JSON.stringify(m)); } catch (e) {}
  if (cambio) syncPush(DEB_EST_KEY);
}
function debAnalisisIdxAplicar() {
  var idx = debJson(DEB_AN_IDX_KEY, {}), cambio = false;
  debClavesLocales('deb_analisis_').forEach(function(k) {
    if (k === DEB_AN_IDX_KEY || k in idx) return;
    idx[k] = true; cambio = true; syncPush(k);
  });
  try { localStorage.setItem(DEB_AN_IDX_KEY, JSON.stringify(idx)); } catch (e) {}
  if (cambio) syncPush(DEB_AN_IDX_KEY);
}
function debPullEstados() {
  debPull(DEB_EST_KEY, debEstadosAplicar, debEstadosAplicar);
  debPull(DEB_AN_IDX_KEY, debAnalisisIdxAplicar, debAnalisisIdxAplicar);
}

// Al entrar por primera vez en la sesión sin elegir mes, abre el último período guardado.
var _debInicialHecho = false;
function renderDebitos(mes) {
  if (mes) debMesActual = mes;
  debPullTodo();
  if (mes) _debInicialHecho = true;
  if (!_debInicialHecho) {
    var g0 = debGetGuardados();
    if (g0.length) {
      _debInicialHecho = true;
      debMesActual = '__g__' + g0[0];
      try { debImportData = JSON.parse(localStorage.getItem('deb_imp_' + g0[0]) || 'null'); } catch (e) { debImportData = null; }
    }
  }
  cerrarAdmSidenav();
  // desactivar tabs de período y activar sidebar
  PERIODOS_TODOS.forEach(function(p) {
    var t = document.getElementById("adm-tab-" + p);
    if (t) t.className = "adm-tab";
  });
  admDesactivarSidebar();
  var sd = document.getElementById("adm-sidenav-debitos");
  if (sd) sd.className = "adm-sidenav-btn active";

  // Un período guardado se relee siempre de localStorage. Antes quedaba el que
  // se había leído al elegirlo: si el detalle todavía no había bajado del
  // servidor (otra PC, o primera vez en la sesión), la pantalla quedaba vacía y
  // seguía vacía aunque después llegara. Lo importado sin guardar (archivo
  // abierto acá mismo) no se toca.
  if (debMesActual.indexOf('__g__') === 0) {
    try { debImportData = JSON.parse(localStorage.getItem('deb_imp_' + debMesActual.replace('__g__', '')) || 'null'); } catch (e) { debImportData = null; }
  }
  var modoImport = debImportData !== null;

  // toolbar
  var guardados = debGetGuardados();
  var opsMesGuard = guardados.length
    ? '<optgroup label="── Guardados ──">' + guardados.map(function(g){
        return '<option value="__g__' + g + '"' + (debMesActual==='__g__'+g?' selected':'') + '>' + g + '</option>';
      }).join('') + '</optgroup>'
    : '';
  var meses = Object.keys(DEBITOS);
  var opsMes = '<optgroup label="── Histórico ──">' + meses.map(function(m) {
    return '<option value="' + m + '"' + (m === debMesActual ? " selected" : "") + ">" + m + "</option>";
  }).join('') + '</optgroup>';

  var html = '<div class="deb-toolbar" style="flex-wrap:wrap;gap:6px">'
    + '<select class="deb-mes-sel" id="debMesSel" onchange="debSelMes(this.value)">' + opsMesGuard + opsMes + '</select>'
    + '<button class="deb-btn" onclick="actionFeedback(this); debAbrirNormas()">📋 Normas NUN (% recargo)</button>'
    + (modoImport && debMesActual.indexOf('__g__') !== 0
        ? '<input id="debPeriodoKey" type="text" placeholder="ej: julio-2026" value="' + debSugerirPeriodo() + '"'
          + ' style="font-size:0.76rem;padding:4px 8px;border-radius:6px;border:1px solid rgba(32,36,31,.15);background:rgba(32,36,31,.05);color:#20241f;width:110px">'
          + '<button class="deb-btn deb-btn-pri" onclick="actionFeedback(this); debGuardarImport()" style="padding:4px 10px">💾 Guardar</button>'
          + '<button class="deb-btn" style="font-size:0.72rem;padding:4px 8px;background:rgba(220,80,60,.15);color:#c44" onclick="debImportData=null;debMesActual=\'\';renderDebitos()">✕ Descartar</button>'
        : '')
    + (modoImport && debMesActual.indexOf('__g__') === 0
        ? '<button class="deb-btn" style="font-size:0.72rem;padding:4px 8px;background:rgba(220,80,60,.15);color:#c44" onclick="debEliminarGuardado(\'' + debMesActual.replace('__g__','') + '\')">🗑 Eliminar período</button>'
        : '')
    + '<button class="deb-btn deb-btn-pri" onclick="actionFeedback(this); imprimirDebitos()" style="margin-left:4px">🖨 Imprimir</button>'
    + (modoImport
        ? '<select id="debTxtAgrupar" class="deb-mes-sel" title="Cómo agrupar el TXT" style="font-size:0.76rem">'
          + '<option value="">TXT sin agrupar</option>'
          + '<option value="prof">TXT por profesional</option>'
          + '<option value="fact">TXT por factura</option>'
          + '<option value="os">TXT por obra social</option>'
          + '</select>'
        : '')
    + '<button class="deb-btn" onclick="actionFeedback(this); debExportarTxt()">📄 Exportar TXT</button>'
    + '<span class="deb-saved-msg" id="debSavedMsg">Guardado ✓</span>'
    + '</div>';

  // ── MODO IMPORT: tabla detallada por registro ──
  if (modoImport) {
    var totH = 0, totG = 0;
    debImportData.forEach(function(d) { if (d.tipo === 'HON') totH += d.imp; else totG += d.imp; });
    var totT = totH + totG;

    html += '<div class="deb-stats">'
      + '<div class="deb-stat"><div class="deb-stat-lbl">Registros</div><div class="deb-stat-val">' + debImportData.length + '</div></div>'
      + '<div class="deb-stat"><div class="deb-stat-lbl">Déb. Honorarios</div><div class="deb-stat-val deb-neg">' + fmtDeb(Math.round(totH)) + '</div></div>'
      + '<div class="deb-stat"><div class="deb-stat-lbl">Déb. Gastos</div><div class="deb-stat-val deb-neg">' + fmtDeb(Math.round(totG)) + '</div></div>'
      + '<div class="deb-stat"><div class="deb-stat-lbl">Total debitado</div><div class="deb-stat-val deb-neg">' + fmtDeb(Math.round(totT)) + '</div></div>'
      + '</div>';

    html += '<div class="deb-table-wrap"><table class="deb-table" style="font-size:0.71rem;color:#222">'
      + '<thead><tr>'
      + '<th>#</th><th>Factura</th><th>Per.</th><th>O.Social</th>'
      + '<th>Profesional</th><th>ROL</th>'
      + '<th>DNI</th><th>Paciente</th>'
      + '<th>Práctica</th>'
      + '<th>Tipo</th><th style="text-align:right">Importe</th>'
      + '<th style="min-width:140px">Estado</th>'
      + '</tr></thead><tbody>';

    var DEB_ESTADOS = {
      '':    { bg:'',         label:'—' },
      'I':   { bg:'rgba(37,99,235,.12)',  label:'🔵 Improcedente (reclamar)' },
      'R':   { bg:'rgba(34,197,94,.12)',  label:'🟢 Se refactura' },
      'P':   { bg:'rgba(220,38,38,.14)',  label:'🔴 Procedente' },
      'A':   { bg:'rgba(234,179,8,.14)',  label:'🟡 Auditoría médica' },
      'C':   { bg:'rgba(249,115,22,.14)', label:'🟠 Consultado a Colón' }
    };

    debImportData.forEach(function(d, i) {
      var stKey = 'deb_est_' + d.fact + '_' + d.nprest;
      var estado = localStorage.getItem(stKey) || '';
      var bg = DEB_ESTADOS[estado] ? DEB_ESTADOS[estado].bg : '';
      var tieneAnalisis = debTieneAnalisis(d.fact, d.nprest);
      var tipoStyle = d.tipo === 'GAS' ? 'color:#c2410c;font-weight:700' : 'color:#b13a2c;font-weight:700';
      var rowBg = bg ? 'background:' + bg + ';' : '';
      html += '<tr style="' + rowBg + '">'
        + '<td style="color:rgba(32,36,31,.35);text-align:center;font-size:0.67rem">' + (i+1) + '</td>'
        + '<td style="font-family:monospace;color:rgba(32,36,31,.6);white-space:nowrap;font-size:0.67rem">' + (d.fact||'—') + '</td>'
        + '<td style="color:rgba(32,36,31,.6);white-space:nowrap">' + (d.periodo||'—') + '</td>'
        + '<td style="color:rgba(32,36,31,.75);white-space:nowrap;font-weight:600">' + (d.os||'—') + '</td>'
        + '<td style="color:#20241f;white-space:nowrap">' + (d.prof||'—') + '</td>'
        + '<td style="color:rgba(32,36,31,.45);font-size:0.67rem">' + (d.rol||'') + '</td>'
        + '<td style="font-family:monospace;color:rgba(32,36,31,.5);font-size:0.67rem">' + (d.dni||'') + '</td>'
        + '<td style="color:#20241f">' + (d.paciente||'—') + '</td>'
        + '<td style="font-size:0.65rem;color:rgba(32,36,31,.5)">' + (d.prac||'') + '</td>'
        + '<td style="' + tipoStyle + ';white-space:nowrap">' + d.tipo + '</td>'
        + '<td style="color:#b13a2c;font-weight:600;text-align:right;white-space:nowrap">' + fmtDeb(Math.round(d.imp)) + '</td>'
        + '<td>'
        + '<button type="button" class="deb-btn" style="font-size:0.66rem;padding:2px 6px;margin-bottom:3px;width:100%;background:' + (tieneAnalisis?'rgba(31,58,46,.14)':'rgba(32,36,31,.06)') + ';color:#1f3a2e" onclick="debAbrirAuditor(' + i + ')">🩺 ' + (tieneAnalisis?'Ver análisis':'Analizar') + '</button>'
        + '<select class="deb-est-sel" data-stkey="' + stKey + '" onchange="debSetEstado(this)" style="font-size:0.72rem;padding:2px 4px;border-radius:5px;border:1px solid rgba(32,36,31,.15);background:rgba(32,36,31,.06);color:#20241f;cursor:pointer;width:100%">'
        + Object.keys(DEB_ESTADOS).map(function(k){
            return '<option value="' + k + '"' + (estado===k?' selected':'') + '>' + DEB_ESTADOS[k].label + '</option>';
          }).join('')
        + '</select></td>'
        + '</tr>';
    });

    html += '<tr class="deb-total-row">'
      + '<td colspan="10">TOTAL</td>'
      + '<td style="text-align:right;color:#b00000;font-weight:700">' + fmtDeb(Math.round(totT)) + '</td>'
      + '<td></td></tr>';
    html += '</tbody></table></div>';

    document.getElementById("adm-content").innerHTML = html;
    return;
  }

  // ── MODO NORMAL: tabla por factura ──
  var filas = DEBITOS[debMesActual] || [];
  var totDH = 0, totDG = 0, totT2 = 0;
  filas.forEach(function(d) { totDH += d.dh; totDG += d.dg; totT2 += d.total; });

  html += '<div class="deb-stats">'
    + '<div class="deb-stat"><div class="deb-stat-lbl">Facturas</div><div class="deb-stat-val">' + filas.length + '</div></div>'
    + '<div class="deb-stat"><div class="deb-stat-lbl">Déb. Honorarios</div><div class="deb-stat-val deb-neg">' + fmtDeb(totDH) + '</div></div>'
    + '<div class="deb-stat"><div class="deb-stat-lbl">Déb. Gastos</div><div class="deb-stat-val deb-neg">' + fmtDeb(totDG) + '</div></div>'
    + '<div class="deb-stat"><div class="deb-stat-lbl">Total debitado</div><div class="deb-stat-val deb-neg">' + fmtDeb(totT2) + '</div></div>'
    + '</div>';

  html += '<div class="deb-table-wrap"><table class="deb-table">'
    + '<thead><tr>'
    + '<th>#</th><th>Factura</th><th>O.Social</th>'
    + '<th>Deb.Hon.</th><th>Deb.Gas.</th><th>Total deb.</th>'
    + '<th style="text-align:center">Pág.</th>'
    + '<th class="th-nota" style="min-width:180px">Anotaciones</th>'
    + '</tr></thead><tbody>';

  filas.forEach(function(d, i) {
    var notaKey = d.f + "_" + i;
    var notaGuardada = debLeerNota(debMesActual, notaKey);
    var tieneNota = notaGuardada.trim().length > 0;
    var placeholderBase = d.nota_fija || "";
    var totalClass = d.total === 0 ? "deb-zero" : "deb-neg";

    html += '<tr>'
      + '<td style="color:rgba(32,36,31,.35);font-size:0.68rem;text-align:center">' + (i+1) + '</td>'
      + '<td style="font-family:monospace;font-size:0.72rem">' + d.f + '</td>'
      + '<td>' + d.os + '</td>'
      + '<td class="deb-neg">' + (d.dh > 0 ? fmtDeb(d.dh) : '—') + '</td>'
      + '<td class="deb-neg">' + (d.dg > 0 ? fmtDeb(d.dg) : '—') + '</td>'
      + '<td class="' + totalClass + '">' + (d.total > 0 ? fmtDeb(d.total) : '—') + '</td>'
      + '<td style="text-align:center">' + (d.pag || '—') + '</td>'
      + '<td>'
      + (placeholderBase ? '<div style="font-size:0.65rem;color:rgba(32,36,31,.35);margin-bottom:3px">' + placeholderBase + '</div>' : '')
      + '<textarea class="deb-nota-inp' + (tieneNota ? ' tiene-nota' : '') + '" rows="2"'
      + ' data-mes="' + debMesActual + '" data-key="' + notaKey + '"'
      + ' placeholder="Agregar anotación…">' + notaGuardada + '</textarea>'
      + '</td>'
      + '</tr>';
  });

  html += '<tr class="deb-total-row">'
    + '<td colspan="3">TOTAL</td>'
    + '<td class="deb-neg">' + fmtDeb(totDH) + '</td>'
    + '<td class="deb-neg">' + fmtDeb(totDG) + '</td>'
    + '<td class="deb-neg">' + fmtDeb(totT2) + '</td>'
    + '<td></td><td></td></tr>';

  html += '</tbody></table></div>';

  document.getElementById("adm-content").innerHTML = html;

  document.querySelectorAll(".deb-nota-inp").forEach(function(el) {
    el.addEventListener("input", function() {
      debGuardarNota(this.dataset.mes, this.dataset.key, this.value);
      this.className = "deb-nota-inp" + (this.value.trim().length > 0 ? " tiene-nota" : "");
      var msg = document.getElementById("debSavedMsg");
      if (msg) { msg.style.display = "inline"; clearTimeout(msg._t); msg._t = setTimeout(function(){ msg.style.display="none"; }, 1800); }
    });
  });
}

function debGetGuardados() {
  try { return JSON.parse(localStorage.getItem('deb_guardados') || '[]'); } catch(e) { return []; }
}

function debSugerirPeriodo() {
  var meses = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
  var d = new Date();
  return meses[d.getMonth()] + '-' + d.getFullYear();
}

function debGuardarImport() {
  var inp = document.getElementById('debPeriodoKey');
  var key = inp ? inp.value.trim().toLowerCase().replace(/ /g,'-') : '';
  if (!key || !debImportData) return;
  localStorage.setItem('deb_imp_' + key, JSON.stringify(debImportData));
  var guardados = debGetGuardados();
  if (guardados.indexOf(key) === -1) { guardados.unshift(key); localStorage.setItem('deb_guardados', JSON.stringify(guardados)); }
  if (typeof syncPush === 'function') { syncPush('deb_imp_' + key); syncPush('deb_guardados'); }
  debImportData = null;
  debMesActual = '__g__' + key;
  var msg = document.getElementById('debSavedMsg');
  if (msg) { msg.style.display='inline'; setTimeout(function(){ msg.style.display='none'; }, 2000); }
  renderDebitos();
}

function debSelMes(val) {
  _debInicialHecho = true;
  debImportData = null;
  debMesActual = val;
  if (val.indexOf('__g__') === 0) {
    var key = val.replace('__g__','');
    try { debImportData = JSON.parse(localStorage.getItem('deb_imp_' + key) || 'null'); } catch(e) {}
  }
  renderDebitos();
}

function debEliminarGuardado(key) {
  if (!confirm('¿Eliminar ' + key + '?')) return;
  localStorage.removeItem('deb_imp_' + key);
  try { localStorage.setItem(DEB_PEND_KEY, JSON.stringify(debPendientes().filter(function(g){ return g !== key; }))); } catch (e) {}
  var guardados = debGetGuardados().filter(function(g){ return g !== key; });
  localStorage.setItem('deb_guardados', JSON.stringify(guardados));
  if (typeof syncPush === 'function') syncPush('deb_guardados');
  debImportData = null; debMesActual = '';
  renderDebitos();
}

function debSetEstado(sel) {
  var key = sel.dataset.stkey;
  var val = sel.value;
  debEstadoGuardar(key, val);
  var bgMap = { 'I':'#e8f1fb', 'P':'#fde8e8', 'R':'#e6f9ec', 'A':'#fffbe6', 'C':'#fff1e6', '':'' };
  var tr = sel.closest('tr');
  if (tr) tr.style.background = bgMap[val] || '';
}

function imprimirDebitos() {
  window.print();
}

/* ── EXPORTAR TXT ─────────────────────────────────────────────────
   Baja un .txt con el detalle del período en pantalla, caso por caso
   (factura, período, obra social, profesional y rol, paciente y DNI,
   práctica, tipo, importe, estado y análisis si lo hay), opcionalmente
   agrupado por profesional, factura u obra social, con subtotales y
   resúmenes al final. Pensado para pegar en WhatsApp o mandar por mail. */
var DEB_TXT_ESTADOS = { I: 'Improcedente (reclamar)', R: 'Se refactura', P: 'Procedente', A: 'Auditoría médica', C: 'Consultado a Colón' };
var DEB_TXT_VEREDICTOS = { improcedente: 'IMPROCEDENTE — reclamar', refacturar: 'Hay que REFACTURAR', procedente: 'PROCEDENTE', auditoria: 'Requiere AUDITORÍA médica', indeterminado: 'Indeterminado' };
var DEB_TXT_GRUPOS = { prof: 'PROFESIONAL', fact: 'FACTURA', os: 'OBRA SOCIAL' };

function debTxtPesos(n) { return '$ ' + Math.round(n || 0).toLocaleString('es-AR'); }
function debTxtPct(x, tot) { return tot ? ((x / tot) * 100).toFixed(1).replace('.', ',') + '%' : '—'; }
function debTxtPeriodo() {
  return (debMesActual || 'periodo').replace('__g__', '');
}
function debTxtAgrupar(items, campo, monto) {
  var m = {}, orden = [];
  items.forEach(function(d) {
    var k = (d[campo] || '').toString().trim() || '(sin dato)';
    if (!m[k]) { m[k] = { nom: k, n: 0, t: 0, items: [] }; orden.push(k); }
    m[k].n++; m[k].t += monto(d); m[k].items.push(d);
  });
  return orden.map(function(k) { return m[k]; }).sort(function(a, b) { return b.t - a.t; });
}
function debTxtDescargar(texto, nombre) {
  var blob = new Blob(['﻿' + texto], { type: 'text/plain;charset=utf-8' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  setTimeout(function() { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

function debExportarTxt() {
  var periodo = debTxtPeriodo();
  var L = [], RAYA = '============================================================';
  var SUB = '------------------------------------------------------------';
  var agr = '';

  // Período histórico (tabla por factura, sin detalle por paciente)
  if (!debImportData) {
    var filas = DEBITOS[debMesActual] || [];
    if (!filas.length) { alert('No hay débitos para exportar en este período.'); return; }
    var tH = 0, tG = 0, tT = 0;
    filas.forEach(function(d) { tH += d.dh; tG += d.dg; tT += d.total; });
    L.push(RAYA, 'CEOT — DETALLE DE DÉBITOS', 'Período: ' + periodo, 'Generado: ' + new Date().toLocaleString('es-AR'), RAYA);
    L.push('Facturas:         ' + filas.length);
    L.push('Déb. honorarios:  ' + debTxtPesos(tH));
    L.push('Déb. gastos:      ' + (tG ? debTxtPesos(tG) : '—'));
    L.push('Total debitado:   ' + debTxtPesos(tT), RAYA, '');
    filas.forEach(function(d, i) {
      var nota = debLeerNota(debMesActual, d.f + '_' + i).trim();
      L.push((i + 1) + ') Factura ' + d.f + ' · ' + d.os);
      L.push('   - Déb. honorarios: ' + (d.dh ? debTxtPesos(d.dh) : '—'));
      L.push('   - Déb. gastos: ' + (d.dg ? debTxtPesos(d.dg) : '—'));
      L.push('   - Total: ' + debTxtPesos(d.total) + (tT ? ' (' + debTxtPct(d.total, tT) + ')' : ''));
      if (d.nota_fija) L.push('   - Nota: ' + d.nota_fija);
      if (nota) L.push('   - Anotación: ' + nota.replace(/\s*\n\s*/g, ' / '));
      L.push('');
    });
    L.push(SUB, 'RESUMEN POR OBRA SOCIAL');
    debTxtAgrupar(filas, 'os', function(d) { return d.total; }).forEach(function(g) {
      L.push('  ' + g.nom + ': ' + g.n + ' factura(s) — ' + debTxtPesos(g.t) + ' (' + debTxtPct(g.t, tT) + ')');
    });
    L.push(RAYA, 'TOTAL: ' + filas.length + ' facturas — ' + debTxtPesos(tT), RAYA);
  } else {
    // Período importado: detalle por registro
    var datos = debImportData;
    if (!datos.length) { alert('No hay débitos para exportar en este período.'); return; }
    var sel = document.getElementById('debTxtAgrupar');
    agr = sel && DEB_TXT_GRUPOS[sel.value] ? sel.value : '';
    var totH = 0, totG = 0;
    datos.forEach(function(d) { if (d.tipo === 'HON') totH += d.imp; else totG += d.imp; });
    var tot = totH + totG, sinAnalizar = 0;
    var porEstado = {};

    var items = datos.map(function(d, i) {
      var est = localStorage.getItem('deb_est_' + d.fact + '_' + d.nprest) || '';
      var an = null;
      try { an = JSON.parse(localStorage.getItem(debAnalisisKey(d.fact, d.nprest)) || 'null'); } catch (e) {}
      var tiene = debTieneAnalisis(d.fact, d.nprest);
      if (!tiene) sinAnalizar++;
      var estLbl = DEB_TXT_ESTADOS[est] || 'Sin estado';
      porEstado[estLbl] = porEstado[estLbl] || { n: 0, t: 0 };
      porEstado[estLbl].n++; porEstado[estLbl].t += d.imp || 0;
      return { n: i + 1, d: d, prof: d.prof, fact: d.fact, os: d.os, imp: d.imp || 0, est: est, an: an, tiene: tiene };
    });

    var ficha = function(it) {
      var d = it.d;
      L.push(it.n + ') Factura ' + (d.fact || '—') + ' · Período ' + (d.periodo || '—') + ' · ' + (d.os || '—'));
      L.push('   - Profesional: ' + (d.prof || '—') + (d.rol ? ' (' + d.rol + ')' : ''));
      L.push('   - Paciente: ' + (d.paciente || '—') + (d.dni ? ' — DNI ' + d.dni : ''));
      if (d.prac) L.push('   - Práctica: ' + d.prac);
      L.push('   - Tipo: ' + (d.tipo || '—'));
      L.push('   - Importe: ' + debTxtPesos(it.imp));
      L.push('   - Estado: ' + (DEB_TXT_ESTADOS[it.est] || 'Sin estado') + ' · ' + (it.tiene ? 'Con análisis' : 'Sin analizar'));
      if (it.an) {
        L.push('   - Análisis: ' + (DEB_TXT_VEREDICTOS[it.an.veredicto] || 'Indeterminado') + (it.an.confianza ? ' (confianza ' + it.an.confianza + ')' : ''));
        if (it.an.resumen) L.push('     ' + String(it.an.resumen).replace(/\s*\n\s*/g, ' '));
        if (it.an.codigoCorrecto) L.push('     Código que correspondería: ' + it.an.codigoCorrecto);
      } else if (it.tiene) {
        L.push('   - Análisis: abrir "Ver análisis" en el portal para incluir el detalle');
      }
      L.push('');
    };

    L.push(RAYA, 'CEOT — DETALLE DE DÉBITOS', 'Período: ' + periodo);
    if (agr) L.push('Agrupado por: ' + DEB_TXT_GRUPOS[agr].toLowerCase());
    L.push('Generado: ' + new Date().toLocaleString('es-AR'), RAYA);
    L.push('Registros:        ' + datos.length);
    L.push('Déb. honorarios:  ' + debTxtPesos(totH));
    L.push('Déb. gastos:      ' + (totG ? debTxtPesos(totG) : '—'));
    L.push('Total debitado:   ' + debTxtPesos(tot), RAYA, '');

    if (agr) {
      debTxtAgrupar(items, agr, function(it) { return it.imp; }).forEach(function(g) {
        L.push('############################################################');
        L.push(DEB_TXT_GRUPOS[agr] + ': ' + g.nom);
        L.push(g.n + ' caso(s) — Subtotal ' + debTxtPesos(g.t) + ' (' + debTxtPct(g.t, tot) + ')');
        L.push('############################################################', '');
        g.items.forEach(ficha);
      });
    } else {
      items.forEach(ficha);
    }

    [['RESUMEN POR PROFESIONAL', 'prof'], ['RESUMEN POR FACTURA', 'fact'], ['RESUMEN POR OBRA SOCIAL', 'os']].forEach(function(r) {
      L.push(SUB, r[0]);
      debTxtAgrupar(items, r[1], function(it) { return it.imp; }).forEach(function(g) {
        L.push('  ' + g.nom + ': ' + g.n + ' caso(s) — ' + debTxtPesos(g.t) + ' (' + debTxtPct(g.t, tot) + ')');
      });
    });
    L.push(SUB, 'RESUMEN POR ESTADO');
    Object.keys(porEstado).sort(function(a, b) { return porEstado[b].t - porEstado[a].t; }).forEach(function(k) {
      L.push('  ' + k + ': ' + porEstado[k].n + ' caso(s) — ' + debTxtPesos(porEstado[k].t));
    });
    L.push(RAYA, 'TOTAL: ' + datos.length + ' casos — ' + debTxtPesos(tot), 'Sin analizar: ' + sinAnalizar, RAYA);
  }

  var nombre = 'debitos-' + periodo.toLowerCase().replace(/[^a-z0-9áéíóúñ]+/gi, '-')
    + (agr ? '-por-' + { prof: 'profesional', fact: 'factura', os: 'obra-social' }[agr] : '') + '.txt';
  debTxtDescargar(L.join('\r\n'), nombre);
}

/* ── NORMAS NUN — referencia rápida de % de recargo ──────────────
   Resumen visual de Normas Primarias y Secundarias (NUN_NORMAS en
   nun-data.js) para chequear a ojo, mientras se revisa cada débito,
   si el recargo que reclama la obra social corresponde o no. */

var DEB_NORMAS_PRIMARIAS = [
  { sit: "Doble vía (patología no especificada), mismo tiempo quirúrgico", rec: "+50%" },
  { sit: "Doble vía, en actos quirúrgicos diferentes", rec: "100% en c/u" },
  { sit: "Segunda patología no relacionada, misma vía y mismo acto", rec: "+50% (2ª patología)" },
  { sit: "Reintervención (recidiva o complicación)", rec: "+30%" },
  { sit: "Injerto óseo autólogo", rec: "+25%" },
  { sit: "Injerto óseo de Banco de Tejidos", rec: "+15%" },
  { sit: "Sustituto óseo", rec: "+5%" },
];
var DEB_NORMAS_SECUNDARIAS = [
  { sit: "Edades extremas (hasta 10 años o mayores de 65 años)", rec: "+20%" },
  { sit: "Horario nocturno (21 a 7 hs), fin de semana o feriado", rec: "+20%" },
  { sit: "Cirugía de emergencia", rec: "+20%" },
  { sit: "Uso de radioscopía", rec: "+5%" },
  { sit: "Por cada ayudante (sobre el valor del cirujano)", rec: "+20%" },
];

function debNormasTablaHtml(titulo, filas) {
  return '<div style="margin-top:14px">'
    + '<div style="background:#1f3a2e;color:#fff;font-size:0.78rem;font-weight:700;padding:7px 11px;border-radius:6px 6px 0 0">' + titulo + '</div>'
    + '<table style="width:100%;border-collapse:collapse;font-size:0.76rem">'
    +   '<thead><tr>'
    +     '<th style="text-align:left;padding:7px 11px;background:rgba(32,36,31,.06);color:#20241f;border-bottom:1px solid rgba(32,36,31,.12)">Situación</th>'
    +     '<th style="text-align:right;padding:7px 11px;background:rgba(32,36,31,.06);color:#20241f;border-bottom:1px solid rgba(32,36,31,.12);white-space:nowrap">Recargo</th>'
    +   '</tr></thead><tbody>'
    +   filas.map(function(f) {
          return '<tr>'
            + '<td style="padding:6px 11px;color:#20241f;border-bottom:1px solid rgba(32,36,31,.08)">' + debEsc(f.sit) + '</td>'
            + '<td style="padding:6px 11px;color:#1f3a2e;font-weight:700;text-align:right;border-bottom:1px solid rgba(32,36,31,.08);white-space:nowrap">' + debEsc(f.rec) + '</td>'
            + '</tr>';
        }).join('')
    + '</tbody></table></div>';
}

function debNormasInject() {
  if (document.getElementById("debNormasBg")) return;
  var bg = document.createElement("div");
  bg.id = "debNormasBg";
  bg.style.cssText = "display:none;position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:var(--z-modal-top,4000);align-items:flex-start;justify-content:center;padding:18px 10px;overflow-y:auto";
  bg.onclick = function(e){ if (e.target === bg) debCerrarNormas(); };
  bg.innerHTML =
      '<div style="background:#fdf8f0;border-radius:12px;width:100%;max-width:640px;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.3)">'
    +   '<div style="background:#1f3a2e;padding:13px 16px;display:flex;align-items:center;justify-content:space-between">'
    +     '<div><div style="color:#fff;font-size:0.9rem;font-weight:700">📋 Normas NUN — % de recargo</div>'
    +     '<div style="color:rgba(255,255,255,.45);font-size:0.66rem;margin-top:2px">Nomenclador Único Nacional (NUN) — ' + debEsc(NUN_EDICION || '6ª edición') + '</div></div>'
    +     '<button onclick="debCerrarNormas()" style="background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);color:#fff;padding:4px 11px;border-radius:5px;cursor:pointer;font-family:inherit;font-size:0.8rem">✕</button>'
    +   '</div>'
    +   '<div style="padding:14px 16px;max-height:78vh;overflow-y:auto">'
    +     debNormasTablaHtml("NORMAS PRIMARIAS", DEB_NORMAS_PRIMARIAS)
    +     '<div style="font-size:0.66rem;color:#6b5f4d;padding:5px 2px">Nota: las intervenciones múltiples o simultáneas por diferentes patologías se facturan al 100% cada una, por separado (sin recargo adicional).</div>'
    +     debNormasTablaHtml("NORMAS SECUNDARIAS", DEB_NORMAS_SECUNDARIAS)
    +     '<div style="font-size:0.66rem;color:#6b5f4d;padding:5px 2px">Nota: el recargo de Cirugía de Emergencia no se acumula con el de Edades Extremas ni con el de Horario Nocturno/Fin de Semana/Feriado — se aplica solo uno de los tres.</div>'
    +     '<div style="font-size:0.66rem;color:#6b5f4d;padding:0 2px 5px 2px">Nota: la Complejidad 1 no lleva ayudante. Complejidades 2 a 4 llevan 1 ayudante; de la Complejidad 5 en adelante, 2 ayudantes.</div>'
    +     '<div style="font-size:0.6rem;color:#9a8c78;margin-top:10px;border-top:1px solid rgba(32,36,31,.1);padding-top:8px">Referencia rápida para chequear a ojo si un recargo debitado corresponde. El 🩺 Auditor de débitos usa el texto completo de las normas (NUN_NORMAS) para el análisis con IA.</div>'
    +   '</div>'
    + '</div>';
  document.body.appendChild(bg);
}

function debAbrirNormas() {
  debNormasInject();
  document.getElementById("debNormasBg").style.display = "flex";
}

function debCerrarNormas() {
  var bg = document.getElementById("debNormasBg");
  if (bg) bg.style.display = "none";
}

/* ── AUDITOR DE DÉBITOS (NUN) ──────────────────────────────────
   Analiza un débito de auditoría médica contra el Nomenclador Único
   Nacional (6ª ed.) y dictamina: procedente / refacturar / auditoría.
   Backend: worker ceot-debitos-auditor (Claude API). Ver README de ese repo.
   No reemplaza el criterio de un médico matriculado.                */

// Completar tras deployar el worker (wrangler deploy):
var DEBITOS_AUDITOR_ENDPOINT = "https://ceot-debitos-auditor.marcelo-aime74.workers.dev/analizar";
var DEBITOS_AUDITOR_TOKEN    = "ceot-e6e347f65a8bfad548b64e2b8f7269d240391b59";  // igual al secret AUDITOR_TOKEN del worker (si se configuró)

function debAnalisisKey(fact, nprest) { return "deb_analisis_" + fact + "_" + nprest; }
function debAuditorFormKey(fact, nprest) { return "deb_auditor_form_" + fact + "_" + nprest; }

var debAuditorActual = null; // índice en debImportData de la fila abierta
var debAudImagenes = [];     // [{media_type, data}] — páginas del protocolo escaneado a enviar como imagen

function debAuditorInject() {
  if (document.getElementById("debAuditorBg")) return;
  var bg = document.createElement("div");
  bg.id = "debAuditorBg";
  bg.style.cssText = "display:none;position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:var(--z-modal-top,4000);align-items:flex-start;justify-content:center;padding:18px 10px;overflow-y:auto";
  bg.onclick = function(e){ if (e.target === bg) debCerrarAuditor(); };
  bg.innerHTML =
      '<div style="background:#fdf8f0;border-radius:12px;width:100%;max-width:720px;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.3)">'
    +   '<div style="background:#1f3a2e;padding:13px 16px;display:flex;align-items:center;justify-content:space-between">'
    +     '<div><div style="color:#fff;font-size:0.9rem;font-weight:700">🩺 Auditor de débitos — NUN 6ª ed.</div>'
    +     '<div id="debAudSub" style="color:rgba(255,255,255,.45);font-size:0.66rem;margin-top:2px"></div></div>'
    +     '<button onclick="debCerrarAuditor()" style="background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);color:#fff;padding:4px 11px;border-radius:5px;cursor:pointer;font-family:inherit;font-size:0.8rem">✕</button>'
    +   '</div>'
    +   '<div style="padding:14px 16px;max-height:78vh;overflow-y:auto">'
    +     '<div style="display:grid;grid-template-columns:1fr 1fr;gap:9px 12px">'
    +       debAudField("Obra social / ART", '<input id="debAudOS" type="text" style="'+debAudInp()+'">')
    +       debAudField("Fecha cirugía", '<input id="debAudFecha" type="text" placeholder="mm/aaaa o dd/mm/aaaa" style="'+debAudInp()+'">')
    +       debAudField("Código NUN facturado por CEOT", '<input id="debAudCodFact" type="text" placeholder="MS.06.02" oninput="debAudDesc(\'Fact\')" style="'+debAudInp()+'"><div id="debAudDescFact" style="font-size:0.63rem;color:#6b5f4d;margin-top:2px;min-height:12px"></div>')
    +       debAudField("Código NUN que pretende el auditor", '<input id="debAudCodAud" type="text" placeholder="MS.04.02" oninput="debAudDesc(\'Aud\')" style="'+debAudInp()+'"><div id="debAudDescAud" style="font-size:0.63rem;color:#6b5f4d;margin-top:2px;min-height:12px"></div>')
    +       debAudField("Importe facturado ($)", '<input id="debAudImpFact" type="text" inputmode="decimal" style="'+debAudInp()+'">')
    +       debAudField("Importe debitado ($)", '<input id="debAudImpDeb" type="text" inputmode="decimal" style="'+debAudInp()+'">')
    +       debAudField("Edad del paciente", '<input id="debAudEdad" type="text" inputmode="numeric" placeholder="opcional — habilita Norma Sec. 1" style="'+debAudInp()+'">')
    +       '<div></div>'
    +     '</div>'
    +     debAudFieldWide("Motivo / fundamento del auditor para el débito", '<textarea id="debAudMotivo" rows="2" style="'+debAudInp()+';resize:vertical"></textarea>')
    +     debAudFieldWide("Diagnóstico (opcional)", '<input id="debAudDx" type="text" style="'+debAudInp()+'">')
    +     debAudFieldWide("Protocolo operatorio — subí el PDF o la foto (opcional)", '<input id="debAudFile" type="file" accept=".pdf,image/*" multiple onchange="debAudCargarArchivoParte(this)" style="font-size:0.74rem;color:#20241f"><div id="debAudFileMsg" style="font-size:0.66rem;color:#6b5f4d;margin-top:3px;min-height:12px"></div><div style="font-size:0.6rem;color:#9a8c78;margin-top:2px">PDF digital &rarr; extrae el texto al campo de abajo. PDF escaneado o foto &rarr; se manda como imagen para que el modelo lo lea.</div>')
    +     debAudFieldWide("Parte quirúrgico / protocolo operatorio <span style=\'color:#b13a2c\'>*</span>", '<textarea id="debAudParte" rows="7" placeholder="Pegá el protocolo, o subí el PDF/foto arriba. Es lo más importante: sin esto el análisis es de baja confianza." style="'+debAudInp()+';resize:vertical;font-size:0.78rem"></textarea>')
    +     '<div style="display:flex;gap:8px;margin-top:12px">'
    +       '<button id="debAudBtn" class="deb-btn deb-btn-pri" style="flex:1;padding:9px" onclick="debAuditorAnalizar()">Analizar débito</button>'
    +       '<button class="deb-btn" style="padding:9px 14px" onclick="debCerrarAuditor()">Cerrar</button>'
    +     '</div>'
    +     '<div id="debAudMsg" style="font-size:0.72rem;color:#b13a2c;margin-top:8px;min-height:14px"></div>'
    +     '<div id="debAudResultado" style="margin-top:12px"></div>'
    +     '<div style="font-size:0.6rem;color:#9a8c78;margin-top:14px;border-top:1px solid rgba(32,36,31,.1);padding-top:8px">Análisis asistido por IA anclado al NUN 6ª edición. No sustituye el criterio de un médico matriculado — un profesional de CEOT debe validar antes de responder al auditor.</div>'
    +   '</div>'
    + '</div>';
  document.body.appendChild(bg);
}
function debAudInp() { return "width:100%;padding:6px 9px;border:1px solid rgba(32,36,31,.18);border-radius:6px;font-size:0.8rem;font-family:inherit;background:rgba(32,36,31,.05);color:#20241f"; }
function debAudField(lbl, inner) { return '<div><label style="display:block;font-size:0.63rem;font-weight:700;color:rgba(32,36,31,.5);text-transform:uppercase;letter-spacing:.4px;margin-bottom:3px">'+lbl+'</label>'+inner+'</div>'; }
function debAudFieldWide(lbl, inner) { return '<div style="margin-top:9px"><label style="display:block;font-size:0.63rem;font-weight:700;color:rgba(32,36,31,.5);text-transform:uppercase;letter-spacing:.4px;margin-bottom:3px">'+lbl+'</label>'+inner+'</div>'; }

function debAudDesc(which) {
  var inp = document.getElementById("debAudCod" + (which === "Fact" ? "Fact" : "Aud"));
  var out = document.getElementById("debAudDesc" + which);
  if (!inp || !out) return;
  var d = (typeof nunDescribir === "function") ? nunDescribir(inp.value) : null;
  out.textContent = d || (inp.value.trim() ? "código NUN no reconocido" : "");
  out.style.color = d ? "#1a7a52" : "#b45309";
}

// ── Carga del protocolo operatorio: PDF (texto o escaneado) o foto ──
// PDF con capa de texto → vuelca el texto al textarea.
// PDF escaneado o imagen → guarda las páginas como JPEG en debAudImagenes,
// que debAuditorAnalizar() manda al worker para que Claude las lea (visión).
var DEB_AUD_MAX_PAG = 12;
var DEB_AUD_MAX_DIM = 1600;

async function debAudCargarArchivoParte(input) {
  var files = Array.prototype.slice.call(input.files || []);
  if (!files.length) return;
  var msg = document.getElementById("debAudFileMsg");
  msg.style.color = "#6b5f4d";
  msg.textContent = "Procesando archivo…";
  debAudImagenes = [];
  try {
    var textos = [];
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (/^image\//.test(f.type)) {
        debAudImagenes.push(await debImagenAJpeg(f));
      } else if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") {
        var r = await debPDFExtraer(f);
        if (r.texto && r.texto.replace(/\s/g, "").length >= 200) textos.push(r.texto);
        else r.imagenes.forEach(function(im) { debAudImagenes.push(im); });
      }
    }
    if (debAudImagenes.length > DEB_AUD_MAX_PAG) debAudImagenes = debAudImagenes.slice(0, DEB_AUD_MAX_PAG);

    var ta = document.getElementById("debAudParte");
    if (textos.length) ta.value = (ta.value ? ta.value + "\n\n" : "") + textos.join("\n\n");

    var n = debAudImagenes.length;
    if (n && textos.length) { msg.style.color = "#1a7a52"; msg.textContent = "✓ Texto extraído + " + n + " pág(s) escaneada(s) como imagen."; }
    else if (n)             { msg.style.color = "#1a7a52"; msg.textContent = "✓ " + n + " imagen(es) — se envían al análisis (protocolo escaneado)."; }
    else if (textos.length) { msg.style.color = "#1a7a52"; msg.textContent = "✓ Texto del PDF extraído al campo de abajo — revisalo."; }
    else                    { msg.style.color = "#b45309"; msg.textContent = "No pude extraer texto ni imágenes del archivo."; }
  } catch (e) {
    debAudImagenes = [];
    msg.style.color = "#b13a2c";
    msg.textContent = "Error leyendo el archivo: " + e.message;
  }
}

function debCanvasAJpeg(canvas) {
  var out = canvas;
  var sc = Math.min(1, DEB_AUD_MAX_DIM / Math.max(canvas.width, canvas.height));
  if (sc < 1) {
    out = document.createElement("canvas");
    out.width = Math.round(canvas.width * sc);
    out.height = Math.round(canvas.height * sc);
    out.getContext("2d").drawImage(canvas, 0, 0, out.width, out.height);
  }
  return { media_type: "image/jpeg", data: out.toDataURL("image/jpeg", 0.82).split(",")[1] };
}

function debImagenAJpeg(file) {
  return new Promise(function(resolve, reject) {
    var rd = new FileReader();
    rd.onload = function() {
      var im = new Image();
      im.onload = function() {
        var c = document.createElement("canvas");
        c.width = im.width; c.height = im.height;
        c.getContext("2d").drawImage(im, 0, 0);
        resolve(debCanvasAJpeg(c));
      };
      im.onerror = function() { reject(new Error("imagen inválida")); };
      im.src = rd.result;
    };
    rd.onerror = function() { reject(new Error("no se pudo leer la imagen")); };
    rd.readAsDataURL(file);
  });
}

async function debPDFExtraer(file) {
  if (!window.pdfjsLib) throw new Error("pdf.js no está disponible");
  var buf = await file.arrayBuffer();
  var pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  var maxP = Math.min(pdf.numPages, DEB_AUD_MAX_PAG);
  var texto = "";
  for (var p = 1; p <= maxP; p++) {
    var page = await pdf.getPage(p);
    var tc = await page.getTextContent();
    texto += tc.items.map(function(it) { return it.str; }).join(" ") + "\n";
  }
  if (texto.replace(/\s/g, "").length >= 200) return { texto: texto.trim(), imagenes: [] };

  var imagenes = [];
  for (var q = 1; q <= maxP; q++) {
    var pg = await pdf.getPage(q);
    var vp = pg.getViewport({ scale: 2 });
    var cv = document.createElement("canvas");
    cv.width = vp.width; cv.height = vp.height;
    await pg.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
    imagenes.push(debCanvasAJpeg(cv));
  }
  return { texto: "", imagenes: imagenes };
}

function debAbrirAuditor(i) {
  debAuditorInject();
  debAuditorActual = i;
  var d = (debImportData || [])[i];
  if (!d) return;
  var bg = document.getElementById("debAuditorBg");
  document.getElementById("debAudSub").textContent =
    (d.fact || "") + "  ·  " + (d.os || "") + "  ·  " + fmtDeb(Math.round(d.imp)) + "  ·  " + (d.prof || "");

  // prefill: primero lo guardado en el form, luego los datos de la fila
  var saved = {};
  try { saved = JSON.parse(localStorage.getItem(debAuditorFormKey(d.fact, d.nprest)) || "{}"); } catch (e) {}
  var val = function(id, v) { var el = document.getElementById(id); if (el) el.value = (v == null ? "" : v); };
  val("debAudOS",      saved.obraSocial      || d.os || "");
  val("debAudFecha",   saved.fecha           || d.periodo || "");
  val("debAudCodFact", saved.codigoFacturado || "");
  val("debAudCodAud",  saved.codigoAuditor   || "");
  val("debAudImpFact", saved.importeFacturado || "");
  val("debAudImpDeb",  saved.importeDebitado != null && saved.importeDebitado !== "" ? saved.importeDebitado : Math.round(d.imp || 0));
  val("debAudEdad",    saved.edadPaciente    || "");
  val("debAudMotivo",  saved.motivoAuditor   || "");
  val("debAudDx",      saved.diagnostico     || d.prac || "");
  val("debAudParte",   saved.parteQuirurgico || "");
  debAudDesc("Fact"); debAudDesc("Aud");

  debAudImagenes = [];
  var fileInp = document.getElementById("debAudFile"); if (fileInp) fileInp.value = "";
  var fileMsg = document.getElementById("debAudFileMsg"); if (fileMsg) fileMsg.textContent = "";

  document.getElementById("debAudMsg").textContent = "";
  var cached = null;
  try { cached = JSON.parse(localStorage.getItem(debAnalisisKey(d.fact, d.nprest)) || "null"); } catch (e) {}
  document.getElementById("debAudResultado").innerHTML = cached ? debAuditorResultadoHtml(cached) : "";
  // Análisis hecho en otra PC: se baja al abrirlo.
  if (!cached && debTieneAnalisis(d.fact, d.nprest) && typeof syncPull === 'function') {
    var _k = debAnalisisKey(d.fact, d.nprest);
    document.getElementById("debAudResultado").innerHTML = '<div style="font-size:.8rem;opacity:.6">Trayendo el análisis guardado…</div>';
    syncPull(_k, function() {
      var r = null; try { r = JSON.parse(localStorage.getItem(_k) || "null"); } catch (e) {}
      var el = document.getElementById("debAudResultado");
      if (el && r) el.innerHTML = debAuditorResultadoHtml(r);
    }, function() { var el = document.getElementById("debAudResultado"); if (el) el.innerHTML = ""; });
  }

  bg.style.display = "flex";
}

function debCerrarAuditor() {
  var bg = document.getElementById("debAuditorBg");
  if (bg) bg.style.display = "none";
  debAuditorActual = null;
}

function debAuditorLeerForm() {
  var g = function(id) { var el = document.getElementById(id); return el ? el.value.trim() : ""; };
  return {
    obraSocial: g("debAudOS"),
    fecha: g("debAudFecha"),
    codigoFacturado: g("debAudCodFact"),
    codigoAuditor: g("debAudCodAud"),
    importeFacturado: g("debAudImpFact"),
    importeDebitado: g("debAudImpDeb"),
    edadPaciente: g("debAudEdad"),
    motivoAuditor: g("debAudMotivo"),
    diagnostico: g("debAudDx"),
    parteQuirurgico: g("debAudParte"),
    normasNUN: window.NUN_NORMAS || ""
  };
}

function debAuditorAnalizar() {
  var d = (debImportData || [])[debAuditorActual];
  if (!d) return;
  var msg = document.getElementById("debAudMsg");
  var btn = document.getElementById("debAudBtn");
  var form = debAuditorLeerForm();

  if (!form.parteQuirurgico && !form.motivoAuditor && !debAudImagenes.length) {
    msg.textContent = "Cargá el parte quirúrgico (texto o PDF/foto) o al menos el motivo del auditor.";
    return;
  }
  if (!/^https?:\/\//.test(DEBITOS_AUDITOR_ENDPOINT)) {
    msg.textContent = "Falta configurar DEBITOS_AUDITOR_ENDPOINT en js/accesos-debitos.js (deployá el worker primero).";
    return;
  }

  // el form cacheado NO lleva imágenes (pesan y no valen para reintentar)
  try { localStorage.setItem(debAuditorFormKey(d.fact, d.nprest), JSON.stringify(form)); } catch (e) {}

  if (debAudImagenes.length) {
    var b64 = debAudImagenes.reduce(function(s, im) { return s + im.data.length; }, 0);
    if (b64 > 22 * 1024 * 1024) {
      msg.style.color = "#b13a2c";
      msg.textContent = "Las imágenes pesan demasiado (" + Math.round(b64 / 1048576) + " MB). Subí menos páginas o un PDF más liviano.";
      return;
    }
    form.imagenesParte = debAudImagenes;
  }

  msg.style.color = "#6b5f4d";
  msg.textContent = debAudImagenes.length ? "Leyendo el protocolo y analizando… (20–45 s)" : "Analizando con el NUN… (10–30 s)";
  btn.disabled = true; btn.textContent = "Analizando…";

  var headers = { "Content-Type": "application/json" };
  if (DEBITOS_AUDITOR_TOKEN) headers["X-Auditor-Token"] = DEBITOS_AUDITOR_TOKEN;

  fetch(DEBITOS_AUDITOR_ENDPOINT, { method: "POST", headers: headers, body: JSON.stringify(form) })
    .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); })
    .then(function(res){
      btn.disabled = false; btn.textContent = "Analizar débito";
      if (!res.ok || !res.j || res.j.ok === false) {
        msg.style.color = "#b13a2c";
        msg.textContent = "Error: " + ((res.j && (res.j.error || res.j.detalle)) || "respuesta inválida del servidor");
        return;
      }
      msg.textContent = "";
      debAnalisisGuardar(d.fact, d.nprest, res.j);
      document.getElementById("debAudResultado").innerHTML = debAuditorResultadoHtml(res.j);
    })
    .catch(function(err){
      btn.disabled = false; btn.textContent = "Analizar débito";
      msg.style.color = "#b13a2c";
      msg.textContent = "No se pudo contactar el auditor: " + err.message;
    });
}

var DEB_VEREDICTO = {
  improcedente:  { lbl: "🔵 Débito IMPROCEDENTE — reclamar", bg: "#e8f1fb", bd: "#2563eb", est: "I", estLbl: "🔵 Improcedente (reclamar)" },
  refacturar:    { lbl: "🟢 Hay que REFACTURAR", bg: "#e6f9ec", bd: "#16a34a", est: "R", estLbl: "🟢 Se refactura" },
  procedente:    { lbl: "🔴 Débito PROCEDENTE", bg: "#fde8e8", bd: "#dc2626", est: "P", estLbl: "🔴 Procedente" },
  auditoria:     { lbl: "🟡 Requiere AUDITORÍA médica", bg: "#fffbe6", bd: "#ca8a04", est: "A", estLbl: "🟡 Auditoría médica" },
  indeterminado: { lbl: "⚪ Indeterminado", bg: "#f1f0ec", bd: "#9a8c78", est: "", estLbl: "" }
};

function debAuditorResultadoHtml(res) {
  var v = DEB_VEREDICTO[res.veredicto] || DEB_VEREDICTO.indeterminado;
  var d = (debImportData || [])[debAuditorActual] || {};
  var li = function(arr) {
    if (!arr || !arr.length) return "";
    return '<ul style="margin:4px 0 0 16px;padding:0;font-size:0.74rem;color:#3a352c;line-height:1.5">'
      + arr.map(function(x){ return '<li style="margin-bottom:3px">' + debEsc(x) + '</li>'; }).join("") + '</ul>';
  };
  var anal = function(a, titulo) {
    if (!a) return "";
    return '<div style="font-size:0.72rem;color:#3a352c;margin-top:5px"><strong>' + titulo + ':</strong> '
      + debEsc(a.codigo || "—") + (a.corresponde ? ' <span style="color:#16a34a">✓ corresponde</span>' : ' <span style="color:#b13a2c">✗ no corresponde</span>')
      + (a.descripcionNUN ? '<br><span style="color:#6b5f4d">' + debEsc(a.descripcionNUN) + '</span>' : "")
      + (a.comentario ? '<br>' + debEsc(a.comentario) : "") + '</div>';
  };
  var h = '<div style="border:1px solid ' + v.bd + ';border-left:4px solid ' + v.bd + ';background:' + v.bg + ';border-radius:8px;padding:11px 13px">'
    + '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">'
    +   '<div style="font-weight:800;font-size:0.86rem;color:#20241f">' + v.lbl + '</div>'
    +   '<div style="font-size:0.66rem;color:#6b5f4d">confianza: <strong>' + debEsc(res.confianza || "—") + '</strong></div>'
    + '</div>'
    + (res.imagenesRecibidas ? '<div style="font-size:0.63rem;color:#6b5f4d;margin-top:4px">📄 protocolo leído de ' + res.imagenesRecibidas + ' imagen(es)</div>' : "")
    + (res.resumen ? '<div style="font-size:0.8rem;color:#20241f;margin-top:6px">' + debEsc(res.resumen) + '</div>' : "")
    + (res.codigoCorrecto ? '<div style="font-size:0.74rem;color:#20241f;margin-top:6px">Código que correspondería: <strong>' + debEsc(res.codigoCorrecto) + '</strong>'
        + (typeof nunDescribir === "function" && nunDescribir(res.codigoCorrecto) ? ' <span style="color:#6b5f4d">— ' + debEsc(nunDescribir(res.codigoCorrecto).split(" — ").slice(2).join(" — ")) + '</span>' : "") + '</div>' : "")
    + (res.esDiferenciaDeValor ? '<div style="font-size:0.72rem;color:#b45309;margin-top:6px">⚠ Parece un débito por diferencia de <em>valor</em>, no de código/complejidad: se resuelve contra la grilla del convenio, no con este análisis.</div>' : "")
    + anal(res.analisisFacturado, "Código facturado")
    + anal(res.analisisAuditor, "Código del auditor")
    + (res.modificadoresNorma && res.modificadoresNorma.length ? '<div style="font-size:0.72rem;color:#3a352c;margin-top:6px"><strong>Modificadores de norma:</strong>' + li(res.modificadoresNorma) + '</div>' : "")
    + (res.fundamentos && res.fundamentos.length ? '<div style="margin-top:7px"><strong style="font-size:0.72rem;color:#3a352c">Fundamentos</strong>' + li(res.fundamentos) + '</div>' : "")
    + (res.faltaInfo && res.faltaInfo.length ? '<div style="margin-top:7px"><strong style="font-size:0.72rem;color:#b45309">Falta para ser concluyente</strong>' + li(res.faltaInfo) + '</div>' : "")
    + (res.textoSugeridoDescargo ? '<div style="margin-top:8px"><strong style="font-size:0.72rem;color:#3a352c">Borrador de descargo al auditor</strong>'
        + '<div style="font-size:0.74rem;color:#20241f;background:rgba(255,255,255,.6);border:1px solid rgba(32,36,31,.12);border-radius:6px;padding:8px;margin-top:3px;white-space:pre-wrap">' + debEsc(res.textoSugeridoDescargo) + '</div>'
        + '<button class="deb-btn" style="font-size:0.66rem;padding:3px 8px;margin-top:4px" onclick="debAudCopiar(this)">Copiar</button></div>' : "")
    + '<div style="display:flex;gap:6px;margin-top:11px;flex-wrap:wrap">'
    +   (v.est ? '<button class="deb-btn deb-btn-pri" style="font-size:0.7rem;padding:5px 10px" onclick="debAuditorAplicar(\'' + v.est + '\')">Aplicar estado &laquo;' + v.estLbl + '&raquo; a la fila</button>' : "")
    +   '<button class="deb-btn" style="font-size:0.7rem;padding:5px 10px" onclick="debAuditorBorrar()">Borrar análisis</button>'
    + '</div>'
    + '</div>';
  return h;
}

function debEsc(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, function(c){ return { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]; });
}

function debAudCopiar(btn) {
  var box = btn.parentNode.querySelector("div");
  if (!box) return;
  var t = box.textContent || "";
  if (navigator.clipboard) navigator.clipboard.writeText(t);
  var o = btn.textContent; btn.textContent = "Copiado ✓";
  setTimeout(function(){ btn.textContent = o; }, 1400);
}

function debAuditorAplicar(estado) {
  var d = (debImportData || [])[debAuditorActual];
  if (!d || !estado) return;
  debEstadoGuardar("deb_est_" + d.fact + "_" + d.nprest, estado);
  debCerrarAuditor();
  renderDebitos();
}

function debAuditorBorrar() {
  var d = (debImportData || [])[debAuditorActual];
  if (!d) return;
  debAnalisisGuardar(d.fact, d.nprest, null);
  document.getElementById("debAudResultado").innerHTML = "";
  renderDebitos();
}

/* ── CPSM ── */
var CPSM_PROF = [
  { ap:"BRUNI",        nombre:"Maximiliano Ezequiel",  mat:"94435", mape:"40796362", notaNombre:"DR. BRUNI MAXIMILIANO",       cuit:"23-27940042-9" },
  { ap:"CORELICH",     nombre:"Daniel Oscar",           mat:"92859", mape:"41796362", notaNombre:"DR. CORELICH DANIEL",         cuit:"20-18129265-3" },
  { ap:"DE LA COLINA", nombre:"Juan Pablo",             mat:"95943", mape:"46796362", notaNombre:"DR. DE LA COLINA JUAN PABLO", cuit:"24-36384171-2" },
  { ap:"DEGANUTTI",    nombre:"Cristian Gabriel",       mat:"94391", mape:"42796362", notaNombre:"DR. DEGANUTTI CRISTIAN",      cuit:"20-27466325-2" },
  { ap:"LABAYEN",      nombre:"Daniel Guillermo",       mat:"18863", mape:"43796362", notaNombre:"DR. LABAYEN DANIEL",          cuit:"20-13704461-8", exento:true },
  { ap:"LEON",         nombre:"Joaquin Eduardo",        mat:"96521", mape:"48796362", notaNombre:"DR. JOAQUIN LEON",            cuit:"20-37405582-9" },
  { ap:"MAZZOLA",      nombre:"Maximiliano Tomas",      mat:"95178", mape:"45796362", notaNombre:"DR. MAZZOLA MAXIMILIANO",     cuit:"20-29593564-3" },
  { ap:"PERLASCO",     nombre:"Camilo Nicolas",         mat:"95074", mape:"47796362", notaNombre:"DR. PERLASCO CAMILO",         cuit:"20-29593933-9" },
  { ap:"SOULE",        nombre:"Ivan",                   mat:"96211", mape:"49796362", notaNombre:"DR. IVAN SOULÉ",              cuit:"20-35296127-3" },
  { ap:"TRIVELLINI",   nombre:"Amilcar",                mat:"93078", mape:"44796362", notaNombre:"DR. TRIVELLINI AMILCAR",      cuit:"20-20654988-3" },
  { ap:"GARMENDIA",    nombre:"Valeria",                mat:"96177", mape:"50796362", notaNombre:"DRA. GARMENDIA VALERIA",      cuit:"27-34792762-2" },
];

// ── Total de honorarios del mes (sin gastos de equipo), cargado a mano ──
// Si está cargado, el CPSM total = 5% de ese total, repartido entre los
// profesionales según su % de Colón (5 cheques) + OSDE de M-2. Guardado por
// mes de liquidación + año, sincronizado entre PCs.
var CPSM_TOTAL_K = "ceot_cpsm_total_mes";
function cpsmTotalClave() {
  var m = document.getElementById("cpsm-mes-liq"), a = document.getElementById("cpsm-anio");
  return m && a ? m.value + "-" + a.value : "";
}
function cpsmTotalGet() {
  try {
    var o = JSON.parse(localStorage.getItem(CPSM_TOTAL_K) || "{}");
    var man = parseFloat(o[cpsmTotalClave()]) || 0;
    if (man > 0) return man;
    return typeof dlaHonorarios === "function" ? dlaHonorarios(cpsmFuentePeriodo()) : 0;
  } catch (e) { return 0; }
}
function cpsmTotalManual() {
  try { return parseFloat(JSON.parse(localStorage.getItem(CPSM_TOTAL_K) || "{}")[cpsmTotalClave()]) || 0; } catch (e) { return 0; }
}
// AAAAMM del mes de los honorarios (M-2) para el mes de liquidación elegido
function cpsmFuentePeriodo() {
  var m = document.getElementById("cpsm-mes-liq"), a = document.getElementById("cpsm-anio");
  if (!m || !a) return "";
  var i = MESES_CPSM.indexOf(m.value) - 2, y = parseInt(a.value, 10) || new Date().getFullYear();
  if (i < 0) { i += 12; y -= 1; }
  return y + ("0" + (i + 1)).slice(-2);
}
function cpsmTotalGuardar(raw) {
  var n = parseFloat(String(raw).replace(/\./g, "").replace(",", ".").trim()) || 0;
  try {
    var o = JSON.parse(localStorage.getItem(CPSM_TOTAL_K) || "{}");
    if (n > 0) o[cpsmTotalClave()] = n; else delete o[cpsmTotalClave()];
    localStorage.setItem(CPSM_TOTAL_K, JSON.stringify(o));
    if (typeof syncPush === "function") syncPush(CPSM_TOTAL_K);
  } catch (e) {}
  cpsmActualizarResultados();
}
var _cpsmBaseExento = {}; // base (Colón+OSDE) de los exentos, para el pool del reparto

// Devuelve { ap: {honor, cpsm} } según haya o no total cargado.
function cpsmCalcularTodos(vals) {
  var total = cpsmTotalGet(), pool = 0, out = {};
  CPSM_PROF.forEach(function(p) { pool += p.exento ? (_cpsmBaseExento[p.ap] || 0) : (vals[p.ap] || 0); });
  CPSM_PROF.forEach(function(p) {
    var base = vals[p.ap] || 0, honor;
    if (total > 0 && pool > 0) honor = Math.round(total * (p.exento ? 0 : base) / pool);
    else honor = Math.round(base);
    out[p.ap] = { honor: honor, cpsm: p.exento ? 10 : cpsmCalc(honor) };
  });
  return out;
}
var MESES_CPSM = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];

function cpsmMesFuente(mesLiqNum) {
  var idx = mesLiqNum - 3; // M-2 → idx = mesLiqNum-1 - 2
  if (idx < 0) idx += 12;
  return MESES_CPSM[idx];
}

function cpsmCalc(honor) {
  return Math.floor(honor * 0.05);
}

function cpsmFmt(n) {
  return n.toLocaleString("es-AR", { minimumFractionDigits:0, maximumFractionDigits:0 });
}

function cpsmLeerInputs() {
  var vals = {};
  CPSM_PROF.forEach(function(p) {
    var el = document.getElementById("cpsm-in-" + p.ap.replace(/ /g,"_"));
    var raw = el ? el.value.replace(/\./g,"").replace(",",".").trim() : "0";
    vals[p.ap] = parseFloat(raw) || 0;
  });
  return vals;
}

// Guarda el CPSM por profesional del mes elegido para que el neto lo use
// cuando el endpoint no lo trae (ver respaldosLocalesAplicar en datos.js).
// Los exentos no van (esLab ya los pone en 0). Sin importes no se guarda.
function cpsmGuardarCalculado(calc) {
  try {
    var clave = cpsmTotalClave();
    if (!clave) return;
    var map = {}, hay = false;
    CPSM_PROF.forEach(function(p) {
      if (p.exento || !calc[p.ap]) return;
      var v = calc[p.ap].cpsm;
      if (v > 0) { map[p.ap] = v; hay = true; }
    });
    if (!hay) return;
    var all = JSON.parse(localStorage.getItem(CPSM_CALC_K) || "{}");
    if (JSON.stringify(all[clave]) === JSON.stringify(map)) {
      // Ya estaba guardado acá, pero puede no haber llegado al guardado compartido
      // (sesión vencida al calcular): reintentar el envío una vez por carga de página.
      if (typeof syncPush === "function" && !window._cpsmReenviado && AUTH_TOKEN && AUTH_ROLE === "admin") {
        window._cpsmReenviado = true;
        syncPush(CPSM_CALC_K);
      }
      return;
    }
    all[clave] = map;
    localStorage.setItem(CPSM_CALC_K, JSON.stringify(all));
    if (typeof syncPush === "function") syncPush(CPSM_CALC_K);
    if (typeof respaldosLocalesAplicar === "function") respaldosLocalesAplicar();
  } catch (e) {}
}

function cpsmActualizarResultados() {
  var vals = cpsmLeerInputs();
  var calc = cpsmCalcularTodos(vals);
  var total = 0;
  CPSM_PROF.forEach(function(p) {
    var el = document.getElementById("cpsm-res-" + p.ap.replace(/ /g,"_"));
    if (!el) return;
    var cpsm = calc[p.ap].cpsm;
    el.textContent = "$ " + cpsmFmt(cpsm);
    total += cpsm;
  });
  cpsmGuardarCalculado(calc);
  var infoEl = document.getElementById("cpsm-total-info");
  if (infoEl) {
    var tm = cpsmTotalGet();
    var deClinica = tm > 0 && !cpsmTotalManual();
    infoEl.textContent = tm > 0
      ? "CPSM del mes = 5% de $ " + cpsmFmt(tm) + (deClinica ? " (honorarios del PDF de la clínica)" : "") + " = $ " + cpsmFmt(Math.round(tm * 0.05)) + ", repartido según % de Colón + OSDE de cada uno."
      : "Sin total cargado: se calcula el 5% de los honorarios de cada profesional.";
    // Regla (Marcelo, 08/12/2026): CPSM del mes = 5% de los honorarios de M-2 SIN
    // gastos de equipo. Sin el ampliado (DLA) de M-2 el 5% de cada uno incluye
    // equipo y sale alto; con total manual y el ampliado ya cargado, avisar.
    var perF = cpsmFuentePeriodo(), dlaHon = typeof dlaHonorarios === "function" ? dlaHonorarios(perF) : 0;
    var aviso = "";
    if (!(tm > 0)) aviso = "⚠ Falta el Detalle de liquidación ampliada de " + (typeof dlaEtiquetaPeriodo === "function" ? dlaEtiquetaPeriodo(perF) : perF)
      + ": sin él este CPSM incluye gastos de equipo y sale ALTO. Esperá a que llegue al Buzón o cargá a mano los honorarios sin equipo.";
    else if (cpsmTotalManual() > 0 && dlaHon > 0 && Math.abs(dlaHon - cpsmTotalManual()) >= 1)
      aviso = "⚠ Ya llegó el ampliado: honorarios sin equipo $ " + cpsmFmt(dlaHon) + ". Borrá el total cargado a mano para usar el de la clínica.";
    if (aviso) {
      var av = document.createElement("div");
      av.style.cssText = "margin-top:4px;color:#b13a2c;font-weight:700";
      av.textContent = aviso;
      infoEl.appendChild(av);
    }
  }
  var totEl = document.getElementById("cpsm-total");
  if (totEl) totEl.textContent = "$ " + cpsmFmt(total);
  var dlBtn = document.getElementById("cpsm-dl-btn");
  if (dlBtn) dlBtn.style.display = "inline-block";
}

function cpsmDescargarExcel() {
  var mesLiqSel = document.getElementById("cpsm-mes-liq");
  var anioSel   = document.getElementById("cpsm-anio");
  if (!mesLiqSel || !anioSel) return;
  var mesLiqStr = mesLiqSel.value;
  var anio      = anioSel.value;
  var vals      = cpsmLeerInputs();

  // El portal de CPSM calcula el 5% él mismo — exportamos los honorarios M-2
  // crudos, no el "CPSM a pagar" que ya calculamos acá.
  // Sin fila de TOTAL y CUIT sin guiones: el portal de carga no toma el archivo si no matchea ese formato exacto.
  var sinDatos = CPSM_PROF.filter(function(p) { return !p.mat || !p.cuit; });
  if (sinDatos.length && !confirm("Falta matrícula o CUIT de: " + sinDatos.map(function(p){return p.ap;}).join(", ") + ".\nEl Excel saldrá SIN esas filas. ¿Descargar igual?")) return;
  var calc = cpsmCalcularTodos(vals);
  var rows = [["Apellido","Nombre","Matricula","CUIT","Honorarios"]];
  CPSM_PROF.forEach(function(p) {
    if (!p.mat || !p.cuit) return;
    // Con total cargado se exporta el honorario asignado: el portal aplica su 5% y da el CPSM repartido.
    var honor = p.exento ? 0 : calc[p.ap].honor;
    if (!honor) honor = 10; // el portal de carga no acepta filas con importe 0
    rows.push([p.ap, p.nombre.toUpperCase(), p.mat, p.cuit.replace(/-/g,""), honor]);
  });

  var wb = XLSX.utils.book_new();
  var ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [{wch:18},{wch:26},{wch:12},{wch:18},{wch:14}];
  XLSX.utils.book_append_sheet(wb, ws, mesLiqStr);
  XLSX.writeFile(wb, "CPSM_" + mesLiqStr + "_" + anio + ".xlsx");
}

function cpsmRenderTabla(honorariosData, origen) {
  var filas = CPSM_PROF.map(function(p) {
    var id    = "cpsm-in-" + p.ap.replace(/ /g,"_");
    var resId = "cpsm-res-" + p.ap.replace(/ /g,"_");
    var valor = honorariosData ? Math.round(honorariosData[p.ap] || 0) : 0;
    var inputCell = p.exento
      ? '<td><span class="cpsm-exento">exento</span></td>'
      : '<td><input class="cpsm-input" id="' + id + '" type="text" value="' + valor + '" oninput="cpsmActualizarResultados()" onblur="this.value=this.value.trim()"></td>';
    return '<tr>'
      + '<td><strong>' + p.ap + '</strong></td>'
      + inputCell
      + '<td><span class="cpsm-result" id="' + resId + '">$ 0</span></td>'
      + '</tr>';
  }).join("");
  _cpsmBaseExento = {};
  CPSM_PROF.forEach(function(p) { if (p.exento && honorariosData) _cpsmBaseExento[p.ap] = Math.round(honorariosData[p.ap] || 0); });
  var tbody = document.getElementById("cpsm-tbody");
  if (tbody) tbody.innerHTML = filas;

  var statusEl = document.getElementById("cpsm-fetch-status");
  if (statusEl) {
    if (honorariosData && origen === "local") {
      statusEl.textContent = "Sin datos del Sheet — honorarios reconstruidos desde el CPSM ya cargado del mes (CPSM ÷ 5%). Revisalos antes de generar el Excel.";
      statusEl.style.color = "#b45309";
    } else if (honorariosData) {
      statusEl.textContent = "Honorarios cargados desde RESUMEN.";
      statusEl.style.color = "#1a7a52";
    } else {
      statusEl.textContent = "Sin datos del Sheet — ingresá los importes manualmente.";
      statusEl.style.color = "#b45309";
    }
  }
  cpsmActualizarResultados();
}

// ── Fallback local cuando el Sheet no responde ────────────────
// PERIODO_CPSM[mes] guarda, por profesional, el 5% de Diferidos+OSDE de M-2
// (lo que se descuenta ese mes). Así que si el endpoint no trae los
// honorarios, los reconstruimos al revés: honorarios = CPSM / 0.05. Vuelve
// exacto porque cpsmCalc hace Math.floor(honor * 0.05) y el CPSM guardado es
// entero. Sin esto la tabla queda en $0 y hay que cargar 9 importes a mano.
function cpsmHonorariosLocales(mesLiqStr) {
  if (typeof PERIODO_CPSM === "undefined") return null;
  var cpsmMes = PERIODO_CPSM[mesLiqStr];
  if (!cpsmMes) return null;
  var out = {}, hay = false;
  CPSM_PROF.forEach(function(p) {
    if (p.exento) return;              // LABAYEN va por la rama de $10 fijo
    var c = cpsmMes[p.ap];
    if (typeof c === "number" && c > 0) { out[p.ap] = Math.round(c / 0.05); hay = true; }
  });
  return hay ? out : null;
}

// ── Fallback #1: leer RESUMEN directo de la planilla (gviz JSONP, sin token) ──
// Honorarios M-2 por profesional = DIFERIDOS COLÓN + OSDE AL DÍA de la columna del mes.
var CPSM_SHEET_ID = "1NjHxZTUy3hVinrhR09Cq22gjcMiHQuSG8P4sSIPJa98", CPSM_RESUMEN_GID = "128326827";
var _cpsmGvizSeq = 0;
function cpsmNumCelda(c) {
  if (!c || c.v == null || c.v === "") return 0;
  if (typeof c.v === "number") return c.v;
  var n = parseFloat(String(c.v).replace(/[^\d,\-]/g, "").replace(",", "."));
  return isNaN(n) ? 0 : n;
}
function cpsmGvizResumen(mesNombre, anio, cb) {
  var cbName = "__cpsmGviz" + (_cpsmGvizSeq++), done = false;
  var limpiar = function() { window[cbName] = function() {}; var s = document.getElementById(cbName); if (s) s.remove(); };
  var to = setTimeout(function() { if (!done) { done = true; limpiar(); cb(null); } }, 15000);
  window[cbName] = function(resp) {
    if (done) return; done = true; clearTimeout(to); limpiar();
    try {
      var rows = (resp && resp.table && resp.table.rows) || [];
      var txt = function(c) { return c ? String(c.f != null ? c.f : (c.v != null ? c.v : "")) : ""; };
      var ab = mesNombre.slice(0, 3), mi = MESES_CPSM.indexOf(mesNombre);
      var out = {}, hay = false;
      ["DIFERIDOS", "OSDE AL"].forEach(function(titulo) {
        var ini = -1;
        for (var i = 0; i < rows.length; i++) {
          if (txt((rows[i].c || [])[0]).toUpperCase().indexOf(titulo) === 0) { ini = i; break; }
        }
        if (ini < 0) return;
        // fila de encabezado de meses: la siguiente con "PROFESIONAL"
        var h = -1, col = -1;
        for (var j = ini; j < Math.min(ini + 3, rows.length); j++) {
          var cs = rows[j].c || [];
          for (var k = 1; k < cs.length; k++) {
            var t = txt(cs[k]).toLowerCase(), v = cs[k] && cs[k].v;
            var esFecha = typeof v === "string" && /^Date\((\d+),(\d+)/.exec(v);
            if (esFecha ? (parseInt(esFecha[1], 10) === anio && parseInt(esFecha[2], 10) === mi) : (t.indexOf(ab) === 0 && t.indexOf(String(anio)) >= 0)) { h = j; col = k; break; }
          }
          if (col >= 0) break;
        }
        if (col < 0) return;
        for (var r = h + 1; r < rows.length; r++) {
          var nom = txt((rows[r].c || [])[0]).trim();
          if (!nom || /^(TOTAL|PROFESIONAL)/i.test(nom)) break;
          var ap = nom.split(",")[0].trim().toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
          var val = cpsmNumCelda((rows[r].c || [])[col]);
          if (val) { out[ap] = (out[ap] || 0) + val; hay = true; }
        }
      });
      cb(hay ? out : null);
    } catch (e) { cb(null); }
  };
  var sc = document.createElement("script");
  sc.id = cbName;
  sc.onerror = function() { if (!done) { done = true; clearTimeout(to); limpiar(); cb(null); } };
  sc.src = "https://docs.google.com/spreadsheets/d/" + CPSM_SHEET_ID + "/gviz/tq?gid=" + CPSM_RESUMEN_GID +
    "&headers=0&range=A1:P60&tqx=out:json;responseHandler:" + cbName + "&_=" + Date.now();
  document.head.appendChild(sc);
}

function cpsmRenderFallback() {
  var lbl = document.getElementById("cpsm-fuente-label");
  var partes = lbl ? lbl.textContent.trim().split(" ") : [];
  var mesF = (partes[0] || "").toLowerCase(), anioF = parseInt(partes[1], 10) || new Date().getFullYear();
  cpsmGvizResumen(mesF, anioF, function(d) {
    if (d) { cpsmRenderTabla(d, "sheet"); return; }
    cpsmRenderFallbackLocal();
  });
}

function cpsmRenderFallbackLocal() {
  var mesLiqEl = document.getElementById("cpsm-mes-liq");
  var local = cpsmHonorariosLocales(mesLiqEl ? mesLiqEl.value : "");
  cpsmRenderTabla(local, local ? "local" : null);
}

async function cpsmFetchHonorarios(mesFuente) {
  var statusEl = document.getElementById("cpsm-fetch-status");
  if (statusEl) { statusEl.textContent = "Cargando desde RESUMEN..."; statusEl.style.color = "#888"; }
  try {
    var url  = LIQUIDACION_ENDPOINT + "?action=honorarios&mes=" + mesFuente;
    var resp = await fetch(authURL(url));
    var data = await resp.json();
    if (data.ok && data.data) {
      cpsmRenderTabla(data.data, "sheet");
    } else {
      cpsmRenderFallback();
    }
  } catch(e) {
    cpsmRenderFallback();
  }
}

function renderCpsm() {
  cerrarAdmSidenav();
  admDesactivarSidebar();
  admSubtabs("liquidaciones", "cpsm");
  var btn = document.getElementById("adm-sidenav-cpsm");
  if (btn) btn.className = "adm-sidenav-btn active";

  var hoy = new Date();
  var mesActNum = hoy.getMonth() + 1;
  var anioAct   = hoy.getFullYear();
  var fuenteStr = cpsmMesFuente(mesActNum);

  var opsMes = MESES_CPSM.map(function(m, i) {
    var sel = (i+1 === mesActNum) ? " selected" : "";
    return '<option value="' + m + '"' + sel + '>' + m.charAt(0).toUpperCase() + m.slice(1) + '</option>';
  }).join("");

  var html = '<div style="padding:16px">'
    + '<div class="cpsm-header">'
    +   '<div><div class="cpsm-title">🏦 CPSM Mensual</div>'
    +   '<div class="cpsm-subtitle">5% de honorarios Colón+OSDE de M-2 · Labayen = $10</div></div>'
    + '</div>'
    + '<div class="cpsm-periodo-row">'
    +   '<div class="sb-field"><label>Mes de liquidación</label>'
    +     '<select id="cpsm-mes-liq" style="background:rgba(32,36,31,.05);border:1px solid rgba(32,36,31,.15);color:#20241f;border-radius:6px;padding:7px 10px;font-size:0.9rem;width:100%" onchange="cpsmCambiarPeriodo()">' + opsMes + '</select></div>'
    +   '<div class="sb-field"><label>Año</label>'
    +     '<input type="number" id="cpsm-anio" value="' + anioAct + '" style="background:rgba(32,36,31,.05);border:1px solid rgba(32,36,31,.15);color:#20241f;border-radius:6px;padding:7px 10px;font-size:0.9rem;width:100%" onchange="cpsmCambiarPeriodo()"></div>'
    + '</div>'
    + '<div style="margin-bottom:10px;font-size:0.8rem;color:rgba(32,36,31,.55)">Honorarios fuente: <span class="cpsm-fuente-badge" id="cpsm-fuente-label">' + fuenteStr.charAt(0).toUpperCase()+fuenteStr.slice(1) + ' ' + anioAct + '</span>'
    + '  <span id="cpsm-fetch-status" style="margin-left:8px;font-size:0.72rem">Cargando...</span></div>'
    + '<div class="sb-field" style="margin-bottom:12px"><label>Honorarios totales del mes, sin gastos de equipo (opcional)</label>'
    +   '<input type="text" id="cpsm-total-in" class="cpsm-input" style="text-align:left" placeholder="Ej: 194857451,20" onchange="cpsmTotalGuardar(this.value)">'
    +   '<div id="cpsm-total-info" style="margin-top:4px;font-size:0.75rem;color:rgba(32,36,31,.6)"></div></div>'
    + '<table class="cpsm-tabla">'
    +   '<thead><tr><th>Profesional</th><th>Honorarios (M-2)</th><th>CPSM a pagar</th></tr></thead>'
    +   '<tbody id="cpsm-tbody"></tbody>'
    +   '<tfoot><tr class="cpsm-total-row"><td colspan="2">TOTAL</td><td><span id="cpsm-total">$ 0</span></td></tr></tfoot>'
    + '</table>'
    + '<div class="cpsm-btn-row">'
    +   '<button class="cpsm-calc-btn" onclick="actionFeedback(this); cpsmActualizarResultados()">Recalcular</button>'
    +   '<button class="cpsm-dl-btn" id="cpsm-dl-btn" onclick="actionFeedback(this); cpsmDescargarExcel()" style="display:none">⬇ Descargar Excel</button>'
    + '</div>'
    + '<div style="margin-top:26px;border-top:1px solid rgba(32,36,31,.12);padding-top:18px">'
    +   '<div class="cpsm-title" style="font-size:1rem">📄 Nota constancia CEM</div>'
    +   '<div class="cpsm-subtitle">% de la acreditación CEM de cada profesional sobre el total del mes — para la nota que se manda a CEM. Mes: <strong id="cemnota-mes-lbl">' + (MESES_CPSM[mesActNum-1].charAt(0).toUpperCase()+MESES_CPSM[mesActNum-1].slice(1)) + ' ' + anioAct + '</strong>'
    +   '  <span id="cemnota-status" style="margin-left:8px;font-size:0.72rem">Cargando...</span></div>'
    +   '<table class="cpsm-tabla" style="margin-top:10px">'
    +     '<thead><tr><th>MAPE</th><th>Profesional</th><th>Importe acred. CEM</th><th>%</th></tr></thead>'
    +     '<tbody id="cemnota-tbody"></tbody>'
    +     '<tfoot><tr class="cpsm-total-row"><td colspan="2">TOTAL</td><td><span id="cemnota-tot-imp">$ 0</span></td><td><span id="cemnota-tot-pct">0,00%</span></td></tr></tfoot>'
    +   '</table>'
    +   '<div class="cpsm-btn-row">'
    +     '<button class="cpsm-calc-btn" onclick="actionFeedback(this); cemNotaActualizar()">Recalcular</button>'
    +     '<button class="cpsm-dl-btn" id="cemnota-pdf-btn" style="display:none" onclick="actionFeedback(this); cemNotaGenerarPDF()">📄 Generar nota (PDF)</button>'
    +   '</div>'
    + '</div>'
    + '</div>';

  html = html.replace(/<\/div>$/, '<div id="dla-seccion" style="margin-top:26px;border-top:1px solid rgba(32,36,31,.12);padding-top:18px"></div></div>');
  document.getElementById("adm-content").innerHTML = html;
  if (typeof dlaRenderSeccion === "function") dlaRenderSeccion();

  cpsmTotalRefrescarInput();
  // Primero lo sincronizado (otra PC pudo haber traído ya el mes); después, lo que falte, del Buzón.
  if (typeof syncPull === "function") syncPull(DLA_K, function() { dlaRenderSeccion(); cpsmActualizarResultados(); }, null, function() { if (typeof dlaTraerDelBuzon === "function") dlaTraerDelBuzon(false); });
  else if (typeof dlaTraerDelBuzon === "function") dlaTraerDelBuzon(false);
  if (typeof syncPull === "function") syncPull(CPSM_TOTAL_K, function() { cpsmTotalRefrescarInput(); cpsmActualizarResultados(); });
  // Render tabla vacía mientras carga
  cpsmRenderTabla(null);
  cemNotaRenderTabla(null);
  // Fetch automático
  cpsmFetchHonorarios(fuenteStr);
  cemNotaFetch(MESES_CPSM[mesActNum-1]);
}

function cpsmTotalRefrescarInput() {
  var el = document.getElementById("cpsm-total-in");
  if (!el) return;
  var t = cpsmTotalManual();
  el.value = t > 0 ? String(t).replace(".", ",") : "";
}

function cpsmCambiarPeriodo() {
  cpsmTotalRefrescarInput();
  cpsmActualizarFuente();
  var lbl = document.getElementById("cpsm-fuente-label");
  var fuente = lbl ? lbl.textContent.split(" ")[0].toLowerCase() : "";
  if (fuente) cpsmFetchHonorarios(fuente);
  // La nota CEM usa el MES DE LIQUIDACIÓN (no M-2)
  var mesLiqEl = document.getElementById("cpsm-mes-liq");
  var anioEl   = document.getElementById("cpsm-anio");
  if (mesLiqEl) {
    var lbl2 = document.getElementById("cemnota-mes-lbl");
    if (lbl2) lbl2.textContent = mesLiqEl.value.charAt(0).toUpperCase() + mesLiqEl.value.slice(1)
      + (anioEl ? " " + anioEl.value : "");
    cemNotaFetch(mesLiqEl.value);
  }
}

function cpsmActualizarFuente() {
  var mesEl  = document.getElementById("cpsm-mes-liq");
  var anioEl = document.getElementById("cpsm-anio");
  var lbl    = document.getElementById("cpsm-fuente-label");
  if (!mesEl || !anioEl || !lbl) return;
  var mesLiqNum = MESES_CPSM.indexOf(mesEl.value) + 1;
  var anio      = parseInt(anioEl.value) || new Date().getFullYear();
  var fuenteIdx = mesLiqNum - 3;
  var anioFuente = anio;
  if (fuenteIdx < 0) { fuenteIdx += 12; anioFuente = anio - 1; }
  var fuente = MESES_CPSM[fuenteIdx];
  lbl.textContent = fuente.charAt(0).toUpperCase() + fuente.slice(1) + " " + anioFuente;
}

// ══════ Nota constancia CEM — % de acreditación CEM por profesional (para CPSM) ═════
// Nota que CEOT manda a CEM los primeros días de cada mes: cada profesional con
// su MAPE (matrícula CEM) y el % que representa su acreditación CEM del mes sobre
// el total acreditado. pct = importe / total * 100 — mismo criterio que la preview
// del importador de CEM (procesarCentroMedico). Importes precargados desde
// ?action=leer&tipo=cm; editables a mano si el Sheet no los tiene.
var CEM_NOTA_EMPRESA = {
  razon:  "CEOT Traumatología Mar del Plata S.A.",
  cuit:   "30-71911954-5",
  cierre: "CEOT - Traumatología Clínica Colon"
};

function cemNotaProfsOrdenados() {
  return CPSM_PROF.slice().sort(function(a, b) {
    return String(a.mape || "").localeCompare(String(b.mape || ""));
  });
}

function cemNotaLeerImportes() {
  var vals = {};
  CPSM_PROF.forEach(function(p) {
    var el = document.getElementById("cemnota-in-" + p.ap.replace(/ /g, "_"));
    var raw = el ? el.value.replace(/\./g, "").replace(",", ".").trim() : "0";
    vals[p.ap] = parseFloat(raw) || 0;
  });
  return vals;
}

function cemNotaPct(imp, total) {
  if (!total || !imp) return null;
  return Math.round(imp / total * 10000) / 100; // 2 decimales
}

function cemNotaFmtPct(pct) {
  if (pct === null) return "–";
  return pct.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";
}

function cemNotaActualizar() {
  var vals = cemNotaLeerImportes();
  var total = 0;
  CPSM_PROF.forEach(function(p) { total += vals[p.ap] || 0; });
  var sumaPct = 0;
  CPSM_PROF.forEach(function(p) {
    var cell = document.getElementById("cemnota-pct-" + p.ap.replace(/ /g, "_"));
    if (!cell) return;
    var pct = cemNotaPct(vals[p.ap] || 0, total);
    if (pct !== null) sumaPct += pct;
    cell.textContent = cemNotaFmtPct(pct);
  });
  var totImpEl = document.getElementById("cemnota-tot-imp");
  if (totImpEl) totImpEl.textContent = "$ " + cpsmFmt(Math.round(total));
  var totPctEl = document.getElementById("cemnota-tot-pct");
  if (totPctEl) totPctEl.textContent = (Math.round(sumaPct * 100) / 100)
    .toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + "%";
  var btn = document.getElementById("cemnota-pdf-btn");
  if (btn) btn.style.display = total > 0 ? "inline-block" : "none";
}

function cemNotaRenderTabla(importesData) {
  var filas = cemNotaProfsOrdenados().map(function(p) {
    var key = p.ap.replace(/ /g, "_");
    var valor = importesData ? Math.round(importesData[p.ap] || 0) : 0;
    return '<tr>'
      + '<td style="color:rgba(32,36,31,.55)">' + (p.mape || "—") + '</td>'
      + '<td><strong>' + p.ap + '</strong></td>'
      + '<td><input class="cpsm-input" id="cemnota-in-' + key + '" type="text" value="' + valor + '" oninput="cemNotaActualizar()" onblur="this.value=this.value.trim()"></td>'
      + '<td><span class="cpsm-result" id="cemnota-pct-' + key + '">–</span></td>'
      + '</tr>';
  }).join("");
  var tbody = document.getElementById("cemnota-tbody");
  if (tbody) tbody.innerHTML = filas;
  var st = document.getElementById("cemnota-status");
  if (st) {
    st.textContent = importesData ? "Importes cargados desde RESUMEN (Centro Médico)." : "Sin datos del Sheet — cargá los importes de la acreditación CEM a mano.";
    st.style.color = importesData ? "#1a7a52" : "#b45309";
  }
  cemNotaActualizar();
}

async function cemNotaFetch(mesLiq) {
  var st = document.getElementById("cemnota-status");
  if (st) { st.textContent = "Cargando acreditación CEM..."; st.style.color = "#888"; }
  try {
    var url = LIQUIDACION_ENDPOINT + "?action=leer&tipo=cm&mes=" + encodeURIComponent(mesLiq);
    var data = await (await fetch(authURL(url))).json();
    var v = data && data.ok ? (data.valores || {}) : null;
    var sum = v ? Object.keys(v).reduce(function(s, k) { return s + (parseFloat(v[k]) || 0); }, 0) : 0;
    cemNotaRenderTabla(sum > 0 ? v : null);
  } catch (e) {
    cemNotaRenderTabla(null);
  }
}

function cemNotaGenerarPDF() {
  if (!window.jspdf) { alert("La librería PDF aún se está cargando. Esperá un segundo y volvé a intentar."); return; }
  var vals = cemNotaLeerImportes();
  var total = 0;
  CPSM_PROF.forEach(function(p) { total += vals[p.ap] || 0; });
  if (!total) { alert("Cargá primero los importes de la acreditación CEM."); return; }

  var jsPDF = window.jspdf.jsPDF;
  var doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  var LM = 25, RM = 185;
  var hoy = new Date();
  var fechaStr = "Mar del Plata, " + hoy.getDate() + " de " + MESES_CPSM[hoy.getMonth()] + " de " + hoy.getFullYear();

  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(fechaStr, RM, 28, { align: "right" });

  var y = 48;
  doc.text("Por medio de la presente, dejamos constancia de los porcentajes a aplicar para la CPSM", LM, y);
  y += 12;
  doc.setFont("helvetica", "bold");
  doc.text(CEM_NOTA_EMPRESA.razon, LM, y);
  y += 10;
  doc.text("Datos de la Empresa:", LM, y);
  y += 9;
  doc.setFont("helvetica", "normal");
  doc.text("•  Razón Social: " + CEM_NOTA_EMPRESA.razon, LM, y);
  y += 7;
  doc.text("•  CUIT: " + CEM_NOTA_EMPRESA.cuit, LM, y);
  y += 14;
  doc.text("Profesionales que lo integran:", LM, y);
  y += 8;

  var c0 = LM, c1 = LM + 32, c2 = RM - 28, cEnd = RM, rowH = 9;
  function fila(mape, prof, pct, bold) {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(10);
    doc.rect(c0, y, c1 - c0, rowH);
    doc.rect(c1, y, c2 - c1, rowH);
    doc.rect(c2, y, cEnd - c2, rowH);
    doc.text(String(mape), c0 + 2.5, y + 6);
    doc.text(String(prof), c1 + 2.5, y + 6);
    doc.text(String(pct), (c2 + cEnd) / 2, y + 6, { align: "center" });
    y += rowH;
  }
  fila("MAPE", "PROFESIONAL", "%", true);
  cemNotaProfsOrdenados().forEach(function(p) {
    var pct = cemNotaPct(vals[p.ap] || 0, total);
    fila(p.mape || "", p.notaNombre || ("DR. " + p.ap), cemNotaFmtPct(pct), false);
  });

  y += 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text("Sin más saluda atte.", LM, y);
  y += 12;
  doc.text(CEM_NOTA_EMPRESA.cierre, LM, y);

  var mesLiqEl = document.getElementById("cpsm-mes-liq");
  var mesLiq = mesLiqEl ? mesLiqEl.value : MESES_CPSM[hoy.getMonth()];
  doc.save("Constancia_Porcentajes_CPSM_CEM_" + mesLiq + "_" + hoy.getFullYear() + ".pdf");
}

// ── Reparto del fondo por % de incidencia fija (INCIDENCIA_FONDO_PCT) ──────
// El monto total es lo único editable acá — se persiste en localStorage y se
// espeja entre PCs con syncPush/syncPull (mismo patrón que el resto del panel
// desde el commit "Sync de estado entre PCs", 25/08/2026).
var INCIDENCIA_TOTAL_KEY = "ceot_incidencia_total";
// Plan de pago del Impuesto a las Ganancias y Dividendos. Antes acá había un
// solo "Total a repartir" editable y las cuotas se calculaban como Falta ÷ 3
// (Nov-Dic-Ene). El plan real de ARCA no se puede derivar de un total: son
// tramos de importes propios (un pago inmediato, otro a 30 días y N cuotas),
// así que se cargan los cuatro valores y el total pasa a ser la suma.
// "meses" es en cuántos meses se quiere cubrir lo que falta.
var INCIDENCIA_PLAN_KEY = "ceot_incidencia_plan";
// v2 (03/11/2026): importes reales del plan de facilidades W874454 consolidado
// el 02/11/2026 — antes estaban los estimados previos a la consolidación — y se
// suman los 9 anticipos de Ganancias 2027 (ant/na), que hasta ahora quedaban
// afuera del reparto. Los anticipos NO son impuesto nuevo: son deducibles como
// pagos a cuenta del impuesto que se determine en 2027, pero hay que ponerlos
// igual, así que entran al calendario y al total. "meses" pasó de 6 a 9 para
// que la retención se estire a todo el calendario (nov/26 a jul/27).
var INCIDENCIA_PLAN_DEF = { v: 3, inm: 13845803.28, d30: 44917035, cuota: 12375605.87, nc: 6, ant: 9723672.54, na: 9, meses: 9 };
// 06/11/2026: el VEP real del 2° pago salió por $ 41.223.946,47 (el 44.917.035
// era el estimado del mensaje del contador).
INCIDENCIA_PLAN_DEF.d30 = 41223946.47;
var INCIDENCIA_PLAN_D30_VIEJO = 44917035;
// v3 (06/11/2026): el campo mostraba los importes con punto decimal (13845803.28)
// y al editar cualquier campo el lector los tomaba como miles (x100) y los
// guardaba rotos. Se descartan los planes guardados en v2 y los campos pasan a
// mostrarse en formato argentino (coma decimal).
var INCIDENCIA_PLAN_V = 3;
var _incidenciaTotalPulled = false;
function incidenciaPlanCargar() {
  if (!_incidenciaTotalPulled) {
    _incidenciaTotalPulled = true;
    syncPull(INCIDENCIA_PLAN_KEY, function() {
      if (document.getElementById("incidencia-plan-inm")) renderIncidenciaFondo();
      if (typeof admHomeAlertaRetRender === "function") admHomeAlertaRetRender();
    });
  }
  var plan = null;
  try { plan = JSON.parse(localStorage.getItem(INCIDENCIA_PLAN_KEY) || "null"); } catch (e) { plan = null; }
  if (!plan) plan = {};
  // Un plan guardado antes de v2 tiene los importes estimados y ningún
  // anticipo: mezclarlo con los defaults nuevos daría un híbrido (cuota vieja
  // + anticipos nuevos) que no es el plan de nadie. Se descarta entero y se
  // arranca de los valores reales; si Marcelo los edita, se vuelve a guardar
  // ya con v2.
  if (plan.v !== INCIDENCIA_PLAN_V) plan = {};
  return {
    v:     INCIDENCIA_PLAN_V,
    inm:   plan.inm   != null ? plan.inm   : INCIDENCIA_PLAN_DEF.inm,
    d30:   (plan.d30 != null && plan.d30 !== INCIDENCIA_PLAN_D30_VIEJO) ? plan.d30 : INCIDENCIA_PLAN_DEF.d30,
    cuota: plan.cuota != null ? plan.cuota : INCIDENCIA_PLAN_DEF.cuota,
    nc:    plan.nc    != null ? plan.nc    : INCIDENCIA_PLAN_DEF.nc,
    ant:   plan.ant   != null ? plan.ant   : INCIDENCIA_PLAN_DEF.ant,
    na:    plan.na    != null ? plan.na    : INCIDENCIA_PLAN_DEF.na,
    meses: plan.meses != null ? plan.meses : INCIDENCIA_PLAN_DEF.meses
  };
}

// Calendario real del plan, mes a mes, para un profesional (o para el total si
// se le pasan los importes del grupo). Mes 1: pago a cuenta + 2° pago del plan
// + anticipo 1. De ahí en adelante, cuota y anticipo hasta que se acaban.
// Devuelve un importe por mes.
//
// El 2° pago (d30) estaba en el mes 2 porque se creía que vencía "a los 30
// días". El 05/11/2026 Marcelo confirmó que hay que pagarlo ya, todo junto con
// el pago a cuenta, así que pasó al mes 1.
function incidenciaCalendario(inm, d30, cuota, nc, ant, na) {
  var meses = Math.max(nc + 1, na);
  var out = [];
  for (var k = 1; k <= meses; k++) {
    var m = 0;
    if (k === 1) m += inm + d30;
    if (k >= 2 && (k - 1) <= nc) m += cuota;
    if (k <= na) m += ant;
    out.push(m);
  }
  return out;
}

// El calendario arranca en noviembre de 2026. Se usa solo para rotular las
// columnas de la tabla de retenciones mes a mes.
var INCIDENCIA_MES1 = { anio: 2026, mes: 11 };
function incidenciaMesCorto(i) {
  var m = (INCIDENCIA_MES1.mes - 1 + i) % 12;
  var a = INCIDENCIA_MES1.anio + Math.floor((INCIDENCIA_MES1.mes - 1 + i) / 12);
  return MESES_CPSM[m].slice(0, 3) + "/" + String(a).slice(2);
}

// Cuántos meses enteros del calendario paga el fondo acumulado antes de
// agotarse.
function incidenciaMesesQueCubre(acum, cal) {
  var saldo = acum, n = 0;
  for (var i = 0; i < cal.length; i++) {
    if (saldo >= cal[i]) { saldo -= cal[i]; n++; } else break;
  }
  return n;
}
function incidenciaPlanTotal(plan) {
  return (plan.inm || 0) + (plan.d30 || 0) + (plan.cuota || 0) * (plan.nc || 0)
       + (plan.ant || 0) * (plan.na || 0);
}
function incidenciaPlanGuardar(plan) {
  try { localStorage.setItem(INCIDENCIA_PLAN_KEY, JSON.stringify(plan)); } catch (e) {}
  syncPush(INCIDENCIA_PLAN_KEY);
  // Se sigue espejando el total en la clave vieja: es lo que leían las
  // versiones anteriores del panel, y así un navegador sin actualizar no
  // se queda con un total de otro mes.
  try { localStorage.setItem(INCIDENCIA_TOTAL_KEY, String(incidenciaPlanTotal(plan))); } catch (e) {}
  syncPush(INCIDENCIA_TOTAL_KEY);
}

// Suma, por apellido, la Retención Ganancias YA acreditada en el banco a hoy
// en cada período de APORTE_CEOT_DESDE (ver aporteCeotAcreditadoHoy en
// portal-render.js) — misma lógica que la fila ACUMULADO de "Registro
// mensual" en renderAporteCeot(), factorizada acá para reusarla también en
// la tabla de Reparto del fondo. Ya NO suma el mes completo apenas se carga
// (eso incluía cheques Colón agendados a futuro que el banco todavía no
// acreditó) — pedido de Marcelo, 11/09/2026.
function getAporteCeotAcumuladoPorApellido(apellidos) {
  var acumulado = {};
  apellidos.forEach(function(ap) { acumulado[ap] = 0; });
  APORTE_CEOT_DESDE.forEach(function(p) {
    apellidos.forEach(function(ap) {
      var doc = DOCTORES.filter(function(d) { return d.apellido === ap; })[0];
      if (!doc) return;
      var c = calcularNetoLocal(p, doc);
      if (c) acumulado[ap] += aporteCeotAcreditadoHoy(c);
    });
  });
  return acumulado;
}

function incidenciaFondoWrapHtml(plan) {
  var total = incidenciaPlanTotal(plan);
  var nc    = plan.nc || 0;
  var na    = plan.na || 0;
  var mesesCal = Math.max(nc + 1, na);
  var apellidos = incidenciaApellidos();
  var acumulado = getAporteCeotAcumuladoPorApellido(apellidos);
  // Suma los intereses ya generados por los plazos fijos de "Inversiones"
  // (invAcumuladoProfesionalData, en index.html) — así "Acumulado"/"Falta" acá
  // reflejan el total real guardado por profesional, no solo la retención
  // cruda. Pedido de Marcelo, 11/09/2026: "que se vea reflejado en el
  // acumulado". El reparto de interés por profesional ya viene bien calculado
  // desde ese módulo (proporcional a lo que cada uno aportó al PF).
  var invData = (typeof invAcumuladoProfesionalData === "function") ? invAcumuladoProfesionalData() : { acum: {}, totInt: 0 };
  // Usos del fondo (préstamos, módulo Retención Ganancias) se descuentan del Acumulado.
  var usado = (typeof retUsadoPorApellido === "function") ? retUsadoPorApellido() : {};

  var ROJO = "#b13a2c", VERDE = "#1d6b62";
  var T = { monto:0, acum:0, inm:0, d30:0, cuota:0, ant:0, falta:0, pagado:0 };
  var pagosHechos = incidenciaPagosCargar();
  var calTot = [];           // vencimientos totales por mes (suma de los socios)
  var cob = [];              // datos por socio para la tabla de cobertura

  var filas = apellidos.map(function(ap) {
    var doc = DOCTORES.filter(function(d) { return d.apellido === ap; })[0];
    // Dos repartos distintos: el plan y los dividendos van con el % de
    // incidencia de siempre (Garmendia no participa, le da 0); los anticipos
    // van con el % propio de anticipos, donde sí entra.
    var pct    = INCIDENCIA_FONDO_PCT[ap] || 0;
    var pctAnt = incidenciaAnticipoPct(ap);
    var acum  = (acumulado[ap] || 0) + ((invData.acum[ap] || {}).interes || 0) - (usado[ap] || 0);
    var inm   = Math.round((plan.inm   || 0) * pct);
    var d30   = Math.round((plan.d30   || 0) * pct);
    var cuota = Math.round((plan.cuota || 0) * pct);
    var ant   = Math.round((plan.ant   || 0) * pctAnt);
    // El importe es la suma de los dos repartos, no un % sobre el total: con
    // dos bases distintas ya no hay un único % que aplicar.
    var monto = inm + d30 + cuota * nc + ant * na;
    // Hasta qué mes del calendario (pago a cuenta, dividendos, cuotas y
    // anticipos en el orden en que vencen) le alcanza el fondo acumulado.
    var calProf = incidenciaCalendario(inm, d30, cuota, nc, ant, na);
    // Los vencimientos que ya se pagaron (tilde en "constancia de pago") salen
    // del calendario y se restan del Acumulado: esa plata ya salió del fondo.
    // "Falta" no cambia (monto - acum) porque resta lo mismo de los dos lados;
    // lo que sí cambia es cuánto cubre el fondo y la retención mes a mes.
    calProf.forEach(function(v, i) { calTot[i] = (calTot[i] || 0) + v; });
    var pagadoProf = 0;
    calProf.forEach(function(v, i) {
      if (pagosHechos[i]) { acum -= v; pagadoProf += v; calProf[i] = 0; }
    });
    cob.push({ ap: ap, nombre: doc ? doc.nombre : ap, doc: doc, acum: acum, cal: calProf.slice(), pct: (typeof getAporteCeotPct === 'function' ? getAporteCeotPct(ap) : null) });
    var cubre = incidenciaMesesQueCubre(acum, calProf);
    var falta = monto - (acum + pagadoProf);
    T.monto += monto; T.acum += acum; T.inm += inm; T.d30 += d30; T.cuota += cuota;
    T.ant += ant; T.falta += falta; T.pagado += pagadoProf;
    var pctTxt = function(x) {
      return x ? (Math.round(x * 10000) / 100).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%' : '—';
    };
    return '<tr><td>' + (doc ? doc.nombre : ap) + '</td>'
      + '<td>' + pctTxt(pct) + '</td>'
      + '<td>' + pctTxt(pctAnt) + '</td>'
      + '<td>' + fmt(acum) + '</td>'
      + '<td>' + fmt(inm) + '</td>'
      + '<td>' + fmt(d30) + '</td>'
      + '<td>' + fmt(cuota) + '</td>'
      + '<td>' + fmt(ant) + '</td>'
      + '<td style="color:' + (falta > 0 ? ROJO : VERDE) + '">' + fmt(falta > 0 ? falta : -falta) + (falta > 0 ? '' : ' a favor') + '</td>'
      + '<td style="color:' + VERDE + '">' + (pagadoProf ? fmt(pagadoProf) : '—') + '</td>'
      + '<td>' + fmt(monto - pagadoProf) + '</td>'
      + '<td style="font-weight:700">' + fmt(monto)
      +   ' <button type="button" title="Copiar importe" onclick="copiarTexto(\'' + numParaPegar(monto) + '\', this)" style="border:none;background:rgba(32,36,31,.06);border-radius:4px;cursor:pointer;font-size:.68rem;padding:1px 4px;vertical-align:middle">📋</button>'
      + '</td>'
      + '</tr>';
  }).join("");

  window._incidenciaTexto = apellidos.map(function(ap) {
    var doc = DOCTORES.filter(function(d) { return d.apellido === ap; })[0];
    var p = INCIDENCIA_FONDO_PCT[ap] || 0, pa = incidenciaAnticipoPct(ap);
    var monto = Math.round((plan.inm || 0) * p) + Math.round((plan.d30 || 0) * p)
              + Math.round((plan.cuota || 0) * p) * nc + Math.round((plan.ant || 0) * pa) * na;
    return (doc ? doc.nombre : ap) + '\t' + numParaPegar(monto);
  }).join('\n');

  // Resumen de la sociedad: total del plan, lo pagado (vencimientos tildados),
  // lo que resta y el próximo vencimiento sin pagar.
  var pagosTil = incidenciaPagosCargar(), prox = -1;
  for (var pi = 0; pi < calTot.length; pi++) { if (!pagosTil[pi] && calTot[pi] > 0) { prox = pi; break; } }
  var kpi = function(lbl, val, sub, col) {
    return '<div class="adm-kpi" style="border-left-color:' + col + '"><div class="adm-kpi-lbl">' + lbl + '</div>'
      + '<div class="adm-kpi-val">' + val + '</div><div class="adm-kpi-sub">' + sub + '</div></div>';
  };
  var resumen = '<div class="adm-kpis" style="flex-wrap:wrap;margin-bottom:12px">'
    + kpi("Sociedad — total a pagar", fmt(T.monto), "plan + anticipos", "#1f3a2e")
    + kpi("Pagado", fmt(T.pagado), Object.keys(pagosTil).length + " vencimiento" + (Object.keys(pagosTil).length === 1 ? "" : "s") + " tildado" + (Object.keys(pagosTil).length === 1 ? "" : "s"), VERDE)
    + kpi("Resta pagar", fmt(T.monto - T.pagado), calTot.length - Object.keys(pagosTil).length + " vencimientos por delante", ROJO)
    + kpi("Próximo vencimiento", prox >= 0 ? fmt(calTot[prox]) : "—", prox >= 0 ? incidenciaMesCorto(prox) : "todo pagado", "#c9933a")
    + '</div>';

  return resumen + '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>'
    + '<th>Profesional</th><th>% plan</th><th>% anticipos</th><th>Acumulado</th>'
    + '<th>Pago a cuenta</th><th>2° pago del plan</th>'
    + '<th>Cuota (c/u)</th><th>Anticipo (c/u)</th>'
    + '<th>Falta</th><th>Pagado</th><th>Resta pagar</th><th>Importe a pagar</th>'
    + '</tr></thead><tbody>' + filas
    + '<tr class="adm-totals"><td>TOTAL</td><td>100,00%</td><td>100,00%</td>'
    +   '<td>' + fmt(T.acum) + '</td>'
    +   '<td>' + fmt(T.inm) + '</td>'
    +   '<td>' + fmt(T.d30) + '</td>'
    +   '<td>' + fmt(T.cuota) + '</td>'
    +   '<td>' + fmt(T.ant) + '</td>'
    +   '<td style="color:' + (T.falta > 0 ? ROJO : VERDE) + '">' + fmt(T.falta > 0 ? T.falta : -T.falta) + (T.falta > 0 ? '' : ' a favor') + '</td>'
    +   '<td style="color:' + VERDE + '">' + fmt(T.pagado) + '</td>'
    +   '<td>' + fmt(T.monto - T.pagado) + '</td>'
    +   '<td>' + fmt(T.monto) + '</td></tr>'
    + '</tbody></table></div>'
    + incidenciaVencimientosHtml(calTot)
    + incidenciaCoberturaHtml(cob)
    + incidenciaSobraMesHtml(cob);
}

// Lo que cada socio ya pagó de Ganancias: la suma de su parte en cada
// vencimiento tildado como "Pagado" (mismo reparto que la tabla de Reparto del
// fondo). Lo usa el TOTAL REAL de Retención Ganancias para mostrar lo que de
// verdad queda en el fondo de cada uno. Pedido de Marcelo, 08/12/2026.
function incidenciaPagadoPorApellido() {
  var plan = incidenciaPlanCargar(), pagos = incidenciaPagosCargar(), out = {};
  var nc = plan.nc || 0, na = plan.na || 0;
  incidenciaApellidos().forEach(function(ap) {
    var pct = INCIDENCIA_FONDO_PCT[ap] || 0, pctAnt = incidenciaAnticipoPct(ap);
    var cal = incidenciaCalendario(Math.round((plan.inm || 0) * pct), Math.round((plan.d30 || 0) * pct),
      Math.round((plan.cuota || 0) * pct), nc, Math.round((plan.ant || 0) * pctAnt), na);
    out[ap] = cal.reduce(function(t, v, i) { return t + (pagos[i] ? v : 0); }, 0);
  });
  return out;
}

// Constancia de pago de cada vencimiento del calendario: una tilde por mes,
// con la fecha en que se marcó. Es solo registro: no cambia ningún cálculo
// (Acumulado, Falta y retenciones siguen saliendo del fondo real). Se guarda
// en localStorage y se espeja entre PCs con syncPush/syncPull.
var INCIDENCIA_PAGOS_KEY = "ceot_incidencia_pagos";
var _incidenciaPagosPulled = false;
function incidenciaPagosCargar() {
  if (!_incidenciaPagosPulled) {
    _incidenciaPagosPulled = true;
    syncPull(INCIDENCIA_PAGOS_KEY, function() {
      if (document.getElementById("incidencia-fondo-wrap")) renderIncidenciaFondo();
      if (typeof admHomeAlertaRetRender === "function") admHomeAlertaRetRender();
    });
  }
  var o = null;
  try { o = JSON.parse(localStorage.getItem(INCIDENCIA_PAGOS_KEY) || "null"); } catch (e) { o = null; }
  return (o && typeof o === "object") ? o : {};
}
function incidenciaPagoToggle(i) {
  var pagos = incidenciaPagosCargar();
  if (pagos[i]) delete pagos[i];
  else {
    var h = new Date();
    pagos[i] = h.getFullYear() + "-" + ("0" + (h.getMonth() + 1)).slice(-2) + "-" + ("0" + h.getDate()).slice(-2);
  }
  try { localStorage.setItem(INCIDENCIA_PAGOS_KEY, JSON.stringify(pagos)); } catch (e) {}
  syncPush(INCIDENCIA_PAGOS_KEY);
  renderIncidenciaFondo();
}
// ── Cobertura mes a mes: ¿cada socio llega a pagar su parte con su retención? ─
// Para cada socio proyecta el saldo de su fondo después de pagar cada
// vencimiento: Acumulado (ya sin los meses tildados como pagados) + retención
// que se espera de aquí en adelante − vencimientos. La retención esperada es el
// % vigente por la base mensual real del socio (promedio de sus últimos 3 meses
// cerrados de Colón + OSDE + CEM). La retención de un mes paga el vencimiento
// del mes SIGUIENTE. Del mes en curso solo cuenta lo
// que todavía no se acreditó: lo acreditado ya está dentro del Acumulado.
function incidenciaBaseMensual(doc) {
  if (!doc) return 0;
  var idHoy = periodoDeFecha(new Date()), bases = [];
  APORTE_CEOT_DESDE.forEach(function(p) {
    if (p === idHoy) return;
    var c = calcularNetoLocal(p, doc);
    if (!c) return;
    var b = (c.colonBruto || 0) + (c.osde || 0) + (c.cm || 0);
    if (b > 0) bases.push(b);
  });
  bases = bases.slice(-3);
  if (!bases.length) return 0;
  return bases.reduce(function(x, y) { return x + y; }, 0) / bases.length;
}

// Retención que se espera juntar en cada mes de retención del calendario
// (índice 0 = mes 1 del calendario). Devuelve dos arrays:
//  - bases: base sobre la que se aplica el % vigente (estimación: el mes en
//    curso solo cuenta lo que falta acreditar; los futuros, el promedio).
//  - fijos: pesos ya devengados de meses cerrados cuyos cheques todavía no se
//    acreditaron (son dato real y no dependen del %).
// Los meses anteriores al actual ya están en el Acumulado, salvo esos cheques.
function incidenciaBasesFuturas(doc, base, n) {
  var hoy = new Date(), hoyIdx = hoy.getFullYear() * 12 + hoy.getMonth();
  var bases = [], fijos = [];
  for (var j = 0; j < n; j++) {
    var idx = INCIDENCIA_MES1.anio * 12 + (INCIDENCIA_MES1.mes - 1) + j;
    var b = 0, f = 0;
    if (idx < hoyIdx) {
      var pid = periodoIdDe(Math.floor(idx / 12), idx % 12);
      var cp = (pid && APORTE_CEOT_DESDE.indexOf(pid) !== -1) ? calcularNetoLocal(pid, doc) : null;
      if (cp && cp.pctAporte) f = Math.max(0, (cp.aporteCeot || 0) - aporteCeotAcreditadoHoy(cp));
    } else if (idx > hoyIdx) {
      b = base;
    } else {
      var c = calcularNetoLocal(periodoDeFecha(hoy), doc), ya = 0;
      if (c && c.pctAporte) ya = aporteCeotAcreditadoHoy(c) / c.pctAporte;
      b = Math.max(0, base - ya);
    }
    bases.push(b); fijos.push(f);
  }
  return { bases: bases, fijos: fijos };
}

function incidenciaSaldos(e, pct, bases, fijos) {
  var saldo = e.acum, out = [];
  for (var k = 0; k < e.cal.length; k++) {
    if (k > 0) saldo += pct * (bases[k - 1] || 0) + (fijos[k - 1] || 0);
    saldo -= e.cal[k];
    out.push(saldo);
  }
  return out;
}

// Menor % que deja el saldo en cero o más en todos los meses (Infinity si ni
// con todo alcanza, p.ej. un vencimiento ya vencido sin retención por delante).
function incidenciaPctNecesario(e, bases, fijos) {
  var need = -e.acum, disp = 0, p = 0;
  for (var k = 0; k < e.cal.length; k++) {
    if (k > 0) { disp += bases[k - 1] || 0; need -= fijos[k - 1] || 0; }
    need += e.cal[k];
    if (need > 0) {
      if (disp <= 0) return Infinity;
      p = Math.max(p, need / disp);
    }
  }
  return p;
}

// Sobra / falta de cada mes POR SEPARADO, en pesos (pedido de Marcelo,
// 20/11/2026, con el 15% fijo): la retención COMPLETA de un mes menos el
// vencimiento que paga, que es el del mes siguiente. No arrastra saldo: es el
// flujo del mes.
// Retención completa del mes (no "lo que falta acreditar", que es lo que usa la
// proyección de saldos, porque ahí lo acreditado ya está en el Acumulado):
//   - meses ya pasados: la real de la liquidación (c.aporteCeot);
//   - mes en curso: la real si ya supera la estimada, si no la estimada;
//   - meses futuros: % vigente × base mensual real (promedio últimos 3 cerrados).
// Antes se usaba la base "menos lo acreditado" del mes en curso y la columna
// siguiente daba un rojo falso (−2,1 M en Bruni en Dic/26).
// El primer mes del calendario lo paga la retención de agosto–octubre, que ya
// está en el Acumulado: va con "—".
function incidenciaRetMesCompleta(doc, j, pct, base) {
  var hoy = new Date(), hoyIdx = hoy.getFullYear() * 12 + hoy.getMonth();
  var idx = INCIDENCIA_MES1.anio * 12 + (INCIDENCIA_MES1.mes - 1) + j;
  var est = pct * base;
  if (idx > hoyIdx) return { v: est, est: true };
  var pid = periodoIdDe(Math.floor(idx / 12), idx % 12);
  var c = (pid && APORTE_CEOT_DESDE.indexOf(pid) !== -1) ? calcularNetoLocal(pid, doc) : null;
  var real = c ? (c.aporteCeot || 0) : 0;
  if (idx < hoyIdx) return { v: real, est: false };
  return real >= est ? { v: real, est: false } : { v: est, est: true };
}

function incidenciaSobraMesHtml(cob) {
  var ROJO = "#b13a2c", VERDE = "#1d6b62", n = cob.length ? cob[0].cal.length : 0, k;
  if (n < 2) return "";
  var pagos = incidenciaPagosCargar(), ini = 0;
  while (ini < n - 1 && pagos[ini]) ini++;
  var _h = new Date();
  var estK = (_h.getFullYear() * 12 + _h.getMonth()) - (INCIDENCIA_MES1.anio * 12 + INCIDENCIA_MES1.mes - 1) + 1;
  var cols = '';
  for (k = ini; k < n; k++) cols += '<th' + (k >= estK ? ' style="font-style:italic"' : '') + '>' + incidenciaMesCorto(k) + '</th>';
  var tot = [], totGral = 0;
  var cel = function(v, itl, neg) {
    return '<td style="' + (itl ? 'font-style:italic;' : '') + (neg ? 'font-weight:700;' : '') + 'color:' + (v >= -1 ? VERDE : ROJO) + '">'
      + (v >= -1 ? '+' + fmt(Math.max(0, v)) : '−' + fmt(-v)) + '</td>';
  };
  var filas = cob.map(function(e) {
    var base = incidenciaBaseMensual(e.doc);
    var pct = e.pct == null ? 0 : e.pct;
    var celdas = '', suma = 0;
    for (k = ini; k < n; k++) {
      if (k === 0) { celdas += '<td style="color:rgba(32,36,31,.4)" title="Lo paga la retención de agosto a octubre, que ya está en el Acumulado">—</td>'; continue; }
      var r = incidenciaRetMesCompleta(e.doc, k - 1, pct, base);
      var v = r.v - e.cal[k];
      suma += v; tot[k] = (tot[k] || 0) + v;
      celdas += cel(v, r.est);
    }
    totGral += suma;
    return '<tr><td>' + e.nombre + '</td><td>' + pctRetTxt(pct) + '</td><td>' + (base ? fmt(base) : '—') + '</td>'
      + celdas + cel(suma, false, true) + '</tr>';
  }).join("");
  var pie = '';
  for (k = ini; k < n; k++) pie += k === 0 ? '<td></td>' : cel(tot[k] || 0, k >= estK);
  return '<div class="adm-sec-title" style="margin-top:20px">Sobra / falta de cada mes — en pesos</div>'
    + '<div style="font-size:.68rem;color:rgba(32,36,31,.45);padding:0 2px 8px 2px">'
    +   'Retención completa del mes anterior (la que paga ese vencimiento) menos el vencimiento del mes, mes por mes y sin arrastrar saldo. '
    +   '"Base mensual" = Colón + OSDE + CEM, promedio de sus últimos 3 meses cerrados. Verde con "+" = sobra, rojo con "−" = ese mes falta. Meses pasados: retención real de la liquidación; en cursiva, estimada con el % vigente sobre la base mensual real (promedio de los últimos 3 meses cerrados). '
    +   'Para saber si el fondo llega a cada vencimiento (con lo ya acumulado) mirá Cobertura mes a mes.'
    + '</div>'
    + '<div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>Profesional</th><th>% vigente</th><th>Base mensual</th>' + cols + '<th>Total</th></tr></thead><tbody>'
    + filas
    + '<tr class="adm-totals"><td>TOTAL</td><td></td><td></td>' + pie + cel(totGral, false) + '</tr>'
    + '</tbody></table></div>';
}

// Cobertura: ¿el fondo de cada socio llega a cada vencimiento? (Acumulado +
// retención esperada − vencimientos). El 20/11/2026 se sacaron "Base mensual",
// "% de más", "Retención personal" y los botones de aplicar el %: con el 15%
// fijo repetían la tabla "Sobra / falta de cada mes" y el cartel del Inicio
// (que sigue teniendo el botón Aplicar). La base mensual pasó a esa tabla.
function incidenciaCoberturaHtml(cob) {
  var ROJO = "#b13a2c", VERDE = "#1d6b62", n = cob.length ? cob[0].cal.length : 0, k;
  var pagos = incidenciaPagosCargar();
  var ini = 0;
  while (ini < n - 1 && pagos[ini]) ini++;
  var cols = '';
  // Columna k (vencimiento del mes k): su saldo suma la retención de los meses
  // anteriores; desde el mes en curso en adelante esa retención es estimada.
  var _h = new Date();
  var estK = (_h.getFullYear() * 12 + _h.getMonth()) - (INCIDENCIA_MES1.anio * 12 + INCIDENCIA_MES1.mes - 1) + 1;
  for (k = ini; k < n; k++) cols += '<th' + (k >= estK ? ' style="font-style:italic"' : '') + '>' + incidenciaMesCorto(k) + (k >= estK ? ' <span style="font-weight:400">est.</span>' : '') + '</th>';
  var filas = cob.map(function(e) {
    var base = incidenciaBaseMensual(e.doc);
    var bf = incidenciaBasesFuturas(e.doc, base, n - 1), bases = bf.bases, fijos = bf.fijos;
    var pct = e.pct == null ? 0 : e.pct;
    var saldos = incidenciaSaldos(e, pct, bases, fijos);
    var nec = incidenciaPctNecesario(e, bases, fijos);
    var necOk = isFinite(nec);
    var necRed = necOk ? Math.ceil(nec * 10000 - 1e-9) / 10000 : nec;   // hacia arriba, a 0,01%
    var llega = saldos.every(function(x) { return x >= -1; });
    var celdas = '';
    for (k = ini; k < n; k++) {
      var v = saldos[k];
      celdas += '<td style="' + (k >= estK ? 'font-style:italic;' : '') + 'color:' + (v >= -1 ? VERDE : ROJO) + '">' + (v >= -1 ? fmt(Math.max(0, v)) : '−' + fmt(-v)) + '</td>';
    }
    var estado = llega
      ? '<span style="color:' + VERDE + ';font-weight:700">Cubre</span>'
      : '<span style="color:' + ROJO + ';font-weight:700"' + (necOk ? '' : ' title="Hay un vencimiento sin retención por delante que lo cubra"') + '>No alcanza</span>';
    return '<tr><td>' + e.nombre + '</td>'
      + '<td>' + pctRetTxt(pct) + '</td>'
      + '<td style="color:' + (llega ? VERDE : ROJO) + ';font-weight:700">' + (necOk ? pctRetTxt(necRed) : '—') + '</td>'
      + celdas
      + '<td>' + estado + '</td></tr>';
  }).join("");
  return '<div class="adm-sec-title" style="margin-top:20px">Cobertura mes a mes — ¿cada socio llega a pagar su parte?</div>'
    + '<div style="font-size:.68rem;color:rgba(32,36,31,.45);padding:0 2px 8px 2px">'
    +   'Saldo del fondo de cada socio después de pagar el vencimiento de cada mes: Acumulado + retención esperada − vencimientos. '
    +   'La retención esperada es su % vigente sobre su base mensual real (la de la tabla de abajo). Rojo = ese mes no llega. '
    +   'Los meses "est." (cursiva) son estimados y se reemplazan por datos reales a medida que se cargan las liquidaciones. '
    +   '"% necesario" es el menor % que deja todos los meses en verde (para aplicarlo, usá el botón del cartel del Inicio o los % de arriba).'
    + '</div>'
    + '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>'
    +   '<th>Profesional</th><th>% vigente</th><th>% necesario</th>' + cols + '<th>Estado</th>'
    + '</tr></thead><tbody>' + filas
    + '</tbody></table></div>';
}

function incidenciaVencimientosHtml(calTot) {
  var pagos = incidenciaPagosCargar();
  var VERDE = "#1d6b62";
  var filas = calTot.map(function(v, i) {
    var f = pagos[i];
    var fTxt = f ? f.slice(8, 10) + "/" + f.slice(5, 7) + "/" + f.slice(0, 4) : "";
    return '<tr' + (f ? ' style="background:rgba(29,107,98,.07)"' : '') + '>'
      + '<td style="text-align:center"><input type="checkbox" ' + (f ? 'checked ' : '')
      +   'onchange="incidenciaPagoToggle(' + i + ')" title="Marcar como pagado"></td>'
      + '<td>' + incidenciaMesCorto(i) + '</td>'
      + '<td>' + fmt(v) + '</td>'
      + '<td style="color:' + VERDE + ';font-weight:700">' + (f ? 'Pagado el ' + fTxt : '') + '</td></tr>';
  }).join("");
  return '<div class="adm-sec-title" style="margin-top:20px">Vencimientos — constancia de pago</div>'
    + '<div style="font-size:.68rem;color:rgba(32,36,31,.45);padding:0 2px 8px 2px">'
    +   'Tildá cada mes cuando lo pagues; queda la fecha del día. Al tildar un mes, su vencimiento sale del calendario y se descuenta del Acumulado (esa plata ya salió del fondo): "Falta" no cambia, pero sí lo que cubre el fondo y la retención mes a mes.'
    + '</div>'
    + '<div class="adm-table-wrap"><table class="adm-table"><thead><tr>'
    +   '<th>Pagado</th><th>Mes</th><th>Vence (total)</th><th>Constancia</th>'
    + '</tr></thead><tbody>' + filas + '</tbody></table></div>';
}


function incidenciaPlanLeerInput(id) {
  var el = document.getElementById(id);
  var raw = el ? String(el.value).trim() : "";
  if (!raw) return 0;
  return parseFloat(raw.replace(/\./g, "").replace(",", ".")) || 0;
}

function incidenciaFondoRecalcular() {
  var plan0 = incidenciaPlanCargar();
  var plan = {
    inm:   incidenciaPlanLeerInput("incidencia-plan-inm"),
    d30:   incidenciaPlanLeerInput("incidencia-plan-d30"),
    cuota: incidenciaPlanLeerInput("incidencia-plan-cuota"),
    nc:    Math.max(0, Math.round(incidenciaPlanLeerInput("incidencia-plan-nc"))),
    ant:   incidenciaPlanLeerInput("incidencia-plan-ant"),
    na:    Math.max(0, Math.round(incidenciaPlanLeerInput("incidencia-plan-na"))),
    meses: plan0.meses,          // ya no se edita; se conserva por compatibilidad
    v:     INCIDENCIA_PLAN_V
  };
  var wrap = document.getElementById("incidencia-fondo-wrap");
  if (wrap) wrap.innerHTML = incidenciaFondoWrapHtml(plan);
  var totEl = document.getElementById("incidencia-plan-total");
  if (totEl) totEl.textContent = fmt(incidenciaPlanTotal(plan));
  incidenciaPlanGuardar(plan);
}

function renderIncidenciaFondo() {
  var plan = incidenciaPlanCargar();
  var wrap = document.getElementById("incidencia-fondo-wrap");
  if (wrap) wrap.innerHTML = incidenciaFondoWrapHtml(plan);
  var totEl = document.getElementById("incidencia-plan-total");
  if (totEl) totEl.textContent = fmt(incidenciaPlanTotal(plan));
}

function incidenciaPlanCampoHtml(id, label, valor, ancho) {
  return '<div><label for="' + id + '" style="font-size:.68rem;color:rgba(32,36,31,.5);display:block;margin-bottom:3px">' + label + '</label>'
    + '<input type="text" id="' + id + '" value="' + (valor ? String(valor).replace(".", ",") : "") + '" oninput="incidenciaFondoRecalcular()" '
    + 'style="width:' + ancho + ';padding:7px 8px;border:1px solid rgba(32,36,31,.2);border-radius:6px;font-family:inherit;font-size:.85rem;text-align:right"></div>';
}

function incidenciaFondoHtml() {
  var plan = incidenciaPlanCargar();
  return '<div class="adm-sec-title" style="margin-top:20px">Reparto del fondo — Impuesto a las Ganancias y Dividendos</div>'
    + '<div style="font-size:.68rem;color:rgba(32,36,31,.45);padding:0 2px 8px 2px">'
    +   'Son dos repartos distintos: el plan se divide entre los 10 socios con el % de incidencia de siempre, y los 9 anticipos de Ganancias 2027 entre 11, porque la Dra. Garmendia entra solo en esos (su alta es de agosto 2026 y el plan es de ejercicio anterior). El importe de cada uno es la suma de lo que le toca de cada reparto. '
    +   '"Acumulado" incluye los intereses ya generados por los plazos fijos de Inversiones y descuenta los usos del fondo (préstamos, en Retención Ganancias). '
    +   'El "2° pago del plan" son los $ 41.223.946,47 del VEP (antes figuraban como $ 44.917.035 "dividendos", el estimado): es el segundo tramo del plan, no un pago aparte, y va junto con el pago a cuenta. '
    +   'Los anticipos de Ganancias 2027 no son impuesto nuevo: son deducibles como pagos a cuenta del impuesto que se determine en 2027, pero hay que ponerlos igual, así que entran al total.'
    + '</div>'
    + '<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin-bottom:12px">'
    +   incidenciaPlanCampoHtml("incidencia-plan-inm",   "Pago a cuenta",       plan.inm,   "150px")
    +   incidenciaPlanCampoHtml("incidencia-plan-d30",   "2° pago del plan",    plan.d30,   "150px")
    +   incidenciaPlanCampoHtml("incidencia-plan-cuota", "Valor de cuota",      plan.cuota, "150px")
    +   incidenciaPlanCampoHtml("incidencia-plan-nc",    "Cant. de cuotas",     plan.nc,    "90px")
    +   incidenciaPlanCampoHtml("incidencia-plan-ant",   "Valor de anticipo",   plan.ant,   "150px")
    +   incidenciaPlanCampoHtml("incidencia-plan-na",    "Cant. de anticipos",  plan.na,    "90px")
    +   '<div style="padding-bottom:7px"><span style="font-size:.68rem;color:rgba(32,36,31,.5);display:block;margin-bottom:3px">Total a repartir</span>'
    +     '<span id="incidencia-plan-total" style="font-size:1.05rem;font-weight:800;color:#1f3a2e">' + fmt(incidenciaPlanTotal(plan)) + '</span></div>'
    + '</div>'
    + '<div id="incidencia-fondo-wrap">' + incidenciaFondoWrapHtml(plan) + '</div>';
}

