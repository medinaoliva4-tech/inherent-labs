import Foundation

// MARK: - Ficha de cada producto (página Productos, imagen del 7 dic)

public enum CategoriaApp: String, CaseIterable, Sendable {
    case contenido = "Contenido", marketing = "Marketing", comunidad = "Comunidad", cliente = "Cliente"
    case ventas = "Ventas", consulting = "Consulting", visual = "Visual tools", branding = "Branding"
    /// Filtros de «Todas las apps», en el orden de la imagen.
    public static let filtros: [CategoriaApp] = [.contenido, .marketing, .comunidad, .cliente, .ventas, .consulting, .visual]
}

/// Integraciones que se muestran como ícono en la tarjeta.
public enum Integracion: String, Sendable { case instagram, tiktok, pinterest, figma, meta, gmail, whatsapp, drive, youtube }

public struct FichaApp: Sendable, Identifiable {
    public var id: AppID
    public var nombre: String
    public var categoria: CategoriaApp
    public var detalle: String          // «Contenido · rodaje»
    public var integraciones: [Integracion]
    /// Qué se guarda en su lista («Eventos», «Moodboards»…), en plural y singular.
    public var elementos: (plural: String, singular: String)
    public var descripcion: String
}

public enum CatalogoApps {
    public static let productos: [FichaApp] = [
        .init(id: .planificador, nombre: "Planificador y shot list", categoria: .contenido, detalle: "Contenido · rodaje", integraciones: [.instagram, .tiktok], elementos: ("Planes de rodaje", "plan de rodaje"), descripcion: "Calendario de piezas, shot list y rodajes por cliente."),
        .init(id: .estudio, nombre: "Estudio", categoria: .contenido, detalle: "Contenido · publicar", integraciones: [.instagram, .tiktok], elementos: ("Stories y posts", "story o post"), descripcion: "Sube material, edita, pon stickers y programa en ambas redes."),
        .init(id: .moodboards, nombre: "Moodboards", categoria: .branding, detalle: "Branding", integraciones: [.pinterest, .figma], elementos: ("Moodboards", "moodboard"), descripcion: "Tableros de referencias con paleta y aprobaciones del equipo."),
        .init(id: .competencia, nombre: "Competencia y anuncios", categoria: .marketing, detalle: "Marketing", integraciones: [.meta, .instagram, .tiktok], elementos: ("Seguimientos", "seguimiento"), descripcion: "Anuncios propios y de la competencia, con gasto y resultados."),
        .init(id: .outbound, nombre: "Outbound y pitches", categoria: .ventas, detalle: "Ventas", integraciones: [.gmail, .whatsapp], elementos: ("Lotes", "lote"), descripcion: "Lotes de correos y pitches que salen solo con tu aprobación."),
        .init(id: .winners, nombre: "Catálogo de winners", categoria: .contenido, detalle: "Contenido", integraciones: [.instagram, .tiktok], elementos: ("Winners", "winner"), descripcion: "Piezas ganadoras etiquetadas por gancho y ángulo."),
        .init(id: .editorReels, nombre: "Editor de reels", categoria: .contenido, detalle: "Contenido", integraciones: [.instagram, .tiktok], elementos: ("Reels", "reel"), descripcion: "Cortes, subtítulos y derivadas con revisión por segundo."),
        .init(id: .creadores, nombre: "Creadores y UGC", categoria: .contenido, detalle: "Contenido", integraciones: [.instagram, .tiktok], elementos: ("Creadores", "creador"), descripcion: "Creadores por link con sus formatos ideales."),
        .init(id: .noticias, nombre: "Noticias e innovación", categoria: .marketing, detalle: "Marketing", integraciones: [.youtube], elementos: ("Noticias guardadas", "noticia"), descripcion: "Lo nuevo de la industria, filtrado para cada cliente."),
        .init(id: .comunidad, nombre: "Comunidad", categoria: .comunidad, detalle: "Comunidad", integraciones: [.instagram, .whatsapp], elementos: ("Conversaciones", "conversación"), descripcion: "Respuestas a comentarios y mensajes de la comunidad."),
        .init(id: .eventos, nombre: "Planificador de eventos", categoria: .comunidad, detalle: "Comunidad", integraciones: [.instagram], elementos: ("Eventos", "evento"), descripcion: "Eventos con fechas, invitados, piezas y reservas."),
        .init(id: .felicidad, nombre: "Felicidad del cliente", categoria: .cliente, detalle: "Cliente", integraciones: [.whatsapp], elementos: ("Encuestas", "encuesta"), descripcion: "Pulso del cliente y lo que hay que atender."),
        .init(id: .canvas, nombre: "Canvas y organigrama", categoria: .consulting, detalle: "Consulting", integraciones: [], elementos: ("Canvas", "canvas"), descripcion: "Business Model Canvas y organigrama del cliente; cada tarjeta se abre y se edita."),
        .init(id: .calculadora, nombre: "Calculadora y roadmap", categoria: .visual, detalle: "Visual tools", integraciones: [.gmail, .meta], elementos: ("Escenarios", "escenario"), descripcion: "Escenarios de adquisición que se guardan en el plan del cliente."),
    ]
    public static func ficha(_ a: AppID) -> FichaApp {
        productos.first { $0.id == a } ?? FichaApp(id: a, nombre: a.nombre, categoria: .contenido, detalle: "Base", integraciones: [], elementos: (a.nombre, a.nombre.lowercased()), descripcion: "")
    }

    /// Mis productos: los asignados (el CEO ve los cinco de su dock como «suyos»).
    public static func mios(_ p: Persona) -> [FichaApp] {
        let ids: [AppID] = p.rol == .ceo ? [.planificador, .estudio, .moodboards, .competencia, .outbound] : p.apps
        return ids.filter { Reglas.tieneApp($0, p) }.map(ficha)
    }
    public static func filtrar(_ c: CategoriaApp?) -> [FichaApp] {
        guard let c else { return productos }
        return productos.filter { $0.categoria == c || (c == .marketing && $0.categoria == .branding) }
    }
}

// MARK: - Plantilla de app: toda app con contenido empieza por su lista

public struct ElementoApp: Codable, Identifiable, Sendable, Equatable {
    public var id: UUID
    public var titulo: String
    public var detalle: String
    public var estado: String
    public var notas: String
    public var creado: Date
    public init(titulo: String, detalle: String = "", estado: String = "Borrador", notas: String = "", creado: Date = Date(), id: UUID = UUID()) {
        self.id = id; self.titulo = titulo; self.detalle = detalle; self.estado = estado; self.notas = notas; self.creado = creado
    }
}

public enum EjemplosApps {
    /// Solo para la cuenta de prueba. La real empieza vacía.
    public static func elementos(_ a: AppID) -> [ElementoApp] {
        let e: [(String, String, String)]
        switch a {
        case .eventos: e = [("Cena de temporada · Cerantola", "12 dic · 40 invitados", "Confirmado"), ("Taller de coctelería · NAO", "18 dic · 20 lugares", "Borrador")]
        case .canvas: e = [("Business Model Canvas · AKAI", "9 bloques · versión 2", "En revisión"), ("Organigrama · Cerantola", "14 personas", "Aprobado")]
        case .calculadora: e = [("Escenario base · 4 clientes al mes", "$114 por cliente", "Guardado en el plan"), ("Escenario ambicioso", "8 clientes al mes", "Borrador")]
        case .moodboards: e = [("Verano en la mesa · Cerantola", "8 imágenes · paleta terracota", "Aprobado"), ("Lanzamiento NAO", "5 imágenes", "Por aprobar")]
        case .editorReels: e = [("Reel · manos del chef", "0:24 · corte 2", "Por revisar"), ("Reel · Hecho hoy", "0:18", "En edición")]
        case .estudio: e = [("Carta de verano", "jue 4 dic · 7:40 pm", "Aprobada"), ("Detrás de la cocina", "vie 5 dic · 12:10 pm", "Por aprobar")]
        case .planificador: e = [("Rodaje NAO", "hoy 15:00 · 12 tomas", "Hoy"), ("Shot list Cerantola", "jue · 8 tomas", "Borrador")]
        default: e = [("Primer \(CatalogoApps.ficha(a).elementos.singular)", "Ejemplo", "Borrador")]
        }
        return e.map { ElementoApp(titulo: $0.0, detalle: $0.1, estado: $0.2) }
    }
}

/// Lo que se ajusta en el modo de edición de una app.
public struct AjustesApp: Codable, Sendable, Equatable {
    public var nombreVisible: String
    public var avisos: Bool
    public var aprobacionAntesDePublicar: Bool
    public var apps: [AppID]
    public var workflows: [String]
    /// Roles que pueden usarla además del CEO.
    public var roles: [Rol]
    public init(nombreVisible: String = "", avisos: Bool = true, aprobacionAntesDePublicar: Bool = true, apps: [AppID] = [], workflows: [String] = [], roles: [Rol] = [.headManager, .advisor, .operador]) {
        self.nombreVisible = nombreVisible; self.avisos = avisos; self.aprobacionAntesDePublicar = aprobacionAntesDePublicar
        self.apps = apps; self.workflows = workflows; self.roles = roles
    }
    /// Workflows que se pueden conectar a cualquier app.
    public static let workflowsDisponibles = ["Al aprobar, programar en Zernio", "Al crear, avisar al equipo", "Cada lunes, resumen al Head", "Al terminar, guardar en Archivos"]
}

// MARK: - Dock y buscador

public struct AjustesDock: Codable, Sendable, Equatable {
    public enum Posicion: String, Codable, CaseIterable, Sendable { case abajo, derecha }
    public var visible: Bool
    public var posicion: Posicion
    public init(visible: Bool = true, posicion: Posicion = .abajo) { self.visible = visible; self.posicion = posicion }
    public mutating func alternar() { visible.toggle() }
}

// MARK: - Documentos para el widget Archivos

public struct ResumenDocumento: Sendable, Identifiable, Equatable {
    public var id: String { ruta }
    public var ruta: String
    public var titulo: String
    public var fuente: String
    public var puntos: [String]
    public var nota: String
    public var modificado: Date
    public init(ruta: String, titulo: String, fuente: String, puntos: [String], nota: String, modificado: Date) {
        self.ruta = ruta; self.titulo = titulo; self.fuente = fuente; self.puntos = puntos; self.nota = nota; self.modificado = modificado
    }
}

public enum LectorDocumentos {
    static let extensiones: Set<String> = ["md", "markdown", "txt"]

    /// Saca del texto: título (primer «#» o el nombre), hasta 4 puntos de lista y la primera frase suelta como nota.
    public static func resumir(_ texto: String, nombre: String) -> (titulo: String, puntos: [String], nota: String) {
        var titulo: String?, puntos: [String] = [], nota = ""
        for crudo in texto.components(separatedBy: .newlines) {
            let l = crudo.trimmingCharacters(in: .whitespaces)
            if l.isEmpty || l.hasPrefix("---") || l.hasPrefix("```") || l.hasPrefix("|") { continue }
            if l.hasPrefix("#") {
                if titulo == nil { titulo = l.drop { $0 == "#" }.trimmingCharacters(in: .whitespaces) }
                continue
            }
            if let p = punto(l) { if puntos.count < 4 { puntos.append(limpiar(p)) }; continue }
            if nota.isEmpty { nota = limpiar(l) }
        }
        let base = (nombre as NSString).deletingPathExtension.replacingOccurrences(of: "-", with: " ").replacingOccurrences(of: "_", with: " ")
        if nota.count > 150 { nota = String(nota.prefix(147)) + "…" }
        return (titulo?.isEmpty == false ? titulo! : base.prefix(1).uppercased() + base.dropFirst(), puntos, nota)
    }

    static func punto(_ l: String) -> String? {
        for p in ["- [ ] ", "- [x] ", "- ", "* ", "• "] where l.hasPrefix(p) { return String(l.dropFirst(p.count)) }
        if let r = l.range(of: #"^\d+[.)] "#, options: .regularExpression) { return String(l[r.upperBound...]) }
        return nil
    }
    static func limpiar(_ s: String) -> String { s.replacingOccurrences(of: "**", with: "").replacingOccurrences(of: "`", with: "").trimmingCharacters(in: .whitespaces) }

    /// Documentos de texto de las carpetas de proyecto (dos niveles, sin carpetas ocultas ni dependencias).
    public static func leer(carpetas: [(ruta: String, nombre: String)], maximo: Int = 12) -> [ResumenDocumento] {
        let fm = FileManager.default
        var r: [ResumenDocumento] = []
        for c in carpetas {
            let raiz = URL(fileURLWithPath: c.ruta)
            guard let en = fm.enumerator(at: raiz, includingPropertiesForKeys: [.contentModificationDateKey, .isRegularFileKey, .fileSizeKey], options: [.skipsHiddenFiles, .skipsPackageDescendants]) else { continue }
            for case let u as URL in en {
                if ["node_modules", ".build", "dist", "build", "venv", ".venv"].contains(u.lastPathComponent) { en.skipDescendants(); continue }
                if en.level > 2 { en.skipDescendants(); continue }
                guard extensiones.contains(u.pathExtension.lowercased()), let v = try? u.resourceValues(forKeys: [.contentModificationDateKey, .isRegularFileKey, .fileSizeKey]),
                      v.isRegularFile == true, (v.fileSize ?? 0) < 400_000, let t = try? String(contentsOf: u, encoding: .utf8) else { continue }
                let s = resumir(t, nombre: u.lastPathComponent)
                r.append(ResumenDocumento(ruta: u.path, titulo: s.titulo, fuente: c.nombre, puntos: s.puntos, nota: s.nota, modificado: v.contentModificationDate ?? .distantPast))
            }
        }
        return Array(r.sorted { $0.modificado > $1.modificado }.prefix(maximo))
    }

    /// Recientes: por fecha. Sugeridos: los que más dicen (puntos y nota) y no están entre los tres más recientes.
    public static func sugeridos(_ docs: [ResumenDocumento]) -> [ResumenDocumento] {
        let recientes = Set(docs.prefix(3).map(\.ruta))
        let resto = docs.filter { !recientes.contains($0.ruta) }
        let lista = resto.isEmpty ? docs : resto
        return lista.sorted { ($0.puntos.count, $0.nota.count) > ($1.puntos.count, $1.nota.count) }
    }

    /// «hace 3 h», «ayer», «hace 4 días».
    public static func hace(_ d: Date, ahora: Date = Date()) -> String {
        let s = max(0, ahora.timeIntervalSince(d))
        if s < 60 * 60 { return "hace \(max(1, Int(s / 60))) min" }
        if s < 24 * 3600 { return "hace \(Int(s / 3600)) h" }
        if s < 48 * 3600 { return "ayer" }
        return "hace \(Int(s / 86400)) días"
    }

    /// Documentos de ejemplo (cuenta de prueba), como en la imagen del 7 dic.
    public static func ejemplo(ahora: Date = Date()) -> [ResumenDocumento] {
        [
            .init(ruta: "ejemplo/estrategia-q1.md", titulo: "Estrategia Q1 · Cerantola", fuente: "Biblioteca", puntos: ["Pilares de contenido", "Calendario de enero", "KPIs: alcance y reservas", "Shot list de la sesión"], nota: "Antes de grabar, confirmar locación y horarios con el equipo de producción.", modificado: ahora.addingTimeInterval(-3 * 3600)),
            .init(ruta: "ejemplo/brief-akai.md", titulo: "Brief de AKAI", fuente: "Biblioteca", puntos: ["Objetivo de la campaña", "Público ideal", "Referencias visuales"], nota: "El cliente quiere ver dos rutas antes del viernes.", modificado: ahora.addingTimeInterval(-5 * 3600)),
            .init(ruta: "ejemplo/guion-reel.md", titulo: "Guion · Reel manos del chef", fuente: "Proyectos · NAO", puntos: ["Gancho de 2 segundos", "Tres planos de cocina", "Cierre con la reserva"], nota: "Grabar con luz natural, sin música con letra.", modificado: ahora.addingTimeInterval(-26 * 3600)),
            .init(ruta: "ejemplo/tono-cerantola.md", titulo: "Tono de Cerantola · v4", fuente: "Biblioteca", puntos: ["Cálido y de barrio", "Frases cortas", "Nada de tecnicismos", "Siempre invitar a reservar"], nota: "La versión 4 cambia el cierre de las stories.", modificado: ahora.addingTimeInterval(-4 * 86400)),
            .init(ruta: "ejemplo/shot-list-nao.md", titulo: "Shot list · NAO", fuente: "Proyectos · NAO", puntos: ["Fachada al atardecer", "Barra y coctelería", "Equipo en servicio"], nota: "Rodaje el martes a las 15:00.", modificado: ahora.addingTimeInterval(-6 * 86400)),
        ]
    }
}

/// Dónde se imanta el dock al soltarlo: a la derecha si cae en el quinto derecho de la ventana (y no en la franja de abajo);
/// abajo si cae en el tercio inferior; si no, se queda donde estaba.
public enum PosicionDock {
    public static func decidir(x: Double, y: Double, ancho: Double, alto: Double, actual: AjustesDock.Posicion) -> AjustesDock.Posicion {
        if x > ancho * 0.8 && y < alto - 110 { return .derecha }
        if y > alto * 0.66 { return .abajo }
        return actual
    }
}
