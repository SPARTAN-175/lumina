LUMINA — Ajustes finales solicitados

Archivos incluidos (solo reemplazar estos archivos conservando sus rutas):
- js/biblia.js
- js/social.js
- js/app.js
- js/navigation-shell.js
- js/public-profile.js
- comunidad.html
- perfil.html
- css/estilos.css
- firestore.rules
- storage.rules

Cambios:
- Biblia: flechas laterales con nombre del libro y capítulo centrados; controles/leyenda reorganizados para evitar desbordamiento horizontal.
- Comentarios de reflexiones y clases: selector de reacciones en una sola fila, anclado a la parte superior derecha; resumen sin rectángulo gris.
- Comunidad: icono de feed tipo publicaciones; barra superior fija con Crear nueva publicación y Personas que quizá conozcas; formulario oculto hasta pulsar Crear.
- Fotografías: mosaico de imágenes sin flechas en la tarjeta; al tocar una foto se abre visor con el conjunto completo, navegación por gesto y acciones de reaccionar/comentar/compartir.
- Compartir: la publicación compartida guarda referencia al post original, muestra autor original y enlace Ver publicación original; no duplica las fotografías. Las reacciones y comentarios de la publicación compartida permanecen independientes.
- Perfil: carga de foto de perfil en Storage, guardado de photoURL en users y publicProfiles; se usa en Comunidad, sugerencias y perfil público.

Antes de probar la carga de foto, publica las reglas actualizadas de Firestore y Storage incluidas aquí. Las reglas no se publican automáticamente al subir archivos a GitHub.

Comprobaciones realizadas: node --check en los módulos JavaScript modificados; parseo HTML de páginas modificadas; validación JSON del manifiesto/índices. No se ejecutaron pruebas reales contra Firebase ni dispositivos físicos.
