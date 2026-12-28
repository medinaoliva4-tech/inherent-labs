import SwiftUI
import WebKit
import Nucleo
import Diseno

// Inherent labs en el teléfono (Figma S1–S8). Mismos datos, páginas y componentes que la Mac;
// cambia el cascarón: barra de vidrio arriba, menú a pantalla completa y ＋ flotante.
// Compila también en la Mac para poder revisarlo allí (`--captura x.png r1 --movil`).
// Chat y Biblioteca vienen del servidor propio: se actualizan sin reinstalar la app.

public struct CascaronMovil: View {
    @Environment(EstadoApp.self) private var e
    @State private var menu = false
    @State private var crear = false
    @State private var aviso: (String, String)?

    public init(menuAbierto: Bool = false) { _menu = State(initialValue: menuAbierto) }

    private var enChat: Bool { e.workspace == .chat }

    public var body: some View {
        ZStack(alignment: .bottomTrailing) {
            Tono.fondo.ignoresSafeArea()
            Fondo().ignoresSafeArea()
            VStack(spacing: 0) {
                if !enChat { barra }
                contenido
            }
            if !enChat && e.pagina != .biblioteca && e.pagina != .ajustes {
                BotonRedondo("mas", tam: 58, acento: true) { crear = true }
                    .padding(.trailing, 18).padding(.bottom, 12)
                    .confirmationDialog("Crear", isPresented: $crear) {
                        Button("Nueva tarea") { e.nuevaTarea() }
                        Button("Nuevo chat") { e.cambiar(workspace: .chat) }
                        if e.pagina == .overview { Button("Añadir widget") { e.galeriaAbierta = true } }
                    }
            }
            capas
        }
        .sheet(isPresented: Binding(get: { e.tareaAbierta != nil || e.eventoEditado != nil }, set: { if !$0 { e.cerrarFicha() } })) {
            Group {
                if let id = e.tareaAbierta { FichaTarea(id: id).id(id) } else if let id = e.eventoEditado { FichaEvento(id: id).id(id) }
            }
            .environment(e).environment(\.esTelefono, true)
            .presentationDetents([.large, .medium])
            .presentationBackground(Tono.superficie)
            .preferredColorScheme(.dark)
        }
        .environment(\.esTelefono, true)
        .environment(e.chat)
        .preferredColorScheme(.dark)
        .task { await e.cargar() }
        .onAppear { e.web.alAvisar = { t, d in mostrar(t, d) } }
    }

    private func mostrar(_ t: String, _ d: String) {
        withAnimation(Movimiento.suave) { aviso = (t, d) }
        Task { try? await Task.sleep(for: .seconds(3)); withAnimation(Movimiento.suave) { aviso = nil } }
    }

    private var barra: some View {
        HStack(spacing: 8) {
            BotonRedondo("barra-lateral", tam: 44) { withAnimation(Movimiento.menu) { menu = true } }
                .accessibilityLabel("Menú")
            Spacer(minLength: 0)
            RelojPropio()
            Spacer(minLength: 0)
            BotonRedondo("buscar", tam: 44) { e.paletaAbierta = true }.accessibilityLabel("Buscar")
            ZStack(alignment: .topTrailing) {
                BotonRedondo("campana", tam: 44) { withAnimation(Movimiento.menu) { e.menu = .notificaciones } }
                if e.datos.notificaciones > 0 { InsigniaConteo(e.datos.notificaciones, tam: 17).offset(x: 2, y: -2).allowsHitTesting(false) }
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 8)
    }

    @ViewBuilder private var contenido: some View {
        if enChat {
            VistaServidor(vista: "chat") { withAnimation(Movimiento.menu) { menu = true } }
        } else if e.pagina == .biblioteca {
            VistaServidor(vista: "biblioteca-os") { withAnimation(Movimiento.menu) { menu = true } }
        } else if e.pagina == .mensajes {
            PaginaMensajes().padding(.bottom, 84)
        } else if e.pagina == .ajustes {
            ScrollView { AjustesTelefono().padding(.horizontal, 16).padding(.bottom, 40) }
        } else {
            ScrollView {
                Group {
                    switch e.pagina {
                    case .overview: Overview()
                    case .tareas: PaginaTareas()
                    case .kanban: PaginaKanban()
                    case .proyectos: PaginaProyectos()
                    case .calendario: PaginaCalendario()
                    case .timeTracker: PaginaTiempo()
                    case .productos: PaginaProductos()
                    case .departamentos: PaginaDepartamentos()
                    case .mensajes: PaginaMensajes()
                    case .agentes: PaginaAgentes()
                    case .clientes: PaginaClientes()
                    case .finanzas: PaginaFinanzas()
                    case .ventas: PaginaVentas()
                    case .team: PaginaTeam()
                    case .overviewEmpresa, .reportes: PaginaDireccion()
                    case .app(let a): PaginaApp(app: a)
                    default: Marcador(pagina: e.pagina)
                    }
                }
                .padding(.horizontal, 16).padding(.bottom, 96)
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .id(e.pagina.id)
            .scrollDismissesKeyboard(.interactively)
        }
    }

    // MARK: Capas: menú, hojas, buscar, avisos

    @ViewBuilder private var capas: some View {
        if menu { MenuTelefono(cerrar: { withAnimation(Movimiento.menu) { menu = false } }).transition(.move(edge: .leading).combined(with: .opacity)) }
        if let m = e.menu {
            hoja({ e.menu = nil }) {
                switch m {
                case .workspace: MenuWorkspace()
                case .cuenta: ScrollView { MenuCuenta() }.scrollBounceBehavior(.basedOnSize).frame(maxHeight: 640)
                case .notificaciones: MenuNotificaciones()
                }
            }
        }
        if e.galeriaAbierta { hoja({ e.galeriaAbierta = false }) { GaleriaTelefono() } }
        if let f = e.departamentoEditado { hoja({ e.cerrarArriba() }) { EditorDepartamento(ficha: f).id(f.id) } }
        if let el = e.elementoAbierto, case .app(let a) = e.pagina { hoja({ e.cerrarArriba() }) { HojaElemento(app: a, elemento: el).id(el.id) } }
        if e.paletaAbierta { BuscarTelefono(cerrar: { e.paletaAbierta = false; menu = false }) }
        if let aviso {
            VStack(alignment: .leading, spacing: 2) {
                Text(aviso.0).texto(.filaFuerte)
                if !aviso.1.isEmpty { Text(aviso.1).texto(.detalle, Tono.texto2) }
            }
            .padding(14).frame(maxWidth: .infinity, alignment: .leading).vidrio(radio: 18, .menu)
            .padding(.horizontal, 16).padding(.top, 8)
            .frame(maxHeight: .infinity, alignment: .top)
            .transition(.move(edge: .top).combined(with: .opacity))
            .allowsHitTesting(false)
        }
    }

    private func hoja<C: View>(_ cerrar: @escaping () -> Void, @ViewBuilder _ c: () -> C) -> some View {
        ZStack {
            Color.black.opacity(0.45).ignoresSafeArea().onTapGesture { withAnimation(Movimiento.menu) { cerrar() } }
            c().padding(.horizontal, 12).padding(.vertical, 24)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .transition(.opacity)
    }
}

// MARK: - Menú a pantalla completa (S1)

private struct MenuTelefono: View {
    @Environment(EstadoApp.self) private var e
    let cerrar: () -> Void

    var body: some View {
        ZStack {
            Tono.fondo.ignoresSafeArea()
            Fondo().ignoresSafeArea()
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 10) {
                    BotonRedondo("barra-lateral", tam: 44, accion: cerrar).accessibilityLabel("Cerrar menú")
                    Marca()
                    if e.cuenta == .prueba { InsigniaPrueba() }
                    Spacer()
                    BotonRedondo("buscar", tam: 44) { cerrar(); e.paletaAbierta = true }.accessibilityLabel("Buscar")
                }
                Segmentado(opciones: ["Lab", "Chat"], elegido: Binding(get: { e.workspace == .lab ? 0 : 1 }, set: { v in e.cambiar(workspace: v == 0 ? .lab : .chat); cerrar() }))
                    .frame(maxWidth: .infinity, alignment: .leading)
                Button { cerrar(); e.menu = .cuenta } label: {
                    HStack(spacing: 10) {
                        Icono(e.espacio.icono, 18, Tono.texto2)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(e.espacio.nombre).texto(.filaFuerte)
                            Text("Workspace actual").texto(.pequeno, Tono.texto3)
                        }
                        Spacer()
                        Icono("chevron-abajo", 16, Tono.texto2)
                    }
                    .padding(.horizontal, 14).frame(height: 54)
                    .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color.white.opacity(0.06)))
                    .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(Color.white.opacity(0.1)))
                    .contentShape(Rectangle())
                }
                .buttonStyle(Presionable(escala: 0.98))

                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        ForEach(e.secciones) { s in
                            if let titulo = s.titulo {
                                SeccionPlegable(titulo, abierta: e.abierta(s)).padding(.top, 8)
                                if e.abierta(s).wrappedValue { filas(s.paginas) }
                            } else {
                                filas(s.paginas).padding(.top, 8)
                            }
                        }
                    }
                }
                .scrollIndicators(.never)

                Button { e.ir(a: .ajustes); cerrar() } label: {
                    HStack(spacing: 10) {
                        Text(e.persona.inicial).texto(tam: 13, peso: 600).frame(width: 34, height: 34).background(Circle().fill(Tono.azul))
                        VStack(alignment: .leading, spacing: 1) {
                            Text(e.persona.nombreCompleto).texto(.filaFuerte).lineLimit(1)
                            Text("Ajustes y cuenta").texto(.pequeno, Tono.texto3)
                        }
                        Spacer()
                        Icono("ajustes", 20, Tono.texto2)
                    }
                    .padding(.horizontal, 12).frame(height: 56).vidrio(radio: 18, .control).contentShape(Rectangle())
                }
                .buttonStyle(Presionable(escala: 0.98))
            }
            .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 8)
        }
    }

    private func filas(_ ps: [Pagina]) -> some View {
        VStack(spacing: 0) {
            ForEach(ps.filter { Reglas.puedeVer($0, e.persona) }) { p in
                FilaBarra(icono: p.icono, etiqueta: p.titulo, contador: e.contador(p), activa: e.pagina == p && e.workspace == .lab) { e.ir(a: p); cerrar() }
            }
        }
    }
}

// MARK: - Buscar (páginas y apps)

private struct BuscarTelefono: View {
    @Environment(EstadoApp.self) private var e
    let cerrar: () -> Void
    @State private var texto = ""
    @FocusState private var foco: Bool

    var body: some View {
        let paginas = e.secciones.flatMap(\.paginas).filter { Reglas.puedeVer($0, e.persona) && coincide($0.titulo) }
        let apps = CatalogoApps.productos.filter { Reglas.tieneApp($0.id, e.persona) && coincide($0.nombre) }
        ZStack {
            Tono.fondo.ignoresSafeArea()
            Fondo().ignoresSafeArea()
            VStack(spacing: 12) {
                HStack(spacing: 10) {
                    HStack(spacing: 10) {
                        Icono("buscar", 18, Tono.texto2)
                        TextField("Buscar cualquier cosa", text: $texto).textFieldStyle(.plain).texto(tam: 16, peso: 500).focused($foco).autocorrectionDisabled()
                    }
                    .padding(.horizontal, 14).frame(height: 46).vidrio(Capsule(), .control)
                    Button(action: cerrar) { Text("Cerrar").texto(.fila, Tono.azulTexto) }.buttonStyle(.plain)
                }
                ScrollView {
                    VStack(spacing: 0) {
                        ForEach(paginas) { p in FilaBarra(icono: p.icono, etiqueta: p.titulo, activa: false) { e.ir(a: p); cerrar() } }
                        ForEach(apps) { f in
                            Button { e.abrirApp(f.id); cerrar() } label: {
                                HStack(spacing: 12) {
                                    InsigniaApp(colores: f.id.colores, simbolo: f.id.simbolo, tam: 34)
                                    Text(f.nombre).texto(.fila)
                                    Spacer()
                                }
                                .frame(height: 48).padding(.horizontal, 8).contentShape(Rectangle())
                            }
                            .buttonStyle(Presionable(escala: 0.98))
                        }
                    }
                }
                .scrollDismissesKeyboard(.interactively)
            }
            .padding(.horizontal, 16).padding(.top, 8)
        }
        .onAppear { foco = true }
    }

    private func coincide(_ s: String) -> Bool { texto.isEmpty || s.localizedCaseInsensitiveContains(texto) }
}

// MARK: - Añadir widget

private struct GaleriaTelefono: View {
    @Environment(EstadoApp.self) private var e

    var body: some View {
        let gal = CatalogoWidgets.galeria(para: e.persona)
        HojaVidrio {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text("Añadir widget").texto(tam: 20, peso: 600)
                    Spacer()
                    Boton("Listo", estilo: .principal) { e.galeriaAbierta = false }.fixedSize()
                }
                ScrollView {
                    VStack(spacing: 4) {
                        ForEach(gal.conAcceso, id: \.0) { app, tipos in
                            ForEach(tipos) { t in
                                Button {
                                    e.agregar(widget: t.id, tamano: t.tamanos.contains(.mediano) ? .mediano : t.tamanos[0])
                                    e.galeriaAbierta = false
                                } label: {
                                    HStack(spacing: 12) {
                                        InsigniaApp(colores: app.colores, simbolo: app.simbolo, tam: 34)
                                        Text(t.nombre).texto(.fila)
                                        Spacer()
                                        Icono("mas", 16, Tono.azulTexto)
                                    }
                                    .frame(height: 48).contentShape(Rectangle())
                                }
                                .buttonStyle(Presionable(escala: 0.98))
                            }
                        }
                    }
                }
            }
            .padding(18).frame(maxHeight: 560)
        }
    }
}

// MARK: - Ajustes del teléfono (S7)

private struct AjustesTelefono: View {
    @Environment(EstadoApp.self) private var e
    @State private var direccion = ServidorTelefono.direccion

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Ajustes").texto(.pantalla).padding(.top, 8)
            Seccion("Cuenta") {
                Segmentado(opciones: ["Real", "Prueba"], elegido: Binding(get: { e.cuenta == .real ? 0 : 1 }, set: { e.cambiar(cuenta: $0 == 0 ? .real : .prueba) }))
                Text("Las tareas y widgets del teléfono se guardan en el teléfono. Todavía no se sincronizan con la Mac.")
                    .texto(.detalle, Tono.texto3).fixedSize(horizontal: false, vertical: true)
            }
            Seccion("Color") {
                HStack(spacing: 16) {
                    ForEach(Acento.allCases) { a in
                        Button { withAnimation(Movimiento.suave) { Apariencia.shared.acento = a } } label: {
                            Circle().fill(a.muestra).frame(width: 40, height: 40)
                                .overlay(Circle().strokeBorder(Color.white, lineWidth: Apariencia.shared.acento == a ? 3 : 0))
                        }
                        .buttonStyle(Presionable(escala: 0.9)).accessibilityLabel(a.nombre)
                    }
                }
            }
            Seccion("Tu servidor (Chat y Biblioteca)") {
                TextField("http://…", text: $direccion).textFieldStyle(.plain).texto(.detalle).autocorrectionDisabled()
                    .padding(.horizontal, 12).frame(height: 40)
                    .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.white.opacity(0.07)))
                    .onSubmit { ServidorTelefono.direccion = direccion }
                Boton("Conectar mi Claude", estilo: .principal) { ServidorTelefono.direccion = direccion; e.cambiar(workspace: .chat) }.fixedSize()
                Text("Se conecta por Tailscale. La sesión de Claude se inicia desde el Chat, en «Tu Claude».")
                    .texto(.detalle, Tono.texto3).fixedSize(horizontal: false, vertical: true)
            }
        }
    }
}

// MARK: - Superficies del servidor

@MainActor public enum ServidorTelefono {
    private static let clave = "servidor"
    public static var direccion: String {
        get { UserDefaults.standard.string(forKey: clave) ?? Bundle.main.object(forInfoDictionaryKey: "InherentServidor") as? String ?? "" }
        set {
            UserDefaults.standard.set(newValue.trimmingCharacters(in: .whitespacesAndNewlines), forKey: clave)
            webs = [:]
        }
    }
    static var webs: [String: WebServidor] = [:]
    static func web(_ vista: String) -> WebServidor {
        if let w = webs[vista] { return w }
        let w = WebServidor(vista: vista)
        webs[vista] = w
        return w
    }
}

/// Una página del servidor propio. Los enlaces de fuera (inicio de sesión) se abren en Safari;
/// `inherent-nativo://menu` es el único mensaje de la página hacia la app: abrir el menú.
@MainActor @Observable
final class WebServidor: NSObject, WKNavigationDelegate, WKUIDelegate {
    @ObservationIgnored let web: WKWebView
    @ObservationIgnored var alPedirMenu: (() -> Void)?
    @ObservationIgnored private let url: URL?
    var fallo = false

    init(vista: String) {
        web = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
        url = URL(string: ServidorTelefono.direccion + "/?nativo=1&vista=" + vista).flatMap { $0.host == nil ? nil : $0 }
        super.init()
        web.navigationDelegate = self
        web.uiDelegate = self
        Plataforma.transparente(web)
        cargar()
    }

    func cargar() {
        guard let url else { fallo = true; return }
        fallo = false
        web.load(URLRequest(url: url, timeoutInterval: 15))
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
        guard let u = action.request.url else { return decisionHandler(.cancel) }
        if u.scheme == "inherent-nativo" { alPedirMenu?(); return decisionHandler(.cancel) }
        // La app solo muestra su servidor; cualquier otra página sale al navegador.
        if u.host != url?.host, u.scheme == "https" || u.scheme == "http" {
            Plataforma.abrir(enlace: u)
            return decisionHandler(.cancel)
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = action.request.url, u.scheme == "https" { Plataforma.abrir(enlace: u) }
        return nil
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if (error as NSError).code != NSURLErrorCancelled { fallo = true }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { cargar() }
}

struct VistaServidor: View {
    let vista: String
    let abrirMenu: () -> Void

    var body: some View {
        let s = ServidorTelefono.web(vista)
        ZStack {
            VistaWeb(web: s.web).id(vista).opacity(s.fallo ? 0 : 1)
            if s.fallo {
                VStack(spacing: 12) {
                    Text("No llego a tu servidor").texto(tam: 20, peso: 600)
                    Text("Abre Tailscale en el teléfono, entra con tu cuenta y vuelve a intentar.")
                        .texto(.fila, Tono.texto2).multilineTextAlignment(.center)
                    Boton("Reintentar", estilo: .principal) { s.cargar() }.fixedSize()
                    Boton("Volver al menú") { abrirMenu() }.fixedSize()
                }
                .padding(32)
            }
        }
        .onAppear { s.alPedirMenu = abrirMenu }
    }
}
