# LUMINA — corrección de navegación e Inicio

## Archivos incluidos
- `js/navigation-shell.js`: menú inferior compartido, con montaje resistente a páginas que ya traen un menú antiguo.
- `js/app.js`: estados de error para la carga de reflexión y clases de Inicio.
- `css/estilos.css`: visibilidad y área segura del menú, y prevención de selección accidental conservando campos editables.
- `sw.js`: versión de caché incrementada para forzar la actualización de recursos.

## Aplicación
Reemplaza estos archivos conservando sus rutas dentro de `lumina-main/`. No reemplaces `firestore.rules` ni `firestore.indexes.json`.

## Alcance y límites
Se validó sintaxis JavaScript y la estructura del ZIP. No se ejecutó contra el proyecto Firebase real, por lo que no se afirma que permisos o índices estén corregidos. Ahora Inicio debe mostrar el error concreto de la consulta en lugar de quedarse indefinidamente en «Cargando».
