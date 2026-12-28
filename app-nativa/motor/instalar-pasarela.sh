#!/bin/bash
# Instala la pasarela local (LiteLLM, núcleo MIT) en un entorno virtual dentro de motor/pasarela. Nada global.
set -euo pipefail
cd "$(dirname "$0")"
command -v uv >/dev/null || { echo "Falta uv (brew install uv)"; exit 1; }
uv venv pasarela/.venv -q
VIRTUAL_ENV="$PWD/pasarela/.venv" uv pip install -q 'litellm[proxy]==1.112.1'
echo "pasarela lista: $PWD/pasarela/.venv/bin/litellm"
