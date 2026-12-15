/**
 * Puente entre la central y Brevo. Esta versión SOLO envía pruebas:
 * el destinatario es siempre la persona del equipo que pulsa el botón.
 *
 * Propiedades del script (Configuración del proyecto > Propiedades de la secuencia de comandos):
 *   BREVO_API_KEY      clave de Brevo
 *   FIREBASE_API_KEY   la apiKey de firebaseConfig que está en index.html
 *   TEMPLATE_C1, TEMPLATE_E1, TEMPLATE_E2 ...   ID de cada plantilla en Brevo
 */
function doPost(e) {
  try {
    const datos = JSON.parse(e.postData.contents);
    const prop = PropertiesService.getScriptProperties();
    const correo = correoDelEquipo(datos.idToken, prop.getProperty('FIREBASE_API_KEY'));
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
