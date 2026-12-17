/**
 * Puente entre la central y Brevo.
 * - Envía pruebas: el destinatario es siempre la persona del equipo que pulsa el botón.
 * - accion "campanias": devuelve las campañas enviadas con entregados, aperturas, clics y bajas (solo lectura).
 * - accion "plantillas": lista las plantillas de Brevo (id y nombre) o, con id, devuelve su HTML (solo lectura).
 * - accion "enviar": crea una lista temporal, importa a los destinatarios, crea la campaña con el HTML que manda
 *   la central y la envía. Con prueba:true el único destinatario es quien pulsa el botón.
 *   Respeta bajas y bloqueos de Brevo (es una campaña normal). Tope por corrida: MAX_ENVIO.
 *
 * Propiedades del script (Configuración del proyecto > Propiedades de la secuencia de comandos):
 *   BREVO_API_KEY      clave de Brevo
 *   FIREBASE_API_KEY   la apiKey de firebaseConfig que está en index.html
 *   TEMPLATE_C1, TEMPLATE_E1, TEMPLATE_E2 ...   ID de cada plantilla en Brevo (solo para "Prueba a mi correo")
 *   SENDER_EMAIL       remitente autenticado en Brevo (por defecto contacto@uclx.media)
 *   SENDER_NAME        nombre del remitente (por defecto UCLX)
 *   MAX_ENVIO          tope de destinatarios por envío (por defecto 1500)
 */
function doPost(e) {
  try {
    const datos = JSON.parse(e.postData.contents);
    const prop = PropertiesService.getScriptProperties();
    const correo = correoDelEquipo(datos.idToken, prop.getProperty('FIREBASE_API_KEY'));
    if (datos.accion === 'campanias') return responder(campanias(prop.getProperty('BREVO_API_KEY')));
    if (datos.accion === 'enviar') return responder(enviar(datos, correo, prop));
    if (datos.accion === 'plantillas') return responder(plantillas(datos, prop));
    const plantilla = prop.getProperty('TEMPLATE_' + datos.codigo);
    if (!plantilla) return responder({ ok: false, error: 'Falta la propiedad TEMPLATE_' + datos.codigo });

    const r = UrlFetchApp.fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'post',
      contentType: 'application/json',
      headers: { 'api-key': prop.getProperty('BREVO_API_KEY') },
      muteHttpExceptions: true,
      payload: JSON.stringify({
        templateId: Number(plantilla),
        to: [{ email: correo }],
        replyTo: { email: 'contacto@uclx.media' },
        params: { NOMBRE: 'Prueba', USUARIO: correo, CONTRASENA: 'Ejemplo-123' }
      })
    });
    if (r.getResponseCode() >= 300) return responder({ ok: false, error: 'Brevo respondió ' + r.getContentText() });
    return responder({ ok: true, para: correo });
  } catch (err) {
    return responder({ ok: false, error: String(err.message || err) });
  }
}

// Valida la sesión de la central y que la cuenta sea @uclx.media.
function correoDelEquipo(idToken, apiKey) {
  const r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + apiKey, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    payload: JSON.stringify({ idToken: idToken })
  });
  const u = (JSON.parse(r.getContentText()).users || [])[0];
  if (!u || !u.emailVerified || !/@uclx\.media$/i.test(u.email)) throw new Error('Sesión no autorizada');
  return u.email;
}

function responder(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Campañas enviadas con sus estadísticas globales. Solo lectura.
function campanias(apiKey) {
  const r = UrlFetchApp.fetch('https://api.brevo.com/v3/emailCampaigns?type=classic&status=sent&statistics=globalStats&limit=100&sort=desc', {
    headers: { 'api-key': apiKey }, muteHttpExceptions: true
  });
  if (r.getResponseCode() >= 300) return { ok: false, error: 'Brevo respondió ' + r.getContentText() };
  const lista = (JSON.parse(r.getContentText()).campaigns || []).map(function (c) {
    const g = (c.statistics && c.statistics.globalStats) || {};
    return {
      id: c.id, nombre: c.name, asunto: c.subject, fecha: c.sentDate,
      enviados: g.sent || 0, entregados: g.delivered || 0,
      aperturas: g.uniqueViews || 0, clics: g.uniqueClicks || 0, bajas: g.unsubscriptions || 0,
      rebotes: (g.softBounces || 0) + (g.hardBounces || 0)
    };
  });
  return { ok: true, campanias: lista };
}

// ---- Envío de una campaña a un grupo ----
function brevo(prop, metodo, ruta, cuerpo) {
  const opciones = { method: metodo, contentType: 'application/json', headers: { 'api-key': prop.getProperty('BREVO_API_KEY') }, muteHttpExceptions: true };
  if (cuerpo) opciones.payload = JSON.stringify(cuerpo);
  const r = UrlFetchApp.fetch('https://api.brevo.com/v3' + ruta, opciones);
  const texto = r.getContentText();
  if (r.getResponseCode() >= 300) throw new Error('Brevo ' + ruta + ': ' + texto);
  return texto ? JSON.parse(texto) : {};
}

function enviar(datos, correo, prop) {
  const tope = Number(prop.getProperty('MAX_ENVIO') || 1500);
  let lista = datos.destinatarios || [];
  if (datos.prueba) lista = [{ email: correo, atributos: { NOMBRE: 'Prueba', USUARIO: correo, CONTRASENA: 'Ejemplo-123', LIGA_DOCUMENTOS: 'https://operativouclx.github.io/centraloperaciones/mi-prepa-documentos.html?t=EJEMPLO' } }];
  if (!lista.length) return { ok: false, error: 'No hay destinatarios.' };
  if (lista.length > tope) return { ok: false, error: 'El envío trae ' + lista.length + ' personas y el tope es ' + tope + '.' };
  if (!datos.html || !datos.asunto) return { ok: false, error: 'Falta el HTML o el asunto.' };

  // Los atributos que usa el HTML tienen que existir en Brevo.
  ['NOMBRE', 'USUARIO', 'CONTRASENA', 'LIGA_DOCUMENTOS'].forEach(function (a) {
    try { brevo(prop, 'post', '/contacts/attributes/normal/' + a, { type: 'text' }); } catch (e) { /* ya existe */ }
  });

  const ahora = Utilities.formatDate(new Date(), 'America/Mexico_City', 'yyyy-MM-dd HH:mm');
  const nombre = (datos.prueba ? 'PRUEBA ' : 'AUTO ') + datos.codigo + ' ' + ahora;
  const carpeta = Number(prop.getProperty('BREVO_FOLDER_ID') || 1);
  const listaId = brevo(prop, 'post', '/contacts/lists', { name: nombre, folderId: carpeta }).id;

  const importo = brevo(prop, 'post', '/contacts/import', {
    listIds: [listaId], updateExistingContacts: true, emptyContactsAttributes: false,
    jsonBody: lista.map(function (x) { return { email: String(x.email).trim().toLowerCase(), attributes: x.atributos || {} }; })
  });
  for (let i = 0; i < 40; i++) {
    const estado = brevo(prop, 'get', '/processes/' + importo.processId).status;
    if (estado === 'completed') break;
    if (estado === 'failed') throw new Error('Brevo no pudo importar los contactos.');
    Utilities.sleep(3000);
    if (i === 39) throw new Error('La importación de contactos tardó demasiado. Revisa Brevo antes de reintentar.');
  }

  const campania = brevo(prop, 'post', '/emailCampaigns', {
    name: nombre, subject: datos.asunto, htmlContent: datos.html,
    sender: { name: prop.getProperty('SENDER_NAME') || 'UCLX', email: prop.getProperty('SENDER_EMAIL') || 'contacto@uclx.media' },
    replyTo: 'contacto@uclx.media', recipients: { listIds: [listaId] }
  });
  brevo(prop, 'post', '/emailCampaigns/' + campania.id + '/sendNow');
  return { ok: true, campania: campania.id, lista: listaId, destinatarios: lista.length, prueba: !!datos.prueba };
}

// Plantillas de Brevo: sin id, la lista; con id, el HTML y el asunto. Solo lectura.
function plantillas(datos, prop) {
  if (datos.id) {
    const t = brevo(prop, 'get', '/smtp/templates/' + Number(datos.id));
    return { ok: true, id: t.id, nombre: t.name, asunto: t.subject, html: t.htmlContent };
  }
  const t = brevo(prop, 'get', '/smtp/templates?limit=100&sort=desc');
  return { ok: true, plantillas: (t.templates || []).map(function (x) { return { id: x.id, nombre: x.name, asunto: x.subject, activa: x.isActive }; }) };
}
