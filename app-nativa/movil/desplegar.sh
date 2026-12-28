#!/bin/zsh
# Publica en tu servidor la última versión del chat. El teléfono la toma al abrir la app: no hay que reinstalar nada.
#   ./movil/desplegar.sh            (usa el servidor «inherent-gw» de ~/.ssh/config)
# Solo toca el servicio «inherent-chat»; no reinicia ni modifica los demás.
set -euo pipefail
cd "${0:h}/.."
SERVIDOR="${1:-inherent-gw}"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
movil/armar.sh "$T/app"
cp movil/inherent-chat.service "$T/"
(cd web && npx tsc --noEmit -p .)
rsync -az --delete "$T/" "$SERVIDOR:/tmp/inherent-chat-nuevo/"
ssh "$SERVIDOR" 'set -e
N=/tmp/inherent-chat-nuevo
sudo mkdir -p /opt/inherent-chat
sudo rsync -a --delete --exclude node_modules $N/app/ /opt/inherent-chat/
cd /opt/inherent-chat/motor && sudo npm ci --omit=dev --no-audit --no-fund --silent
sudo chown -R root:root /opt/inherent-chat && sudo chmod -R a+rX,go-w /opt/inherent-chat
HOSTS=$(tailscale status --json | node -e "const j=JSON.parse(require(\"fs\").readFileSync(0));console.log([j.Self.HostName,j.Self.DNSName.replace(/\.$/,\"\"),...j.Self.TailscaleIPs].join(\",\").toLowerCase())")
sed "s|__HOSTS__|$HOSTS|" $N/inherent-chat.service | sudo tee /etc/systemd/system/inherent-chat.service >/dev/null
sudo systemctl daemon-reload && sudo systemctl enable -q inherent-chat && sudo systemctl restart inherent-chat
sudo tailscale serve --bg --http=8081 http://127.0.0.1:4400 >/dev/null
rm -rf $N
sleep 3; systemctl is-active inherent-chat'
echo "listo"
