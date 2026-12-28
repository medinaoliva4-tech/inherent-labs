import SwiftUI
import Nucleo
import Diseno

/// Ventana principal: fondo esmerilado con luces, contenido sólido y navegación de vidrio encima.
public struct Cascaron: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.accessibilityReduceMotion) private var reducirMovimiento
    /// Arrastre del dock: sigue al puntero 1:1 y al soltar se imanta abajo o a la derecha con un resorte.
    @State private var arrastreDock: CGSize = .zero
    public init() {}

    public var body: some View {
        ZStack(alignment: .topLeading) {
            Fondo()
            contenido
            // Navegación (vidrio) sobre el contenido. Cada pieza lleva su vidrio como capa de fondo
            // (sin GlassEffectContainer: el contenedor compone el vidrio por encima del contenido de la barra).
            Group {
                ZStack(alignment: .topLeading) {
                    if e.barraVisible {
                        BarraLateral().padding(12).transition(.move(edge: .leading).combined(with: .opacity))
                    } else {
                        HStack(spacing: 8) {
                            BotonRedondo("barra-lateral") { withAnimation(Movimiento.suave) { e.barraVisible = true } }
                            AtrasAdelante()
                            if e.cuenta == .prueba { InsigniaPrueba() }
                        }
                        .padding(.leading, 24).padding(.top, 18)
                    }
                    // En el Chat Interface (R3) no hay reloj ni dock: el espacio es de la conversación.
                    if !pantallaFija {
                        BarraSuperior().padding(.top, 18).padding(.trailing, 24).frame(maxWidth: .infinity, alignment: .trailing)
                        GeometryReader { g in
                            let dock = BarraInferior().offset(arrastreDock).simultaneousGesture(arrastrarDock(g.size))
                            if e.dock.posicion == .derecha {
                                dock.padding(.trailing, e.dock.visible ? 18 : 6)
                                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing).padding(.top, 60)
                            } else {
                                dock.padding(.bottom, e.dock.visible ? 32 : 8)
                                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
                                    // Centro en x 829,5 a 1440 de ancho, como en Figma (441:18186).
                                    .padding(.leading, margen - 12).padding(.trailing, 12)
                            }
                        }
                    }
                }
            }
            menus
            if e.galeriaAbierta {
                Color.black.opacity(0.35).ignoresSafeArea().onTapGesture { withAnimation(Movimiento.menu) { e.galeriaAbierta = false } }.transition(.opacity)
                GaleriaWidgets().padding(.leading, margen + 26).padding(.top, 96).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading).transition(Transicion.desde(.top, escala: 0.97))
            }
            // Hojas: clic fuera o Esc las cierran (mismo orden que `cerrarArriba`).
            if let f = e.departamentoEditado {
                Color.black.opacity(0.35).ignoresSafeArea().onTapGesture { e.cerrarArriba() }.transition(.opacity)
                EditorDepartamento(ficha: f).id(f.id).frame(maxWidth: .infinity, maxHeight: .infinity).padding(.leading, margen - 12).transition(Transicion.desde(.center, escala: 0.96))
            }
            if let el = e.elementoAbierto, case .app(let a) = e.pagina {
                Color.black.opacity(0.35).ignoresSafeArea().onTapGesture { e.cerrarArriba() }.transition(.opacity)
                HojaElemento(app: a, elemento: el).id(el.id).frame(maxWidth: .infinity, maxHeight: .infinity).padding(.leading, margen - 12).transition(Transicion.desde(.center, escala: 0.96))
            }
            // Ficha de tarea o evento: panel a la derecha sin tapar la página (como el inspector de Linear).
            if e.tareaAbierta != nil || e.eventoEditado != nil {
                Group {
                    if let id = e.tareaAbierta { FichaTarea(id: id).id(id) } else if let id = e.eventoEditado { FichaEvento(id: id).id(id) }
                }
                .frame(width: 380)
                .background(RoundedRectangle(cornerRadius: 24, style: .continuous).fill(Tono.superficie.opacity(0.97)))
                .overlay(RoundedRectangle(cornerRadius: 24, style: .continuous).strokeBorder(Color.white.opacity(0.12)))
                .shadow(color: .black.opacity(0.5), radius: 30, y: 16)
                .padding(12).padding(.top, 52)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .trailing)
                .transition(reducirMovimiento ? .opacity : .move(edge: .trailing).combined(with: .opacity))
            }
            CapaWeb()
        }
        .frame(minWidth: 1000, minHeight: 560)
        .ignoresSafeArea()
        .background(TeclasAtajo())
        .preferredColorScheme(.dark)
        .environment(e.chat)
        .task { await e.cargar() }
        .task { e.chat.arrancar() }
        .onChange(of: e.lugar, initial: true) { e.anotarLugar() }
        .onChange(of: reducirMovimiento, initial: true) { _, v in Movimiento.reducir = v }
    }

    /// Chat y Ajustes ocupan la pantalla sin desplazamiento propio (la web maneja su scroll).
    private var pantallaFija: Bool { e.workspace == .chat || e.pagina == .ajustes || e.pagina == .biblioteca }

    private var margen: CGFloat { e.barraVisible ? Espacio.contenidoX : 24 }
    /// Agarrar el dock y soltarlo abajo o a la derecha. Durante el arrastre sigue al puntero (sin resorte);
    /// al soltar se proyecta el impulso (apple-design §6) y se imanta al borde más cercano con un resorte.
    private func arrastrarDock(_ tam: CGSize) -> some Gesture {
        DragGesture(minimumDistance: 10, coordinateSpace: .global)
            .onChanged { v in arrastreDock = v.translation }
            .onEnded { v in
                let fin = v.predictedEndLocation
                let destino: AjustesDock.Posicion = PosicionDock.decidir(x: fin.x, y: fin.y, ancho: tam.width, alto: tam.height, actual: e.dock.posicion)
                withAnimation(Movimiento.reducir ? Movimiento.rapido : .spring(duration: 0.45, bounce: 0.2)) {
                    arrastreDock = .zero
                    if destino != e.dock.posicion { e.dock.posicion = destino }
                }
                e.guardar()
            }
    }

    /// Lo que ocupa el dock: abajo deja aire al final; a la derecha, un margen lateral.
    private var aireAbajo: CGFloat { 130 }
    private var aireDerecha: CGFloat { e.dock.visible && e.dock.posicion == .derecha ? 96 : 24 }

    @ViewBuilder private var contenido: some View {
        if e.workspace == .chat {
            VistaChat().padding(.leading, margen - 12).transition(.opacity)
        } else if e.pagina == .ajustes {
            VistaSuperficie(s: e.chat.ajustes).padding(.leading, margen - 12).transition(.opacity)
        } else if e.pagina == .mensajes {
            PaginaMensajes().padding(.leading, margen + 4).padding(.top, 48).padding(.bottom, e.dock.visible && e.dock.posicion != .derecha ? 96 : 12).padding(.trailing, e.dock.visible && e.dock.posicion == .derecha ? 84 : 0).transition(.opacity)
        } else if e.pagina == .biblioteca {
            VistaSuperficie(s: e.chat.biblioteca).padding(.leading, margen - 12).padding(.top, e.barraVisible ? 0 : 44).transition(.opacity)
        } else {
            desplazable
        }
    }

    /// Cada página trae su propio desplazamiento y abre arriba. Sin `.scrollPosition`: ese modificador
    /// también alcanza a los desplazamientos anidados (filtros de Productos) y la página bajaba sola.
    private var desplazable: some View {
        ScrollViewReader { sv in
        ScrollView(.vertical) {
            Group {
                switch (e.workspace, e.pagina) {
                case (.chat, _): Marcador(pagina: .chat)
                case (_, .overview): Overview()
                case (_, .tareas): PaginaTareas()
                case (_, .kanban): PaginaKanban()
                case (_, .proyectos): PaginaProyectos()
                case (_, .calendario): PaginaCalendario()
                case (_, .timeTracker): PaginaTiempo()
                case (_, .productos): PaginaProductos()
                case (_, .departamentos): PaginaDepartamentos()
                case (_, .mensajes): PaginaMensajes()
                case (_, .agentes): PaginaAgentes()
                case (_, .clientes): PaginaClientes()
                case (_, .finanzas): PaginaFinanzas()
                case (_, .ventas): PaginaVentas()
                case (_, .team): PaginaTeam()
                case (_, .overviewEmpresa), (_, .reportes): PaginaDireccion()
                case (_, .app(let a)): PaginaApp(app: a)
                default: Marcador(pagina: e.pagina)
                }
            }
            .padding(.leading, margen).padding(.trailing, aireDerecha).padding(.bottom, aireAbajo)
            .id(e.workspace == .chat ? "chat" : e.pagina.id)
            .transition(reducirMovimiento ? .opacity : .opacity.combined(with: .offset(y: 8)))
            // Clic en el fondo (fuera de un widget) termina el modo edición, como en iPhone.
            .background { if e.editando { Color.black.opacity(0.001).onTapGesture { e.cerrarArriba() } } }
            .background(alignment: .top) { Color.clear.frame(height: 1).id("arriba") }
        }
        .scrollIndicators(.automatic)
        .onChange(of: e.pagina) { sv.scrollTo("arriba", anchor: .top) }
        .overlay(alignment: .topLeading) { migas }
        }
    }

    private var migas: some View {
        let p = e.workspace == .chat ? Pagina.chat : e.pagina
        var titulo = p.titulo
        if case .app(let a) = p { titulo = CatalogoApps.ficha(a).nombre + (e.editandoApp ? "  ›  Editar" : "") }
        return Text(p == .chat ? "Chat Interface" : "\(p.zona)  ›  \(titulo)").texto(.interfaz, Tono.texto3)
            .padding(.leading, margen).padding(.top, 28).allowsHitTesting(false)
    }

    @ViewBuilder private var menus: some View {
        if let m = e.menu {
            Color.black.opacity(0.001).ignoresSafeArea().onTapGesture { withAnimation(Movimiento.menu) { e.menu = nil } }
            switch m {
            case .workspace:
                MenuWorkspace().padding(.leading, 253).padding(.top, 60)
                    .transition(Transicion.desde(.topLeading))
            case .cuenta:
                MenuCuenta()
                    .frame(maxHeight: .infinity, alignment: .bottom).padding(.leading, 25).padding(.bottom, 90).padding(.top, 12)
                    .transition(Transicion.desde(.bottomLeading))
            case .notificaciones:
                MenuNotificaciones().frame(maxWidth: .infinity, alignment: .trailing).padding(.trailing, 24).padding(.top, 64)
                    .transition(Transicion.desde(.topTrailing))
            }
        }
    }
}

/// Atajos de teclado: ⌘K buscar, ⌘1 Lab, ⌘2 Chat, ⌘E editar, Esc cerrar.
private struct TeclasAtajo: View {
    @Environment(EstadoApp.self) private var e
    var body: some View {
        ZStack {
            Button("") { e.alternarPaleta() }.keyboardShortcut("k", modifiers: .command)
            Button("") { e.cambiar(workspace: .lab) }.keyboardShortcut("1", modifiers: .command)
            Button("") { e.cambiar(workspace: .chat) }.keyboardShortcut("2", modifiers: .command)
            Button("") { withAnimation(Movimiento.rebote) { e.editando.toggle() } }.keyboardShortcut("e", modifiers: .command)
            Button("") { e.ir(a: .ajustes) }.keyboardShortcut(",", modifiers: .command)
            Button("") { e.chat.nuevoChat() }.keyboardShortcut("n", modifiers: .command)
            Button("") { withAnimation(Movimiento.suave) { e.chat.terminalAbierta.toggle() } }.keyboardShortcut("j", modifiers: .command)
            Button("") { e.alternarDock() }.keyboardShortcut("d", modifiers: .command)
            Button("") { e.cerrarArriba() }.keyboardShortcut(.escape, modifiers: [])
            Button("") { e.atras() }.keyboardShortcut("[", modifiers: .command)
            Button("") { e.adelante() }.keyboardShortcut("]", modifiers: .command)
        }
        .opacity(0).allowsHitTesting(false).accessibilityHidden(true)
    }
}

/// Chat Interface (R3): superficie web de la conversación y, abajo, la terminal del proyecto.
struct VistaChat: View {
    @Environment(EstadoChat.self) private var c
    var body: some View {
        VStack(spacing: 10) {
            VistaSuperficie(s: c.chat).frame(maxWidth: .infinity, maxHeight: .infinity)
            if c.terminalAbierta && c.proyecto != nil {
                PanelTerminal().frame(height: 270).padding(.trailing, 16).padding(.leading, 12).padding(.bottom, 14)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
    }
}

/// Página que aún no existe: dice qué es, de dónde sale en Figma y en qué fase se construye.
struct Marcador: View {
    let pagina: Pagina
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    var body: some View {
        let (ref, fase) = Self.referencia(pagina)
        VStack(alignment: .leading, spacing: 0) {
            Text(pagina.titulo).texto(.pantalla).padding(.top, telefono ? 8 : 98)
            TarjetaWidget(brillo: .topLeading, intensidad: 0.22) {
                VStack(alignment: .leading, spacing: 12) {
                    HStack(spacing: 10) { Icono(pagina.icono, 22, Tono.azulTexto); Text("Por construir").texto(.seccion, Tono.azulTexto) }
                    Text("Esta página ya tiene su lugar en la navegación y sus permisos.").texto(tam: 18, peso: 600)
                    Text("Diseño de referencia: \(ref). Se construye en \(fase), sobre los mismos componentes y la superficie web cuando convenga.")
                        .texto(.fila, Tono.texto2).fixedSize(horizontal: false, vertical: true)
                    HStack(spacing: 8) {
                        Boton("Volver al Overview", estilo: .principal) { e.ir(a: .overview) }
                        if !telefono { Boton("Buscar con ⌘K") { e.alternarPaleta() } }
                    }
                    .padding(.top, 6)
                }
                .padding(24)
            }
            .frame(maxWidth: 720, minHeight: 230).padding(.top, 28)
        }
    }

    static func referencia(_ p: Pagina) -> (String, String) {
        switch p {
        case .tareas: ("D1 Tareas", "la fase 2 (Mi trabajo)")
        case .calendario: ("K1 Calendario", "la fase 2 (Mi trabajo)")
        case .archivos: ("K2 Archivos", "la fase 2 (Mi trabajo)")
        case .kanban: ("D3 Kanban", "la fase 2 (Mi trabajo)")
        case .proyectos, .proyectosEmpresa: ("D2 Proyectos", "la fase 2 (Mi trabajo)")
        case .timeTracker: ("D4 Time tracker", "la fase 2 (Mi trabajo)")
        case .mensajes: ("R8 Mensajes y A10 llamadas", "la fase 3 (Mensajes y Chat)")
        case .chat: ("R3 Chat Interface", "la fase 3 (Mensajes y Chat)")
        case .agentes: ("R17 Agentes", "la fase 3 (Mensajes y Chat)")
        case .productos: ("R4 Productos", "la fase 5 (Productos y apps)")
        case .app(let a): ("A1–A10 · \(a.nombre)", "la fase 5 (Productos y apps)")
        case .departamento(let d, _): ("Workspace \(d.nombre) (laptop-dept)", "la fase 4 (Workspaces por departamento)")
        case .ajustes: ("R6 Notificaciones y R7 Conexiones", "la fase 2")
        case .departamentos: ("R9 Departamentos", "la fase 4")
        case .team: ("T1 Team", "la fase 4")
        default: ("Empresa (H2, H3, J1, J2, F1)", "la fase 4")
        }
    }
}

/// Recursos de la interfaz (imágenes de ejemplo de `diseno/imagenes`, superficie web).
enum RecursosApp {
    static let paquete: Bundle = RecursosDiseno.paquete("Interfaz") ?? .module
    static func imagen(_ nombre: String?) -> URL? {
        guard let nombre else { return nil }
        return RecursosApp.paquete.url(forResource: nombre, withExtension: "jpg", subdirectory: "Recursos/imagenes")
    }
}
