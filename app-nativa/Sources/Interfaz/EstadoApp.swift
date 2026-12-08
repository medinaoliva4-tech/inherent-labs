import SwiftUI
import Observation
import Nucleo
import Diseno

/// Estado único de la app. Las vistas lo leen con `@Environment(EstadoApp.self)`.
@MainActor @Observable
public final class EstadoApp {
    // Sesión
    public private(set) var persona: Persona
    public var personasDePrueba: [Persona]
    public private(set) var espacio: EspacioDeTrabajo
    public var workspace: Workspace = .lab
    public var pagina: Pagina = .overview
    public private(set) var datos: DatosOverview

    // Barra lateral
    public var plegadas: Set<String> = []
    public var barraVisible = true
    /// En Mac, los botones de la ventana aparecen al pasar el cursor por la esquina y el logo se aparta.
    public var controlesVentana = false

    // Overview
    public var widgets: [WidgetColocado]
    public var editando = false
    public var arrastrando: UUID?

    // Ronda 1: departamentos, dock, apps
    public var org: Organizacion
    public var dock = AjustesDock()
    public var elementos: [String: [ElementoApp]] = [:]
    public var ajustesApps: [String: AjustesApp] = [:]
    /// Productos asignados por el CEO a cada persona (id → apps). Vacío en la cuenta real.
    public var asignaciones: [String: [AppID]] = [:]
    /// En la página de una app: false = «Abrir» (su lista), true = «Editar» (ajustes y chat).
    public var editandoApp = false
    public var departamentoEditado: FichaDepartamento?
    public var elementoAbierto: ElementoApp?
    /// Documentos reales de las carpetas del proyecto (widget Archivos, cuenta real).
    public var documentos: [ResumenDocumento] = []

    // Capas flotantes
    public var menu: MenuAbierto?
    public var galeriaAbierta = false
    public var paletaAbierta = false
    public private(set) var historial = Historial()
    public let web = PuenteWeb()
    /// Chat Interface: motor local, proyectos, conversaciones y llaves.
    public let chat: EstadoChat

    // Time tracker (reloj de la esquina)
    public var tiempo = TimeTracker()
    public var tiempoBase: Double

    /// Cuenta abierta. Cambiar de cuenta crea un estado nuevo (lo hace la app), así nada se mezcla.
    public let cuenta: Cuenta
    @ObservationIgnored public var alCambiarCuenta: ((Cuenta) -> Void)?

    private let fuente: FuenteDeDatos
    private let almacen: Almacen?

    public enum MenuAbierto: Equatable { case workspace, cuenta, notificaciones }

    public init(cuenta: Cuenta = .prueba, almacen: Almacen? = nil, chat: EstadoChat? = nil) {
        let persona = cuenta.persona
        self.cuenta = cuenta
        self.chat = chat ?? EstadoChat(archivo: nil, cuenta: cuenta)
        self.fuente = cuenta == .real ? DatosVacios() : DatosDeEjemplo(persona: persona.id)
        self.almacen = almacen
        self.persona = persona
        self.personasDePrueba = cuenta.personasDePrueba
        let e = Navegacion.espacioInicial(persona)
        self.espacio = e
        let d = cuenta.overview(para: persona)
        self.datos = d
        self.tiempoBase = d.tiempoSegundos
        self.widgets = CatalogoWidgets.inicial(para: persona)
        self.org = Organizacion.inicial(conEjemplo: cuenta == .prueba)
        if cuenta == .prueba { asignaciones = Dictionary(uniqueKeysWithValues: cuenta.personasDePrueba.map { ($0.id, $0.apps) }) }
        aplicarPlegadoInicial()
        if let guardado = try? almacen?.cargar() {
            if cuenta == .real || !guardado.tareas.isEmpty { datos.tareas = guardado.tareas }
            if let w = guardado.widgets { widgets = CatalogoWidgets.depurar(w, para: persona) }
            tiempo = guardado.tiempo
            if let id = guardado.espacio, let esp = EspacioDeTrabajo.todos.first(where: { $0.id == id }), Reglas.puedeEntrar(esp, persona) { espacio = esp; aplicarPlegadoInicial() }
            if let p = guardado.plegadas { plegadas = Set(p) }
            if let d = guardado.dock { dock = d }
            if let o = guardado.organizacion { org = o }
            if let el = guardado.elementos { elementos = el }
            if let a = guardado.ajustesApps { ajustesApps = a }
            if let a = guardado.asignaciones { asignaciones = a }
            if case .departamento(let d) = espacio { if org.activo(d) { espacio = .departamento(org.vigente(d)) } else { espacio = Navegacion.espacioInicial(persona) } }
        }
        if cuenta == .real { datos.contarTareas() }
        web.estado = self
        self.chat.app = self
    }

    /// Recarga desde la fuente (servidor o ejemplo).
    public func cargar() async {
        if cuenta == .prueba, let s = try? await fuente.sesion() { personasDePrueba = cuenta.personasDePrueba.isEmpty ? s.personasDePrueba : cuenta.personasDePrueba }
        if let d = try? await fuente.overview(para: persona, en: espacio) {
            let tareas = datos.tareas
            datos = d
            if almacen != nil { datos.tareas = tareas }
            if cuenta == .real { datos.contarTareas() }
        }
    }

    public func cambiar(cuenta c: Cuenta) {
        menu = nil
        guard c != cuenta else { return }
        VozViva.shared.colgar()
        guardar()
        alCambiarCuenta?(c)
    }

    /// Abre Ajustes en una sección de la superficie web («modelos», «cuenta»…).
    public func irAjustes(_ seccion: String) {
        chat.ajustes.enviar("contexto", ["vista": "ajustes", "seccion": seccion, "cuenta": cuenta.rawValue])
        ir(a: .ajustes)
    }

    public func nuevaTarea() {
        Plataforma.pedirTexto(titulo: "Nueva tarea", detalle: "¿Qué hay que hacer?") { [weak self] t in
            guard let self, let t = t?.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty else { return }
            withAnimation(Movimiento.rebote) {
                self.datos.tareas.insert(Tarea(titulo: t, origen: "Creada por ti", responsable: self.persona.nombre), at: 0)
                if self.cuenta == .real { self.datos.contarTareas() } else { self.datos.tareasTotal += 1 }
            }
            self.guardar()
        }
    }

    // MARK: Time tracker (cuenta real)

    public func alternarReloj(ahora: Date = Date()) {
        if tiempo.corriendo { tiempo.pausar(ahora: ahora) }
        else if tiempo.actual != nil { tiempo.seguir(ahora: ahora) }
        else { tiempo.iniciar(datos.tareas.first { !$0.hecha }?.titulo ?? "Trabajo", ahora: ahora) }
        guardar()
    }

    // MARK: Navegación

    public var secciones: [SeccionBarra] { Navegacion.secciones(persona, en: espacio, org: org) }

    public func ir(a p: Pagina) {
        guard Reglas.puedeVer(p, persona) else { return }
        // La Biblioteca del OS: los mismos archivos que la del Chat, con su propio formato. Se refresca al entrar.
        if p == .biblioteca {
            chat.focoBiblioteca = ""
            chat.biblioteca.enviar("ir", ["pagina": "biblioteca"])
        }
        withAnimation(Movimiento.rapido) {
            menu = nil
            editandoApp = false
            if p == .chat { workspace = .chat } else { workspace = .lab }
            pagina = p
        }
    }

    // MARK: Atrás y adelante

    /// Dónde está la persona ahora. La ventana lo observa y lo anota en el historial.
    public var lugar: Lugar {
        if workspace == .chat {
            return Lugar(chat: true, vista: chat.pagina, foco: chat.foco, sesion: chat.pagina == "chat" ? chat.sesionActual : nil)
        }
        return Lugar(chat: false, pagina: pagina, foco: pagina == .biblioteca ? chat.focoBiblioteca : "")
    }

    public func anotarLugar() { historial.registrar(lugar) }
    public func atras() { if let l = historial.atras() { volver(a: l) } }
    public func adelante() { if let l = historial.adelante() { volver(a: l) } }

    private func volver(a l: Lugar) {
        withAnimation(Movimiento.rapido) {
            menu = nil
            editandoApp = false
            if l.chat {
                workspace = .chat
            } else {
                workspace = .lab
                if Reglas.puedeVer(l.pagina, persona) { pagina = l.pagina }
            }
        }
        if l.chat {
            chat.pagina = l.vista; chat.foco = l.foco
            chat.chat.enviar("ir", ["pagina": l.vista, l.vista == "proyecto" ? "cliente" : "doc": l.foco])
            if l.vista == "chat", l.sesion != chat.sesionActual { chat.sesionActual = l.sesion; chat.mandarAbrir() }
        } else if l.pagina == .biblioteca {
            chat.focoBiblioteca = l.foco
            chat.biblioteca.enviar("ir", ["pagina": "biblioteca", "doc": l.foco])
        }
    }

    public func enviarPerfil() {
        // Personas de los departamentos de esta cuenta (la cuenta real viene sin ejemplos).
        var vistos = Set<String>()
        let equipo = org.departamentos.flatMap { d in d.jerarquia.operadores.map { ["nombre": $0, "rol": "Operador"] } }.filter { vistos.insert($0["nombre"]!).inserted }
        let d: [String: Any] = ["rol": persona.rol.rawValue, "nombre": persona.nombre, "equipo": equipo]
        chat.ajustes.enviar("perfil", d); chat.chat.enviar("perfil", d); chat.biblioteca.enviar("perfil", d)
    }

    public func cambiar(workspace w: Workspace) {
        withAnimation(Movimiento.suave) { workspace = w; menu = nil; if w == .lab, pagina == .chat { pagina = .overview } }
    }

    public func entrar(a e: EspacioDeTrabajo) {
        guard Reglas.puedeEntrar(e, persona, org: org) else { return }
        withAnimation(Movimiento.suave) {
            espacio = e
            menu = nil
            aplicarPlegadoInicial()
            defer { guardar() }
            if !Reglas.puedeVer(pagina, persona) || { if case .departamento = pagina { return true }; return false }() { pagina = .overview }
        }
    }

    /// Modo de prueba: entrar como otra persona (CEO, operadora, advisor).
    public func entrarComo(_ p: Persona) {
        withAnimation(Movimiento.suave) {
            persona = p
            espacio = Navegacion.espacioInicial(p)
            datos = cuenta.overview(para: p)
            widgets = CatalogoWidgets.inicial(para: p)
            pagina = .overview
            menu = nil
            aplicarPlegadoInicial()
        }
    }

    public func abierta(_ s: SeccionBarra) -> Binding<Bool> {
        Binding(get: { !self.plegadas.contains(s.id) }, set: { v in if v { self.plegadas.remove(s.id) } else { self.plegadas.insert(s.id) }; self.guardar() })
    }

    private func aplicarPlegadoInicial() {
        plegadas = Set(secciones.filter { !$0.abiertaAlInicio }.map(\.id))
    }

    public func contador(_ p: Pagina) -> String? {
        if cuenta == .real, p == .proyectos { return chat.config.proyectos.isEmpty ? nil : "\(chat.config.proyectos.count)" }
        if p == .departamentos { return "\(org.activos.count)" }
        return datos.contadores[p.id]
    }

    // MARK: Tareas

    public func alternar(tarea id: UUID) {
        guard let i = datos.tareas.firstIndex(where: { $0.id == id }) else { return }
        withAnimation(Movimiento.rebote) { datos.tareas[i].hecha.toggle() }
        let hecha = datos.tareas[i].hecha
        if cuenta == .real { datos.contarTareas() } else { datos.tareasHechas = max(0, min(datos.tareasTotal, datos.tareasHechas + (hecha ? 1 : -1))) }
        guardar()
        if hecha { web.avisar("Tarea terminada", detalle: datos.tareas[i].titulo, deshacer: id.uuidString) }
    }

    // MARK: Widgets

    public func quitar(widget id: UUID) {
        withAnimation(Movimiento.rebote) { widgets.removeAll { $0.id == id } }
        guardar()
    }

    public func mover(_ id: UUID, antesDe destino: UUID) {
        withAnimation(Movimiento.rebote) { CatalogoWidgets.mover(id, antesDe: destino, en: &widgets) }
    }

    public func cambiarTamano(_ id: UUID, _ t: TamanoWidget) {
        withAnimation(Movimiento.suave) { CatalogoWidgets.cambiar(id, a: t, en: &widgets) }
        guardar()
    }

    /// Tocar un widget abre su app o su página.
    public func abrir(widget w: WidgetColocado) {
        guard !editando else { return }
        ir(a: CatalogoWidgets.destino(w.clase))
    }

    /// Lee los documentos reales de las carpetas de proyecto (fuera del hilo principal).
    public func leerDocumentos() async {
        let carpetas = chat.config.proyectos.map { (ruta: $0.ruta, nombre: $0.nombre) }
        let docs = await Task.detached(priority: .utility) { LectorDocumentos.leer(carpetas: carpetas) }.value
        if docs != documentos { documentos = docs }
    }

    // MARK: Dock y buscador

    public func alternarDock() {
        withAnimation(Movimiento.suave) { dock.alternar(); menu = nil }
        guardar()
    }
    public func colocarDock(_ p: AjustesDock.Posicion) {
        withAnimation(Movimiento.suave) { dock.posicion = p; dock.visible = true }
        guardar()
    }

    // MARK: Apps (Abrir y Editar)

    public func abrirApp(_ a: AppID, editar: Bool = false) {
        ir(a: .app(a))
        withAnimation(Movimiento.suave) { editandoApp = editar }
    }
    public func lista(_ a: AppID) -> [ElementoApp] {
        elementos[a.rawValue] ?? (cuenta == .prueba ? EjemplosApps.elementos(a) : [])
    }
    public func crearElemento(_ a: AppID) {
        let f = CatalogoApps.ficha(a)
        Plataforma.pedirTexto(titulo: "Nuevo \(f.elementos.singular)", detalle: f.nombre) { [weak self] t in
            guard let self, let t = t?.trimmingCharacters(in: .whitespacesAndNewlines), !t.isEmpty else { return }
            var l = self.lista(a)
            let nuevo = ElementoApp(titulo: t, detalle: "Creado por \(self.persona.nombre)")
            withAnimation(Movimiento.suave) { l.insert(nuevo, at: 0); self.elementos[a.rawValue] = l }
            self.guardar()
            self.web.avisar("Creado", detalle: t)
        }
    }
    public func guardar(elemento el: ElementoApp, en a: AppID) {
        var l = lista(a)
        if let i = l.firstIndex(where: { $0.id == el.id }) { l[i] = el } else { l.insert(el, at: 0) }
        elementos[a.rawValue] = l
        guardar()
    }
    public func quitar(elemento id: UUID, de a: AppID) {
        var l = lista(a)
        withAnimation(Movimiento.suave) { l.removeAll { $0.id == id }; elementos[a.rawValue] = l; elementoAbierto = nil }
        guardar()
    }
    public func ajustes(_ a: AppID) -> AjustesApp { ajustesApps[a.rawValue] ?? AjustesApp(nombreVisible: CatalogoApps.ficha(a).nombre) }
    public func guardar(ajustes aj: AjustesApp, de a: AppID) { ajustesApps[a.rawValue] = aj; guardar() }

    /// Solo el CEO asigna; alterna la app para esa persona.
    public func alternarAsignacion(_ a: AppID, persona id: String) {
        guard persona.rol == .ceo else { return }
        var l = asignaciones[id] ?? []
        if l.contains(a) { l.removeAll { $0 == a } } else { l.append(a) }
        asignaciones[id] = l
        if let i = personasDePrueba.firstIndex(where: { $0.id == id }) { personasDePrueba[i].apps = l }
        guardar()
    }
    public func usuarios(_ a: AppID) -> Int { asignaciones.values.filter { $0.contains(a) }.count }

    // MARK: Departamentos

    public func nuevoDepartamento() {
        Plataforma.pedirTexto(titulo: "Nuevo departamento", detalle: "¿Cómo se llama?") { [weak self] t in
            guard let self, let t else { return }
            do {
                let f = try self.org.crear(nombre: t, por: self.persona)
                self.guardar()
                withAnimation(Movimiento.menu) { self.departamentoEditado = f }
            } catch { self.web.avisar("No se pudo crear", detalle: Self.texto(error)) }
        }
    }
    @discardableResult
    public func guardar(departamento f: FichaDepartamento) -> Bool {
        do {
            try org.guardar(f, por: persona)
            if case .departamento(let d) = espacio, d.id == f.id { espacio = .departamento(org.vigente(d)) }
            guardar()
            web.avisar("Departamento guardado", detalle: f.nombre)
            return true
        } catch { web.avisar("No se pudo guardar", detalle: Self.texto(error)); return false }
    }
    public func archivar(departamento id: String, _ si: Bool = true) {
        try? org.archivar(id, si, por: persona)
        if si, case .departamento(let d) = espacio, d.id == id { espacio = .direccion; if case .departamento = pagina { pagina = .overview } }
        departamentoEditado = nil
        guardar()
        web.avisar(si ? "Departamento archivado" : "Departamento restaurado", detalle: org.ficha(id)?.nombre)
    }
    static func texto(_ e: Error) -> String {
        switch e as? ErrorOrganizacion {
        case .soloCEO: "Solo el CEO cambia los departamentos."
        case .nombreVacio: "Escribe un nombre."
        case .nombreRepetido: "Ya existe un departamento con ese nombre."
        case .demasiadosAdvisors: "Máximo dos advisors."
        case .demasiadosOperadores: "Máximo dos operadores; el resto va como outsource."
        case .outsourceSinCoordinador: "Con outsource hace falta un coordinador (o un Head of Operations)."
        default: "Inténtalo de nuevo."
        }
    }

    // MARK: Cerrar lo de arriba (Esc y clic fuera)

    /// Cierra la capa más alta abierta. Devuelve si cerró algo.
    @discardableResult
    public func cerrarArriba() -> Bool {
        withAnimation(Movimiento.menu) {
            if paletaAbierta { paletaAbierta = false; web.paleta(abierta: false); return true }
            if elementoAbierto != nil { elementoAbierto = nil; return true }
            if departamentoEditado != nil { departamentoEditado = nil; return true }
            if galeriaAbierta { galeriaAbierta = false; return true }
            if menu != nil { menu = nil; return true }
            if editando { editando = false; guardar(); return true }
            return false
        }
    }

    public func agregar(widget c: ClaseWidget, tamano: TamanoWidget) {
        withAnimation(Movimiento.rebote) {
            try? CatalogoWidgets.agregar(c, tamano, a: &widgets, de: persona)
        }
        guardar()
        web.avisar("Widget agregado", detalle: CatalogoWidgets.tipo(c).nombre)
    }

    public func guardar() {
        // Mientras se mira como otra persona de ejemplo no se pisa lo guardado.
        guard persona.id == cuenta.persona.id else { return }
        try? almacen?.guardar(Estado(tareas: datos.tareas, tiempo: tiempo, widgets: widgets, espacio: espacio.id, plegadas: Array(plegadas),
                                     dock: dock, organizacion: org, elementos: elementos, ajustesApps: ajustesApps, asignaciones: asignaciones))
    }

    // MARK: Escenas para el proceso de fidelidad (`--captura archivo.png escena`)

    public func preparar(escena: String) {
        switch escena {
        case "productos": pagina = .productos
        case "app": pagina = .app(.moodboards)
        case "departamentos": pagina = .departamentos
        case "ajustes": pagina = .ajustes
        case "buscar": paletaAbierta = true
        case "r2": plegadas = ["empresa", "mi-trabajo"]; menu = .workspace
        case "r11": menu = .cuenta
        case "r11b": entrarComo(DatosDeEjemplo.ana); menu = .cuenta
        case "r12": galeriaAbierta = true
        case "edicion": editando = true
        case "paleta": paletaAbierta = true; web.paleta(abierta: true)
        case "aviso": web.avisar("Tarea terminada", detalle: "Aprobar guion del reel", deshacer: datos.tareas.first?.id.uuidString)
        case "chat": workspace = .chat
        case "r3": workspace = .chat; chat.escenaR3()
        case "ajustes-modelos", "ajustes-conexiones", "ajustes-cuenta": pagina = .ajustes
        case "chat-real": workspace = .chat; chat.abrirUltima = true
        case "chat-nuevo": workspace = .chat
        case "terminal": workspace = .chat; chat.abrirUltima = true; chat.terminalAbierta = true
        case "marketing": entrar(a: .departamento(.marketing))
        case "tareas": pagina = .tareas
        case "productos": pagina = .productos
        case "departamentos": pagina = .departamentos
        case "departamento-editar": pagina = .departamentos; departamentoEditado = org.ficha("marketing")
        case "app": pagina = .app(.eventos)
        case "app-editar": pagina = .app(.estudio); editandoApp = true
        case "dock-oculto": dock.visible = false
        case "dock-derecha": dock.posicion = .derecha
        default: break
        }
    }

    // MARK: Teclado

    public func alternarPaleta() {
        menu = nil
        paletaAbierta.toggle()
        web.paleta(abierta: paletaAbierta)
    }
}
