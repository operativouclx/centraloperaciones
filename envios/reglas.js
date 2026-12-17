/* Reglas de la UX del participante: qué correo le toca hoy a cada persona. */
(function(root, factory){
  if(typeof module === "object" && module.exports) module.exports = factory();
  else root.EnviosReglas = factory();
})(typeof self !== "undefined" ? self : this, function(){
  const CORREOS = {
    C1: "Bienvenida y accesos", C2: "Reenvío de acceso", C3: "Primera tarea (0%)",
    C4: "Arranque", C5: "A la mitad", E1: "Antes de Matemáticas", E2: "Examen Ceneval", E3: "Examen Ceneval (egresados)",
    C7: "Felicitación y encuesta", Q: "Quincenal", M1: "Mensual 1", M2: "Mensual 2", M3: "Mensual 3",
    G1: "Infografía del examen", G2: "Invitación al periodo", G3: "Recordatorio de documentos", G4: "Corrige tu documento", G5: "Tu CREX", G6: "Resultados y certificado",
    F1: "Recta final (80-99%)", D1: "Diagnóstico pendiente", S1: "Ya puedes presentar tu simulador", S2: "Te falta un simulador para terminar", R7: "Recordatorio de encuesta",
    K1: "Generación actual: haz tu diagnóstico", K2: "Generación actual: presenta tu simulador", K3: "Generación actual: te falta un simulador", K4: "Generación actual: cuéntanos tu experiencia"
  };
  const dias = (desde, hoy) => desde ? Math.floor((Date.parse(hoy) - Date.parse(desde)) / 86400000) : null;

  // p: {estado, progreso, avanceDesde, altaPlataforma, envios:[{c,f}], noEscribir,
  //     terminos, diagnostico, simuladores, encuesta}  (los 4 últimos vienen del admin y de Moodle;
  //     si diagnostico es undefined no hay dato del admin y rigen las reglas anteriores)
  function correoQueToca(p, hoy){
    if(p.noEscribir || p.estado !== "En plataforma") return null;
    const envios = (p.envios || []).slice().sort((a, b) => a.f < b.f ? -1 : 1);
    const ya = c => envios.some(e => e.c === c);
    const ultimo = envios.length ? envios[envios.length - 1] : null;
    const desdeUltimo = ultimo ? dias(ultimo.f, hoy) : null;
    if(desdeUltimo !== null && desdeUltimo < 3) return null;
    const av = p.progreso || 0;

    const conAdmin = p.diagnostico !== undefined;
    // Quien ya tiene el examen Ceneval pagado (compró el paquete): no se le ofrece el examen.
    // Cursos sin Ceneval ni simulador (p. ej. Matemáticamente): perfil "curso". No lleva E1, E2 ni E3;
    // al 80% sale F1 (recta final) y al 100% C7, salvo que ya haya contestado la encuesta.
    const soloCurso = p.perfil === "curso";
    const pagado = !!p.cenevalPagado || soloCurso;
    if(conAdmin){
      const sim = p.simuladores || 0;
      const desde = c => { const e = envios.filter(x => x.c === c).pop(); return e ? dias(e.f, hoy) : null; };
      // Terminar = 100% de contenido y al menos un simulador. El simulador se abre al llegar a 80%.
      if(av >= 100 && sim >= 1){
        if(!pagado && !ya("E2") && !ya("E3")) return "E3";
        if(p.encuesta) return null;
        if(!ya("C7")) return "C7";
        return !ya("R7") && desde("C7") >= 7 ? "R7" : null;
      }
      if(av >= 80){
        if(sim === 0 && !ya("S1")) return "S1";
        if(!pagado && !ya("E2")) return "E2";
        if(sim === 0 && ya("S1") && !ya("S2") && desde("S1") >= 7) return "S2";
      }
      if(av >= 10 && av <= 15 && !ya("E1")) return "E1";
      // Primer ingreso al Panel SOA: términos y diagnóstico.
      if(!p.terminos){
        if(!ultimo) return "C1";
        if(ultimo.c === "C1" && desdeUltimo >= 7) return "C2";
      } else if(!p.diagnostico && !ya("D1") && av < 80) return "D1";
    }

    // Momentos especiales: una sola vez.
    // Oferta del examen Ceneval antes de la encuesta: E2 al llegar a 80%; E3 (distinto) a quien ya terminó y no recibió E2.
    if(av >= 100 && !conAdmin){
      if(soloCurso && p.encuesta) return null;
      if(!pagado && !ya("E2") && !ya("E3")) return "E3";
      return ya("C7") ? null : "C7";
    }
    if(av >= 80 && !pagado && !ya("E2") && !conAdmin) return "E2";
    if(av >= 10 && av <= 15 && !ya("E1") && !conAdmin && !soloCurso) return "E1";
    if(soloCurso && av >= 80 && av < 100 && !ya("F1")) return "F1";

    const nuevo = p.altaPlataforma && dias(p.altaPlataforma, hoy) <= 7;
    if(!ultimo){
      if(av === 0) return nuevo ? "C1" : "C3";
      return av <= 25 ? "C4" : av < 80 ? "C5" : null;
    }
    // Tres correos seguidos sin avanzar: uno al mes, rotando (cuida el tope de créditos de Brevo).
    const sinRespuesta = envios.filter(e => !p.avanceDesde || e.f > p.avanceDesde).length;
    if(sinRespuesta >= 3){
      if(desdeUltimo < 30) return null;
      const mensuales = envios.filter(e => e.c[0] === "M").length;
      return "M" + (mensuales % 3 + 1);
    }
    if(av === 0 && ultimo.c === "C1" && desdeUltimo >= 7) return "C2";
    const detenido = dias(p.avanceDesde, hoy);
    const etapa = av === 0 ? "C3" : av <= 25 ? "C4" : av < 80 ? "C5" : null;
    const etapaYa = envios.some(e => e.c === etapa && (!p.avanceDesde || e.f >= p.avanceDesde));
    if(etapa && detenido !== null && detenido >= 14 && !etapaYa) return etapa;
    return desdeUltimo >= 15 ? "Q" : null;
  }

  // Campaña única para la generación que ya está en plataforma y nunca hizo diagnóstico ni simulador.
  // Una sola vez por persona (si ya recibió el K que le toca, no se repite) y con 3 días mínimo entre correos.
  function campanaGeneracion(p, hoy){
    if(p.noEscribir || p.estado !== "En plataforma" || p.diagnostico === undefined) return null;
    const envios = p.envios || [];
    const ya = c => envios.some(e => e.c === c);
    const ultimo = envios.length ? envios.slice().sort((a, b) => a.f < b.f ? -1 : 1).pop() : null;
    if(ultimo && dias(ultimo.f, hoy) < 3) return null;
    const av = p.progreso || 0, sim = p.simuladores || 0;
    if(av >= 100 && sim === 0) return ya("K3") ? null : "K3";
    if(av >= 80 && sim === 0) return ya("K2") ? null : "K2";
    if(!p.diagnostico) return ya("K1") ? null : "K1";
    if(av >= 100 && sim >= 1 && !p.encuesta) return ya("K4") ? null : "K4";
    return null;
  }
  function agruparGeneracion(personas, hoy){
    const grupos = {};
    personas.forEach(p => { const c = campanaGeneracion(p, hoy); if(c) (grupos[c] = grupos[c] || []).push(p); });
    return grupos;
  }

  // Registro al examen de quienes compraron Ceneval (G2 y G3). Las fechas son de 2027:
  // invitación = 4 semanas antes de abrir el registro; plazo = 2 semanas antes de que cierre.
  const PERIODOS_DOC = [
    {id: "p1", invitacion: "2026-12-15", plazo: "2027-02-02"},
    {id: "p2", invitacion: "2027-03-16", plazo: "2027-05-04"},
    {id: "p3", invitacion: "2027-07-27", plazo: "2027-09-14"}
  ];
  function masDias(f, n){ const d = new Date(f + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function documentosCeneval(p, hoy){
    if(p.noEscribir || !p.cenevalPagado || !p.docLiga) return null;
    const envios = p.envios || [];
    const ultimo = envios.length ? envios.slice().sort((a, b) => a.f < b.f ? -1 : 1).pop() : null;
    if(ultimo && dias(ultimo.f, hoy) < 3) return null;
    const est = p.docEstado;
    // G3: eligió periodo y no ha terminado: desde 7 días antes del plazo.
    if(est === "periodo" || est === "correcciones"){
      const per = PERIODOS_DOC.find(x => x.id === p.docPeriodo);
      if(per && hoy >= masDias(per.plazo, -7) && hoy <= per.plazo){
        const desde = masDias(per.plazo, -7);
        return envios.some(e => e.c === "G3" && e.f >= desde) ? null : "G3";
      }
      return null;
    }
    // G2: sin periodo elegido, desde la invitación de cada periodo hasta su plazo.
    if(est === "sinAbrir" || est === "abrio"){
      const per = PERIODOS_DOC.find(x => hoy >= x.invitacion && hoy <= x.plazo);
      if(per) return envios.some(e => e.c === "G2" && e.f >= per.invitacion) ? null : "G2";
    }
    return null;
  }
  function agruparDocumentos(personas, hoy){
    const grupos = {};
    personas.forEach(p => { const c = documentosCeneval(p, hoy); if(c) (grupos[c] = grupos[c] || []).push(p); });
    return grupos;
  }

  function agrupar(personas, hoy){
    const grupos = {};
    personas.forEach(p => {
      const c = correoQueToca(p, hoy);
      if(c) (grupos[c] = grupos[c] || []).push(p);
    });
    return grupos;
  }
  return {CORREOS, correoQueToca, agrupar, campanaGeneracion, agruparGeneracion, documentosCeneval, agruparDocumentos};
});
