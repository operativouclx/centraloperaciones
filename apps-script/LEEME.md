# Correos del participante

## 1. Subir a la central (GitHub > Add file > Upload files)
Sube el contenido del zip respetando las carpetas. Reemplaza `index.html`.
Con eso ya funcionan: el botón "Ver Brevo", el CSV por correo y "Marcar enviados".
El historial de avance empieza a guardarse con la siguiente carga de plataforma.

## 2. Publicar el puente (para las pruebas)
1. En script.google.com, con tu cuenta @uclx.media: proyecto nuevo y pega `Codigo.gs`.
2. En Configuración del proyecto > Propiedades: BREVO_API_KEY, FIREBASE_API_KEY, TEMPLATE_C1, TEMPLATE_E1, TEMPLATE_E2.
3. Implementar > Nueva implementación > Aplicación web. Ejecutar como: yo. Acceso: cualquier usuario.
4. Pega la URL en `envios/ui.js`, en URL_PUENTE.

En Brevo, crea las plantillas de prueba con los HTML de `plantillas-api` (usan params en vez de contact).
El script envía pruebas solo a la cuenta que pulsa el botón y, con la acción campanias, lee las estadísticas de las campañas enviadas (solo lectura).
