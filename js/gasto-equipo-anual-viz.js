// ════════════════════════════════════════════════════════════════════════
// Gastos de equipo — resumen visual (gráficos del informe anual)
// ────────────────────────────────────────────────────────────────────────
// Usa geaCalcAnio (gasto-equipo-anual.js). Tres colores fijos por ORIGEN de
// la plata, iguales en todos los gráficos y en el PDF:
//   azul    = gasto de equipo propio de los dueños
//   naranja = el de los profesionales que no son dueños
//   verde   = ART (cuenta 9008, se reparte 45/45/10)
// Gráficos:
//   1. Facturado por mes (barras apiladas, total arriba).
//   2. % de cada mes: dueños / no dueños / ART (barras al 100%).
//   3. A quién se le liquidó en el año (dueños + Fondo laparoscópico),
//      partido por origen.
//   4. Quién lo facturó (cada profesional, % del total).
// Paleta validada (dataviz validate_palette: CVD ΔE 12.6, contraste con
// relieve: hay etiquetas visibles y la tabla del informe).
// ════════════════════════════════════════════════════════════════════════

var GEA_VIZ_SERIES = [
  { k: "duenos", lbl: "Dueños (propio)", v: "--gea-s1", hex: "#257de0", rgb: [37, 125, 224] },
  { k: "ajenos", lbl: "No dueños", v: "--gea-s2", hex: "#f47230", rgb: [244, 114, 48] },
  { k: "art", lbl: "ART", v: "--gea-s3", hex: "#00b894", rgb: [0, 184, 148] }
];

var GEA_VIZ_CSS = '<style>'
  + '.gea-viz{--gea-s1:#257de0;--gea-s2:#f47230;--gea-s3:#00b894;--gea-grid:rgba(32,36,31,.10)}'
  + ':root[data-theme="dark"] .gea-viz{--gea-s1:#338ced;--gea-s2:#e76624;--gea-s3:#00a888;--gea-grid:rgba(239,239,239,.12)}'
  + '.gea-viz .gv-col{flex:1;min-width:0;display:flex;flex-direction:column;align-items:stretch;position:relative;cursor:default}'
  + '.gea-viz .gv-col:hover .gv-stack{opacity:.85}'
  + '.gea-viz .gv-stack{display:flex;flex-direction:column-reverse;gap:2px;margin:0 18%}'
  + '.gea-viz .gv-seg{min-height:0}'
  + '.gea-viz .gv-hbar{display:flex;gap:2px;height:16px;align-items:stretch}'
  + '.gea-viz .gv-row:hover{background:rgba(32,36,31,.04)}'
  + '#geaVizTip{position:fixed;z-index:9999;pointer-events:none;background:var(--co-card,#fbf8f0);color:var(--co-ink,#20241f);border:1px solid var(--co-line,#d9d0b8);border-radius:8px;padding:7px 9px;font-size:.7rem;line-height:1.45;box-shadow:0 4px 14px rgba(0,0,0,.14);display:none;max-width:260px}'
  + '</style>';

function geaVizPct(n, t) {
  if (!t || !n) return 0;
  var p = n / t * 100;
  return p > 0 && p < 1 ? "<1" : Math.round(p);
}
function geaVizCorto(n) {
  var a = Math.abs(n || 0);
  if (a >= 1e6) return "$ " + (n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, "").replace(".", ",") + " M";
  if (a >= 1e3) return "$ " + Math.round(n / 1e3) + " mil";
  return "$ " + Math.round(n || 0);
}

// Datos de los gráficos, desde el resultado de geaCalcAnio.
function geaVizDatos(c) {
  var meses = c.meses.map(function (ym) {
    var m = { ym: ym, duenos: 0, ajenos: 0, art: c.art.porMes[ym] || 0 };
    c.filas.forEach(function (f) { m[f.dueno ? "duenos" : "ajenos"] += f.porMes[ym] || 0; });
    m.total = m.duenos + m.ajenos + m.art;
    return m;
  });
  var dest = GEA_DUENOS.map(function (k) {
    var x = c.destino[k];
    return { nombre: geaNombre(k), duenos: x.propio, ajenos: x.ajenos, art: x.art, total: x.total };
  });
  if (c.fondo) dest.push({ nombre: "Fondo laparoscópico" + (c.simular ? " (simulado)" : ""), duenos: 0, ajenos: c.fondo, art: 0, total: c.fondo, fondo: true });
  dest.sort(function (a, b) { return (a.fondo ? 1 : 0) - (b.fondo ? 1 : 0) || b.total - a.total; });
  var fact = c.filas.map(function (f) { return { nombre: geaNombre(f.prof), serie: f.dueno ? "duenos" : "ajenos", total: f.total }; });
  if (c.tot.art) fact.push({ nombre: "ART (cuenta 9008)", serie: "art", total: c.tot.art });
  fact.sort(function (a, b) { return b.total - a.total; });
  // Meses a los que les falta un archivo (se marcan con * en los gráficos).
  var inc = {};
  (c.estado || []).forEach(function (e) {
    if (!e.esperado) return;
    var f = [];
    if (!e.prof) f.push("falta el archivo de profesionales"); else if (e.prof !== "completo") f.push("solo archivos por médico");
    if (!e.art) f.push("falta el de ART");
    if (f.length) inc[e.ym] = f.join(" y ");
  });
  meses.forEach(function (m) { m.falta = inc[m.ym] || ""; });
  return { meses: meses, dest: dest, fact: fact, incompletos: meses.filter(function (m) { return m.falta; }) };
}

// Tooltip compartido.
function geaVizTip(ev, el) {
  var t = document.getElementById("geaVizTip");
  if (!t) { t = document.createElement("div"); t.id = "geaVizTip"; document.body.appendChild(t); }
  if (!el) { t.style.display = "none"; return; }
  t.innerHTML = el.getAttribute("data-tip");
  t.style.display = "block";
  var w = t.offsetWidth, h = t.offsetHeight, x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + w > window.innerWidth - 8) x = ev.clientX - w - 14;
  if (y + h > window.innerHeight - 8) y = ev.clientY - h - 14;
  t.style.left = x + "px"; t.style.top = y + "px";
}
function geaVizTipAttr(html) {
  return ' data-tip="' + geaEsc(html) + '" onmousemove="geaVizTip(event,this)" onmouseleave="geaVizTip(event,null)"';
}
function geaVizTipLinea(s, valor, pct) {
  return '<div style="display:flex;align-items:center;gap:6px"><span style="width:9px;height:9px;border-radius:2px;background:var(' + s.v + ');flex:none"></span>'
    + '<span style="flex:1">' + s.lbl + '</span><b style="margin-left:10px">' + geaFmt(valor) + '</b>' + (pct != null ? '<span style="' + GEA_DIM + ';margin-left:5px">' + pct + '%</span>' : '') + '</div>';
}

function geaVizLeyenda() {
  return '<div style="display:flex;gap:14px;flex-wrap:wrap;font-size:.7rem;margin:2px 0 8px">'
    + GEA_VIZ_SERIES.map(function (s) {
        return '<span style="display:inline-flex;align-items:center;gap:5px"><span style="width:10px;height:10px;border-radius:2px;background:var(' + s.v + ')"></span>' + s.lbl + '</span>';
      }).join("") + '</div>';
}

// Escala "linda" para el eje: devuelve el máximo y el paso.
function geaVizEscala(max) {
  if (!(max > 0)) return { max: 1, paso: 1 };
  var crudo = max / 4, p10 = Math.pow(10, Math.floor(Math.log10(crudo))), paso = p10;
  [1, 2, 2.5, 5, 10].some(function (m) { if (m * p10 >= crudo) { paso = m * p10; return true; } return false; });
  return { max: Math.ceil(max / paso) * paso, paso: paso };
}

function geaVizHtml(c) {
  if (!c.meses.length) return "";
  var D = geaVizDatos(c), S = GEA_VIZ_SERIES;
  var h = GEA_VIZ_CSS + '<div class="gea-viz" style="' + GEA_CARD + '">'
    + '<div style="font-weight:800;font-size:.86rem;margin-bottom:2px">Resumen visual ' + c.anio + '</div>'
    + '<div style="font-size:.68rem;' + GEA_DIM + '">Gasto de equipo facturado (neto de débitos), por mes de liquidación. Pasá el mouse por las barras para ver los importes.</div>';
  h += geaVizLeyenda();

  // 1 · Facturado por mes (apilado)
  var maxMes = Math.max.apply(null, D.meses.map(function (m) { return m.total; }));
  var esc = geaVizEscala(maxMes), alto = 190;
  var grid = "";
  for (var v = 0; v <= esc.max + 1e-6; v += esc.paso) {
    var top = alto - v / esc.max * alto;
    grid += '<div style="position:absolute;left:0;right:0;top:' + top + 'px;border-top:1px solid var(--gea-grid)"></div>'
      + '<div style="position:absolute;left:0;top:' + (top - 7) + 'px;width:52px;text-align:right;font-size:.6rem;' + GEA_DIM + '">' + geaVizCorto(v) + '</div>';
  }
  h += '<div style="display:flex;flex-wrap:wrap;gap:18px;margin-top:4px">'
    + '<div style="flex:3 1 420px;min-width:0"><div style="font-weight:700;font-size:.76rem;margin-bottom:6px">¿Cuánto se facturó cada mes?</div>'
    + '<div style="position:relative;height:' + (alto + 16) + 'px;padding-top:16px"><div style="position:absolute;left:0;right:0;top:16px;height:' + alto + 'px">' + grid + '</div>'
    + '<div style="position:absolute;left:58px;right:0;top:16px;height:' + alto + 'px;display:flex;align-items:flex-end">'
    + D.meses.map(function (m) {
        var segs = S.filter(function (s) { return m[s.k] > 0; });
        var tip = '<b>' + geaYmNombre(m.ym) + '</b> · ' + geaFmt(m.total) + S.map(function (s) { return geaVizTipLinea(s, m[s.k], geaVizPct(m[s.k], m.total)); }).join("")
          + (m.falta ? '<div style="color:#92610f;margin-top:3px">⚠ Incompleto: ' + m.falta + '</div>' : '');
        var hTot = Math.max(0, m.total) / esc.max * alto;
        return '<div class="gv-col" style="height:100%;justify-content:flex-end"' + geaVizTipAttr(tip) + '>'
          + '<div style="text-align:center;font-size:.6rem;font-weight:700;white-space:nowrap;margin-bottom:2px">' + geaVizCorto(m.total) + '</div>'
          + '<div class="gv-stack" style="height:' + hTot + 'px">'
          + segs.map(function (s, i) {
              var r = i === segs.length - 1 ? '4px 4px 0 0' : '0';
              return '<div class="gv-seg" style="flex:' + m[s.k] + ' 1 0;background:var(' + s.v + ');border-radius:' + r + '"></div>';
            }).join("")
          + '</div></div>';
      }).join("") + '</div></div>'
    + '<div style="display:flex;margin-left:58px;margin-top:4px">' + D.meses.map(function (m) { return '<div style="flex:1;text-align:center;font-size:.62rem;' + GEA_DIM + '">' + geaYmCorto(m.ym) + (m.falta ? '*' : '') + '</div>'; }).join("") + '</div>'
    + (D.incompletos.length ? '<div style="font-size:.64rem;color:#92610f;margin-top:6px">* Mes incompleto, da menos de lo real: ' + D.incompletos.map(function (m) { return geaYmCorto(m.ym) + ' (' + m.falta + ')'; }).join("; ") + '.</div>' : '')
    + '</div>';

  // 2 · % por mes (100%)
  var tot = { duenos: c.tot.propios, ajenos: c.tot.ajenos, art: c.tot.art, total: c.tot.total };
  var filaPct = function (lbl, m, negrita) {
    var tip = '<b>' + lbl + '</b> · ' + geaFmt(m.total) + S.map(function (s) { return geaVizTipLinea(s, m[s.k], geaVizPct(m[s.k], m.total)); }).join("");
    var segs = S.filter(function (s) { return m[s.k] > 0; });
    return '<div class="gv-row" style="display:flex;align-items:center;gap:8px;padding:2px 0"' + geaVizTipAttr(tip) + '>'
      + '<div style="width:52px;font-size:.64rem;' + (negrita ? 'font-weight:800' : GEA_DIM) + '">' + lbl + '</div>'
      + '<div class="gv-hbar" style="flex:1">'
      + segs.map(function (s, i) {
          var p = geaVizPct(m[s.k], m.total), r = (i === 0 ? '4px 0 0 4px' : '0') + '';
          if (segs.length === 1) r = '4px'; else if (i === segs.length - 1) r = '0 4px 4px 0';
          return '<div style="flex:' + Math.max(0, m[s.k]) + ' 1 0;background:var(' + s.v + ');border-radius:' + r + ';color:#fff;font-size:.58rem;font-weight:700;display:flex;align-items:center;justify-content:center;overflow:hidden;white-space:nowrap">' + (p >= 9 ? p + '%' : '') + '</div>';
        }).join("") + '</div>'
      + '<div style="width:44px;text-align:right;font-size:.64rem;font-weight:700" title="% de los que no son dueños">' + geaVizPct(m.ajenos, m.total) + '%</div>'
      + '</div>';
  };
  h += '<div style="flex:2 1 300px;min-width:0"><div style="font-weight:700;font-size:.76rem;margin-bottom:6px">¿Qué porcentaje es de dueños y de no dueños?</div>'
    + '<div style="display:flex;justify-content:flex-end;font-size:.58rem;' + GEA_DIM + ';margin-bottom:1px">% no dueños</div>'
    + D.meses.map(function (m) { return filaPct(geaYmCorto(m.ym) + (m.falta ? '*' : ''), m); }).join("")
    + '<div style="border-top:1px solid var(--co-line,#d9d0b8);margin-top:4px;padding-top:3px">' + filaPct("Año", tot, true) + '</div>'
    + '</div></div>';

  // 3 · A quién se le liquidó  ·  4 · Quién lo facturó
  var barrasH = function (items, maxV, serieDe, totalRef) {
    return items.map(function (it) {
      var segs = serieDe(it).filter(function (x) { return x.v > 0; });
      var tip = '<b>' + geaEsc(it.nombre) + '</b> · ' + geaFmt(it.total) + segs.map(function (x) { return geaVizTipLinea(x.s, x.v, geaVizPct(x.v, it.total)); }).join("");
      return '<div class="gv-row" style="display:flex;align-items:center;gap:8px;padding:2px 0"' + geaVizTipAttr(tip) + '>'
        + '<div style="width:118px;font-size:.66rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis' + (it.fondo ? ';font-weight:700' : '') + '">' + geaEsc(it.nombre) + '</div>'
        + '<div style="flex:1;display:flex;align-items:center;gap:6px;min-width:0">'
        + '<div class="gv-hbar" style="width:' + (maxV ? Math.max(0, it.total) / maxV * 100 : 0) + '%;max-width:calc(100% - 96px)">'
        + segs.map(function (x, i) { return '<div style="flex:' + x.v + ' 1 0;background:var(' + x.s.v + ');border-radius:' + (i === segs.length - 1 ? '0 4px 4px 0' : '0') + '"></div>'; }).join("")
        + '</div><div style="font-size:.64rem;white-space:nowrap"><b>' + geaVizCorto(it.total) + '</b> <span style="' + GEA_DIM + '">' + geaVizPct(it.total, totalRef) + '%</span></div></div></div>';
    }).join("");
  };
  var maxDest = Math.max.apply(null, D.dest.map(function (x) { return x.total; }));
  var maxFact = Math.max.apply(null, D.fact.map(function (x) { return x.total; }));
  h += '<div style="display:flex;flex-wrap:wrap;gap:18px;margin-top:16px">'
    + '<div style="flex:1 1 340px;min-width:0"><div style="font-weight:700;font-size:.76rem">¿A quién se le liquidó?</div>'
    + '<div style="font-size:.64rem;' + GEA_DIM + ';margin-bottom:6px">Lo del año, según de dónde viene: lo propio, su parte de ART y su tercio de lo de los no dueños' + (c.fondo ? ' (o el fondo, en los meses en que está activo)' : '') + '.</div>'
    + barrasH(D.dest, maxDest, function (it) { return S.map(function (s) { return { s: s, v: it[s.k] }; }); }, c.tot.total)
    + '</div>'
    + '<div style="flex:1 1 340px;min-width:0"><div style="font-weight:700;font-size:.76rem">¿Quién lo facturó?</div>'
    + '<div style="font-size:.64rem;' + GEA_DIM + ';margin-bottom:6px">Gasto de equipo de cada profesional en el año, y qué parte del total es.</div>'
    + barrasH(D.fact, maxFact, function (it) { return [{ s: S.filter(function (s) { return s.k === it.serie; })[0], v: it.total }]; }, c.tot.total)
    + '</div></div>';

  h += '</div>';
  return h;
}

// ── PDF: hoja "Resumen visual" (misma lógica y colores) ─────────────────
// o = { LM, AW, PH, y, titulo(t, need) -> usa/actualiza o.y via getY/setY }
function geaPdfGraficos(doc, c, o) {
  if (!c.meses.length) return;
  var D = geaVizDatos(c), S = GEA_VIZ_SERIES, LM = o.LM, AW = o.AW;
  var txt = function (t, x, yy, fs, bold, col, al) {
    doc.setFont("helvetica", bold ? "bold" : "normal"); doc.setFontSize(fs);
    var k = col || [32, 36, 31]; doc.setTextColor(k[0], k[1], k[2]);
    doc.text(Array.isArray(t) ? t : geaPdfTxt(t), x, yy, al ? { align: al } : undefined);
  };
  var corto = function (n) { return geaPdfTxt(geaVizCorto(n)); };
  var GR = [110, 110, 100];
  o.setY(o.getY() + 3);
  o.titulo("Resumen visual", 120);
  var y = o.getY();
  // Leyenda
  var lx = LM;
  S.forEach(function (s) {
    doc.setFillColor(s.rgb[0], s.rgb[1], s.rgb[2]); doc.rect(lx, y - 2.4, 3, 3, "F");
    txt(s.lbl, lx + 4.2, y, 7.4); lx += 4.2 + doc.getTextWidth(s.lbl) + 7;
  });
  y += 5;

  // 1 · Barras apiladas por mes (izquierda)
  var gx = LM + 14, gw = AW * 0.56 - 14, gh = 52, gy = y + 6;
  txt("¿Cuánto se facturó cada mes?", LM, y + 1, 8.4, true);
  var esc = geaVizEscala(Math.max.apply(null, D.meses.map(function (m) { return m.total; })));
  doc.setLineWidth(0.15); doc.setDrawColor(220, 216, 204);
  for (var v = 0; v <= esc.max + 1e-6; v += esc.paso) {
    var ly = gy + gh - v / esc.max * gh;
    doc.line(gx, ly, gx + gw, ly); txt(corto(v), gx - 1.5, ly + 1, 5.8, false, GR, "right");
  }
  var n = D.meses.length, slot = gw / n, bw = Math.min(14, slot * 0.62);
  D.meses.forEach(function (m, i) {
    var x = gx + i * slot + (slot - bw) / 2, base = gy + gh;
    S.forEach(function (s) {
      var val = Math.max(0, m[s.k]); if (!val) return;
      var hh = val / esc.max * gh;
      doc.setFillColor(s.rgb[0], s.rgb[1], s.rgb[2]); doc.rect(x, base - hh, bw, Math.max(0, hh - 0.35), "F");
      base -= hh;
    });
    txt(corto(m.total), x + bw / 2, base - 1.2, 5.6, true, null, "center");
    txt(geaYmCorto(m.ym) + (m.falta ? "*" : ""), x + bw / 2, gy + gh + 3.6, 6, false, GR, "center");
  });

  // 2 · % por mes (derecha)
  var px = LM + AW * 0.6, pw = AW * 0.4, rowH = 4.6, pLbl = 13, pPct = 11;
  txt("¿Qué % es de dueños y de no dueños?", px, y + 1, 8.4, true);
  txt("% no dueños", px + pw, y + 4.6, 5.8, false, GR, "right");
  var py = y + 6.5;
  var filaPct = function (lbl, m, bold) {
    txt(lbl, px, py + 3, 6.2, bold, bold ? null : GR);
    var bx = px + pLbl, bwid = pw - pLbl - pPct, tot = Math.max(0, m.duenos) + Math.max(0, m.ajenos) + Math.max(0, m.art);
    S.forEach(function (s) {
      var val = Math.max(0, m[s.k]); if (!val || !tot) return;
      var ww = val / tot * bwid;
      doc.setFillColor(s.rgb[0], s.rgb[1], s.rgb[2]); doc.rect(bx, py, Math.max(0, ww - 0.35), rowH - 1, "F");
      var p = Math.round(val / tot * 100);
      if (p >= 9) txt(p + "%", bx + ww / 2, py + 2.6, 5.4, true, [255, 255, 255], "center");
      bx += ww;
    });
    txt(geaVizPct(m.ajenos, m.total) + "%", px + pw, py + 3, 6.2, true, null, "right");
    py += rowH;
  };
  D.meses.forEach(function (m) { filaPct(geaYmCorto(m.ym) + (m.falta ? "*" : ""), m); });
  doc.setDrawColor(210, 205, 190); doc.line(px, py + 0.4, px + pw, py + 0.4); py += 1.2;
  filaPct("Año", { duenos: c.tot.propios, ajenos: c.tot.ajenos, art: c.tot.art, total: c.tot.total }, true);

  y = Math.max(gy + gh + 9, py + 4);
  if (D.incompletos.length) {
    var nota = doc.splitTextToSize(geaPdfTxt("* Mes incompleto, da menos de lo real: " + D.incompletos.map(function (m) { return geaYmCorto(m.ym) + " (" + m.falta + ")"; }).join("; ") + "."), AW);
    txt(nota, LM, y - 2, 6.4, false, [146, 97, 15]); y += nota.length * 2.8 + 1;
  }
  if (y + 10 + Math.max(D.dest.length, Math.min(D.fact.length, 16)) * 5 > o.PH - 12) { doc.addPage(); y = 14; }

  // 3 y 4 · barras horizontales
  var barras = function (x0, w0, titulo, sub, items, serieDe) {
    var yy = y;
    txt(titulo, x0, yy + 1, 8.4, true); txt(sub, x0, yy + 4.6, 6.2, false, GR); yy += 7.5;
    var lblW = 34, valW = 24, maxV = Math.max.apply(null, items.map(function (it) { return it.total; })), bwMax = w0 - lblW - valW;
    items.forEach(function (it) {
      txt(it.nombre.length > 26 ? it.nombre.slice(0, 25) + "." : it.nombre, x0, yy + 3, 6.4, !!it.fondo);
      var bx = x0 + lblW, wt = maxV ? Math.max(0, it.total) / maxV * bwMax : 0;
      serieDe(it).forEach(function (sg) {
        if (!(sg.v > 0) || !it.total) return;
        var ww = sg.v / it.total * wt;
        doc.setFillColor(sg.s.rgb[0], sg.s.rgb[1], sg.s.rgb[2]); doc.rect(bx, yy, Math.max(0, ww - 0.35), 3.6, "F"); bx += ww;
      });
      txt(corto(it.total) + "  " + geaVizPct(it.total, c.tot.total) + "%", x0 + lblW + wt + 1.5, yy + 2.9, 6.2, true);
      yy += 4.9;
    });
    return yy;
  };
  var y1 = barras(LM, AW * 0.48, "¿A quién se le liquidó?", "Lo propio, su parte de ART y su tercio de lo de los no dueños" + (c.fondo ? " (o el fondo)" : "") + ".",
    D.dest, function (it) { return S.map(function (s) { return { s: s, v: it[s.k] }; }); });
  var y2 = barras(LM + AW * 0.52, AW * 0.48, "¿Quién lo facturó?", "Gasto de equipo de cada profesional en el año (% del total).",
    D.fact, function (it) { return [{ s: S.filter(function (s) { return s.k === it.serie; })[0], v: it.total }]; });
  doc.setTextColor(0, 0, 0);
  o.setY(Math.max(y1, y2) + 4);
}
