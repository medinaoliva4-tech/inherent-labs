import SwiftUI
import WebKit
import Observation
import Nucleo
import Diseno

/// Superficie web dentro de la app (paleta ⌘K con cmdk y avisos con Sonner; después lienzos y tableros).
/// Seguridad: la web viaja dentro del .app y se sirve por el esquema propio `inherent://` (sin red);
/// el puente acepta mensajes solo del marco principal, solo de ese esquema y solo de tipos conocidos.
@MainActor @Observable
public final class PuenteWeb: NSObject {
    public struct Zona: Identifiable, Equatable {
        public var id: String
        public var rect: CGRect
        public var radio: CGFloat
        /// La pinta el nativo con Liquid Glass debajo de la web (la paleta).
        public var vidrio: Bool
    }

    public private(set) var vista: WKWebView!
    public private(set) var listo = false
    /// Zonas interactivas que informa la web: fuera de ellas los clics pasan a la app.
    public private(set) var zonas: [Zona] = []
    weak var estado: EstadoApp?
    private var pendientes: [String] = []

    override init() {
        super.init()
        let cfg = WKWebViewConfiguration()
        cfg.setURLSchemeHandler(EsquemaInherent(), forURLScheme: "inherent")
        cfg.userContentController.add(Intermediario(self), name: "inherent")
        cfg.websiteDataStore = .nonPersistent()
        let w = WebPasante(frame: .zero, configuration: cfg)
        w.zonas = { [weak self] in MainActor.assumeIsolated { self?.zonas.map(\.rect) ?? [] } }
        Plataforma.transparente(w)
        vista = w
        w.load(URLRequest(url: URL(string: "inherent://app/index.html")!))
    }

    // MARK: Nativo → web

    func enviar(_ tipo: String, _ datos: [String: Any] = [:]) {
        var m = datos; m["tipo"] = tipo
        guard let json = try? JSONSerialization.data(withJSONObject: m), let s = String(data: json, encoding: .utf8) else { return }
        let js = "window.inherent && window.inherent.recibir(\(s))"
        if listo { vista.evaluateJavaScript(js) } else { pendientes.append(js) }
    }

    /// En el teléfono los avisos se dibujan nativos.
    @ObservationIgnored public var alAvisar: ((String, String) -> Void)?

    public func avisar(_ titulo: String, detalle: String? = nil, deshacer: String? = nil) {
        alAvisar?(titulo, detalle ?? "")
        enviar("aviso", ["titulo": titulo, "detalle": detalle ?? "", "deshacer": deshacer ?? ""])
    }

    public func paleta(abierta: Bool) {
        enviarContexto()
        enviar("paleta", ["abierta": abierta])
        if abierta { Plataforma.enfocar(vista) }
    }

    /// Lo que la paleta puede ofrecer: solo páginas que la persona puede ver (las mismas reglas que la barra).
    func enviarContexto() {
        enviar("acento", ["valor": Apariencia.shared.acento.rawValue])
        guard let e = estado else { return }
        var paginas: [[String: String]] = []
        for s in e.secciones { for p in s.paginas where Reglas.puedeVer(p, e.persona) {
            paginas.append(["id": p.id, "titulo": p.titulo, "grupo": s.titulo ?? "General", "icono": p.icono])
        } }
        paginas.append(["id": Pagina.ajustes.id, "titulo": "Ajustes", "grupo": "General", "icono": "ajustes"])
        let espacios = Reglas.espaciosVisibles(e.persona, org: e.org).map { ["id": $0.id, "titulo": $0.nombre] }
        let tareas = e.datos.tareas.map { ["id": $0.id.uuidString, "titulo": $0.titulo, "origen": $0.origen, "hecha": $0.hecha ? "1" : ""] }
        enviar("contexto", ["persona": e.persona.nombre, "espacio": e.espacio.nombre, "paginas": paginas, "espacios": espacios, "tareas": tareas])
    }

    // MARK: Web → nativo

    fileprivate func recibir(_ m: WKScriptMessage) {
        // Solo el marco principal y solo nuestro esquema: un iframe o una página ajena no habla con la app.
        guard let d = m.body as? [String: Any], let tipo = d["tipo"] as? String,
              ReglasPuente.acepta(tipo: tipo, marcoPrincipal: m.frameInfo.isMainFrame, esquemaOrigen: m.frameInfo.request.url?.scheme) else { return }
        switch tipo {
        case "listo":
            listo = true
            pendientes.forEach { vista.evaluateJavaScript($0) }; pendientes = []
            enviarContexto()
        case "zonas":
            let lista = (d["zonas"] as? [[String: Any]]) ?? []
            let nuevas = lista.compactMap { z -> Zona? in
                guard let id = z["id"] as? String, let x = z["x"] as? Double, let y = z["y"] as? Double, let w = z["w"] as? Double, let h = z["h"] as? Double else { return nil }
                return Zona(id: id, rect: CGRect(x: x, y: y, width: w, height: h), radio: (z["r"] as? Double).map { CGFloat($0) } ?? 16, vidrio: (z["vidrio"] as? Bool) ?? false)
            }
            if nuevas != zonas { zonas = nuevas }
        case "navegar":
            guard let id = d["id"] as? String, let e = estado else { return }
            let todas = e.secciones.flatMap(\.paginas) + [.ajustes, .chat]
            if let p = todas.first(where: { $0.id == id }) { e.paletaAbierta = false; e.ir(a: p) }
        case "cerrarPaleta":
            estado?.paletaAbierta = false
        case "accion":
            accion(d["nombre"] as? String ?? "", d["valor"] as? String)
        case "registro":
            print("web:", d["texto"] as? String ?? "")
        default: break
        }
    }

    private func accion(_ nombre: String, _ valor: String?) {
        guard let e = estado, ReglasPuente.acciones.contains(nombre) else { return }
        switch nombre {
        case "espacio":
            if let v = valor, let esp = e.org.espacios.first(where: { $0.id == v }) { e.paletaAbierta = false; e.entrar(a: esp); avisar("Workspace: \(esp.nombre)") }
        case "workspace":
            e.paletaAbierta = false; e.cambiar(workspace: valor == "chat" ? .chat : .lab)
        case "tarea":
            if let v = valor, let id = UUID(uuidString: v) { e.alternar(tarea: id); enviarContexto() }
        case "deshacer":
            if let v = valor, let id = UUID(uuidString: v), e.datos.tareas.first(where: { $0.id == id })?.hecha == true { e.alternar(tarea: id) }
        case "galeria":
            e.paletaAbierta = false; e.galeriaAbierta = true
        case "editar":
            e.paletaAbierta = false; withAnimation(Movimiento.rebote) { e.editando = true }
        default: break
        }
    }
}

/// Evita el ciclo de retención entre WKUserContentController y el puente.
private final class Intermediario: NSObject, WKScriptMessageHandler {
    weak var puente: PuenteWeb?
    init(_ p: PuenteWeb) { puente = p }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        MainActor.assumeIsolated { puente?.recibir(m) }
    }
}

/// Sirve `Recursos/web` del paquete bajo `inherent://app/…`. Nada sale a la red.
final class EsquemaInherent: NSObject, WKURLSchemeHandler {
    static var incluida: URL? { RecursosApp.paquete.url(forResource: "web", withExtension: nil, subdirectory: "Recursos") }
    static let almacen = AlmacenWeb.porDefecto()
    /// Rige la versión descargada y verificada si es más nueva que la incluida en la app; si no, la incluida.
    static var raiz: URL? {
        guard let inc = incluida else { return nil }
        if let d = almacen.vigente(), d.version > ActualizacionWeb.version(de: inc) { return d.url }
        return inc
    }
    static let tipos = ["html": "text/html", "js": "text/javascript", "css": "text/css", "svg": "image/svg+xml", "png": "image/png", "jpg": "image/jpeg", "ttf": "font/ttf", "woff2": "font/woff2", "json": "application/json"]

    func webView(_ w: WKWebView, start tarea: any WKURLSchemeTask) {
        guard let url = tarea.request.url, url.host == "app", let raiz = Self.raiz else { return tarea.didFailWithError(URLError(.badURL)) }
        let ruta = url.path.isEmpty || url.path == "/" ? "index.html" : String(url.path.dropFirst())
        guard ReglasPuente.rutaSegura(ruta) else { return tarea.didFailWithError(URLError(.noPermissionsToReadFile)) }
        // La fuente se comparte con el nativo (una sola copia de 42dot Sans en el paquete).
        let archivo = ruta == "fuentes/42dotSans.ttf" ? (RecursosDiseno.url("42dotSans", "ttf") ?? raiz) : raiz.appendingPathComponent(ruta).standardizedFileURL
        // No se sale de la carpeta web (salvo la fuente compartida).
        guard archivo.path.hasPrefix(raiz.standardizedFileURL.path) || archivo.pathExtension == "ttf", let datos = try? Data(contentsOf: archivo) else {
            return tarea.didFailWithError(URLError(.fileDoesNotExist))
        }
        let tipo = Self.tipos[archivo.pathExtension.lowercased()] ?? "application/octet-stream"
        tarea.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": tipo, "Content-Length": "\(datos.count)",
            "Content-Security-Policy": "default-src 'self' inherent:; style-src 'self' 'unsafe-inline' inherent:; font-src inherent:; img-src 'self' inherent: data:; connect-src 'none'",
        ])!)
        tarea.didReceive(datos)
        tarea.didFinish()
    }
    func webView(_ w: WKWebView, stop tarea: any WKURLSchemeTask) {}
}

/// La capa web ocupa la ventana, pero solo recibe clics dentro de sus zonas.
public struct CapaWeb: View {
    @Environment(EstadoApp.self) private var e
    public init() {}
    public var body: some View {
        ZStack(alignment: .topLeading) {
            if e.paletaAbierta {
                Color.black.opacity(0.32).ignoresSafeArea()
                    .onTapGesture { e.paletaAbierta = false; e.web.paleta(abierta: false) }
                    .transition(.opacity)
            }
            ForEach(e.web.zonas.filter(\.vidrio)) { z in
                Color.clear
                    .frame(width: z.rect.width, height: z.rect.height)
                    .vidrio(radio: z.radio, .menu)
                    .offset(x: z.rect.minX, y: z.rect.minY)
                    .allowsHitTesting(false)
                    .transition(.opacity.combined(with: .scale(scale: 0.98)))
            }
            VistaWeb(web: e.web.vista).ignoresSafeArea()
        }
        .animation(Movimiento.menu, value: e.paletaAbierta)
    }
}

/// Busca en segundo plano una versión nueva de la web. Rige desde el próximo arranque; nunca interrumpe la sesión.
public enum BuscadorWeb {
    private static let sesion: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 15; c.timeoutIntervalForResource = 60
        c.httpCookieStorage = nil; c.urlCredentialStorage = nil
        return URLSession(configuration: c)
    }()

    /// Se llama una vez al abrir la app, antes de cargar la web (retroceso si la versión nueva no abre) y luego busca.
    nonisolated(unsafe) private static var hecho = false
    public static func iniciar() {
        guard !hecho else { return }; hecho = true
        EsquemaInherent.almacen.alArrancar()
        // Las capturas de revisión y las pruebas no tocan la red.
        guard !CommandLine.arguments.contains(where: { $0 == "--captura" || $0 == "--escena" }),
              let base = URL(string: ActualizacionWeb.base), let clave = Data(base64Encoded: ActualizacionWeb.clavePublica),
              let incluida = EsquemaInherent.incluida else { return }
        let version = ActualizacionWeb.version(de: incluida)
        Task.detached(priority: .background) {
            let r = await EsquemaInherent.almacen.buscar(base: base, clave: clave, versionIncluida: version) { url in
                var q = URLRequest(url: url); q.cachePolicy = .reloadIgnoringLocalCacheData
                let (d, resp) = try await sesion.data(for: q)
                guard (resp as? HTTPURLResponse)?.statusCode == 200, resp.url?.host == base.host else { throw URLError(.badServerResponse) }
                return d
            }
            print("web remota:", r)
        }
    }
}
