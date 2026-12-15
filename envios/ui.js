/* Pestaña "Correos de hoy" de la tabla madre. */
(function(root){
  const R = root.EnviosReglas;
  // Pega aquí la URL del Apps Script publicado (no es secreta; la clave de Brevo nunca va aquí).
  const URL_PUENTE = "";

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

  // Pinta la pestaña "Correos de hoy" dentro de la tabla madre.
  function pintar(cont, d){
    const hoy = d.hoy();
    const grupos = R.agrupar(d.master, hoy);
    const codigos = Object.keys(R.CORREOS).filter(c => grupos[c]);
    cont.innerHTML = "";
    cont.appendChild(el("p", {class: "muted"}, "Lo que toca hoy según las reglas. Nada se envía a participantes desde aquí."));
    if(!codigos.length){ cont.appendChild(el("p", {}, "Hoy no toca ningún correo.")); return 0; }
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
