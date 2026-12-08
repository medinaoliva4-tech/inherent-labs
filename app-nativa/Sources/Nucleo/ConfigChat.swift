import Foundation

/// Configuración del Chat Interface que se guarda en disco (Application Support). Nunca lleva llaves:
/// esas viven en el Llavero y se juntan con esto solo al mandarlo al motor.
public struct ConfigChat: Codable, Equatable, Sendable {
    public struct Proyecto: Codable, Equatable, Sendable, Identifiable {
        public var ruta: String
        public var nombre: String
        /// Cliente al que pertenece (las carpetas elegidas a mano pueden no tenerlo).
        public var cliente: String?
        public var id: String { ruta }
        public init(ruta: String, nombre: String, cliente: String? = nil) { self.ruta = ruta; self.nombre = nombre; self.cliente = cliente }
    }
    public var proyectos: [Proyecto] = []
    public var proyectoActual: String?
    /// Lo que edita la web (proveedores sin llave, niveles, MCP, valores por defecto), tal cual, en JSON.
    public var motor: Data?

    public init() {}

    /// Configuración inicial: «Servidor Inherent» listo para su llave virtual y niveles vacíos.
    public static var motorInicial: [String: Any] { motorInicial(para: .prueba) }
    public static func motorInicial(para cuenta: Cuenta) -> [String: Any] { [
        "proveedores": [["id": "inherent", "activo": true, "base": "http://127.0.0.1:4000", "modelos": ["nivel-alto", "nivel-medio", "nivel-bajo", "cp-kimi-k3", "cp-glm-5.3"]]],
        "niveles": ["alto": ["inherent:nivel-alto", "inherent:cp-kimi-k3"], "medio": ["inherent:cp-kimi-k3", "inherent:cp-glm-5.3", "inherent:nivel-medio"], "bajo": ["inherent:nivel-bajo"]],
        "mcp": [],
        "modeloPorDefecto": "auto",
        "esfuerzoPorDefecto": "medium",
        "clientes": cuenta.clientesIniciales,
    ] }

    public mutating func agregar(proyecto ruta: String) {
        let limpio = URL(fileURLWithPath: ruta).standardizedFileURL.path
        if !proyectos.contains(where: { $0.ruta == limpio }) {
            proyectos.insert(Proyecto(ruta: limpio, nombre: URL(fileURLWithPath: limpio).lastPathComponent), at: 0)
        }
        proyectoActual = limpio
    }

    /// Nombre usable como carpeta (el motor aplica la misma regla en `sesion.mjs`).
    public static func nombreSeguro(_ nombre: String) -> String {
        let limpio = String(nombre.map { "/:\\".contains($0) ? "-" : $0 }).trimmingCharacters(in: .whitespacesAndNewlines)
        return String(limpio.drop { $0 == "." }.prefix(80))
    }

    /// Carpetas que no se aceptan como proyecto (la raíz, la carpeta personal o del sistema).
    public static func carpetaValida(_ ruta: String, casa: String = NSHomeDirectory()) -> Bool {
        let p = URL(fileURLWithPath: ruta).standardizedFileURL.path
        let prohibidas = ["/", casa, "/System", "/Library", "/Applications", "/usr", "/bin", "/etc", "/private", "/Users"]
        return !prohibidas.contains(p) && p.hasPrefix("/")
    }
}
