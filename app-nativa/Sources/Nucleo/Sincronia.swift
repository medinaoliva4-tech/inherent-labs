import Foundation

/// Un documento que viaja al servidor (`POST /v1/sync/empujar`) y vuelve (`GET /v1/sync/jalar`).
public struct DocSync: Codable, Sendable, Equatable {
    public var tipo: String
    public var id: UUID
    public var datos: Data
    public var borrado: Bool
    public var modificado: Date
    public init(tipo: String, id: UUID, datos: Data, borrado: Bool, modificado: Date) { self.tipo = tipo; self.id = id; self.datos = datos; self.borrado = borrado; self.modificado = modificado }
}

/// Lo último que se sabe de cada documento en este equipo: su contenido y cuándo cambió. De aquí salen los cambios a subir.
public struct LibroSync: Codable, Sendable, Equatable {
    public var entradas: [String: Entrada] = [:]
    public var cursor: Int = 0
    public struct Entrada: Codable, Sendable, Equatable { public var datos: Data; public var modificado: Date; public var borrado: Bool }
    public init() {}
}

/// Sincronía por documentos entre equipos. Gana el cambio más reciente; un borrado deja marca para que viaje.
public enum Sincronia {
    private static let codificador: JSONEncoder = { let e = JSONEncoder(); e.outputFormatting = [.sortedKeys]; e.dateEncodingStrategy = .iso8601; return e }()
    private static let lector: JSONDecoder = { let d = JSONDecoder(); d.dateDecodingStrategy = .iso8601; return d }()

    /// Todo lo que este estado tiene, por tipo.
    static func documentos(_ e: Estado) -> [(String, UUID, Data)] {
        var r: [(String, UUID, Data)] = []
        func meter<T: Encodable & Identifiable>(_ tipo: String, _ l: [T]) where T.ID == UUID { for x in l { if let d = try? codificador.encode(x) { r.append((tipo, x.id, d)) } } }
        meter("tarea", e.tareas); meter("proyecto", e.proyectos ?? []); meter("evento", e.eventos ?? [])
        let em = e.empresa ?? DatosEmpresa()
        meter("hilo", em.hilos); meter("agente", em.agentes); meter("cliente", em.clientes)
        meter("factura", em.facturas); meter("gasto", em.gastos); meter("oportunidad", em.oportunidades)
        return r
    }

    /// Lo que cambió desde la última vez (o se borró) y hay que subir. Actualiza el libro.
    public static func cambios(_ e: Estado, libro: inout LibroSync, ahora: Date) -> [DocSync] {
        var salida: [DocSync] = [], vistos: Set<String> = []
        for (tipo, id, datos) in documentos(e) {
            let k = "\(tipo)/\(id.uuidString)"; vistos.insert(k)
            if let p = libro.entradas[k], p.datos == datos, !p.borrado { continue }
            libro.entradas[k] = .init(datos: datos, modificado: ahora, borrado: false)
            salida.append(DocSync(tipo: tipo, id: id, datos: datos, borrado: false, modificado: ahora))
        }
        for (k, p) in libro.entradas where !vistos.contains(k) && !p.borrado {
            let partes = k.split(separator: "/"); guard partes.count == 2, let id = UUID(uuidString: String(partes[1])) else { continue }
            libro.entradas[k] = .init(datos: p.datos, modificado: ahora, borrado: true)
            salida.append(DocSync(tipo: String(partes[0]), id: id, datos: p.datos, borrado: true, modificado: ahora))
        }
        return salida
    }

    /// Mezcla lo que llegó del servidor: gana lo más reciente. Devuelve cuántos documentos cambiaron.
    @discardableResult
    public static func aplicar(_ docs: [DocSync], a e: inout Estado, libro: inout LibroSync) -> Int {
        var n = 0
        var em = e.empresa ?? DatosEmpresa(), proyectos = e.proyectos ?? [], eventos = e.eventos ?? []
        func poner<T: Decodable & Identifiable>(_ l: inout [T], _ d: DocSync) where T.ID == UUID {
            let i = l.firstIndex { $0.id == d.id }
            if d.borrado { if let i { l.remove(at: i) }; return }
            guard let x = try? lector.decode(T.self, from: d.datos) else { return }
            if let i { l[i] = x } else { l.append(x) }
        }
        for d in docs {
            let k = "\(d.tipo)/\(d.id.uuidString)"
            if let p = libro.entradas[k], p.modificado >= d.modificado { continue }
            switch d.tipo {
            case "tarea": poner(&e.tareas, d)
            case "proyecto": poner(&proyectos, d)
            case "evento": poner(&eventos, d)
            case "hilo": poner(&em.hilos, d)
            case "agente": poner(&em.agentes, d)
            case "cliente": poner(&em.clientes, d)
            case "factura": poner(&em.facturas, d)
            case "gasto": poner(&em.gastos, d)
            case "oportunidad": poner(&em.oportunidades, d)
            default: continue
            }
            libro.entradas[k] = .init(datos: d.datos, modificado: d.modificado, borrado: d.borrado)
            n += 1
        }
        e.proyectos = proyectos; e.eventos = eventos; e.empresa = em
        return n
    }
}
