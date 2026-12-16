/* Reglas de la UX del participante: qué correo le toca hoy a cada persona. */
(function(root, factory){
  if(typeof module === "object" && module.exports) module.exports = factory();
  else root.EnviosReglas = factory();
})(typeof self !== "undefined" ? self : this, function(){
  const CORREOS = {
    C1: "Bienvenida y accesos", C2: "Reenvío de acceso", C3: "Primera tarea (0%)",
    C4: "Arranque", C5: "A la mitad", E1: "Antes de Matemáticas", E2: "Examen Ceneval", E3: "Examen Ceneval (egresados)",
    C7: "Felicitación y encuesta", Q: "Quincenal", M1: "Mensual 1", M2: "Mensual 2", M3: "Mensual 3"
  };
  const dias = (desde, hoy) => desde ? Math.floor((Date.parse(hoy) - Date.parse(desde)) / 86400000) : null;

  // p: {estado, progreso, avanceDesde, altaPlataforma, envios:[{c,f}], noEscribir}
  function correoQueToca(p, hoy){
    if(p.noEscribir || p.estado !== "En plataforma") return null;
    const envios = (p.envios || []).slice().sort((a, b) => a.f < b.f ? -1 : 1);
    const ya = c => envios.some(e => e.c === c);
    const ultimo = envios.length ? envios[envios.length - 1] : null;
    const desdeUltimo = ultimo ? dias(ultimo.f, hoy) : null;
    if(desdeUltimo !== null && desdeUltimo < 3) return null;
    const av = p.progreso || 0;

    // Momentos especiales: una sola vez.
    // Oferta del examen Ceneval antes de la encuesta: E2 al llegar a 80%; E3 (distinto) a quien ya terminó y no recibió E2.
    if(av >= 100){
      if(!ya("E2") && !ya("E3")) return "E3";
      return ya("C7") ? null : "C7";
    }
    if(av >= 80 && !ya("E2")) return "E2";
    if(av >= 10 && av <= 15 && !ya("E1")) return "E1";

    const nuevo = p.altaPlataforma && dias(p.altaPlataforma, hoy) <= 7;
    if(!ultimo){
      if(av === 0) return nuevo ? "C1" : "C3";
      return av <= 25 ? "C4" : "C5";
    }
    // Seis correos sin avanzar: uno al mes, rotando.
    const sinRespuesta = envios.filter(e => !p.avanceDesde || e.f > p.avanceDesde).length;
    if(sinRespuesta >= 6){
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

  function agrupar(personas, hoy){
    const grupos = {};
    personas.forEach(p => {
      const c = correoQueToca(p, hoy);
      if(c) (grupos[c] = grupos[c] || []).push(p);
    });
    return grupos;
  }
  return {CORREOS, correoQueToca, agrupar};
});
