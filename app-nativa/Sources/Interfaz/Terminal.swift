import SwiftUI
import Diseno

#if os(macOS)
import AppKit
import SwiftTerm

/// Terminal real (PTY con SwiftTerm, MIT) en la carpeta del proyecto. Es del usuario: no pasa por el agente.
/// El entorno se limpia de llaves y variables de proveedores.
struct VistaTerminal: NSViewRepresentable {
    let carpeta: String

    func makeNSView(context: Context) -> LocalProcessTerminalView {
        let t = LocalProcessTerminalView(frame: NSRect(x: 0, y: 0, width: 800, height: 240))
        t.nativeBackgroundColor = NSColor(red: 0x1C / 255, green: 0x1C / 255, blue: 0x1B / 255, alpha: 1)
        t.nativeForegroundColor = NSColor(red: 0xFA / 255, green: 0xF9 / 255, blue: 0xF5 / 255, alpha: 1)
        t.caretColor = NSColor(red: 0x0A / 255, green: 0x84 / 255, blue: 1, alpha: 1)
        t.font = NSFont.monospacedSystemFont(ofSize: 12.5, weight: .regular)
        var env = Terminal.getEnvironmentVariables(termName: "xterm-256color")
        let casa = NSHomeDirectory()
        env.append(contentsOf: ["HOME=\(casa)", "PATH=/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin", "LANG=es_MX.UTF-8"])
        env = env.filter { v in !["ANTHROPIC", "OPENAI", "LITELLM", "LLAVE_"].contains { v.hasPrefix($0) } }
        t.startProcess(executable: "/bin/zsh", args: ["-l"], environment: env, execName: "-zsh", currentDirectory: carpeta)
        DispatchQueue.main.async { t.window?.makeFirstResponder(t) }
        return t
    }

    func updateNSView(_ v: LocalProcessTerminalView, context: Context) {}

    static func dismantleNSView(_ v: LocalProcessTerminalView, coordinator: ()) { v.terminate() }
}
#endif

/// Panel inferior con la terminal del proyecto (⌘J).
struct PanelTerminal: View {
    @Environment(EstadoChat.self) private var c
    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Icono("documento", 14, Tono.texto3)
                Text("Terminal · \(c.proyecto?.nombre ?? "")").texto(.interfazFuerte, Tono.texto2)
                Text(c.proyecto?.ruta ?? "").texto(.pequeno, Tono.texto3).lineLimit(1).truncationMode(.head)
                Spacer()
                Button { withAnimation(Movimiento.suave) { c.terminalAbierta = false } } label: { Image(systemName: "xmark").font(.system(size: 11, weight: .semibold)).foregroundStyle(Tono.texto2) }
                    .buttonStyle(Presionable()).help("Cerrar terminal (⌘J)")
            }
            .padding(.horizontal, 14).frame(height: 34)
            #if os(macOS)
            if let p = c.proyecto { VistaTerminal(carpeta: p.ruta).id(p.ruta).padding(.horizontal, 8).padding(.bottom, 8) }
            #endif
        }
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Color(hex: 0x1C1C1B)))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Color.white.opacity(0.1)))
        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
    }
}
