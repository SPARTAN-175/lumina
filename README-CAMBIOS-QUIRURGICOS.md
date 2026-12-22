# LUMINA — cambios quirúrgicos

Este paquete contiene únicamente los archivos modificados respecto al ZIP `lumina-main (6).zip` que compartiste.

## Cambios incluidos
- Menú inferior centralizado mediante `js/navigation-shell.js`; se retiraron los menús locales duplicados de las páginas autenticadas.
- Estilo y orden de navegación unificados desde el módulo compartido.
- Prevención de selección accidental de texto en la interfaz, conservando selección en campos editables y áreas de lectura.
- Biblia: eliminado el selector redundante de color/categoría que repetía la información de las pestañas de notas. El color predeterminado de marcado queda en amarillo y las opciones contextuales de marcado se conservan.
- Chats: apartados superiores `Chats`, `Grupos` y `Contactos`, conservando los IDs y la lógica existente de carga.
- Inicio: mensajes de error visibles para las escuchas de reflexión y clases, en lugar de dejar los indicadores de carga indefinidamente.
- Chat: estado de error visible si falla la escucha de mensajes.
- Comunidad: acciones con iconos SVG de corazón, comentarios y compartir, con contadores junto a cada icono; el selector de reacciones sigue abriéndose al mantener pulsado el corazón.
- Perfil público: carga explícita del módulo de navegación compartida.

## Validaciones realizadas
- `node --check` en `app.js`, `social.js`, `biblia.js`, `navigation-shell.js` y `public-profile.js`.
- Lectura de todos los HTML con el parser estándar de Python.
- Validación JSON de `firestore.indexes.json`.
- No se modificaron `firestore.rules`, `storage.rules` ni `firestore.indexes.json`.

## Importante: comprobaciones pendientes en Firebase
Este paquete no puede probar desde aquí el acceso real a tu proyecto Firebase ni confirmar los permisos de tus cuentas.
- Peticiones de oración: la consulta sigue limitada por `churchId`. Las peticiones antiguas sin ese campo requieren una migración controlada; no se amplió la lectura a todas las iglesias para evitar exponer información privada.
- Chats, notificaciones y publicaciones: si Firebase devuelve `permission-denied`, `failed-precondition` o un error de red, ahora debe mostrarse un estado de error. El mensaje permite identificar el siguiente diagnóstico, pero no sustituye la prueba con tu cuenta real.

No publiques reglas nuevas ni reemplaces archivos de Firebase por otros fuera de este paquete.
