import Foundation

/// Cada trabajo tiene un responsable, fecha, KPI, definición de terminado y a quién escala.
public struct Tarea: Codable, Identifiable, Sendable {
    public var id: UUID
    public var titulo: String
    public var origen: String
    public var responsable: String
    public var fecha: Date?
    public var kpi: String
    public var terminadoCuando: String
    public var escalaA: String
    public var hecha: Bool
    /// Etiqueta corta en el widget («Hoy», «Mañana»).
    public var etiqueta: String?
    /// Opcionales para que lo guardado antes siga abriendo; se leen con `estado`, `prioridad`, `subtareas` y `notas`.
    public var estadoGuardado: EstadoTarea?
    public var prioridadGuardada: Prioridad?
    public var subtareasGuardadas: [Subtarea]?
    public var notasGuardadas: String?
    public var proyecto: UUID?
    public var estado: EstadoTarea {
        get { hecha ? .terminada : (estadoGuardado == .terminada ? .porHacer : estadoGuardado ?? .porHacer) }
        set { estadoGuardado = newValue; hecha = newValue == .terminada }
    }
    public var prioridad: Prioridad { get { prioridadGuardada ?? .ninguna } set { prioridadGuardada = newValue } }
    public var subtareas: [Subtarea] { get { subtareasGuardadas ?? [] } set { subtareasGuardadas = newValue } }
    public var notas: String { get { notasGuardadas ?? "" } set { notasGuardadas = newValue } }
    public init(titulo: String, origen: String, responsable: String, fecha: Date? = nil, kpi: String = "", terminadoCuando: String = "", escalaA: String = "", hecha: Bool = false, etiqueta: String? = nil) {
        id = UUID(); self.etiqueta = etiqueta; self.titulo = titulo; self.origen = origen; self.responsable = responsable; self.fecha = fecha
        self.kpi = kpi; self.terminadoCuando = terminadoCuando; self.escalaA = escalaA; self.hecha = hecha
    }
    /// Lo que falta para que la tarea tenga dueño y control completos.
    public var faltantes: [String] {
        var f: [String] = []
        if responsable.isEmpty { f.append("responsable") }
        if fecha == nil { f.append("fecha") }
        if kpi.isEmpty { f.append("KPI") }
        if terminadoCuando.isEmpty { f.append("terminado cuando") }
        if escalaA.isEmpty { f.append("escala a") }
        return f
    }
}

/// Lo que se guarda en este equipo hasta que llegue el servidor.
public struct Estado: Codable, Sendable {
    public var tareas: [Tarea]
    public var tiempo: TimeTracker
    public var widgets: [WidgetColocado]?
    /// Ajustes del workspace: en cuál estaba y qué secciones de la barra dejó plegadas.
    public var espacio: String?
    public var plegadas: [String]?
    /// Ronda 1: dock, departamentos, listas de cada app, ajustes de apps y asignaciones (todo por cuenta).
    public var dock: AjustesDock?
    public var organizacion: Organizacion?
    public var elementos: [String: [ElementoApp]]?
    public var ajustesApps: [String: AjustesApp]?
    public var asignaciones: [String: [AppID]]?
    /// «Mi trabajo»: proyectos y calendario (las tareas van arriba).
    public var proyectos: [Proyecto]?
    public var eventos: [Evento]?
    public var empresa: DatosEmpresa?
    public init(tareas: [Tarea] = [], tiempo: TimeTracker = TimeTracker(), widgets: [WidgetColocado]? = nil, espacio: String? = nil, plegadas: [String]? = nil,
                dock: AjustesDock? = nil, organizacion: Organizacion? = nil, elementos: [String: [ElementoApp]]? = nil, ajustesApps: [String: AjustesApp]? = nil, asignaciones: [String: [AppID]]? = nil,
                proyectos: [Proyecto]? = nil, eventos: [Evento]? = nil, empresa: DatosEmpresa? = nil) {
        self.proyectos = proyectos; self.eventos = eventos; self.empresa = empresa
        self.tareas = tareas; self.tiempo = tiempo; self.widgets = widgets; self.espacio = espacio; self.plegadas = plegadas
        self.dock = dock; self.organizacion = organizacion; self.elementos = elementos; self.ajustesApps = ajustesApps; self.asignaciones = asignaciones
    }
}

/// Guardado local en un archivo JSON. Después lo reemplaza el servidor.
public struct Almacen: Sendable {
    public let url: URL
    public init(url: URL) { self.url = url }
    public func cargar() throws -> Estado? {
        guard FileManager.default.fileExists(atPath: url.path) else { return nil }
        return try JSONDecoder().decode(Estado.self, from: Data(contentsOf: url))
    }
    public func guardar(_ e: Estado) throws {
        try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try JSONEncoder().encode(e).write(to: url, options: .atomic)
    }
}
