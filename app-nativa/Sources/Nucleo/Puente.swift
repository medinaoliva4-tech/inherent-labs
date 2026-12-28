import Foundation

/// Reglas del puente con las superficies web (WKWebView). Viven en el núcleo para poder probarlas.
public enum ReglasPuente {
    public static let esquema = "inherent"
    public static let tipos: Set<String> = ["listo", "zonas", "navegar", "cerrarPaleta", "accion", "registro"]
    public static let acciones: Set<String> = ["espacio", "workspace", "tarea", "deshacer", "galeria", "editar"]

    /// Solo el marco principal, solo nuestro esquema y solo tipos conocidos. Un iframe o una página ajena no habla con la app.
    public static func acepta(tipo: String, marcoPrincipal: Bool, esquemaOrigen: String?) -> Bool {
        marcoPrincipal && esquemaOrigen == esquema && tipos.contains(tipo)
    }

    /// Ruta pedida dentro de `inherent://app/…`: nunca sale de la carpeta web (salvo la fuente compartida).
    public static func rutaSegura(_ ruta: String) -> Bool {
        if ruta == "fuentes/42dotSans.ttf" { return true }
        let partes = ruta.split(separator: "/")
        return !ruta.hasPrefix("/") && !partes.contains("..") && !partes.isEmpty
    }
}
