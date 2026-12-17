/* Documentos Ceneval: ligas únicas por persona y seguimiento del registro al examen.
   Cada participante tiene una invitación (mp_invitaciones/{código}) con su correo y nombre.
   La página mi-prepa-documentos.html se abre con ?t=<código>. Aquí se generan las ligas,
   se descargan para Brevo y se ve en qué paso va cada quien. */
(function(root){
  const BASE0 = "https://operativouclx.github.io/centraloperaciones/mi-prepa-documentos.html";
  const PERIODOS = {p1: "1er periodo (marzo)", p2: "2º periodo (julio)", p3: "3er periodo (nov)"};
  const ESTADOS = ["Sin liga", "Sin abrir", "Abrió la liga", "Eligió periodo", "En revisión", "Con correcciones", "Listo"];

  function codigo(){
    const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    const b = new Uint8Array(24); crypto.getRandomValues(b);
    return Array.from(b, x => abc[x % abc.length]).join("");
  }
  function estadoDe(inv, est){
    if(!inv) return "Sin liga";
    if(est){
      const rev = est.rev || {}, v = ["curp", "identificacion", "certificado", "carta"].map(k => (rev[k] || {}).st);
      if(v.includes("rechazado")) return "Con correcciones";
      if(v.every(x => x === "aprobado")) return "Listo";
      return "En revisión";
    }
    if(inv.periodo) return "Eligió periodo";
    if(inv.abrio) return "Abrió la liga";
    return "Sin abrir";
  }
  const fecha = ms => ms ? new Date(ms).toLocaleDateString("es-MX", {day: "numeric", month: "short"}) : "";

  async function abrir(d){
    const {db, quien, slug, nombreCurso, master, emailDe, nameParts, csvCelda} = d;
    const fondo = document.createElement("div"); fondo.className = "modal-overlay";
    const caja = document.createElement("div"); caja.className = "modal-box"; caja.style.maxWidth = "1000px";
    const cerrar = document.createElement("button"); cerrar.type = "button"; cerrar.className = "modal-close"; cerrar.textContent = "×";
    cerrar.addEventListener("click", () => fondo.remove());
    const titulo = document.createElement("h3"); titulo.className = "modal-title"; titulo.textContent = "Documentos Ceneval — " + nombreCurso;
    const cuerpo = document.createElement("div"); cuerpo.textContent = "Cargando…";
    caja.append(cerrar, titulo, cuerpo); fondo.appendChild(caja); document.body.appendChild(fondo);

    let invs = {}, ests = {}, filtro = "todos";
    const porCorreo = {};
    const correoDe = r => String(emailDe(r) || "").trim().toLowerCase();
    async function cargar(){
      const [a, b] = await Promise.all([db.collection("mp_invitaciones").where("curso", "==", slug).get(), db.collection("mp_estado").get()]);
      invs = {}; ests = {}; Object.keys(porCorreo).forEach(k => delete porCorreo[k]);
      a.forEach(x => { invs[x.id] = x.data(); porCorreo[(x.data().email || "").toLowerCase()] = x.id; });
      b.forEach(x => { ests[x.id] = x.data(); });
    }
    function filas(){
      return master.filter(r => correoDe(r)).map(r => {
        const t = porCorreo[correoDe(r)], inv = t ? invs[t] : null, est = t ? ests[t] : null;
        const np = nameParts(r);
        return {r, t, inv, est, nombre: [np.nombres, np.apellidos].filter(Boolean).join(" ") || r.nombre || "", correo: correoDe(r), estado: estadoDe(inv, est)};
      });
    }
    function base(){ try{ return localStorage.getItem("mp_docs_base") || BASE0; }catch(e){ return BASE0; } }
    function pintar(){
      const f = filas(), cuenta = {}; ESTADOS.forEach(e => cuenta[e] = 0); f.forEach(x => cuenta[x.estado]++);
      const porPer = {p1: 0, p2: 0, p3: 0}; f.forEach(x => { const p = (x.est && x.est.periodo) || (x.inv && x.inv.periodo); if(porPer[p] !== undefined) porPer[p]++; });
      cuerpo.innerHTML = "";
      const nota = document.createElement("div"); nota.className = "panel-note teal";
      nota.innerHTML = "Cada persona recibe una <strong>liga única</strong>: solo con esa liga abre la página, y ahí confirma su CURP. Aquí ves quién ya la abrió, eligió periodo y subió documentos.";
      cuerpo.appendChild(nota);

      const barra = document.createElement("div"); barra.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0;";
      const faltan = f.filter(x => !x.t).length;
      const bGen = document.createElement("button"); bGen.type = "button"; bGen.className = "btn btn-primary btn-small";
      bGen.textContent = faltan ? "Generar ligas faltantes (" + faltan + ")" : "Todas tienen liga";
      bGen.disabled = !faltan;
      bGen.addEventListener("click", async () => {
        bGen.disabled = true; bGen.textContent = "Generando…";
        try{
          const nuevos = f.filter(x => !x.t);
          for(let i = 0; i < nuevos.length; i += 400){
            const lote = db.batch();
            nuevos.slice(i, i + 400).forEach(x => {
              const np = nameParts(x.r);
              lote.set(db.collection("mp_invitaciones").doc(codigo()), {email: x.correo, nombre: np.nombres || x.nombre, apellidos: np.apellidos || "", curso: slug, creado: Date.now(), por: quien()});
            });
            await lote.commit();
          }
          await cargar(); pintar();
        }catch(e){ console.error(e); alert("No se pudieron generar las ligas: " + (e && e.message ? e.message : e)); bGen.disabled = false; }
      });
      const bCsv = document.createElement("button"); bCsv.type = "button"; bCsv.className = "btn btn-ghost btn-small"; bCsv.textContent = "Descargar CSV para Brevo";
      bCsv.addEventListener("click", () => {
        const con = f.filter(x => x.t);
        if(!con.length){ alert("Primero genera las ligas."); return; }
        const lin = ["EMAIL,NOMBRE,LIGA_DOCUMENTOS"];
        con.forEach(x => lin.push([x.correo, x.nombre, base() + "?t=" + x.t].map(csvCelda).join(",")));
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob(["\uFEFF" + lin.join("\r\n") + "\r\n"], {type: "text/csv;charset=utf-8"}));
        a.download = "ligas-documentos-" + slug + ".csv"; document.body.appendChild(a); a.click(); a.remove();
      });
      const bRef = document.createElement("button"); bRef.type = "button"; bRef.className = "btn btn-ghost btn-small"; bRef.textContent = "Actualizar";
      bRef.addEventListener("click", async () => { await cargar(); pintar(); });
      const bDir = document.createElement("button"); bDir.type = "button"; bDir.className = "btn btn-ghost btn-small"; bDir.textContent = "Dirección de la página";
      bDir.addEventListener("click", () => {
        const v = prompt("Dirección base de la página de documentos (cuando TI la publique en el subdominio, cámbiala aquí):", base());
        if(v && /^https:\/\//.test(v.trim())){ try{ localStorage.setItem("mp_docs_base", v.trim()); }catch(e){} alert("Listo. El próximo CSV usará esa dirección."); }
      });
      barra.append(bGen, bCsv, bRef, bDir); cuerpo.appendChild(barra);

      const res = document.createElement("div"); res.style.cssText = "display:flex;gap:8px;flex-wrap:wrap;margin:8px 0;font-size:13px;";
      ESTADOS.forEach(e => {
        const c = document.createElement("button"); c.type = "button"; c.className = "btn btn-small " + (filtro === e ? "btn-primary" : "btn-ghost");
        c.textContent = e + ": " + cuenta[e]; c.addEventListener("click", () => { filtro = filtro === e ? "todos" : e; pintar(); }); res.appendChild(c);
      });
      cuerpo.appendChild(res);
      const per = document.createElement("p"); per.style.cssText = "font-size:13px;margin:4px 0 10px;";
      per.innerHTML = "<strong>Periodo elegido:</strong> " + Object.keys(PERIODOS).map(k => PERIODOS[k] + ": " + porPer[k]).join(" · ");
      cuerpo.appendChild(per);

      const tab = document.createElement("table"); tab.style.cssText = "width:100%;border-collapse:collapse;font-size:13px;";
      tab.innerHTML = "<thead><tr>" + ["Nombre", "Correo", "Estado", "Periodo", "Última visita"].map(h => '<th style="text-align:left;padding:6px;border-bottom:1px solid var(--line,#ddd)">' + h + "</th>").join("") + "</tr></thead>";
      const tb = document.createElement("tbody");
      f.filter(x => filtro === "todos" || x.estado === filtro).slice(0, 400).forEach(x => {
        const p = (x.est && x.est.periodo) || (x.inv && x.inv.periodo) || "";
        const tr = document.createElement("tr");
        [x.nombre, x.correo, x.estado, PERIODOS[p] || "", x.inv ? fecha(x.inv.ultimaVisita) : ""].forEach(v => { const td = document.createElement("td"); td.style.cssText = "padding:6px;border-bottom:1px solid var(--line,#eee)"; td.textContent = v; tr.appendChild(td); });
        tb.appendChild(tr);
      });
      tab.appendChild(tb); const cont = document.createElement("div"); cont.style.cssText = "max-height:50vh;overflow:auto;"; cont.appendChild(tab); cuerpo.appendChild(cont);
    }
    try{ await cargar(); pintar(); }
    catch(e){ console.error(e); cuerpo.textContent = "No se pudieron cargar los datos: " + (e && e.message ? e.message : e); }
  }
  function baseUrl(){ try{ return localStorage.getItem("mp_docs_base") || BASE0; }catch(e){ return BASE0; } }
  // Le pone a cada persona (sin guardarlo: propiedades no enumerables) su liga y su avance en documentos,
  // para que las reglas de G2 y G3 puedan decidir quién recibe qué.
  async function enriquecer(db, slug, master, emailDe){
    const [a, b] = await Promise.all([db.collection("mp_invitaciones").where("curso", "==", slug).get(), db.collection("mp_estado").get()]);
    const porCorreo = {};
    a.forEach(x => { porCorreo[(x.data().email || "").toLowerCase()] = {id: x.id, inv: x.data()}; });
    const ests = {}; b.forEach(x => { ests[x.id] = x.data(); });
    const MAPA = {"Sin abrir": "sinAbrir", "Abrió la liga": "abrio", "Eligió periodo": "periodo", "En revisión": "revision", "Con correcciones": "correcciones", "Listo": "listo"};
    const poner = (r, k, v) => Object.defineProperty(r, k, {value: v, writable: true, configurable: true, enumerable: false});
    master.forEach(r => {
      const x = porCorreo[String(emailDe(r) || "").trim().toLowerCase()];
      poner(r, "cenevalPagado", true);
      if(!x){ poner(r, "docEstado", "sinLiga"); return; }
      const est = ests[x.id];
      poner(r, "docEstado", MAPA[estadoDe(x.inv, est)] || "sinAbrir");
      poner(r, "docPeriodo", (est && est.periodo) || x.inv.periodo || "");
      poner(r, "docLiga", baseUrl() + "?t=" + x.id);
    });
  }
  root.DocumentosCeneval = {abrir, estadoDe, ESTADOS, enriquecer, baseUrl};
})(typeof window !== "undefined" ? window : globalThis);
