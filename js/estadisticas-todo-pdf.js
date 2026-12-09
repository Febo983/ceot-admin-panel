// ═══════════════════════════════════════════════════════════════════
// estadisticas-todo-pdf.js — "Todos los datos" del módulo Estadísticas CEOT
// en un solo PDF de tablas (solo admin). Pedido de Marcelo, 09/12/2026:
// "un exportador en PDF que traiga todos los datos que tenemos cargados".
//
// A diferencia del PDF de estadisticas-export.js (una foto de cada pantalla,
// con gráficos), acá van los NÚMEROS completos, en tablas, A4 apaisado:
//   · Qué hay cargado: meses de semilla y meses importados, por tipo.
//   · Consultas: cada año desde 2026 (el más reciente primero, contra el
//     mismo período del año anterior) y 2025 por profesional y mes; total
//     del servicio por mes y año (2017 en adelante).
//   · Cirugías: lo mismo por cirujano; total del servicio por mes y año
//     (2020 en adelante); cobertura (ART / particular / obras sociales) por
//     año; por obra social y por complejidad NUN (meses importados);
//     consultas que terminan en cirugía.
//   · Asignación de turnos y Atención en ventanilla, por año: por secretaria,
//     por profesional, por día de la semana y (turnos) por hora de carga.
// Mismas fuentes que las pantallas (semilla + importado): estConsMatriz,
// estCxMatriz, estCxCoberturaPorMes, estSecDatos. No escribe nada.
// Se carga DESPUÉS de estadisticas-reportes.js (usa estRepEncabezado, estRepN…).
// ═══════════════════════════════════════════════════════════════════

var EST_TODO_LM = 12, EST_TODO_RM = 285, EST_TODO_ALTO = 210, EST_TODO_PIE = 12;

// ── motor de tablas ───────────────────────────────────────────────
// ctx = { doc, y, pag }. Cada página nueva lleva la franja verde arriba.
function estTodoNuevaPagina(ctx) {
  if (ctx.pag > 0) ctx.doc.addPage();
  ctx.pag++;
  var doc = ctx.doc;
  doc.setFillColor(EST_REP_VERDE[0], EST_REP_VERDE[1], EST_REP_VERDE[2]);
  doc.rect(EST_TODO_LM, 8, EST_TODO_RM - EST_TODO_LM, 11, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold"); doc.setFontSize(9.5);
  doc.text("CEOT — ESTADÍSTICAS · TODOS LOS DATOS CARGADOS", EST_TODO_LM + 4, 15);
  doc.setFont("helvetica", "normal"); doc.setFontSize(7.5);
  doc.text("Emitido " + estRepHoy(), EST_TODO_RM - 4, 15, { align: "right" });
  doc.setTextColor(0, 0, 0);
  ctx.y = 27;
}
function estTodoEspacio(ctx, alto) {
  if (ctx.y + alto > EST_TODO_ALTO - EST_TODO_PIE) { estTodoNuevaPagina(ctx); return true; }
  return false;
}
// Título de sección grande (arranca en página nueva si no entra con algo debajo).
function estTodoSeccion(ctx, txt) {
  estTodoEspacio(ctx, 40);
  var doc = ctx.doc;
  doc.setFont("helvetica", "bold"); doc.setFontSize(13);
  doc.setTextColor(EST_REP_VERDE[0], EST_REP_VERDE[1], EST_REP_VERDE[2]);
  doc.text(txt.toUpperCase(), EST_TODO_LM, ctx.y);
  doc.setDrawColor(EST_REP_VERDE[0], EST_REP_VERDE[1], EST_REP_VERDE[2]);
  doc.setLineWidth(0.6); doc.line(EST_TODO_LM, ctx.y + 1.8, EST_TODO_RM, ctx.y + 1.8); doc.setLineWidth(0.2);
  doc.setTextColor(0, 0, 0);
  ctx.y += 9;
}
function estTodoNota(ctx, txt) {
  var doc = ctx.doc;
  doc.setFont("helvetica", "italic"); doc.setFontSize(7); doc.setTextColor(110, 110, 110);
  var lineas = doc.splitTextToSize(txt, EST_TODO_RM - EST_TODO_LM);
  estTodoEspacio(ctx, lineas.length * 3.2 + 2);
  doc.text(lineas, EST_TODO_LM, ctx.y);
  doc.setTextColor(0, 0, 0);
  ctx.y += lineas.length * 3.2 + 3;
}
// cols: [{ t: "Ene", w: 15, a: "r" }]; filas: [{ c: [...celdas], tot: bool }]
// La primera columna se alinea a la izquierda salvo que diga otra cosa. Si la
// tabla no entra en la página, sigue en la siguiente con el encabezado repetido.
function estTodoTabla(ctx, titulo, cols, filas, nota) {
  var doc = ctx.doc, RH = 5.4;
  var ancho = cols.reduce(function (s, c) { return s + c.w; }, 0);
  var escala = ancho > (EST_TODO_RM - EST_TODO_LM) ? (EST_TODO_RM - EST_TODO_LM) / ancho : 1;
  var xs = [], x = EST_TODO_LM;
  cols.forEach(function (c) { xs.push(x); x += c.w * escala; });

  function cabecera(cont) {
    doc.setFont("helvetica", "bold"); doc.setFontSize(9.5);
    doc.setTextColor(EST_REP_VERDE[0], EST_REP_VERDE[1], EST_REP_VERDE[2]);
    doc.text(titulo + (cont ? " (continúa)" : ""), EST_TODO_LM, ctx.y);
    ctx.y += 4.6;
    doc.setFillColor(232, 228, 214);
    doc.rect(EST_TODO_LM, ctx.y - 3.6, x - EST_TODO_LM, RH, "F");
    doc.setFontSize(7); doc.setTextColor(60, 60, 60);
    cols.forEach(function (c, i) { estTodoCelda(doc, c.t, xs[i], c.w * escala, ctx.y, c.a || (i ? "r" : "l")); });
    doc.setTextColor(0, 0, 0);
    ctx.y += RH;
  }
  // Si la tabla entera entra en una hoja pero no en lo que queda de esta,
  // empieza en la siguiente (no se parte ni deja una fila suelta).
  var altoTodo = 4.6 + RH * (filas.length + 1) + 4;
  var util = EST_TODO_ALTO - EST_TODO_PIE - 27;
  if (altoTodo <= util) estTodoEspacio(ctx, altoTodo);
  else estTodoEspacio(ctx, 4.6 + RH * 4 + 4);
  cabecera(false);
  filas.forEach(function (f, n) {
    if (estTodoEspacio(ctx, RH)) cabecera(true);
    if (f.tot) { doc.setFillColor(238, 242, 234); doc.rect(EST_TODO_LM, ctx.y - 3.6, x - EST_TODO_LM, RH, "F"); }
    else if (n % 2) { doc.setFillColor(248, 247, 242); doc.rect(EST_TODO_LM, ctx.y - 3.6, x - EST_TODO_LM, RH, "F"); }
    doc.setFont("helvetica", f.tot ? "bold" : "normal"); doc.setFontSize(7.4);
    f.c.forEach(function (v, i) {
      if (i === 0 && !f.tot) doc.setFont("helvetica", "bold");
      estTodoCelda(doc, v, xs[i], cols[i].w * escala, ctx.y, cols[i].a || (i ? "r" : "l"));
      if (i === 0 && !f.tot) doc.setFont("helvetica", "normal");
    });
    ctx.y += RH;
  });
  doc.setDrawColor(EST_REP_VERDE[0], EST_REP_VERDE[1], EST_REP_VERDE[2]);
  doc.line(EST_TODO_LM, ctx.y - 3.6, x, ctx.y - 3.6);
  ctx.y += 2.5;
  if (nota) estTodoNota(ctx, nota);
  ctx.y += 3;
}
function estTodoCelda(doc, v, x, w, y, a) {
  var s = (v == null) ? "" : String(v);
  if (a === "r") doc.text(s, x + w - 1.2, y, { align: "right" });
  else if (a === "c") doc.text(s, x + w / 2, y, { align: "center" });
  else doc.text(s, x + 1.2, y);
}

// ── helpers de datos ──────────────────────────────────────────────
function estTodoPct(x, base) { return base ? estPct(x / base) : "—"; }
function estTodoDelta(cur, prev) {
  if (prev == null || !prev || cur == null) return "—";
  var p = Math.round((cur - prev) / prev * 100);
  return (p > 0 ? "+" : "") + p + "%";
}
function estTodoLabelMedico(k) {
  var m = EST_MEDICOS.filter(function (x) { return x.key === k; })[0];
  if (m) return m.label;
  if (k === "SIN ASIGNAR") return "Sin asignar";
  return estExpNombreLindo(k);
}
function estTodoColsMeses(nombreCol, anchoNombre, extra) {
  var cols = [{ t: nombreCol, w: anchoNombre, a: "l" }];
  EST_MESES_CORTO.forEach(function (m) { cols.push({ t: m, w: 15 }); });
  return cols.concat(extra || []);
}
function estTodoCeldasMeses(row) {
  var out = [];
  for (var m = 0; m < 12; m++) out.push(row && row[m] != null ? estRepN(row[m]) : "—");
  return out;
}

// Años a incluir (desde 2026), el más reciente primero. Si se pasa tipo, solo
// los que tienen algún dato de ese tipo (2026 siempre).
function estTodoAnios(tipo) {
  return estAniosConDatos(tipo).slice().reverse();
}
// Tabla persona × mes de un año (consultas o cirugías), con el mismo período
// del año anterior al lado, como la pantalla. meses = meses del año con dato.
function estTodoMatriz2026(ctx, titulo, colNombre, mat, prev2025, nota, anio) {
  var A = anio || EST_ANIO_BASE, AP = A - 1;
  var totMes = estTotalPorMes(mat);
  var meses = estMesesConDato(totMes);
  var n = meses.length ? meses[meses.length - 1] + 1 : 0;
  var filas = Object.keys(mat).map(function (k) {
    var row = mat[k], tot = estSum(row);
    var p = prev2025 && prev2025[k] ? estSumHasta(prev2025[k], n) : null;
    return { k: k, row: row, tot: tot, p: p };
  }).filter(function (f) { return f.tot > 0; }).sort(function (a, b) { return b.tot - a.tot; });
  var t25 = 0, hay25 = false;
  var out = filas.map(function (f) {
    if (f.p != null) { t25 += f.p; hay25 = true; }
    return { c: [estTodoLabelMedico(f.k)].concat(estTodoCeldasMeses(f.row), [estRepN(f.tot), f.p != null ? estRepN(f.p) : "—", estTodoDelta(f.tot, f.p)]) };
  });
  var totAll = estSum(totMes);
  out.push({ tot: true, c: ["TOTAL SERVICIO"].concat(estTodoCeldasMeses(totMes), [estRepN(totAll), hay25 ? estRepN(t25) : "—", hay25 ? estTodoDelta(totAll, t25) : "—"]) });
  var cols = estTodoColsMeses(colNombre, 30, [{ t: "Total " + A, w: 18 }, { t: AP + " mismo per.", w: 21 }, { t: "Var.", w: 12 }]);
  estTodoTabla(ctx, titulo, cols, out,
    (nota ? nota + " " : "") + "\"" + AP + " mismo per.\" = el mismo profesional de enero a " + (n ? EST_MESES[n - 1] : "—") + " de " + AP + ". \"—\" = mes sin dato.");
}
// Tabla persona × mes de un año completo (2025).
function estTodoMatrizAnio(ctx, titulo, colNombre, mat) {
  var filas = Object.keys(mat).map(function (k) { return { k: k, row: mat[k], tot: estSum(mat[k]) }; })
    .filter(function (f) { return f.tot > 0; }).sort(function (a, b) { return b.tot - a.tot; });
  var tot = new Array(12).fill(null);
  filas.forEach(function (f) { for (var m = 0; m < 12; m++) if (f.row[m] != null) tot[m] = (tot[m] || 0) + f.row[m]; });
  var out = filas.map(function (f) { return { c: [estTodoLabelMedico(f.k)].concat(estTodoCeldasMeses(f.row), [estRepN(f.tot)]) }; });
  out.push({ tot: true, c: ["TOTAL"].concat(estTodoCeldasMeses(tot), [estRepN(estSum(tot))]) });
  estTodoTabla(ctx, titulo, estTodoColsMeses(colNombre, 30, [{ t: "Total", w: 18 }]), out);
}
// Tabla año × mes (totales históricos del servicio). filasNuevas: { "2026": [12],
// "2027": [12] } con la suma por profesional de cada año del panel, que
// reemplaza (o agrega) la fila de la semilla.
function estTodoHistorico(ctx, titulo, porAnio, filasNuevas) {
  var todas = {};
  Object.keys(porAnio).forEach(function (a) { todas[a] = porAnio[a]; });
  Object.keys(filasNuevas || {}).forEach(function (a) { todas[a] = filasNuevas[a]; });
  var anios = Object.keys(todas).sort().reverse();
  var out = anios.map(function (a) {
    var row = todas[a];
    var meses = row.filter(function (v) { return v != null; }).length;
    return { c: [a].concat(estTodoCeldasMeses(row), [estRepN(estSum(row)), meses ? estRepN(Math.round(estSum(row) / meses)) : "—"]) };
  });
  estTodoTabla(ctx, titulo, estTodoColsMeses("Año", 18, [{ t: "Total", w: 18 }, { t: "Prom./mes", w: 17 }]), out);
}

// ── secciones ─────────────────────────────────────────────────────
function estTodoQueHay(ctx) {
  var doc = ctx.doc;
  doc.setFont("helvetica", "bold"); doc.setFontSize(16);
  doc.setTextColor(EST_REP_VERDE[0], EST_REP_VERDE[1], EST_REP_VERDE[2]);
  doc.text("Estadísticas CEOT — todos los datos cargados", EST_TODO_LM, ctx.y + 2);
  doc.setTextColor(0, 0, 0);
  ctx.y += 10;
  estTodoNota(ctx, "Incluye la semilla histórica (sacada de los PDF del sistema de la clínica) más cada mes importado desde el panel. "
    + "Son los mismos números que muestran las pantallas de Consultas, Cirugías, Asignación de turnos y Atención en ventanilla.");

  var tipos = [["consultas", "Consultas"], ["cirugias", "Cirugías"], ["turnos", "Asignación de turnos"], ["ventanilla", "Atención en ventanilla"]];
  var aniosPanel = estTodoAnios();
  aniosPanel.forEach(function (A, iA) {
    var filas = tipos.map(function (t) {
      var c = [t[1]], nI = 0, nS = 0;
      for (var m = 0; m < 12; m++) {
        var o = estOrigenMes(t[0], m, A);
        if (o === "importado") nI++; else if (o === "semilla") nS++;
        c.push(o === "importado" ? "Import." : (o === "semilla" ? "Semilla" : "—"));
      }
      c.push(String(nS + nI));
      return { c: c };
    });
    estTodoTabla(ctx, "Meses de " + A + " cargados", estTodoColsMeses("Tipo", 40, [{ t: "Meses", w: 14 }]).map(function (c, i) {
      return i > 0 && i < 13 ? { t: c.t, w: c.w, a: "c" } : c;
    }), filas, iA === aniosPanel.length - 1 ? "Semilla = dato histórico incorporado al panel. Import. = mes subido con el importador (Excel del sistema)." : "");
  });

  var ultimo = aniosPanel[0];
  var hasta = function (lista) {   // agrega los años del panel que falten
    var l = lista.slice();
    estAniosConDatos().forEach(function (a) { if (l.indexOf(String(a)) < 0) l.push(String(a)); });
    return l.sort();
  };
  var hist = [
    ["Consultas — total del servicio por mes", hasta(Object.keys(EST_SEED.consultas.totalPorMesAnual))],
    ["Consultas — por profesional", hasta(["2025", "2026"])],
    ["Cirugías — total del servicio por mes", hasta(Object.keys(EST_SEED.cirugias.anualPorMes))],
    ["Cirugías — por cirujano y por cobertura", hasta(["2025", "2026"])],
    ["Turnos y ventanilla — por secretaria y profesional", ultimo > EST_ANIO_BASE ? ["2026 (desde agosto)", String(ultimo)] : ["2026 (desde agosto)"]]
  ].map(function (h) { return { c: [h[0], h[1].length > 2 ? h[1][0] + " a " + h[1][h[1].length - 1] : h[1].join(ultimo - EST_ANIO_BASE > 1 ? " a " : " y ")] }; });
  estTodoTabla(ctx, "Histórico disponible", [{ t: "Dato", w: 110, a: "l" }, { t: "Años", w: 50, a: "l" }], hist);
}

function estTodoConsultas(ctx) {
  estTodoSeccion(ctx, "Consultas");
  var filasNuevas = {};
  estTodoAnios("consultas").forEach(function (A) {
    var mat = estConsMatriz(A);
    filasNuevas[A] = estTotalPorMes(mat);
    if (!estMesesConDato(filasNuevas[A]).length) return;
    estTodoMatriz2026(ctx, "Consultas por profesional y mes · " + A, "Profesional", mat, estMatrizComparar("consultas", A - 1), null, A);
  });
  estTodoMatrizAnio(ctx, "Consultas por profesional y mes · 2025", "Profesional", EST_SEED.consultas.porProf2025);
  estTodoHistorico(ctx, "Consultas — total del servicio por mes y año", EST_SEED.consultas.totalPorMesAnual, filasNuevas);
  var nuevos = Object.keys(filasNuevas);
  estTodoNota(ctx, "El año " + nuevos.join(" y el ") + " sale" + (nuevos.length > 1 ? "n" : "") + " de la suma por profesional (semilla + meses importados), igual que la pantalla.");
}

function estTodoCirugias(ctx) {
  estTodoSeccion(ctx, "Cirugías");
  var aniosCx = estTodoAnios("cirugias").filter(function (A) {
    return A === EST_ANIO_BASE || estMesesConDato(estTotalPorMes(estCxMatriz(A))).length;
  });
  var filasNuevas = {};
  aniosCx.forEach(function (A) {
    var matA = estCxMatriz(A);
    filasNuevas[A] = estTotalPorMes(matA);
    estTodoMatriz2026(ctx, "Cirugías por cirujano y mes · " + A, "Cirujano", matA, estMatrizComparar("cirugias", A - 1),
      "\"Sin asignar\" = cirugías que el reporte del sistema trae sin profesional.", A);
  });
  estTodoMatrizAnio(ctx, "Cirugías por cirujano y mes · 2025", "Cirujano", EST_SEED.cirugias.porCirujano2025);
  estTodoHistorico(ctx, "Cirugías — total del servicio por mes y año", EST_SEED.cirugias.anualPorMes, filasNuevas);

  // Cobertura de cada año del panel y 2025
  function cobFilas(c) {
    var os = [], pArt = [];
    for (var m = 0; m < 12; m++) {
      os.push(c.total[m] != null ? (c.total[m] - (c.art[m] || 0) - (c.particular[m] || 0)) : null);
      pArt.push(c.total[m] ? estPct((c.art[m] || 0) / c.total[m]) : "—");
    }
    var tA = estSum(c.art), tP = estSum(c.particular), tT = estSum(c.total), tO = estSum(os);
    return [
      { c: ["ART"].concat(estTodoCeldasMeses(c.art), [estRepN(tA), estTodoPct(tA, tT)]) },
      { c: ["Particular"].concat(estTodoCeldasMeses(c.particular), [estRepN(tP), estTodoPct(tP, tT)]) },
      { c: ["Obras sociales"].concat(estTodoCeldasMeses(os), [estRepN(tO), estTodoPct(tO, tT)]) },
      { tot: true, c: ["TOTAL"].concat(estTodoCeldasMeses(c.total), [estRepN(tT), "100%"]) }
    ];
  }
  var colsCob = estTodoColsMeses("Cobertura", 30, [{ t: "Total", w: 18 }, { t: "% del total", w: 18 }]);
  aniosCx.forEach(function (A, iA) {
    estTodoTabla(ctx, "Cirugías por cobertura y mes · " + A, colsCob, cobFilas(estCxCoberturaPorMes(A)),
      iA === 0 ? "Obras sociales = total del mes, menos ART y particulares." : "");
  });
  var c25 = EST_SEED.cirugias.coberturaPorMes2025;
  estTodoTabla(ctx, "Cirugías por cobertura y mes · 2025", colsCob, cobFilas({ art: c25.art, particular: c25.particular, total: c25.total }));

  // Lo que solo traen los meses importados: obra social y complejidad NUN.
  var imps = Object.keys(EST_IMPORT.cirugias || {}).sort();
  var conOS = imps.filter(function (ym) { return EST_IMPORT.cirugias[ym]._porOS; });
  if (conOS.length) {
    var tot = {};
    conOS.forEach(function (ym) { var o = EST_IMPORT.cirugias[ym]._porOS; Object.keys(o).forEach(function (k) { tot[k] = (tot[k] || 0) + o[k]; }); });
    var claves = Object.keys(tot).sort(function (a, b) { return tot[b] - tot[a]; });
    var sumaTot = estSum(claves.map(function (k) { return tot[k]; }));
    var cols = [{ t: "Obra social", w: 40, a: "l" }].concat(conOS.map(function (ym) { return { t: estTodoYmCorto(ym), w: 17 }; }),
      [{ t: "Total", w: 17 }, { t: "%", w: 14 }]);
    var filas = claves.map(function (k) {
      return { c: [k].concat(conOS.map(function (ym) { var v = EST_IMPORT.cirugias[ym]._porOS[k]; return v ? estRepN(v) : "—"; }), [estRepN(tot[k]), estTodoPct(tot[k], sumaTot)]) };
    });
    filas.push({ tot: true, c: ["TOTAL"].concat(conOS.map(function (ym) { var o = EST_IMPORT.cirugias[ym]._porOS; return estRepN(estSum(Object.keys(o).map(function (k) { return o[k]; }))); }), [estRepN(sumaTot), "100%"]) });
    estTodoTabla(ctx, "Cirugías por obra social · meses importados", cols, filas,
      "Sigla tal cual figura en la columna Institución del reporte del sistema. Solo los meses subidos con el importador (la semilla no trae este desglose).");
  }
  var conNun = imps.filter(function (ym) { return EST_IMPORT.cirugias[ym]._nunBandas; });
  if (conNun.length) {
    var bandas = [["baja", "Baja (1 a 3)"], ["media", "Media (4 y 5)"], ["alta", "Alta (6 y 7)"], ["muyAlta", "Muy alta (8 o más)"]];
    var colsN = [{ t: "Complejidad NUN", w: 40, a: "l" }].concat(conNun.map(function (ym) { return { t: estTodoYmCorto(ym), w: 17 }; }), [{ t: "Total", w: 17 }]);
    var filasN = bandas.map(function (b) {
      var vals = conNun.map(function (ym) { return EST_IMPORT.cirugias[ym]._nunBandas[b[0]] || 0; });
      return { c: [b[1]].concat(vals.map(estRepN), [estRepN(estSum(vals))]) };
    });
    var cod = conNun.map(function (ym) { return EST_IMPORT.cirugias[ym]._nunCodificadas || 0; });
    var totM = conNun.map(function (ym) { return EST_IMPORT.cirugias[ym]._total || 0; });
    filasN.push({ tot: true, c: ["Con NUN cargada"].concat(cod.map(estRepN), [estRepN(estSum(cod))]) });
    filasN.push({ c: ["Cirugías del mes"].concat(totM.map(estRepN), [estRepN(estSum(totM))]) });
    estTodoTabla(ctx, "Cirugías por complejidad NUN · meses importados", colsN, filasN,
      "Si una cirugía tiene varias prácticas, cuenta la de mayor complejidad. Las que no traen NUN cargada en el sistema no entran en ninguna banda.");
  }

  // Consultas que terminan en cirugía, por año
  aniosCx.forEach(function (A) { estTodoConversion(ctx, A); });
}
function estTodoConversion(ctx, A) {
  var cons = estConsMatriz(A), mat = estCxMatriz(A), totC = estTotalPorMes(cons), totX = estTotalPorMes(mat);
  var meses = [];
  for (var m = 0; m < 12; m++) if (totC[m] && totX[m] != null) meses.push(m);
  if (meses.length) {
    var colsC = [{ t: "Profesional", w: 30, a: "l" }].concat(meses.map(function (mm) { return { t: EST_MESES_CORTO[mm], w: 15 }; }),
      [{ t: "Consultas", w: 17 }, { t: "Cirugías", w: 15 }, { t: "% a cx", w: 14 }, { t: "1 cada", w: 13 }]);
    var filasC = EST_MEDICOS.map(function (md) {
      var rc = cons[md.key] || [], rx = mat[md.key] || [], sc = 0, sx = 0;
      meses.forEach(function (mm) { if (rc[mm]) { sc += rc[mm]; sx += rx[mm] || 0; } });
      return { md: md, rc: rc, rx: rx, sc: sc, sx: sx };
    }).filter(function (f) { return f.sc > 0 && f.sx > 0; }).sort(function (a, b) { return b.sx / b.sc - a.sx / a.sc; })
      .map(function (f) {
        return { c: [f.md.label].concat(meses.map(function (mm) { return f.rc[mm] ? estPct((f.rx[mm] || 0) / f.rc[mm]) : "—"; }),
          [estRepN(f.sc), estRepN(f.sx), estPct(f.sx / f.sc), Math.round(f.sc / f.sx) + " cons."]) };
      });
    var gc = 0, gx = 0;
    meses.forEach(function (mm) { gc += totC[mm]; gx += totX[mm]; });
    filasC.push({ tot: true, c: ["TOTAL SERVICIO"].concat(meses.map(function (mm) { return estPct(totX[mm] / totC[mm]); }),
      [estRepN(gc), estRepN(gx), estTodoPct(gx, gc), gx ? Math.round(gc / gx) + " cons." : "—"]) });
    estTodoTabla(ctx, "Consultas que terminan en cirugía · " + A, colsC, filasC,
      "% a cx = cirugías ÷ consultas del mismo mes. En un mes suelto puede distorsionar (se consulta a fin de un mes y se opera al siguiente); el total compensa ese corrimiento.");
  }
}
// Los nombres fuera del roster vienen escapados para HTML (estSecEsc).
function estTodoSinHtml(s) {
  return String(s).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
}
function estTodoYmCorto(ym) {
  var p = ym.split("-");
  return EST_MESES_CORTO[parseInt(p[1], 10) - 1] + " " + p[0].slice(2);
}

function estTodoSecretarias(ctx, tipo) {
  var T = EST_SEC_TIPOS[tipo];
  estTodoSeccion(ctx, T.titulo);
  var datos = estTodoAnios(tipo).map(function (A) { return estSecDatos(tipo, A); })
    .filter(function (d) { return d.meses.length; });
  if (!datos.length) { estTodoNota(ctx, "Todavía no hay meses cargados."); return; }
  datos.forEach(function (d) { estTodoSecretariasAnio(ctx, tipo, d); });
}
function estTodoSecretariasAnio(ctx, tipo, d) {
  var T = EST_SEC_TIPOS[tipo], A = d.anio;
  var huecos = estSecHuecos(d.meses);
  if (huecos.length) estTodoNota(ctx, "Falta cargar " + huecos.map(function (m) { return EST_MESES[m]; }).join(", ") + ": los totales no incluyen " + (huecos.length === 1 ? "ese mes." : "esos meses."));

  function tablaPersonas(titulo, colNombre, mat, labelFn) {
    var filas = estSecFilas(mat, labelFn).map(function (f) {
      return { c: [estTodoSinHtml(f.label)].concat(estTodoCeldasMeses(f.row), [estRepN(f.tot), estTodoPct(f.tot, d.ytd)]) };
    });
    filas.push({ tot: true, c: ["TOTAL"].concat(estTodoCeldasMeses(d.totMes), [estRepN(d.ytd), "100%"]) });
    estTodoTabla(ctx, titulo, estTodoColsMeses(colNombre, 34, [{ t: "Total " + A, w: 18 }, { t: "% del total", w: 18 }]), filas);
  }
  tablaPersonas("Por secretaria y mes · " + A, "Secretaria", d.mat, estSecLabel);
  var porDia = [];
  for (var m = 0; m < 12; m++) porDia.push(d.totMes[m] != null && d.dias[m] ? Math.round(d.totMes[m] / d.dias[m]) : null);
  estTodoTabla(ctx, "Días con actividad y promedio por día · " + A, estTodoColsMeses("", 34, [{ t: "Total", w: 18 }]), [
    { c: ["Días con actividad"].concat(estTodoCeldasMeses(d.dias), [estRepN(d.diasYtd)]) },
    { c: ["Promedio por día"].concat(estTodoCeldasMeses(porDia), [d.diasYtd ? estRepN(Math.round(d.ytd / d.diasYtd)) : "—"]) }
  ]);
  tablaPersonas(T.Unidad + " por profesional y mes · " + A, "Profesional", d.prof, estSecLabelMedico);

  var dowFilas = [1, 2, 3, 4, 5, 6, 0].filter(function (w) { return d.dowDias[w] || d.dow[w]; }).map(function (w) {
    return { c: [EST_DOW[w], estRepN(d.dow[w]), estRepN(d.dowDias[w]), d.dowDias[w] ? estRepN(Math.round(d.dow[w] / d.dowDias[w])) : "—"] };
  });
  if (dowFilas.length) {
    estTodoTabla(ctx, "Por día de la semana · acumulado " + A, [{ t: "Día", w: 30, a: "l" }, { t: T.Unidad, w: 22 }, { t: "Días", w: 18 }, { t: "Promedio por día", w: 28 }], dowFilas);
  }
  if (tipo === "turnos" && d.hayHoras) {
    var totH = estSum(d.horas);
    var horas = [];
    for (var h = 0; h < 24; h++) if (d.horas[h]) horas.push(h);
    var hFilas = horas.map(function (h2) { return { c: [String(h2).padStart(2, "0") + " a " + String(h2 + 1).padStart(2, "0") + " h", estRepN(d.horas[h2]), estTodoPct(d.horas[h2], totH)] }; });
    hFilas.push({ tot: true, c: ["TOTAL con hora", estRepN(totH), "100%"] });
    estTodoTabla(ctx, "Hora de carga del turno · acumulado " + A, [{ t: "Franja", w: 30, a: "l" }, { t: "Turnos", w: 22 }, { t: "%", w: 18 }], hFilas,
      d.sinHora ? "No incluye " + estRepN(d.sinHora) + " turnos que el sistema exporta sin hora de carga." : "");
  }
}

// ── botón ─────────────────────────────────────────────────────────
function estTodoPdf(btn) {
  if (!window.jspdf) { alert("La librería PDF aún se está cargando. Esperá un segundo y volvé a intentar."); return; }
  var txt = btn ? btn.textContent : "";
  if (btn) { btn.disabled = true; btn.textContent = "Armando PDF…"; }
  setTimeout(function () {
    try {
      var ctx = { doc: new window.jspdf.jsPDF({ orientation: "landscape", unit: "mm", format: "a4" }), y: 0, pag: 0 };
      estTodoNuevaPagina(ctx);
      estTodoQueHay(ctx);
      estTodoNuevaPagina(ctx); estTodoConsultas(ctx);
      estTodoNuevaPagina(ctx); estTodoCirugias(ctx);
      estTodoNuevaPagina(ctx); estTodoSecretarias(ctx, "turnos");
      estTodoNuevaPagina(ctx); estTodoSecretarias(ctx, "ventanilla");
      var total = ctx.doc.getNumberOfPages();
      for (var p = 1; p <= total; p++) {
        ctx.doc.setPage(p);
        ctx.doc.setFont("helvetica", "normal"); ctx.doc.setFontSize(7); ctx.doc.setTextColor(130, 130, 130);
        ctx.doc.text("Página " + p + " de " + total, EST_TODO_RM, EST_TODO_ALTO - 6, { align: "right" });
      }
      ctx.doc.save("Estadisticas_CEOT_todos_los_datos_" + estRepSello() + ".pdf");
    } catch (e) {
      alert("No se pudo armar el PDF: " + e.message);
    }
    if (btn) { btn.disabled = false; btn.textContent = txt; }
  }, 30);
}
