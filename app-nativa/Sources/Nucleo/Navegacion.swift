import Foundation

/// Toda página a la que se puede navegar. La barra, la paleta ⌘K y los atajos usan esta misma lista.
public enum Pagina: Hashable, Codable, Sendable, Identifiable {
    // Empresa (solo Management)
    case overviewEmpresa, reportes, proyectosEmpresa, ventas, finanzas, clientes, consulting, team, departamentos
    // Mi trabajo (igual para todos)
    case overview, tareas, calendario, archivos, kanban, proyectos, timeTracker, mensajes
    // Sección del departamento
    case departamento(Departamento, String)
    // Siempre
    case productos, agentes, biblioteca, ajustes, chat
    case app(AppID)

    public var id: String {
        switch self {
        case .departamento(let d, let p): "\(d.rawValue)/\(p)"
        case .app(let a): "app/\(a.rawValue)"
        default: "\(self)"
        }
    }

    public var titulo: String {
        switch self {
        case .overviewEmpresa: "Overview de empresa"
        case .reportes: "Reportes"
        case .proyectosEmpresa, .proyectos: "Proyectos"
        case .ventas: "Ventas"
        case .finanzas: "Finanzas"
        case .clientes: "Clientes"
        case .consulting: "Consulting"
        case .team: "Team"
        case .departamentos: "Departamentos"
        case .overview: "Overview"
        case .tareas: "Tareas"
        case .calendario: "Calendario"
        case .archivos: "Archivos"
        case .kanban: "Kanban"
        case .timeTracker: "Time tracker"
        case .mensajes: "Mensajes"
        case .departamento(_, let p): p
        case .productos: "Productos"
        case .agentes: "Agentes"
        case .biblioteca: "Biblioteca"
        case .ajustes: "Ajustes"
        case .chat: "Chat Interface"
        case .app(let a): a.nombre
        }
    }

    public var icono: String {
        switch self {
        case .overviewEmpresa, .overview: "overview"
        case .reportes: "reportes"
        case .proyectosEmpresa, .proyectos: "proyectos"
        case .ventas: "ventas"
        case .finanzas: "finanzas"
        case .clientes: "clientes"
        case .consulting: "consulting"
        case .team: "personas"
        case .departamentos: "empresa"
        case .tareas: "tareas"
        case .calendario: "calendario"
        case .archivos: "archivos"
        case .kanban: "kanban"
        case .timeTracker: "reloj"
        case .mensajes: "mensajes"
        case .departamento(let d, _): d.icono
        case .productos: "mas-opciones"
        case .agentes: "agentes"
        case .biblioteca: "biblioteca"
        case .ajustes: "ajustes"
        case .chat: "chat"
        case .app(let a): a.simbolo
        }
    }

    /// Migas: «Mi trabajo › Overview».
    public var zona: String {
        switch self {
        case .overviewEmpresa, .reportes, .proyectosEmpresa, .ventas, .finanzas, .clientes, .consulting, .team, .departamentos: "Empresa"
        case .overview, .tareas, .calendario, .archivos, .kanban, .proyectos, .timeTracker, .mensajes: "Mi trabajo"
        case .departamento(let d, _): d.nombre
        case .app: "Productos"
        default: "Inherent labs"
        }
    }

    public static let empresa: [Pagina] = [.overviewEmpresa, .reportes, .proyectosEmpresa, .ventas, .finanzas, .clientes, .consulting, .team, .departamentos]
    /// Archivos y Biblioteca eran lo mismo: queda solo la Biblioteca (siempre visible).
    public static let miTrabajo: [Pagina] = [.overview, .tareas, .calendario, .kanban, .proyectos, .timeTracker, .mensajes]
    public static let siempre: [Pagina] = [.productos, .agentes, .biblioteca]
}

/// Una sección de la barra lateral (Empresa, Mi trabajo, el departamento…).
public struct SeccionBarra: Identifiable, Sendable, Equatable {
    public var id: String
    public var titulo: String?        // nil = separador sin encabezado (Productos · Agentes · Biblioteca)
    public var paginas: [Pagina]
    public var abiertaAlInicio: Bool
}

public enum Navegacion {
    /// Arma la barra lateral para una persona dentro de un workspace (plan 13 §2 y guía 14 «Barra por departamento»).
    public static func secciones(_ p: Persona, en espacio: EspacioDeTrabajo, org: Organizacion? = nil) -> [SeccionBarra] {
        guard Reglas.usaLaApp(p) else { return [] }
        var s: [SeccionBarra] = []
        let deptos = departamentosVisibles(p, en: espacio, org: org)
        if p.rol.capa == .management {
            // Si hay sección de departamento, Empresa empieza cerrada para que todo quepa (alto 876).
            s.append(SeccionBarra(id: "empresa", titulo: "Empresa", paginas: Pagina.empresa, abiertaAlInicio: deptos.isEmpty))
        }
        s.append(SeccionBarra(id: "mi-trabajo", titulo: "Mi trabajo", paginas: Pagina.miTrabajo, abiertaAlInicio: true))
        for (i, d) in deptos.enumerated() {
            // Nombre y páginas vienen de la organización (lo que edita el CEO); sin ella, los de base.
            let f = org?.ficha(d.id)
            let dv = f?.departamento ?? d
            s.append(SeccionBarra(id: d.rawValue, titulo: dv.nombre, paginas: (f?.paginas ?? d.paginas).map { .departamento(dv, $0) }, abiertaAlInicio: i == 0))
        }
        s.append(SeccionBarra(id: "siempre", titulo: nil, paginas: Pagina.siempre, abiertaAlInicio: true))
        return s
    }

    /// En Dirección no hay sección de departamento; en un departamento, solo la suya.
    /// Quien tiene varios workspaces cambia entre ellos desde la cuenta, sin mezclar todo (plan 17 §2, R11b).
    public static func departamentosVisibles(_ p: Persona, en espacio: EspacioDeTrabajo, org: Organizacion? = nil) -> [Departamento] {
        guard case .departamento(let actual) = espacio, Reglas.puedeEntrar(espacio, p, org: org) else { return [] }
        return [actual]
    }

    /// Workspace con el que abre la app.
    public static func espacioInicial(_ p: Persona) -> EspacioDeTrabajo {
        if p.rol.capa == .management { return .direccion }
        return p.espacios.first ?? .direccion
    }
}
