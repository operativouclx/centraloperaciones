/* Ventana del botón Brevo. */
(function(root){
  const R = root.EnviosReglas;
  // Pega aquí la URL del Apps Script publicado (no es secreta; la clave de Brevo nunca va aquí).
  const URL_PUENTE = "https://script.google.com/macros/s/AKfycbwYS4xUeYft6eQfjSJ7Qk3bkutOEHlmoRk-fb7YsM0Yv2ceJex3jIQx3NsvoSShizI/exec";

  function el(tag, attrs, hijos){
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => n.setAttribute(k, v));
    [].concat(hijos || []).forEach(h => n.appendChild(typeof h === "string" ? document.createTextNode(h) : h));
    return n;
  }
  function boton(texto, fn, clase){
    const b = el("button", {type: "button", class: "btn btn-small " + (clase || "btn-ghost")}, texto);
    b.addEventListener("click", fn);
    return b;
  }


  // ---- Enviados: lo que la central anotó + estadísticas de Brevo (si el puente está publicado) ----
  let cacheBrevo = null;
  function codigoDeNombre(n){ const m = /\b(C\d+|E\d+|Q\d*|M\d+|D1|S[12]|R7|K[1-4])\b/.exec(n || ""); return m ? m[1] : ""; }
  function pct(a, b){ return b ? (Math.round(a * 1000 / b) / 10).toLocaleString("es-MX") + " %" : "—"; }

  function panelEnviados(d){
    const caja = el("div", {style: "margin-top:24px;"});
    // Lo anotado en la central: un renglón por correo y fecha.
    const regs = {};
    d.master.forEach(p => (p.envios || []).forEach(e => {
      const k = e.c + "|" + e.f;
      regs[k] = regs[k] || {c: e.c, f: e.f, n: 0};
      regs[k].n++;
    }));
    const filas = Object.values(regs).sort((a, b) => (b.f + b.c).localeCompare(a.f + a.c));
    function deBrevo(r){
      const brevo = cacheBrevo || [];
      // La fecha anotada puede diferir un día de la de Brevo (zona horaria), por eso se acepta ±1 día.
      const t = Date.parse(r.f + "T12:00:00Z");
      return brevo.find(b => codigoDeNombre(b.nombre) === r.c && Math.abs(Date.parse(String(b.fecha || "").slice(0, 10) + "T12:00:00Z") - t) <= 86400000);
    }
    const tabla = el("div", {});
    function dibujar(){
      tabla.innerHTML = "";
      if(!filas.length){ tabla.appendChild(el("p", {class: "muted"}, "Aún no hay correos marcados como enviados.")); return; }
      const hay = !!cacheBrevo;
      tabla.appendChild(el("div", {class: "table-scroll"}, el("table", {}, [
        el("thead", {}, el("tr", {}, ["Fecha", "Correo", "En la central", "Entregados en Brevo", "Aperturas", "Clics", "Bajas"].map(t => el("th", {}, t)))),
        el("tbody", {}, filas.map(r => {
          const b = deBrevo(r);
          const nom = R.CORREOS[r.c] || r.c;
          const cel = [r.f, r.c + " · " + nom, String(r.n)];
          if(b) cel.push(String(b.entregados), b.aperturas + " (" + pct(b.aperturas, b.entregados) + ")", b.clics + " (" + pct(b.clics, b.entregados) + ")", String(b.bajas));
          else cel.push(hay ? "No encontrado" : "—", "—", "—", "—");
          return el("tr", {}, cel.map(v => el("td", {}, v)));
        }))
      ])));
      if(cacheBrevo) tabla.appendChild(el("p", {class: "muted"}, "Aperturas y clics son de personas distintas. Brevo cuenta aperturas por imagen: algunos correos ya abiertos no aparecen y otras aperturas las genera el filtro de Apple."));
    }
    const estado = el("span", {class: "muted", style: "margin-left:8px;"}, "");
    const bAct = boton("Actualizar desde Brevo", async () => {
      if(!URL_PUENTE){ alert("Falta publicar el Apps Script y pegar su URL en envios/ui.js."); return; }
      bAct.disabled = true; estado.textContent = "Consultando Brevo...";
      try{
        const r = await fetch(URL_PUENTE, {method: "POST", body: JSON.stringify({idToken: await d.idToken(), accion: "campanias"})});
        const j = await r.json();
        if(!j.ok) throw new Error(j.error);
        cacheBrevo = j.campanias;
        estado.textContent = "Actualizado " + new Date().toLocaleTimeString("es-MX", {hour: "2-digit", minute: "2-digit"});
        dibujar();
      }catch(err){ estado.textContent = ""; alert("No se pudo consultar Brevo: " + err.message); }
      bAct.disabled = false;
    }, "btn-primary");
    caja.appendChild(el("div", {class: "table-toolbar"}, [el("strong", {}, "Enviados"), bAct, estado]));
    caja.appendChild(tabla);
    dibujar();
    return caja;
  }

  // Pinta los correos de hoy.
  function pintarHoy(cont, d){
    const hoy = d.hoy();
    const grupos = R.agrupar(d.master, hoy);
    // Campaña única de la generación actual: no se repite con quien ya tiene correo del flujo hoy.
    const delFlujo = new Set(); Object.values(grupos).forEach(l => l.forEach(p => delFlujo.add(p)));
    const gen = R.agruparGeneracion(d.master.filter(p => !delFlujo.has(p)), hoy);
    Object.keys(gen).forEach(k => { grupos[k] = gen[k]; });
    // Registro al examen (Ceneval): G2 y G3, solo para quien tiene liga de documentos.
    const yaHoy = new Set(); Object.values(grupos).forEach(l => l.forEach(p => yaHoy.add(p)));
    const docs = R.agruparDocumentos(d.master.filter(p => !yaHoy.has(p)), hoy);
    Object.keys(docs).forEach(k => { grupos[k] = docs[k]; });
    const codigos = Object.keys(R.CORREOS).filter(c => grupos[c]);
    cont.innerHTML = "";
    cont.appendChild(el("p", {class: "muted"}, "Lo que toca hoy según las reglas. Nada se envía a participantes desde aquí."));
    if(!codigos.length){ cont.appendChild(el("p", {}, "Hoy no toca ningún correo.")); cont.appendChild(panelEnviados(d)); return 0; }
    const total = codigos.reduce((a, c) => a + grupos[c].length, 0);
    cont.appendChild(el("div", {class: "table-toolbar"}, [
      boton("Enviar lo de hoy: " + codigos.length + " correo(s), " + total + " envíos…", async e => {
        const lineas = codigos.map(c => "• " + c + " · " + R.CORREOS[c] + ": " + grupos[c].length + " personas");
        if(!confirm("Se enviará por Brevo desde la central:\n\n" + lineas.join("\n") + "\n\nLos que no tienen plantilla en la central se saltan y siguen a mano. ¿Confirmas el envío?")) return;
        e.target.disabled = true;
        const hechos = [], fallos = [];
        for(const c of codigos){
          try{
            const j = await enviarEnPartes(c, grupos[c], d);
            if(j.ok){ await d.marcar(c, grupos[c], hoy); hechos.push(c + " (" + j.destinatarios + ")"); }
            else fallos.push(c + ": " + j.error);
          }catch(err){ fallos.push(c + ": " + err.message); }
        }
        alert((hechos.length ? "Enviados: " + hechos.join(", ") + ".\n" : "") + (fallos.length ? "\nNo se enviaron:\n" + fallos.join("\n") : ""));
      }, "btn-primary"),
      boton("Prueba completa a mi correo (" + codigos.length + ")", async e => {
        if(!confirm("Te mando a ti sola una prueba de cada correo de hoy (" + codigos.join(", ") + "), " + codigos.length + " en total. No sale nada a participantes. ¿Confirmas?")) return;
        e.target.disabled = true;
        const hechos = [], fallos = [];
        for(const c of codigos){
          try{
            const j = await enviarGrupo(c, grupos[c], d, true);
            if(j.ok) hechos.push(c + " (#" + j.campania + ")"); else fallos.push(c + ": " + j.error);
          }catch(err){ fallos.push(c + ": " + err.message); }
        }
        e.target.disabled = false;
        alert((hechos.length ? "Pruebas enviadas a tu correo: " + hechos.join(", ") + ".\n" : "") + (fallos.length ? "\nNo se enviaron:\n" + fallos.join("\n") : ""));
      })
    ]));
    const barra = el("div", {class: "quick-filters", style: "margin-bottom:12px;"});
    const detalle = el("div", {});
    function elegir(c){
      cont.dataset.elegido = c;
      barra.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.codigo === c));
      const lista = grupos[c];
      detalle.innerHTML = "";
      detalle.appendChild(el("div", {class: "table-toolbar"}, [
        el("strong", {}, c + " · " + R.CORREOS[c] + " (" + lista.length + ")"),
        boton("CSV para Brevo", () => d.descargar(c, lista), "btn-primary"),
        boton("Marcar enviados", async e => {
          if(!confirm("¿Ya enviaste «" + R.CORREOS[c] + "» a estas " + lista.length + " personas desde Brevo?")) return;
          e.target.disabled = true;
          try{ await d.marcar(c, lista, hoy); }
          catch(err){ e.target.disabled = false; alert("No se pudo registrar: " + err.message); }
        }),
        boton("Enviar solo este correo (" + lista.length + ")", async e => {
          const partes = Math.ceil(lista.length / TOPE_PARTE);
          if(!confirm("Se enviará por Brevo SOLO «" + R.CORREOS[c] + "» a " + lista.length + " personas de este curso" + (partes > 1 ? ", en " + partes + " partes de hasta " + TOPE_PARTE + " (una campaña por parte)" : "") + ". ¿Confirmas?")) return;
          e.target.disabled = true;
          try{
            const j = await enviarEnPartes(c, lista, d);
            if(j.ok){ await d.marcar(c, lista, hoy); alert("Enviado: " + c + " a " + j.destinatarios + " personas (campaña Brevo #" + j.campania + ")."); }
            else{ e.target.disabled = false; alert("No se envió: " + j.error); }
          }catch(err){ e.target.disabled = false; alert("No se pudo enviar: " + err.message); }
        }, "btn-primary"),
        boton("Prueba a mi correo", () => probar(c, d)),
        boton("Prueba completa a mi correo", async e => {
          e.target.disabled = true;
          try{ const j = await enviarGrupo(c, lista, d, true); alert(j.ok ? "Campaña de prueba enviada a tu correo (Brevo #" + j.campania + ")." : "No se envió: " + j.error); }
          catch(err){ alert("No se pudo conectar: " + err.message); }
          e.target.disabled = false;
        })
      ]));
      const filas = lista.slice(0, 200).map(p => {
        const ult = (p.envios || []).slice(-1)[0];
        return el("tr", {}, [d.nombre(p), d.correo(p), (p.progreso || 0) + "%", ult ? ult.c + " · " + ult.f : "—"].map(v => el("td", {}, v)));
      });
      detalle.appendChild(el("div", {class: "table-scroll"}, el("table", {}, [
        el("thead", {}, el("tr", {}, ["Nombre", "Correo", "Avance", "Último correo"].map(t => el("th", {}, t)))),
        el("tbody", {}, filas)
      ])));
      if(lista.length > 200) detalle.appendChild(el("p", {class: "muted"}, "Se muestran 200. El CSV trae las " + lista.length + "."));
    }
    codigos.forEach(c => {
      const b = boton(c + " · " + R.CORREOS[c] + " (" + grupos[c].length + ")", () => elegir(c));
      b.className = "filter-chip";
      b.dataset.codigo = c;
      barra.appendChild(b);
    });
    cont.appendChild(barra);
    cont.appendChild(detalle);
    elegir(grupos[cont.dataset.elegido] ? cont.dataset.elegido : codigos[0]);
    cont.appendChild(panelEnviados(d));
    return codigos.reduce((n, c) => n + grupos[c].length, 0);
  }

  async function probar(codigo, d){
    if(!URL_PUENTE){ alert("Falta publicar el Apps Script y pegar su URL en envios/ui.js."); return; }
    try{
      const r = await fetch(URL_PUENTE, {method: "POST", body: JSON.stringify({idToken: await d.idToken(), codigo})});
      const j = await r.json();
      alert(j.ok ? "Prueba enviada a " + j.para : "No se envió: " + j.error);
    }catch(err){ alert("No se pudo conectar: " + err.message); }
  }

  // HTML y asunto listos para enviar: la plantilla guardada en la central manda sobre la del repositorio.
  async function correoListo(codigo, d){
    const pre = d.prefijo || "mp";
    const idDoc = pre === "mp" ? codigo : pre + "-" + codigo;
    let html = null, asuntoBrevo = "";
    try{ const sn = await d.db.collection("plantillas_correo").doc(idDoc).get(); if(sn.exists && sn.data().html) html = sn.data().html; }catch(e){}
    // Bienvenida y accesos (C1): si no hay versión guardada en la central, se usa la plantilla de accesos que ya existe en Brevo para el curso.
    if(!html && codigo === "C1" && d.plantillaAcceso){
      const r = await fetch(URL_PUENTE, {method: "POST", body: JSON.stringify({idToken: await d.idToken(), accion: "plantillas", id: d.plantillaAcceso})});
      const j = await r.json();
      if(j.ok && j.html){ html = j.html; asuntoBrevo = j.asunto || ""; }
    }
    if(CON_ARCHIVO.indexOf(codigo) < 0) return null;
    if(!html){ const r = await fetch("./envios/correos/" + pre + "-" + codigo.toLowerCase() + ".html?v=" + Date.now(), {cache: "no-store"}); if(!r.ok) return null; html = await r.text(); }
    const m = html.match(/<!--\s*Asunto:\s*([\s\S]*?)\s*-->/);
    const liga = d.liga || "";
    const curso = d.nombrePublico || "";
    const fill = t => t.split("[[ENLACE_PANEL]]").join(liga).split("[[ENLACE_ENCUESTA]]").join(liga).split("[[CURSO]]").join(curso);
    const final = fill(html);
    return {html: final, asunto: fill(m ? m[1].trim() : asuntoBrevo), sinLiga: !liga && /\[\[ENLACE_/.test(html)};
  }
  async function enviarGrupo(codigo, lista, d, prueba){
    const c = await correoListo(codigo, d);
    if(!c) return {ok: false, error: "El correo " + codigo + " todavía se envía a mano desde Brevo (no tiene plantilla en la central)."};
    if(c.sinLiga) return {ok: false, error: "Este correo lleva la liga de plataforma del curso y el curso no la tiene. Agrégala en la pantalla principal."};
    const r = await fetch(URL_PUENTE, {method: "POST", body: JSON.stringify({
      idToken: await d.idToken(), accion: "enviar", codigo, curso: d.cursoCampania || d.nombrePublico || "", asunto: c.asunto, html: c.html, prueba: !!prueba,
      destinatarios: prueba ? [] : lista.map(p => ({email: String(d.correo(p)).trim().toLowerCase(), atributos: d.atributos(p)}))
    })});
    return await r.json();
  }

  // El puente tiene un tope por envío (1500). Un grupo más grande se manda en partes seguidas,
  // cada una como su campaña. Lo que sí salió queda marcado aunque una parte posterior falle,
  // para no repetirlo.
  const TOPE_PARTE = 1500;
  async function enviarEnPartes(codigo, lista, d){
    let enviados = 0, campanias = [];
    for(let i = 0; i < lista.length; i += TOPE_PARTE){
      const parte = lista.slice(i, i + TOPE_PARTE);
      let j;
      try{ j = await enviarGrupo(codigo, parte, d, false); }catch(err){ j = {ok: false, error: err.message}; }
      if(!j.ok){
        if(enviados) await d.marcar(codigo, lista.slice(0, i), d.hoy());
        return {ok: false, error: (enviados ? "Salieron " + enviados + " de " + lista.length + " (ya quedaron marcados); la parte siguiente falló: " : "") + j.error, enviados};
      }
      enviados += j.destinatarios || parte.length; campanias.push(j.campania);
    }
    return {ok: true, destinatarios: enviados, campania: campanias.join(", #"), partes: campanias.length};
  }

  // ---- Plantillas: ver y modificar el HTML de cada correo ----
  // El original vive en envios/correos/mp-<código>.html. Lo modificado se guarda en Firestore
  // (plantillas_correo/<código>) y manda sobre el original. Los marcadores [[ENLACE_PANEL]] y
  // [[ENLACE_ENCUESTA]] se reemplazan con la liga de plataforma del curso al copiar o enviar.
  const CON_ARCHIVO = ["C1", "C2", "C3", "C4", "C5", "C7", "Q", "M1", "M2", "M3", "E1", "E2", "E3", "F1", "D1", "S1", "S2", "R7", "K1", "K2", "K3", "K4", "G2", "G3"];
  async function copiar(texto){
    try{ await navigator.clipboard.writeText(texto); return true; }
    catch(e){ const ta = el("textarea", {style: "position:fixed;left:-999px"}); ta.value = texto; document.body.appendChild(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok; }
  }
  function panelPlantillas(cont, d){
    cont.innerHTML = "";
    const col = d.db.collection("plantillas_correo");
    const pre = d.prefijo || "mp";
    const idDoc = c => pre === "mp" ? c : pre + "-" + c;
    const lista = d.codigosCurso || CON_ARCHIVO;
    const estado = {codigo: lista[0], original: "", guardado: null};
    const lado = el("div", {style: "display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start;"});
    const izq = el("div", {style: "flex:1 1 420px;min-width:300px;"}), der = el("div", {style: "flex:1 1 420px;min-width:300px;"});
    const barra = el("div", {class: "quick-filters", style: "margin-bottom:10px;"});
    const campo = el("textarea", {style: "width:100%;height:360px;font:12px/1.4 ui-monospace,Menlo,Consolas,monospace;box-sizing:border-box;", spellcheck: "false"});
    const vista = el("iframe", {style: "width:100%;height:520px;border:1px solid #c9d2e0;border-radius:8px;background:#fff;"});
    const aviso = el("span", {class: "muted", style: "margin-left:8px;"}, "");
    const pestana = {};

    // Todos los enlaces del correo (Panel, plataforma y la encuesta, que está dentro de la plataforma)
    // salen de la liga de plataforma que se pone en la pantalla principal de cada curso.
    function conEnlaces(html){
      return html.split("[[ENLACE_PANEL]]").join(d.liga || "").split("[[ENLACE_ENCUESTA]]").join(d.liga || "").split("[[CURSO]]").join(d.nombrePublico || "");
    }
    function ejemplo(html){
      return conEnlaces(html).split("{{ contact.NOMBRE }}").join("Ceci")
        .split("{{ contact.USUARIO }}").join("ceci@correo.com").split("{{ contact.CONTRASENA }}").join("Miprepa-26");
    }
    function pintarVista(){ vista.srcdoc = ejemplo(campo.value); }
    campo.addEventListener("input", () => { clearTimeout(campo._t); campo._t = setTimeout(pintarVista, 300); });
    function asunto(html){ const m = /<!-- Asunto: (.*?) -->/.exec(html); return m ? m[1] : ""; }

    async function abrir(codigo){
      estado.codigo = codigo; aviso.textContent = "Cargando...";
      barra.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.codigo === codigo));
      try{
        if(codigo === "C1" && d.plantillaAcceso){
          // Plantilla de accesos del curso, tal como está en Brevo (solo lectura aquí; los cambios se guardan en la central).
          const rb = await fetch(URL_PUENTE, {method: "POST", body: JSON.stringify({idToken: await d.idToken(), accion: "plantillas", id: d.plantillaAcceso})});
          const jb = await rb.json();
          estado.original = jb.ok && jb.html ? "<!-- Asunto: " + (jb.asunto || "") + " -->\n" + jb.html : "";
        }else{
          const r = await fetch("./envios/correos/" + pre + "-" + codigo.toLowerCase() + ".html", {cache: "no-store"});
          estado.original = r.ok ? await r.text() : "";
        }
        const snap = await col.doc(idDoc(codigo)).get();
        estado.guardado = snap.exists ? snap.data() : null;
        campo.value = estado.guardado ? estado.guardado.html : estado.original;
        aviso.textContent = estado.guardado ? "Versión modificada (guardada " + String(estado.guardado.fecha || "").slice(0, 10) + ")" : (codigo === "C1" && d.plantillaAcceso ? "Plantilla de accesos de Brevo" : "Versión original");
      }catch(err){ aviso.textContent = "No se pudo cargar: " + err.message; }
      pintarVista();
    }
    lista.forEach(c => {
      const b = boton(c + " · " + (R.CORREOS[c] || c), () => abrir(c)); b.className = "filter-chip"; b.dataset.codigo = c; barra.appendChild(b);
    });
    const acciones = el("div", {class: "table-toolbar", style: "margin:8px 0;"}, [
      boton("Guardar cambios", async () => {
        try{
          await col.doc(idDoc(estado.codigo)).set({html: campo.value, fecha: new Date().toISOString(), por: d.quien()});
          estado.guardado = {html: campo.value, fecha: new Date().toISOString()}; aviso.textContent = "Guardado";
        }catch(err){ alert("No se pudo guardar: " + err.message); }
      }, "btn-primary"),
      boton("Copiar HTML para Brevo", async () => {
        const sin = /\[\[ENLACE_(PANEL|ENCUESTA)\]\]/.test(campo.value) && !d.liga;
        if(sin && !confirm("Este curso no tiene liga de plataforma. Agrégala en la pantalla principal (+ agregar). ¿Copiar de todos modos?")) return;
        aviso.textContent = (await copiar(conEnlaces(campo.value))) ? "HTML copiado. Pégalo en Brevo (editor de código)." : "No se pudo copiar";
      }),
      boton("Copiar asunto", async () => { aviso.textContent = (await copiar(asunto(campo.value))) ? "Asunto copiado: " + asunto(campo.value) : "No se pudo copiar"; }),
      boton("Restaurar original", async () => {
        if(!estado.guardado || !confirm("Se descarta tu versión guardada y vuelve la original.")) return;
        await col.doc(idDoc(estado.codigo)).delete(); estado.guardado = null; campo.value = estado.original; aviso.textContent = "Versión original"; pintarVista();
      }),
      aviso
    ]);
    const form = el("div", {class: d.liga ? "panel-note teal" : "panel-note amber", style: "margin-bottom:12px;"}, [
      el("strong", {}, "Enlace de los correos: "),
      d.liga ? el("a", {href: d.liga, target: "_blank", rel: "noopener noreferrer"}, d.liga) : "Este curso todavía no tiene liga de plataforma. Agrégala en la pantalla principal (+ agregar) y aparecerá aquí.",
      el("div", {class: "muted", style: "margin-top:4px;"}, "Es la liga de plataforma de este curso. La encuesta de satisfacción está dentro de la plataforma, así que usa la misma.")
    ]);
    izq.appendChild(form); izq.appendChild(barra); izq.appendChild(acciones); izq.appendChild(campo);
    der.appendChild(el("p", {class: "muted"}, "Así se ve con datos de ejemplo."));
    der.appendChild(vista);
    lado.appendChild(izq); lado.appendChild(der); cont.appendChild(lado);
    abrir(estado.codigo);
  }

  function pintar(cont, d){
    cont.innerHTML = "";
    const nav = el("div", {class: "quick-filters", style: "margin-bottom:14px;"});
    const sub = el("div", {});
    const bHoy = boton("Correos de hoy", () => ir("hoy")), bPl = boton("Plantillas", () => ir("plantillas"));
    bHoy.className = "filter-chip"; bPl.className = "filter-chip";
    nav.appendChild(bHoy); nav.appendChild(bPl);
    function ir(v){
      bHoy.classList.toggle("active", v === "hoy"); bPl.classList.toggle("active", v === "plantillas");
      if(v === "hoy") pintarHoy(sub, d); else panelPlantillas(sub, d);
    }
    cont.appendChild(nav); cont.appendChild(sub);
    ir("hoy");
  }

  root.EnviosUI = {pintar, URL_PUENTE};
})(window);
