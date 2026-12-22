// ══════ HORARIOS DE CONSULTORIOS (22/12/2026) ══════════════════════
// Pedido de Marcelo: "un diagrama días, consultorios, profesionales, horario,
// más sencillo de leer y con los colores de Boceto". Grilla semanal: una
// tarjeta por día (lunes a viernes) y, adentro, las dos sedes (14 de julio y
// Consul 11) con los profesionales ordenados por hora de entrada. Tocar un
// nombre marca en amarillo todos sus turnos de la semana.
// Los horarios salen de la planilla de HORARIOS que pasó Marcelo el
// 22/12/2026; para cambiarlos se edita HC_HORARIOS acá abajo
// (día L/M/X/J/V, "desde-hasta", sede J = 14 de julio, C = Consul 11).
var HC_HORARIOS = [
  "BRUNI|L 8-13 J;X 8-12 J;V 8-13 C",
  "CORELICH|L 13:30-17:30 C;M 9-13 J;X 8:30-12:30 C;V 8:30-12:30 J",
  "DEGANUTTI|L 8-13 J;X 9-15 J;J 8-11 C;V 8-14 C",
  "FISSER|L 14:30-18:30 C;M 12-15 J;X 9-12 C;J 12-15 J",
  "GUILERA|M 8-12 C;X 14:30-19 C;J 8-11:40 J;V 12:30-15:30 J",
  "LABAYEN|L 11-15 J;M 9-12 C;X 8-12 J;V 8-12 C",
  "MAZZOLA|L 8-13 C;M 13-15:30 J;X 13:30-18:15 C;V 12-15:30 J",
  "TRIVELLINI|L 8-12 C;M 12-15 C;X 12-15:30 J;V 8-12 J",
  "DE LA COLINA|L 11-15 J;X 8-12 J;V 8:15-12 J",
  "SOULÉ|L 15:30-19 C;M 13:30-17 C;X 12-15:30 J;J 13:30-17 C;V 17-19 C",
  "PERLASCO|L 9-12 C;M 9-12 J;X 15-19 C;J 9-12 J",
  "LEON|L 8-12 J;M 16:30-19:30 C;J 8-12 C;V 14-17 C",
  "GARMENDIA|L 8-12 J;M 8-14 J;X 13:30-15 C;J 8-13 C"
];
var HC_DIAS = { L: "Lunes", M: "Martes", X: "Miércoles", J: "Jueves", V: "Viernes" };
var HC_SEDES = { J: "14 de julio", C: "Consul 11" };
var HC_SEL_KEY = "ceot_horarios_sel";
// Editable desde la pantalla (botón "Editar"): lo cargado se guarda en
// localStorage "ceot_horarios_consultorios" = {act, turnos:[{n,d,a,b,s}]} y se
// comparte entre PCs con syncPush/syncPull, como el resto del panel. Si nunca
// se editó, se usa HC_HORARIOS.
var HC_KEY = "ceot_horarios_consultorios";
var _hcPushT = 0, _hcPulled = false, _hcEditando = false, _hcEditIdx = -1;

function hcHrs(t) { var p = String(t).split(":"); return +p[0] + (+p[1] || 0) / 60; }
function hcTurnosBase() {
  function nom(n) { return n.split(" ").map(function (w, i) { return w.length > 2 || !i ? w[0] + w.slice(1).toLowerCase() : w.toLowerCase(); }).join(" "); }
  var out = [];
  HC_HORARIOS.forEach(function (l) {
    var p = l.split("|");
    p[1].split(";").forEach(function (x) {
      var q = x.split(" "), h = q[1].split("-");
      out.push({ n: nom(p[0]), d: q[0], a: h[0], b: h[1], s: q[2] });
    });
  });
  return out;
}
function hcTurnos() {
  var t = null;
  try { var st = JSON.parse(localStorage.getItem(HC_KEY) || "null"); if (st && Array.isArray(st.turnos)) t = st.turnos; } catch (e) {}
  return (t || hcTurnosBase()).map(function (x) { return { n: x.n, d: x.d, a: x.a, b: x.b, s: x.s, ha: hcHrs(x.a) }; });
}
function hcGuardar(turnos) {
  localStorage.setItem(HC_KEY, JSON.stringify({ act: new Date().toISOString(), turnos: turnos.map(function (x) { return { n: x.n, d: x.d, a: x.a, b: x.b, s: x.s }; }) }));
  clearTimeout(_hcPushT);
  _hcPushT = setTimeout(function () { if (typeof syncPush === "function") syncPush(HC_KEY); }, 700);
}
function hcPull() {
  if (typeof syncPull !== "function" || _hcPulled) return;
  _hcPulled = true;
  syncPull(HC_KEY, function () { if (document.getElementById("hcAdmin") && !_hcEditando) renderHorariosConsultorios(); });
}
// "08:30" (input time) → "8:30"; "13:00" → "13"
function hcDeInput(v) { var p = v.split(":"); var h = String(+p[0]); return +p[1] ? h + ":" + p[1] : h; }
function hcAInput(v) { var p = String(v).split(":"); return ("0" + p[0]).slice(-2) + ":" + (p[1] ? ("0" + p[1]).slice(-2) : "00"); }
function hcEsc(s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); }

function hcEstilos() {
  if (document.getElementById("hcStyles")) return;
  var R = "#hcAdmin ";
  var st = document.createElement("style");
  st.id = "hcStyles";
  st.textContent =
    R + "{--hc-ink:#141414;--hc-paper:#fff;--hc-dim:#5c5c5c;--hc-pencil:rgba(20,20,20,.16);--hc-mark:#ffe14d;color:var(--hc-ink);padding:4px 0 24px}" +
    R + "h2.hc-tit{font-size:1.6rem;font-weight:800;margin:0 0 4px;color:var(--hc-ink)}" +
    R + ".hc-lead{color:var(--hc-dim);margin:0 0 14px;font-size:.92rem}" +
    R + ".hc-ctl{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px}" +
    R + ".hc-ctl button{font:inherit;font-size:.82rem;font-weight:600;min-height:36px;padding:0 13px;border-radius:12px;border:2px solid var(--hc-ink);background:var(--hc-paper);color:var(--hc-ink);cursor:pointer;box-shadow:0 3px 0 var(--hc-ink)}" +
    R + ".hc-ctl button[aria-pressed=true]{background:var(--hc-ink);color:var(--hc-paper)}" +
    R + ".hc-semana{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}" +
    R + ".hc-dia{background:var(--hc-paper);border:2px solid var(--hc-ink);border-radius:14px;box-shadow:0 4px 0 var(--hc-ink);overflow:hidden;min-width:0}" +
    R + ".hc-dia h3{margin:0;padding:9px 13px;font-size:1.05rem;font-weight:800;border-bottom:2px solid var(--hc-ink);color:var(--hc-ink)}" +
    R + ".hc-sede{padding:9px 12px 11px}" +
    R + ".hc-sede+.hc-sede{border-top:2px dashed var(--hc-pencil)}" +
    R + ".hc-sede h4{margin:0 0 6px;font-size:.75rem;font-weight:700;display:inline-block;border:2px solid var(--hc-ink);border-radius:8px;padding:1px 8px;color:var(--hc-ink);background:var(--hc-paper)}" +
    R + ".hc-sede.c11 h4{background:var(--hc-ink);color:var(--hc-paper)}" +
    R + "ul{list-style:none;margin:0;padding:0}" +
    R + "li{display:flex;flex-wrap:wrap;justify-content:space-between;column-gap:10px;padding:5px 6px;border-radius:8px;cursor:pointer;font-size:.9rem}" +
    R + "li+li{border-top:1px solid var(--hc-pencil)}" +
    R + "li b{font-weight:700}" +
    R + "li span{font-variant-numeric:tabular-nums;color:var(--hc-dim);white-space:nowrap;margin-left:auto}" +
    R + "li.on{background:var(--hc-mark)}" + R + "li.on span{color:var(--hc-ink)}" + R + "li.off{opacity:.3}" +
    R + ".hc-vacio{color:var(--hc-dim);font-size:.85rem;padding:5px 6px}" +
    R + ".hc-ref{display:flex;flex-wrap:wrap;gap:16px;align-items:center;margin-top:16px;font-size:.82rem;color:var(--hc-dim)}" +
    R + ".hc-ref i{display:inline-block;width:13px;height:13px;border:2px solid var(--hc-ink);border-radius:4px;vertical-align:-2px;margin-right:6px}" +
    R + ".hc-ref i.n{background:var(--hc-ink)}" +
    R + ".hc-bar{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}" +
    R + ".hc-bar button,.hc-form button{font:inherit;font-size:.82rem;font-weight:700;min-height:36px;padding:0 13px;border-radius:12px;border:2px solid var(--hc-ink);background:var(--hc-paper);color:var(--hc-ink);cursor:pointer;box-shadow:0 3px 0 var(--hc-ink)}" +
    R + ".hc-bar button.on{background:var(--hc-mark)}" +
    R + ".hc-form{display:flex;flex-wrap:wrap;gap:8px 10px;align-items:end;background:var(--hc-paper);border:2px solid var(--hc-ink);border-radius:14px;box-shadow:0 4px 0 var(--hc-ink);padding:12px 14px;margin:0 0 16px}" +
    R + ".hc-form label{display:flex;flex-direction:column;gap:3px;font-size:.75rem;font-weight:700;color:var(--hc-ink)}" +
    R + ".hc-form input,.hc-form select{font:inherit;font-size:.9rem;padding:6px 8px;border:2px solid var(--hc-ink);border-radius:9px;background:#fff;color:var(--hc-ink);min-height:36px}" +
    R + ".hc-form .hc-msg{flex-basis:100%;font-size:.8rem;color:#b13a2c;min-height:1em}" +
    R + ".hc-form button.borrar{color:#b13a2c;border-color:#b13a2c;box-shadow:0 3px 0 #b13a2c}" +
    R + ".hc-edit li:hover{outline:2px dashed var(--hc-ink)}" + R + "li.edit{background:var(--hc-mark)}" +
    "@media(max-width:1000px){" + R + ".hc-semana{grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}}" +
    "[data-theme=dark] " + R + "h2.hc-tit,[data-theme=dark] " + R + ".hc-lead,[data-theme=dark] " + R + ".hc-ref{color:#f1ede2}";
  document.head.appendChild(st);
}

function renderHorariosConsultorios() {
  if (typeof cerrarAdmSidenav === "function") cerrarAdmSidenav();
  if (typeof admDesactivarSidebar === "function") admDesactivarSidebar();
  var sb = document.getElementById("adm-sidenav-horarios");
  if (sb) sb.className = "adm-sidenav-btn active";
  hcEstilos();
  hcPull();
  var T = hcTurnos();
  var pros = [];
  T.forEach(function (t) { if (pros.indexOf(t.n) < 0) pros.push(t.n); });
  pros.sort(function (x, y) { return x.localeCompare(y, "es"); });
  var dl = '<datalist id="hcPros">' + pros.map(function (p) { return '<option value="' + hcEsc(p) + '">'; }).join("") + '</datalist>';
  var opt = function (o, v) { return Object.keys(o).map(function (k) { return '<option value="' + k + '"' + (k === v ? " selected" : "") + '>' + o[k] + '</option>'; }).join(""); };
  var ed = _hcEditIdx >= 0 ? T[_hcEditIdx] : null;
  var html = '<div id="hcAdmin"' + (_hcEditando ? ' class="hc-edit"' : '') + '><h2 class="hc-tit">Horarios de consultorios</h2>'
    + '<p class="hc-lead">' + (_hcEditando ? 'Modo edición: completá el formulario para agregar un turno, o tocá un turno de la grilla para cambiarlo o borrarlo.' : 'Cada día, quién atiende en cada sede y en qué horario (ordenado por hora de entrada). Tocá un nombre para marcar todos sus turnos de la semana.') + '</p>'
    + '<div class="hc-bar"><button type="button" data-hca="editar" class="' + (_hcEditando ? 'on' : '') + '">' + (_hcEditando ? '✓ Terminar edición' : '✏️ Editar') + '</button>'
    + '<button type="button" data-hca="pdf" data-sede="">📄 PDF semana</button><button type="button" data-hca="pdf" data-sede="C">📄 PDF Consul 11</button><button type="button" data-hca="pdf" data-sede="J">📄 PDF 14 de julio</button></div>'
    + (_hcEditando ? '<form class="hc-form" id="hcForm" autocomplete="off">' + dl
      + '<label>Profesional<input id="hcFn" list="hcPros" required value="' + (ed ? hcEsc(ed.n) : '') + '" style="width:160px"></label>'
      + '<label>Día<select id="hcFd">' + opt(HC_DIAS, ed ? ed.d : "L") + '</select></label>'
      + '<label>Desde<input id="hcFa" type="time" required value="' + (ed ? hcAInput(ed.a) : '') + '"></label>'
      + '<label>Hasta<input id="hcFb" type="time" required value="' + (ed ? hcAInput(ed.b) : '') + '"></label>'
      + '<label>Sede<select id="hcFs">' + opt(HC_SEDES, ed ? ed.s : "J") + '</select></label>'
      + '<button type="submit">' + (ed ? 'Guardar cambios' : '+ Agregar turno') + '</button>'
      + (ed ? '<button type="button" class="borrar" data-hca="borrar">Borrar turno</button><button type="button" data-hca="cancelar">Cancelar</button>' : '')
      + '<div class="hc-msg" id="hcMsg"></div></form>' : '')
    + (_hcEditando ? '' : '<div class="hc-ctl"><button type="button" data-hcp="" aria-pressed="true">Todos</button>'
    + pros.map(function (p) { return '<button type="button" data-hcp="' + hcEsc(p) + '" aria-pressed="false">' + hcEsc(p) + '</button>'; }).join("") + '</div>')
    + '<div class="hc-semana">'
    + Object.keys(HC_DIAS).map(function (d) {
      return '<section class="hc-dia"><h3>' + HC_DIAS[d] + '</h3>' + Object.keys(HC_SEDES).map(function (s) {
        var ev = T.map(function (t, i) { t.i = i; return t; }).filter(function (t) { return t.d === d && t.s === s; }).sort(function (x, y) { return x.ha - y.ha || x.n.localeCompare(y.n); });
        return '<div class="hc-sede' + (s === "C" ? " c11" : "") + '"><h4>' + HC_SEDES[s] + '</h4>'
          + (ev.length ? '<ul>' + ev.map(function (e) { return '<li data-hcn="' + hcEsc(e.n) + '" data-hci="' + e.i + '"' + (e.i === _hcEditIdx ? ' class="edit"' : '') + '><b>' + hcEsc(e.n) + '</b><span>' + hcEsc(e.a) + ' a ' + hcEsc(e.b) + '</span></li>'; }).join("") + '</ul>' : '<div class="hc-vacio">Sin turnos</div>')
          + '</div>';
      }).join("") + '</section>';
    }).join("")
    + '</div><div class="hc-ref"><span><i></i>14 de julio</span><span><i class="n"></i>Consul 11</span></div></div>';
  document.getElementById("adm-content").innerHTML = html;

  var raiz = document.getElementById("hcAdmin"), sel = null;
  try { var v = localStorage.getItem(HC_SEL_KEY); if (pros.indexOf(v) >= 0) sel = v; } catch (e) {}
  function pintar() {
    if (_hcEditando) return;
    raiz.querySelectorAll("li[data-hcn]").forEach(function (l) { l.classList.toggle("on", sel === l.dataset.hcn); l.classList.toggle("off", !!sel && sel !== l.dataset.hcn); });
    raiz.querySelectorAll("[data-hcp]").forEach(function (b) { b.setAttribute("aria-pressed", String((b.dataset.hcp || null) === sel)); });
    try { localStorage.setItem(HC_SEL_KEY, sel || ""); } catch (e) {}
  }
  raiz.addEventListener("click", function (e) {
    var a = e.target.closest("[data-hca]"), b = e.target.closest("[data-hcp]"), l = e.target.closest("li[data-hcn]");
    if (a) {
      var k = a.dataset.hca;
      if (k === "editar") { _hcEditando = !_hcEditando; _hcEditIdx = -1; renderHorariosConsultorios(); }
      else if (k === "pdf") hcPdf(a.dataset.sede || "");
      else if (k === "cancelar") { _hcEditIdx = -1; renderHorariosConsultorios(); }
      else if (k === "borrar" && _hcEditIdx >= 0) {
        var t = T[_hcEditIdx];
        if (!confirm("¿Borrar el turno de " + t.n + " (" + HC_DIAS[t.d] + " " + t.a + " a " + t.b + ", " + HC_SEDES[t.s] + ")?")) return;
        T.splice(_hcEditIdx, 1); hcGuardar(T); _hcEditIdx = -1; renderHorariosConsultorios();
      }
    } else if (b) { sel = b.dataset.hcp || null; pintar(); }
    else if (l) {
      if (_hcEditando) { _hcEditIdx = +l.dataset.hci; renderHorariosConsultorios(); var f = document.getElementById("hcForm"); if (f) f.scrollIntoView({ block: "nearest" }); }
      else { sel = sel === l.dataset.hcn ? null : l.dataset.hcn; pintar(); }
    }
  });
  var form = document.getElementById("hcForm");
  if (form) form.addEventListener("submit", function (e) {
    e.preventDefault();
    var n = document.getElementById("hcFn").value.trim().replace(/\s+/g, " "), a = document.getElementById("hcFa").value, b = document.getElementById("hcFb").value;
    var d = document.getElementById("hcFd").value, s = document.getElementById("hcFs").value, msg = document.getElementById("hcMsg");
    if (!n || !a || !b) { msg.textContent = "Completá profesional, desde y hasta."; return; }
    if (hcHrs(b) <= hcHrs(a)) { msg.textContent = "La hora de salida tiene que ser después de la de entrada."; return; }
    var nuevo = { n: n.charAt(0).toUpperCase() + n.slice(1), d: d, a: hcDeInput(a), b: hcDeInput(b), s: s };
    var choca = T.filter(function (t, i) { return i !== _hcEditIdx && t.n.toLowerCase() === nuevo.n.toLowerCase() && t.d === d && hcHrs(t.a) < hcHrs(nuevo.b) && hcHrs(nuevo.a) < hcHrs(t.b); })[0];
    if (choca && !confirm(nuevo.n + " ya tiene un turno el " + HC_DIAS[d].toLowerCase() + " de " + choca.a + " a " + choca.b + " (" + HC_SEDES[choca.s] + ") que se superpone. ¿Guardar igual?")) return;
    if (_hcEditIdx >= 0) T[_hcEditIdx] = nuevo; else T.push(nuevo);
    hcGuardar(T); _hcEditIdx = -1; renderHorariosConsultorios();
  });
  pintar();
}

// ── PDF (A4 apaisado): semana completa o una sola sede ───────────────
function hcPdf(sede) {
  if (!window.jspdf) { alert("La librería PDF aún se está cargando. Esperá un segundo y volvé a intentar."); return; }
  var T = hcTurnos(), doc = new window.jspdf.jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  var W = 297, M = 12, sedes = sede ? [sede] : ["J", "C"], dias = Object.keys(HC_DIAS);
  var colW = (W - 2 * M - 4 * 4) / 5, y0 = 30;
  doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.setTextColor(20);
  doc.text("Horarios de consultorios" + (sede ? " — " + HC_SEDES[sede] : ""), M, 17);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(92);
  var hoy = new Date();
  doc.text("CEOT · actualizado al " + hoy.getDate() + "/" + (hoy.getMonth() + 1) + "/" + hoy.getFullYear(), M, 23);
  var alto = 0;
  dias.forEach(function (d, i) {
    var x = M + i * (colW + 4), y = y0 + (sedes.length > 1 ? 11 : 14);
    doc.setTextColor(20); doc.setFont("helvetica", "bold"); doc.setFontSize(12);
    doc.text(HC_DIAS[d], x + 3, y0 + 6);
    sedes.forEach(function (s, k) {
      var ev = T.filter(function (t) { return t.d === d && t.s === s; }).sort(function (a, b) { return a.ha - b.ha || a.n.localeCompare(b.n); });
      if (sedes.length > 1) {
        if (k) { doc.setDrawColor(180); doc.setLineDashPattern([1, 1], 0); doc.line(x + 2, y - 2, x + colW - 2, y - 2); doc.setLineDashPattern([], 0); y += 2; }
        doc.setFontSize(8); doc.setFont("helvetica", "bold");
        var tw = doc.getTextWidth(HC_SEDES[s]) + 4;
        doc.setDrawColor(20); doc.setLineWidth(.4);
        if (s === "C") { doc.setFillColor(20); doc.roundedRect(x + 3, y, tw, 5, 1.2, 1.2, "FD"); doc.setTextColor(255); }
        else { doc.roundedRect(x + 3, y, tw, 5, 1.2, 1.2, "S"); doc.setTextColor(20); }
        doc.text(HC_SEDES[s], x + 5, y + 3.6); y += 9;
      }
      doc.setFontSize(9.5);
      if (!ev.length) { doc.setFont("helvetica", "normal"); doc.setTextColor(120); doc.text("Sin turnos", x + 3, y + 1); y += 7; }
      ev.forEach(function (e) {
        doc.setTextColor(20); doc.setFont("helvetica", "bold");
        doc.text(doc.splitTextToSize(e.n, colW - 6)[0], x + 3, y + 1);
        doc.setFont("helvetica", "normal"); doc.setTextColor(70);
        doc.text(e.a + " a " + e.b, x + 3, y + 5.5);
        y += 9.5;
      });
      y += 2;
    });
    alto = Math.max(alto, y - y0);
  });
  doc.setDrawColor(20); doc.setLineWidth(.6);
  dias.forEach(function (d, i) {
    var x = M + i * (colW + 4);
    doc.roundedRect(x, y0, colW, alto + 2, 2.5, 2.5, "S");
    doc.line(x, y0 + 9 - 0.5, x + colW, y0 + 9 - 0.5);
  });
  doc.save("Horarios consultorios" + (sede ? " - " + HC_SEDES[sede] : "") + ".pdf");
}
