#!/bin/bash
# Arma InherentLabs.app (Mac) sin Xcode.
# Uso: ./hacer-app.sh            compila la web y la app y arma el .app
#      ./hacer-app.sh --sin-web  reutiliza la web ya compilada
#      ./hacer-app.sh --captura salida.png [escena]   arma y captura la ventana real
set -euo pipefail
cd "$(dirname "$0")"
if [[ "${1:-}" != "--sin-web" && -d web/node_modules ]]; then
  (cd web && npm run build --silent)
fi
swift build -c release
BIN=$(swift build -c release --show-bin-path)
APP=InherentLabs.app
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN/InherentLabs" "$APP/Contents/MacOS/"
# Recursos de los módulos (fuente 42dot Sans, logo, imágenes y la web) dentro de Contents/Resources.
for b in Diseno Interfaz; do cp -R "$BIN/InherentLabs_$b.bundle" "$APP/Contents/Resources/"; done
# Motor local (Node + Agent SDK + pasarela). Copia por clonado de APFS (-c): no ocupa disco extra.
if [[ -d motor/node_modules ]]; then cp -Rc motor "$APP/Contents/Resources/motor"; else echo "aviso: falta motor/node_modules (cd motor && npm install)"; fi
# Con la firma propia (./firma-local.sh) la app conserva su identidad entre compilaciones; si no, firma ad hoc.
FIRMA="-"; security find-identity -p codesigning | grep -q "Inherent labs (firma local)" && FIRMA="Inherent labs (firma local)"
if [[ -d "$APP/Contents/Resources/motor" ]]; then
  mkdir -p "$APP/Contents/Resources/motor/bin"
  cp "$BIN/Control" "$APP/Contents/Resources/motor/bin/inherent-control"
  codesign --force --sign "$FIRMA" "$APP/Contents/Resources/motor/bin/inherent-control"
fi
cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Inherent labs</string>
<key>CFBundleDisplayName</key><string>Inherent labs</string>
<key>CFBundleIdentifier</key><string>com.inherent.labs</string>
<key>CFBundleExecutable</key><string>InherentLabs</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>0.2</string>
<key>CFBundleVersion</key><string>2</string>
<key>LSMinimumSystemVersion</key><string>26.0</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
<key>NSMicrophoneUsageDescription</key><string>Inherent labs usa el micrófono para dictar y para conversar por voz con el asistente.</string>
<key>NSSpeechRecognitionUsageDescription</key><string>Inherent labs transcribe tu voz en el Mac para escribir lo que dictas en el Chat.</string>
<key>NSHumanReadableCopyright</key><string>Inherent labs · 42dot Sans bajo SIL OFL 1.1</string>
</dict></plist>
PLIST
codesign --force --sign "$FIRMA" "$APP/Contents/MacOS/InherentLabs"; codesign --force --sign "$FIRMA" "$APP" 2>/dev/null || true
echo "listo: $PWD/$APP"
if [[ "${1:-}" == "--captura" || "${2:-}" == "--captura" ]]; then
  shift $(( ${1:-} == "--captura" ? 0 : 1 ))
  "$APP/Contents/MacOS/InherentLabs" "$@"
fi
