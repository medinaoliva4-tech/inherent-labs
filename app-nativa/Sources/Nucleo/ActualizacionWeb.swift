import Foundation
import CryptoKit

/// Actualización de la capa web sin reinstalar la app.
///
/// La web nunca se carga desde internet: se sigue sirviendo por `inherent://`. Lo que cambia es de dónde salen
/// los archivos: de la copia incluida en la app, o de una versión descargada que pasó TODAS estas pruebas:
///  1. el manifiesto trae una firma Ed25519 válida con la llave pública que viaja dentro de la app
///     (aunque el hosting se comprometa, sin la llave privada nadie puede publicar código);
///  2. cada archivo coincide con su SHA-256 del manifiesto y su ruta no sale de la carpeta;
///  3. la versión es mayor que la que ya hay (no se acepta volver atrás);
///  4. no exige un puente más nuevo que el de esta app (`puente`);
///  5. tamaños acotados; solo HTTPS.
/// Si la versión nueva no llega a abrir (no manda «listo» en 2 arranques), se descarta y se vuelve a la anterior.
public struct ManifiestoWeb: Codable, Equatable, Sendable {
    public var version: Int
    public var puente: Int
    public var archivos: [String: String]
    public init(version: Int, puente: Int, archivos: [String: String]) { self.version = version; self.puente = puente; self.archivos = archivos }
}

public enum ActualizacionWeb {
    /// Sube cuando la web necesita mensajes nuevos del lado nativo: las apps viejas ignoran esa versión.
    public static let puenteSoportado = 1
    public static let maxArchivo = 6_000_000
    public static let maxTotal = 30_000_000
    public static let maxArchivos = 200
    /// Llave pública Ed25519 (base64) con la que se firman las publicaciones. La privada nunca sale de tu Mac.
    public static let clavePublica = "A5Ixujh4ugq03v7ky2uaZkkMXFen8MuHkmp/1cKDauQ="
    /// Dirección fija (HTTPS) desde donde se buscan actualizaciones.
    public static let base = "https://inherent-web.vercel.app"

    public static func hex(_ d: Data) -> String { SHA256.hash(data: d).map { String(format: "%02x", $0) }.joined() }

    /// Verifica la firma y la forma del manifiesto. Nil si algo no cuadra.
    public static func leer(manifiesto: Data, firma: Data, clave: Data) -> ManifiestoWeb? {
        guard manifiesto.count < 100_000, let k = try? Curve25519.Signing.PublicKey(rawRepresentation: clave),
              k.isValidSignature(firma, for: manifiesto),
              let m = try? JSONDecoder().decode(ManifiestoWeb.self, from: manifiesto),
              m.version > 0, m.puente >= 1, m.puente <= puenteSoportado,
              !m.archivos.isEmpty, m.archivos.count <= maxArchivos else { return nil }
        for (ruta, h) in m.archivos {
            guard ReglasPuente.rutaSegura(ruta), ruta != "fuentes/42dotSans.ttf", h.count == 64, h.allSatisfy({ $0.isHexDigit }) else { return nil }
        }
        return m
    }

    /// Versión de una carpeta web (`version.json`), o 0.
    public static func version(de carpeta: URL) -> Int {
        guard let d = try? Data(contentsOf: carpeta.appendingPathComponent("version.json")),
              let m = try? JSONDecoder().decode(VersionWeb.self, from: d) else { return 0 }
        return m.version
    }
    struct VersionWeb: Codable { var version: Int; var puente: Int? }
}

/// Carpeta de versiones descargadas y su estado (cuál rige, si ya se comprobó que abre, cuáles fallaron).
public final class AlmacenWeb: @unchecked Sendable {
    public struct Estado: Codable, Equatable, Sendable {
        public var actual: Int?
        public var anterior: Int?
        public var confirmada = true
        public var intentos = 0
        public var malas: [Int] = []
    }

    public let raiz: URL
    private let cerrojo = NSLock()
    public init(raiz: URL) { self.raiz = raiz }

    public static func porDefecto() -> AlmacenWeb {
        let base = (try? FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)) ?? FileManager.default.temporaryDirectory
        return AlmacenWeb(raiz: base.appendingPathComponent("InherentLabs/web", isDirectory: true))
    }

    private var urlEstado: URL { raiz.appendingPathComponent("estado.json") }
    public func carpeta(_ v: Int) -> URL { raiz.appendingPathComponent("v\(v)", isDirectory: true) }

    public func estado() -> Estado {
        guard let d = try? Data(contentsOf: urlEstado), let e = try? JSONDecoder().decode(Estado.self, from: d) else { return Estado() }
        return e
    }
    private func guardar(_ e: Estado) {
        try? FileManager.default.createDirectory(at: raiz, withIntermediateDirectories: true)
        if let d = try? JSONEncoder().encode(e) { try? d.write(to: urlEstado, options: .atomic) }
    }

    /// Versión descargada que rige ahora (la carpeta debe existir).
    public func vigente() -> (version: Int, url: URL)? {
        cerrojo.lock(); defer { cerrojo.unlock() }
        let e = estado()
        guard let v = e.actual, !e.malas.contains(v), FileManager.default.fileExists(atPath: carpeta(v).path) else { return nil }
        return (v, carpeta(v))
    }

    /// Se llama una vez por arranque, antes de cargar la web. Si la versión nueva ya falló dos arranques sin confirmar, se descarta.
    public func alArrancar() {
        cerrojo.lock(); defer { cerrojo.unlock() }
        var e = estado()
        guard !e.confirmada, let v = e.actual else { return }
        e.intentos += 1
        if e.intentos > 2 {
            e.malas.append(v); e.actual = e.anterior; e.confirmada = true; e.intentos = 0
            try? FileManager.default.removeItem(at: carpeta(v))
        }
        guardar(e)
    }

    /// La web de la versión vigente mandó «listo»: abre bien.
    public func confirmar() {
        cerrojo.lock(); defer { cerrojo.unlock() }
        var e = estado()
        guard !e.confirmada else { return }
        e.confirmada = true; e.intentos = 0
        guardar(e)
    }

    /// Deja lista una versión ya verificada. Rige desde el próximo arranque. Conserva solo la anterior.
    func instalar(version: Int, desde temporal: URL) throws {
        cerrojo.lock(); defer { cerrojo.unlock() }
        var e = estado()
        let destino = carpeta(version)
        try FileManager.default.createDirectory(at: raiz, withIntermediateDirectories: true)
        try? FileManager.default.removeItem(at: destino)
        try FileManager.default.moveItem(at: temporal, to: destino)
        let previa = e.actual
        e.anterior = previa; e.actual = version; e.confirmada = false; e.intentos = 0
        guardar(e)
        let conservar: Set<Int> = [version, previa ?? -1]
        for u in (try? FileManager.default.contentsOfDirectory(at: raiz, includingPropertiesForKeys: nil)) ?? [] where u.lastPathComponent.hasPrefix("v") {
            if let n = Int(u.lastPathComponent.dropFirst()), !conservar.contains(n) { try? FileManager.default.removeItem(at: u) }
        }
    }

    public enum Resultado: Equatable, Sendable { case alDia, descargada(Int), rechazada(String) }

    /// Busca una versión nueva. `descargar` baja una URL (en las pruebas es un simulador). Nunca instala nada sin verificar.
    public func buscar(base: URL, clave: Data, versionIncluida: Int, descargar: @Sendable (URL) async throws -> Data) async -> Resultado {
        guard base.scheme == "https" else { return .rechazada("solo https") }
        do {
            let mDatos = try await descargar(base.appendingPathComponent("manifiesto.json"))
            let firma = try await descargar(base.appendingPathComponent("manifiesto.firma"))
            guard let m = ActualizacionWeb.leer(manifiesto: mDatos, firma: firma, clave: clave) else { return .rechazada("firma o manifiesto no válidos") }
            let e = estado()
            if e.malas.contains(m.version) { return .rechazada("versión descartada antes") }
            guard m.version > max(versionIncluida, e.actual ?? 0) else { return .alDia }
            let tmp = raiz.appendingPathComponent("tmp-\(m.version)-\(UUID().uuidString.prefix(6))", isDirectory: true)
            try FileManager.default.createDirectory(at: tmp, withIntermediateDirectories: true)
            var total = 0
            do {
                for (ruta, hash) in m.archivos.sorted(by: { $0.key < $1.key }) {
                    let datos = try await descargar(base.appendingPathComponent(ruta))
                    total += datos.count
                    guard datos.count <= ActualizacionWeb.maxArchivo, total <= ActualizacionWeb.maxTotal else { throw Falla("tamaño excedido") }
                    guard ActualizacionWeb.hex(datos) == hash else { throw Falla("hash no coincide en \(ruta)") }
                    let destino = tmp.appendingPathComponent(ruta)
                    guard destino.standardizedFileURL.path.hasPrefix(tmp.standardizedFileURL.path) else { throw Falla("ruta fuera de la carpeta") }
                    try FileManager.default.createDirectory(at: destino.deletingLastPathComponent(), withIntermediateDirectories: true)
                    try datos.write(to: destino)
                }
                guard ActualizacionWeb.version(de: tmp) == m.version else { throw Falla("version.json no coincide con el manifiesto") }
                try instalar(version: m.version, desde: tmp)
            } catch {
                try? FileManager.default.removeItem(at: tmp)
                throw error
            }
            return .descargada(m.version)
        } catch {
            return .rechazada(String(describing: error).prefix(120).description)
        }
    }
    struct Falla: Error, CustomStringConvertible { let description: String; init(_ d: String) { description = d } }
}
