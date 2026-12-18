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
    if (datos.accion === 'moodle') return responder(moodle(datos, correo, prop));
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
  const curso = String(datos.curso || '').replace(/[^\wÁÉÍÓÚÑáéíóúñ+ .-]/g, '').trim().slice(0, 60);
  const nombre = (datos.prueba ? 'PRUEBA ' : 'AUTO ') + (curso ? curso + ' | ' : '') + datos.codigo + ' ' + ahora;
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

// ---------- Puente con Moodle por servicios web (REST) ----------
// accion "moodle". op "prueba": lee el curso (nombre corto) y sus grupos. Solo lectura.
// op "altas": usuarios [{email, nombre, apellido, password}], curso y grupo. Sin confirmar:true solo devuelve el plan.
// Con confirmar:true crea a quien no existe, los matricula como estudiantes y los agrega al grupo.
// op "reporte": avance (y encuesta) por tandas de quienes están en el grupo. Solo lectura.
// op "matricular": ids [id de usuario en Moodle] -> matricula como estudiantes y los agrega al grupo.
// Propiedad del script: MOODLE_TOKEN_<CLAVE> (ej. MOODLE_TOKEN_SALUD). Opcional MOODLE_URL_<CLAVE>.
const MOODLE_SITIOS = { SALUD: 'https://campus.saludfinanciera.online', UCLX: 'https://campus.uclx.media', MIPREPA: 'https://campus.miprepa.online', IBEROTECH: 'https://campus.iberotech.org' };
const MOODLE_MAX_ALTAS = 100;

function moodle(datos, correo, prop) {
  const clave = String(datos.campus || 'SALUD').toUpperCase();
  const token = prop.getProperty('MOODLE_TOKEN_' + clave);
  const base = prop.getProperty('MOODLE_URL_' + clave) || MOODLE_SITIOS[clave];
  if (!token || !base) return { ok: false, error: 'Falta MOODLE_TOKEN_' + clave + ' o el sitio de ese campus' };
  const ws = function (fn, params) { return moodleWs(base, token, fn, params); };

  const cursos = ws('core_course_get_courses_by_field', { field: 'shortname', value: datos.curso }).courses || [];
  if (!cursos.length) return { ok: false, error: 'No existe el curso con nombre corto "' + datos.curso + '"' };
  const curso = cursos[0];
  const grupos = ws('core_group_get_course_groups', { courseid: curso.id }) || [];
  const grupo = datos.grupo ? grupos.filter(function (g) { return g.name === datos.grupo; })[0] : null;
  if (datos.grupo && !grupo) {
    return { ok: false, error: 'El grupo "' + datos.grupo + '" no existe en el curso. Grupos: ' + grupos.map(function (g) { return g.name; }).join(', ') };
  }
  if (datos.op === 'prueba') {
    return { ok: true, curso: { id: curso.id, nombre: curso.fullname, corto: curso.shortname }, grupos: grupos.map(function (g) { return g.name; }) };
  }
  if (datos.op === 'reporte') {
    // Avance (y respuestas de la encuesta, si se pide) de quienes están en el grupo. Por tandas: desde / limite.
    const opt = { courseid: curso.id };
    if (grupo) { opt['options[0][name]'] = 'groupid'; opt['options[0][value]'] = grupo.id; }
    const crudo = ws('core_enrol_get_enrolled_users', opt) || [];
    const lista = crudo.filter(function (u) { return !u.suspended && /@/.test(String(u.email || u.username || '')); });
    if (datos.diagnostico) return { ok: true, crudo: crudo.length, conCorreo: lista.length };
    const desde = Number(datos.desde || 0), limite = Math.min(Number(datos.limite || 60), 100);
    const tanda = lista.slice(desde, desde + limite);
    let quizId = null;
    if (datos.encuesta) {
      const qs = (ws('mod_quiz_get_quizzes_by_courses', { 'courseids[0]': curso.id }).quizzes || []).filter(function (q) { return new RegExp(datos.encuesta === true ? 'encuesta' : datos.encuesta, 'i').test(q.name); });
      quizId = qs.length ? qs[0].id : null;
    }
    const limpia = function (h) { return String(h || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(); };
    const filas = tanda.map(function (u) {
      const f = { id: u.id, email: String(u.email || u.username).toLowerCase(), nombre: u.firstname || u.fullname || '', apellido: u.lastname || '', ultimoAcceso: u.lastaccess || 0 };
      try {
        const cs = ws('core_enrol_get_users_courses', { userid: u.id }) || [];
        const c = cs.filter(function (x) { return x.id === curso.id; })[0];
        f.avance = c && c.progress != null ? Math.round(c.progress) : 0; f.completado = !!(c && c.completed);
      } catch (err) { f.error = 'avance: ' + err.message; }
      if (quizId) {
        try {
          const ints = (ws('mod_quiz_get_user_attempts', { quizid: quizId, userid: u.id, status: 'finished' }).attempts || []);
          if (ints.length) {
            const rev = ws('mod_quiz_get_attempt_review', { attemptid: ints[ints.length - 1].id });
            f.encuesta = (rev.questions || []).map(function (q) {
              const h = String(q.html || '');
              const mq = h.match(/class="qtext"[^>]*>([\s\S]*?)<\/div>\s*<div class="ablock|class="qtext"[^>]*>([\s\S]*?)<\/div>/);
              const pregunta = limpia(mq ? (mq[1] || mq[2]) : h).slice(0, 300);
              let resp = '';
              h.split(/<input /).slice(1).forEach(function (p) {
                if (/type="radio"/.test(p) && /checked="checked"/.test(p)) resp = limpia(p.replace(/^[^>]*>/, '').split(/<input |<\/label>|<\/div>\s*<\/div>/)[0]).replace(/^[a-z]\.\s*/i, '').slice(0, 200);
              });
              if (!resp) { const mt = h.match(/<textarea[^>]*>([\s\S]*?)<\/textarea>/) || h.match(/class="qtype_essay_response[^"]*"[^>]*>([\s\S]*?)<\/div>/); if (mt) resp = limpia(mt[1]).slice(0, 500); }
              return { pregunta: pregunta, respuesta: resp };
            });
            f.encuestaNota = rev.grade;
          } else { f.encuesta = null; }
        } catch (err) { f.error = (f.error || '') + ' encuesta: ' + err.message; }
      }
      return f;
    });
    return { ok: true, total: lista.length, desde: desde, devueltos: filas.length, encuestaQuiz: quizId, filas: filas };
  }
  if (datos.op === 'matricular') {
    const ids = (datos.ids || []).map(Number).filter(Boolean);
    if (!ids.length || ids.length > MOODLE_MAX_ALTAS) return { ok: false, error: 'ids inválidos' };
    const errs = matricular(ws, ids, curso, grupo);
    return { ok: !errs.length, matriculados: ids.length, errores: errs };
  }
  if (datos.op !== 'altas') return { ok: false, error: 'Operación desconocida' };

  const gente = (datos.usuarios || []).map(function (u) {
    return { email: String(u.email).trim().toLowerCase(), nombre: u.nombre || '-', apellido: u.apellido || '-', password: u.password };
  });
  if (!gente.length) return { ok: false, error: 'No llegó ningún usuario' };
  if (gente.length > MOODLE_MAX_ALTAS) return { ok: false, error: 'Máximo ' + MOODLE_MAX_ALTAS + ' altas por corrida' };

  const existentes = {};
  ['email', 'username'].forEach(function (campo) {
    const params = { field: campo };
    gente.forEach(function (u, i) { params['values[' + i + ']'] = u.email; });
    (ws('core_user_get_users_by_field', params) || []).forEach(function (u) { existentes[String(u[campo]).toLowerCase()] = u.id; });
  });
  const porCrear = gente.filter(function (u) { return !existentes[u.email]; });
  const plan = {
    curso: curso.shortname, grupo: grupo ? grupo.name : null, total: gente.length,
    yaExisten: gente.length - porCrear.length, seCrearian: porCrear.map(function (u) { return u.email; })
  };
  if (!datos.confirmar) return { ok: true, simulacion: true, plan: plan };

  if (porCrear.length) {
    const p = {};
    porCrear.forEach(function (u, i) {
      p['users[' + i + '][username]'] = u.email; p['users[' + i + '][password]'] = u.password;
      p['users[' + i + '][firstname]'] = u.nombre; p['users[' + i + '][lastname]'] = u.apellido;
      p['users[' + i + '][email]'] = u.email; p['users[' + i + '][auth]'] = 'manual';
    });
    try {
      (ws('core_user_create_users', p) || []).forEach(function (u) { existentes[String(u.username).toLowerCase()] = u.id; });
    } catch (err) { return { ok: false, error: 'No se pudieron crear usuarios: ' + err.message, plan: plan }; }
  }
  const ids = gente.map(function (u) { return existentes[u.email]; }).filter(Boolean);
  const errores = matricular(ws, ids, curso, grupo);
  return { ok: !errores.length, creados: porCrear.length, matriculados: ids.length, sinId: gente.length - ids.length, errores: errores };
}

// Matricula como estudiantes (rol 5) y agrega al grupo. Devuelve la lista de errores.
function matricular(ws, ids, curso, grupo) {
  const errores = [];
  const pe = {};
  ids.forEach(function (id, i) { pe['enrolments[' + i + '][roleid]'] = 5; pe['enrolments[' + i + '][userid]'] = id; pe['enrolments[' + i + '][courseid]'] = curso.id; });
  try { ws('enrol_manual_enrol_users', pe); } catch (err) { errores.push('Matrícula: ' + err.message); }
  if (grupo) {
    const pg = {};
    ids.forEach(function (id, i) { pg['members[' + i + '][groupid]'] = grupo.id; pg['members[' + i + '][userid]'] = id; });
    try { ws('core_group_add_group_members', pg); } catch (err) { errores.push('Grupo: ' + err.message); }
  }
  return errores;
}

// Moodle rechaza los números sin comillas: todo valor va como texto.
function moodleWs(base, token, fn, params) {
  const form = { wstoken: token, wsfunction: fn, moodlewsrestformat: 'json' };
  Object.keys(params || {}).forEach(function (k) { form[k] = String(params[k]); });
  const r = UrlFetchApp.fetch(base + '/webservice/rest/server.php', { method: 'post', payload: form, muteHttpExceptions: true });
  const t = r.getContentText();
  let j;
  try { j = JSON.parse(t); } catch (e) { throw new Error('Moodle no devolvió JSON (' + r.getResponseCode() + ')'); }
  if (j && j.exception) throw new Error(fn + ' → ' + j.errorcode + ': ' + j.message);
  return j;
}
