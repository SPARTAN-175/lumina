LUMINA — cambios corregidos
Fecha: 22-12-2026

Archivos incluidos (rutas relativas a la raíz del repositorio):
- js/app.js
- js/social.js

Cambios:
1. js/app.js: profilePage ahora es async, ya que contiene lecturas await. initPage ya esperaba su resolución. La carga del nombre de iglesia se maneja con try/catch para que un fallo de lectura no deje el perfil en estado ambiguo.
2. js/social.js: el feed general excluye publicaciones marcadas hidden, además de respetar visibilidad pública/audiencia. El modo Mis publicaciones conserva las publicaciones propias y muestra allí las acciones de gestión. Se conserva el truncado y Ver más/Ver menos ya existentes.

Elementos ya presentes en lumina-main (6), conservados sin reescritura:
- auth.html sin accesos de Perfil/Notificaciones.
- Pestañas Comunidad y Mis publicaciones.
- Herramientas de gestión condicionadas al modo Mis publicaciones.
- Control Ver más/Ver menos.
- Carga de reacciones, comentarios, fotos y compartidos.

Comprobaciones realizadas sobre el proyecto completo:
- node --check: 31 archivos JavaScript, sin errores.
- JSON: 13 archivos válidos.
- Referencias locales src/href de 20 HTML: ninguna ruta inexistente.
- Verificación de presencia de los elementos indicados arriba: correcta.

Límite de estas comprobaciones:
No se ejecutó Firebase real ni se hicieron pruebas E2E de navegador. Por tanto, esto confirma sintaxis, referencias locales y estructura de código, no permisos ni conectividad de Firestore/Storage.
