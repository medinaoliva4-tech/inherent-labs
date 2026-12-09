import SwiftUI
import WebKit
import UserNotifications
import UniformTypeIdentifiers

// Lo único que depende de AppKit o UIKit dentro de la capa compartida.

#if os(macOS)
import AppKit

/// WKWebView transparente que deja pasar los clics fuera de las zonas que informa la web.
final class WebPasante: WKWebView {
    var zonas: () -> [CGRect] = { [] }
    override func hitTest(_ point: NSPoint) -> NSView? {
        let p = convert(point, from: superview)
        let y = isFlipped ? p.y : bounds.height - p.y
        guard zonas().contains(where: { $0.contains(CGPoint(x: p.x, y: y)) }) else { return nil }
        return super.hitTest(point)
    }
}

struct VistaWeb: NSViewRepresentable {
    let web: WKWebView
    func makeNSView(context: Context) -> WKWebView { web }
    func updateNSView(_ v: WKWebView, context: Context) {}
}

enum Plataforma {
    static func copiar(_ t: String) { NSPasteboard.general.clearContents(); NSPasteboard.general.setString(t, forType: .string) }
    static func transparente(_ w: WKWebView) {
        w.setValue(false, forKey: "drawsBackground")
        w.underPageBackgroundColor = .clear
    }
    static func enfocar(_ w: WKWebView) { w.window?.makeFirstResponder(w) }

    /// Hoja nativa con campo seguro: la llave nunca pasa por la capa web.
    @MainActor static func pedirSecreto(titulo: String, detalle: String, listo: @escaping (String?) -> Void) {
        let a = NSAlert()
        a.messageText = titulo
        a.informativeText = detalle
        a.addButton(withTitle: "Guardar en el Llavero")
        a.addButton(withTitle: "Cancelar")
        let campo = NSSecureTextField(frame: NSRect(x: 0, y: 0, width: 320, height: 24))
        campo.placeholderString = "Pega la llave aquí"
        a.accessoryView = campo
        a.window.initialFirstResponder = campo
        if let w = NSApp.keyWindow ?? NSApp.windows.first {
            a.beginSheetModal(for: w) { r in listo(r == .alertFirstButtonReturn ? campo.stringValue : nil) }
        } else {
            listo(a.runModal() == .alertFirstButtonReturn ? campo.stringValue : nil)
        }
    }

    @MainActor static func pedirTexto(titulo: String, detalle: String, listo: @escaping (String?) -> Void) {
        let a = NSAlert()
        a.messageText = titulo
        a.informativeText = detalle
        a.addButton(withTitle: "Crear")
        a.addButton(withTitle: "Cancelar")
        let campo = NSTextField(frame: NSRect(x: 0, y: 0, width: 320, height: 24))
        a.accessoryView = campo
        a.window.initialFirstResponder = campo
        if let w = NSApp.keyWindow ?? NSApp.windows.first {
            a.beginSheetModal(for: w) { r in listo(r == .alertFirstButtonReturn ? campo.stringValue : nil) }
        } else {
            listo(a.runModal() == .alertFirstButtonReturn ? campo.stringValue : nil)
        }
    }

    @MainActor static func elegirCarpeta(listo: @escaping (String?) -> Void) {
        let p = NSOpenPanel()
        p.canChooseDirectories = true
        p.canChooseFiles = false
        p.allowsMultipleSelection = false
        p.prompt = "Usar como proyecto"
        p.message = "Elige la carpeta del proyecto: el agente solo podrá leer y editar dentro de ella."
        p.begin { r in listo(r == .OK ? p.url?.path : nil) }
    }

    @MainActor static func elegirExportacion(listo: @escaping (String?) -> Void) {
        let p = NSOpenPanel()
        p.canChooseDirectories = true
        p.canChooseFiles = true
        p.allowsMultipleSelection = false
        p.allowedContentTypes = [.zip, .folder]
        p.prompt = "Importar"
        p.message = "Elige el .zip que exportaste de Notion como «Markdown & CSV» (o la carpeta ya descomprimida)."
        p.begin { r in listo(r == .OK ? p.url?.path : nil) }
    }

    @MainActor static func abrir(archivo: String) { NSWorkspace.shared.open(URL(fileURLWithPath: archivo)) }
    @MainActor static func abrir(enlace: URL) { NSWorkspace.shared.open(enlace) }
    @MainActor static func copiarYAbrirTerminal(_ comando: String) {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(comando, forType: .string)
        NSWorkspace.shared.openApplication(at: URL(fileURLWithPath: "/System/Applications/Utilities/Terminal.app"), configuration: .init())
    }
    /// Aviso del sistema (solo desde la app empaquetada).
    static func notificar(titulo: String, texto: String) {
        guard Bundle.main.bundleIdentifier != nil else { return }
        let centro = UNUserNotificationCenter.current()
        centro.requestAuthorization(options: [.alert, .sound]) { si, _ in
            guard si else { return }
            let c = UNMutableNotificationContent()
            c.title = titulo; c.body = texto
            centro.add(UNNotificationRequest(identifier: UUID().uuidString, content: c, trigger: nil))
        }
    }
    @MainActor static func guardar(texto: String, nombre: String) {
        let p = NSSavePanel()
        p.nameFieldStringValue = nombre
        p.begin { r in if r == .OK, let u = p.url { try? texto.write(to: u, atomically: true, encoding: .utf8) } }
    }
    /// Ícono SVG monocromo del paquete como plantilla (se tiñe con el color de la marca).
    @MainActor static func plantilla(svg url: URL?) -> Image? {
        guard let url, let i = NSImage(contentsOf: url) else { return nil }
        i.isTemplate = true
        return Image(nsImage: i)
    }
}

#else
import UIKit

final class WebPasante: WKWebView {
    var zonas: () -> [CGRect] = { [] }
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        guard zonas().contains(where: { $0.contains(point) }) else { return nil }
        return super.hitTest(point, with: event)
    }
}

struct VistaWeb: UIViewRepresentable {
    let web: WKWebView
    func makeUIView(context: Context) -> WKWebView { web }
    func updateUIView(_ v: WKWebView, context: Context) {}
}

enum Plataforma {
    static func copiar(_ t: String) { UIPasteboard.general.string = t }
    static func transparente(_ w: WKWebView) {
        w.isOpaque = false; w.backgroundColor = .clear; w.scrollView.backgroundColor = .clear
        w.scrollView.isScrollEnabled = false
    }
    static func enfocar(_ w: WKWebView) { w.becomeFirstResponder() }
    @MainActor static func pedirSecreto(titulo: String, detalle: String, listo: @escaping (String?) -> Void) { listo(nil) }
    @MainActor static func pedirTexto(titulo: String, detalle: String, listo: @escaping (String?) -> Void) { listo(nil) }
    @MainActor static func elegirCarpeta(listo: @escaping (String?) -> Void) { listo(nil) }
    @MainActor static func elegirExportacion(listo: @escaping (String?) -> Void) { listo(nil) }
    @MainActor static func abrir(archivo: String) {}
    @MainActor static func abrir(enlace: URL) { UIApplication.shared.open(enlace) }
    @MainActor static func copiarYAbrirTerminal(_ comando: String) {}
    /// Aviso local (el push remoto exige la cuenta de pago de Apple; los remotos llegan por ntfy).
    static func notificar(titulo: String, texto: String) {
        let centro = UNUserNotificationCenter.current()
        centro.requestAuthorization(options: [.alert, .sound, .badge]) { si, _ in
            guard si else { return }
            let c = UNMutableNotificationContent()
            c.title = titulo; c.body = texto
            centro.add(UNNotificationRequest(identifier: UUID().uuidString, content: c, trigger: nil))
        }
    }
    @MainActor static func guardar(texto: String, nombre: String) {}
    @MainActor static func plantilla(svg url: URL?) -> Image? { guard let url, let i = UIImage(contentsOfFile: url.path) else { return nil }; return Image(uiImage: i.withRenderingMode(.alwaysTemplate)) }
}
#endif
