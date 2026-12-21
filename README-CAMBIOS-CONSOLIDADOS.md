# LUMINA — cambios consolidados

Paquete preparado sobre `lumina-main (3).zip`. Incluye únicamente archivos nuevos o modificados; no reemplaza el proyecto completo.

## Cambios incluidos

- Biblia RVR1960 integrada en LUMINA con página propia, búsqueda local, navegación por libro/capítulo, temas del capítulo, notas personales múltiples, edición/eliminación de notas y marcadores de color sincronizados por usuario en Firestore.
- Acceso a Biblia desde la navegación y consulta en ventana superpuesta desde Reflexiones/Publicaciones y Escuela Dominical.
- Reacciones contextuales en comentarios y mensajes: selector por pulsación prolongada, sin botón fijo debajo del contenido y con selector adaptable al ancho de pantalla.
- Comentarios con presentación tipo conversación, alineación propia/otros y gesto de deslizar hacia la derecha para responder a comentarios ajenos. Se guarda la referencia y se puede saltar al comentario original.
- Chat privado y grupal: listado sin ordenamiento compuesto que podía dejar la pantalla cargando, búsqueda por nombre con correo parcialmente oculto para distinguir homónimos, creación de grupos, contador de no leídos, notificación interna pulsable y estados de entrega/lectura.
- Ayuda privada accesible desde Oración, sin salir a una página distinta; iconos de notificaciones y perfil corregidos.
- Peticiones de oración cargadas por iglesia y manteniendo el cierre solo por su autor.
- Service worker actualizado para incluir Biblia y sus datos en la caché offline.
- Reglas Firestore actualizadas para notas bíblicas, reacciones de mensajes, recibos de entrega/lectura y notificaciones de chat.

## Instalación

1. Descomprime el ZIP y sube cada archivo conservando exactamente su ruta dentro del repositorio de LUMINA. No borres los demás archivos del proyecto.
2. En Firebase Console abre Firestore Database → Rules, reemplaza el contenido por `firestore.rules` de este paquete y pulsa **Publicar**.
3. No se agregaron índices compuestos nuevos. Se conserva `firestore.indexes.json` del proyecto base.
4. Espera a que GitHub Pages termine de publicar y vuelve a abrir la PWA. Si conserva la versión anterior, cierra la PWA y vuelve a cargarla para que el service worker instale la nueva caché.

## Importante: verificación pendiente

Se comprobaron sintaxis JavaScript (`node --check`) y formato JSON de los archivos de configuración. No se pudo ejecutar una prueba autenticada contra tu proyecto Firebase ni compilar/publicar las reglas en Firebase Console desde aquí. Por eso, antes de usarlo con miembros reales, prueba: iniciar sesión con dos cuentas de la misma iglesia, enviar/recibir un mensaje, confirmar las palomitas, crear un grupo, reaccionar, abrir notificaciones, publicar una petición y guardar una nota bíblica desde dos dispositivos.

La entrega/lectura se marca cuando la aplicación del destinatario recibe y procesa el mensaje; no equivale a confirmación de que el teléfono recibió una notificación push. No se implementan push ni sonidos.
