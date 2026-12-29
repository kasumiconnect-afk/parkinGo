# Entorno de pruebas de ParkinGo

Este paquete publica el código de trabajo conservando las capas de la aplicación y las migraciones originales. No copia la base local ni los archivos de usuarios.

El paquete usa Docker Compose con PostgreSQL, la API y Caddy. Configura el dominio y las credenciales de cada instalación en su directorio privado.

Solo se publican HTTP y HTTPS. SSH se limita a la IP del equipo de administración. PostgreSQL y la API no tienen puertos públicos. Caddy entrega el frontend y dirige las solicitudes a la API; los documentos privados conservan su autorización en el backend.

## Configuración privada

`deploy/.private` está excluido de Git y de las imágenes. La configuración del servidor se prepara en `.private/server`, con contraseñas aleatorias nuevas. `server/access.json` contiene el acceso inicial del superadministrador. Debe conservarse de forma privada junto a la llave SSH.

Ejecuta `node deploy/prepare-local-env.mjs http://localhost:8088` para una comprobación local. Para un servidor, pasa el origen HTTPS y `server` como segundo argumento. Define `BOOTSTRAP_SUPERADMIN_EMAIL` en tu entorno privado antes de generar la configuración.

`seed-pilot.mjs` prepara un parqueo de demostración con cuatro plazas, croquis, horarios y tarifas por hora y por día. Las credenciales de demostración se conservan en `.private/server/pilot-access.json`. Usa el seeder únicamente en una base de pruebas con catálogo e historial vacíos. La inicialización general de Compose sigue separada de los datos del piloto.

Las páginas de términos y privacidad explican el uso del entorno de pruebas. Para una apertura comercial, deben sustituirse por los textos aprobados para ese uso y deben darse de alta los parqueos reales. El QR de demostración contiene un mensaje, sin datos para transferir. La confirmación de prueba la realiza el operador desde las reservas del parqueo.

`node deploy/verify-pilot.mjs` verifica consultas y roles. Las opciones `--reservas` y `--qr` crean boletas en el parqueo de demostración y las dejan en el historial para revisar el flujo y los reportes del piloto.

## Operación en el servidor

Desde `/opt/parkingo/current/deploy`:

```sh
docker compose --env-file .private/compose.env -f compose.yaml ps
docker compose --env-file .private/compose.env -f compose.yaml logs --tail 80 api web
sh backup.sh
```

Antes de actualizar, guardar y descargar fuera del servidor un respaldo de la base, archivos y configuración. No usar `down -v`, `prisma migrate reset` ni `db push`. La inicialización usa `migrate deploy` con las migraciones existentes y un seeder de administrador que no sobrescribe cuentas.

Para una actualización, conservar los volúmenes y la configuración privada, preparar otra carpeta de versión y validar el esquema antes de aplicar migraciones. Conservar la versión anterior permite volver al código anterior siempre que siga siendo compatible con los datos. Las claves de sesión y las credenciales no deben aparecer en registros, repositorios ni imágenes.

Este servidor es para pruebas controladas. No implica alta disponibilidad ni autorización para cobrar a clientes reales.
