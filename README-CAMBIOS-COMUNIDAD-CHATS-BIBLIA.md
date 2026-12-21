# LUMINA — cambios de comunidad, contactos, chats y Biblia

Paquete de cambios para aplicar sobre `lumina-main (4).zip`. Incluye únicamente archivos nuevos o modificados. Conserva los demás archivos y carpetas de tu repositorio.

## Instalación de archivos

Copia el contenido de la carpeta `lumina-main` del ZIP en la raíz de tu repositorio de GitHub, conservando las rutas. Reemplaza los archivos existentes y agrega los nuevos:

- `comunidad.html`
- `js/social.js`
- `js/navigation-shell.js`

Los archivos `js/app.js`, `js/biblia.js`, `css/estilos.css`, `firestore.rules`, `firestore.indexes.json`, `sw.js` y las páginas HTML incluidas se reemplazan completos.

## Firebase

1. Haz una copia de seguridad de las reglas actuales.
2. En Firebase Console → Firestore Database → Reglas, publica el contenido completo de `firestore.rules`.
3. Los índices incluidos en `firestore.indexes.json` deben desplegarse junto con las reglas. Si no usas Firebase CLI, Firestore puede mostrar un enlace para crear un índice faltante cuando una consulta lo necesite.
4. No se necesita Storage para el feed de texto. El selector de fotos está preparado, pero deshabilitado hasta habilitar y configurar Storage.

Las nuevas colecciones son:

- `publicProfiles`: perfil público mínimo y preferencia voluntaria de descubrimiento.
- `emailDirectory`: índice de búsqueda por correo exacto; no permite listar el directorio.
- `friendRequests`: solicitudes de amistad.
- `friendships`: contactos aceptados.
- `socialPosts`: publicaciones personales.
- `socialPosts/{postId}/reactions` y `socialPosts/{postId}/comments`: reacciones y comentarios.

El `@handle` se genera con un sufijo derivado del UID para distinguir nombres iguales. El descubrimiento está desactivado por defecto; cada usuario lo activa desde Chats.

## Funciones incluidas

- Menú inferior compartido en todas las páginas autenticadas; se omite en `auth.html`.
- Chats privados y grupos separados, con contadores de mensajes no leídos.
- Solicitudes de amistad antes de habilitar conversaciones privadas.
- Búsqueda por nombre visible de perfiles que aceptaron aparecer en descubrimiento, y búsqueda exacta por correo.
- Descubrimiento aleatorio voluntario.
- Grupos creados desde contactos aceptados.
- Respuestas por deslizamiento: hacia la derecha en mensajes/comentarios ajenos y hacia la izquierda en los propios.
- Reacciones por pulsación prolongada, seis opciones, cambio de reacción o toque repetido para quitarla; toque fuera para cerrar el selector.
- Notificaciones internas por mensajes y solicitudes de amistad.
- Feed `Comunidad`: título, texto, audiencia (todos/contactos/solo yo), comentarios, seis reacciones y compartir al propio feed.
- Círculos de avatar de reserva; no se suben imágenes mientras Storage siga deshabilitado.
- Fondo con patrón LUMINA para las conversaciones.
- Biblia con limpieza de secuencias `\\n`, seis colores y sus significados originales, menú por pulsación prolongada, notas por versículo y navegación entre capítulos.
- Acceso a la Biblia en ventana superpuesta desde chats, clases y publicaciones.

## Limitaciones que requieren una acción adicional

- No se ha desplegado nada en Firebase ni se ha probado con tu proyecto real. Las reglas deben publicarse y las consultas deben probarse con dos cuentas distintas.
- Peticiones de oración antiguas sin `churchId`: no se recuperan mediante una consulta global porque eso expondría peticiones de otras iglesias. Requieren una migración administrativa que asigne la iglesia correcta a cada documento antiguo. Las peticiones nuevas y las antiguas con `churchId` se consultan por iglesia.
- Las fotos del feed están preparadas visualmente, pero la carga real requiere habilitar Storage y añadir la integración de subida y reglas de Storage.
- Los grupos se crean desde la lista de amistades en la interfaz. Las reglas validan la pertenencia del creador y el tamaño del grupo, pero no realizan una comprobación individual de amistad para cada miembro de un grupo; para un control más estricto haría falta un flujo de invitaciones de grupo validado por backend.

## Comprobaciones realizadas

- `node --check` en `js/app.js`, `js/biblia.js`, `js/social.js`, `js/navigation-shell.js` y `sw.js`.
- Validación JSON de `firestore.indexes.json`.
- Parseo estructural de las páginas HTML incluidas.

No equivale a una prueba de integración con Firebase, a una prueba en Android ni a la publicación de reglas/índices.
