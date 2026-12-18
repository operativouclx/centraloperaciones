/* Reporte de cliente con página general + una página por participante.
   Para los cursos de cliente Alianza (pocos participantes). Misma hoja que el reporte
   de Santander: 1240 x 958 lógicos, carta horizontal al imprimir (documentoImpresion).
   Tres identidades: "uclx" (Desarrollo Gerencial, Trepcamp), "miprepa" y "iberotech".

   Entrada d:
   { marca, curso, subtitulo, corte, comparativo ("2 de noviembre"), etiquetas [..pills..],
     clienteSrc, clienteNombre, logoCursoSrc,
     kpi: {plat, act, inact, fin}, prev: {plat, act, inact, fin} | null,
     tramos: {b1,b2,b3,b4,fin}, resumen: {titulo, texto}, nota,
     participantes: [{nombre, avance, prevAvance, hechas, total, siguiente,
        ultima: {texto}, modulos:[{n, nombre, hechas, total}], onboarding, cierre,
        calificaciones:[{nombre, valor, max, detalle}], sinCalif}] } */
(function(root, factory){
  if(typeof module === "object" && module.exports) module.exports = factory();
  else root.ReporteParticipantes = factory();
})(typeof self !== "undefined" ? self : this, function(){

  const esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  const MARCAS = {
    uclx: {
      fuente: "Barlow", fontUrl: "https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700;800&family=Barlow+Condensed:wght@600;700&display=swap",
      fondo: "#ffffff", tinta: "#0d0b4f", suave: "#6b6a8f", linea: "#e3e1f3",
      hero: "linear-gradient(110deg,#0b0a5c 0%,#2a1fa0 55%,#7a66ff 100%)",
      kpi: ["linear-gradient(140deg,#2f86ee,#5a7df0)", "linear-gradient(140deg,#7a66ff,#5b4ae0)", "linear-gradient(140deg,#231a9b,#0e0b63)", "linear-gradient(140deg,#231a9b,#0b0a5c)"],
      crema: "#fbf5ee", acento: "#6b46f0", acento2: "#4f8cf0", oscuro: "linear-gradient(160deg,#0f0c6a,#0b0a4a)", anillo: "#6fb3ff", pista: "rgba(255,255,255,.12)",
      logoUclx: "assets/reporte/uclx.svg", logoCurso: "assets/reporte/desarrollo-gerencial.png", logoClienteDef: "assets/reporte/trepcamp.png",
      pie: "UCLX"
    },
    miprepa: {
      fuente: "Poppins", fontUrl: "https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap",
      fondo: "#ffffff", tinta: "#144071", suave: "#5f7590", linea: "#dde5ee",
      hero: "linear-gradient(110deg,#144071 0%,#135D9C 60%,#2294D1 100%)",
      kpi: ["linear-gradient(140deg,#2294D1,#135D9C)", "linear-gradient(140deg,#1EA393,#16806f)", "linear-gradient(140deg,#144071,#0d2c50)", "linear-gradient(140deg,#DEA84D,#c68e30)"],
      crema: "#faf3e3", acento: "#DEA84D", acento2: "#2294D1", oscuro: "linear-gradient(160deg,#144071,#0d2c50)", anillo: "#DEA84D", pista: "rgba(255,255,255,.14)",
      logoUclx: "assets/reporte/uclx.svg", logoCursoUrl: "https://miprepa.online/assets/mi-prepa-Bkd7mm_p.svg", logoCursoFondo: "#144071", logoCursoTexto: "mi prepa",
      extras: [{src: "https://iberotech.org/assets/logo-iberotech-DOidqmuK.svg", texto: "Iberotech"}],
      pie: "UCLX"
    },
    iberotech: {
      fuente: "Public Sans", fontUrl: "https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;500;600;700;800&display=swap",
      fondo: "#ffffff", tinta: "#141821", suave: "#5d6677", linea: "#e1e4ea",
      hero: "linear-gradient(110deg,#141821 0%,#17365E 65%,#2b5a93 100%)",
      kpi: ["linear-gradient(140deg,#2b5a93,#17365E)", "linear-gradient(140deg,#17365E,#102846)", "linear-gradient(140deg,#141821,#0b0e15)", "linear-gradient(140deg,#4f78a8,#2b5a93)"],
      crema: "#f2f2f5", acento: "#17365E", acento2: "#4f78a8", oscuro: "linear-gradient(160deg,#17365E,#0e2340)", anillo: "#8fb4e3", pista: "rgba(255,255,255,.14)",
      logoUclx: "assets/reporte/uclx.svg", logoCursoUrl: "https://iberotech.org/assets/logo-iberotech-DOidqmuK.svg", logoCursoTexto: "Iberoamerican Technology Foundation",
      extras: [{src: "assets/reporte/trepcamp.png", texto: "Trepcamp"}],
      pie: "UCLX"
    }
  };

  const num = n => Number(n || 0).toLocaleString("en-US");
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;

  // Chip de cambio contra el corte anterior: "Sin cambio · 2 nov: 1" / "▲ +1 · 2 nov: 0".
  function chip(cur, prev, comp, oscuro, sufijo){
    if(prev == null) return "";
    const c = oscuro ? "background:rgba(255,255,255,.18);color:#fff;" : "background:#efeef7;color:#6b6a8f;";
    const dif = cur - prev, s = sufijo || "";
    const t = dif === 0 ? "Sin cambio" : (dif > 0 ? "▲ +" : "▼ ") + dif + s;
    return '<span style="' + c + 'font-size:11px;font-weight:600;padding:3px 10px;border-radius:12px;white-space:nowrap;letter-spacing:.2px;">' + esc(t) + " · " + esc(comp) + ": " + prev + s + "</span>";
  }

  function logoCurso(d, B){
    if(B.logoCurso) return '<img src="' + esc(d.logoCursoSrc || B.logoCurso) + '" style="height:46px;width:auto;">';
    const url = d.logoCursoSrc || B.logoCursoUrl;
    const fb = esc(B.logoCursoTexto || "");
    const fondo = B.logoCursoFondo ? "background:" + B.logoCursoFondo + ";padding:10px 16px;border-radius:12px;" : "";
    return '<span style="display:inline-flex;align-items:center;' + fondo + '"><img src="' + esc(url) + '" style="height:34px;width:auto;" onerror="this.outerHTML=\'<b style=&quot;font-size:18px;color:' + (B.logoCursoFondo ? "#fff" : B.tinta) + '&quot;>' + fb + '</b>\'"></span>';
  }

  function cabecera(d, B){
    const cli = d.clienteSrc || B.logoClienteDef
      ? '<img src="' + esc(d.clienteSrc || B.logoClienteDef) + '" style="height:38px;width:auto;">'
      : (d.clienteNombre ? '<b style="font-size:20px;color:' + B.tinta + ';">' + esc(d.clienteNombre) + "</b>" : "");
    const extras = (B.extras || []).map(e => '<img src="' + esc(e.src) + '" style="height:34px;width:auto;" onerror="this.outerHTML=\'<b style=&quot;font-size:16px;&quot;>' + esc(e.texto) + '</b>\'"><div style="width:1px;height:34px;background:' + B.linea + ';"></div>').join("");
    return '<div style="display:flex;align-items:center;justify-content:space-between;">' + logoCurso(d, B) +
      '<div style="display:flex;align-items:center;gap:18px;">' +
      (cli ? '<span style="font-size:11px;letter-spacing:2.6px;color:' + B.suave + ';font-weight:600;">REPORTE PARA</span>' + cli + '<div style="width:1px;height:34px;background:' + B.linea + ';"></div>' : "") + extras +
      '<img src="' + esc(B.logoUclx) + '" style="height:30px;width:auto;"></div></div>';
  }

  function pie(d, B, pagina, nota){
    return '<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:30px;margin-top:auto;">' +
      '<div style="font-size:11.5px;color:' + B.suave + ';line-height:1.45;max-width:820px;">' + esc(nota || "") + "</div>" +
      '<div style="display:flex;align-items:center;gap:14px;font-size:11px;letter-spacing:1px;color:' + B.suave + ';font-weight:600;white-space:nowrap;">' + esc(B.pie + " · " + d.curso) +
      '<span style="background:' + B.tinta + ';color:#fff;border-radius:16px;min-width:40px;height:34px;display:inline-flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;">' + pagina + "</span></div></div>";
  }

  const HOJA = (B, inner) => '<div class="pg" style="width:1240px;height:958px;background:' + B.fondo + ";font-family:'" + B.fuente + "',sans-serif;color:" + B.tinta +
    ';padding:46px 58px 40px;display:flex;flex-direction:column;gap:26px;box-sizing:border-box;"><style>@import url(' + B.fontUrl + ");</style>" + inner + "</div>";

  function paginaGeneral(d, B, nPag){
    const k = d.kpi, p = d.prev || null, comp = d.comparativo ? d.comparativo.replace(/^(\d+) de (\w{3})\w*$/, "$1 $2") : "corte ant.";
    const pills = (d.etiquetas || []).map((t, i) => '<span style="' + (i === 0 ? "background:#fff;color:" + B.tinta + ";" : "border:1px solid rgba(255,255,255,.6);color:#fff;") +
      'font-size:13.5px;font-weight:600;padding:7px 18px;border-radius:20px;">' + esc(t) + "</span>").join("");
    const hero = '<div style="background:' + B.hero + ';border-radius:28px;padding:38px 48px;color:#fff;position:relative;overflow:hidden;">' +
      '<div style="font-size:12px;letter-spacing:3.4px;font-weight:600;opacity:.8;">REPORTE DE AVANCE · CORTE AL ' + esc(String(d.corte).toUpperCase()) + "</div>" +
      '<div style="font-size:58px;font-weight:700;letter-spacing:-1px;margin:10px 0 2px;">' + esc(d.curso) + "</div>" +
      '<div style="font-size:21px;opacity:.88;font-weight:400;">' + esc(d.subtitulo || "") + "</div>" +
      '<div style="display:flex;gap:12px;margin-top:22px;">' + pills + "</div></div>";
    const tarjeta = (i, n, t, s, pv) => '<div style="flex:1;background:' + B.kpi[i] + ';border-radius:26px;padding:26px 28px;color:#fff;min-height:250px;display:flex;flex-direction:column;justify-content:space-between;">' +
      '<div style="display:flex;justify-content:flex-end;">' + chip(n, pv, comp, true) + "</div>" +
      '<div><div style="font-size:84px;font-weight:600;line-height:1;margin-bottom:10px;' + (n === 0 ? "opacity:.45;" : "") + '">' + num(n) + "</div>" +
      '<div style="font-size:20px;font-weight:700;">' + t + '</div><div style="font-size:14px;opacity:.8;margin-top:2px;">' + s + "</div></div></div>";
    const kpis = '<div style="display:flex;gap:20px;">' +
      tarjeta(0, k.plat, "En plataforma", k.plat === 1 ? "persona con acceso al curso" : "personas con acceso al curso", p && p.plat) +
      tarjeta(1, k.act, "Activos", "con progreso mayor a 0%", p && p.act) +
      tarjeta(2, k.inact, "Inactivos", "en plataforma sin progreso", p && p.inact) +
      tarjeta(3, k.fin, "Terminaron", "completaron el 100% del curso", p && p.fin) + "</div>";
    const t = d.tramos || {};
    const tr = [["1–25%", t.b1], ["26–50%", t.b2], ["51–79%", t.b3], ["80–99%", t.b4], ["TERMINARON", t.fin]];
    const tramos = '<div style="flex:1.05;background:' + B.crema + ';border-radius:24px;padding:26px 30px;">' +
      '<div style="font-size:12px;letter-spacing:3px;color:' + B.suave + ';font-weight:600;margin-bottom:18px;">TRAMOS DE AVANCE · SOBRE ACTIVOS</div>' +
      '<div style="display:flex;gap:10px;">' + tr.map(function(x, i){
        const on = (x[1] || 0) > 0;
        return '<div style="flex:1;"><div style="height:16px;border-radius:9px;background:' + (on ? "linear-gradient(90deg," + B.acento2 + "," + B.acento + ")" : "#fff") + ';border:1px solid ' + B.linea + ';"></div>' +
          '<div style="display:flex;align-items:baseline;gap:8px;margin-top:10px;"><span style="font-size:12.5px;font-weight:700;">' + x[0] + '</span><span style="font-size:24px;font-weight:600;' + (on ? "" : "opacity:.3;") + '">' + (x[1] || 0) + "</span></div></div>";
      }).join("") + "</div></div>";
    const res = d.resumen || {};
    const resumen = '<div style="flex:1;border:1.5px solid ' + B.acento + ';border-radius:24px;padding:26px 30px;">' +
      '<div style="font-size:12px;letter-spacing:3px;color:' + B.suave + ';font-weight:600;margin-bottom:12px;">RESUMEN DEL PERIODO</div>' +
      '<div style="font-size:21px;font-weight:700;line-height:1.25;margin-bottom:10px;">' + esc(res.titulo || "") + "</div>" +
      '<div style="font-size:14px;color:' + B.suave + ';line-height:1.5;">' + esc(res.texto || "") + "</div></div>";
    return HOJA(B, cabecera(d, B) + hero + kpis + '<div style="display:flex;gap:20px;">' + tramos + resumen + "</div>" + pie(d, B, nPag, d.nota));
  }

  function anillo(p, B){
    const size = 180, th = 16, r = (size - th) / 2, c = 2 * Math.PI * r, f = c * Math.min(p, 100) / 100;
    return '<div style="position:relative;width:' + size + 'px;height:' + size + 'px;margin:6px auto 14px;">' +
      '<svg width="' + size + '" height="' + size + '" style="position:absolute;inset:0;"><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + B.pista + '" stroke-width="' + th + '"/>' +
      '<circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" fill="none" stroke="' + B.anillo + '" stroke-width="' + th + '" stroke-linecap="round" stroke-dasharray="' + f.toFixed(1) + " " + (c - f).toFixed(1) + '" transform="rotate(-90 ' + size / 2 + " " + size / 2 + ')"/></svg>' +
      '<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;"><div style="font-size:48px;font-weight:600;">' + p + '%</div><div style="font-size:11px;letter-spacing:2.6px;opacity:.75;font-weight:600;">DEL CURSO</div></div></div>';
  }

  function paginaPersona(d, B, x, nPag){
    const comp = d.comparativo ? d.comparativo.replace(/^(\d+) de (\w{3})\w*$/, "$1 $2") : "corte ant.";
    const hero = '<div style="background:' + B.hero + ';border-radius:28px;padding:32px 48px;color:#fff;display:flex;justify-content:space-between;align-items:center;gap:20px;">' +
      '<div><div style="font-size:12px;letter-spacing:3.4px;font-weight:600;opacity:.8;">AVANCE INDIVIDUAL</div>' +
      '<div style="font-size:46px;font-weight:700;letter-spacing:-.5px;margin-top:6px;">' + esc(x.nombre) + "</div></div>" +
      '<span style="border:1px solid rgba(255,255,255,.6);font-size:13.5px;font-weight:600;padding:7px 18px;border-radius:20px;white-space:nowrap;">Corte: ' + esc(d.corte) + "</span></div>";
    const izq = '<div style="width:390px;background:' + B.oscuro + ';border-radius:26px;padding:28px 30px;color:#fff;display:flex;flex-direction:column;">' +
      '<div style="font-size:12px;letter-spacing:3px;font-weight:600;opacity:.75;">AVANCE EN EL CURSO</div>' + anillo(x.avance || 0, B) +
      '<div style="text-align:center;margin-bottom:16px;">' + chip(x.avance || 0, x.prevAvance, comp, true, "%") + "</div>" +
      '<div style="border-top:1px solid rgba(255,255,255,.18);padding-top:14px;display:flex;flex-direction:column;gap:12px;">' +
      [["ACTIVIDADES FINALIZADAS", x.hechas != null ? x.hechas + " de " + x.total : "—"], ["SIGUIENTE PENDIENTE", x.siguiente || "—"], ["ÚLTIMA ACTIVIDAD COMPLETADA", x.ultima || "—"]].map(function(f){
        return '<div><div style="font-size:10.5px;letter-spacing:2.4px;opacity:.7;font-weight:600;">' + f[0] + '</div><div style="font-size:18px;font-weight:600;margin-top:2px;">' + esc(f[1]) + "</div></div>";
      }).join("") + "</div></div>";
    const mods = x.modulos || [];
    const estado = m => m.hechas >= m.total && m.total > 0 ? "COMPLETO" : (m.hechas > 0 ? "EN CURSO" : "SIN INICIAR");
    const colE = e => e === "COMPLETO" ? B.tinta : (e === "EN CURSO" ? B.acento : "#b9b7d3");
    const stepper = '<div style="display:flex;align-items:center;margin:8px 0 14px;">' + mods.map(function(m, i){
      const e = estado(m), c = colE(e);
      const circ = '<div style="width:48px;height:48px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:600;' +
        (e === "SIN INICIAR" ? "background:#fff;border:2px solid " + B.linea + ";color:#9a98b8;" : "background:" + c + ";color:#fff;" + (e === "EN CURSO" ? "box-shadow:0 0 0 5px " + B.linea + ";" : "")) + '">' + (m.n || i + 1) + "</div>";
      return circ + (i < mods.length - 1 ? '<div style="flex:1;height:3px;background:' + (e === "COMPLETO" ? B.tinta : B.linea) + ';"></div>' : "");
    }).join("") + "</div>";
    const cols = '<div style="display:flex;gap:10px;">' + mods.map(function(m){
      const e = estado(m), c = colE(e), w = pct(m.hechas, m.total);
      return '<div style="flex:1;text-align:center;"><div style="font-size:15px;font-weight:600;line-height:1.2;min-height:38px;">' + esc(m.nombre) + "</div>" +
        '<div style="height:12px;border-radius:7px;background:#fff;border:1px solid ' + B.linea + ';margin:12px 2px 8px;overflow:hidden;"><div style="height:100%;width:' + w + "%;background:" + (e === "COMPLETO" ? B.tinta : B.acento) + ';"></div></div>' +
        '<div style="font-size:13px;font-weight:700;letter-spacing:.6px;color:' + c + ';">' + e + '</div><div style="font-size:12px;color:' + B.suave + ';">' + m.hechas + " de " + m.total + "</div></div>";
    }).join("") + "</div>";
    const der = '<div style="flex:1;background:' + B.crema + ';border-radius:26px;padding:28px 32px;display:flex;flex-direction:column;">' +
      '<div style="font-size:12px;letter-spacing:3px;color:' + B.suave + ';font-weight:600;margin-bottom:18px;">RECORRIDO POR MÓDULOS · ACTIVIDADES FINALIZADAS</div>' + stepper + cols +
      '<div style="margin-top:auto;border-top:1px solid ' + B.linea + ';padding-top:12px;display:flex;justify-content:space-between;font-size:12px;color:' + B.suave + ';">' +
      '<span style="display:flex;gap:16px;"><span><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + B.tinta + ';margin-right:5px;"></i>Completo</span><span><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + B.acento + ';margin-right:5px;"></i>En curso</span><span><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:#fff;border:1px solid ' + B.linea + ';margin-right:5px;"></i>Sin iniciar</span></span>' +
      "<span>" + esc([x.onboarding ? "Onboarding " + x.onboarding : "", x.cierre ? "Cierre " + x.cierre : ""].filter(Boolean).join(" · ")) + "</span></div></div>";
    const cal = x.calificaciones || [];
    const califs = cal.length ? '<div><div style="font-size:12px;letter-spacing:3px;color:' + B.suave + ';font-weight:600;margin-bottom:12px;">CALIFICACIONES OBTENIDAS' + (x.sinCalif ? " · " + esc(x.sinCalif).toUpperCase() : "") + "</div>" +
      '<div style="display:flex;gap:16px;">' + cal.map(function(c){
        const w = c.max ? Math.min(100, 100 * c.valor / c.max) : 0;
        return '<div style="flex:1;background:#fff;border:1px solid ' + B.linea + ';border-radius:20px;padding:18px 20px;"><div style="font-size:11px;letter-spacing:2.2px;color:' + B.suave + ';font-weight:600;">' + esc(String(c.nombre).toUpperCase()) + "</div>" +
          '<div style="margin:6px 0 8px;"><span style="font-size:36px;font-weight:600;">' + esc(c.valor) + '</span><span style="font-size:15px;color:' + B.suave + ';"> / ' + esc(c.max) + "</span></div>" +
          '<div style="height:9px;border-radius:5px;background:' + B.linea + ';overflow:hidden;"><div style="height:100%;width:' + w + "%;background:" + B.acento2 + ';border-radius:5px;"></div></div>' +
          '<div style="font-size:12px;color:' + B.suave + ';margin-top:8px;">' + esc(c.detalle || "") + "</div></div>";
      }).join("") + "</div></div>" : "";
    const nota = d.notaPersona || "";
    return HOJA(B, cabecera(d, B) + hero + '<div style="display:flex;gap:20px;">' + izq + der + "</div>" + califs + pie(d, B, nPag, nota));
  }

  // Devuelve las páginas (strings HTML): general + una por participante.
  function paginas(d){
    const B = MARCAS[d.marca] || MARCAS.uclx;
    const out = [paginaGeneral(d, B, 1)];
    (d.participantes || []).forEach((x, i) => out.push(paginaPersona(d, B, x, i + 2)));
    return out;
  }

  return {paginas, MARCAS};
});
