import SwiftUI
import WebKit
import Nucleo

/// Superficie web incrustada en el contenido (el Chat y Ajustes). Mismas reglas que la paleta:
/// se sirve por `inherent://` desde el .app (sin red), solo el marco principal habla con la app y
/// solo con tipos de una lista cerrada (`ReglasMotor.tiposWeb`). Nunca recibe llaves.
@MainActor
public final class SuperficieWeb: NSObject {
    public let vista: WKWebView
    public private(set) var lista = false
    private var pendientes: [String] = []
    var alRecibir: ((String, [String: Any]) -> Void)?
    var alEstarLista: (() -> Void)?
    private let selector = SelectorArchivos()

    init(pagina: String) {
        let cfg = WKWebViewConfiguration()
        cfg.setURLSchemeHandler(EsquemaInherent(), forURLScheme: "inherent")
        cfg.websiteDataStore = .nonPersistent()
        vista = WKWebView(frame: .zero, configuration: cfg)
        super.init()
        vista.configuration.userContentController.add(IntermediarioSuperficie(self), name: "inherent")
        vista.uiDelegate = selector
        Plataforma.transparente(vista)
        vista.load(URLRequest(url: URL(string: "inherent://app/\(pagina)")!))
    }

    public func enviar(_ tipo: String, _ datos: [String: Any] = [:]) {
        var m = datos; m["tipo"] = tipo
        guard JSONSerialization.isValidJSONObject(m), let json = try? JSONSerialization.data(withJSONObject: m), let s = String(data: json, encoding: .utf8) else { return }
        let js = "window.inherent && window.inherent.recibir(\(s))"
        if lista { vista.evaluateJavaScript(js) } else { pendientes.append(js) }
    }

    fileprivate func recibir(_ m: WKScriptMessage) {
        guard let d = m.body as? [String: Any], let tipo = d["tipo"] as? String,
              m.frameInfo.isMainFrame, m.frameInfo.request.url?.scheme == ReglasPuente.esquema, ReglasMotor.tiposWeb.contains(tipo) else { return }
        if tipo == "listo" {
            lista = true
            EsquemaInherent.almacen.confirmar()
            pendientes.forEach { vista.evaluateJavaScript($0) }; pendientes = []
            alEstarLista?()
            return
        }
        if tipo == "registro" { print("chat web:", d["texto"] as? String ?? ""); return }
        alRecibir?(tipo, d)
    }
}

private final class IntermediarioSuperficie: NSObject, WKScriptMessageHandler {
    weak var s: SuperficieWeb?
    init(_ s: SuperficieWeb) { self.s = s }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        MainActor.assumeIsolated { s?.recibir(m) }
    }
}

struct VistaSuperficie: View {
    let s: SuperficieWeb
    var body: some View { VistaWeb(web: s.vista) }
}

/// `<input type="file">` no abre nada en un WKWebView sin este delegado.
private final class SelectorArchivos: NSObject, WKUIDelegate {
    #if os(macOS)
    func webView(_ webView: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = p.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.begin { r in completionHandler(r == .OK ? panel.urls : nil) }
    }
    #endif
}
