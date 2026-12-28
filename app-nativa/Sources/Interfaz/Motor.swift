import Foundation
import Observation

/// Proceso del motor local (Node + Agent SDK). Habla JSON por líneas en stdin/stdout:
/// solo esta app tiene las tuberías, no se abre ningún puerto. Si se cae, se vuelve a lanzar.
@MainActor @Observable
public final class Motor {
    public private(set) var vivo = false
    public private(set) var version: String?
    public private(set) var error: String?
    /// Eventos del motor (sesión, evento). Los reparte el estado del chat.
    @ObservationIgnored public var alEvento: ((String?, [String: Any]) -> Void)?
    /// Se llama cada vez que el motor arranca (para mandarle la configuración con llaves).
    @ObservationIgnored public var alArrancar: (() -> Void)?

    #if os(macOS)
    @ObservationIgnored private var proc: Process?
    @ObservationIgnored private var entrada: FileHandle?
    #endif
    @ObservationIgnored private var n = 0
    @ObservationIgnored private var esperando: [Int: CheckedContinuation<Any, Error>] = [:]
    @ObservationIgnored private var buffer = Data()
    @ObservationIgnored private var reintentos = 0

    public init() {}
    /// Carpeta de datos de la cuenta abierta (historial de chats).
    @ObservationIgnored public var carpetaDatos: String?

    /// Dónde está node y el motor (dentro del .app, o en el repo al desarrollar).
    static func rutas() -> (node: String, motor: String)? {
        let fm = FileManager.default
        let env = ProcessInfo.processInfo.environment
        let nodes = [env["INHERENT_NODE"], "/opt/homebrew/bin/node", "/usr/local/bin/node", "\(NSHomeDirectory())/.volta/bin/node"].compactMap { $0 }
        guard let node = nodes.first(where: { fm.isExecutableFile(atPath: $0) }) else { return nil }
        var motores = [env["INHERENT_MOTOR"]].compactMap { $0 }
        if let r = Bundle.main.resourceURL?.appendingPathComponent("motor/motor.mjs").path { motores.append(r) }
        // Al desarrollar (swift run): el motor vive junto al paquete.
        motores.append(URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("../../motor/motor.mjs").standardizedFileURL.path)
        guard let motor = motores.first(where: { fm.fileExists(atPath: $0) }) else { return nil }
        return (node, motor)
    }

    public func arrancar() {
        #if os(macOS)
        guard proc == nil else { return }
        guard let r = Self.rutas() else { error = "No encontré Node 22 o el motor. Instala Node (brew install node) y vuelve a abrir."; return }
        let p = Process()
        p.executableURL = URL(fileURLWithPath: r.node)
        p.arguments = ["--no-warnings", r.motor]
        // Entorno mínimo: sin llaves heredadas. Las llaves entran luego por «configurar».
        var env: [String: String] = [:]
        let actual = ProcessInfo.processInfo.environment
        for k in ["HOME", "USER", "LANG", "TMPDIR", "SHELL", "INHERENT_DATOS", "INHERENT_LITELLM"] { if let v = actual[k] { env[k] = v } }
        env["PATH"] = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        // Solo al desarrollar: llaves de prueba por entorno (INHERENT_DEV_LLAVE_<PROVEEDOR>), nunca guardadas.
        for (k, v) in actual where k.hasPrefix("INHERENT_DEV_LLAVE_") { env[k] = v }
        if let carpetaDatos { env["INHERENT_DATOS"] = carpetaDatos }
        p.environment = env
        let sIn = Pipe(), sOut = Pipe(), sErr = Pipe()
        p.standardInput = sIn; p.standardOutput = sOut; p.standardError = sErr
        sOut.fileHandleForReading.readabilityHandler = { [weak self] h in
            let d = h.availableData
            guard !d.isEmpty else { return }
            Task { @MainActor in self?.recibir(d) }
        }
        sErr.fileHandleForReading.readabilityHandler = { h in
            let d = h.availableData
            if !d.isEmpty, let s = String(data: d, encoding: .utf8) { FileHandle.standardError.write(Data(("motor› " + s).utf8)) }
        }
        p.terminationHandler = { [weak self] _ in Task { @MainActor in self?.caido() } }
        do { try p.run() } catch { self.error = "No pude lanzar el motor: \(error.localizedDescription)"; return }
        proc = p
        entrada = sIn.fileHandleForWriting
        #endif
    }

    public func detener() {
        #if os(macOS)
        proc?.terminationHandler = nil
        try? entrada?.close()
        proc?.terminate()
        proc = nil
        vivo = false
        for (_, c) in esperando { c.resume(throwing: ErrorMotor.caido) }
        esperando = [:]
        #endif
    }

    private func caido() {
        #if os(macOS)
        proc = nil
        vivo = false
        for (_, c) in esperando { c.resume(throwing: ErrorMotor.caido) }
        esperando = [:]
        reintentos += 1
        guard reintentos < 5 else { error = "El motor se cerró varias veces. Revisa la consola."; return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { [weak self] in self?.arrancar() }
        #endif
    }

    private func recibir(_ d: Data) {
        buffer.append(d)
        while let i = buffer.firstIndex(of: 10) {
            let linea = buffer[buffer.startIndex..<i]
            buffer.removeSubrange(buffer.startIndex...i)
            guard let obj = try? JSONSerialization.jsonObject(with: linea) as? [String: Any], let tipo = obj["tipo"] as? String else { continue }
            if tipo == "respuesta" {
                guard let id = obj["rid"] as? Int, let c = esperando.removeValue(forKey: id) else { continue }
                if obj["ok"] as? Bool == true { c.resume(returning: obj["datos"] ?? [:]) } else { c.resume(throwing: ErrorMotor.respuesta(obj["error"] as? String ?? "error")) }
            } else if tipo == "evento", let e = obj["e"] as? [String: Any] {
                if e["tipo"] as? String == "motor.listo" {
                    vivo = true; error = nil; version = e["version"] as? String; reintentos = 0
                    alArrancar?()
                }
                alEvento?(obj["sesion"] as? String, e)
            }
        }
    }

    /// Pide algo al motor y espera la respuesta.
    @discardableResult
    public func pedir(_ tipo: String, _ datos: [String: Any] = [:]) async throws -> Any {
        #if os(macOS)
        guard let entrada, proc != nil else { throw ErrorMotor.caido }
        n += 1
        let id = n
        var m = datos; m["tipo"] = tipo; m["rid"] = id
        let linea = try JSONSerialization.data(withJSONObject: m) + Data([10])
        return try await withCheckedThrowingContinuation { c in
            esperando[id] = c
            entrada.write(linea)
        }
        #else
        throw ErrorMotor.caido
        #endif
    }

    public enum ErrorMotor: LocalizedError {
        case caido, respuesta(String)
        public var errorDescription: String? {
            switch self { case .caido: "El motor no está corriendo"; case .respuesta(let s): s }
        }
    }
}
