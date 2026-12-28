// Ayudante de «Usar el computador»: mira y controla UNA app por accesibilidad de macOS.
// Lo lanza el motor, una orden por proceso: `inherent-control '{"orden":"frente"}'` y responde una línea JSON.
// Segunda barrera (la primera está en motor/lib/computador.mjs): nunca escribe en campos de contraseña
// ni actúa si la app al frente no es la pedida. Necesita permisos de Accesibilidad y Grabación de pantalla.
import Foundation
#if os(macOS)
import AppKit
import ApplicationServices

func salir(_ d: [String: Any]) -> Never {
    let datos = (try? JSONSerialization.data(withJSONObject: d)) ?? Data("{}".utf8)
    FileHandle.standardOutput.write(datos)
    exit(0)
}
func fallar(_ m: String) -> Never { salir(["error": m]) }

guard CommandLine.arguments.count > 1,
      let o = try? JSONSerialization.jsonObject(with: Data(CommandLine.arguments[1].utf8)) as? [String: Any],
      let orden = o["orden"] as? String else { fallar("Falta la orden") }

func atributo(_ e: AXUIElement, _ n: String) -> AnyObject? {
    var v: AnyObject?
    return AXUIElementCopyAttributeValue(e, n as CFString, &v) == .success ? v : nil
}
func texto(_ e: AXUIElement, _ n: String) -> String { atributo(e, n) as? String ?? "" }
func esSecreto(_ e: AXUIElement) -> Bool { texto(e, kAXSubroleAttribute) == "AXSecureTextField" || texto(e, kAXRoleAttribute) == "AXSecureTextField" }
func marco(_ e: AXUIElement) -> CGRect? {
    guard let p = atributo(e, kAXPositionAttribute), let s = atributo(e, kAXSizeAttribute) else { return nil }
    var punto = CGPoint.zero, tam = CGSize.zero
    AXValueGetValue(p as! AXValue, .cgPoint, &punto); AXValueGetValue(s as! AXValue, .cgSize, &tam)
    return CGRect(origin: punto, size: tam)
}

func frente() -> NSRunningApplication {
    guard let a = NSWorkspace.shared.frontmostApplication else { fallar("No hay app al frente") }
    return a
}
func ventana(_ pid: pid_t) -> AXUIElement? {
    let a = AXUIElementCreateApplication(pid)
    return (atributo(a, kAXFocusedWindowAttribute) ?? atributo(a, kAXMainWindowAttribute)).map { $0 as! AXUIElement }
}
func foco(_ pid: pid_t) -> AXUIElement? { atributo(AXUIElementCreateApplication(pid), kAXFocusedUIElementAttribute).map { $0 as! AXUIElement } }

/// La app pedida tiene que estar al frente: así una ventana que se cruce no recibe nada.
func exigir() -> NSRunningApplication {
    guard AXIsProcessTrusted() else { fallar("Falta el permiso de Accesibilidad (Ajustes del Sistema › Privacidad y seguridad)") }
    let a = frente()
    guard let pedida = o["app"] as? String, a.bundleIdentifier == pedida else { fallar("La app al frente no es la permitida") }
    return a
}

func elementos(_ raiz: AXUIElement) -> [[String: Any]] {
    var salida: [[String: Any]] = [], cola: [(AXUIElement, Int)] = [(raiz, 0)]
    while !cola.isEmpty && salida.count < 250 {
        let (e, nivel) = cola.removeFirst()
        let rol = texto(e, kAXRoleAttribute)
        let nombre = [texto(e, kAXTitleAttribute), texto(e, kAXDescriptionAttribute), esSecreto(e) ? "" : (atributo(e, kAXValueAttribute) as? String ?? "")].first { !$0.isEmpty } ?? ""
        if let m = marco(e), !nombre.isEmpty || esSecreto(e) { salida.append(["rol": esSecreto(e) ? "AXSecureTextField" : rol, "nombre": String(nombre.prefix(120)), "x": Int(m.midX), "y": Int(m.midY)]) }
        if nivel < 12, let hijos = atributo(e, kAXChildrenAttribute) as? [AXUIElement] { cola += hijos.map { ($0, nivel + 1) } }
    }
    return salida
}

switch orden {
case "estado":
    salir(["accesibilidad": AXIsProcessTrusted(), "pantalla": CGPreflightScreenCaptureAccess()])
case "apps":
    salir(["apps": NSWorkspace.shared.runningApplications.filter { $0.activationPolicy == .regular }.compactMap { a -> [String: String]? in
        a.bundleIdentifier.map { ["id": $0, "nombre": a.localizedName ?? $0] }
    }])
case "frente":
    let a = frente(), v = ventana(a.processIdentifier)
    salir(["app": a.bundleIdentifier ?? "", "ventana": v.map { texto($0, kAXTitleAttribute) } ?? "",
           "focoSecreto": foco(a.processIdentifier).map(esSecreto) ?? false, "elementos": v.map(elementos) ?? []])
case "activar":
    guard let id = o["app"] as? String, let a = NSRunningApplication.runningApplications(withBundleIdentifier: id).first else { fallar("Esa app no está abierta") }
    a.activate()
    usleep(350_000)
    salir(["ok": true])
case "captura":
    let a = exigir()
    let lista = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
    guard let w = lista.first(where: { ($0[kCGWindowOwnerPID as String] as? pid_t) == a.processIdentifier && ($0[kCGWindowLayer as String] as? Int) == 0 }),
          let numero = w[kCGWindowNumber as String] as? Int else { fallar("No encontré la ventana") }
    let archivo = NSTemporaryDirectory() + "inherent-captura-\(UUID().uuidString).jpg"
    let p = Process()
    p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
    p.arguments = ["-x", "-o", "-t", "jpg", "-l", String(numero), archivo]
    try? p.run(); p.waitUntilExit()
    guard let d = FileManager.default.contents(atPath: archivo) else { fallar("Sin permiso de Grabación de pantalla") }
    try? FileManager.default.removeItem(atPath: archivo)
    salir(["jpg": d.base64EncodedString()])
case "clic":
    let a = exigir()
    guard let x = o["x"] as? Double, let y = o["y"] as? Double else { fallar("Faltan coordenadas") }
    let punto = CGPoint(x: x, y: y)
    guard let v = ventana(a.processIdentifier), let m = marco(v), m.contains(punto) else { fallar("El punto está fuera de la ventana de la app") }
    for tipo in [CGEventType.leftMouseDown, .leftMouseUp] { CGEvent(mouseEventSource: nil, mouseType: tipo, mouseCursorPosition: punto, mouseButton: .left)?.post(tap: .cghidEventTap) }
    salir(["ok": true])
case "escribir":
    let a = exigir()
    guard let t = o["texto"] as? String, t.count <= 2000 else { fallar("Texto no válido") }
    if let f = foco(a.processIdentifier), esSecreto(f) { fallar("Nunca se escriben contraseñas") }
    for c in t {
        var u = Array(String(c).utf16)
        for abajo in [true, false] {
            let e = CGEvent(keyboardEventSource: nil, virtualKey: 0, keyDown: abajo)
            e?.keyboardSetUnicodeString(stringLength: u.count, unicodeString: &u)
            e?.post(tap: .cghidEventTap)
        }
        usleep(4_000)
    }
    salir(["ok": true])
case "tecla":
    let a = exigir()
    if let f = foco(a.processIdentifier), esSecreto(f) { fallar("Nunca se actúa sobre campos de contraseña") }
    // Lista cerrada: sin atajos de sistema (cambiar de app, Spotlight, bloquear, pegar).
    let teclas: [String: (CGKeyCode, CGEventFlags)] = [
        "enter": (36, []), "tab": (48, []), "escape": (53, []), "borrar": (51, []), "espacio": (49, []),
        "arriba": (126, []), "abajo": (125, []), "izquierda": (123, []), "derecha": (124, []),
        "cmd+a": (0, .maskCommand), "cmd+c": (8, .maskCommand), "cmd+f": (3, .maskCommand), "cmd+s": (1, .maskCommand), "cmd+z": (6, .maskCommand),
    ]
    guard let (codigo, marcas) = teclas[(o["tecla"] as? String ?? "").lowercased()] else { fallar("Tecla no permitida") }
    for abajo in [true, false] {
        let e = CGEvent(keyboardEventSource: nil, virtualKey: codigo, keyDown: abajo)
        e?.flags = marcas
        e?.post(tap: .cghidEventTap)
    }
    salir(["ok": true])
default:
    fallar("Orden desconocida")
}
#else
exit(1)
#endif
