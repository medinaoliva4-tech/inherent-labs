import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// Habla con el servidor de la empresa: inicio de sesión por enlace (token de portador) y sincronía de documentos.
public struct ClienteServidor: Sendable {
    public var base: URL
    public var token: String
    public var sesion: URLSession
    public init(base: URL, token: String, sesion: URLSession = .shared) { self.base = base; self.token = token; self.sesion = sesion }

    public struct Error: Swift.Error, LocalizedError, Sendable {
        public let mensaje: String
        public var errorDescription: String? { mensaje }
    }

    static func fecha(_ s: String) -> Date? {
        let a = ISO8601DateFormatter(); a.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return a.date(from: s) ?? ISO8601DateFormatter().date(from: s)
    }

    private func pedir(_ ruta: String, metodo: String = "GET", cuerpo: Data? = nil) async throws -> Data {
        var r = URLRequest(url: URL(string: ruta, relativeTo: base)!.absoluteURL); r.httpMethod = metodo; r.timeoutInterval = 20
        r.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        if let cuerpo { r.httpBody = cuerpo; r.setValue("application/json", forHTTPHeaderField: "Content-Type") }
        let (d, resp) = try await sesion.data(for: r)
        let c = (resp as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(c) else {
            let m = (try? JSONSerialization.jsonObject(with: d) as? [String: Any])?["mensaje"] as? String
            throw Error(mensaje: c == 401 ? "La sesión caducó: vuelve a entrar." : (m ?? "El servidor respondió \(c)."))
        }
        return d
    }

    /// Sube cambios. Devuelve los ids que el servidor ignoró (había algo más reciente).
    @discardableResult
    public func empujar(_ docs: [DocSync], ambito: String = "persona") async throws -> (aceptados: Int, ignorados: Int) {
        guard !docs.isEmpty else { return (0, 0) }
        let iso = ISO8601DateFormatter()
        var cuerpoDocs: [[String: Any]] = []
        for d in docs {
            let obj = (try? JSONSerialization.jsonObject(with: d.datos)) as? [String: Any] ?? [:]
            cuerpoDocs.append(["tipo": d.tipo, "id": d.id.uuidString.lowercased(), "datos": obj, "borrado": d.borrado, "modificado": iso.string(from: d.modificado), "ambito": ambito])
        }
        var aceptados = 0, ignorados = 0
        for trozo in stride(from: 0, to: cuerpoDocs.count, by: 200) {
            let d = try await pedir("/v1/sync/empujar", metodo: "POST", cuerpo: JSONSerialization.data(withJSONObject: ["docs": Array(cuerpoDocs[trozo..<min(trozo + 200, cuerpoDocs.count)])]))
            let o = (try? JSONSerialization.jsonObject(with: d) as? [String: Any]) ?? [:]
            aceptados += (o["aceptados"] as? [Any])?.count ?? 0; ignorados += (o["ignorados"] as? [Any])?.count ?? 0
        }
        return (aceptados, ignorados)
    }

    /// Baja todo lo que cambió después del cursor (pagina sola).
    public func jalar(desde: Int) async throws -> (docs: [DocSync], cursor: Int) {
        var cursor = desde, todos: [DocSync] = []
        while true {
            let d = try await pedir("/v1/sync/jalar?desde=\(cursor)&limite=200")
            guard let o = try JSONSerialization.jsonObject(with: d) as? [String: Any], let lista = o["docs"] as? [[String: Any]] else { throw Error(mensaje: "Respuesta no válida del servidor.") }
            for x in lista {
                guard let tipo = x["tipo"] as? String, let id = (x["id"] as? String).flatMap(UUID.init), let m = (x["modificado"] as? String).flatMap(Self.fecha),
                      let datos = try? JSONSerialization.data(withJSONObject: x["datos"] ?? [:], options: [.sortedKeys]) else { continue }
                todos.append(DocSync(tipo: tipo, id: id, datos: datos, borrado: x["borrado"] as? Bool ?? false, modificado: m))
            }
            cursor = Int((o["cursor"] as? Double) ?? Double(cursor))
            if o["hayMas"] as? Bool != true { break }
        }
        return (todos, cursor)
    }

    /// Pide que el servidor mande el enlace de acceso al correo (el servidor no revela si el correo existe).
    public static func pedirEnlace(base: URL, correo: String, sesion: URLSession = .shared) async throws {
        var r = URLRequest(url: base.appendingPathComponent("api/auth/sign-in/magic-link")); r.httpMethod = "POST"
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.httpBody = try JSONSerialization.data(withJSONObject: ["email": correo])
        let (_, resp) = try await sesion.data(for: r)
        guard let c = (resp as? HTTPURLResponse)?.statusCode, (200..<300).contains(c) else { throw Error(mensaje: "No se pudo pedir el enlace.") }
    }

    /// Canjea el enlace (o su token) y devuelve el token de portador que se guarda en el Llavero.
    public static func entrar(base: URL, enlace: String, sesion: URLSession = .shared) async throws -> String {
        let t = enlace.trimmingCharacters(in: .whitespacesAndNewlines)
        var url: URL
        if let u = URL(string: t), u.scheme?.hasPrefix("http") == true, let c = URLComponents(url: u, resolvingAgainstBaseURL: false), let tok = c.queryItems?.first(where: { $0.name == "token" })?.value {
            var v = URLComponents(url: base.appendingPathComponent("api/auth/magic-link/verify"), resolvingAgainstBaseURL: false)!
            v.queryItems = [URLQueryItem(name: "token", value: tok)]; url = v.url!
        } else {
            var v = URLComponents(url: base.appendingPathComponent("api/auth/magic-link/verify"), resolvingAgainstBaseURL: false)!
            v.queryItems = [URLQueryItem(name: "token", value: t)]; url = v.url!
        }
        let (_, resp) = try await sesion.data(from: url)
        guard let h = resp as? HTTPURLResponse, let token = h.value(forHTTPHeaderField: "set-auth-token"), !token.isEmpty else { throw Error(mensaje: "El enlace no sirvió: pide otro.") }
        return token
    }
}
