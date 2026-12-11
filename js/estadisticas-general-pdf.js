// ═══════════════════════════════════════════════════════════════════
// estadisticas-general-pdf.js — "PDF general" del módulo Estadísticas
// (solo admin). Pedido de Marcelo, 11/12/2026: juntar en un solo archivo
// lo que se descarga uno por uno desde la pantalla, sin datos que el módulo
// no muestra. Reemplaza al "Todos los datos (PDF)" (estadisticas-todo-pdf.js),
// que traía tablas que no están en las pantallas (2025 por profesional,
// histórico 2017-2024, complejidad NUN…).
//
// Contenido, en este orden:
//   1. Las cuatro pantallas — lo mismo que el botón "PDF" de arriba
//      (estExpCapturarVistas, estadisticas-export.js).
//   2. Reporte por profesional, "Todos" — una hoja por profesional
//      (estRepPintarProfesional, estadisticas-reportes.js).
//   3. Ranking mensual de secretarias (estRepPintarRankingSecretarias).
// Sin portada ni índice (pedido de Marcelo): arranca directo en los datos.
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
          var doc = estGeneralArmar(hojas);
          if (!doc) throw new Error("no hay datos para exportar");
          doc.save("CEOT-estadisticas-general-" + estExpSelloArchivo() + ".pdf");
          var faltan = EST_EXP_VISTAS.filter(function (v) { return !hojas.some(function (h) { return h.vista === v; }); });
          if (faltan.length) alert("No se pudo capturar: " + faltan.map(estExpTitulo).join(", ") + ". Probá de nuevo o bajala con el botón PDF.");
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
// Sin portada: arranca directo en la primera pantalla.
function estGeneralArmar(hojas) {
  var doc = null;
  var hojaVertical = function () {
    if (!doc) doc = new window.jspdf.jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    else doc.addPage("a4", "portrait");
  };

  // 1. Pantallas
  doc = estExpAgregarCapturas(doc, hojas.map(function (h) { return h.canvas; }));

  // 2. Reporte por profesional
  estRepProfesionalesConDatos().forEach(function (md) {
    hojaVertical();
    estRepPintarProfesional(doc, md);
  });

  // 3. Ranking de secretarias
  var R = estRepRankingDatos();
  if (R) {
    hojaVertical();
    estRepPintarRankingSecretarias(doc, R);
  }

  if (!doc) return null;
  estGeneralNumerar(doc);
  return doc;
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
