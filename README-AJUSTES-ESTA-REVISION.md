# LUMINA — ajustes sobre lumina-main.zip

Este paquete contiene únicamente los archivos modificados en esta revisión.

## Archivos
- `js/social.js`: comentarios de publicaciones plegados hasta abrirlos, iconos de acción discretos, confirmación de compartir con audiencia, vista compartida con autor y galería de la publicación original, y controles de edición/ocultación/eliminación para publicaciones propias.
- `js/app.js`: visibilidad de descubrimiento persistida en `publicProfiles`, fotos de perfil en listas de conversaciones y separador de mensajes nuevos; hora compacta en metadatos de mensajes.
- `js/biblia.js`: pestañas horizontales para categorías de notas y controles compactos para expandir, editar y eliminar comentarios personales.
- `css/estilos.css`: estilos de los cambios anteriores.
- `firestore.rules`: lectura de perfiles públicos de miembros de la misma iglesia para permitir identificar al pastor/consejero en flujos de ayuda; edición de publicaciones propias.

## Instalación
Descomprime y sube los archivos respetando sus rutas en la raíz del repositorio. Reemplaza solamente los archivos incluidos. Publica `firestore.rules` en Firebase Console → Firestore Database → Reglas.

No se agregan índices nuevos en esta entrega.

## Consideraciones importantes
- La eliminación de una publicación borra sus comentarios, reacciones y archivos de Storage asociados. Si ya existen publicaciones compartidas que apuntan a ella, la eliminación se bloquea para no dejar referencias rotas.
- Las fotografías compartidas se cargan desde la publicación original y no se duplican.
- La visibilidad de descubrimiento se guarda en `publicProfiles`, no en `users`, para respetar las reglas actuales de actualización del documento de usuario.
- Las peticiones de oración antiguas sin `churchId` no se migran automáticamente en este paquete.
- En esta copia, `js/comentarios.js` está vacío y no se encontró un módulo activo de comentarios para Reflexiones/Escuela Dominical. Por ello, el separador «Mensajes nuevos» y la hora en esquina superior derecha de esos comentarios no se han implementado aquí; el separador se añadió al renderizado de mensajes de chat.
- Las reglas y operaciones de Firebase requieren validación en el proyecto real; no se ha ejecutado una prueba de dos cuentas contra tu Firestore/Storage.
