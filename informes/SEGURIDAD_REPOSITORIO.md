# Limpieza de archivos sensibles

## Alcance

La corrección retira del seguimiento de Git el archivo `parkingo-api/env (1)` y los documentos de `parkingo-api/uploads/verification_documents/`, conservándolos en el disco local. La configuración activa `.env` y la estructura de la base de datos no se modifican.

El `.gitignore` excluye variantes de archivos de entorno, documentos de verificación, respaldos y claves privadas. La nueva plantilla `.env.example` contiene únicamente valores de referencia y campos vacíos para los secretos.

## Credenciales expuestas

En el archivo versionado se identificaron `DATABASE_URL`, `JWT_SECRET` y `SMTP_PASS`. Son diferentes de las variables correspondientes del entorno local actual. Sus valores no se incluyen en este informe.

El responsable de las credenciales originales debe:

1. Revocar la contraseña de aplicación de correo expuesta desde su cuenta proveedora y emitir otra solo si continúa necesitándola.
2. Cambiar la contraseña de base de datos expuesta si ese usuario aún existe o se reutilizó en otro entorno.
3. Reemplazar el secreto JWT en los entornos que lo utilicen, invalidando las sesiones firmadas con el valor anterior.

No basta con borrar un archivo o añadirlo a `.gitignore`: una credencial que ya estuvo versionada debe considerarse expuesta. No se modifican cuentas de terceros ni se reutilizan sus claves para comprobar su validez.

## Historial y GitHub

La retirada del índice prepara la eliminación para el siguiente commit. Los commits anteriores y las ramas remotas conservan los archivos hasta completar una limpieza de historial y publicarla de forma coordinada.

Antes de reescribir el historial remoto hay que guardar las entregas locales, conservar una copia privada de recuperación y coordinar con los colaboradores. Una publicación forzada cambia los identificadores de commits y exige actualizar sus clones. Este paso no se ejecuta automáticamente como parte de la limpieza del entorno de trabajo.

Los documentos conservados localmente no deben subirse mediante comentarios, incidencias, adjuntos ni nuevas copias del repositorio. Las copias o descargas previas de otras personas no desaparecen al limpiar GitHub.

## Verificación local

- Confirmar con `git ls-files` que los archivos sensibles ya no estén en el índice.
- Confirmar con `git check-ignore` que la configuración local y los documentos están excluidos.
- Confirmar que los archivos siguen existiendo localmente y que sus contenidos no cambiaron.
- Confirmar que `.env.example` puede versionarse y no contiene secretos reales.
- Revisar el diff preparado para no incluir las entregas funcionales pendientes ni documentos privados.

La eliminación del historial y la revocación externa deben confirmarse por separado; este informe no certifica que ya se hayan realizado.
