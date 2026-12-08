import Foundation

// MARK: - Personas, roles y capas (plan 17 §3)

/// El rol define responsabilidades y gestión; el departamento define el workspace (plan 13 §1).
public enum Rol: String, Codable, CaseIterable, Sendable {
    case ceo, headManager, experto, advisor, operador, externo, cliente

    public var capa: Capa {
        switch self {
        case .ceo, .headManager: .management
        case .experto: .experto
        case .advisor: .advisor
        case .operador: .operador
        case .externo, .cliente: .fuera
        }
    }
    public var nombre: String {
        switch self {
        case .ceo: "CEO"
        case .headManager: "Head Manager"
        case .experto: "Experto de la industria"
        case .advisor: "Advisor"
        case .operador: "Operador de agentes"
        case .externo: "Externo"
        case .cliente: "Cliente"
        }
    }
}

/// Capas de entrega: 1 Management · 2 Experto (opcional) · 3 Advisors · 4 Operadores.
public enum Capa: Int, Codable, Sendable, Comparable {
    case management = 1, experto = 2, advisor = 3, operador = 4, fuera = 9
    public static func < (a: Capa, b: Capa) -> Bool { a.rawValue < b.rawValue }
}

// MARK: - Departamentos y workspaces (plan 13 y 17 §2)

/// Un departamento. Los ocho de base vienen definidos; el CEO puede crear más, renombrarlos y archivarlos (`Organizacion`).
/// Se identifica por `id`; el nombre que trae es el último conocido (la organización manda).
public struct Departamento: Hashable, Codable, Sendable, Identifiable {
    public let id: String
    public var nombre: String
    public init(_ id: String, nombre: String? = nil) { self.id = id; self.nombre = nombre ?? Self.nombreBase(id) }
    public var rawValue: String { id }
    public static func == (a: Departamento, b: Departamento) -> Bool { a.id == b.id }
    public func hash(into h: inout Hasher) { h.combine(id) }
    // Se guarda solo el id (igual que cuando era enum).
    public init(from d: Decoder) throws { self.init(try d.singleValueContainer().decode(String.self)) }
    public func encode(to e: Encoder) throws { var c = e.singleValueContainer(); try c.encode(id) }

    public static let consulting = Departamento("consulting"), creativity = Departamento("creativity"), branding = Departamento("branding")
    public static let graphicDesign = Departamento("graphicDesign"), videoEditing = Departamento("videoEditing"), marketing = Departamento("marketing")
    public static let sales = Departamento("sales"), automatizaciones = Departamento("automatizaciones")
    /// Los ocho de base, en el orden del diseño.
    public static let allCases: [Departamento] = [.consulting, .creativity, .branding, .graphicDesign, .videoEditing, .marketing, .sales, .automatizaciones]
    public var esBase: Bool { Self.allCases.contains(self) }

    static func nombreBase(_ id: String) -> String {
        switch id {
        case "consulting": "Consulting"
        case "creativity": "Creativity"
        case "branding": "Branding"
        case "graphicDesign": "Graphic design"
        case "videoEditing": "Video editing"
        case "marketing": "Marketing"
        case "sales": "Sales"
        case "automatizaciones": "Automatizaciones y AI"
        default: id
        }
    }
    /// Ícono de interfaz (clave semántica; cada plataforma la traduce).
    public var icono: String {
        switch id {
        case "consulting": "consulting"
        case "creativity": "web"
        case "branding": "estrella"
        case "graphicDesign": "documento"
        case "videoEditing": "play"
        case "marketing": "reportes"
        case "sales": "ventas"
        case "automatizaciones": "destello"
        default: "empresa"
        }
    }
    /// Páginas de base de la sección del departamento (plan 13 §3). La organización puede cambiarlas.
    public var paginas: [String] {
        switch id {
        case "consulting": ["Fundamentos", "Costos y margen", "Equipo", "Plan de optimización", "Automatizar e innovar"]
        case "creativity": ["Radar", "Pilares y ángulos", "Campañas", "Comunidad", "Eventos"]
        case "branding": ["Guía de marca", "Moodboards", "Creadores y UGC", "Alianzas"]
        case "graphicDesign": ["Pedidos", "Piezas", "Plantillas", "Revisión"]
        case "videoEditing": ["Material", "Edición", "Derivadas", "Revisión"]
        case "marketing": ["Plan de campañas", "Anuncios", "Competencia", "Publicación", "Resultados"]
        case "sales": ["Pipeline", "Outbound", "Inbound", "Cierres"]
        case "automatizaciones": ["Flujos", "Agentes en producción", "Pruebas", "Costos"]
        default: ["Overview"]
        }
    }
}

/// Workspace de trabajo dentro del Lab: Dirección (Empresa) o un departamento. Lo asigna el CEO.
public enum EspacioDeTrabajo: Hashable, Codable, Sendable, Identifiable {
    case direccion
    case departamento(Departamento)
    public var id: String { if case .departamento(let d) = self { return d.rawValue }; return "direccion" }
    public var nombre: String { if case .departamento(let d) = self { return d.nombre }; return "Dirección · Empresa" }
    public var icono: String { if case .departamento(let d) = self { return d.icono }; return "empresa" }
    public static var todos: [EspacioDeTrabajo] { [.direccion] + Departamento.allCases.map { .departamento($0) } }
}

/// Lab (Operative System) o Chat Interface: se cambia con el selector bajo el logo.
public enum Workspace: String, Codable, CaseIterable, Sendable {
    case lab, chat
    public var nombre: String { self == .lab ? "Operative System" : "Chat Interface" }
    public var iniciales: String { self == .lab ? "OS" : "CI" }
    public var descripcion: String {
        self == .lab ? "Empresa, tu trabajo, productos y agentes." : "Solo tus conversaciones con el agente, por proyecto."
    }
}

// MARK: - Apps (cada una con su color, como en iPhone)

public enum AppID: String, Codable, CaseIterable, Sendable, Identifiable {
    // Apps de base (Mi trabajo y Empresa)
    case tareas, calendario, archivos, proyectos, ventas, mensajes, agentes, biblioteca
    // Productos (plan 23)
    case planificador, estudio, winners, editorReels, moodboards, creadores, competencia, noticias
    case comunidad, eventos, felicidad, outbound, canvas, calculadora
    public var id: String { rawValue }

    public var nombre: String {
        switch self {
        case .tareas: "Tareas"
        case .calendario: "Calendario"
        case .archivos: "Archivos"
        case .proyectos: "Proyectos"
        case .ventas: "Ventas"
        case .mensajes: "Mensajes"
        case .agentes: "Agentes"
        case .biblioteca: "Biblioteca"
        case .planificador: "Planificador"
        case .estudio: "Estudio"
        case .winners: "Winners"
        case .editorReels: "Editor de reels"
        case .moodboards: "Moodboards"
        case .creadores: "Creadores"
        case .competencia: "Competencia"
        case .noticias: "Noticias"
        case .comunidad: "Comunidad"
        case .eventos: "Eventos"
        case .felicidad: "Felicidad"
        case .outbound: "Outbound"
        case .canvas: "Canvas consulting"
        case .calculadora: "Calculadora"
        }
    }
    /// Apps de base: todos las tienen; no se asignan.
    public var esBase: Bool { [.tareas, .calendario, .archivos, .proyectos, .mensajes, .agentes, .biblioteca].contains(self) }

    /// Degradado del ícono de color (arriba → abajo), tomado de Figma «App color/…».
    public var colores: (UInt32, UInt32) {
        switch self {
        case .planificador, .calendario: (0xFF9E0A, 0xFF6100)
        case .estudio: (0xFF598C, 0xD91A59)
        case .moodboards: (0x5E5CE5, 0x332E9E)
        case .competencia: (0x0A85FF, 0x0040D9)
        case .outbound: (0x30B0C7, 0x12738C)
        case .winners: (0xFFD60A, 0xFF9500)
        case .editorReels: (0xBF5AF2, 0x7D2AE8)
        case .creadores: (0x3DD6B5, 0x1E9C82)
        case .noticias: (0x5AC8FA, 0x1E7FE0)
        case .comunidad: (0x34C759, 0x1F8A3A)
        case .eventos: (0xFF5A4F, 0xC9302C)
        case .felicidad: (0xC69466, 0x8C5E3C)
        case .canvas: (0x8E8E93, 0x48484A)
        case .calculadora: (0xFF8FB1, 0xE0507F)
        case .tareas, .proyectos, .ventas, .mensajes, .agentes, .biblioteca: (0x59A8FF, 0x0A73EB)
        case .archivos: (0x2C2C2A, 0x1F1F1D)
        }
    }
    /// Símbolo del ícono (clave semántica de interfaz).
    public var simbolo: String {
        switch self {
        case .planificador, .calendario: "calendario"
        case .estudio: "destello"
        case .moodboards: "overview"
        case .competencia: "reportes"
        case .ventas: "ventas"
        case .outbound: "compartir"
        case .winners: "estrella"
        case .editorReels: "play"
        case .creadores: "personas"
        case .noticias: "web"
        case .comunidad: "mensajes"
        case .eventos: "campana"
        case .felicidad: "check"
        case .canvas: "consulting"
        case .calculadora: "finanzas"
        case .tareas: "tareas"
        case .archivos: "archivos"
        case .proyectos: "proyectos"
        case .mensajes: "mensajes"
        case .agentes: "agentes"
        case .biblioteca: "biblioteca"
        }
    }
}

// MARK: - Persona

public struct Persona: Codable, Identifiable, Sendable, Equatable {
    public var id: String
    public var nombre: String
    public var nombreCompleto: String
    public var correo: String
    public var rol: Rol
    public var jefe: String?
    /// Workspaces asignados por el CEO. El CEO entra a cualquiera aunque no estén aquí.
    public var espacios: [EspacioDeTrabajo]
    /// Productos asignados. Las apps de base no se asignan.
    public var apps: [AppID]
    public init(id: String, nombre: String, nombreCompleto: String? = nil, correo: String = "", rol: Rol, jefe: String? = nil, espacios: [EspacioDeTrabajo] = [], apps: [AppID] = []) {
        self.id = id; self.nombre = nombre; self.nombreCompleto = nombreCompleto ?? nombre; self.correo = correo
        self.rol = rol; self.jefe = jefe; self.espacios = espacios; self.apps = apps
    }
    public var inicial: String { String(nombre.prefix(1)) }
}
