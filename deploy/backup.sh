#!/bin/sh
set -eu
umask 077
cd "$(dirname "$0")"
folder=".private/backups/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$folder"
docker compose --env-file .private/compose.env -f compose.yaml exec -T db pg_dump -U parkingo -d parkingo -Fc > "$folder/database.dump"
docker compose --env-file .private/compose.env -f compose.yaml exec -T api tar -czf - -C /app/uploads . > "$folder/uploads.tar.gz"
cp .private/compose.env .private/api.env .private/static-payment-qr.json "$folder/"
echo "Respaldo guardado en $folder. Descarga una copia fuera del servidor."
