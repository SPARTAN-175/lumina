# LUMINA — nueva base multiiglesia

## Incluye
- Firebase Authentication con correo y contraseña.
- Registro de miembros y solicitud de permisos de publicador/consejero.
- Primer administrador reservado al correo `avenger_0077@hotmail.com` mediante regla de Firestore de creación inicial.
- Directorio público de iglesias y acción Unirme.
- Perfil, panel de administración, publicaciones, clases, comentarios y reacciones Amén/Edifica.
- Conversaciones privadas y flujo de ayuda con consejeros habilitados.
- Centro interno de notificaciones.
- PWA con caché de archivos de interfaz.
- Reglas iniciales de Firestore y Cloud Functions para publicaciones programadas y avisos de mensajes.

## Modelo Firestore
`users/{uid}`, `platformAdmins/{uid}`, `churches/{churchId}`, `roleRequests/{requestId}`, `churchRequests/{requestId}`, `publications/{publicationId}`, `comments/{commentId}`, `conversations/{conversationId}`, `conversations/{conversationId}/messages/{messageId}`, `notifications/{notificationId}`.

## Primer arranque
1. Publica primero `firestore.rules` desde Firebase Console o Firebase CLI.
2. En Firebase Authentication habilita Email/Password (ya indicado como habilitado).
3. Despliega la PWA en HTTPS/GitHub Pages.
4. Abre `auth.html` y crea primero la cuenta `avenger_0077@hotmail.com`. La regla solo permite crear el primer documento `platformAdmins/{uid}` para ese correo y cuando aún no existe.
5. Inicia sesión y crea las iglesias desde Panel de administración.
6. Los miembros crean su cuenta, abren Iglesias y pulsan Unirme.
7. Los pastores/publicadores y consejeros se registran solicitando rol; un administrador de iglesia o plataforma debe aprobarlos.

## Cloud Functions
Desde la carpeta `functions`: `npm install`, luego despliega con Firebase CLI (`firebase deploy --only functions`). Las funciones requieren Blaze/Cloud Billing y configuración del proyecto. La programación de publicaciones depende de `publishScheduled`.

## Pendientes de integración antes de producción
- Configurar índices compuestos de Firestore que Firebase solicite al ejecutar consultas.
- La notificación interna ya está contemplada. Push FCM real requiere VAPID, service worker messaging y permisos; no se activa solo por desplegar este ZIP.
- Revisar reglas y pruebas de seguridad con cuentas de dos iglesias distintas antes de abrir el registro.
- La primera cuenta administradora debe crearse antes que cualquier otra cuenta. No elimines `platformAdmins/{uid}`.
- Este paquete conserva las reacciones Amén y Edifica como contadores de comentarios; se recomienda posteriormente limitar reacciones duplicadas por UID con subcolección/transacción.
