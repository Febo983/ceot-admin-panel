// ═══════════════════════════════════════════════════════════════════
// estadisticas-general-pdf.js — "PDF general" del módulo Estadísticas
// (solo admin). Pedido de Marcelo, 11/12/2026: juntar en un solo archivo
// lo que se descarga uno por uno desde la pantalla, sin datos que el módulo
// no muestra. Reemplaza al "Todos los datos (PDF)" (estadisticas-todo-pdf.js),
// que traía tablas que no están en las pantallas (2025 por profesional,
// histórico 2017-2024, complejidad NUN…).
//
// Contenido, en este orden:
//   1. Portada con índice (año de cada sección y página).
//   2. Las cuatro pantallas — lo mismo que el botón "PDF" de arriba
//      (estExpCapturarVistas, estadisticas-export.js).
//   3. Reporte por profesional, "Todos" — una hoja por profesional
//      (estRepPintarProfesional, estadisticas-reportes.js).
//   4. Ranking mensual de secretarias (estRepPintarRankingSecretarias).
// Cada sección sale del año elegido en la pantalla, igual que su botón.
// Se carga DESPUÉS de estadisticas-reportes.js.
// ═══════════════════════════════════════════════════════════════════

function estGeneralPdf() {
  if (estExpEnCurso || !estExpLibrosListos("pdf")) return;
  estExpEnCurso = true;

  var vistaOriginal = estVista;
  var salirModoDoc = estExpModoDocumento();
  var terminar = function () {
    salirModoDoc();
    estVista = vistaOriginal;
    estPintarAdmin();
    estExpDestapar();
    estExpEnCurso = false;
  };

  estExpTapar("Generando el PDF general…");
  estExpEsperarPintado(function () {
    estExpCapturarVistas(EST_EXP_VISTAS, function (hojas) {
      estExpTapar("Armando el PDF general…");
      // Un respiro para que se vea el cartel antes del trabajo pesado.
      setTimeout(function () {
        try {
          estGeneralArmar(hojas).save("CEOT-estadisticas-general-" + estExpSelloArchivo() + ".pdf");
        } catch (e) {
          console.error("estGeneralPdf", e);
          alert("No se pudo armar el PDF general: " + e.message);
        }
        terminar();
      }, 30);
    });
  });
}

// Arma el documento con las capturas ya hechas y devuelve el jsPDF.
function estGeneralArmar(hojas) {
  var doc = new window.jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  var indice = [];   // { t, sub, p }  (sub = renglón secundario del índice)
  var pagSig = function () { return doc.getNumberOfPages() + 1; };

  // 1. Portada: hoja 1, se completa al final, cuando se conocen las páginas.

  // 2. Pantallas
  hojas.forEach(function (h) {
    indice.push({ t: "Pantalla · " + estExpTitulo(h.vista) + " · " + estAnioSel(h.vista), p: pagSig() });
    estExpAgregarCapturas(doc, [h.canvas]);
  });
  var faltan = EST_EXP_VISTAS.filter(function (v) { return !hojas.some(function (h) { return h.vista === v; }); });

  // 3. Reporte por profesional
  var lista = estRepProfesionalesConDatos();
  if (lista.length) {
    indice.push({ t: "Reporte por profesional · " + estAnioSel("consultas") + " (" + lista.length + ")", p: pagSig() });
    lista.forEach(function (md) {
      indice.push({ t: md.label, sub: true, p: pagSig() });
      doc.addPage("a4", "portrait");
      estRepPintarProfesional(doc, md);
    });
  }

  // 4. Ranking de secretarias
  var R = estRepRankingDatos();
  if (R) {
    indice.push({ t: "Ranking mensual de secretarias · " + R.anio, p: pagSig() });
    doc.addPage("a4", "portrait");
    estRepPintarRankingSecretarias(doc, R);
  }

  doc.setPage(1);
  estGeneralPortada(doc, indice, faltan);
  estGeneralNumerar(doc);
  return doc;
}

function estGeneralPortada(doc, indice, faltan) {
  var LM = 15, RM = 195;
  estRepEncabezado(doc, "ESTADÍSTICAS — PDF GENERAL");
  var y = 42;
  doc.setTextColor(EST_REP_VERDE[0], EST_REP_VERDE[1], EST_REP_VERDE[2]);
  doc.setFont("helvetica", "bold"); doc.setFontSize(18);
  doc.text("Estadísticas CEOT", LM, y);
  doc.setTextColor(100, 100, 100);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9);
  doc.text("Emitido: " + estRepHoy(), RM, y, { align: "right" });
  y += 7;
  doc.setTextColor(60, 60, 60);
  doc.text(doc.splitTextToSize("Lo mismo que se descarga desde la pantalla de Estadísticas, en un solo archivo: "
    + "las cuatro pantallas (botón PDF), el reporte de cada profesional y el ranking de secretarias. "
    + "Cada sección es del año elegido en la pantalla.", RM - LM), LM, y);
  y += 16;

  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "bold"); doc.setFontSize(10.5);
  doc.text("Contenido", LM, y);
  doc.setDrawColor(EST_REP_VERDE[0], EST_REP_VERDE[1], EST_REP_VERDE[2]);
  doc.line(LM, y + 1.8, RM, y + 1.8);
  y += 8;

  indice.forEach(function (it, i) {
    if (i > 0 && indice[i - 1].sub && !it.sub) y += 2;   // aire al salir de la lista de profesionales
    if (y > 282) { return; }   // con 14 profesionales entra holgado; por las dudas no se sale de la hoja
    var x = it.sub ? LM + 8 : LM;
    doc.setFont("helvetica", it.sub ? "normal" : "bold");
    doc.setFontSize(it.sub ? 8.5 : 9.5);
    doc.setTextColor(it.sub ? 70 : 0, it.sub ? 70 : 0, it.sub ? 70 : 0);
    doc.text(it.t, x, y);
    // Línea de puntos hasta el número de página.
    var desde = x + doc.getTextWidth(it.t) + 2, hasta = RM - 10;
    doc.setTextColor(170, 170, 170);
    for (var px = desde; px < hasta; px += 1.6) doc.text(".", px, y);
    doc.setTextColor(it.sub ? 70 : 0, it.sub ? 70 : 0, it.sub ? 70 : 0);
    doc.text(String(it.p), RM, y, { align: "right" });
    y += it.sub ? 5 : 7;
  });

  if (faltan.length) {
    y += 4;
    doc.setFont("helvetica", "italic"); doc.setFontSize(8.5); doc.setTextColor(138, 90, 18);
    doc.text("No se pudo capturar: " + faltan.map(estExpTitulo).join(", ") + ". Probá de nuevo o bajala con el botón PDF.", LM, y);
  }
  doc.setTextColor(0, 0, 0);
}

// "Página N de M" al pie de cada hoja (vertical o apaisada).
function estGeneralNumerar(doc) {
  var total = doc.getNumberOfPages();
  for (var p = 1; p <= total; p++) {
    doc.setPage(p);
    var w = doc.internal.pageSize.getWidth(), h = doc.internal.pageSize.getHeight();
    doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(130, 130, 130);
    doc.text("CEOT · Estadísticas · PDF general — página " + p + " de " + total, w - 8, h - 3, { align: "right" });
  }
  doc.setTextColor(0, 0, 0);
}
