import SwiftUI

// Tokens «Apple oscuro» de Figma (variables 440:17038) y `plan/14-guia-figma.md`.
// Regla: hay un solo acento, el que la persona elija (azul, beige, gris o café). Los nombres «azul…» son el acento. Verde = terminado, naranja = urgencia o atraso, rojo = bloqueo, error o grabando.

public extension Color {
    init(hex v: UInt32, _ a: Double = 1) {
        self.init(.sRGB, red: Double(v >> 16 & 255) / 255, green: Double(v >> 8 & 255) / 255, blue: Double(v & 255) / 255, opacity: a)
    }
}

/// Color de acento de la plataforma. Se guarda en este equipo y las vistas que lo usan se redibujan al cambiarlo.
public enum Acento: String, CaseIterable, Sendable, Identifiable {
    case azul, beige, gris, cafe
    public var id: String { rawValue }
    public var nombre: String { self == .cafe ? "Café" : rawValue.capitalized }
    /// base, texto, claro, suave, barra, texto encima del acento, extremo del degradado
    var hex: (base: UInt32, texto: UInt32, claro: UInt32, suave: UInt32, barra: UInt32, sobre: UInt32, hondo: UInt32) {
        switch self {
        case .azul: (0x0A84FF, 0x59A8FF, 0x9ECCFF, 0x1B3046, 0x2B4D70, 0xFFFFFF, 0x0A73EB)
        case .beige: (0xD8C3A5, 0xE3D2B8, 0xEFE3CF, 0x3B3428, 0x5C513E, 0x2A241B, 0xC4AD8B)
        case .gris: (0xB4B2AA, 0xD0CEC5, 0xE6E4DC, 0x3D3D3A, 0x57564F, 0x1F1E1D, 0x9A988F)
        case .cafe: (0x97694A, 0xD3A883, 0xE8CBB0, 0x3A2C21, 0x5E4431, 0xFFFFFF, 0x7F563A)
        }
    }
    public var muestra: Color { Color(hex: hex.base) }
    public var luz: (suave: UInt32, fuerte: UInt32) { (self == .azul ? 0x5C99FF : hex.texto, hex.base) }
}

@Observable public final class Apariencia: @unchecked Sendable {
    public static let shared = Apariencia()
    public var acento: Acento = Acento(rawValue: UserDefaults.standard.string(forKey: "acento") ?? "") ?? .azul {
        didSet { UserDefaults.standard.set(acento.rawValue, forKey: "acento") }
    }
}

public enum Tono {
    // Fondos
    public static let fondo = Color(hex: 0x262624)
    public static let superficie = Color(hex: 0x1F1E1D)
    public static let tarjeta = Color(hex: 0x30302E)
    public static let hover = Color(hex: 0x3A3A37)
    public static let hundido = Color(hex: 0x222220)      // filas dentro de una tarjeta
    public static let pista = Color(hex: 0x333330)        // fondo de barras de avance
    public static let anilloFondo = Color(hex: 0x212120)
    public static let pasoVacio = Color(hex: 0x40403D)
    public static let guia = Color(hex: 0x3A3A37)         // líneas de hora
    // Texto
    public static let texto = Color(hex: 0xFAF9F5)
    public static let texto2 = Color(hex: 0xC2C0B6)
    public static let texto3 = Color(hex: 0x9C9A92)
    // Acento único
    public static var azul: Color { Color(hex: Apariencia.shared.acento.hex.base) }
    public static var azulTexto: Color { Color(hex: Apariencia.shared.acento.hex.texto) }
    public static var azulClaro: Color { Color(hex: Apariencia.shared.acento.hex.claro) }
    public static var azulSuave: Color { Color(hex: Apariencia.shared.acento.hex.suave) }    // chip elegido, sin transparencia
    public static var azulBarra: Color { Color(hex: Apariencia.shared.acento.hex.barra) }    // barras de días pasados
    // Semánticos (solo con su significado)
    public static let verde = Color(hex: 0x30D158)
    public static let naranja = Color(hex: 0xFF9F0A)
    public static let naranjaSuave = Color(hex: 0x402E12)
    public static let rojo = Color(hex: 0xFF453A)
    public static let enCurso = Color(hex: 0x74C493)      // punto del reloj corriendo (estado/listo en Figma)
    // Líneas
    public static let borde = Color(hex: 0x4A4A46)        // borde de tarjeta de widget
    public static let lineaVidrio = Color.white.opacity(0.10)
    public static let separador = Color(hex: 0x5C5C59)
    public static let seleccionVidrio = Color.white.opacity(0.07)

    /// Degradado vertical a partir de dos hex (íconos de app, avatares).
    public static func degradado(_ c: (UInt32, UInt32)) -> LinearGradient {
        LinearGradient(colors: [Color(hex: c.0), Color(hex: c.1)], startPoint: .top, endPoint: .bottom)
    }
    public static var degradadoAzul: LinearGradient { LinearGradient(colors: [azulTexto, Color(hex: Apariencia.shared.acento.hex.hondo)], startPoint: .top, endPoint: .bottom) }
    /// Texto e íconos puestos encima del acento (oscuros sobre beige y gris).
    public static var sobreAzul: Color { Color(hex: Apariencia.shared.acento.hex.sobre) }
    public static let degradadoTarjeta = LinearGradient(colors: [Color(hex: 0x3C3C39), Color(hex: 0x282826)], startPoint: .top, endPoint: .bottom)
}

/// Espaciado (múltiplos de 4 con los saltos de Figma).
public enum Espacio {
    public static let xs: CGFloat = 4, s: CGFloat = 8, m: CGFloat = 12, l: CGFloat = 16, xl: CGFloat = 24, xxl: CGFloat = 32
    /// Margen izquierdo del contenido (barra 12 + 248 + 24).
    public static let contenidoX: CGFloat = 284
    public static let entreWidgets: CGFloat = 16
    public static let entreFilas: CGFloat = 24
}

public enum Radio {
    public static let fila: CGFloat = 8, selector: CGFloat = 12, popover: CGFloat = 16, menu: CGFloat = 18
    public static let barra: CGFloat = 22, widget: CGFloat = 26, dock: CGFloat = 24, filaTarjeta: CGFloat = 15
}

public struct Sombra: Sendable {
    public var color: Color, radio: CGFloat, y: CGFloat
    /// Figma DROP_SHADOW radius → SwiftUI radius ≈ r/2.
    public static let widget = Sombra(color: .black.opacity(0.40), radio: 15, y: 14)
    public static let vidrio = Sombra(color: .black.opacity(0.45), radio: 30, y: 24)
    public static let boton = Sombra(color: .black.opacity(0.35), radio: 7, y: 5)
    public static let menu = Sombra(color: .black.opacity(0.55), radio: 24, y: 18)
    public static let icono = Sombra(color: .black.opacity(0.35), radio: 5, y: 4)
}

public extension View {
    func sombra(_ s: Sombra) -> some View { shadow(color: s.color, radius: s.radio, y: s.y) }
}

/// Animaciones (apple-design y emilkowalski/animate): resortes interrumpibles del sistema.
/// Sin rebote por defecto (amortiguamiento 1); el rebote solo al soltar algo arrastrado.
/// Con «Reducir movimiento» todo pasa a un fundido corto: sin desplazamientos ni escalas.
public enum Movimiento {
    /// Lo pone la app al arrancar y cuando cambia la preferencia del sistema.
    nonisolated(unsafe) public static var reducir = false
    static let fundido = Animation.easeInOut(duration: 0.16)
    public static var rapido: Animation { reducir ? fundido : .spring(duration: 0.26, bounce: 0) }
    public static var suave: Animation { reducir ? fundido : .spring(duration: 0.36, bounce: 0) }
    /// Solo para soltar tras arrastrar (o cuando un elemento «cae» en su lugar).
    public static var rebote: Animation { reducir ? fundido : .spring(duration: 0.42, bounce: 0.18) }
    /// Menús, popovers y hojas: crecen desde su origen, sin rebote.
    public static var menu: Animation { reducir ? fundido : .spring(duration: 0.3, bounce: 0) }
}

/// Transiciones con origen (el menú sale de su botón). Con «Reducir movimiento», solo fundido.
public enum Transicion {
    public static func desde(_ ancla: UnitPoint, escala: CGFloat = 0.94) -> AnyTransition {
        Movimiento.reducir ? .opacity : .scale(scale: escala, anchor: ancla).combined(with: .opacity)
    }
    public static func borde(_ e: Edge) -> AnyTransition { Movimiento.reducir ? .opacity : .move(edge: e).combined(with: .opacity) }
}
