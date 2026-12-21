# LUMINA — nueva base multiiglesia

## Incluye
- Firebase Authentication con correo y contraseña.
- Registro de miembros y solicitud de permisos de publicador/consejero.
- El administrador principal se activa manualmente cambiando `users/{uid}.role` a `admin` en Firebase Console.
- Directorio público de iglesias y acción Unirme.
- Perfil, panel de administración, publicaciones, clases, comentarios y reacciones Amén/Edifica.
- Conversaciones privadas y flujo de ayuda con consejeros habilitados.
- Centro interno de notificaciones.
- PWA con caché de archivos de interfaz.
- Reglas iniciales de Firestore y Cloud Functions para publicaciones programadas y avisos de mensajes.

## Modelo Firestore
`users/{uid}`, `churches/{churchId}`, `roleRequests/{requestId}`, `churchRequests/{requestId}`, `publications/{publicationId}`, `comments/{commentId}`, `conversations/{conversationId}`, `conversations/{conversationId}/messages/{messageId}`, `notifications/{notificationId}`.

## Primer arranque
1. Publica primero `firestore.rules` desde Firebase Console o Firebase CLI.
2. En Firebase Authentication habilita Email/Password (ya indicado como habilitado).
3. Despliega la PWA en HTTPS/GitHub Pages.
4. Abre `auth.html` y crea tu cuenta normal con `avenger_0077@hotmail.com`.
5. En Firebase Console abre Firestore → `users` → documento cuyo ID es el UID de tu cuenta y cambia el campo `role` a `admin` (tipo string). No crees una colección `platformAdmins`.
6. Cierra sesión y vuelve a entrar; el panel general quedará habilitado.
7. Los miembros crean su cuenta, abren Iglesias y pulsan Unirme.
8. Quien solicite publicar debe recibir aprobación. Después podrá crear su iglesia o grupo desde su panel; al hacerlo quedará como administrador de esa comunidad. Los consejeros deben estar vinculados a una iglesia y ser aprobados por su administrador.

## Roles y creación de comunidades
- `users/{uid}.role` es la única fuente del rol global: `member`, `publisher`, `counselor`, `churchAdmin` o `admin`.
- Para asignar el administrador principal, cambia manualmente `role` a `admin` desde Firebase Console en el documento del usuario. Las reglas impiden que un usuario se asigne ese rol desde la aplicación.
- Un `publisher` aprobado puede crear una iglesia/grupo. Al crearla, queda vinculado y pasa a `churchAdmin` de esa comunidad.
- Un miembro solo puede vincularse a una iglesia desde el directorio; si ya pertenece a una, el selector no le permite cambiarse directamente a otra.

## Cloud Functions
Desde la carpeta `functions`: `npm install`, luego despliega con Firebase CLI (`firebase deploy --only functions`). Las funciones requieren Blaze/Cloud Billing y configuración del proyecto. La programación de publicaciones depende de `publishScheduled`.

## Pendientes de integración antes de producción
- Configurar índices compuestos de Firestore que Firebase solicite al ejecutar consultas.
- La notificación interna ya está contemplada. Push FCM real requiere VAPID, service worker messaging y permisos; no se activa solo por desplegar este ZIP.
- Revisar reglas y pruebas de seguridad con cuentas de dos iglesias distintas antes de abrir el registro.
- La cuenta administradora puede crearse después de otras cuentas: basta con cambiar su campo `role` a `admin` en Firebase Console.
- Este paquete conserva las reacciones Amén y Edifica como contadores de comentarios; se recomienda posteriormente limitar reacciones duplicadas por UID con subcolección/transacción.


## Despliegue de índices (necesario para que aparezcan las publicaciones)
Este repositorio incluye ahora `firebase.json` y `.firebaserc`, que faltaban en el ZIP anterior. Desde la carpeta raíz del proyecto, con Firebase CLI instalado y sesión iniciada, ejecuta:

```bash
firebase deploy --only firestore:indexes
```

Espera a que los índices estén en estado **Enabled** en Firebase Console. El archivo `firestore.indexes.json` ya define los índices requeridos por las consultas de inicio, Escuela Dominical, comentarios y panel de publicaciones. Subir el JSON a GitHub por sí solo no crea los índices.

Si también necesitas publicar las reglas, hazlo en una operación separada después de revisar `firestore.rules`:

```bash
firebase deploy --only firestore:rules
```
