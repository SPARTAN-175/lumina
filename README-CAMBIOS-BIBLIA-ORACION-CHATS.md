# Cambios LUMINA: Biblia, oración y chats

## Archivos
Este ZIP contiene solo archivos nuevos/modificados respecto al proyecto base entregado. La carpeta `biblia/` contiene el módulo de Biblia integrado desde el proyecto proporcionado.

## Instalación desde GitHub (móvil)
1. Descomprime el ZIP.
2. Sube los archivos conservando exactamente sus carpetas y rutas, en la raíz del repositorio.
3. Reemplaza los archivos existentes cuando GitHub lo solicite.
4. En Firebase Console → Firestore Database → Rules, reemplaza las reglas por `firestore.rules` de este paquete y pulsa Publicar. No omitas este paso: habilita las reacciones en los mensajes de chat y las reacciones ampliadas de oración.
5. Espera la actualización de GitHub Pages. Cierra LUMINA y vuelve a abrirla; si conserva la versión anterior, borra únicamente la caché del sitio desde el navegador o abre una pestaña privada para probar.

## Cambios incluidos
- Biblia RVR1960 y temas bíblicos con búsqueda, lectura, marcadores por color, notas y temas/predicaciones.
- Apartado Biblia en el menú y panel superpuesto para abrirla desde Escuela, publicación/estudio y chat sin abandonar esa pantalla.
- Compartir versículos por el menú del sistema, copiar y enviar a una conversación privada o grupal desde el panel integrado.
- Corrección de desplazamiento vertical en la lista de versículos de los temas: el orden se modifica con flechas para no bloquear el gesto de desplazamiento.
- Desactivación de selección accidental de texto en LUMINA, manteniéndola en campos de escritura.
- Reacciones: selector solo con emojis, sin etiquetas bajo cada emoji ni resaltado azul.
- En mensajes: mantener presionado el globo abre el selector; no hay botones de reacción fijos debajo. Se muestran los emojis y contadores solo cuando ya existen reacciones.
- Chat grupal: creación de grupos y reacciones por mensaje.
- Ayuda privada integrada como una vista dentro de Peticiones de oración; ya no aparece como sección independiente en la navegación.

## Datos y límites importantes
- La colección de peticiones continúa siendo `peticiones_oracion`.
- La Biblia y sus temas se almacenan en IndexedDB del dispositivo para lectura sin conexión. Las notas y marcas de esta implementación también son locales al dispositivo; no se sincronizan entre dispositivos ni usuarios.
- El chat y sus reacciones usan Firestore.
- El proyecto base actual no tenía una interfaz de chat grupal; se agregó creación de grupos con miembros de la misma iglesia y soporte de mensajes/reacciones.
- No se ha probado con las credenciales reales de Firebase ni en un despliegue publicado. Tras subirlo, verifica con dos cuentas de prueba.
