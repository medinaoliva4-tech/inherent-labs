#!/bin/bash
# Publica la capa web para que las apps (Mac y iPhone) se actualicen solas, sin reinstalar.
# 1) compila la web (queda también dentro de la app), 2) la firma con TU llave privada (~/.inherent-llaves),
# 3) la sube a Vercel como sitio estático. Las apps solo aceptan lo que esté firmado con tu llave.
set -euo pipefail
cd "$(dirname "$0")"
(cd web && npm run build --silent)
OUT=$(mktemp -d)/web
cp -R Sources/Interfaz/Recursos/web "$OUT"
swift herramientas/firmar.swift firmar "$OUT"
cat > "$OUT/vercel.json" <<'JSON'
{ "headers": [
  { "source": "/(.*)", "headers": [ { "key": "Cache-Control", "value": "no-cache" }, { "key": "X-Content-Type-Options", "value": "nosniff" } ] }
] }
JSON
mkdir -p "$OUT/.vercel"
cd "$OUT"
vercel deploy --prod --yes --name inherent-web 2>&1 | tee /private/tmp/claude-501/s/941100590448/scratchpad/vercel.log | tail -3
# Espera a que el sitio sirva la versión recién firmada (el cambio de alias tarda unos segundos).
V=$(python3 -c "import json;print(json.load(open('manifiesto.json'))['version'])")
for i in $(seq 1 30); do
  if curl -s https://inherent-web.vercel.app/version.json | grep -q "\"version\":$V"; then echo "publicada la versión $V"; exit 0; fi
  sleep 2
done
echo "aviso: el sitio aún no sirve la versión $V"; exit 1
