# LUMINA — Corrección del inicio de sesión

Base: ZIP `lumina-main (1).zip` proporcionado por el usuario.

## Causa encontrada en los archivos
1. `auth.html` cargaba `js/auth-guard.js`, pero ese archivo no existe en el ZIP. Por tanto, la pantalla de acceso no cargaba el módulo que contiene `initAuth()`, `onAuthStateChanged()` y el manejo del formulario.
2. `js/app.js` contenía `async async function profilePage()`, un error de sintaxis que impide que el navegador ejecute el módulo completo. Esto deja inactivos tanto el observador de sesión como los manejadores de botones.
3. Si Firebase sí conserva una sesión pero Firestore rechaza la lectura del perfil, el código anterior solo mostraba un toast y no daba una salida visible para cerrar la sesión.

## Cambios
- `auth.html`: carga `js/app.js` como módulo en vez de apuntar al archivo inexistente.
- `js/app.js`: corrige `async async` a `async`; añade un panel de recuperación con Reintentar y Cerrar sesión cuando existe sesión de Auth pero no puede cargarse el perfil.
- `sw.js`: cambia el nombre de caché para que se instale una caché nueva y no se reutilice la versión anterior.

## Instalación
Reemplaza estos tres archivos respetando sus rutas:
- `auth.html`
- `js/app.js`
- `sw.js`

Sube los cambios a GitHub Pages. Después abre el sitio y recarga completamente. Si el navegador conserva una caché vieja, cierra la pestaña del sitio y vuelve a abrirlo.

## Verificación
- Se comprobó la sintaxis de los 31 archivos JavaScript del ZIP después de aplicar la corrección: sin errores.
- Se comprobó que las referencias locales de `auth.html` existen.
- El ZIP de origen pasó la prueba de integridad.
- No se modificaron reglas ni datos de Firebase.

## Límite
No se puede probar desde este entorno la sesión real de tu cuenta ni las reglas desplegadas de Firestore. Si el panel de recuperación aparece, la sesión de Firebase está activa y el mensaje ayudará a identificar el error de lectura del perfil. El botón Cerrar sesión llama a `signOut(auth)`.
