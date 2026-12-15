/* Pantalla "Correos del participante" de un curso. */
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

  function abrir(d){
    const hoy = d.hoy();
    const grupos = R.agrupar(d.master, hoy);
    const fondo = el("div", {class: "modal-overlay"});
    const caja = el("div", {class: "modal-box"}, [
      boton("×", () => fondo.remove(), "modal-close"),
      el("h3", {class: "modal-title"}, "Correos del participante: " + d.curso),
      el("p", {class: "muted"}, "Lo que toca hoy según las reglas. Nada se envía a participantes desde esta pantalla.")
    ]);
    const tabla = el("table", {}, el("tr", {}, ["Correo", "Personas", ""].map(t => el("th", {}, t))));
    Object.keys(R.CORREOS).filter(c => grupos[c]).forEach(c => {
      const lista = grupos[c];
      const celda = el("td", {}, [
        boton("CSV para Brevo", () => d.descargar(c, lista)),
        boton("Marcar enviados", async e => {
          if(!confirm("¿Ya enviaste «" + R.CORREOS[c] + "» a estas " + lista.length + " personas desde Brevo?")) return;
          e.target.disabled = true;
          try{ await d.marcar(c, lista, hoy); e.target.textContent = "Registrado"; }
          catch(err){ e.target.disabled = false; alert("No se pudo registrar: " + err.message); }
        }),
        boton("Prueba a mi correo", () => probar(c, d))
      ]);
      tabla.appendChild(el("tr", {}, [el("td", {}, c + " · " + R.CORREOS[c]), el("td", {}, String(lista.length)), celda]));
    });
    caja.appendChild(Object.keys(grupos).length ? el("div", {class: "table-scroll"}, tabla) : el("p", {}, "Hoy no toca ningún correo."));
    fondo.appendChild(caja);
    document.body.appendChild(fondo);
  }

  async function probar(codigo, d){
    if(!URL_PUENTE){ alert("Falta publicar el Apps Script y pegar su URL en envios/ui.js."); return; }
    try{
      const r = await fetch(URL_PUENTE, {method: "POST", body: JSON.stringify({idToken: await d.idToken(), codigo})});
      const j = await r.json();
      alert(j.ok ? "Prueba enviada a " + j.para : "No se envió: " + j.error);
    }catch(err){ alert("No se pudo conectar: " + err.message); }
  }

  root.EnviosUI = {abrir};
})(window);
