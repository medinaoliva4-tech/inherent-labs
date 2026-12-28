import SwiftUI
import CoreText

/// 42dot Sans (SIL Open Font License 1.1, se empaqueta con la app; licencia en Recursos/OFL.txt).
/// Es una fuente variable: el peso se fija con el eje `wght`, igual que en Figma (500, 560, 600).
public enum Tipografia {
    public static let familia = "42dot Sans"
    nonisolated(unsafe) private static var registrada = false
    nonisolated(unsafe) private static var cache: [String: Font] = [:]

    /// Registra la fuente del paquete para este proceso. Si falla, se usa la del sistema.
    public static func registrar() {
        guard !registrada else { return }
        registrada = true
        if let url = RecursosDiseno.url("42dotSans", "ttf") {
            CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
        }
    }

    public static var disponible: Bool {
        registrar()
        let f = CTFontCreateWithName(familia as CFString, 12, nil)
        return (CTFontCopyFamilyName(f) as String) == familia
    }

    /// Fuente con peso exacto del eje variable.
    public static func fuente(_ tam: CGFloat, _ peso: CGFloat = 500) -> Font {
        let clave = "\(tam)-\(peso)"
        if let f = cache[clave] { return f }
        registrar()
        let f: Font
        if disponible {
            let wght = 0x77676874 // 'wght'
            let desc = CTFontDescriptorCreateWithAttributes([
                kCTFontFamilyNameAttribute: familia,
                kCTFontVariationAttribute: [wght: peso],
            ] as CFDictionary)
            f = Font(CTFontCreateWithFontDescriptor(desc, tam, nil))
        } else {
            f = .system(size: tam, weight: peso >= 590 ? .semibold : peso >= 450 ? .medium : .regular)
        }
        cache[clave] = f
        return f
    }
}

/// Estilos de texto de Figma («Inherent labs/…»). `tracking` en puntos = tamaño × porcentaje.
public enum Texto {
    case pantalla      // 40 SemiBold, -2.5 %
    case cifra         // 40 SemiBold
    case cifraMedia    // 36 SemiBold
    case evento        // 22 SemiBold
    case titulo        // 16 SemiBold (título de widget)
    case cuerpo        // 15 Regular (buscador)
    case reloj         // 15 wght 560
    case fila          // 14 Medium
    case filaFuerte    // 14 SemiBold
    case interfaz      // 13 Medium +0.5 %
    case interfazFuerte// 13 SemiBold
    case detalle       // 12 Medium
    case pequeno       // 11 Medium
    case pequenoFuerte // 11 SemiBold
    case seccion       // 11 SemiBold +6 % mayúsculas
    case eje           // 10.5 Medium

    var medidas: (CGFloat, CGFloat, CGFloat) { // tamaño, peso, tracking %
        switch self {
        case .pantalla: (40, 600, -2.5)
        case .cifra: (40, 600, 0)
        case .cifraMedia: (36, 600, -1)
        case .evento: (22, 600, -0.5)
        case .titulo: (16, 600, 0)
        case .cuerpo: (15, 400, 0)
        case .reloj: (15, 560, 0)
        case .fila: (14, 500, 0)
        case .filaFuerte: (14, 600, 0)
        case .interfaz: (13, 500, 0.5)
        case .interfazFuerte: (13, 600, 0)
        case .detalle: (12, 500, 0)
        case .pequeno: (11, 500, 0)
        case .pequenoFuerte: (11, 600, 0)
        case .seccion: (11, 600, 6)
        case .eje: (10.5, 500, 0)
        }
    }
}

public extension View {
    func texto(_ t: Texto, _ color: Color = Tono.texto) -> some View {
        let (tam, peso, pct) = t.medidas
        return font(Tipografia.fuente(tam, peso)).tracking(tam * pct / 100).foregroundStyle(color)
    }
    func texto(tam: CGFloat, peso: CGFloat, _ color: Color = Tono.texto) -> some View {
        font(Tipografia.fuente(tam, peso)).foregroundStyle(color)
    }
}

/// Acceso a los recursos del módulo (fuente, logo).
public enum RecursosDiseno {
    public static func url(_ nombre: String, _ ext: String) -> URL? {
        paquete.url(forResource: nombre, withExtension: ext, subdirectory: "Recursos")
    }
    /// Dentro del .app los recursos van en Contents/Resources (así la firma queda sellada); en `swift run`, junto al binario.
    public static func paquete(_ nombre: String) -> Bundle? {
        if let u = Bundle.main.resourceURL?.appendingPathComponent("InherentLabs_\(nombre).bundle"), let b = Bundle(url: u) { return b }
        return nil
    }
    static let paquete: Bundle = paquete("Diseno") ?? .module
}
