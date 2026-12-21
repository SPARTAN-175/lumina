# LUMINA — últimos ajustes

Este paquete contiene únicamente archivos modificados o nuevos. Conserva la estructura `lumina-main/` del repositorio.

## Instalación
1. Descarga y conserva una copia de seguridad del repositorio actual.
2. Sube los archivos de este ZIP a la raíz del repositorio, respetando las carpetas y rutas.
3. Acepta reemplazar los archivos existentes incluidos en el paquete.
4. No reemplaces otros archivos que no estén en este ZIP.
5. Espera a que GitHub Pages termine de publicar y recarga la PWA. Si persiste la versión anterior, cierra la PWA y vuelve a abrirla para que el service worker nuevo actualice la caché.

## Cambios incluidos
- Menú inferior centralizado en `js/navigation-shell.js`, con el mismo orden e iconos en todas las páginas autenticadas. Se elimina el menú de `auth.html`.
- Eliminación del panel vacío «Santa Biblia» del chat. El acceso a Biblia abre la página bíblica normal.
- Palomitas compactas: gris para entregado y azul para leído.
- Respuesta por gesto: deslizar mensajes ajenos hacia la derecha y mensajes propios hacia la izquierda; se muestra la referencia y se puede tocar para volver al mensaje citado.
- Comentarios de publicaciones con fecha arriba, respuesta bidireccional y caja de envío compacta fija.
- Selector de reacciones adaptable y texto no seleccionable al mantener presionado.
- Acceso discreto «Nueva conversación» encima del listado.
- Biblia: leyenda de colores recuperada con los significados que aparecen en el módulo bíblico incluido; flechas de capítulo anterior/siguiente, también entre libros; al marcar un versículo se vuelve a su posición.
- Lista de notas con desplazamiento interno para evitar que crezca indefinidamente la página.
- Caché PWA actualizada para incluir el nuevo módulo de navegación.

## Verificación y límites
Se comprobaron sintaxis JavaScript con `node --check` y lectura estructural de HTML. No se probó en un navegador Android real ni contra el proyecto Firebase de producción. Las reglas y datos de Firestore no se modifican en este paquete.
