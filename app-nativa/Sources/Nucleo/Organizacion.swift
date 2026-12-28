import Foundation

// Departamentos editables y su jerarquía (plan 30 §3): Head of Operations → advisor (uno o dos) →
// operadores (uno o dos) u outsource. Un coordinador lleva lo que dicta el advisor al outsource;
// si no se elige, coordina el Head of Operations (D del plan 30).

public enum ErrorOrganizacion: Error, Equatable, Sendable {
    case soloCEO, nombreVacio, nombreRepetido, noExiste
    case demasiadosAdvisors, demasiadosOperadores, outsourceSinCoordinador
}

public struct Jerarquia: Codable, Sendable, Equatable {
    public var headOperaciones: String
    public var advisors: [String]
    public var operadores: [String]
    public var outsource: [String]
    /// Empleados agénticos del departamento (no cuentan como operadores).
    public var agenticos: [String]
    /// Vacío = coordina el Head of Operations.
    public var coordinador: String

    public init(headOperaciones: String = "", advisors: [String] = [], operadores: [String] = [], outsource: [String] = [], agenticos: [String] = [], coordinador: String = "") {
        self.headOperaciones = headOperaciones; self.advisors = advisors; self.operadores = operadores
        self.outsource = outsource; self.agenticos = agenticos; self.coordinador = coordinador
    }

    public static let maxAdvisors = 2, maxOperadores = 2

    public var coordinadorEfectivo: String { coordinador.isEmpty ? headOperaciones : coordinador }

    /// Quita vacíos y espacios sobrantes.
    public func limpia() -> Jerarquia {
        func l(_ a: [String]) -> [String] { a.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty } }
        return Jerarquia(headOperaciones: headOperaciones.trimmingCharacters(in: .whitespacesAndNewlines), advisors: l(advisors), operadores: l(operadores),
                         outsource: l(outsource), agenticos: l(agenticos), coordinador: coordinador.trimmingCharacters(in: .whitespacesAndNewlines))
    }

    /// Errores que impiden guardar.
    public func errores() -> [ErrorOrganizacion] {
        let j = limpia()
        var e: [ErrorOrganizacion] = []
        if j.advisors.count > Self.maxAdvisors { e.append(.demasiadosAdvisors) }
        if j.operadores.count > Self.maxOperadores { e.append(.demasiadosOperadores) }
        if !j.outsource.isEmpty && j.coordinadorEfectivo.isEmpty { e.append(.outsourceSinCoordinador) }
        return e
    }

    /// Avisos que no impiden guardar (un departamento recién creado aún no tiene gente).
    public func faltantes() -> [String] {
        let j = limpia()
        var f: [String] = []
        if j.headOperaciones.isEmpty { f.append("Head of Operations") }
        if j.advisors.isEmpty { f.append("un advisor") }
        if j.operadores.isEmpty && j.outsource.isEmpty { f.append("operadores u outsource") }
        return f
    }

    /// Todas las personas (sin repetir), en orden de la jerarquía.
    public var personas: [String] {
        var vistas = Set<String>(), r: [String] = []
        for n in [headOperaciones] + advisors + operadores + outsource + agenticos where !n.isEmpty && !vistas.contains(n) { vistas.insert(n); r.append(n) }
        return r
    }
}

public struct FichaDepartamento: Codable, Identifiable, Sendable, Equatable {
    public var id: String
    public var nombre: String
    public var descripcion: String
    public var jerarquia: Jerarquia
    /// Páginas de su sección en la barra lateral, en orden.
    public var paginas: [String]
    public var apps: [AppID]
    public var archivado: Bool

    public init(id: String, nombre: String, descripcion: String = "", jerarquia: Jerarquia = Jerarquia(), paginas: [String] = ["Overview"], apps: [AppID] = [], archivado: Bool = false) {
        self.id = id; self.nombre = nombre; self.descripcion = descripcion; self.jerarquia = jerarquia
        self.paginas = paginas; self.apps = apps; self.archivado = archivado
    }

    public var departamento: Departamento { Departamento(id, nombre: nombre) }
    /// Quién dirige: el primer advisor; si no hay, el Head of Operations.
    public var dirige: String? { jerarquia.advisors.first ?? (jerarquia.headOperaciones.isEmpty ? nil : jerarquia.headOperaciones) }
    public var equipo: [String] { jerarquia.operadores + jerarquia.outsource.map { "\($0) (outsource)" } + jerarquia.agenticos.map { "\($0) (agéntico)" } }
    public var personas: Int { Set(jerarquia.limpia().personas).count - jerarquia.limpia().agenticos.count }
}

public struct Organizacion: Codable, Sendable, Equatable {
    public var departamentos: [FichaDepartamento]
    public init(departamentos: [FichaDepartamento]) { self.departamentos = departamentos }

    public var activos: [FichaDepartamento] { departamentos.filter { !$0.archivado } }
    public var archivados: [FichaDepartamento] { departamentos.filter(\.archivado) }
    public func ficha(_ id: String) -> FichaDepartamento? { departamentos.first { $0.id == id } }
    public func activo(_ d: Departamento) -> Bool { ficha(d.id).map { !$0.archivado } ?? false }
    /// El departamento con su nombre vigente.
    public func vigente(_ d: Departamento) -> Departamento { ficha(d.id)?.departamento ?? d }
    public var espacios: [EspacioDeTrabajo] { [.direccion] + activos.map { .departamento($0.departamento) } }

    // MARK: Cambios (solo el CEO)

    /// Crea un departamento vacío (sin gente; una página «Overview»). Devuelve su ficha.
    @discardableResult
    public mutating func crear(nombre: String, por quien: Persona) throws -> FichaDepartamento {
        guard quien.rol == .ceo else { throw ErrorOrganizacion.soloCEO }
        let n = nombre.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !n.isEmpty else { throw ErrorOrganizacion.nombreVacio }
        guard !activos.contains(where: { $0.nombre.compare(n, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame }) else { throw ErrorOrganizacion.nombreRepetido }
        var id = Self.slug(n), i = 2
        while ficha(id) != nil { id = "\(Self.slug(n))-\(i)"; i += 1 }
        let f = FichaDepartamento(id: id, nombre: n)
        departamentos.append(f)
        return f
    }

    public mutating func guardar(_ f: FichaDepartamento, por quien: Persona) throws {
        guard quien.rol == .ceo else { throw ErrorOrganizacion.soloCEO }
        var f = f
        f.nombre = f.nombre.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !f.nombre.isEmpty else { throw ErrorOrganizacion.nombreVacio }
        guard !activos.contains(where: { $0.id != f.id && $0.nombre.compare(f.nombre, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame }) else { throw ErrorOrganizacion.nombreRepetido }
        if let e = f.jerarquia.errores().first { throw e }
        f.jerarquia = f.jerarquia.limpia()
        f.paginas = f.paginas.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
        if f.paginas.isEmpty { f.paginas = ["Overview"] }
        guard let i = departamentos.firstIndex(where: { $0.id == f.id }) else { throw ErrorOrganizacion.noExiste }
        departamentos[i] = f
    }

    /// Archivar no borra nada: el departamento sale de la barra y del menú de workspaces y se puede restaurar.
    public mutating func archivar(_ id: String, _ archivado: Bool = true, por quien: Persona) throws {
        guard quien.rol == .ceo else { throw ErrorOrganizacion.soloCEO }
        guard let i = departamentos.firstIndex(where: { $0.id == id }) else { throw ErrorOrganizacion.noExiste }
        departamentos[i].archivado = archivado
    }

    static func slug(_ s: String) -> String {
        let base = s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: .init(identifier: "es")).lowercased()
        let r = base.map { $0.isLetter || $0.isNumber ? String($0) : "-" }.joined().split(separator: "-").joined(separator: "-")
        return r.isEmpty ? "departamento" : r
    }

    // MARK: Organizaciones iniciales

    /// Los ocho departamentos de base. En la cuenta real, sin personas (las pone el CEO); en la de prueba, con el equipo de ejemplo.
    public static func inicial(conEjemplo: Bool) -> Organizacion {
        func j(_ head: String, _ adv: [String], _ ops: [String], _ out: [String] = [], _ ag: [String] = []) -> Jerarquia {
            conEjemplo ? Jerarquia(headOperaciones: head, advisors: adv, operadores: ops, outsource: out, agenticos: ag) : Jerarquia()
        }
        let h = "Elena"
        let fichas: [FichaDepartamento] = [
            .init(id: "consulting", nombre: "Consulting", descripcion: "Business Model Canvas, organigrama, costos y utilidad bruta, mapa de oportunidades",
                  jerarquia: j(h, ["Luis"], ["Marco", "Laura"]), paginas: Departamento.consulting.paginas, apps: [.canvas]),
            .init(id: "creativity", nombre: "Creativity", descripcion: "Radar y catálogo de winners, tablero pilares × ángulos, planificador de eventos",
                  jerarquia: j(h, ["Ana"], ["Sofía", "Diego"]), paginas: Departamento.creativity.paginas, apps: [.winners, .eventos, .comunidad]),
            .init(id: "branding", nombre: "Branding", descripcion: "Moodboards, creadores por link con formatos ideales, marcas aliadas; territorio, voz y sistema visual",
                  jerarquia: j(h, ["Carla"], ["Sofía"]), paginas: Departamento.branding.paginas, apps: [.moodboards, .creadores]),
            .init(id: "graphicDesign", nombre: "Graphic design", descripcion: "Figma, assets con IA, revisión sobre la pieza (sin ícono propio todavía)",
                  jerarquia: j(h, ["Diego"], ["Paula"]), paginas: Departamento.graphicDesign.paginas, apps: []),
            .init(id: "videoEditing", nombre: "Video editing", descripcion: "Editor de reels, subtítulos, derivadas, revisión por segundo",
                  jerarquia: j(h, ["Luis"], ["Tomás"]), paginas: Departamento.videoEditing.paginas, apps: [.editorReels]),
            .init(id: "marketing", nombre: "Marketing", descripcion: "Mis anuncios, competencia, noticias e innovación, Estudio con stickers y programación, calculadora de adquisición",
                  jerarquia: j(h, ["Laura"], ["Marco"]), paginas: Departamento.marketing.paginas, apps: [.competencia, .noticias, .estudio, .calculadora]),
            .init(id: "sales", nombre: "Sales", descripcion: "Lotes de outbound, llamadas con brief del agente y comisiones",
                  jerarquia: j(h, ["Valeria"], ["Mateo", "Renata"], [], ["Nico"]), paginas: Departamento.sales.paginas, apps: [.outbound]),
            .init(id: "automatizaciones", nombre: "Automatizaciones y AI", descripcion: "Flujos, agentes y su costo contra el tope; tiempo que se ahorra",
                  jerarquia: j(h, ["Andrés"], ["Iván"]), paginas: Departamento.automatizaciones.paginas, apps: []),
        ]
        return Organizacion(departamentos: fichas)
    }
}
