#!/bin/zsh
# Se corre UNA vez. Crea una firma propia en tu Llavero para que macOS reconozca la app después de
# cada actualización y no vuelva a preguntar por las llaves. No sale de este Mac.
set -euo pipefail
NOMBRE="Inherent labs (firma local)"
if security find-identity -p codesigning | grep -q "$NOMBRE"; then echo "La firma ya existe."; exit 0; fi
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
CLAVE=$(openssl rand -hex 16)
cat > "$T/c.cnf" <<CNF
[req]
distinguished_name=dn
x509_extensions=ext
prompt=no
[dn]
CN=$NOMBRE
[ext]
basicConstraints=critical,CA:false
keyUsage=critical,digitalSignature
extendedKeyUsage=critical,codeSigning
CNF
openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -config "$T/c.cnf" -keyout "$T/k.pem" -out "$T/c.pem" 2>/dev/null
openssl pkcs12 -export -inkey "$T/k.pem" -in "$T/c.pem" -out "$T/f.p12" -passout "pass:$CLAVE" -name "$NOMBRE"
security import "$T/f.p12" -k "$HOME/Library/Keychains/login.keychain-db" -P "$CLAVE" -T /usr/bin/codesign
echo "Listo. Ahora compila de nuevo con ./hacer-app.sh"
