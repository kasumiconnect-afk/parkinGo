# Plan de funcionalidades de la portada

Plan original recuperado del historial de esta conversación. Cambios locales en `jose1`.

| Tarea | Entrega | Estado |
| --- | --- | --- |
| 1 | Preparar un parqueo de prueba completo: aprobación, ubicación, fotos, horarios, espacios y tarifas. | Completada en el entorno local. |
| 2 | Catálogo real en la portada: parqueos aprobados, consulta pública y estados vacíos o de error. | Implementada. |
| 3 | Mapa y filtros reales compartidos con las tarjetas del catálogo. | Implementada. |
| 4 | Detalle y reserva: consultar condiciones e iniciar reserva conservando la selección al autenticarse. | Implementada. |
| 5 | Recorrido completo de una reserva: conductor reserva, operador gestiona entrada y salida, disponibilidad actualizada. | Implementada y verificada. |
| 6 | Funciones complementarias: favoritos persistentes, reseñas, contacto, planes comerciales y 2FA, según prioridades. | Alcance confirmado implementado y verificado. |

## Tarea 5

- El operador accede a **Reservas y acceso** desde su menú, con un parqueo previamente asignado por el administrador.
- Se reutiliza el componente de garita existente para validar el ticket, confirmar el cobro en efectivo y registrar movimientos de cada plaza/vehículo.
- El backend controla asignación, pago previo, movimientos duplicados, cancelación durante la estadía y finalización tras la última salida.
- La creación revalida colisiones dentro de la transacción, con bloqueo de las plazas involucradas.
- Las mutaciones invalidan la caché correspondiente. Catálogo, reservas del operador e historial del conductor se consultan cada 15 segundos mientras sus pantallas están activas; la reserva activa del conductor conserva su consulta cada 4 segundos.
- No se modificó el esquema Prisma ni se agregaron migraciones o dependencias.
- Verificación: 36 pruebas del backend, 37 casos de navegador entre catálogo, mapa, entrada de reserva y recorrido del operador; compilación de ambos proyectos y TypeScript sin errores.
- Prueba real en PostgreSQL local con dos vehículos: reserva concurrente, cobro, entradas, salidas y restauración de disponibilidad. Se eliminaron únicamente los datos temporales de esa prueba y se conservaron las reservas anteriores.

El cobro en efectivo registra la confirmación del operador. Esta entrega no incorpora una pasarela bancaria ni controla una barrera física.

## Tarea 6

- **Favoritos:** almacenamiento local por cuenta o invitado, botones en catálogo y detalle y filtro compartido entre tarjetas y mapa. Persisten en este navegador; no se sincronizan entre dispositivos.
- **Reseñas:** consulta pública de parqueos aprobados con nombre de pila, comentario, puntaje y fecha. La publicación reutiliza el endpoint y permisos existentes para conductores. Se actualiza el resumen después de publicar y se muestran estados vacíos y de error.
- **Contacto:** sección y enlaces de correo a `keiker311@gmail.com`, dirección autorizada por el propietario. Abren la aplicación de correo para revisar y enviar la consulta; no envían correos automáticamente desde el servidor.
- **Planes:** botones hacia el registro de anfitrión o administrador de parqueo y hacia las tarifas reales del catálogo. Los precios comerciales existentes se identifican como referencias. No hay contratación ni cobro de suscripciones.
- **2FA:** configuración, activación y desactivación desde el perfil de SUPER_ADMIN o GENERAL_ADMIN; login con desafío temporal antes de emitir la sesión. Se reutilizan los endpoints existentes. La clave y el token de desafío permanecen en memoria; no se guardan en localStorage.
- Se conservan las capas originales y se agrega únicamente una consulta pública de reseñas en el backend. No hay cambios en el esquema Prisma, migraciones ni dependencias.
- Verificación: 42 pruebas del backend y 52 casos de navegador entre las cinco suites, TypeScript y compilaciones de ambos proyectos.
- Prueba real local: configuración, activación, login con TOTP, rechazo de códigos incorrectos y desafíos vencidos y desactivación en una cuenta temporal; publicación de una reseña temporal desde la interfaz móvil. Se eliminaron los datos de esas pruebas y se comprobó que el administrador real conserva su configuración de 2FA. No se enviaron correos.

Las seis entregas cubren el alcance de este plan; la contratación de suscripciones y la sincronización de favoritos entre dispositivos quedan fuera del alcance confirmado.
