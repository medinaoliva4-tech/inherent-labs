import Foundation

// MARK: - «Mi trabajo»: tareas, proyectos y calendario comparten los mismos datos.

public enum EstadoTarea: String, Codable, CaseIterable, Sendable, Identifiable {
    case porHacer, enCurso, enRevision, terminada
    public var id: String { rawValue }
    public var nombre: String {
        switch self {
        case .porHacer: "Por hacer"
        case .enCurso: "En curso"
        case .enRevision: "En revisión"
        case .terminada: "Terminado"
        }
    }
}

public enum Prioridad: Int, Codable, CaseIterable, Sendable, Identifiable, Comparable {
    case ninguna = 0, baja, media, alta, urgente
    public var id: Int { rawValue }
    public var nombre: String {
        switch self {
        case .ninguna: "Sin prioridad"
        case .baja: "Baja"
        case .media: "Media"
        case .alta: "Alta"
        case .urgente: "Urgente"
        }
    }
    public static func < (a: Prioridad, b: Prioridad) -> Bool { a.rawValue < b.rawValue }
}

public struct Subtarea: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    public var titulo: String
    public var hecha: Bool
    public init(_ titulo: String, hecha: Bool = false) { id = UUID(); self.titulo = titulo; self.hecha = hecha }
}

public struct Proyecto: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    public var nombre: String
    public var cliente: String
    public var responsable: String
    public var vence: Date?
    /// La dirección del proyecto: qué se quiere lograr y con qué criterio.
    public var objetivo: String
    public var kpi: String
    public var kpiActual: Double
    public var kpiMeta: Double
    public init(nombre: String, cliente: String = "", responsable: String = "", vence: Date? = nil, objetivo: String = "", kpi: String = "", kpiActual: Double = 0, kpiMeta: Double = 0) {
        id = UUID(); self.nombre = nombre; self.cliente = cliente; self.responsable = responsable; self.vence = vence
        self.objetivo = objetivo; self.kpi = kpi; self.kpiActual = kpiActual; self.kpiMeta = kpiMeta
    }
    public var titulo: String { cliente.isEmpty ? nombre : "\(cliente) · \(nombre)" }
}

public enum SaludProyecto: String, Sendable {
    case sinTareas = "Sin tareas", enTiempo = "En tiempo", enRiesgo = "En riesgo", atrasado = "Atrasado"
    case porAprobar = "Espera aprobación", terminado = "Terminado"
}

public struct Evento: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    public var titulo: String
    public var inicio: Date
    public var fin: Date
    public var lugar: String
    public var enlace: String
    public var proyecto: UUID?
    public init(titulo: String, inicio: Date, fin: Date, lugar: String = "", enlace: String = "", proyecto: UUID? = nil) {
        id = UUID(); self.titulo = titulo; self.inicio = inicio; self.fin = max(fin, inicio.addingTimeInterval(900))
        self.lugar = lugar; self.enlace = enlace; self.proyecto = proyecto
    }
}

public enum GrupoFecha: String, CaseIterable, Sendable, Identifiable {
    case vencidas = "Vencidas", hoy = "Hoy", semana = "Próximos 7 días", despues = "Más adelante", sinFecha = "Sin fecha", terminadas = "Terminadas"
    public var id: String { rawValue }
}

public enum Plan {
    public static func grupo(_ t: Tarea, ahora: Date, calendario c: Calendar = .current) -> GrupoFecha {
        if t.hecha { return .terminadas }
        guard let f = t.fecha else { return .sinFecha }
        let dias = c.dateComponents([.day], from: c.startOfDay(for: ahora), to: c.startOfDay(for: f)).day ?? 0
        if dias < 0 { return .vencidas }
        if dias == 0 { return .hoy }
        return dias <= 7 ? .semana : .despues
    }

    /// Orden dentro de un grupo: lo más urgente primero y luego lo que vence antes.
    public static func ordenar(_ l: [Tarea]) -> [Tarea] {
        l.enumerated().sorted { a, b in
            let (x, y) = (a.element, b.element)
            if x.prioridad != y.prioridad { return x.prioridad > y.prioridad }
            let (fx, fy) = (x.fecha ?? .distantFuture, y.fecha ?? .distantFuture)
            return fx != fy ? fx < fy : a.offset < b.offset
        }.map(\.element)
    }

    public static func avance(_ tareas: [Tarea]) -> Double {
        tareas.isEmpty ? 0 : Double(tareas.filter(\.hecha).count) / Double(tareas.count)
    }

    public static func salud(_ p: Proyecto, tareas: [Tarea], ahora: Date, calendario c: Calendar = .current) -> SaludProyecto {
        if tareas.isEmpty { return .sinTareas }
        if tareas.allSatisfy(\.hecha) { return .terminado }
        if let v = p.vence, c.startOfDay(for: v) < c.startOfDay(for: ahora) { return .atrasado }
        if tareas.contains(where: { grupo($0, ahora: ahora, calendario: c) == .vencidas }) { return .enRiesgo }
        if tareas.contains(where: { $0.estado == .enRevision }) { return .porAprobar }
        return .enTiempo
    }

    /// Escribir rápido: «Mandar propuesta mañana !alta #nao @ana».
    /// La fecha solo se toma si va al final, para no comerse palabras del título.
    public static func leer(_ texto: String, ahora: Date, proyectos: [Proyecto] = [], personas: [String] = [], calendario c: Calendar = .current)
        -> (titulo: String, fecha: Date?, prioridad: Prioridad, proyecto: UUID?, responsable: String?) {
        func plano(_ s: String) -> String { s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "es")) }
        var palabras: [String] = [], prioridad = Prioridad.ninguna, proyecto: UUID?, responsable: String?
        for p in texto.split(separator: " ").map(String.init) {
            let q = plano(p)
            if q.hasPrefix("!"), q.count > 1 || p == "!" {
                switch q.dropFirst() {
                case "urgente", "!!": prioridad = .urgente
                case "alta", "!", "": prioridad = .alta
                case "media": prioridad = .media
                case "baja": prioridad = .baja
                default: palabras.append(p)
                }
            } else if q.hasPrefix("#"), q.count > 1,
                      let m = proyectos.first(where: { plano($0.cliente + $0.nombre).replacingOccurrences(of: " ", with: "").contains(q.dropFirst()) }) {
                proyecto = m.id
            } else if q.hasPrefix("@"), q.count > 1, let m = personas.first(where: { plano($0).hasPrefix(q.dropFirst()) }) {
                responsable = m
            } else {
                palabras.append(p)
            }
        }
        var fecha: Date?
        if palabras.count > 1, let ultima = palabras.last.map(plano) {
            let hoy = c.startOfDay(for: ahora)
            let dias = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"]
            var salto: Int?
            if ultima == "hoy" { salto = 0 }
            else if ultima == "manana" { salto = 1 }
            else if let i = dias.firstIndex(of: ultima) {
                let d = (i + 1 - c.component(.weekday, from: hoy) + 7) % 7
                salto = d == 0 ? 7 : d
            }
            if let salto { fecha = c.date(byAdding: .day, value: salto, to: hoy); palabras.removeLast() }
        }
        return (palabras.joined(separator: " "), fecha, prioridad, proyecto, responsable)
    }

    /// «Hoy», «Mañana», «Ayer», «vie 12 dic».
    public static func etiqueta(_ f: Date, ahora: Date, calendario c: Calendar = .current) -> String {
        let d = c.dateComponents([.day], from: c.startOfDay(for: ahora), to: c.startOfDay(for: f)).day ?? 0
        switch d {
        case 0: return "Hoy"
        case 1: return "Mañana"
        case -1: return "Ayer"
        default:
            let df = DateFormatter(); df.locale = Locale(identifier: "es"); df.calendar = c; df.timeZone = c.timeZone
            df.setLocalizedDateFormatFromTemplate("EEEdMMM")
            return df.string(from: f)
        }
    }

    /// Eventos que se enciman se reparten en columnas: (columna, columnas del grupo).
    public static func columnas(_ eventos: [Evento]) -> [UUID: (col: Int, de: Int)] {
        var r: [UUID: (col: Int, de: Int)] = [:]
        var grupo: [(Evento, Int)] = [], libres: [Date] = [], tope = Date.distantPast
        func cerrar() { for (e, i) in grupo { r[e.id] = (i, libres.count) }; grupo = []; libres = [] }
        for e in eventos.sorted(by: { $0.inicio != $1.inicio ? $0.inicio < $1.inicio : $0.fin > $1.fin }) {
            if e.inicio >= tope { cerrar() }
            if let i = libres.firstIndex(where: { $0 <= e.inicio }) { libres[i] = e.fin; grupo.append((e, i)) }
            else { libres.append(e.fin); grupo.append((e, libres.count - 1)) }
            tope = max(tope, e.fin)
        }
        cerrar()
        return r
    }
}

// MARK: - Ejemplos (solo la cuenta de prueba; la real empieza vacía)

public enum SemillaTrabajo {
    public static func llenar(tareas base: [Tarea], persona: String, ahora: Date, calendario c: Calendar = .current)
        -> (tareas: [Tarea], proyectos: [Proyecto], eventos: [Evento], tiempo: TimeTracker) {
        let hoy = c.startOfDay(for: ahora)
        func dia(_ d: Int) -> Date { c.date(byAdding: .day, value: d, to: hoy) ?? hoy }
        func hora(_ d: Int, _ h: Int, _ m: Int = 0) -> Date { c.date(bySettingHour: h, minute: m, second: 0, of: dia(d)) ?? hoy }

        let ce = Proyecto(nombre: "Contenido Q1", cliente: "Cerantola", responsable: "Luis", vence: dia(14), objetivo: "Subir las reservas a 40 al mes con comunidad, eventos y creadores. Tono de barrio, luz natural, nada pulido.", kpi: "reservas al mes", kpiActual: 29, kpiMeta: 40)
        let nao = Proyecto(nombre: "Lanzamiento de temporada", cliente: "NAO", responsable: "Ana", vence: dia(21), objetivo: "Presentar la carta nueva como cena de temporada, con creadores invitados.", kpi: "reservas", kpiActual: 18, kpiMeta: 30)
        let akai = Proyecto(nombre: "Eventos de enero", cliente: "AKAI", responsable: "Luis", vence: dia(35), objetivo: "Llenar la cena de lanzamiento: 80 personas y 12 prospectos para Ventas.", kpi: "confirmados", kpiActual: 62, kpiMeta: 80)

        func completar(_ t: Tarea, _ p: Proyecto?, _ f: Date?, _ e: EstadoTarea, _ pr: Prioridad = .ninguna) -> Tarea {
            var t = t; t.proyecto = p?.id; t.fecha = f; t.estado = e; t.prioridad = pr; t.etiqueta = nil; return t
        }
        var tareas: [Tarea] = base.enumerated().map { i, t in
            switch i {
            case 0: completar(t, ce, dia(0), .terminada)
            case 1: completar(t, nao, dia(0), .enCurso, .alta)
            case 2: completar(t, akai, dia(1), .porHacer, .media)
            default: completar(t, nil, dia(0), .enRevision, .alta)
            }
        }
        func nueva(_ titulo: String, _ p: Proyecto, _ quien: String, _ d: Int, _ e: EstadoTarea, _ pr: Prioridad = .ninguna) -> Tarea {
            var t = completar(Tarea(titulo: titulo, origen: p.titulo, responsable: quien), p, dia(d), e, pr)
            t.escalaA = p.responsable
            return t
        }
        var carrusel = nueva("Carrusel del menú de enero", ce, persona, 2, .enCurso, .alta)
        carrusel.kpi = "reservas al mes"; carrusel.terminadoCuando = "6 láminas aprobadas por el cliente"
        carrusel.subtareas = [Subtarea("Elegir fotos", hecha: true), Subtarea("Textos de cada lámina", hecha: true), Subtarea("Revisión de marca")]
        tareas += [
            carrusel,
            nueva("Reel «Hecho hoy» · corte 2", ce, "Diego", 3, .enRevision, .media),
            nueva("Calendario de enero · 12 piezas", ce, persona, -1, .porHacer, .urgente),
            nueva("Confirmar creadores invitados", nao, persona, 4, .porHacer),
            nueva("Moodboard de la cena", nao, "Carla", -2, .terminada),
            nueva("Página de reservas del evento", akai, persona, 9, .porHacer, .baja),
            nueva("Lista de invitados", akai, "Luis", 6, .enCurso),
        ]

        let eventos = [
            Evento(titulo: "Revisión de contenido", inicio: hora(0, 10), fin: hora(0, 11), lugar: "Sala de reuniones", proyecto: ce.id),
            Evento(titulo: "Campaña de temporada", inicio: hora(0, 12, 30), fin: hora(0, 14), proyecto: nao.id),
            Evento(titulo: "Rodaje NAO", inicio: hora(0, 15), fin: hora(0, 16, 30), lugar: "Cocina NAO", proyecto: nao.id),
            Evento(titulo: "Brief de AKAI", inicio: hora(1, 9, 30), fin: hora(1, 10, 15), enlace: "https://meet.google.com", proyecto: akai.id),
            Evento(titulo: "Equipo · semana", inicio: hora(2, 9), fin: hora(2, 10)),
            Evento(titulo: "Cerantola · resultados", inicio: hora(3, 16), fin: hora(3, 17), proyecto: ce.id),
        ]

        var tiempo = TimeTracker()
        let bloques: [(Int, Int, Int, Int, Int, String)] = [
            (-4, 9, 0, 12, 0, "Calendario de enero"), (-3, 8, 30, 13, 0, "Shot list de la sesión"), (-3, 14, 0, 16, 30, "Moodboard de la cena"),
            (-2, 9, 0, 11, 45, "Carrusel del menú"), (-1, 10, 0, 15, 0, "Reel «Hecho hoy»"), (0, 8, 10, 9, 40, "Brief Cerantola"),
        ]
        for (d, h1, m1, h2, m2, t) in bloques where hora(d, h2, m2) <= ahora.addingTimeInterval(-5100) {
            tiempo.iniciar(t, ahora: hora(d, h1, m1)); tiempo.detener(ahora: hora(d, h2, m2))
        }
        tiempo.iniciar("Brief Cerantola", ahora: ahora.addingTimeInterval(-5048))
        return (tareas, [ce, nao, akai], eventos, tiempo)
    }
}
