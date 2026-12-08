import Foundation

public enum ErrorPermiso: Error, Equatable, Sendable { case soloCEO, soloElPropio, noPublicable, sinAcceso, sinWorkspace }

public enum Reglas {
    /// Clientes y externos no usan la app nativa: entran por el dashboard web (plan 17 §2b).
    public static func usaLaApp(_ p: Persona) -> Bool { p.rol.capa != .fuera }

    // MARK: Workspaces

    /// El CEO entra a cualquiera; el Head Manager a Dirección y a los suyos; los demás solo a los asignados.
    /// Con organización: un departamento archivado o inexistente no se puede abrir.
    public static func puedeEntrar(_ e: EspacioDeTrabajo, _ p: Persona, org: Organizacion? = nil) -> Bool {
        guard usaLaApp(p) else { return false }
        if let org, case .departamento(let d) = e, !org.activo(d) { return false }
        if p.rol == .ceo { return true }
        if e == .direccion { return p.rol == .headManager }
        return p.espacios.contains(e)
    }

    /// Lo que aparece en el menú de la cuenta, en el orden del diseño (R11).
    /// CEO: todos en el orden del diseño (R11). Los demás: en el orden en que el CEO se los asignó (R11b).
    public static func espaciosVisibles(_ p: Persona, org: Organizacion? = nil) -> [EspacioDeTrabajo] {
        if p.rol == .ceo { return org?.espacios ?? EspacioDeTrabajo.todos }
        let lista = ((p.rol == .headManager ? [.direccion] : []) + p.espacios).filter { puedeEntrar($0, p, org: org) }
        // Con el nombre vigente (si el CEO renombró el departamento).
        return lista.map { e in if let org, case .departamento(let d) = e { return .departamento(org.vigente(d)) }; return e }
    }

    /// Solo el CEO asigna workspaces.
    public static func asignar(espacio: EspacioDeTrabajo, a persona: inout Persona, por quien: Persona) throws {
        guard quien.rol == .ceo else { throw ErrorPermiso.soloCEO }
        if !persona.espacios.contains(espacio) { persona.espacios.append(espacio) }
    }
    public static func quitar(espacio: EspacioDeTrabajo, a persona: inout Persona, por quien: Persona) throws {
        guard quien.rol == .ceo else { throw ErrorPermiso.soloCEO }
        persona.espacios.removeAll { $0 == espacio }
    }

    // MARK: Páginas y apps

    public static func tieneApp(_ a: AppID, _ p: Persona) -> Bool {
        guard usaLaApp(p) else { return false }
        if a.esBase { return true }
        if a == .ventas { return p.rol.capa == .management || p.espacios.contains(.departamento(.sales)) }
        return p.rol == .ceo || p.apps.contains(a)
    }

    public static func puedeVer(_ pagina: Pagina, _ p: Persona) -> Bool {
        guard usaLaApp(p) else { return false }
        switch pagina {
        case .overviewEmpresa, .reportes, .proyectosEmpresa, .ventas, .finanzas, .clientes, .consulting, .team, .departamentos:
            return p.rol.capa == .management
        case .departamento(let d, _): return puedeEntrar(.departamento(d), p)
        case .app(let a): return tieneApp(a, p)
        default: return true
        }
    }

    public static func asignar(app: AppID, a persona: inout Persona, por quien: Persona) throws {
        guard quien.rol == .ceo else { throw ErrorPermiso.soloCEO }
        if !persona.apps.contains(app) { persona.apps.append(app) }
    }

    /// Quitar una app quita el permiso y sus widgets, nunca el trabajo hecho con ella.
    public static func quitar(app: AppID, a persona: inout Persona, por quien: Persona) throws {
        guard quien.rol == .ceo else { throw ErrorPermiso.soloCEO }
        persona.apps.removeAll { $0 == app }
    }

    /// Cada persona ordena su dock; ordenar no agrega ni quita apps.
    public static func ordenar(_ nuevo: [AppID], de persona: inout Persona, por quien: Persona) throws {
        guard quien.id == persona.id || quien.rol == .ceo else { throw ErrorPermiso.soloElPropio }
        guard nuevo.map(\.rawValue).sorted() == persona.apps.map(\.rawValue).sorted() else { throw ErrorPermiso.soloCEO }
        persona.apps = nuevo
    }

    // MARK: Responsabilidades por capa (plan 13 §4 y 17 §3)

    public static func puedeAprobar(_ p: Persona) -> Bool { [.management, .advisor].contains(p.rol.capa) }
    public static func puedeCrearProyectos(_ p: Persona) -> Bool { [.management, .experto, .advisor].contains(p.rol.capa) }
    public static func veCargaDelEquipo(_ p: Persona) -> Bool { [.management, .advisor].contains(p.rol.capa) }

    /// El tiempo lo ven la persona, su jefe y Management.
    public static func puedeVerTiempo(de persona: Persona, _ quien: Persona) -> Bool {
        quien.id == persona.id || persona.jefe == quien.id || quien.rol.capa == .management
    }
}

/// Lo que puede salir al dashboard del cliente. Lo interno no se publica nunca.
public enum TipoDato: String, CaseIterable, Sendable {
    case contenido, calendario, facturasDelCliente, kpis, mensajes, aprobaciones, entregas
    case costos, margenes, horas, notasInternas
    public var publicable: Bool { ![.costos, .margenes, .horas, .notasInternas].contains(self) }
}
