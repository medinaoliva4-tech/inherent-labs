#!/bin/zsh
# Junta en una carpeta todo lo que corre en el servidor: web, motor y el puente del teléfono.
set -euo pipefail
cd "${0:h}/.."
SALIDA="$1"
(cd web && npm run build >/dev/null)
mkdir -p "$SALIDA/web/fuentes" "$SALIDA/motor" "$SALIDA/movil"
cp -R Sources/Interfaz/Recursos/web/. "$SALIDA/web/"
cp Sources/Diseno/Recursos/42dotSans.ttf "$SALIDA/web/fuentes/"
cp movil/iconos/*.png movil/app.json "$SALIDA/web/"
cp -R motor/lib motor/motor.mjs motor/package.json motor/package-lock.json "$SALIDA/motor/"
cp movil/servidor.mjs "$SALIDA/movil/"
