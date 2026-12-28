import Foundation
import Security

/// Llaves de API en el Llavero de macOS (clase «contraseña genérica», solo este usuario y este equipo).
/// Nunca se escriben en archivos, nunca pasan a la capa web y no se registran.
///
/// Todas viven en UNA sola entrada («la bóveda») y se leen una vez por arranque: macOS pregunta como
/// mucho una vez, no una vez por proveedor. Las entradas sueltas de versiones anteriores se pasan a la
/// bóveda la primera vez que se usan.
public enum Llavero {
    static let servicio = "com.inherent.labs.llaves"
    private static let boveda = "boveda"
    private static let candado = NSLock()
    nonisolated(unsafe) private static var memoria: [String: String]?
    /// La persona dijo que no (o falló la lectura): no insistir en este arranque ni escribir encima.
    nonisolated(unsafe) private static var cerrada = false

    private static func base(_ cuenta: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: servicio, kSecAttrAccount as String: cuenta]
    }

    private static func leerEntrada(_ cuenta: String) -> (OSStatus, Data?) {
        var q = base(cuenta)
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var r: CFTypeRef?
        let s = SecItemCopyMatching(q as CFDictionary, &r)
        return (s, r as? Data)
    }

    private static func abrir() -> [String: String]? {
        if let memoria { return memoria }
        if cerrada { return nil }
        let (s, datos) = leerEntrada(boveda)
        if s == errSecItemNotFound { memoria = [:] }
        else if s == errSecSuccess, let datos, let d = try? JSONDecoder().decode([String: String].self, from: datos) { memoria = d }
        else { cerrada = true }
        return memoria
    }

    private static func escribir(_ nuevas: [String: String]) -> Bool {
        guard let datos = try? JSONEncoder().encode(nuevas) else { return false }
        var s = SecItemUpdate(base(boveda) as CFDictionary, [kSecValueData as String: datos] as CFDictionary)
        if s == errSecItemNotFound {
            var item = base(boveda)
            item[kSecValueData as String] = datos
            item[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            item[kSecAttrLabel as String] = "Inherent labs · llaves"
            s = SecItemAdd(item as CFDictionary, nil)
        }
        if s == errSecSuccess { memoria = nuevas }
        return s == errSecSuccess
    }

    @discardableResult
    public static func guardar(_ valor: String, cuenta: String) -> Bool {
        candado.lock(); defer { candado.unlock() }
        guard var d = abrir() else { return false }
        d[cuenta] = valor
        return escribir(d)
    }

    public static func leer(_ cuenta: String) -> String? {
        candado.lock(); defer { candado.unlock() }
        guard var d = abrir() else { return nil }
        if let v = d[cuenta] { return v }
        let (s, datos) = leerEntrada(cuenta)
        if s == errSecItemNotFound { return nil }
        guard s == errSecSuccess, let datos, let v = String(data: datos, encoding: .utf8) else { cerrada = true; return nil }
        d[cuenta] = v
        _ = escribir(d)
        return v
    }

    /// Lee varias sin ocupar el hilo de la pantalla: si macOS está preguntando, la app sigue viva.
    public static func leerVarias(_ cuentas: [String]) async -> [String: String] {
        await Task.detached(priority: .userInitiated) {
            var r: [String: String] = [:]
            for c in cuentas { if let v = leer(c) { r[c] = v } }
            return r
        }.value
    }

    @discardableResult
    public static func borrar(_ cuenta: String) -> Bool {
        candado.lock(); defer { candado.unlock() }
        let s = SecItemDelete(base(cuenta) as CFDictionary)
        guard var d = abrir() else { return false }
        if d.removeValue(forKey: cuenta) != nil, !escribir(d) { return false }
        return s == errSecSuccess || s == errSecItemNotFound
    }
}
