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
  function pintar(cont, d){
    const hoy = d.hoy();
    const grupos = R.agrupar(d.master, hoy);
    // Campaña única de la generación actual: no se repite con quien ya tiene correo del flujo hoy.
    const delFlujo = new Set(); Object.values(grupos).forEach(l => l.forEach(p => delFlujo.add(p)));
    const gen = R.agruparGeneracion(d.master.filter(p => !delFlujo.has(p)), hoy);
    Object.keys(gen).forEach(k => { grupos[k] = gen[k]; });
    const codigos = Object.keys(R.CORREOS).filter(c => grupos[c]);
    cont.innerHTML = "";
    cont.appendChild(el("p", {class: "muted"}, "Lo que toca hoy según las reglas. Nada se envía a participantes desde aquí."));
    if(!codigos.length){ cont.appendChild(el("p", {}, "Hoy no toca ningún correo.")); cont.appendChild(panelEnviados(d)); return 0; }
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
        boton("Prueba a mi correo", () => probar(c, d))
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

  root.EnviosUI = {pintar};
})(window);
