import Foundation

/// Las dos cuentas locales mientras no hay servidor. Cada una guarda sus datos en su propia carpeta.
/// Las llaves de API del Llavero son del Mac y las comparten las dos.
public enum Cuenta: String, Codable, CaseIterable, Sendable {
    /// La cuenta de verdad: empieza vacía.
    case real
    /// Trae los datos de ejemplo (usuarios, clientes y Overview lleno).
    case prueba

    public var nombre: String { self == .real ? "Rodrigo Medina · CEO" : "Cuenta de prueba" }
    public var detalle: String { self == .real ? "Tu cuenta" : "Datos de ejemplo" }
    public var persona: Persona { self == .real ? DatosDeEjemplo.propia : DatosDeEjemplo.demo }
    public var personasDePrueba: [Persona] { self == .real ? [] : DatosDeEjemplo.personasDeLaPrueba }
    public var clientesIniciales: [String] { self == .real ? ["Interno · Inherent labs"] : ["Interno · Inherent labs", "Cerantola", "NAO", "AKAI"] }

    public func overview(para p: Persona, ahora: Date = Date()) -> DatosOverview {
        self == .real ? DatosVacios.overview(para: p, ahora: ahora) : DatosDeEjemplo.overview(para: p)
    }
}

/// Dónde vive cada cosa en el disco.
public struct Cuentas: Sendable {
    public let base: URL
    public init(base: URL) { self.base = base }
    public func carpeta(_ c: Cuenta) -> URL { base.appendingPathComponent("cuentas").appendingPathComponent(c.rawValue) }
    public func estado(_ c: Cuenta) -> URL { carpeta(c).appendingPathComponent("estado.json") }
    public func chat(_ c: Cuenta) -> URL { carpeta(c).appendingPathComponent("chat.json") }
    /// Carpeta de datos del motor (historial de chats, cambios, reglas).
    public func motor(_ c: Cuenta) -> URL { carpeta(c).appendingPathComponent("motor") }

    private var marca: URL { base.appendingPathComponent("cuenta.txt") }
    /// La cuenta abierta; la real si no se ha elegido otra.
    public var activa: Cuenta { (try? String(contentsOf: marca, encoding: .utf8)).flatMap { Cuenta(rawValue: $0.trimmingCharacters(in: .whitespacesAndNewlines)) } ?? .real }
    public func elegir(_ c: Cuenta) throws {
        try FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
        try c.rawValue.write(to: marca, atomically: true, encoding: .utf8)
    }

    /// Lo guardado antes de que hubiera cuentas eran pruebas: pasa (sin borrarse) a la cuenta de prueba. Solo una vez.
    public func migrar() throws {
        let fm = FileManager.default
        guard !fm.fileExists(atPath: base.appendingPathComponent("cuentas").path) else { return }
        try fm.createDirectory(at: carpeta(.prueba), withIntermediateDirectories: true)
        try fm.createDirectory(at: carpeta(.real), withIntermediateDirectories: true)
        for n in ["estado.json", "chat.json", "motor"] {
            let viejo = base.appendingPathComponent(n)
            if fm.fileExists(atPath: viejo.path) { try fm.moveItem(at: viejo, to: carpeta(.prueba).appendingPathComponent(n)) }
        }
    }
}

/// La cuenta real antes de que el usuario cree nada.
public struct DatosVacios: FuenteDeDatos {
    public init() {}
    public func sesion() async throws -> Sesion { Sesion(persona: DatosDeEjemplo.propia, personasDePrueba: []) }
    public func overview(para p: Persona, en espacio: EspacioDeTrabajo) async throws -> DatosOverview { Self.overview(para: p) }

    public static func overview(para p: Persona, ahora: Date = Date()) -> DatosOverview {
        let f = DateFormatter(); f.locale = Locale(identifier: "es_MX"); f.dateFormat = "EEEE d 'de' MMMM"
        let dia = f.string(from: ahora).replacingOccurrences(of: ",", with: "")
        let c = Calendar.current.dateComponents([.hour, .minute], from: ahora), h = c.hour ?? 9
        let saludo = h >= 5 && h < 12 ? "Buenos días" : (h >= 12 && h < 19 ? "Buenas tardes" : "Buenas noches")
        var d = DatosOverview(
            fecha: dia.prefix(1).uppercased() + dia.dropFirst(), resumen: "", saludo: "\(saludo), \(p.nombre)",
            tareasHechas: 0, tareasTotal: 0, horasAvance: 0, aprobacionesHechas: 0, aprobacionesTotal: 0,
            ahora: Double(h) + Double(c.minute ?? 0) / 60, bloques: [], eventoActual: ("", ""),
            ventasTotal: 0, ventasNota: "", ventasPorDia: [], tareas: [], proyectos: [], archivos: [], contactos: [],
            agente: AgenteTrabajando(titulo: "", paso: 0, pasos: 0, accion: "", esperaPermiso: false),
            documento: ("", ""), contadores: [:], notificaciones: 0, tiempoTarea: "", tiempoSegundos: 0)
        d.contarTareas()
        return d
    }
}

extension DatosOverview {
    /// Cifras y resumen calculados de las tareas que existen (cuenta real).
    public mutating func contarTareas() {
        tareasTotal = tareas.count
        tareasHechas = tareas.filter(\.hecha).count
        let n = tareasTotal - tareasHechas
        resumen = tareasTotal == 0 ? "Aún no tienes tareas" : (n == 0 ? "Todo al día" : "\(n) \(n == 1 ? "tarea pendiente" : "tareas pendientes")")
        contadores[Pagina.tareas.id] = n > 0 ? "\(n)" : nil
    }
}
