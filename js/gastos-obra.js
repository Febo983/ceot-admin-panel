// ═══════════════════════════════════════════════════════════════════
// gastos-obra.js — extraído de index.html.
// Proveedores de obra (OBRA_AGENDA_SEED, lo usa Gastos Casa) + Facturas CEM
// + Licencias y asistencias. Solo definiciones.
// "Gastos y Pagos" se mudó a js/gastos-pagos.js (21/12/2026).
// ═══════════════════════════════════════════════════════════════════

// ══════ PAGOS DE OBRA ═══════════════════════════════════════
// Armador de lote para transferencias a proveedores de la obra de los
// consultorios nuevos. 3 partes: cola de la semana (lo que se paga el jueves),
// agenda de proveedores (nombre/rubro/Alias-o-CBU/CUIT, editable) e historial
// de lo ya pagado. Exporta un CSV genérico (Proveedor,Alias/CBU,CUIT,Importe,
// Concepto) para cargar a mano en BBVA. Todo en localStorage + syncPush/
// syncPull (claves ceot_obra_agenda / ceot_obra_cola / ceot_obra_hist), sin
// backend nuevo. La agenda se siembra la primera vez con los proveedores
// sacados del histórico de la obra "Casa 14 de julio 2067".

// El módulo "Pagos de obra" (pantalla + cola/agenda editable propia) se sacó
// del panel el 04/09/2026 — Marcelo confirmó que ya no lo usa. Se dejó ESTA
// constante (OBRA_AGENDA_SEED) porque "Gastos Casa" (js/gastos-casa.js) la
// lee directo como base de la lista de proveedores — no borrar sin revisar
// esa dependencia primero. El resto del módulo viejo (obraLeer/obraAgenda/
// obraSeedMerge/renderObraPagos y toda la cola de pagos con su propia
// agenda editable en ceot_obra_agenda/ceot_obra_cola/ceot_obra_hist) se
// borró — no queda ninguna función que lea/escriba esas 3 claves.
var OBRA_AGENDA_SEED = /*__SEED__*/[
  {n:"Alejandro Ruben silva",r:"Mano de obra / albañilería",a:"ARPA.TANQUE.MAMA",d:"0150524501000132432556",c:"20-24371550-5"},
  {n:"MARCH CERAM SA",r:"Cerámicos / pegamento",a:"CERAMICO.PEGAMENTO",d:"0170090920000042939571",c:"30-71449662-6"},
  {n:"Bertello Luis (1 contenedor)",r:"Volquetes / contenedores",a:"aforo.aleta.edad",d:"aforo.aleta.edad",c:""},
  {n:"zingueria Toletum srl",r:"Zinguería",a:"0140466501619005138383",d:"0140466501619005138383",c:"30-71617563-0"},
  {n:"Materiales aire acondicionado",r:"Aire acondicionado",a:"jony.aire",d:"0000003100084945618270",c:"23-23776118-9"},
  {n:"Honorarios Plomeria",r:"Plomería (mano de obra)",a:"Sur.idea.bozal",d:"0170090940000049793817",c:"23-35233273-9"},
  {n:"Techista: HECTOR MARCELO,FRIAS",r:"Techista",a:"0140323503420072541219",d:"0140323503420072541219",c:"20-17593486-4"},
  {n:"Electricista",r:"Electricidad",a:"SICMAGALICIA",d:"0070078820000016183982",c:"30-70974779-3"},
  {n:"GM SANITARIOS SRL GM SANITARIOS",r:"Sanitarios / grifería / gas",a:"CC $ 0235-004712/8",d:"0170235620000000471286",c:"30-69261774-2"},
  {n:"Electricista",r:"Electricidad",a:"alejandro.1364",d:"0000003100053122363908",c:""},
  {n:"Pablo Daniel Gomez",r:"Durlock / placas",a:"0000003100024631570262",d:"Daniel.gomez.l.d",c:"20-33188990-4"},
  {n:"Marcos Cristobal Asensio (yesero)",r:"Yesería",a:"0000003100064311104471",d:"0000003100064311104471",c:""},
  {n:"Julio Diaz",r:"Fletes",a:"sprinter99",d:"sprinter99",c:"20-13267855-4"},
  {n:"TERMO ATLANTICA S A",r:"Sanitarios / grifería / gas",a:"0070166820000001810451",d:"0070166820000001810451",c:""},
  {n:"Aberturas ANAYA (20%)",r:"Aberturas",a:"0150865702000100676406",d:"0150865702000100676406",c:""},
  {n:"GM Sanitarios Srl",r:"Sanitarios / grifería / gas",a:"0170235620000000471286",d:"0170235620000000471286",c:"30-69261774-2"},
  {n:"Mano de obra Plomeria",r:"Plomería (mano de obra)",a:"lucas.273.ajeno.mp",d:"0170090940000049793817",c:"23-35233273-9"},
  {n:"Héctor Marcelo frías",r:"Techista",a:"Bolsa.china.blonda",d:"0140323503420072541219",c:"20-17593486-4"},
  {n:"materiales tech sider group",r:"Herrería / hierros / acero",a:"0070122420000005950717",d:"0070122420000005950717",c:""},
  {n:"cableado constitución 4901",r:"Cableado Constitución 4901",a:"CC $ 0094-351474/7",d:"CC $ 0094-351474/7",c:""},
  {n:"Hierros FAULE",r:"Herrería / hierros / acero",a:"Cobre.Banana.Grano",d:"0140401601618905093303",c:"30-70971605-7"},
  {n:"Constitucion 4901",r:"Cableado Constitución 4901",a:"30718517733",d:"30718517733",c:""},
  {n:"Alejandro Ruben Silva",r:"Mano de obra / albañilería",a:"0150524501000132432556",d:"0150524501000132432556",c:""},
  {n:"SERVISTEEL MAR DEL PLATA SRL",r:"Herrería / hierros / acero",a:"0720459720000000044604",d:"0720459720000000044604",c:""},
  {n:"SILVA FRANCO EXEQUIEL",r:"Mano de obra / albañilería",a:"0720459788000035986786",d:"0720459788000035986786",c:"20-38831970-5"},
  {n:"Plomeria honorarios",r:"Plomería (mano de obra)",a:"Jmg.flia",d:"Jmg.flia",c:"23-28454510-9"},
  {n:"Honorarios Herrero",r:"Herrería / hierros / acero",a:"walter.annese75",d:"0000003100049304533753",c:""},
  {n:"Instalacion Alarma",r:"Alarma",a:"2850684130094215735601",d:"2850684130094215735601",c:""},
  {n:"PLASTIGAS",r:"Sanitarios / grifería / gas",a:"0140401601618900587649",d:"0140401601618900587649",c:""},
  {n:"Lopez lucas (Jardineria)",r:"Jardinería",a:"Jardineria.sosa17",d:"Jardineria.sosa17",c:""},
  {n:"Durlero",r:"Durlock / placas",a:"daniel.gomez.id",d:"Daniel.gomez.l.d",c:"20-33188990-4"},
  {n:"Marcos Cristobal Asensio (yesos)",r:"Yesería",a:"marcos.yeso.mp",d:"0000003100064311104471",c:""},
  {n:"Honorarios Ingeniero",r:"Honorarios ingeniero",a:"pedropronzati.mp",d:"pedropronzati.mp",c:"20-17029892-7"},
  {n:"MARCOS DANIEL,AGUIRRE (membrana)",r:"Membrana / impermeabilización",a:"0140442903610552049689",d:"MEMBRANASMARDELPLATA",c:"20-22902403-6"},
  {n:"Pérez Rivera maderas",r:"Maderas",a:"0070084920000030433140",d:"0070084920000030433140",c:""},
  {n:"Nuevo Frio (repuestos)",r:"Sanitarios / grifería / gas",a:"CC $ 090-412829/3",d:"CC $ 090-412829/3",c:""},
  {n:"Federico Javier López",r:"Mano de obra",a:"EstiLop",d:"EstiLop",c:"20-31299437-3"},
  {n:"ASERRADERO JESKE SRL",r:"Maderas",a:"0720212620000000481140",d:"0720212620000000481140",c:""},
  {n:"GH construcciones",r:"Herrería / hierros / acero",a:"0720067020000001013522",d:"0720067020000001013522",c:""},
  {n:"Silva Franco",r:"Mano de obra / albañilería",a:"20388319705",d:"0720459788000035986786",c:"20-38831970-5"},
  {n:"Raptor Monocomando Bañera C/T CROMO HIDROMET",r:"Sanitarios / grifería / gas",a:"0110350020035000580450",d:"0110350020035000580450",c:""},
  {n:"Maria Eugenia Matos (arquitecta)",r:"Honorarios arquitecta",a:"",d:"0720722088000036031072",c:"27-35410043-1"},
  {n:"Pintor",r:"Pintura",a:"Marcelo.parrado.04",d:"Marcelo.parrado.04",c:""},
  {n:"Albañil Franco Silva",r:"Mano de obra / albañilería",a:"construcciones.obras",d:"construcciones.obras",c:""}
];

// ══════ FACTURAS (solo CEM) ═══════════════════════════════════
// Pedido de Marcelo, 08/12/2026: las de Clínica Colón ya llegan solas al
// Buzón (sección Liquidación Clínica, "Factura al profesional"), así que acá
// quedan solo las de CEM, que él emite a mano en ARCA. La lista vieja
// (FACTURAS_DATA.cem, del Apps Script) se sigue mostrando; las nuevas se
// agregan acá con mes + link al PDF (Drive, etc.) y se sincronizan entre PCs.
var FAC_CEM_K = "ceot_facturas_cem";
var FAC_MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
var FAC_EN = { january:0, february:1, march:2, april:3, may:4, june:5, july:6, august:7, september:8, october:9, november:10, december:11 };
function facCemCargar() { try { return JSON.parse(localStorage.getItem(FAC_CEM_K) || "[]") || []; } catch (e) { return []; } }
function facCemGuardarLista(l) {
  try { localStorage.setItem(FAC_CEM_K, JSON.stringify(l)); } catch (e) {}
  if (typeof syncPush === "function") syncPush(FAC_CEM_K);
}
function facEsc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
// "June 2026" (lo que manda el Apps Script) → "2026-06"
function facPerViejo(txt) {
  var m = String(txt || "").trim().toLowerCase().match(/^([a-z]+)\s+(\d{4})$/);
  if (!m || FAC_EN[m[1]] == null) return "";
  return m[2] + "-" + ("0" + (FAC_EN[m[1]] + 1)).slice(-2);
}
function facPerLbl(per) { var p = String(per).split("-"); return p.length === 2 ? FAC_MESES[+p[1] - 1].charAt(0).toUpperCase() + FAC_MESES[+p[1] - 1].slice(1) + " " + p[0] : per; }
function facCemAgregar() {
  var per = (document.getElementById("facCemMes") || {}).value || "";
  var link = ((document.getElementById("facCemLink") || {}).value || "").trim();
  if (!/^\d{4}-\d{2}$/.test(per)) { alert("Elegí el mes de la factura."); return; }
  if (!/^https?:\/\//i.test(link)) { alert("Pegá el link al PDF (tiene que empezar con https://)."); return; }
  var l = facCemCargar().filter(function (f) { return f.per !== per; });
  l.push({ per: per, link: link, t: new Date().toISOString() });
  facCemGuardarLista(l);
  renderFacturas();
}
function facCemBorrar(per) {
  if (!confirm("¿Borrar la factura CEM de " + facPerLbl(per) + "? (solo el link, el PDF no se toca)")) return;
  facCemGuardarLista(facCemCargar().filter(function (f) { return f.per !== per; }));
  renderFacturas();
}

var _facPulled = false;
function renderFacturas() {
  cerrarAdmSidenav();
  admDesactivarSidebar();
  PERIODOS_TODOS.forEach(function(p) {
    var t = document.getElementById("adm-tab-" + p);
    if (t) t.className = "adm-tab";
  });
  var sf = document.getElementById("adm-sidenav-facturas");
  if (sf) sf.className = "adm-sidenav-btn active";
  if (!_facPulled && typeof syncPull === "function") {
    _facPulled = true;
    syncPull(FAC_CEM_K, function () { if (sf && sf.classList.contains("active")) renderFacturas(); });
  }

  // Unión: lo nuevo (cargado acá) manda sobre lo viejo del Apps Script si es el mismo mes.
  var porPer = {};
  (FACTURAS_DATA.cem || []).forEach(function (f) {
    var per = facPerViejo(f.periodo); if (!per) return;
    porPer[per] = { per: per, link: f.link, viejo: true };
  });
  facCemCargar().forEach(function (f) { porPer[f.per] = { per: f.per, link: f.link, viejo: false }; });
  var lista = Object.keys(porPer).sort().reverse().map(function (k) { return porPer[k]; });

  var hoy = new Date(), ant = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
  var perDef = ant.getFullYear() + "-" + ("0" + (ant.getMonth() + 1)).slice(-2);
  var inp = "padding:6px 9px;border:1px solid rgba(32,36,31,.2);border-radius:7px;font-size:.8rem;font-family:inherit;background:var(--iv1);color:var(--ink)";

  var h = '<div class="adm-sec-title">🏨 Facturas CEM</div>'
    + '<div style="font-size:.74rem;color:rgba(32,36,31,.55);margin:4px 0 12px">Las que CEOT le emite a CEM en ARCA. Cuánto facturar lo muestra el portal del Centro Médico: Facturación → Facturas Pendientes Honorarios. Las de Clínica Colón están en el Buzón (Liquidación Clínica).</div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px">'
    +   '<input type="month" id="facCemMes" value="' + perDef + '" style="' + inp + '">'
    +   '<input type="url" id="facCemLink" placeholder="Link al PDF (Drive, etc.)" style="' + inp + ';flex:1;min-width:220px">'
    +   '<button onclick="facCemAgregar()" style="padding:6px 14px;border:1px solid #1f3a2e;background:#1f3a2e;color:#fff;border-radius:7px;font-size:.78rem;font-weight:700;cursor:pointer;font-family:inherit">Guardar</button>'
    + '</div>';
  if (!lista.length) h += '<div style="padding:10px;color:rgba(32,36,31,.4);font-size:0.82rem">Sin facturas cargadas.</div>';
  else {
    h += '<div style="display:flex;flex-direction:column;gap:6px">';
    lista.forEach(function (f) {
      h += '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;background:var(--iv1);border-left:3px solid var(--iv3)">'
        + '<span style="font-size:0.88rem;font-weight:600;color:var(--ink)">' + facPerLbl(f.per) + '</span>'
        + '<span style="display:flex;gap:6px;align-items:center">'
        +   (/^https?:\/\//i.test(f.link || "") ? '<a href="' + facEsc(f.link) + '" target="_blank" rel="noopener" style="font-size:0.75rem;padding:3px 10px;background:rgba(32,36,31,.08);border:1px solid rgba(32,36,31,.15);text-decoration:none;color:var(--ink)">📄 Ver PDF</a>' : '<span style="font-size:0.75rem;color:#d1d5db">Sin PDF</span>')
        +   (f.viejo ? '' : '<button onclick="facCemBorrar(\'' + f.per + '\')" title="Borrar" style="font-size:.72rem;padding:3px 8px;border:1px solid rgba(177,58,44,.35);background:transparent;color:#b13a2c;border-radius:6px;cursor:pointer">✕</button>')
        + '</span></div>';
    });
    h += '</div>';
  }
  document.getElementById("adm-content").innerHTML = h;
}

// ══════ LICENCIAS Y ASISTENCIAS ════════════════════════════════
// Fuente: planilla "2026 Horarios secretarias" vía Apps Script ya deployado
// (licencias-secretarias.gs) — clasifica licencias por color de celda.
var LIC_ENDPOINT = 'https://script.google.com/macros/s/AKfycbwAt8sO7iFOQPUL63rahqErTG1unGLJOqtGq9WmWMvjcZN991arZrak8JR7GoU2mRg0Gw/exec';
var LIC_TYPE_STYLE = {
  feriado:    { bg:'rgba(177,58,44,.10)',  fill:'rgba(177,58,44,.16)',  fg:'#b13a2c', lbl:'Feriado' },
  licencia:   { bg:'rgba(146,97,15,.10)',  fill:'rgba(146,97,15,.16)',  fg:'#92610f', lbl:'Licencia' },
  vacaciones: { bg:'rgba(22,163,74,.10)',  fill:'rgba(22,163,74,.16)',  fg:'#16a34a', lbl:'Vacaciones' },
  cumple:     { bg:'rgba(109,40,217,.10)', fill:'rgba(109,40,217,.16)', fg:'#6d28d9', lbl:'Cumpleaños' },
  mudanza:    { bg:'rgba(29,78,216,.10)',  fill:'rgba(29,78,216,.16)',  fg:'#1d4ed8', lbl:'Mudanza' }
};
var licEventsByDate = null;
var licMes  = new Date().getMonth();
var licAnio = new Date().getFullYear();

function licPad(n) { return String(n).padStart(2, '0'); }
function licISO(y, m, d) { return y + '-' + licPad(m + 1) + '-' + licPad(d); }

function licCargarDatos(forceRefresh, cb) {
  if (licEventsByDate && !forceRefresh) { cb(); return; }
  var body = document.getElementById('licBody');
  var cbName = '_licJsonp' + Date.now();
  var done = false;

  function limpiar() {
    clearTimeout(timeout);
    delete window[cbName];
    var s = document.getElementById('_licJsonpScript');
    if (s) s.remove();
  }
  function mostrarError(msg) {
    if (body) body.innerHTML = '<div style="padding:24px;text-align:center;color:#b13a2c;font-size:.85rem">' + msg +
      '<br><button onclick="licCargarDatos(true, renderLicenciasBody)" style="margin-top:10px;padding:6px 14px;border:1px solid #1f3a2e;border-radius:7px;background:#fff;cursor:pointer;font-family:inherit">Reintentar</button></div>';
  }

  var timeout = setTimeout(function() {
    if (done) return; done = true;
    limpiar();
    mostrarError('Tiempo de espera agotado — la primera consulta del día puede tardar ~20 segundos. Reintentá.');
  }, 30000);

  window[cbName] = function(data) {
    if (done) return; done = true;
    limpiar();
    if (data.status !== 'ok') { mostrarError(data.message || 'Error al cargar los datos.'); return; }
    licEventsByDate = {};
    (data.events || []).forEach(function(ev) {
      (licEventsByDate[ev.date] = licEventsByDate[ev.date] || []).push(ev);
    });
    cb();
  };

  var script = document.createElement('script');
  script.id = '_licJsonpScript';
  script.onerror = function() {
    if (done) return; done = true;
    limpiar();
    mostrarError('No se pudo conectar con el servidor.');
  };
  script.src = LIC_ENDPOINT + '?callback=' + cbName + (forceRefresh ? '&refresh=1' : '');
  document.head.appendChild(script);
}

function licCambiarMes(delta) {
  licMes += delta;
  if (licMes < 0) { licMes = 11; licAnio--; }
  if (licMes > 11) { licMes = 0; licAnio++; }
  renderLicenciasBody();
}

function renderLicenciasBody() {
  var MESES_LARGO = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  var DIAS = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
  var hoy = new Date();
  var hoyISO = licISO(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());

  var firstDow = new Date(licAnio, licMes, 1).getDay();
  var offset = (firstDow + 6) % 7;
  var dim = new Date(licAnio, licMes + 1, 0).getDate();

  var legend = Object.keys(LIC_TYPE_STYLE).map(function(t) {
    var s = LIC_TYPE_STYLE[t];
    return '<span style="display:inline-flex;align-items:center;gap:5px;padding:3px 10px;border-radius:99px;font-size:.68rem;font-weight:600;background:' +
      s.bg + ';color:' + s.fg + '"><span style="width:7px;height:7px;border-radius:50%;background:' + s.fg + '"></span>' + s.lbl + '</span>';
  }).join(' ');

  var grid = DIAS.map(function(d, i) {
    return '<div style="padding:6px 2px;text-align:center;font-size:.65rem;font-weight:700;color:var(--co-ink-dim,#6b6a5a);background:var(--co-accent-soft,#eef2ea);' +
      (i >= 5 ? 'opacity:.6' : '') + '">' + d + '</div>';
  }).join('');

  for (var i = 0; i < offset; i++) grid += '<div style="background:rgba(32,36,31,.02)"></div>';

  for (var d = 1; d <= dim; d++) {
    var iso = licISO(licAnio, licMes, d);
    var isToday = iso === hoyISO;
    var leaves = (licEventsByDate && licEventsByDate[iso]) || [];

    // Agrupa por tipo — un día puede tener gente de tipos distintos (ej.
    // alguien de licencia y alguien de mudanza el mismo día). Cada tipo
    // presente pinta una banda propia dentro de la celda, así el color
    // sigue significando lo mismo aunque el día sea mixto.
    var porTipo = {};
    var ordenTipos = [];
    leaves.forEach(function(l) {
      if (!porTipo[l.type]) { porTipo[l.type] = []; ordenTipos.push(l.type); }
      porTipo[l.type].push(String(l.employee || l.initials || '').trim());
    });

    var bandas = ordenTipos.map(function(t) {
      var s = LIC_TYPE_STYLE[t] || { fill: 'rgba(107,106,90,.14)', fg: '#6b6a5a' };
      var lista = porTipo[t];
      // Un feriado (u otro tipo que aplique a mucha gente el mismo día) no
      // necesita repetir cada nombre — alcanza con ver algunos y cuántos más,
      // si no la celda se estira sin aportar nada nuevo a simple vista.
      var mostrar = lista.length > 3 ? lista.slice(0, 2) : lista;
      var nombres = mostrar.map(function(n) {
        return '<div style="line-height:1.3;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + n + '</div>';
      }).join('');
      if (lista.length > 3) {
        nombres += '<div style="line-height:1.3;opacity:.75">+' + (lista.length - 2) + ' más</div>';
      }
      return '<div style="flex:1;min-height:0;background:' + s.fill + ';color:' + s.fg +
        ';padding:3px 6px;font-size:.68rem;font-weight:600" title="' + lista.join(', ').replace(/"/g, '') + '">' + nombres + '</div>';
    }).join('');

    grid += '<div style="min-height:76px;display:flex;flex-direction:column;background:var(--co-card,#fbf8f0);' +
        (isToday ? 'outline:2px solid #1f3a2e;outline-offset:-2px;' : '') + '">'
      + '<div style="font-size:.68rem;font-weight:600;color:' + (isToday ? '#1f3a2e' : 'var(--co-ink-dim,#6b6a5a)') + ';padding:5px 6px 3px">' + d + '</div>'
      + '<div style="flex:1;display:flex;flex-direction:column;gap:1px">' + bandas + '</div>'
      + '</div>';
  }

  var html = '<div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:10px">'
    + '<div style="display:flex;align-items:center;gap:8px">'
    +   '<button onclick="licCambiarMes(-1)" style="width:30px;height:30px;border-radius:7px;border:1px solid var(--co-line,#d9d0b8);background:var(--co-card,#fbf8f0);cursor:pointer;font-size:1rem">‹</button>'
    +   '<span style="font-weight:700;min-width:150px;text-align:center">' + MESES_LARGO[licMes] + ' ' + licAnio + '</span>'
    +   '<button onclick="licCambiarMes(1)" style="width:30px;height:30px;border-radius:7px;border:1px solid var(--co-line,#d9d0b8);background:var(--co-card,#fbf8f0);cursor:pointer;font-size:1rem">›</button>'
    + '</div>'
    + '<button onclick="licCargarDatos(true, renderLicenciasBody)" style="font-size:.72rem;padding:5px 12px;border-radius:7px;border:1px solid var(--co-line,#d9d0b8);background:var(--co-card,#fbf8f0);cursor:pointer">⟳ Actualizar</button>'
    + '</div>'
    + '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px">' + legend + '</div>'
    + '<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:1px;background:var(--co-line,#d9d0b8);border:1px solid var(--co-line,#d9d0b8);border-radius:10px;overflow:hidden">' + grid + '</div>';

  document.getElementById('licBody').innerHTML = html;
}

function renderLicencias() {
  cerrarAdmSidenav();
  admDesactivarSidebar();
  admSubtabs("licencias", "licencias");
  PERIODOS_TODOS.forEach(function(p) {
    var t = document.getElementById("adm-tab-" + p);
    if (t) t.className = "adm-tab";
  });
  var sl = document.getElementById("adm-sidenav-licencias");
  if (sl) sl.className = "adm-sidenav-btn active";

  document.getElementById("adm-content").innerHTML =
    '<div class="adm-sec-title">Licencias y ausencias del personal</div>' +
    '<div id="licBody" style="padding:8px 0"><div style="padding:30px;text-align:center;color:var(--co-ink-dim,#6b6a5a);font-size:.85rem">Cargando…</div></div>';

  licCargarDatos(false, renderLicenciasBody);
}

