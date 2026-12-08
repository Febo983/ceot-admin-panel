// ═══════════════════════════════════════════════════════════════════
// notas.js — módulo "Mis notas" (solo admin). Pedido de Marcelo, 07/12/2026.
// Reemplaza el Bloc de notas de Windows que usa en la PC: notas de texto
// libre, editables desde cualquier PC, que se guardan solas.
//   · Índice en NOTAS_IDX_K = [{ id, t (título), m (ISO última edición) }]
//   · Texto de cada nota en su propia clave NOTA_K + id (así una nota larga
//     no engorda a las demás ni al índice).
//   · Se guarda en localStorage y se sincroniza con syncPush/syncPull, que
//     solo funcionan con sesión de admin: un profesional no las ve.
//   · "Importar .txt" trae archivos del Bloc de notas (UTF-8 o ANSI).
// ═══════════════════════════════════════════════════════════════════

var NOTAS_IDX_K = "ceot_notas_idx";
var NOTA_K = "ceot_nota_";
var _notasPulled = false;
var _notasPulledTxt = {};
var _notasSel = "";
var _notasBusca = "";
var _notasTimer = null;

function notasEsc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function notasIdx() {
  try { var a = JSON.parse(localStorage.getItem(NOTAS_IDX_K) || "[]"); return Array.isArray(a) ? a : []; }
  catch (e) { return []; }
}
function notasGuardarIdx(a) {
  localStorage.setItem(NOTAS_IDX_K, JSON.stringify(a));
  if (typeof syncPush === "function") syncPush(NOTAS_IDX_K);
}
function notasTxt(id) { return localStorage.getItem(NOTA_K + id) || ""; }
function notasFecha(iso) {
  if (!iso) return "";
  var d = new Date(iso);
  return isNaN(d) ? "" : d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "2-digit" }) + " " + d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
}
function notasNuevoId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function notasCrear(titulo, texto) {
  var id = notasNuevoId();
  localStorage.setItem(NOTA_K + id, texto || "");
  if (typeof syncPush === "function") syncPush(NOTA_K + id);
  var idx = notasIdx();
  idx.unshift({ id: id, t: titulo || "Nota sin título", m: new Date().toISOString() });
  notasGuardarIdx(idx);
  return id;
}

function notasTraerTexto(id) {
  if (_notasPulledTxt[id] || typeof syncPull !== "function") return;
  _notasPulledTxt[id] = true;
  syncPull(NOTA_K + id, function () {
    var ta = document.getElementById("notasTexto");
    // Solo repinta si sigue abierta la misma nota y no se está escribiendo en ella.
    if (ta && _notasSel === id && document.activeElement !== ta) ta.value = notasTxt(id);
  });
}

// ═══════ RENDER ═══════════════════════════════════════════════════
function renderNotas() {
  if (typeof cerrarAdmSidenav === "function") cerrarAdmSidenav();
  if (typeof admDesactivarSidebar === "function") admDesactivarSidebar();
  var b = document.getElementById("adm-sidenav-notas");
  if (b) b.className = "adm-sidenav-btn active";
  if (!_notasPulled && typeof syncPull === "function") {
    _notasPulled = true;
    syncPull(NOTAS_IDX_K, function () { if (document.getElementById("notasRoot")) renderNotas(); });
  }
  var cont = document.getElementById("adm-content");
  if (!cont) return;

  var idx = notasIdx();
  if (_notasSel && !idx.some(function (n) { return n.id === _notasSel; })) _notasSel = "";
  if (!_notasSel && idx.length) _notasSel = idx[0].id;
  if (_notasSel) notasTraerTexto(_notasSel);

  var BTN = "padding:6px 11px;border-radius:8px;border:1px solid rgba(32,36,31,.18);background:#fff;font-size:.74rem;font-weight:700;cursor:pointer;font-family:inherit;color:#20241f";
  var html = '<div id="notasRoot" style="padding:4px 0">'
    + '<div class="adm-sec-title">📝 Mis notas</div>'
    + '<div style="font-size:.72rem;color:rgba(32,36,31,.5);margin:-6px 0 12px">Se guardan solas mientras escribís y las ves desde cualquier PC donde entres al panel. Solo las ve el admin.</div>'
    + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px">'
    +   '<button style="' + BTN + ';background:#1f3a2e;color:#fff;border-color:#1f3a2e" onclick="notasNueva()">+ Nueva nota</button>'
    +   '<label style="' + BTN + ';display:inline-block">📥 Importar .txt<input type="file" accept=".txt,text/plain" multiple style="display:none" onchange="notasImportar(this.files);this.value=\'\'"></label>'
    +   '<input id="notasBusca" placeholder="Buscar en las notas…" value="' + notasEsc(_notasBusca) + '" oninput="notasBuscar(this.value)" style="flex:1;min-width:160px;padding:7px 10px;border-radius:8px;border:1px solid rgba(32,36,31,.18);font-size:.8rem;font-family:inherit">'
    + '</div>'
    + '<div style="display:grid;grid-template-columns:minmax(180px,240px) 1fr;gap:12px;align-items:start" class="notas-grid">'
    +   '<div id="notasLista">' + notasListaHtml(idx) + '</div>'
    +   '<div>' + notasEditorHtml(idx, BTN) + '</div>'
    + '</div></div>'
    + '<style>@media (max-width:700px){.notas-grid{grid-template-columns:1fr!important}}</style>';
  cont.innerHTML = html;
}

function notasListaHtml(idx) {
  var q = _notasBusca.trim().toLowerCase();
  var lista = idx.filter(function (n) {
    if (!q) return true;
    return (n.t + " " + notasTxt(n.id)).toLowerCase().indexOf(q) !== -1;
  });
  if (!idx.length) return '<div style="font-size:.78rem;color:rgba(32,36,31,.5)">Todavía no hay notas. Creá una o importá tu .txt del Bloc de notas.</div>';
  if (!lista.length) return '<div style="font-size:.78rem;color:rgba(32,36,31,.5)">Ninguna nota tiene "' + notasEsc(_notasBusca) + '".</div>';
  return lista.map(function (n) {
    var on = n.id === _notasSel;
    var prev = notasTxt(n.id).replace(/\s+/g, " ").trim().slice(0, 60);
    return '<div onclick="notasAbrir(\'' + n.id + '\')" style="cursor:pointer;padding:8px 10px;border-radius:8px;margin-bottom:6px;border:1px solid ' + (on ? '#1f3a2e' : 'rgba(32,36,31,.12)') + ';background:' + (on ? 'rgba(31,58,46,.08)' : '#fff') + '">'
      + '<div style="font-size:.8rem;font-weight:700;color:#20241f;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + notasEsc(n.t) + '</div>'
      + '<div style="font-size:.66rem;color:rgba(32,36,31,.5);margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + (prev ? notasEsc(prev) : '<i>vacía</i>') + '</div>'
      + '<div style="font-size:.6rem;color:rgba(32,36,31,.4);margin-top:2px">' + notasFecha(n.m) + '</div>'
      + '</div>';
  }).join("");
}

function notasEditorHtml(idx, BTN) {
  var n = idx.filter(function (x) { return x.id === _notasSel; })[0];
  if (!n) return '';
  return '<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap">'
    +   '<input id="notasTitulo" value="' + notasEsc(n.t) + '" oninput="notasEditado()" style="flex:1;min-width:160px;padding:7px 10px;border-radius:8px;border:1px solid rgba(32,36,31,.18);font-size:.9rem;font-weight:700;font-family:inherit">'
    +   '<button style="' + BTN + '" onclick="notasBajar()" title="Bajar esta nota como .txt">⬇ .txt</button>'
    +   '<button style="' + BTN + ';color:#b13a2c" onclick="notasBorrar()">🗑 Borrar</button>'
    + '</div>'
    + '<textarea id="notasTexto" oninput="notasEditado()" spellcheck="false" style="width:100%;box-sizing:border-box;min-height:60vh;padding:12px;border-radius:8px;border:1px solid rgba(32,36,31,.18);font-family:Consolas,Menlo,monospace;font-size:.85rem;line-height:1.5;resize:vertical;background:#fff;color:#20241f">' + notasEsc(notasTxt(n.id)) + '</textarea>'
    + '<div id="notasEstado" style="font-size:.66rem;color:rgba(32,36,31,.45);margin-top:4px">Última edición: ' + notasFecha(n.m) + '</div>';
}

// ═══════ ACCIONES ═════════════════════════════════════════════════
function notasNueva() {
  _notasSel = notasCrear("Nota nueva", "");
  _notasBusca = "";
  renderNotas();
  var t = document.getElementById("notasTitulo");
  if (t) { t.focus(); t.select(); }
}
function notasAbrir(id) { notasGuardarYa(); _notasSel = id; renderNotas(); }
function notasBuscar(q) {
  _notasBusca = q;
  var l = document.getElementById("notasLista");
  if (l) l.innerHTML = notasListaHtml(notasIdx());
}

// Guarda 0,8 s después de la última tecla (no en cada tecla, para no saturar el sync).
function notasEditado() {
  var e = document.getElementById("notasEstado");
  if (e) e.textContent = "Guardando…";
  clearTimeout(_notasTimer);
  _notasTimer = setTimeout(notasGuardarYa, 800);
}
function notasGuardarYa() {
  if (!_notasTimer) return;
  clearTimeout(_notasTimer);
  _notasTimer = null;
  var ta = document.getElementById("notasTexto"), ti = document.getElementById("notasTitulo");
  if (!ta || !_notasSel) return;
  localStorage.setItem(NOTA_K + _notasSel, ta.value);
  if (typeof syncPush === "function") syncPush(NOTA_K + _notasSel);
  var idx = notasIdx();
  idx.forEach(function (n) {
    if (n.id === _notasSel) { n.t = (ti && ti.value.trim()) || "Nota sin título"; n.m = new Date().toISOString(); }
  });
  // La nota recién editada sube arriba de la lista.
  idx.sort(function (a, b) { return a.m < b.m ? 1 : -1; });
  notasGuardarIdx(idx);
  var e = document.getElementById("notasEstado");
  if (e) e.textContent = "Guardado ✓ " + notasFecha(new Date().toISOString());
  var l = document.getElementById("notasLista");
  if (l) l.innerHTML = notasListaHtml(idx);
}
window.addEventListener("beforeunload", function () { notasGuardarYa(); });

function notasBorrar() {
  var idx = notasIdx(), n = idx.filter(function (x) { return x.id === _notasSel; })[0];
  if (!n || !confirm('¿Borrar la nota "' + n.t + '"? No se puede deshacer.')) return;
  clearTimeout(_notasTimer); _notasTimer = null;
  localStorage.setItem(NOTA_K + n.id, "");
  if (typeof syncPush === "function") syncPush(NOTA_K + n.id);
  notasGuardarIdx(idx.filter(function (x) { return x.id !== n.id; }));
  _notasSel = "";
  renderNotas();
}

function notasBajar() {
  notasGuardarYa();
  var n = notasIdx().filter(function (x) { return x.id === _notasSel; })[0];
  if (!n) return;
  // \r\n para que el Bloc de notas de Windows lo abra con los renglones bien.
  var blob = new Blob([notasTxt(n.id).replace(/\r?\n/g, "\r\n")], { type: "text/plain;charset=utf-8" });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = n.t.replace(/[\\/:*?"<>|]/g, "_") + ".txt";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
}

// El Bloc de notas guarda en UTF-8 (Windows 10/11) o en ANSI (versiones viejas):
// si no es UTF-8 válido se lee como windows-1252 para no romper las tildes y la ñ.
function notasLeerTxt(file) {
  return file.arrayBuffer().then(function (buf) {
    var bytes = new Uint8Array(buf);
    if (bytes[0] === 0xFF && bytes[1] === 0xFE) return new TextDecoder("utf-16le").decode(bytes);
    try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch (e) { return new TextDecoder("windows-1252").decode(bytes); }
  }).then(function (t) { return t.replace(/^﻿/, "").replace(/\r\n?/g, "\n"); });
}
function notasImportar(files) {
  var arr = Array.prototype.slice.call(files || []);
  if (!arr.length) return;
  notasGuardarYa();
  Promise.all(arr.map(function (f) {
    return notasLeerTxt(f).then(function (t) { return { t: f.name.replace(/\.txt$/i, ""), x: t }; });
  })).then(function (notas) {
    var ultimo = "";
    notas.forEach(function (n) { ultimo = notasCrear(n.t, n.x); });
    _notasSel = ultimo;
    _notasBusca = "";
    renderNotas();
  }).catch(function (e) { alert("No se pudo leer el archivo: " + e.message); });
}
