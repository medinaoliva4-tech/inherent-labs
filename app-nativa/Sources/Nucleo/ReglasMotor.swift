import Foundation

/// Reglas entre la capa web del chat, la app y el motor local. Viven en el núcleo para probarlas.
public enum ReglasMotor {
    /// Comandos del motor que la web puede pedir. «configurar» (lleva llaves) solo lo manda la app.
    public static let desdeWeb: Set<String> = [
        "hola", "directorio.skills", "directorio.skillTexto", "directorio.mcp", "skills.lista", "skills.guardar", "mcp.iniciarSesion", "proveedores.vista", "proveedor.probar", "mcp.probar", "modelos.medir", "capacidad.vista",
        "proyecto.arbol", "proyecto.leer", "proyecto.agentes",
        "sesion.crear", "sesion.abrir", "sesion.lista", "sesion.enviar", "sesion.rehacer", "sesion.ajustar", "sesion.cancelar", "sesion.responder", "sesion.borrar",
        "cambios.lista", "cambios.revertir", "cambios.aceptar", "terminal.cancelar",
        "reglas.lista", "reglas.quitar", "registro.lista",
        "sesion.renombrar", "sesion.fijar",
        "biblioteca.arbol", "biblioteca.leer", "biblioteca.guardar", "biblioteca.crear", "biblioteca.renombrar", "biblioteca.mover", "biblioteca.borrar", "biblioteca.buscar",
        "programadas.lista", "programadas.guardar", "programadas.borrar", "programadas.correr",
        "artefactos.lista", "cuentas.estado", "avisos.estado", "avisos.configurar", "avisos.probar",
    ]

    /// Mensajes que la superficie del chat puede mandar a la app.
    public static let tiposWeb: Set<String> = ["listo", "motor", "config.guardar", "llave.pedir", "llave.borrar", "carpeta.elegir", "proyecto.nuevo", "contexto.abrir", "terminal", "navegar", "registro", "zonas", "abrir.archivo", "cuenta.cambiar", "dictado", "guardar.archivo", "voz", "cuenta.abrirTerminal", "enlace.abrir", "biblioteca.importar", "acento"]

    /// Claves que nunca deben viajar desde la web (las llaves solo entran por la hoja nativa).
    static let prohibidas: Set<String> = ["llave", "key", "apikey", "api_key", "token", "secreto", "password", "contrasena"]

    public static func acepta(comando: String) -> Bool { desdeWeb.contains(comando) }

    /// Quita cualquier campo con nombre de llave, a cualquier profundidad.
    public static func limpiar(_ v: Any) -> Any {
        if let d = v as? [String: Any] {
            var r: [String: Any] = [:]
            for (k, x) in d where !prohibidas.contains(k.lowercased()) { r[k] = limpiar(x) }
            return r
        }
        if let a = v as? [Any] { return a.map(limpiar) }
        return v
    }

    /// Cuenta del Llavero para cada proveedor o secreto de MCP (solo letras, números, «:», «-» y «_»).
    public static func cuenta(_ s: String) -> String? {
        let ok = !s.isEmpty && s.count <= 80 && s.allSatisfy { $0.isLetter || $0.isNumber || ":-_.".contains($0) }
        return ok ? s : nil
    }
}
