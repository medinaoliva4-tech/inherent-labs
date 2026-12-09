import Foundation

// MARK: Mensajes

/// Cuerpo de un agente: una figura peluda con ojos, como las mascotas de equipo. Se elige al crearlo.
public enum FormaAvatar: String, Codable, Sendable, CaseIterable { case cubo, bolita, pildora, hexagono, triangulo }
public struct AvatarAgente: Codable, Sendable, Equatable, Hashable {
    public var forma: FormaAvatar
    /// Color base en 0xRRGGBB.
    public var color: Int
    /// Estilo de ojos, 0...3 (puntos, pastillas, guiño, sorprendido).
    public var ojos: Int
    public init(forma: FormaAvatar = .bolita, color: Int = 0x7B5CF0, ojos: Int = 0) { self.forma = forma; self.color = color; self.ojos = ojos }
    public static let colores: [Int] = [0xF2762E, 0x7B5CF0, 0xE23E8C, 0x2FBF71, 0xF2C230, 0xE04848, 0x3B82F6, 0x14B8A6]
    public static func al_azar() -> AvatarAgente { AvatarAgente(forma: FormaAvatar.allCases.randomElement()!, color: colores.randomElement()!, ojos: Int.random(in: 0...3)) }
}

public enum TipoHilo: String, Codable, Sendable { case directo, grupo, cliente }

public struct MensajeHilo: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    /// Nombre de quien escribe (la persona, un compañero o un agente).
    public var autor: String
    public var texto: String
    public var fecha: Date
    /// Si el mensaje se volvió tarea, cuál.
    public var tarea: UUID?
    /// Nota de voz: duración en segundos y nombre del archivo de audio (en la carpeta de la app).
    public var vozSegundos: Double?
    public var audio: String?
    /// Aviso de llamada («Llamada · 2:14»).
    public var esLlamada: Bool?
    public init(autor: String, texto: String, fecha: Date = Date(), tarea: UUID? = nil, vozSegundos: Double? = nil, audio: String? = nil, esLlamada: Bool? = nil) {
        id = UUID(); self.autor = autor; self.texto = texto; self.fecha = fecha; self.tarea = tarea; self.vozSegundos = vozSegundos; self.audio = audio; self.esLlamada = esLlamada
    }
}

public struct Hilo: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    public var nombre: String
    /// Si el otro lado es un agente, su id. Si no, es una persona del equipo.
    public var agente: UUID?
    public var mensajes: [MensajeHilo]
    public var noLeidos: Int
    public var fijado: Bool
    /// Directo (persona o agente), grupo (personas y agentes) o de cliente.
    public var tipo: TipoHilo?
    /// En un grupo: los agentes que participan, y los nombres de las personas.
    public var agentes: [UUID]?
    public var personas: [String]?
    public var cliente: UUID?
    public init(nombre: String, agente: UUID? = nil, mensajes: [MensajeHilo] = [], noLeidos: Int = 0, fijado: Bool = false) {
        id = UUID(); self.nombre = nombre; self.agente = agente; self.mensajes = mensajes; self.noLeidos = noLeidos; self.fijado = fijado
    }
    public var esGrupo: Bool { tipo == .grupo || tipo == .cliente }
    public var integrantes: Int { 1 + (personas?.count ?? 0) + (agentes?.count ?? 0) + (agente != nil ? 1 : 0) }
    public var ultimo: MensajeHilo? { mensajes.last }
}

// MARK: Agentes

public enum EstadoAgente: String, Codable, Sendable, CaseIterable {
    case libre = "Libre", trabajando = "Trabajando", espera = "Espera tu permiso", pausado = "Pausado"
}

public struct Actividad: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    public var fecha: Date
    public var texto: String
    public var costo: Double
    public init(_ texto: String, costo: Double = 0, fecha: Date = Date()) { id = UUID(); self.fecha = fecha; self.texto = texto; self.costo = costo }
}

public struct Programada: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    public var nombre: String
    /// «Cada día 9:00», «Lunes 8:00»…
    public var cuando: String
    public var instruccion: String
    public var activa: Bool
    public init(_ nombre: String, cuando: String, instruccion: String, activa: Bool = true) {
        id = UUID(); self.nombre = nombre; self.cuando = cuando; self.instruccion = instruccion; self.activa = activa
    }
}

public enum TipoPaso: String, Codable, Sendable { case pensamiento, herramienta, pregunta, respuesta, error }

public struct PasoAgente: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    public var tipo: TipoPaso
    public var texto: String
    public var costo: Double
    public var fecha: Date
    public init(_ tipo: TipoPaso, _ texto: String, costo: Double = 0, fecha: Date = Date()) { id = UUID(); self.tipo = tipo; self.texto = texto; self.costo = costo; self.fecha = Date(timeIntervalSince1970: fecha.timeIntervalSince1970.rounded(.down)) }
}

public enum EstadoCorrida: String, Codable, Sendable { case enCurso = "En curso", lista = "Lista", error = "Error", espera = "Espera permiso", aprobada = "Aprobada", rechazada = "Rechazada" }

/// Una corrida de un agente: lo que pidió alguien (o una programada) y los pasos que dio. Como en Grok, queda en un historial.
public struct Corrida: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    public var titulo: String
    public var origen: String          // «Mensaje», «Tarea», «Programada»
    public var estado: EstadoCorrida
    public var inicio: Date
    public var fin: Date?
    public var pasos: [PasoAgente]
    public var tarea: UUID?
    public var costo: Double { pasos.reduce(0) { $0 + $1.costo } }
    public init(titulo: String, origen: String, tarea: UUID? = nil, inicio: Date = Date()) { id = UUID(); self.titulo = titulo; self.origen = origen; estado = .enCurso; self.inicio = Date(timeIntervalSince1970: inicio.timeIntervalSince1970.rounded(.down)); pasos = []; self.tarea = tarea }
}

/// Un empleado agéntico: como un empleado, con rol, permisos, tope de gasto y una bitácora de lo que hizo.
/// Algo que el empleado hace solo: a una hora, o cada cierto tiempo. `propia` = se la programó él mismo.
public struct Rutina: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    public var nombre: String
    public var instruccion: String
    /// diaria | habiles | semanal | cada
    public var cadencia: String
    public var hora: String
    public var dia: Int
    public var minutos: Int
    public var activa: Bool
    public init(nombre: String, instruccion: String, cadencia: String = "diaria", hora: String = "09:00", dia: Int = 1, minutos: Int = 120, activa: Bool = true) {
        id = UUID(); self.nombre = nombre; self.instruccion = instruccion; self.cadencia = cadencia; self.hora = hora; self.dia = dia; self.minutos = minutos; self.activa = activa
    }
    public var cuando: String {
        let dias = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"]
        switch cadencia {
        case "habiles": return "Lunes a viernes \(hora)"
        case "semanal": return "Cada \(dias[min(max(dia, 0), 6)]) \(hora)"
        case "cada": return minutos % 60 == 0 ? "Cada \(minutos / 60) h" : "Cada \(minutos) min"
        default: return "Cada día \(hora)"
        }
    }
}

/// Lo que distingue a un empleado agéntico de un agente: misión, memoria, rutinas propias y autonomía.
public struct PerfilEmpleado: Codable, Sendable, Equatable {
    /// Lo que la persona describió con sus palabras.
    public var descripcion: String
    public var mision: String
    public var skills: [String]
    /// 1 propone · 2 trabaja y propone lo importante · 3 autonomía completa dentro de su tope.
    public var autonomia: Int
    public var rutinas: [Rutina]
    /// Rutinas que él mismo se programó (las lee del motor).
    public var propias: [Rutina]
    public var pausado: Bool
    /// Palabras clave que sugirió la IA para buscar skills.
    public var sugeridas: [String] = []
    public init(descripcion: String = "", mision: String = "", skills: [String] = [], autonomia: Int = 2, rutinas: [Rutina] = []) {
        self.descripcion = descripcion; self.mision = mision; self.skills = skills; self.autonomia = autonomia; self.rutinas = rutinas; propias = []; pausado = false
    }
}

public struct AgenteIA: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    public var nombre: String
    public var rol: String
    public var departamento: String
    public var instrucciones: String
    public var herramientas: [String]
    public var estado: EstadoAgente
    public var tareaActual: String
    public var topeMensual: Double
    public var gastoMes: Double
    /// Acciones que no hace sin que alguien las apruebe.
    public var pideAprobacion: Bool
    public var programadas: [Programada]
    public var bitacora: [Actividad]
    public var corridas: [Corrida]?
    public var avatar: AvatarAgente?
    /// Hasta cuándo vale el permiso que se le dio (se renueva a mano).
    public var permisoHasta: Date?
    /// nil = agente (skills + instrucciones, responde cuando se le pide). Con perfil = empleado agéntico.
    public var empleado: PerfilEmpleado?
    public init(nombre: String, rol: String, departamento: String = "", instrucciones: String = "", herramientas: [String] = [], topeMensual: Double = 20, pideAprobacion: Bool = true) {
        id = UUID(); self.nombre = nombre; self.rol = rol; self.departamento = departamento; self.instrucciones = instrucciones
        self.herramientas = herramientas; estado = .libre; tareaActual = ""; self.topeMensual = topeMensual; gastoMes = 0
        self.pideAprobacion = pideAprobacion; programadas = []; bitacora = []; corridas = []; permisoHasta = Date(timeIntervalSince1970: (Date().timeIntervalSince1970 + 30 * 86400).rounded(.down))
    }
    public var superoTope: Bool { topeMensual > 0 && gastoMes >= topeMensual }
    public var permisoVigente: Bool { permisoHasta.map { $0 > Date() } ?? true }
    public var usoTope: Double { topeMensual > 0 ? min(1, gastoMes / topeMensual) : 0 }
}

// MARK: Clientes, ventas y finanzas

public enum EtapaCliente: String, Codable, Sendable, CaseIterable { case prospecto = "Prospecto", activo = "Activo", pausado = "Pausado", cerrado = "Cerrado" }

public struct Cliente: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    public var nombre: String
    public var contacto: String
    public var correo: String
    public var etapa: EtapaCliente
    public var servicios: [String]
    /// Lo que se cobra cada mes (iguala).
    public var iguala: Double
    public var notas: String
    public init(nombre: String, contacto: String = "", correo: String = "", etapa: EtapaCliente = .activo, servicios: [String] = [], iguala: Double = 0, notas: String = "") {
        id = UUID(); self.nombre = nombre; self.contacto = contacto; self.correo = correo; self.etapa = etapa; self.servicios = servicios; self.iguala = iguala; self.notas = notas
    }
}

public enum EstadoFactura: String, Codable, Sendable, CaseIterable { case borrador = "Borrador", enviada = "Enviada", pagada = "Pagada", anulada = "Anulada", incobrable = "Incobrable" }

/// Con qué se cobra una factura.
public enum ProveedorPago: String, Codable, Sendable, CaseIterable { case recurrente = "Recurrente", stripe = "Stripe", manual = "Manual" }

public struct Factura: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    public var numero: String
    public var cliente: UUID?
    public var concepto: String
    public var monto: Double
    public var emision: Date
    public var vence: Date
    public var estado: EstadoFactura
    public var pagadaEl: Date?
    /// Link de cobro (Recurrente o Stripe) y el identificador del proveedor, para que el aviso de pago la encuentre.
    public var enlace: String?
    public var proveedor: ProveedorPago?
    public var moneda: String?
    /// Cuándo se le recordó por última vez, para no repetir.
    public var ultimoRecordatorio: Date?
    public init(numero: String, cliente: UUID?, concepto: String, monto: Double, emision: Date = Date(), vence: Date? = nil) {
        id = UUID(); self.numero = numero; self.cliente = cliente; self.concepto = concepto; self.monto = monto; self.emision = emision
        self.vence = vence ?? Calendar.current.date(byAdding: .day, value: 15, to: emision) ?? emision; estado = .borrador; pagadaEl = nil
    }
}

public struct Gasto: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    public var concepto: String
    public var monto: Double
    public var fecha: Date
    public var categoria: String
    public var cliente: UUID?
    public init(concepto: String, monto: Double, categoria: String = "Operación", fecha: Date = Date(), cliente: UUID? = nil) {
        id = UUID(); self.concepto = concepto; self.monto = monto; self.categoria = categoria; self.fecha = fecha; self.cliente = cliente
    }
}

public enum EtapaVenta: String, Codable, Sendable, CaseIterable {
    case lead = "Lead", propuesta = "Propuesta", negociacion = "Negociación", ganada = "Ganada", perdida = "Perdida"
    /// Probabilidad con la que cuenta en el pronóstico.
    public var peso: Double { switch self { case .lead: 0.1; case .propuesta: 0.35; case .negociacion: 0.65; case .ganada: 1; case .perdida: 0 } }
}

public struct Oportunidad: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    public var titulo: String
    public var cliente: UUID?
    public var valor: Double
    public var etapa: EtapaVenta
    public var cierre: Date?
    public init(titulo: String, cliente: UUID? = nil, valor: Double, etapa: EtapaVenta = .lead, cierre: Date? = nil) {
        id = UUID(); self.titulo = titulo; self.cliente = cliente; self.valor = valor; self.etapa = etapa; self.cierre = cierre
    }
}

/// Todo lo de la empresa que se guarda junto.
public struct DatosEmpresa: Codable, Sendable, Equatable {
    public var hilos: [Hilo] = []
    public var agentes: [AgenteIA] = []
    public var clientes: [Cliente] = []
    public var facturas: [Factura] = []
    public var gastos: [Gasto] = []
    public var oportunidades: [Oportunidad] = []
    public init() {}
    public var vacio: Bool { hilos.isEmpty && agentes.isEmpty && clientes.isEmpty && facturas.isEmpty && gastos.isEmpty && oportunidades.isEmpty }
}

// MARK: Reglas

public enum Finanzas {
    public static func estadoReal(_ f: Factura, ahora: Date) -> String {
        if f.estado == .enviada, f.vence < Calendar.current.startOfDay(for: ahora) { return "Vencida" }
        return f.estado.rawValue
    }
    public static func cobrado(_ fs: [Factura], mes: Date, calendario c: Calendar = .current) -> Double {
        fs.filter { $0.estado == .pagada && ($0.pagadaEl.map { c.isDate($0, equalTo: mes, toGranularity: .month) } ?? false) }.reduce(0) { $0 + $1.monto }
    }
    public static func vencidas(_ fs: [Factura], ahora: Date) -> Int { fs.filter { estadoReal($0, ahora: ahora) == "Vencida" }.count }
    public static func porCobrar(_ fs: [Factura]) -> Double { fs.filter { $0.estado == .enviada }.reduce(0) { $0 + $1.monto } }
    public static func vencido(_ fs: [Factura], ahora: Date) -> Double { fs.filter { estadoReal($0, ahora: ahora) == "Vencida" }.reduce(0) { $0 + $1.monto } }
    public static func gastado(_ gs: [Gasto], mes: Date, calendario c: Calendar = .current) -> Double {
        gs.filter { c.isDate($0.fecha, equalTo: mes, toGranularity: .month) }.reduce(0) { $0 + $1.monto }
    }
    /// Lo que está por entrar según el avance de las ventas (valor × probabilidad de la etapa).
    public static func pronostico(_ os: [Oportunidad]) -> Double { os.filter { $0.etapa != .ganada && $0.etapa != .perdida }.reduce(0) { $0 + $1.valor * $1.etapa.peso } }
    public static func utilidad(cobrado: Double, gastado: Double) -> Double { cobrado - gastado }

    /// Siguiente número consecutivo: INH-0001, INH-0002…
    public static func siguienteNumero(_ fs: [Factura]) -> String {
        let n = fs.compactMap { Int($0.numero.split(separator: "-").last ?? "") }.max() ?? 0
        return String(format: "INH-%04d", n + 1)
    }
}

public extension Finanzas {
    /// Lo que se debe, por antigüedad desde el vencimiento: al corriente, 1–30, 31–60 y más de 60 días.
    static func antiguedad(_ fs: [Factura], ahora: Date, calendario c: Calendar = .current) -> [(rotulo: String, monto: Double)] {
        var b = [0.0, 0, 0, 0]
        for f in fs where f.estado == .enviada {
            let d = c.dateComponents([.day], from: c.startOfDay(for: f.vence), to: c.startOfDay(for: ahora)).day ?? 0
            b[d <= 0 ? 0 : (d <= 30 ? 1 : (d <= 60 ? 2 : 3))] += f.monto
        }
        return [("Al corriente", b[0]), ("1–30 días", b[1]), ("31–60", b[2]), ("Más de 60", b[3])]
    }

    /// Recordatorios fijos: 7 días antes, 1 día antes, 1 día después y 7 días después del vencimiento. Devuelve cuál toca hoy.
    static func recordatorio(_ f: Factura, ahora: Date, calendario c: Calendar = .current) -> String? {
        guard f.estado == .enviada else { return nil }
        let d = c.dateComponents([.day], from: c.startOfDay(for: ahora), to: c.startOfDay(for: f.vence)).day ?? 0
        let texto: String?
        switch d { case 7: texto = "vence en 7 días"; case 1: texto = "vence mañana"; case -1: texto = "venció ayer"; case -7: texto = "lleva 7 días vencida"; default: texto = nil }
        if let u = f.ultimoRecordatorio, c.isDate(u, inSameDayAs: ahora) { return nil }
        return texto
    }

    /// Entradas y salidas de los últimos `n` días, por día (base efectivo).
    static func flujo(_ fs: [Factura], _ gs: [Gasto], dias n: Int, ahora: Date, calendario c: Calendar = .current) -> [(dia: Date, entra: Double, sale: Double)] {
        (0..<n).map { i in
            let d = c.date(byAdding: .day, value: i - (n - 1), to: ahora)!
            let e = fs.filter { $0.estado == .pagada && ($0.pagadaEl.map { c.isDate($0, inSameDayAs: d) } ?? false) }.reduce(0) { $0 + $1.monto }
            let s = gs.filter { c.isDate($0.fecha, inSameDayAs: d) }.reduce(0) { $0 + $1.monto }
            return (d, e, s)
        }
    }

    /// Clientes activos con iguala que aún no tienen factura del mes: lo que toca emitir.
    static func igualasPendientes(_ cs: [Cliente], _ fs: [Factura], mes: Date) -> [Cliente] {
        let c = Calendar.current
        return cs.filter { cl in cl.etapa == .activo && cl.iguala > 0 && !fs.contains { $0.cliente == cl.id && $0.estado != .anulada && c.isDate($0.emision, equalTo: mes, toGranularity: .month) } }
    }
}

public enum Equipo {
    /// Respuesta a «quién reporta a quién»: cadena de jefes hasta la cima, sin ciclos.
    public static func cadena(de id: String, personas: [Persona]) -> [Persona] {
        var r: [Persona] = [], visto: Set<String> = [id], actual = personas.first { $0.id == id }?.jefe
        while let j = actual, !visto.contains(j), let p = personas.first(where: { $0.id == j }) { r.append(p); visto.insert(j); actual = p.jefe }
        return r
    }
    /// Quién cuelga de alguien, directo o indirecto.
    public static func reportes(de id: String, personas: [Persona]) -> [Persona] {
        let directos = personas.filter { $0.jefe == id }
        return directos + directos.flatMap { reportes(de: $0.id, personas: personas.filter { $0.id != id }) }
    }
}

/// Datos de ejemplo de la cuenta de prueba (ninguno es de un cliente real).
public enum SemillaEmpresa {
    public static func llenar(persona: String, ahora: Date, calendario c: Calendar = .current) -> DatosEmpresa {
        func dia(_ n: Int) -> Date { c.date(byAdding: .day, value: n, to: ahora) ?? ahora }
        var d = DatosEmpresa()
        let cer = Cliente(nombre: "Cerantola", contacto: "Marco Ruiz", correo: "marco@cerantola.example", servicios: ["Contenido", "Eventos"], iguala: 3200, notas: "Quiere tono de barrio, luz natural.")
        let nao = Cliente(nombre: "NAO", contacto: "Sofía León", correo: "sofia@nao.example", servicios: ["Contenido", "Branding"], iguala: 2400)
        let akai = Cliente(nombre: "AKAI", contacto: "Lucía Paz", correo: "lucia@akai.example", servicios: ["Eventos"], iguala: 1800)
        let nuevo = Cliente(nombre: "Casa Verde", contacto: "Pablo Mena", etapa: .prospecto, servicios: ["Contenido"])
        d.clientes = [cer, nao, akai, nuevo]

        var f1 = Factura(numero: "INH-0001", cliente: cer.id, concepto: "Iguala · mes pasado", monto: 3200, emision: dia(-40)); f1.estado = .pagada; f1.pagadaEl = dia(-28)
        var f2 = Factura(numero: "INH-0002", cliente: nao.id, concepto: "Iguala · mes pasado", monto: 2400, emision: dia(-38)); f2.estado = .enviada
        var f3 = Factura(numero: "INH-0003", cliente: cer.id, concepto: "Iguala · este mes", monto: 3200, emision: dia(-5)); f3.estado = .enviada
        var f4 = Factura(numero: "INH-0004", cliente: akai.id, concepto: "Evento de lanzamiento (anticipo)", monto: 900, emision: dia(-3)); f4.estado = .pagada; f4.pagadaEl = dia(-1)
        d.facturas = [f1, f2, f3, f4]
        d.gastos = [Gasto(concepto: "Producción de video", monto: 640, categoria: "Producción", fecha: dia(-6), cliente: cer.id),
                    Gasto(concepto: "Software del equipo", monto: 180, categoria: "Herramientas", fecha: dia(-4)),
                    Gasto(concepto: "Modelos de IA", monto: 95, categoria: "Herramientas", fecha: dia(-2))]
        d.oportunidades = [Oportunidad(titulo: "Paquete de contenido anual", cliente: nuevo.id, valor: 14400, etapa: .propuesta, cierre: dia(12)),
                           Oportunidad(titulo: "Evento de verano", cliente: akai.id, valor: 5200, etapa: .negociacion, cierre: dia(20)),
                           Oportunidad(titulo: "Rebranding de carta", cliente: nao.id, valor: 3000, etapa: .lead),
                           Oportunidad(titulo: "Campaña de apertura", cliente: cer.id, valor: 2800, etapa: .ganada)]

        var contenido = AgenteIA(nombre: "Contenido", rol: "Redacta captions y guiones", departamento: "Marketing", instrucciones: "Escribes en español, tono de barrio, frases cortas. Nunca publicas: dejas el texto para aprobación.", herramientas: ["Biblioteca", "Calendario"], topeMensual: 25)
        contenido.programadas = [Programada("Ideas de la semana", cuando: "Lunes 8:00", instruccion: "Propón 5 ideas de contenido para los clientes activos.")]
        contenido.bitacora = [Actividad("Redactó 6 captions para Cerantola", costo: 0.42, fecha: dia(-1))]; contenido.gastoMes = 3.1
        var reportes = AgenteIA(nombre: "Reportes", rol: "Resume el avance de cada cliente", departamento: "Operaciones", instrucciones: "Resumes tareas hechas, pendientes y riesgos en 5 líneas.", herramientas: ["Tareas", "Proyectos", "Finanzas"], topeMensual: 15, pideAprobacion: false)
        reportes.programadas = [Programada("Resumen de viernes", cuando: "Viernes 16:00", instruccion: "Resume la semana por cliente.", activa: false)]
        reportes.gastoMes = 1.2
        var c1 = Corrida(titulo: "Captions de Cerantola para la semana", origen: "Programada", inicio: dia(-1))
        c1.pasos = [PasoAgente(.pensamiento, "Leyó el brief de Cerantola y el tono de barrio", fecha: dia(-1)), PasoAgente(.herramienta, "Biblioteca: abrió «Estrategia Q1 · Cerantola»", costo: 0.01, fecha: dia(-1)),
                    PasoAgente(.respuesta, "Dejó 6 captions listos, sin publicar", costo: 0.41, fecha: dia(-1))]
        c1.estado = .espera; c1.fin = dia(-1)
        var c2 = Corrida(titulo: "Ideas de la semana", origen: "Programada", inicio: dia(-7)); c2.estado = .aprobada; c2.fin = dia(-7)
        c2.pasos = [PasoAgente(.pensamiento, "Revisó los clientes activos", fecha: dia(-7)), PasoAgente(.respuesta, "Propuso 5 ideas", costo: 0.22, fecha: dia(-7))]
        contenido.corridas = [c1, c2]; contenido.estado = .espera; contenido.tareaActual = c1.titulo
        var c3 = Corrida(titulo: "Resumen de viernes", origen: "Programada", inicio: dia(-3)); c3.estado = .error; c3.fin = dia(-3)
        c3.pasos = [PasoAgente(.pensamiento, "Reunió tareas y facturas", fecha: dia(-3)), PasoAgente(.error, "El modelo no respondió a tiempo", fecha: dia(-3))]
        reportes.corridas = [c3]
        contenido.avatar = AvatarAgente(forma: .bolita, color: 0x7B5CF0, ojos: 0); reportes.avatar = AvatarAgente(forma: .cubo, color: 0xF2762E, ojos: 1)
        d.agentes = [contenido, reportes]

        func m(_ a: String, _ t: String, _ min: Double) -> MensajeHilo { MensajeHilo(autor: a, texto: t, fecha: ahora.addingTimeInterval(-min * 60)) }
        var ana = Hilo(nombre: "Ana", mensajes: [m("Ana", "¿Ya viste el brief de NAO? Falta confirmar la fecha del rodaje.", 50), m(persona, "Lo reviso hoy y te confirmo.", 44)], noLeidos: 1)
        ana.mensajes.append(m("Ana", "Perfecto, quedo atenta.", 40))
        let luis = Hilo(nombre: "Luis", mensajes: [m("Luis", "Cerantola aprobó el guion del reel.", 180)], noLeidos: 0)
        let ag = Hilo(nombre: "Contenido", agente: contenido.id, mensajes: [m("Contenido", "Dejé 6 captions de Cerantola listos para tu aprobación.", 1400)], noLeidos: 1, fijado: true)
        var grupo = Hilo(nombre: "Lanzamiento Cerantola", mensajes: [m("Ana", "Equipo, el lanzamiento es el 20. ¿Quién arma el calendario de contenido?", 130), m("Contenido", "Yo lo armo: 6 piezas, dos por semana. Lo subo hoy para aprobación.", 126),
                                                                    m(persona, "Perfecto. @Reportes avísanos el viernes cómo vamos.", 120), m("Reportes", "Listo, el viernes a las 16:00 les paso el avance.", 119)], noLeidos: 2)
        grupo.tipo = .grupo; grupo.personas = ["Ana", "Luis"]; grupo.agentes = [contenido.id, reportes.id]
        var cli = Hilo(nombre: "Cerantola", mensajes: [m("Cerantola", "Les mandé el menú nuevo para que lo vean.", 300), m(persona, "Recibido, lo incluimos en el reel.", 290)], noLeidos: 0)
        var nota = MensajeHilo(autor: "Cerantola", texto: "Nota de voz", fecha: ahora.addingTimeInterval(-70 * 60), vozSegundos: 23); nota.audio = nil
        var llam = MensajeHilo(autor: persona, texto: "Llamada · 4:12", fecha: ahora.addingTimeInterval(-60 * 60), esLlamada: true); llam.audio = nil
        cli.mensajes += [nota, llam]; cli.tipo = .cliente; cli.cliente = cer.id; cli.personas = ["Cerantola"]; cli.noLeidos = 1
        d.hilos = [ag, grupo, cli, ana, luis]
        return d
    }
}
