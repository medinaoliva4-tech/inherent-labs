import Foundation

// MARK: - Contrato con el servidor

/// La interfaz solo habla con este protocolo. Hoy lo cumple `DatosDeEjemplo`; mañana el servidor (plan 18).
public protocol FuenteDeDatos: Sendable {
    func sesion() async throws -> Sesion
    func overview(para persona: Persona, en espacio: EspacioDeTrabajo) async throws -> DatosOverview
}

public struct Sesion: Sendable {
    public var persona: Persona
    /// Otras personas con las que se puede entrar en modo de prueba (cambiar de usuario).
    public var personasDePrueba: [Persona]
    public init(persona: Persona, personasDePrueba: [Persona]) { self.persona = persona; self.personasDePrueba = personasDePrueba }
}

public struct BloqueDelDia: Sendable, Identifiable, Hashable {
    public var id: String { titulo }
    public var titulo: String
    public var inicio: Double   // hora decimal (10.0 = 10:00)
    public var fin: Double
    public init(_ titulo: String, _ inicio: Double, _ fin: Double) { self.titulo = titulo; self.inicio = inicio; self.fin = fin }
}

public struct ResumenProyecto: Sendable, Identifiable, Hashable {
    public var id: String { nombre }
    public var nombre: String
    public var cliente: String
    public var avance: Double
    /// Solo se marca cuando hay urgencia (naranja) o bloqueo (rojo).
    public var alerta: String?
    public var bloqueado: Bool
    public init(_ nombre: String, _ cliente: String, _ avance: Double, alerta: String? = nil, bloqueado: Bool = false) {
        self.nombre = nombre; self.cliente = cliente; self.avance = avance; self.alerta = alerta; self.bloqueado = bloqueado
    }
}

public struct ArchivoReciente: Sendable, Identifiable, Hashable {
    public enum Tipo: String, Sendable { case documento, imagen, video }
    public var id: String { nombre }
    public var nombre: String
    public var tipo: Tipo
    /// Imagen de ejemplo en Recursos/imagenes (sin extensión).
    public var imagen: String?
    public init(_ nombre: String, _ tipo: Tipo, imagen: String? = nil) { self.nombre = nombre; self.tipo = tipo; self.imagen = imagen }
}

public struct Contacto: Sendable, Identifiable, Hashable {
    public var id: String { nombre }
    public var nombre: String
    public var noLeidos: Int
    public var colores: (UInt32, UInt32)
    public var esAgentico: Bool
    public init(_ nombre: String, _ noLeidos: Int, _ colores: (UInt32, UInt32), esAgentico: Bool = false) {
        self.nombre = nombre; self.noLeidos = noLeidos; self.colores = colores; self.esAgentico = esAgentico
    }
    public static func == (a: Contacto, b: Contacto) -> Bool { a.nombre == b.nombre && a.noLeidos == b.noLeidos }
    public func hash(into h: inout Hasher) { h.combine(nombre) }
}

public struct AgenteTrabajando: Sendable, Hashable {
    public var titulo: String
    public var paso: Int
    public var pasos: Int
    public var accion: String
    public var esperaPermiso: Bool
    public init(titulo: String, paso: Int, pasos: Int, accion: String, esperaPermiso: Bool) {
        self.titulo = titulo; self.paso = paso; self.pasos = pasos; self.accion = accion; self.esperaPermiso = esperaPermiso
    }
}

public struct DatosOverview: Sendable {
    public var fecha: String
    public var resumen: String
    public var saludo: String
    // Hoy (anillos)
    public var tareasHechas: Int, tareasTotal: Int
    public var horasAvance: Double
    public var aprobacionesHechas: Int, aprobacionesTotal: Int
    public var reunionesHechas: Int = 0, reunionesTotal: Int = 0
    // Calendario
    public var ahora: Double
    public var bloques: [BloqueDelDia]
    public var eventoActual: (titulo: String, lugar: String)
    // Ventas
    public var ventasTotal: Double
    public var ventasNota: String
    public var ventasPorDia: [(dia: String, valor: Double)]
    public var tareas: [Tarea]
    public var proyectos: [ResumenProyecto]
    public var archivos: [ArchivoReciente]
    public var contactos: [Contacto]
    public var agente: AgenteTrabajando
    public var documento: (titulo: String, version: String)
    /// Contadores de la barra lateral por `Pagina.id`.
    public var contadores: [String: String]
    public var notificaciones: Int
    public var tiempoTarea: String
    public var tiempoSegundos: Double
}

// MARK: - Datos de ejemplo (reproducen Figma R1, R11 y R11b)

public struct DatosDeEjemplo: FuenteDeDatos {
    public var personaInicial: String
    public init(persona: String = "rodrigo") { personaInicial = persona }

    public static let rodrigo = Persona(id: "rodrigo", nombre: "Rodrigo", nombreCompleto: "Rodrigo Medina", correo: "rodrigo@inherentlabs.com", rol: .ceo)
    /// La persona de la cuenta real.
    public static let propia = Persona(id: "propia", nombre: "Rodrigo", nombreCompleto: "Rodrigo Medina", rol: .ceo)
    /// La persona principal de la cuenta de prueba: sin nombre de nadie.
    public static let demo = Persona(id: "prueba", nombre: "Prueba", nombreCompleto: "Cuenta de prueba", correo: "datos de ejemplo", rol: .ceo)
    public static var personasDeLaPrueba: [Persona] { [demo, ana, luis] }
    public static let ana = Persona(id: "ana", nombre: "Ana", nombreCompleto: "Ana Torres", correo: "ana@inherentlabs.com", rol: .operador, jefe: "luis",
                                    espacios: [.departamento(.marketing), .departamento(.branding), .departamento(.graphicDesign)],
                                    apps: [.planificador, .estudio, .moodboards, .competencia, .outbound])
    public static let luis = Persona(id: "luis", nombre: "Luis", nombreCompleto: "Luis Herrera", correo: "luis@inherentlabs.com", rol: .advisor, jefe: "rodrigo",
                                     espacios: [.departamento(.consulting)], apps: [.canvas, .calculadora, .planificador])
    public static let personas = [rodrigo, ana, luis]

    public func sesion() async throws -> Sesion {
        Sesion(persona: Self.personas.first { $0.id == personaInicial } ?? Self.rodrigo, personasDePrueba: Self.personas)
    }

    public func overview(para p: Persona, en espacio: EspacioDeTrabajo) async throws -> DatosOverview { Self.overview(para: p) }

    /// Síncrono para vistas previas, capturas y pruebas.
    public static func overview(para p: Persona) -> DatosOverview {
        let azulL: (UInt32, UInt32) = (0x6B99D9, 0x3361A6), gris: (UInt32, UInt32) = (0x9E998F, 0x615E57)
        let azulN: (UInt32, UInt32) = (0x4D73B2, 0x214073), grisM: (UInt32, UInt32) = (0xB2AD9E, 0x736E61), azulS: (UInt32, UInt32) = (0x80B8F2, 0x4080CC)
        return DatosOverview(
            fecha: "Martes 1 de diciembre",
            resumen: "3 tareas vencen hoy · 2 aprobaciones te esperan",
            saludo: p.id == demo.id ? "Buenos días" : "Buenos días, \(p.nombre)",
            tareasHechas: 5, tareasTotal: 9, horasAvance: 0.78, aprobacionesHechas: 1, aprobacionesTotal: 3, reunionesHechas: 1, reunionesTotal: 3,
            ahora: 10 + 32.0 / 60,
            bloques: [BloqueDelDia("Revisión", 10, 11), BloqueDelDia("Campaña", 12.5, 14), BloqueDelDia("Rodaje NAO", 15, 16.5)],
            eventoActual: ("Revisión de contenido", "Cerantola · Sala de reuniones"),
            ventasTotal: 48_000, ventasNota: "últimos 7 días · +12 % vs. semana pasada",
            ventasPorDia: [("Mi", 52), ("Ju", 66), ("Vi", 43), ("Sá", 13), ("Do", 5), ("Lu", 78), ("Hoy", 65)],
            tareas: [
                Tarea(titulo: "Aprobar guion del reel", origen: "Cerantola · Contenido Q1", responsable: p.nombre, hecha: true),
                Tarea(titulo: "Shot list de la sesión", origen: "NAO · Rodaje", responsable: p.nombre, etiqueta: "Hoy"),
                Tarea(titulo: "Responder brief de AKAI", origen: "AKAI · Estrategia", responsable: p.nombre),
                Tarea(titulo: "Aprobar lote de correos", origen: "Ventas · Outbound diciembre", responsable: p.nombre),
            ],
            proyectos: [
                ResumenProyecto("Lanzamiento de temporada", "Cerantola", 0.75),
                ResumenProyecto("Contenido Q1", "NAO", 0.40, alerta: "Atrasado 2 días"),
                ResumenProyecto("Outbound de diciembre", "AKAI", 0.30),
            ],
            archivos: [
                ArchivoReciente("Estrategia Q1 · Cerantola", .documento),
                ArchivoReciente("Moodboard de temporada", .imagen, imagen: "moodboard-01-muro-terracota"),
                ArchivoReciente("Reel · manos del chef", .video, imagen: "reel-01-manos-chef"),
            ],
            contactos: [Contacto("Lucía", 2, azulL), Contacto("Ana", 1, gris), Contacto("NAO", 1, azulN), Contacto("Marco", 0, grisM), Contacto("Sofía", 0, azulS)],
            agente: AgenteTrabajando(titulo: "Contenido · Cerantola", paso: 3, pasos: 12, accion: "redactando captions", esperaPermiso: true),
            documento: ("Tono de Cerantola", "Versión 4 · actualizada hoy"),
            contadores: [
                Pagina.proyectosEmpresa.id: "12", Pagina.clientes.id: "8", Pagina.departamentos.id: "8",
                Pagina.tareas.id: "9", Pagina.calendario.id: "3 hoy", Pagina.archivos.id: "132", Pagina.proyectos.id: "4",
                Pagina.timeTracker.id: "6 h 12", Pagina.mensajes.id: "4", Pagina.productos.id: "14", Pagina.agentes.id: "2 trabajando",
            ],
            notificaciones: 3, tiempoTarea: "Brief Cerantola", tiempoSegundos: 5048
        )
    }
}
