// Revisión del próximo vencimiento de Ganancias (Dic/26, y así en adelante):
// ¿cada socio llega con su fondo? ¿hay que tocar algún %?
// Pegar en la consola de Chrome (F12 → Console) con el panel admin abierto y la
// sesión iniciada (mejor después de abrir "Retención Ganancias", así ya bajó
// todo del Script). Imprime el detalle y lo deja copiado al portapapeles.
//
// Mismas cuentas que el panel, no hay ninguna nueva:
//   Fondo hoy     = retención acreditada + intereses PF − usos − vencimientos tildados
//                   (retRepCobertura, igual que "Reparto del fondo")
//   Pendiente     = retención devengada que todavía no se acreditó (cheques por entrar)
//   Proyección    = "Cobertura mes a mes" con el % vigente (incidenciaSaldos)
//   % necesario   = el menor % que deja todo el calendario en verde
(function () {
  var f = function (n) { return '$ ' + Math.round(n).toLocaleString('es-AR'); };
  var sf = function (n) { return (n >= -1 ? '+' : '−') + f(Math.abs(n)); };
  var pc = function (x) { return x == null || !isFinite(x) ? '—' : (Math.round(x * 10000) / 100).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '%'; };
  var up = function (x) { return isFinite(x) ? Math.ceil(x * 10000 - 1e-9) / 10000 : Infinity; };
  var hoy = new Date(), hoyTxt = hoy.toISOString().slice(0, 10);
  var pagos = incidenciaPagosCargar();
  var idHoy = periodoDeFecha(hoy);

  // Próximo vencimiento sin tildar (para todos es el mismo mes del calendario).
  var plan = incidenciaPlanCargar();
  var calTot = incidenciaCalendario(plan.inm || 0, plan.d30 || 0, plan.cuota || 0, plan.nc || 0, plan.ant || 0, plan.na || 0);
  var prox = -1;
  for (var i = 0; i < calTot.length; i++) if (!pagos[i] && calTot[i] > 0) { prox = i; break; }
  if (prox < 0) { console.log('Todos los vencimientos están tildados como pagados.'); return; }
  var mesProx = incidenciaMesCorto(prox), mesSig = prox + 1 < calTot.length ? incidenciaMesCorto(prox + 1) : null;

  var T = { fondo: 0, venc: 0, pend: 0, retMes: 0, acrMes: 0 };
  var filas = [], avisos = [];
  retRepSocios().forEach(function (d) {
    var cob = retRepCobertura(d);
    if (!cob) return;                              // no participa del reparto
    var cal = cob.calOrig.map(function (v, k) { return cob.pagos[k] ? 0 : v; });
    var venc = cal[prox] || 0;
    // Lo de antes del próximo (si quedó algo sin tildar atrás) también sale del fondo.
    var antes = 0; for (var k = 0; k < prox; k++) antes += cal[k];
    var hoySobra = cob.acum - antes - venc;
    var conPend = hoySobra + cob.pendiente;

    // Retención del mes en curso (la liquidación de este mes): devengada y ya acreditada.
    var c = calcularNetoLocal(idHoy, d);
    var retMes = c ? (c.aporteCeot || 0) : 0, acrMes = c ? aporteCeotAcreditadoHoy(c) : 0;

    // Proyección con el % vigente (misma que "Cobertura mes a mes").
    var vig = getAporteCeotPct(d.apellido) || 0;
    var base = incidenciaBaseMensual(d);
    var bf = incidenciaBasesFuturas(d, base, cal.length - 1);
    var saldos = incidenciaSaldos({ acum: cob.acum, cal: cal }, vig, bf.bases, bf.fijos);
    var primerRojo = -1;
    for (var s = prox; s < saldos.length; s++) if (saldos[s] < -1) { primerRojo = s; break; }
    var nec = up(incidenciaPctNecesario({ acum: cob.acum, cal: cal }, bf.bases, bf.fijos));

    T.fondo += cob.acum; T.venc += venc; T.pend += cob.pendiente; T.retMes += retMes; T.acrMes += acrMes;
    filas.push([
      d.nombre, pc(vig), f(base), f(cob.acum), f(venc),
      sf(hoySobra), sf(conPend),
      f(retMes) + ' (acred. ' + f(acrMes) + ')',
      mesSig ? sf(saldos[prox + 1]) : '—',
      pc(nec),
      primerRojo < 0 ? 'Cubre todo' : 'Rojo en ' + incidenciaMesCorto(primerRojo)
    ].join('\t'));

    if (hoySobra < -1 && conPend < -1) avisos.push('🔴 ' + d.nombre + ': no llega a ' + mesProx + ' ni con lo pendiente — faltan ' + f(-conPend));
    else if (hoySobra < -1) avisos.push('🟡 ' + d.nombre + ': hoy faltan ' + f(-hoySobra) + ' para ' + mesProx + '; llega cuando se acrediten ' + f(cob.pendiente) + ' pendientes');
    if (!isFinite(nec)) avisos.push('🔴 ' + d.nombre + ': el calendario completo no se cubre ni con el 100%');
    else if (nec > vig + 0.00005) avisos.push('↑ ' + d.nombre + ': con ' + pc(vig) + ' queda en rojo en ' + incidenciaMesCorto(primerRojo) + ' — necesita ' + pc(nec));
    else if (vig - nec >= 0.02) avisos.push('↓ ' + d.nombre + ': retiene ' + pc(vig) + ' y con ' + pc(nec) + ' le alcanza (margen ' + pc(vig - nec) + ')');
  });

  var out = [
    'REVISIÓN RETENCIÓN GANANCIAS — ' + hoyTxt + ' — próximo vencimiento: ' + mesProx + ' (' + f(calTot[prox]) + ' en total)',
    'Tildados como pagados: ' + (Object.keys(pagos).map(function (k) { return incidenciaMesCorto(+k) + ' (' + pagos[k] + ')'; }).join(', ') || 'ninguno'),
    '',
    ['Profesional', '% vigente', 'Base mensual', 'Fondo hoy', 'Su parte ' + mesProx, 'Hoy sobra/falta', 'Con pendientes',
     'Retención ' + periodoNombre(idHoy), mesSig ? 'Saldo tras ' + mesSig + ' (proy.)' : '', '% necesario', 'Proyección % vigente'].join('\t')
  ].concat(filas).concat([
    ['TOTAL', '', '', f(T.fondo), f(T.venc), sf(T.fondo - T.venc), sf(T.fondo - T.venc + T.pend), f(T.retMes) + ' (acred. ' + f(T.acrMes) + ')', '', '', ''].join('\t'),
    '',
    avisos.length ? avisos.join('\n') : '✓ Todos llegan a ' + mesProx + ' y cubren el calendario con su % vigente.'
  ]).join('\n');
  console.log(out);
  try { copy(out); console.log('(copiado al portapapeles)'); } catch (e) {}
  return out;
})();
