/**
 * Puente entre la central y Brevo.
 * - Envía pruebas: el destinatario es siempre la persona del equipo que pulsa el botón.
 * - accion "campanias": devuelve las campañas enviadas con entregados, aperturas, clics y bajas (solo lectura).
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
    if (datos.accion === 'campanias') return responder(campanias(prop.getProperty('BREVO_API_KEY')));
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
