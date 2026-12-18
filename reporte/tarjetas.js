/* Tarjetas gráficas por curso para la primera página de cada cliente.
   Parte pura (proyecciones) + dibujo. Sin dependencias; recibe los datos ya leídos. */
(function(root){
  const DIA = 86400000;
  const META_TASA = 30, META_NPS = 85;

  function dias(a, b){ return Math.round((b - a) / DIA); }
  function pct(a, b){ return b > 0 ? a / b * 100 : 0; }
  function r1(x){ return Math.round(x * 10) / 10; }

  /* serie: [{t: ms, v: número}] ordenada. Ritmo = pendiente por día de los últimos puntos (hasta 4 semanas). */
  function ritmoDiario(serie){
    const s = (serie || []).filter(p => isFinite(p.v) && isFinite(p.t)).sort((a, b) => a.t - b.t);
    if(s.length < 2) return null;
    const fin = s[s.length - 1];
    const desde = s.filter(p => fin.t - p.t <= 28 * DIA);
    const ini = desde.length >= 2 ? desde[0] : s[s.length - 2];
    const d = (fin.t - ini.t) / DIA;
    return d > 0 ? (fin.v - ini.v) / d : null;
  }

  /* Inscripciones: ¿llegamos a la meta al cierre con el ritmo actual? */
  function proyeccionInscritos(o){
    // o: {actual, meta, serie, hoy, cierre}
    if(!o.meta) return {estado: "sinMeta"};
    const faltan = Math.max(o.meta - o.actual, 0);
    if(o.cerrada) return faltan === 0 ? {estado: "cumplida", faltan: 0} : {estado: "cerrada", restan: 0, faltan, final: o.actual, llega: false};
    if(!o.cierre) return faltan === 0 ? {estado: "cumplida", faltan: 0} : {estado: "sinCierre", faltan};
    const restan = dias(o.hoy, o.cierre);
    if(restan <= 0) return faltan === 0 ? {estado: "cumplida", faltan: 0} : {estado: "cerrada", restan: 0, faltan, final: o.actual, llega: false};
    const ritmo = ritmoDiario(o.serie);
    const necesarios = faltan / restan;
    const final = ritmo === null ? null : Math.round(o.actual + Math.max(ritmo, 0) * restan);
    return {estado: "abierta", restan, faltan, ritmo: ritmo === null ? null : r1(ritmo), necesarios: r1(necesarios), final, llega: final !== null && final >= o.meta, superada: faltan === 0};
  }

  /* Terminación: tasa (sobre inscritos, la de la meta) proyectada a la fecha de fin del curso. */
  function proyeccionTasa(o){
    // o: {actual, serie (tasa por fecha), hoy, fin, meta}
    const meta = o.meta || META_TASA;
    if(o.actual >= meta && o.cerrada) return {estado: "cumplida", meta};
    const ritmo = ritmoDiario(o.serie);
    if(ritmo === null) return o.actual >= meta ? {estado: "cumplida", meta} : {estado: "sinHistorial", meta};
    const fin = o.fin || (o.hoy + 56 * DIA);
    const restan = Math.max(dias(o.hoy, fin), 0);
    const final = Math.min(o.actual + Math.max(ritmo, 0) * restan, 100);
    return {estado: "abierta", meta, restan, ritmoSemana: r1(ritmo * 7), final: r1(final), llega: final >= meta, supuesto: !o.fin, superada: o.actual >= meta};
  }

  /* Correos de esta semana a partir de las campañas de Brevo: [{fecha, enviados, entregados, aperturas}] */
  function correosSemana(campanias, hoy){
    const lim = hoy - 7 * DIA;
    return (campanias || []).reduce((a, c) => {
      const t = Date.parse(String(c.fecha || "").slice(0, 10) + "T12:00:00Z");
      if(!(t >= lim && t <= hoy + DIA)) return a;
      a.enviados += c.enviados || 0; a.entregados += c.entregados || 0; a.aperturas += Math.min(c.aperturas || 0, c.entregados || 0); a.n++;
      return a;
    }, {enviados: 0, entregados: 0, aperturas: 0, n: 0});
  }

  /* Une las generaciones de una misma familia en una sola tarjeta; cada generación queda en `gens`. */
  function seriesDe(serie){
    return {
      serieInsc: serie.map(p => ({t: p.t, v: p.insc})),
      serieTasa: serie.filter(p => p.insc > 0).map(p => ({t: p.t, v: p.fin / p.insc * 100}))
    };
  }
  function agrupar(recs){
    const SEM = 7 * DIA, out = [], porFam = {};
    recs.forEach(r => {
      if(r.familia){ (porFam[r.familia] = porFam[r.familia] || []).push(r); } else out.push([r]);
    });
    const orden = [];
    recs.forEach(r => { if(!r.familia){ return; } if(orden.indexOf(r.familia) < 0) orden.push(r.familia); });
    const grupos = out.concat(orden.map(f => porFam[f]));
    return grupos.map(g => {
      if(g.length === 1){
        const r = g[0], sr = seriesDe(r.serie || []);
        return Object.assign({}, r, sr, {gens: null});
      }
      const suma = k => g.reduce((a, r) => a + (r[k] || 0), 0);
      const nps = g.reduce((a, r) => r.nps && r.nps.total ? {promotores: a.promotores + (r.nps.promotores || 0), pasivos: a.pasivos + (r.nps.pasivos || 0), detractores: a.detractores + (r.nps.detractores || 0), total: a.total + r.nps.total} : a, {promotores: 0, pasivos: 0, detractores: 0, total: 0});
      nps.score = nps.total ? Math.round((nps.promotores - nps.detractores) / nps.total * 100) : null;
      // Serie combinada: por semana, suma del último valor conocido de cada generación.
      const ts = []; g.forEach(r => (r.serie || []).forEach(p => ts.push(Math.round(p.t / SEM)))); 
      const cubos = Array.from(new Set(ts)).sort((a, b) => a - b);
      const serie = cubos.map(c => {
        const tt = c * SEM + SEM - 1, o = {t: Math.min(tt, Math.max.apply(null, g.map(r => (r.serie || []).length ? r.serie[r.serie.length - 1].t : 0))), insc: 0, ini: 0, fin: 0};
        g.forEach(r => { const prev = (r.serie || []).filter(p => p.t <= tt); const u = prev[prev.length - 1]; if(u){ o.insc += u.insc; o.ini += u.ini; o.fin += u.fin; } });
        return o;
      });
      const sr = seriesDe(serie);
      const k = g.filter(r => r.correos).reduce((a, r) => ({enviados: a.enviados + r.correos.enviados, entregados: a.entregados + r.correos.entregados, aperturas: a.aperturas + r.correos.aperturas, n: a.n + r.correos.n}), {enviados: 0, entregados: 0, aperturas: 0, n: 0});
      const fechas = key => g.map(r => r[key]).filter(Boolean).sort();
      const ag = g.filter(r => r.agosto);
      return {
        slug: g[0].slug, familia: g[0].familia, clienteId: g[0].clienteId, anio: g[0].anio, nombre: g[0].familia, insc: suma("insc"), ini: suma("ini"), fin: suma("fin"),
        nps: nps.total ? nps : null, metaInsc: g.map(r => r.metaInsc).filter(Boolean)[0] || null, inscGrupo: null,
        cierre: fechas("cierre").slice(-1)[0] || null, finCurso: fechas("finCurso").slice(-1)[0] || null,
        convFinalizada: g.every(r => r.convFinalizada), opFinalizada: g.every(r => r.opFinalizada),
        serieInsc: sr.serieInsc, serieTasa: sr.serieTasa, correos: k.n ? k : null,
        agosto: ag.length === g.length ? ag.reduce((a, r) => ({insc: (a.insc || 0) + (r.agosto.insc || 0), ini: (a.ini || 0) + (r.agosto.ini || 0), fin: (a.fin || 0) + (r.agosto.fin || 0)}), {}) : null,
        gens: g.map(r => ({slug: r.slug, nombre: r.nombre, insc: r.insc, ini: r.ini, fin: r.fin, nps: r.nps, cierre: r.cierre, finCurso: r.finCurso}))
      };
    });
  }

  const api = {agrupar, ritmoDiario, proyeccionInscritos, proyeccionTasa, correosSemana, META_TASA, META_NPS};

  /* ---------- dibujo ---------- */
  if(typeof document !== "undefined"){
    const VERDE = "#17835a", ROJO = "#c23a56", GRIS = "#8a8aab", AZUL = "#5c57d8", TEAL = "#0f8f8f";
    const f0 = x => Math.round(x).toLocaleString("es-MX");
    const f1 = x => r1(x).toLocaleString("es-MX");
    const signo = x => (x >= 0 ? "+" : "") + x;
    const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const col = (ok) => ok === null ? GRIS : (ok ? VERDE : ROJO);

    function barra(valor, max, color, marca){
      const w = Math.max(0, Math.min(100, max > 0 ? valor / max * 100 : 0));
      return '<div style="position:relative;height:10px;background:#eceaf6;border-radius:6px;margin-top:6px;">' +
        '<div style="width:' + w + '%;height:100%;background:' + color + ';border-radius:6px;"></div>' +
        (marca != null ? '<div title="Meta" style="position:absolute;left:' + Math.min(marca, 100) + '%;top:-3px;width:2px;height:16px;background:#0e0e55;"></div>' : '') + '</div>';
    }
    function tile(titulo, grande, sub, color, barraHtml){
      return '<div style="flex:1;min-width:150px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;">' +
        '<div style="font-size:11.5px;color:var(--ink-soft);font-weight:600;">' + titulo + '</div>' +
        '<div style="font-size:26px;font-weight:700;color:' + color + ';line-height:1.2;">' + grande + '</div>' +
        '<div style="font-size:12px;color:' + color + ';font-weight:600;">' + sub + '</div>' + (barraHtml || "") + '</div>';
    }
    function spark(serie, proy, meta, color){
      // serie: [{t,v}], proy: {t,v} punto final proyectado (opcional)
      const W = 260, H = 70, P = 6;
      const pts = serie.slice();
      if(pts.length < 2) return '<div style="font-size:12px;color:var(--ink-soft);height:' + H + 'px;display:flex;align-items:center;">Aún sin historial semanal suficiente</div>';
      const todos = pts.concat(proy ? [proy] : []);
      const t0 = todos[0].t, t1 = todos[todos.length - 1].t || t0 + 1;
      const vmax = Math.max.apply(null, todos.map(p => p.v).concat(meta ? [meta] : [])) * 1.08 || 1;
      const X = t => P + (t - t0) / Math.max(t1 - t0, 1) * (W - 2 * P);
      const Y = v => H - P - v / vmax * (H - 2 * P);
      const d = pts.map((p, i) => (i ? "L" : "M") + X(p.t).toFixed(1) + " " + Y(p.v).toFixed(1)).join(" ");
      let s = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" height="' + H + '" role="img">';
      if(meta) s += '<line x1="' + P + '" x2="' + (W - P) + '" y1="' + Y(meta).toFixed(1) + '" y2="' + Y(meta).toFixed(1) + '" stroke="#0e0e55" stroke-dasharray="4 3" stroke-width="1"/>';
      s += '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="2.4"/>';
      const u = pts[pts.length - 1];
      if(proy) s += '<line x1="' + X(u.t).toFixed(1) + '" y1="' + Y(u.v).toFixed(1) + '" x2="' + X(proy.t).toFixed(1) + '" y2="' + Y(proy.v).toFixed(1) + '" stroke="' + color + '" stroke-dasharray="4 3" stroke-width="2"/>';
      s += '<circle cx="' + X(u.t).toFixed(1) + '" cy="' + Y(u.v).toFixed(1) + '" r="3.5" fill="' + color + '"/></svg>';
      return s;
    }
    function fechaInput(id, valor, etiqueta){
      return '<label style="font-size:11.5px;color:var(--ink-soft);display:inline-flex;gap:4px;align-items:center;">' + etiqueta +
        '<input type="date" data-k="' + id + '" value="' + esc(valor || "") + '" style="font-size:12px;padding:2px 4px;border:1px solid var(--line);border-radius:6px;"></label>';
    }

    /* c: {slug,nombre,insc,ini,fin,nps:{score,total}|null,metaInsc,cierre,finCurso,serieInsc,serieTasa,correos,agosto}
       ctx: {hoy, guardar(slug, campos)} */
    function tarjeta(c, ctx){
      const tasa = pct(c.fin, c.insc), tasaIni = pct(c.fin, c.ini), pctIni = pct(c.ini, c.insc);
      const okTasa = c.insc ? tasa >= META_TASA : null;
      const okIni = c.ini ? tasaIni >= META_TASA : null;
      const okNps = c.nps && c.nps.total ? c.nps.score >= META_NPS : null;
      const base = c.inscGrupo != null ? c.inscGrupo : c.insc;
      const pctMeta = c.metaInsc ? pct(base, c.metaInsc) : null;
      const okInsc = pctMeta === null ? null : pctMeta >= 100;

      const tiles =
        tile("Inscritos", f0(c.insc), pctMeta === null ? "Sin meta definida" : f0(pctMeta) + "% de la meta (" + f0(c.metaInsc) + (c.inscGrupo != null && c.inscGrupo !== c.insc ? ", suma de ediciones: " + f0(c.inscGrupo) : "") + ")", col(okInsc), pctMeta === null ? "" : barra(base, c.metaInsc, col(okInsc), null)) +
        tile("Iniciaron", f0(c.ini), f1(pctIni) + "% sobre inscritos", AZUL, barra(c.ini, c.insc, AZUL, null)) +
        tile("Terminaron (sobre iniciaron)", c.ini ? f1(tasaIni) + "%" : "—", f0(c.fin) + " personas · meta " + META_TASA + "%", col(okIni), c.ini ? barra(tasaIni, 100, col(okIni), META_TASA) : "") .replace(/<\/div>$/, (c.insc ? '<div style="margin-top:7px;padding-top:6px;border-top:1px solid var(--line);font-size:12px;color:var(--ink-soft);">Sobre inscritos: <b style="font-size:15px;color:' + col(okTasa) + '">' + f1(tasa) + '%</b> <span style="color:' + col(okTasa) + ';font-weight:600;">· meta ' + META_TASA + '%</span></div>' : '') + '</div>') +
        tile("NPS", c.nps && c.nps.total ? signo(c.nps.score) : "—", c.nps && c.nps.total ? c.nps.total.toLocaleString("es-MX") + " resp. · meta " + META_NPS : "Sin respuestas · meta " + META_NPS, col(okNps), c.nps && c.nps.total ? barra(Math.max(c.nps.score, 0), 100, col(okNps), META_NPS) : "");

      // correos
      let correos;
      if(!c.correos) correos = '<div style="font-size:12.5px;color:var(--ink-soft);">Sin campañas de Brevo esta semana para este curso.</div>';
      else {
        const k = c.correos;
        const fila = (etq, n, w, color, nota) => '<div style="margin-top:7px;"><div style="display:flex;justify-content:space-between;font-size:12px;"><span style="color:var(--ink-soft);font-weight:600;">' + etq + '</span><span><b style="font-size:14px;">' + f0(n) + '</b>' + (nota ? ' <span style="color:' + color + ';font-weight:700;">' + nota + '</span>' : '') + '</span></div>' +
          '<div style="height:12px;background:#eceaf6;border-radius:6px;margin-top:3px;"><div style="width:' + Math.max(n > 0 ? 2 : 0, Math.min(100, w)) + '%;height:100%;background:' + color + ';border-radius:6px;"></div></div></div>';
        correos = '<div style="font-size:12.5px;color:var(--ink-soft);"><b style="font-size:18px;color:var(--ink);">' + f0(k.n) + '</b> ' + (k.n === 1 ? "campaña" : "campañas") + ' enviadas esta semana</div>' +
          fila("Correos enviados", k.enviados, 100, AZUL, "") +
          fila("Llegaron", k.entregados, pct(k.entregados, k.enviados), AZUL, f1(pct(k.entregados, k.enviados)) + "% de los enviados") +
          fila("Abiertos", k.aperturas, pct(k.aperturas, k.enviados), AZUL, f1(pct(k.aperturas, k.entregados)) + "% de los que llegaron");
      }

      // contraste agosto
      let ag;
      if(!c.agosto) ag = '<div style="font-size:12.5px;color:var(--ink-soft);">Sin métricas de agosto capturadas.</div>';
      else {
        const a = c.agosto, ta = a.ini ? pct(a.fin, a.ini) : null;
        const fila = (n, ahora, antes, unidad) => '<tr><td style="padding:2px 8px 2px 0;color:var(--ink-soft);">' + n + '</td><td style="padding:2px 8px;">' + antes + '</td><td style="padding:2px 8px;font-weight:600;">' + ahora + '</td><td style="padding:2px 0;font-weight:600;color:' + (ahora - antes >= 0 ? VERDE : ROJO) + ';">' + signo(r1(ahora - antes)) + unidad + '</td></tr>';
        ag = '<table style="border-collapse:collapse;font-size:12.5px;"><tr style="color:var(--ink-soft);font-size:11.5px;"><td></td><td style="padding:0 8px;">Agosto</td><td style="padding:0 8px;">Hoy</td><td>Cambio</td></tr>' +
          (a.insc != null ? fila("Inscritos", c.insc, a.insc, "") : "") + (a.ini != null ? fila("Iniciaron", c.ini, a.ini, "") : "") +
          (a.insc ? fila("Tasa s/ inscritos", r1(tasa), r1(pct(a.fin, a.insc)), " pp") : "") + (ta !== null ? fila("Tasa s/ iniciaron", r1(tasaIni), r1(ta), " pp") : "") +
          (a.nps != null && c.nps && c.nps.total ? fila("NPS", c.nps.score, a.nps, " pts") : "") + '</table>';
      }

      // tendencias
      const hoy = ctx.hoy;
      const pi = proyeccionInscritos({actual: base, meta: c.metaInsc, serie: c.serieInsc, hoy, cerrada: !!c.convFinalizada, cierre: c.cierre ? Date.parse(c.cierre + "T12:00:00Z") : null});
      let txtI;
      if(pi.estado === "sinMeta") txtI = "Define la meta de inscritos para proyectar.";
      else if(pi.estado === "sinCierre") txtI = "Faltan " + f0(pi.faltan) + " para la meta. Captura la fecha de cierre para proyectar.";
      else if(pi.estado === "cumplida") txtI = "Meta cumplida.";
      else if(pi.estado === "cerrada") txtI = "Convocatoria cerrada con " + f0(base) + " de " + f0(c.metaInsc) + ".";
      else if(pi.superada) txtI = '<b style="color:' + VERDE + '">Meta ya superada</b>, con la convocatoria abierta: al cierre (' + pi.restan + ' días) estaríamos en <b>' + (pi.final === null ? "—" : f0(pi.final)) + "</b> con el ritmo actual (" + (pi.ritmo === null ? "—" : f1(pi.ritmo)) + " por día).";
      else txtI = (pi.llega ? '<b style="color:' + VERDE + '">Sí llegamos</b>' : '<b style="color:' + ROJO + '">No llegamos</b>') + " a la meta: cerraríamos en " + (pi.final === null ? "—" : f0(pi.final)) + " con el ritmo actual (" + (pi.ritmo === null ? "—" : f1(pi.ritmo)) + " por día). Quedan " + pi.restan + " días: hay que cerrar <b>" + f1(pi.necesarios) + " por día</b> (" + f0(pi.faltan) + " faltan).";
      const finI = pi.estado === "abierta" && pi.final !== null ? {t: Date.parse(c.cierre + "T12:00:00Z"), v: pi.final} : null;

      const pt = proyeccionTasa({actual: tasa, serie: c.serieTasa, hoy, cerrada: !!c.opFinalizada, fin: c.finCurso ? Date.parse(c.finCurso + "T12:00:00Z") : null, meta: META_TASA});
      let txtT;
      if(!c.ini) txtT = "Aún nadie inicia: sin tendencia.";
      else if(pt.estado === "cumplida") txtT = "La tasa sobre inscritos ya supera la meta de " + META_TASA + "%.";
      else if(pt.estado === "sinHistorial") txtT = "Necesito al menos dos cortes semanales para proyectar.";
      else if(pt.superada) txtT = '<b style="color:' + VERDE + '">Meta de ' + META_TASA + '% ya superada</b>, con el curso en operación: al cierre estaríamos en <b>' + f1(pt.final) + "%</b> (" + signo(pt.ritmoSemana) + " pp por semana)" + (pt.supuesto ? " · supuesto: 8 semanas, captura el fin del curso" : "") + ".";
      else txtT = (pt.llega ? '<b style="color:' + VERDE + '">Sí llegaríamos</b>' : '<b style="color:' + ROJO + '">No llegaríamos</b>') + " al " + META_TASA + "%: terminaríamos en " + f1(pt.final) + "% (" + signo(pt.ritmoSemana) + " pp por semana)" + (pt.supuesto ? " · supuesto: 8 semanas, captura el fin del curso" : "") + ".";
      const finT = pt.estado === "abierta" ? {t: hoy + pt.restan * DIA, v: pt.final} : null;

      return '<div data-slug="' + esc(c.slug) + '" style="background:#f7f6fd;border:1px solid var(--line);border-radius:16px;padding:16px;margin-bottom:16px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">' +
        '<div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;"><div style="font-size:17px;font-weight:700;">' + esc(c.nombre) + '</div>' +
        '<label style="font-size:11.5px;color:var(--ink-soft);display:inline-flex;gap:4px;align-items:center;">Meta de inscritos<input type="number" data-meta="1" value="' + (c.metaInsc || "") + '" placeholder="p. ej. 500" style="width:80px;font-size:12px;padding:2px 6px;border:1px solid var(--line);border-radius:6px;"></label></div>' +
        (c.gens ? '<div style="font-size:12px;color:var(--ink-soft);">' + c.gens.length + ' generaciones unificadas</div>' : '<div style="display:flex;gap:12px;flex-wrap:wrap;">' + fechaInput("cierreConvocatoria", c.cierre, "Cierra convocatoria") + fechaInput("finCurso", c.finCurso, "Fin del curso") + '</div>') + '</div>' +
        (c.gens ? '' : '<div data-extra="' + esc(c.slug) + '" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px;"></div>') +
        '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px;">' + tiles + '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;">' +
        '<div style="background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;"><div style="font-size:12px;font-weight:700;margin-bottom:6px;">Correos esta semana</div>' + correos + '</div>' +
        '<div style="background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;"><div style="font-size:12px;font-weight:700;margin-bottom:6px;">Contraste con agosto</div>' + ag + '</div>' +
        '<div style="background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;"><div style="font-size:12px;font-weight:700;">Tendencia de inscripciones</div>' + spark(c.serieInsc || [], finI, c.metaInsc, TEAL) + '<div style="font-size:12.5px;">' + txtI + '</div></div>' +
        '<div style="background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;"><div style="font-size:12px;font-weight:700;">Tendencia de terminación (sobre inscritos)</div>' + spark(c.serieTasa || [], finT, META_TASA, AZUL) + '<div style="font-size:12.5px;">' + txtT + '</div></div>' +
        '</div>' + detalleGens(c) + '</div>';
    }
    function detalleGens(c){
      if(!c.gens) return "";
      const th = 'style="text-align:left;font-size:11px;font-weight:600;color:var(--ink-soft);padding:2px 8px 6px 0;white-space:nowrap;"';
      const mini = (v, max, color, marca) => '<div style="position:relative;height:5px;background:#eceaf6;border-radius:3px;margin-top:3px;min-width:70px;"><div style="width:' + Math.max(0, Math.min(100, max > 0 ? v / max * 100 : 0)) + '%;height:100%;background:' + color + ';border-radius:3px;"></div>' + (marca != null ? '<div style="position:absolute;left:' + marca + '%;top:-2px;width:1.5px;height:9px;background:#0e0e55;"></div>' : '') + '</div>';
      const fila = g => {
        const ta = g.insc ? pct(g.fin, g.insc) : null, tai = g.ini ? pct(g.fin, g.ini) : null, okT = ta === null ? null : ta >= META_TASA;
        const tieneNps = g.nps && g.nps.total, okN = tieneNps ? g.nps.score >= META_NPS : null;
        const td = 'style="padding:7px 8px 7px 0;border-top:1px solid var(--line);vertical-align:top;font-size:12.5px;"';
        return '<tr data-slug="' + esc(g.slug) + '">' +
          '<td ' + td + '><b>' + esc(g.nombre) + '</b>' +
            '<div data-extra="' + esc(g.slug) + '" class="tj-extra" style="display:flex;gap:5px;flex-wrap:nowrap;align-items:center;margin-top:4px;white-space:nowrap;"></div></td>' +
          '<td ' + td + '><b>' + f0(g.insc) + '</b></td>' +
          '<td ' + td + '><b>' + f0(g.ini) + '</b> <span style="color:var(--ink-soft);">' + f1(pct(g.ini, g.insc)) + '%</span>' + mini(g.ini, g.insc, AZUL) + '</td>' +
          '<td ' + td + '><b style="color:' + col(okT) + '">' + f0(g.fin) + '</b> <span style="font-weight:600;color:' + col(okT) + '">' + (ta === null ? "—" : f1(ta) + "%") + '</span>' + (ta === null ? "" : mini(ta, 100, col(okT), META_TASA)) + '<div style="font-size:11px;color:var(--ink-soft);margin-top:2px;">vs <b style="color:' + col(tai === null ? null : tai >= META_TASA) + '">' + (tai === null ? "—" : f1(tai) + "%") + '</b> s/ iniciaron (meta ' + META_TASA + '%)</div></td>' +
          '<td ' + td + '><b style="color:' + col(okN) + '">' + (tieneNps ? signo(g.nps.score) : "—") + '</b>' + (tieneNps ? ' <span style="color:var(--ink-soft);">(' + g.nps.total.toLocaleString("es-MX") + ')</span>' + mini(Math.max(g.nps.score, 0), 100, col(okN), META_NPS) : "") + '</td>' +
          '<td ' + td + '><div style="display:flex;flex-direction:column;gap:3px;">' + fechaInput("cierreConvocatoria", g.cierre, "Cierra") + fechaInput("finCurso", g.finCurso, "Fin") + '</div></td></tr>';
      };
      return '<div style="margin-top:14px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 14px 4px;overflow:auto;"><div style="font-size:12px;font-weight:700;margin-bottom:6px;">Detalle por generación</div>' +
        '<style>.tj-extra button,.tj-extra a{padding:2px 8px!important;font-size:11px!important;line-height:1.4!important;white-space:nowrap!important;margin:0!important;}.tj-extra{overflow-x:auto;}</style>' + '<table style="border-collapse:collapse;width:100%;"><thead><tr><th ' + th + '>Generación</th><th ' + th + '>Inscritos</th><th ' + th + '>Iniciaron</th><th ' + th + '>Terminaron · % s/ inscritos (meta ' + META_TASA + '%) vs % s/ iniciaron</th><th ' + th + '>NPS · meta ' + META_NPS + '</th><th ' + th + '>Fechas</th></tr></thead><tbody>' + c.gens.map(fila).join("") + '</tbody></table></div>';
    }

    api.render = function(box, cursos, ctx){
      box.innerHTML = cursos.map(c => tarjeta(c, ctx)).join("");
      if(ctx.extras) box.querySelectorAll("[data-extra]").forEach(n => ctx.extras(n.getAttribute("data-extra"), n));
      box.querySelectorAll("input[data-meta]").forEach(inp => inp.addEventListener("change", () => {
        const slug = inp.closest("[data-slug]").getAttribute("data-slug");
        const c = cursos.find(x => x.slug === slug);
        if(!c || !c.familia || !ctx.guardarMeta) { alert("Este curso no tiene familia: define la meta desde el curso."); return; }
        ctx.guardarMeta(c.familia, c.clienteId, c.anio, inp.value.trim() ? parseInt(inp.value.trim(), 10) : null);
      }));
      box.querySelectorAll("input[type=date]").forEach(inp => inp.addEventListener("change", () => {
        const slug = inp.closest("[data-slug]").getAttribute("data-slug");
        const campos = {}; campos[inp.getAttribute("data-k")] = inp.value || null;
        ctx.guardar(slug, campos);
      }));
    };
  }

  if(typeof module !== "undefined" && module.exports) module.exports = api; else root.HomeTarjetas = api;
})(typeof window !== "undefined" ? window : this);
