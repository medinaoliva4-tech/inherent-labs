import Foundation

/// Un widget pertenece a una app, como en iPhone (plan 17 §1).
public enum TamanoWidget: String, Codable, CaseIterable, Sendable {
    case pequeno, mediano, grande
    public var nombre: String { switch self { case .pequeno: "Pequeño"; case .mediano: "Mediano"; case .grande: "Grande" } }
    public var letra: String { switch self { case .pequeno: "P"; case .mediano: "M"; case .grande: "G" } }
    /// Ancho de referencia en la cuadrícula del Overview (Figma, contenido de 1132).
    public var anchoIdeal: Double { switch self { case .pequeno: 300; case .mediano: 440; case .grande: 680 } }
}

public enum ClaseWidget: String, Codable, Sendable {
    case hoy, lineaDelDia, ventas, tareas, proyectos, archivos, mensajes, agentes, biblioteca
    case proximaPublicacion, topWinners, moodboardReciente, respuestasDelDia, calculadora
}

public struct TipoWidget: Hashable, Identifiable, Sendable {
    public var id: ClaseWidget
    public var app: AppID
    public var nombre: String
    public var descripcion: String
    public var tamanos: [TamanoWidget]
    /// Ancho y alto con que se dibuja en Figma (R1); sirven de proporción en la cuadrícula.
    public var medida: (ancho: Double, alto: Double)
    public static func == (a: TipoWidget, b: TipoWidget) -> Bool { a.id == b.id }
    public func hash(into h: inout Hasher) { h.combine(id) }
}

public struct WidgetColocado: Codable, Identifiable, Hashable, Sendable {
    public var id: UUID
    public var clase: ClaseWidget
    public var tamano: TamanoWidget
    public init(_ clase: ClaseWidget, _ tamano: TamanoWidget = .mediano, id: UUID = UUID()) { self.id = id; self.clase = clase; self.tamano = tamano }
}

public enum CatalogoWidgets {
    /// Cada app declara sus widgets. El Time tracker no tiene: es una herramienta (reloj arriba).
    public static let todos: [TipoWidget] = [
        TipoWidget(id: .hoy, app: .tareas, nombre: "Hoy", descripcion: "Tareas, reuniones y aprobaciones del día en anillos; en grande, también las ventas por día.", tamanos: [.pequeno, .mediano, .grande], medida: (440, 236)),
        TipoWidget(id: .lineaDelDia, app: .planificador, nombre: "Línea del día", descripcion: "Tu día en bloques, con la marca de «ahora». Elige un tamaño.", tamanos: [.pequeno, .mediano, .grande], medida: (466, 232)),
        TipoWidget(id: .proximaPublicacion, app: .planificador, nombre: "Próxima publicación", descripcion: "La siguiente pieza programada y su estado.", tamanos: [.pequeno, .mediano], medida: (330, 232)),
        TipoWidget(id: .ventas, app: .ventas, nombre: "Ventas de la semana", descripcion: "Total de 7 días contra la semana pasada.", tamanos: [.pequeno, .mediano], medida: (304, 232)),
        TipoWidget(id: .tareas, app: .tareas, nombre: "Tareas", descripcion: "Tus tareas de hoy con casillas.", tamanos: [.pequeno, .mediano], medida: (300, 216)),
        TipoWidget(id: .proyectos, app: .proyectos, nombre: "Proyectos", descripcion: "Pila de proyectos con su avance.", tamanos: [.mediano, .grande], medida: (440, 216)),
        TipoWidget(id: .archivos, app: .archivos, nombre: "Archivos", descripcion: "Documentos con su título, sus puntos y una nota; recientes y sugeridos.", tamanos: [.mediano, .grande], medida: (440, 262)),
        TipoWidget(id: .mensajes, app: .mensajes, nombre: "Mensajes", descripcion: "Personas con mensajes sin leer.", tamanos: [.mediano], medida: (380, 248)),
        TipoWidget(id: .agentes, app: .agentes, nombre: "Agente trabajando", descripcion: "Progreso por pasos y lo que espera tu permiso.", tamanos: [.mediano], medida: (360, 248)),
        TipoWidget(id: .biblioteca, app: .biblioteca, nombre: "Biblioteca", descripcion: "El documento que más consultas, con su versión.", tamanos: [.mediano], medida: (360, 248)),
        TipoWidget(id: .topWinners, app: .winners, nombre: "Top winners de la semana", descripcion: "Los ganadores etiquetados por gancho y ángulo.", tamanos: [.mediano, .grande], medida: (440, 232)),
        TipoWidget(id: .moodboardReciente, app: .moodboards, nombre: "Moodboard reciente", descripcion: "El último tablero y su paleta.", tamanos: [.pequeno, .mediano], medida: (360, 232)),
        TipoWidget(id: .respuestasDelDia, app: .outbound, nombre: "Respuestas del día", descripcion: "Respuestas del lote de hoy por atender.", tamanos: [.pequeno, .mediano], medida: (330, 232)),
        TipoWidget(id: .calculadora, app: .calculadora, nombre: "Calculadora de adquisición", descripcion: "Clientes por mes contra la meta.", tamanos: [.pequeno, .mediano], medida: (330, 232)),
    ]

    public static func tipo(_ c: ClaseWidget) -> TipoWidget { todos.first { $0.id == c }! }

    /// Tocar un widget abre su app o su página (no hay ícono de app encima: el widget mismo es la entrada).
    public static func destino(_ c: ClaseWidget) -> Pagina {
        switch c {
        case .hoy, .tareas: .tareas
        case .lineaDelDia: .calendario
        case .ventas: .ventas
        case .proyectos: .proyectos
        case .archivos: .archivos
        case .mensajes: .mensajes
        case .agentes: .agentes
        case .biblioteca: .biblioteca
        default: .app(tipo(c).app)
        }
    }

    /// El «Hoy» grande suma las ventas por día solo si la persona ve Ventas.
    public static func hoyMuestraVentas(_ t: TamanoWidget, _ p: Persona) -> Bool { t == .grande && Reglas.tieneApp(.ventas, p) }

    /// Cambia el tamaño de un widget colocado; si no lo soporta, no cambia.
    public static func cambiar(_ id: UUID, a t: TamanoWidget, en lista: inout [WidgetColocado]) {
        guard let i = lista.firstIndex(where: { $0.id == id }), tipo(lista[i].clase).tamanos.contains(t) else { return }
        lista[i].tamano = t
    }

    /// Mueve un widget a la posición de otro (reordenar en modo edición).
    public static func mover(_ id: UUID, antesDe destino: UUID, en lista: inout [WidgetColocado]) {
        guard id != destino, let a = lista.firstIndex(where: { $0.id == id }), lista.contains(where: { $0.id == destino }) else { return }
        let w = lista.remove(at: a)
        let b = lista.firstIndex(where: { $0.id == destino })!
        lista.insert(w, at: a <= b ? b + 1 : b)
    }

    /// Galería: solo apps que la persona tiene (R12). Las del catálogo sin acceso aparecen aparte para pedirlas.
    public static func galeria(para p: Persona) -> (conAcceso: [(AppID, [TipoWidget])], sinAcceso: [AppID]) {
        let porApp = Dictionary(grouping: todos, by: \.app)
        // Primero los productos (como en R12), después las apps de base.
        let orden = (AppID.allCases.filter { !$0.esBase && $0 != .ventas } + AppID.allCases.filter { $0.esBase || $0 == .ventas }).filter { porApp[$0] != nil }
        let con = orden.filter { Reglas.tieneApp($0, p) }.map { ($0, porApp[$0]!) }
        let sin = orden.filter { !Reglas.tieneApp($0, p) }
        return (con, sin)
    }

    public static func agregar(_ c: ClaseWidget, _ t: TamanoWidget, a lista: inout [WidgetColocado], de p: Persona) throws {
        let tipo = tipo(c)
        guard Reglas.tieneApp(tipo.app, p) else { throw ErrorPermiso.sinAcceso }
        lista.append(WidgetColocado(c, tipo.tamanos.contains(t) ? t : tipo.tamanos[0]))
    }

    /// Si se quita la app, se quitan sus widgets (el trabajo no se borra).
    public static func depurar(_ lista: [WidgetColocado], para p: Persona) -> [WidgetColocado] {
        lista.filter { Reglas.tieneApp(tipo($0.clase).app, p) }
    }

    /// Overview inicial según la capa (R1 para Management).
    public static func inicial(para p: Persona) -> [WidgetColocado] {
        // «Hoy» grande ya trae las ventas por día (imagen del 7 dic): no se repite el widget de Ventas.
        let hoy = WidgetColocado(.hoy, Reglas.tieneApp(.ventas, p) ? .grande : .mediano)
        let resto: [ClaseWidget] = [.lineaDelDia, .tareas, .proyectos, .archivos, .mensajes, .agentes, .biblioteca]
        return depurar([hoy] + resto.map { WidgetColocado($0) }, para: p)
    }
}
