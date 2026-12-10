// protocolos-nun-motor.js — Motor del verificador de adicionales NUN 6ª ed.
// Lo comparten el módulo "Protocolos · adicionales NUN" del panel (js/protocolos-nun.js)
// y la app de los médicos (protocolo/). Si cambia una norma, se cambia acá y vale para los dos.
//   · pnParsear / pnEvaluar: texto del protocolo → datos → adicionales que corresponden.
//   · pnRevisar: revisión previa para el médico (qué falta escribir o justificar).
//   · Planilla de Cirugías (generador de órdenes): lectura, evaluación y cruce con el protocolo.
//   · OCR de capturas/fotos con Tesseract.js (solo navegador).
// Depende de: nun-data.js (nunBuscar, NUN_INDEX, NUN_REGIONES). Sin DOM salvo lo marcado
// "(navegador)", para poder probarlo en node.

// ══════ FERIADOS NACIONALES (AR) ═════════════════════════════════
// Lista base; se pueden agregar más desde la UI (quedan en localStorage).
var PN_FERIADOS_BASE = [
  // 2025
  "2025-01-01","2025-03-03","2025-03-04","2025-03-24","2025-04-02","2025-04-18","2025-05-01","2025-05-02",
  "2025-05-25","2025-06-16","2025-06-20","2025-07-09","2025-08-15","2025-08-17","2025-11-21","2025-11-24",
  "2025-12-08","2025-12-25",
  // 2026
  "2026-01-01","2026-02-16","2026-02-17","2026-03-23","2026-03-24","2026-04-02","2026-04-03","2026-05-01",
  "2026-05-25","2026-06-15","2026-06-20","2026-07-09","2026-07-10","2026-08-17","2026-10-12","2026-11-23",
  "2026-12-07","2026-12-08","2026-12-25",
  // 2027
  "2027-01-01","2027-02-08","2027-02-09","2027-03-24","2027-03-26","2027-04-02","2027-05-01","2027-05-25",
  "2027-06-17","2027-06-20","2027-07-09","2027-08-16","2027-10-11","2027-11-22","2027-12-08","2027-12-25"
];
var PN_FERIADOS_KEY = "ceot_pn_feriados_extra";
var PN_HIST_KEY = "ceot_pn_historial";

function pnFeriados() {
  var extra = [];
  try { extra = JSON.parse((typeof localStorage !== "undefined" && localStorage.getItem(PN_FERIADOS_KEY)) || "[]"); } catch (e) {}
  return PN_FERIADOS_BASE.concat(extra);
}

// ══════ UTILIDADES DE TEXTO ══════════════════════════════════════
function pnSinAcentos(s) {
  return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "");
}
function pnNorm(s) { return pnSinAcentos(s).toLowerCase().replace(/[ \t]+/g, " "); }

// ¿El match en la posición idx está negado ("sin radioscopia", "no se utilizó …")?
function pnNegado(txt, idx) {
  var antes = txt.slice(Math.max(0, idx - 40), idx);
  // corta en el último signo de puntuación para no tomar negaciones de otra frase
  var corte = Math.max(antes.lastIndexOf("."), antes.lastIndexOf(";"), antes.lastIndexOf("\n"), antes.lastIndexOf(":"));
  if (corte >= 0) antes = antes.slice(corte + 1);
  return /\b(sin|no|niega|descarta|ni)\b[^,]*$/.test(antes);
}

// Busca la primera ocurrencia NO negada de cualquiera de los patrones; devuelve {frag} o null.
function pnBuscarTermino(txt, patrones) {
  for (var i = 0; i < patrones.length; i++) {
    var re = new RegExp(patrones[i].source, "g");
    var m;
    while ((m = re.exec(txt))) {
      if (!pnNegado(txt, m.index)) return { frag: pnFragmento(txt, m.index, m[0].length), idx: m.index };
      if (m[0].length === 0) re.lastIndex++;
    }
  }
  return null;
}
function pnFragmento(txt, idx, len) {
  var a = Math.max(0, idx - 50), b = Math.min(txt.length, idx + len + 50);
  return (a > 0 ? "…" : "") + txt.slice(a, b).replace(/\s+/g, " ").trim() + (b < txt.length ? "…" : "");
}

// Valor después de una etiqueta ("Edad: 72", "Fecha de cirugía: 12/03/2026")
function pnCampo(txt, etiquetas, valorRe) {
  for (var i = 0; i < etiquetas.length; i++) {
    var re = new RegExp(etiquetas[i] + "\\s*[:\\-]?\\s*(" + valorRe + ")", "i");
    var m = txt.match(re);
    if (m) return { valor: m[1], frag: pnFragmento(txt, m.index, m[0].length) };
  }
  return null;
}

function pnParseFecha(s) {
  if (!s) return null;
  var m = String(s).match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
  if (m) {
    var y = +m[3]; if (y < 100) y += 2000;
    var d = new Date(y, +m[2] - 1, +m[1]);
    if (d.getMonth() === +m[2] - 1) return d;
  }
  m = String(s).match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  return null;
}
function pnIso(d) {
  return d ? d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2) : "";
}
function pnParseHora(s) {
  var m = String(s || "").match(/(\d{1,2})\s*[:.hH]\s*(\d{2})/);
  if (!m) { m = String(s || "").match(/^(\d{1,2})\s*(hs|h)?$/i); if (m) return ("0" + m[1]).slice(-2) + ":00"; return ""; }
  var h = +m[1], mi = +m[2];
  if (h > 23 || mi > 59) return "";
  return ("0" + h).slice(-2) + ":" + ("0" + mi).slice(-2);
}
function pnEdadEnFecha(nac, ref) {
  if (!nac || !ref) return null;
  var e = ref.getFullYear() - nac.getFullYear();
  if (ref.getMonth() < nac.getMonth() || (ref.getMonth() === nac.getMonth() && ref.getDate() < nac.getDate())) e--;
  return e;
}

// ══════ PARSER: texto del protocolo → datos ══════════════════════
// Devuelve { datos:{...}, evid:{campo: fragmento} }
// OCR: corrige O/o leídas en lugar de 0 cuando están pegadas a dígitos (MS.O6.O2, 22:4O)
function pnArreglarOcr(t) {
  return String(t || "").replace(/(?<![A-Za-z])[Oo](?=[.:\/]?\d)|(?<=\d[.:\/]?)[Oo](?![A-Za-z])/g, "0")
    .replace(/\b(CO|MS|PC|RO|PP)\s*[.\-]?\s*[Oo](\d)/gi, "$1.0$2");
}

function pnParsear(textoOriginal) {
  textoOriginal = pnArreglarOcr(textoOriginal);
  var txt = pnNorm(textoOriginal);
  var datos = {}, evid = {};
  var F = "(\\d{1,2}[\\/\\-.]\\d{1,2}[\\/\\-.]\\d{2,4})";

  // Fecha de la cirugía
  var c = pnCampo(txt, ["fecha de (?:la )?(?:cirugia|intervencion|operacion|cx)", "fecha de realizacion", "fecha qx", "fecha"], F.slice(1, -1));
  if (c) { datos.fecha = pnIso(pnParseFecha(c.valor)); evid.fecha = c.frag; }

  // Hora de inicio (y fin, informativa)
  var H = "\\d{1,2}\\s*[:.hH]\\s*\\d{2}";
  c = pnCampo(txt, ["hora de inicio", "hora inicio", "hora de comienzo", "comienzo", "inicio(?: de (?:la )?(?:cirugia|anestesia))?", "hora de ingreso a quirofano", "hora"], H);
  if (c) { datos.horaInicio = pnParseHora(c.valor); evid.horaInicio = c.frag; }
  c = pnCampo(txt, ["hora de (?:finalizacion|fin|terminacion)", "hora fin", "finalizacion", "termino", "fin"], H);
  if (c) { datos.horaFin = pnParseHora(c.valor); evid.horaFin = c.frag; }

  // Edad: directa o por fecha de nacimiento
  c = pnCampo(txt, ["edad"], "\\d{1,3}");
  if (c) { datos.edad = +c.valor; evid.edad = c.frag; }
  var cn = pnCampo(txt, ["fecha de nacimiento", "f\\.? ?de nac\\.?", "f\\.? ?nac\\.?", "nacimiento"], F.slice(1, -1));
  if (cn) {
    datos.fechaNac = pnIso(pnParseFecha(cn.valor));
    if (datos.edad == null && datos.fecha) {
      datos.edad = pnEdadEnFecha(pnParseFecha(cn.valor), pnParseFecha(datos.fecha));
      evid.edad = cn.frag + " (edad calculada a la fecha de cirugía)";
    }
  }
  if (datos.edad == null) {
    var me = txt.match(/(\d{1,3})\s*(?:anos|a\.)\s*(?:de edad)?/);
    if (me && +me[1] < 110) { datos.edad = +me[1]; evid.edad = pnFragmento(txt, me.index, me[0].length); }
  }

  // Emergencia / urgencia
  var r = pnBuscarTermino(txt, [/\b(cirugia|intervencion|caracter|tipo)\s*(de\s*)?[:\-]?\s*(urgencia|emergencia)/, /\bemergencia\b/, /\burgencia\b/, /\burgente\b/]);
  if (r && !/\b(programada|electiva|programado)\b/.test(txt.slice(Math.max(0, r.idx - 30), r.idx + 40))) { datos.emergencia = true; evid.emergencia = r.frag; }
  var prog = pnBuscarTermino(txt, [/\b(programada|electiva|cirugia programada)\b/]);
  if (prog) evid.programada = prog.frag;

  // Radioscopía
  r = pnBuscarTermino(txt, [/radioscop\w*/, /intensificador( de imagen(es)?)?/, /arco en c\b/, /fluoroscop\w*/, /control (radiologico|radioscopico|rx) intra ?operatorio/, /\brx intra ?operatori\w*/, /bajo (control )?(de )?(radioscopia|intensificador|tv|rx)/, /control con tv\b/]);
  if (r) { datos.radioscopia = true; evid.radioscopia = r.frag; }

  // Injerto óseo (tipo)
  r = pnBuscarTermino(txt, [/(injerto|aloinjerto|hueso)[^.]{0,30}banco( de tejidos)?/, /aloinjerto/, /injerto (oseo )?(homologo|heterologo|cadaverico)/, /banco de (tejidos|huesos)/]);
  if (r) { datos.injerto = "banco"; evid.injerto = r.frag; }
  else {
    r = pnBuscarTermino(txt, [/(auto)?injerto (oseo )?autologo/, /autoinjerto/, /injerto (oseo )?(de|del) (cresta|iliaco|peron[eé]|tibia|radio|olecranon)/, /cresta iliaca/, /hueso autologo/]);
    if (r) { datos.injerto = "autologo"; evid.injerto = r.frag; }
    else {
      r = pnBuscarTermino(txt, [/sustituto oseo/, /hidroxiapatita/, /fosfato (tri)?calcico/, /sulfato de calcio/, /matriz osea desmineralizada/, /\bdbm\b/, /biovidrio|vidrio bioactivo/, /cemento oseo (sintetico|inyectable)/, /\bchronos\b|\bcerament\b|\bosteoset\b/]);
      if (r) { datos.injerto = "sustituto"; evid.injerto = r.frag; }
    }
  }

  // Reintervención
  r = pnBuscarTermino(txt, [/reintervencion/, /re-?operacion/, /recidiva/, /\brevision (de|del)\b/, /\brecambio\b/, /complicacion (de|post)/, /(pseudoartrosis|seudoartrosis)/, /\bretiro de (material|osteosintesis|implante|protesis)/, /toilette (quirurgica )?por infeccion/, /infeccion (de|del) (sitio quirurgico|material|protesis|herida)/]);
  if (r) { datos.reintervencion = true; evid.reintervencion = r.frag; }

  // Doble vía / bilateral
  r = pnBuscarTermino(txt, [/doble (via|abordaje|incision)/, /dos (vias|abordajes|incisiones)/, /\bbilateral\b/, /abordaje (anterior|medial|lateral) y (posterior|lateral|medial)/, /segundo abordaje/]);
  if (r) { datos.dobleVia = true; evid.dobleVia = r.frag; }

  // Ayudantes: cuenta líneas "ayudante" con un nombre
  var ay = 0, ayFr = [];
  var reAy = /(\d(?:er|do|ro|°|º)?\s*)?ayudante(s)?\s*(\d(?:er|do|ro|°|º)?)?\s*[:\-]\s*([a-z][a-z .,']{2,60})/g, ma;
  while ((ma = reAy.exec(txt))) {
    var nombres = ma[4].split(/\s+(?:y|e)\s+|,|\/|\n/).filter(function(x){ return /[a-z]{3,}/.test(x) && !/^(no|sin|ninguno|no hubo|-)/.test(x.trim()); });
    var nFila = ma[2] ? Math.max(1, nombres.length) : 1;
    if (nombres.length) { ay += nFila; ayFr.push(pnFragmento(txt, ma.index, ma[0].length)); }
  }
  if (ay) { datos.ayudantes = Math.min(ay, 4); evid.ayudantes = ayFr.join(" | "); }

  // Códigos NUN que aparezcan en el texto (MS.04.02, MS 04 02, MS0402)
  var cods = [], reC = /\b(co|ms|pc|ro|pp)\s?[.\-]?\s?(\d{2})\s?[.\-]?\s?(\d{2})\b/g, mc;
  while ((mc = reC.exec(txt))) {
    var cod = mc[1].toUpperCase() + "." + mc[2] + "." + mc[3];
    if (cods.indexOf(cod) < 0 && (typeof NUN_INDEX === "undefined" || NUN_INDEX[cod])) cods.push(cod);
  }
  if (cods.length) { datos.codigos = cods; evid.codigos = cods.join(", "); }

  // Bloques narrativos (para mostrar)
  var dx = pnCampo(txt, ["diagnostico(?: pre ?operatorio| post ?operatorio)?"], "[^\\n]{5,160}");
  if (dx) datos.diagnostico = dx.valor.trim();
  var op = pnCampo(txt, ["(?:operacion|cirugia|procedimiento|intervencion) (?:realizad[ao]|efectuad[ao])", "procedimiento", "operacion"], "[^\\n]{5,200}");
  if (op) datos.operacion = op.valor.trim();
  var pac = pnCampo(String(textoOriginal || ""), ["Paciente", "PACIENTE", "Apellido y nombre", "Nombre"], "[^\\n:]{3,60}");
  if (pac) datos.paciente = pac.valor.replace(/\s+(Edad|DNI|HC|Fecha|Obra).*$/i, "").trim();

  return { datos: datos, evid: evid };
}

// ══════ HORARIO: nocturno / fin de semana / feriado ═════════════
// Devuelve {aplica, motivo} según la fecha y hora de INICIO de la cirugía.
function pnHorario(fechaIso, hora, feriados) {
  if (!fechaIso || !hora) return { aplica: null, motivo: "Falta fecha u hora de inicio" };
  var p = fechaIso.split("-"), hh = hora.split(":");
  var d = new Date(+p[0], +p[1] - 1, +p[2], +hh[0], +hh[1]);
  var h = d.getHours() + d.getMinutes() / 60, dow = d.getDay(); // 0 dom … 6 sáb
  var fer = feriados || pnFeriados();
  // Feriado: de las 7 h del feriado a las 7 h del día siguiente
  var diaFer = new Date(d); if (h < 7) diaFer.setDate(diaFer.getDate() - 1);
  if (fer.indexOf(pnIso(diaFer)) >= 0) return { aplica: true, motivo: "Feriado (" + pnIso(diaFer).split("-").reverse().join("/") + ")" };
  if (h >= 21 || h < 7) return { aplica: true, motivo: "Horario nocturno (" + hora + " h, franja 21 a 7 h)" };
  if (dow === 0) return { aplica: true, motivo: "Fin de semana (domingo)" };
  if (dow === 6 && h >= 12) return { aplica: true, motivo: "Fin de semana (sábado desde las 12 h)" };
  if (dow === 1 && h < 7) return { aplica: true, motivo: "Fin de semana (lunes antes de las 7 h)" };
  var dias = ["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
  return { aplica: false, motivo: "Día y horario hábil (" + dias[dow] + " " + hora + " h)" };
}

// ══════ MOTOR: datos → adicionales ═══════════════════════════════
// overrides: {clave: true|false} — decisión manual que pisa lo detectado.
function pnEvaluar(datos, overrides, opts) {
  datos = datos || {}; overrides = overrides || {}; opts = opts || {};
  var codInfo = (datos.codigos || []).map(function(c){ return (typeof nunBuscar === "function" && nunBuscar(c)) || { codigo: c, texto: "", complejidad: null }; });
  var cod = codInfo[0] || null;
  var txtCod = pnNorm(codInfo.map(function(x){ return x.texto; }).join(" "));
  var compl = datos.complejidad || (cod && cod.complejidad) || null;
  var items = [];
  function add(it) {
    if (overrides[it.clave] === true || overrides[it.clave] === false) { it.manual = true; it.aplica = overrides[it.clave]; }
    items.push(it);
  }

  // ── Primaria 3: Reintervención +30%
  var reEsp = /revision|recambio|reconversion|segundo tiempo|retiro|extraccion de|pseudoartrosis|seudoartrosis|infectad|recidiva/.test(txtCod);
  add({ clave: "reint", norma: "NP 3", titulo: "Reintervención (recidiva o complicación)", pct: 30,
    aplica: !!datos.reintervencion && !reEsp,
    detalle: datos.reintervencion ? (reEsp ? "El código ya contempla la revisión/reintervención en su texto → no corresponde el +30%." : "El protocolo describe una reintervención; el +30% va sobre la complejidad original.") : "No se detectó reintervención." });

  // ── Primaria 4: Injerto óseo
  var injEsp = /injerto|aloinjerto|autoinjerto|sustituto|relleno oseo|banco de tejidos/.test(txtCod);
  var INJ = { autologo: { pct: 25, t: "autólogo" }, banco: { pct: 15, t: "de Banco de Tejidos" }, sustituto: { pct: 5, t: "sustituto óseo" } };
  var tipoInj = overrides.injTipo || datos.injerto || null;
  add({ clave: "injerto", norma: "NP 4", titulo: "Injerto óseo" + (tipoInj ? " " + INJ[tipoInj].t : ""), pct: tipoInj ? INJ[tipoInj].pct : 0,
    aplica: !!tipoInj && !injEsp, tipoInj: tipoInj,
    detalle: tipoInj ? (injEsp ? "El texto del código ya incluye el injerto → no corresponde adicional." : "Injerto " + INJ[tipoInj].t + " no especificado en el código: +" + INJ[tipoInj].pct + "%.") : "No se detectó injerto óseo." });

  // ── Primaria 2: Doble vía / segunda patología
  add({ clave: "doblevia", norma: "NP 2b/2d", titulo: "Doble vía o 2ª patología en el mismo acto", pct: 50,
    aplica: !!datos.dobleVia && (datos.codigos || []).length <= 1, revisar: true,
    detalle: datos.dobleVia ? ((datos.codigos || []).length > 1 ? "Hay más de un código: si son intervenciones múltiples (NP 2a) se facturan al 100% c/u, no +50%. Revisar." : "Se detectó doble vía / bilateralidad. Si es la misma patología por doble vía, mismo tiempo quirúrgico: +50%. Si es bilateral por patologías distintas, cada lado al 100% (NP 2a). Confirmar.") : "No se detectó doble vía ni bilateralidad." });

  // ── Secundarias 1, 2 y 3 (emergencia no acumula con 1 ni 2)
  var edadAp = datos.edad != null ? (datos.edad <= 10 || datos.edad > 65) : null;
  var hor = pnHorario(datos.fecha, datos.horaInicio, opts.feriados);
  var itEdad = { clave: "edad", norma: "NS 1", titulo: "Edad extrema (≤10 o >65 años)", pct: 20, aplica: !!edadAp,
    detalle: datos.edad == null ? "No se encontró la edad del paciente — cargala a mano." : "Paciente de " + datos.edad + " años → " + (edadAp ? "corresponde." : "no corresponde.") };
  var itHor = { clave: "horario", norma: "NS 2", titulo: "Nocturno / fin de semana / feriado", pct: 20, aplica: !!hor.aplica, detalle: hor.motivo };
  var itEme = { clave: "emergencia", norma: "NS 3", titulo: "Cirugía de emergencia", pct: 20, aplica: !!datos.emergencia,
    detalle: datos.emergencia ? "El protocolo indica urgencia/emergencia. Debe ser cirugía que no podía postergarse (riesgo de vida, viabilidad o función del miembro)." : "No se detectó carácter de emergencia." };
  add(itEdad); add(itHor); add(itEme);
  if (itEme.aplica && (itEdad.aplica || itHor.aplica)) {
    var sumaOtras = (itEdad.aplica ? 20 : 0) + (itHor.aplica ? 20 : 0);
    if (sumaOtras >= 20) {
      itEme.excluida = true;
      itEme.detalle += " No acumula con NS 1 ni NS 2: se toma " + (sumaOtras > 20 ? "edad + horario (+40%), que es mayor." : "la otra norma (mismo +20%).");
    }
  }

  // ── Secundaria 4: Radioscopía +5%
  add({ clave: "radio", norma: "NS 4", titulo: "Uso de radioscopía", pct: 5, aplica: !!datos.radioscopia,
    detalle: datos.radioscopia ? "Se usó radioscopía/intensificador: +5%." : "No se menciona radioscopía." });

  // ── Total de recargos sobre el código
  var total = 0;
  items.forEach(function(it){ if (it.aplica && !it.excluida) total += it.pct; });

  // ── Ayudantes (se facturan aparte: +20% del valor del cirujano c/u)
  var ayEsperados = compl ? (compl <= 4 ? 1 : 2) : null;
  var ayudantes = { cantidad: datos.ayudantes || 0, esperados: ayEsperados,
    detalle: compl ? "Complejidad " + compl + " → " + ayEsperados + " ayudante" + (ayEsperados > 1 ? "s" : "") + " (cada uno factura el 20% del valor del cirujano)." : "Sin código/complejidad no se puede saber cuántos ayudantes corresponden." };
  if (compl && datos.ayudantes > ayEsperados) ayudantes.alerta = "El protocolo tiene " + datos.ayudantes + " ayudantes y la complejidad admite " + ayEsperados + ": el excedente requiere pedido fundado a la OS.";

  return { items: items, totalPct: total, codigo: cod, codigos: codInfo, complejidad: compl, ayudantes: ayudantes, horario: hor };
}

// Compara lo esperado con lo facturado (en % de recargo sobre el código).
function pnComparar(totalPct, facturadoPct) {
  if (facturadoPct === "" || facturadoPct == null || isNaN(+facturadoPct)) return null;
  var dif = totalPct - (+facturadoPct);
  if (Math.abs(dif) < 0.01) return { tipo: "ok", txt: "Facturado correcto (+" + totalPct + "%)." };
  if (dif > 0) return { tipo: "falta", txt: "Faltó facturar +" + dif + "% (corresponde +" + totalPct + "%, se facturó +" + (+facturadoPct) + "%)." };
  return { tipo: "exceso", txt: "Se facturó " + (-dif) + "% de más (corresponde +" + totalPct + "%, se facturó +" + (+facturadoPct) + "%). Riesgo de débito." };
}

// ── OCR (capturas de pantalla / fotos) con Tesseract.js, cargado bajo demanda (navegador)
var PN_TESS_SRC = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";
var pnTessWorker = null;
function pnCargarTesseract() {
  if (window.Tesseract) return Promise.resolve();
  return new Promise(function(ok, ko) {
    var sc = document.createElement("script");
    sc.src = PN_TESS_SRC; sc.onload = ok; sc.onerror = function(){ ko(new Error("no se pudo cargar el lector de texto (OCR) — revisá la conexión")); };
    document.head.appendChild(sc);
  });
}
// pnOcrProgreso: si se define una función, recibe (estado, 0..1) mientras lee (la usa la app).
var pnOcrProgreso = null;
async function pnOcrWorker() {
  await pnCargarTesseract();
  if (!pnTessWorker) pnTessWorker = await Tesseract.createWorker("spa", 1, {
    logger: function(m) { if (typeof pnOcrProgreso === "function" && m) pnOcrProgreso(m.status || "", m.progress || 0); }
  });
  return pnTessWorker;
}
// Imagen/canvas → canvas agrandado en escala de grises (mejora mucho el OCR de capturas chicas)
// opts.maxW: achica fotos grandes del celular (4000 px tardan mucho en el OCR).
// opts.contraste: estira el histograma (fotos de pantalla con brillo/reflejo).
async function pnPrepararImagen(src, opts) {
  opts = opts || {};
  var img = src;
  if (src instanceof Blob) {
    img = await new Promise(function(ok, ko) {
      var im = new Image(); im.onload = function(){ ok(im); }; im.onerror = function(){ ko(new Error("imagen inválida")); };
      im.src = URL.createObjectURL(src);
    });
  }
  var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  var k = w < 1600 ? Math.min(3, 1600 / w) : 1;
  if (opts.maxW && w * k > opts.maxW) k = opts.maxW / w;
  var cv = document.createElement("canvas");
  cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  var cx = cv.getContext("2d");
  cx.imageSmoothingQuality = "high";
  cx.drawImage(img, 0, 0, cv.width, cv.height);
  var px = cx.getImageData(0, 0, cv.width, cv.height), dd = px.data;
  for (var i = 0; i < dd.length; i += 4) { var g = 0.299 * dd[i] + 0.587 * dd[i+1] + 0.114 * dd[i+2]; dd[i] = dd[i+1] = dd[i+2] = g; }
  if (opts.contraste) {
    // percentiles 2 % y 98 % → 0..255
    var hist = new Array(256).fill(0), n = dd.length / 4, acc = 0, lo = 0, hi = 255, j;
    for (j = 0; j < dd.length; j += 4) hist[dd[j] | 0]++;
    for (j = 0; j < 256; j++) { acc += hist[j]; if (acc >= n * 0.02) { lo = j; break; } }
    for (acc = 0, j = 255; j >= 0; j--) { acc += hist[j]; if (acc >= n * 0.02) { hi = j; break; } }
    if (hi - lo > 20) for (j = 0; j < dd.length; j += 4) { var v = (dd[j] - lo) * 255 / (hi - lo); v = v < 0 ? 0 : v > 255 ? 255 : v; dd[j] = dd[j+1] = dd[j+2] = v; }
  }
  cx.putImageData(px, 0, 0);
  return cv;
}

// ══════════════════════════════════════════════════════════════════
// PLANILLA DE CIRUGÍAS (la del generador de órdenes)
// "Cirugias" → hoja "Respuestas de formulario 1". El formulario se escribió en dos
// bloques de columnas: B..T (viejo) y W..AM (actual). Se toma el que tenga paciente.
// ══════════════════════════════════════════════════════════════════
var PN_CX_SHEET_ID = "1VYIarOpfCgqinj5Uy2dAYCSsx6c5GL9J7YbAYKvCbdk";
var PN_CX_SHEET = "Respuestas de formulario 1";
var PN_BLOQUE_NUEVO = { paciente:22, entidad:23, afiliado:24, dx:25, materiales:26, nn:27, nun:28, fecha:29, dr:30, dni:31, edad:33, lado:34, obs:38 };
var PN_BLOQUE_VIEJO = { paciente:1, entidad:2, afiliado:3, dx:4, materiales:5, nn:6, nun:7, dni:8, dr:9, fecha:10, edad:12, lado:13, obs:19 };

var PN_MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
// "6/11/2025", "6 11 2025", "25/11", "20/11/25", "18 noviembre", "13 de noviembre", "11/11/2025 URGENTE!"
function pnFechaLibre(s, ref) {
  var t = pnNorm(s), y0 = ref ? ref.getFullYear() : new Date().getFullYear(), m;
  var arma = function(d, mes, y) {
    if (y == null) { y = y0; if (ref && mes < ref.getMonth() - 6) y++; }
    if (y < 100) y += 2000;
    var f = new Date(y, mes, d);
    return f.getMonth() === mes ? pnIso(f) : "";
  };
  if ((m = t.match(/(\d{1,2})\s*[\/\-. ]\s*(\d{1,2})\s*[\/\-. ]\s*(\d{2,4})/))) return arma(+m[1], +m[2] - 1, +m[3]);
  if ((m = t.match(/(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\b/))) return arma(+m[1], +m[2] - 1, null);
  if ((m = t.match(/(\d{1,2})\s*(?:de\s+)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\s*(?:de\s*)?(\d{4}))?/))) {
    var mi = m[2] === "setiembre" ? 8 : PN_MESES.indexOf(m[2]);
    return arma(+m[1], mi, m[3] ? +m[3] : null);
  }
  return "";
}

// Texto de la columna "NUN + % adicional" → códigos, % pedido y qué conceptos menciona
function pnPedidoParse(txt) {
  var t = pnNorm(txt), pct = 0, m, re = /(\d{1,3}(?:[.,]\d+)?)\s*%|%\s*(\d{1,3})/g;
  while ((m = re.exec(t))) pct += parseFloat((m[1] || m[2]).replace(",", "."));
  return {
    codigos: pnParsear(txt).datos.codigos || [],
    pct: pct,
    x2: /\bx\s?2\b|ambas|ambos|bilateral/.test(t),
    conc: { edad: /edad|extrema/.test(t), rx: /\brx\b|radiosc|intensif|\brayos\b/.test(t), injerto: /injerto|banco|sustituto/.test(t),
            urg: /urgen|emergen/.test(t), doble: /doble|2 vias|dos vias|abordaje/.test(t), reint: /reinterv|recidiva|complicacion/.test(t),
            horario: /noctur|feriado|fin de semana|sabado|domingo/.test(t) }
  };
}

// Fila de la planilla (array de celdas en texto) → registro
function pnFilaPlanilla(cel, idx) {
  var B = (cel[PN_BLOQUE_NUEVO.paciente] || "").trim() ? PN_BLOQUE_NUEVO : PN_BLOQUE_VIEJO;
  var g = function(k){ return String(cel[B[k]] == null ? "" : cel[B[k]]).trim(); };
  var r = { idx: idx, marca: String(cel[0] || ""), paciente: g("paciente"), entidad: g("entidad"), afiliado: g("afiliado"), dx: g("dx"),
    materiales: g("materiales"), nn: g("nn"), nunTxt: g("nun"), fechaTxt: g("fecha"), dr: g("dr"), dni: g("dni"), lado: g("lado"), obs: g("obs") };
  if (!r.paciente || /^apellido y nombre/i.test(r.paciente)) return null;
  var ref = pnParseFecha(r.marca);
  r.fecha = pnFechaLibre(r.fechaTxt, ref);
  var e = parseInt(g("edad"), 10); r.edad = isNaN(e) || e > 110 ? null : e;
  var ped = pnPedidoParse(r.nunTxt);
  r.codigos = ped.codigos; r.pedidoPct = ped.pct; r.pedidoConc = ped.conc; r.x2 = ped.x2;
  return r;
}

// Registro de planilla → datos base para el motor (+ de dónde salió cada uno)
function pnBaseDesdeFila(r) {
  var b = { paciente: r.paciente, edad: r.edad, codigos: r.codigos.slice(), fecha: r.fecha }, ev = {};
  if (r.edad != null) ev.edad = "edad " + r.edad;
  if (r.codigos.length) ev.codigos = r.nunTxt;
  var todo = pnNorm([r.dx, r.fechaTxt, r.obs, r.nunTxt].join(" | "));
  var mat = pnNorm(r.materiales + " | " + r.dx);
  if (/urgen|emergen/.test(todo)) { b.emergencia = true; ev.emergencia = "marcada URGENTE en la orden"; }
  if (/aloinjerto|banco de (hueso|tejido)|injerto (oseo )?(de )?banco|hueso (de )?banco|chips? (oseos? )?(de )?banco/.test(mat) && !/aloinjerto de tendon/.test(mat)) { b.injerto = "banco"; ev.injerto = "materiales: " + r.materiales; }
  else if (/injerto (oseo )?autologo|autoinjerto oseo|cresta iliaca/.test(mat)) { b.injerto = "autologo"; ev.injerto = "materiales: " + r.materiales; }
  else if (/sustituto|hidroxiapatita|fosfato (tri)?calcico|sulfato de calcio|\bdbm\b|matriz osea|chronos|cerament|biovidrio/.test(mat)) { b.injerto = "sustituto"; ev.injerto = "materiales: " + r.materiales; }
  if (/doble (abordaje|via|incision)|dos (abordajes|vias)/.test(todo) && !r.x2) { b.dobleVia = true; ev.dobleVia = r.nunTxt; }
  if (/\bre ?-?ruptura|rerruptura|recidiva|reinterv|revision|recambio|infeccion (protesica|de protesis|del material)|aflojamiento|pseudoartrosis|seudoartrosis|refractura/.test(pnNorm(r.dx))) r.reintSosp = true; // solo como observación: se confirma con el protocolo
  if (r.pedidoConc.rx) { b.radioscopia = true; ev.radioscopia = "la orden pide +5% rx (confirmar en el protocolo)"; }
  return { base: b, baseEvid: ev };
}

// Evalúa una fila: lo que corresponde según la planilla vs lo pedido
function pnEvaluarFila(r) {
  var bb = pnBaseDesdeFila(r), res = pnEvaluar(bb.base, {}), notas = [], c = r.pedidoConc;
  var it = {}; res.items.forEach(function(x){ it[x.clave] = x; });
  if (r.edad != null) {
    if (c.edad && !it.edad.aplica) notas.push("Pidió edad extrema con " + r.edad + " años: corresponde solo hasta 10 o MAYORES de 65.");
    if (!c.edad && it.edad.aplica && !(it.emergencia.aplica && c.urg)) notas.push("Paciente de " + r.edad + " años: corresponde +20% edad extrema y no figura.");
  } else if (c.edad) notas.push("Pidió edad extrema pero la orden no tiene la edad.");
  if (it.emergencia.aplica && !c.urg && !it.emergencia.excluida && !c.edad) notas.push("Orden marcada URGENTE: puede corresponder +20% emergencia (si cumple la definición del NUN).");
  if (c.urg && c.edad) notas.push("Pidió urgencia y edad extrema juntas: no son acumulables (NS 3).");
  if (bb.base.injerto && !c.injerto && it.injerto.aplica) notas.push("Materiales con injerto (" + bb.base.injerto + "): puede corresponder +" + it.injerto.pct + "%.");
  var txCod = pnNorm(res.codigos.map(function(x){ return x.texto; }).join(" "));
  if (r.reintSosp && !c.reint && !/revision|recambio|reconversion|segundo tiempo|infectad|recidiva|biopsia|punci/.test(txCod)) notas.push("El diagnóstico sugiere reintervención: si lo es, corresponde +30% (NP 3). Confirmar con el protocolo.");
  if (c.reint && !r.reintSosp) notas.push("Pidió reintervención: confirmar en el protocolo que sea revisión de recidiva o complicación.");
  if (r.x2) notas.push("Bilateral / x2: cada lado se factura al 100% (NP 2a), no +50%.");
  if (!r.codigos.length) notas.push("Sin código NUN reconocible en la orden.");
  if (c.horario) notas.push("Pidió recargo horario: confirmar la hora en el protocolo.");
  var cmp = pnComparar(res.totalPct, r.pedidoPct);
  var estado = cmp.tipo === "ok" && !notas.length ? "ok" : (cmp.tipo === "ok" ? "nota" : cmp.tipo);
  return { res: res, esperado: res.totalPct, cmp: cmp, notas: notas, estado: estado };
}

// gviz JSONP (igual que CPSM): la planilla tiene que estar compartida "cualquiera con el link" (navegador)
function pnCargarPlanilla(cb) {
  var cbName = "__pnCx" + Date.now(), done = false;
  var fin = function(x, err) { if (done) return; done = true; clearTimeout(to); window[cbName] = function(){}; var sc0 = document.getElementById(cbName); if (sc0) sc0.remove(); cb(x, err); };
  var to = setTimeout(function(){ fin(null, "La planilla no respondió (15 s)."); }, 15000);
  window[cbName] = function(resp) {
    try {
      if (!resp || resp.status === "error") return fin(null, "Google devolvió error: " + ((resp && resp.errors && resp.errors[0] && resp.errors[0].detailed_message) || "sin acceso — ¿la planilla está compartida con el link?"));
      var txt = function(c) { return c ? String(c.f != null ? c.f : (c.v != null ? c.v : "")) : ""; };
      var filas = [];
      (resp.table.rows || []).forEach(function(row, i) {
        var r = pnFilaPlanilla((row.c || []).map(txt), i + 2);
        if (r) { r.ev = pnEvaluarFila(r); filas.push(r); }
      });
      filas.reverse(); // más nuevas primero
      fin({ filas: filas, ts: Date.now() });
    } catch (e) { fin(null, "No pude interpretar la planilla: " + e.message); }
  };
  var sc = document.createElement("script");
  sc.id = cbName;
  sc.onerror = function(){ fin(null, "No se pudo conectar con Google Sheets."); };
  sc.src = "https://docs.google.com/spreadsheets/d/" + PN_CX_SHEET_ID + "/gviz/tq?sheet=" + encodeURIComponent(PN_CX_SHEET)
    + "&headers=1&tq=" + encodeURIComponent("select *") + "&tqx=out:json;responseHandler:" + cbName + "&_=" + Date.now();
  document.head.appendChild(sc);
}

// OCR de una imagen/canvas → texto (navegador). opts: ver pnPrepararImagen.
async function pnOcrTexto(src, opts) {
  var wk = await pnOcrWorker();
  var r = await wk.recognize(await pnPrepararImagen(src, opts));
  return (r && r.data && r.data.text) || "";
}

// ══════════════════════════════════════════════════════════════════
// REVISIÓN PREVIA — lo que ve el médico en la app del celular
// La pregunta no es "¿se facturó bien?" sino "¿lo que está escrito alcanza para
// que el auditor de la OS no debite?". Devuelve hallazgos con nivel:
//   falta       → dato que tiene que estar en el protocolo y no está
//   justificar  → hay un adicional pero el texto no lo sostiene ante una auditoría
//   plata       → adicional que corresponde (o que se cobra si se documenta)
//   revisar     → dudas, incoherencias, posible error de lectura
//   ok          → está bien documentado
// La app sugiere frases para documentar lo que PASÓ, nunca para agregar lo que no pasó.
// ══════════════════════════════════════════════════════════════════
var PN_NIVELES = ["falta", "justificar", "plata", "revisar", "ok"];

// Hay alguna coincidencia NO negada de los patrones
function pnMenciona(txt, patrones) { return !!pnBuscarTermino(txt, patrones); }
function pnCuenta(txt, re) { var m = txt.match(new RegExp(re.source, "g")); return m ? m.length : 0; }

// Lado operado según el texto: "der" | "izq" | "bilateral" | null
function pnLado(txt) {
  var b = /\bbilateral\b|ambos lados|ambas (rodillas|caderas|manos|munecas|piernas)/.test(txt);
  if (b) return "bilateral";
  var d = /\bderech[oa]s?\b|\bder\.|\(d\)/.test(txt), i = /\bizquierd[oa]s?\b|\bizq\.|\(i\)/.test(txt);
  if (d && i) return "ambos";
  return d ? "der" : (i ? "izq" : null);
}

// Códigos con forma NUN que NO existen en la 6ª ed. (¿mal leídos por el OCR o mal escritos?)
function pnCodigosInexistentes(txt) {
  var out = [], re = /\b(co|ms|pc|ro|pp)\s?[.\-]?\s?(\d{2})\s?[.\-]?\s?(\d{2})\b/g, m;
  if (typeof NUN_INDEX === "undefined") return out;
  while ((m = re.exec(txt))) {
    var c = m[1].toUpperCase() + "." + m[2] + "." + m[3];
    if (!NUN_INDEX[c] && out.indexOf(c) < 0) out.push(c);
  }
  return out;
}

function pnDni(txt) {
  var m = txt.match(/\bd\.?\s?n\.?\s?i\.?\s*(?:n[°º.ro]*\s*)?[:\-]?\s*(\d{1,2}\.?\d{3}\.?\d{3})\b/);
  return m ? m[1].replace(/\D/g, "") : "";
}

function pnDiasEntre(isoA, isoB) {
  if (!isoA || !isoB) return null;
  var a = isoA.split("-"), b = isoB.split("-");
  return Math.round((new Date(+a[0], +a[1] - 1, +a[2]) - new Date(+b[0], +b[1] - 1, +b[2])) / 86400000);
}

// texto: lo leído del protocolo. opts: { fila (registro de la planilla, ver pnFilaPlanilla), feriados, hoy (Date) }
function pnRevisar(texto, opts) {
  opts = opts || {};
  var fila = opts.fila || null;
  var p = pnParsear(texto || ""), d = {}, ev = p.evid, k;
  for (k in p.datos) d[k] = p.datos[k];
  var txt = pnNorm(pnArreglarOcr(texto || ""));
  var H = [];
  function add(nivel, clave, titulo, detalle, sugerencia) { H.push({ nivel: nivel, clave: clave, titulo: titulo, detalle: detalle || "", sugerencia: sugerencia || "" }); }

  // Lo que falta en el protocolo pero está en la orden: se usa para calcular (y se avisa)
  var deLaOrden = {};
  if (fila) {
    if (d.edad == null && fila.edad != null) { d.edad = fila.edad; deLaOrden.edad = true; }
    if (!(d.codigos || []).length && (fila.codigos || []).length) { d.codigos = fila.codigos.slice(); deLaOrden.codigos = true; }
    if (!d.fecha && fila.fecha) { d.fecha = fila.fecha; deLaOrden.fecha = true; }
  }
  var res = pnEvaluar(d, {}, { feriados: opts.feriados });
  var it = {}; res.items.forEach(function(x){ it[x.clave] = x; });
  var txCod = pnNorm(res.codigos.map(function(c){ return c.texto || ""; }).join(" "));
  var region = res.codigo ? res.codigo.codigo.slice(0, 2) : null;

  // ── 1. Datos que tienen que estar
  if (!d.fecha) add("falta", "fecha", "Falta la fecha de la cirugía", "Sin fecha no se puede saber si fue fin de semana o feriado.", "Fecha de cirugía: dd/mm/aaaa");
  else if (deLaOrden.fecha) add("revisar", "fecha", "La fecha no se leyó en el protocolo", "Se tomó la fecha estimada de la orden (" + d.fecha.split("-").reverse().join("/") + "). Verificá que el protocolo tenga la fecha real.");
  if (!d.horaInicio) add("falta", "horaInicio", "Falta la hora de inicio", "Sin hora de inicio no se puede cobrar nocturno / fin de semana / feriado (+20%).", "Hora de inicio: hh:mm");
  if (!d.horaFin) add("revisar", "horaFin", "No figura la hora de finalización", "Conviene que conste inicio y fin: el auditor la usa para validar el horario.", "Hora de finalización: hh:mm");
  if (d.horaInicio && d.horaFin) {
    var hi = d.horaInicio.split(":"), hf = d.horaFin.split(":");
    var dur = ((+hf[0] * 60 + +hf[1]) - (+hi[0] * 60 + +hi[1]) + 1440) % 1440;
    if (dur > 10 * 60) add("revisar", "horas", "Duración rara: " + Math.floor(dur / 60) + " h " + (dur % 60) + " min", "Inicio " + d.horaInicio + " → fin " + d.horaFin + ". ¿Están bien escritas (o bien leídas)?");
  }
  if (d.edad == null) add("falta", "edad", "Falta la edad o la fecha de nacimiento", "Hasta 10 años o más de 65 corresponde +20% (edad extrema).", "Edad: __ años");
  else if (deLaOrden.edad) add("revisar", "edad", "La edad no está en el protocolo", "Se tomó de la orden (" + d.edad + " años). Si el auditor no la ve en la historia clínica, puede objetar la edad extrema.");
  if (!d.diagnostico) add("falta", "diagnostico", "No encontré el diagnóstico", "Escribilo con la etiqueta “Diagnóstico:” — es lo primero que mira el auditor para validar el código.", "Diagnóstico: ");
  var hayDescripcion = !!d.operacion || /\b(descripcion|tecnica( quirurgica| operatoria)?|procedimiento|se realiza|se procede|se efectua|se coloca)\b/.test(txt);
  if (!hayDescripcion) add("falta", "descripcion", "No encontré la descripción de la técnica", "El protocolo tiene que describir qué se hizo (abordaje, gestos, implantes). Sin eso el código no se sostiene.");
  var lado = pnLado(txt);
  if (!lado && region !== "CO" && !/\bcolumna|lumbar|cervical|dorsal|vertebra/.test(txt)) add("falta", "lado", "Falta el lado operado", "Indicá derecho, izquierdo o bilateral. Es una causa frecuente de débito.", "Lado: derecho / izquierdo");
  if (!/\bcirujan[oa]\b/.test(txt)) add("revisar", "cirujano", "No figura el cirujano", "Conviene que conste “Cirujano: Dr. …”.");
  if (!/anestesi/.test(txt)) add("revisar", "anestesia", "No figura la anestesia", "Tipo de anestesia y anestesiólogo.");

  // ── 2. Código NUN
  var malos = pnCodigosInexistentes(txt);
  if (malos.length) add("revisar", "codigos", "Código que no existe en el NUN 6ª ed.: " + malos.join(", "), "¿Está mal escrito o la foto se leyó mal? Revisalo.");
  if (!(d.codigos || []).length) add("revisar", "codigos", "No figura el código NUN", "Sin código no puedo saber si el injerto o la reintervención ya están incluidos ni cuántos ayudantes corresponden.");
  else if (deLaOrden.codigos) add("ok", "codigos", "Código de la orden: " + d.codigos.join(", "), "No está escrito en el protocolo; se usó el de la planilla de Cirugías.");
  else add("ok", "codigos", "Código: " + res.codigos.map(function(c){ return c.codigo + (c.complejidad ? " (C" + c.complejidad + ")" : ""); }).join(", "), res.codigos.map(function(c){ return c.texto; }).filter(Boolean).join(" · "));

  // ── 3. Adicionales
  // Emergencia (NS 3): no alcanza con escribir "urgencia"
  if (d.emergencia) {
    var just = /riesgo|viabilidad|compromiso (vascular|neurologico|cutaneo|de partes blandas)|expuesta|compartimental|luxacion|isquemia|hemorragi|sangrado|sepsis|septic|politrauma|impostergable|no (se )?(puede|podia|admite|admitia) (postergar|diferir|demorar)|no admite (demora|postergacion)|inmediat|deficit (neurologico|motor)|cauda equina|absceso|necrosis|perdida de (la )?(funcion|reduccion)/.test(txt);
    if (ev.programada) add("revisar", "emergencia", "Dice urgencia y también programada", "Se contradice: el auditor va a rechazar el +20% de emergencia. Dejá uno solo.");
    if (!just) add("justificar", "emergencia", "Urgencia sin justificar (+20%)", "El NUN solo paga emergencia si la cirugía no podía postergarse por riesgo de vida, de viabilidad o de función del miembro. Si fue así, escribí el motivo; si no, no la cobres.", "Cirugía de urgencia por [motivo], que no admitía postergación por riesgo de [vida / viabilidad / función] del miembro.");
    else if (!it.emergencia.excluida) add("plata", "emergencia", "Emergencia +20% — bien justificada", ev.emergencia || "");
    if (it.emergencia.excluida && just) add("plata", "emergencia", "Urgencia: no se suma a edad/horario", it.emergencia.detalle);
  }
  if (it.edad.aplica) add("plata", "edad", "Edad extrema +20%", "Paciente de " + d.edad + " años (corresponde hasta 10 o más de 65).");
  if (it.horario.aplica) add("plata", "horario", "Horario +20%", res.horario.motivo + ". Asegurate de que la hora de inicio sea la real.");
  // Radioscopía (NS 4)
  if (d.radioscopia) add("ok", "radio", "Radioscopía documentada (+5%)", ev.radioscopia || "");
  else if (/osteosintesis|clavo|placa|tornillo|enclavad|endomedular|kirschner|\bek\b|percutane|reduccion|fijador|fijacion|protesis|artroplastia|vertebroplast|cifoplast|guiad[oa]/.test(txt + " " + txCod))
    add("plata", "radio", "¿Usaste intensificador? +5%", "No se menciona radioscopía. Si la usaste, dejalo escrito: es un +5% que se pierde por no ponerlo.", "Control radioscópico intraoperatorio con intensificador de imágenes.");
  // Injerto (NP 4)
  var injEsp = /injerto|aloinjerto|autoinjerto|sustituto|relleno oseo|banco de tejidos/.test(txCod);
  if (d.injerto) {
    if (injEsp) add("ok", "injerto", "Injerto: ya incluido en el código", "El texto del código ya contempla el injerto: no lleva adicional.");
    else add("plata", "injerto", "Injerto " + { autologo: "autólogo +25%", banco: "de banco +15%", sustituto: "sustituto óseo +5%" }[d.injerto], ev.injerto || "");
    if (d.injerto === "banco" && !/\blote\b|rotulo|sticker|etiqueta|trazabilidad/.test(txt)) add("justificar", "injerto", "Injerto de banco sin lote", "Agregá el lote o rótulo del banco de tejidos (y pegá el sticker en la historia clínica).", "Injerto óseo de banco de tejidos, lote N° ____.");
    if (d.injerto === "autologo" && !/cresta|iliac|peron|tibia|olecranon|radio distal|local/.test(txt)) add("justificar", "injerto", "Injerto autólogo: falta el sitio dador", "Indicá de dónde se tomó (cresta ilíaca, local, etc.).", "Injerto óseo autólogo de [sitio dador].");
  } else if (pnMenciona(txt, [/\binjerto\b/])) {
    add("justificar", "injerto", "Mencionás injerto pero no el tipo", "Cada tipo paga distinto: autólogo +25%, de banco +15%, sustituto óseo +5%.", "Injerto óseo [autólogo de … / de banco de tejidos, lote … / sustituto óseo (marca)].");
  } else if (injEsp) {
    add("justificar", "injerto", "El código incluye injerto y el protocolo no lo describe", "Si el código elegido lleva injerto, el protocolo tiene que mencionarlo.");
  }
  // Reintervención (NP 3)
  if (d.reintervencion) {
    if (!it.reint.aplica) add("ok", "reint", "Reintervención: ya incluida en el código", it.reint.detalle);
    else {
      add("plata", "reint", "Reintervención +30%", ev.reintervencion || "");
      if (!/(cirugia|intervencion|osteosintesis|protesis|artroplastia|operacion|reparacion|plastica) (previa|anterior|original|primaria)|operad[oa] (previamente|hace|el|en|de)|antecedente(s)? de|hace \d+ (dias|semanas|meses|anos)|post ?operatorio de/.test(txt))
        add("justificar", "reint", "Falta la cirugía previa", "Para el +30% tiene que constar qué cirugía tuvo antes (y cuándo) y cuál fue la complicación o recidiva.", "Paciente operado/a el [fecha] de [cirugía], que presenta [complicación / recidiva].");
    }
  }
  // Doble vía / bilateral (NP 2)
  if (d.dobleVia) {
    if (lado === "bilateral" || /\bbilateral\b/.test(txt)) add("revisar", "doblevia", "Cirugía bilateral", "Cada lado se factura al 100% (NP 2a), no +50%. El protocolo tiene que describir los dos lados.");
    else if (pnCuenta(txt, /\b(abordaje|incision|via de abordaje)\b/) < 2) add("justificar", "doblevia", "Doble vía: describí los dos abordajes", "Para el +50% (NP 2b) tienen que constar ambos abordajes en el mismo acto.", "Primer abordaje [anterior/medial…]: … Segundo abordaje [posterior/lateral…]: …");
    else add("plata", "doblevia", "Doble vía +50%", "Verificá que sea la misma patología en el mismo tiempo quirúrgico (si son patologías distintas, cada una al 100%).");
  }
  // Ayudantes
  var ay = res.ayudantes;
  if (!ay.cantidad) add("revisar", "ayudantes", "No figuran ayudantes con nombre", "Si hubo, escribí “Ayudante: Dr. …”: cada uno cobra el 20% del cirujano." + (ay.esperados ? " Esta complejidad admite " + ay.esperados + "." : ""), "Ayudante: Dr. ");
  else if (ay.alerta) add("justificar", "ayudantes", "Más ayudantes de los que admite la complejidad", ay.alerta + " Agregá el motivo en el protocolo.");
  else if (ay.esperados && ay.cantidad < ay.esperados) add("plata", "ayudantes", "Figura " + ay.cantidad + " ayudante; la complejidad admite " + ay.esperados, "Si hubo otro ayudante, que figure con nombre (20% del cirujano c/u).", "2° Ayudante: Dr. ");
  else add("ok", "ayudantes", ay.cantidad + " ayudante" + (ay.cantidad > 1 ? "s" : "") + (ay.esperados ? " — correcto" : " con nombre"), ay.detalle);

  // ── 4. Fecha razonable (error de lectura)
  if (d.fecha && !deLaOrden.fecha) {
    var hoy = opts.hoy || new Date(), dHoy = pnDiasEntre(d.fecha, pnIso(hoy));
    if (dHoy != null && (dHoy > 1 || dHoy < -365)) add("revisar", "fecha", "Fecha rara: " + d.fecha.split("-").reverse().join("/"), "¿Está bien escrita o la foto se leyó mal?");
  }

  // ── 5. Cruce con la orden (planilla de Cirugías)
  var cruce = null;
  if (fila) cruce = pnCruzarFila(fila, d, res, lado, H);

  var cuenta = {}; PN_NIVELES.forEach(function(n){ cuenta[n] = 0; });
  H.forEach(function(h){ cuenta[h.nivel]++; });
  H.sort(function(a, b){ return PN_NIVELES.indexOf(a.nivel) - PN_NIVELES.indexOf(b.nivel); });
  return { datos: d, evid: ev, res: res, lado: lado, hallazgos: H, cuenta: cuenta, totalPct: res.totalPct, fila: fila, cruce: cruce, deLaOrden: deLaOrden };
}

// Orden (planilla) vs protocolo: lo pedido tiene que estar escrito; lo escrito y no pedido se avisa.
function pnCruzarFila(fila, d, res, lado, H) {
  function add(nivel, clave, titulo, detalle) { H.push({ nivel: nivel, clave: "orden-" + clave, titulo: titulo, detalle: detalle || "", sugerencia: "" }); }
  var c = fila.pedidoConc || {}, it = {};
  res.items.forEach(function(x){ it[x.clave] = x; });
  var PED = [
    { k: "rx",      clave: "radio",      t: "radioscopía (+5%)",     doc: !!d.radioscopia },
    { k: "urg",     clave: "emergencia", t: "urgencia (+20%)",       doc: !!d.emergencia },
    { k: "injerto", clave: "injerto",    t: "injerto",               doc: !!d.injerto },
    { k: "reint",   clave: "reint",      t: "reintervención (+30%)", doc: !!d.reintervencion },
    { k: "doble",   clave: "doblevia",   t: "doble vía (+50%)",      doc: !!d.dobleVia }
  ];
  PED.forEach(function(x) {
    if (c[x.k] && !x.doc) {
      // reemplaza la sugerencia genérica ("¿usaste intensificador?") por esta, más fuerte
      for (var i = H.length - 1; i >= 0; i--) if (H[i].clave === x.clave && H[i].nivel === "plata") H.splice(i, 1);
      add("falta", x.k, "La orden pide " + x.t + " y el protocolo no lo dice", "Si no está escrito en el protocolo, la obra social lo debita. Si pasó, agregalo; si no, avisá a la secretaría para sacarlo de la orden.");
    }
    else if (!c[x.k] && it[x.clave] && it[x.clave].aplica && !it[x.clave].excluida) add("plata", x.k, "El protocolo justifica " + x.t + " y la orden no lo pide", "Avisá a la secretaría para que lo sume a la orden.");
  });
  if (c.horario && !it.horario.aplica) add("falta", "horario", "La orden pide recargo horario y la hora del protocolo es hábil", res.horario.motivo + ".");
  else if (!c.horario && it.horario.aplica && !(c.urg && it.emergencia.aplica)) add("plata", "horario", "Corresponde recargo horario y la orden no lo pide", res.horario.motivo + ". Avisá a la secretaría.");
  if (c.edad && d.edad != null && !it.edad.aplica) add("falta", "edad", "La orden pide edad extrema con " + d.edad + " años", "Corresponde solo hasta 10 años o más de 65: lo van a debitar.");
  else if (!c.edad && it.edad.aplica && !(c.urg && it.emergencia.aplica)) add("plata", "edad", "Corresponde edad extrema (+20%) y la orden no la pide", "Paciente de " + d.edad + " años. Avisá a la secretaría.");
  if (fila.edad != null && d.edad != null && Math.abs(fila.edad - d.edad) > 1) add("revisar", "edad2", "Edad distinta: orden " + fila.edad + " / protocolo " + d.edad, "Una de las dos está mal.");
  var cp = (d.codigos || []).slice().sort().join(","), co = (fila.codigos || []).slice().sort().join(",");
  if (cp && co && cp !== co) add("revisar", "codigos", "Código distinto: orden " + fila.codigos.join(", ") + " / protocolo " + d.codigos.join(", "), "La facturación sale con el de la orden: que coincidan.");
  var lo = pnLado(pnNorm(fila.lado || ""));
  if (lo && lado && lo !== lado && lado !== "ambos" && lo !== "ambos") add("revisar", "lado", "Lado distinto: orden “" + fila.lado + "” / protocolo " + ({ der: "derecho", izq: "izquierdo", bilateral: "bilateral" }[lado]), "Revisá cuál es el correcto.");
  return { pedidoPct: fila.pedidoPct, cmp: pnComparar(res.totalPct, fila.pedidoPct) };
}

// ── Planilla: filas de un profesional (por apellido en la columna "Dr:")
function pnFilasDelDr(filas, apellido) {
  var a = pnNorm(apellido || "").replace(/\s+/g, " ").trim();
  if (!a) return filas || [];
  return (filas || []).filter(function(r){ return pnNorm(r.dr).replace(/\s+/g, " ").indexOf(a) >= 0; });
}

// ── ¿A qué fila de la planilla corresponde este protocolo? Devuelve [{fila, score, por}] (mejor primero)
function pnSugerirFilas(texto, datos, filas) {
  var txt = pnNorm(pnArreglarOcr(texto || "")), dni = pnDni(txt);
  var tokP = pnNorm(datos && datos.paciente || "").split(/[^a-z]+/).filter(function(t){ return t.length >= 3; });
  var out = [];
  (filas || []).forEach(function(r) {
    var s = 0, por = [];
    var rd = String(r.dni || "").replace(/\D/g, "");
    if (dni && rd && rd.length >= 7 && rd === dni) { s += 100; por.push("DNI"); }
    var tokR = pnNorm(r.paciente).split(/[^a-z]+/).filter(function(t){ return t.length >= 3; });
    var comunes = tokR.filter(function(t){ return tokP.indexOf(t) >= 0 || (tokP.length === 0 && t.length >= 4 && new RegExp("\\b" + t + "\\b").test(txt)); });
    if (comunes.length) { s += 30 * Math.min(comunes.length, 3); por.push("nombre"); }
    var dd = pnDiasEntre(datos && datos.fecha, r.fecha);
    if (dd != null) {
      if (Math.abs(dd) <= 1) { s += 25; por.push("fecha"); }
      else if (Math.abs(dd) <= 10) s += 10;
      else if (Math.abs(dd) > 60) s -= 30;
    }
    if (s >= 50) out.push({ fila: r, score: s, por: por });
  });
  out.sort(function(a, b){ return b.score - a.score; });
  return out.slice(0, 4);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { pnParsear: pnParsear, pnEvaluar: pnEvaluar, pnHorario: pnHorario, pnComparar: pnComparar, pnFilaPlanilla: pnFilaPlanilla,
    pnEvaluarFila: pnEvaluarFila, pnFechaLibre: pnFechaLibre, pnRevisar: pnRevisar, pnFilasDelDr: pnFilasDelDr, pnSugerirFilas: pnSugerirFilas, pnLado: pnLado };
}
