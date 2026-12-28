import SwiftUI

/// Vidrio solo para navegación: barra lateral, barra superior, dock, buscador, menús y hojas (guía 14 «Vidrio»).
/// Usa el Liquid Glass real del sistema y, encima, el borde degradado del diseño (blanco 42 % → 12 % → 3 %).
/// Con «Reducir transparencia» pasa a sólido sin perder borde ni sombra.
public enum ClaseVidrio: Sendable {
    case barra      // barra lateral (relleno blanco 9 %)
    case control    // botones redondos, reloj, buscador, dock
    case menu       // popovers y menús (#3A3A37 al 55 %)
    case hoja       // hojas grandes (galería de widgets)
    case acento     // botón ＋ azul

    var tinte: Color {
        switch self {
        case .barra: Color.white.opacity(0.06)
        case .control: Color.white.opacity(0.09)
        case .menu: Color(hex: 0x3A3A37, 0.55)
        case .hoja: Color(hex: 0x30302E, 0.55)
        case .acento: Tono.azul
        }
    }
    var solido: Color {
        switch self {
        case .barra: Color(hex: 0x2E2E2C)
        case .control: Color(hex: 0x333331)
        case .menu: Color(hex: 0x353533)
        case .hoja: Color(hex: 0x2B2B29)
        case .acento: Tono.azul
        }
    }
    var borde: LinearGradient {
        let a: Double = self == .acento ? 0.5 : (self == .menu ? 0.45 : 0.42)
        return LinearGradient(stops: [.init(color: .white.opacity(a), location: 0), .init(color: .white.opacity(0.12), location: 0.35), .init(color: .white.opacity(0.03), location: 1)], startPoint: .top, endPoint: .bottom)
    }
    var sombra: Sombra {
        switch self {
        case .barra, .hoja: .vidrio
        case .control, .acento: .boton
        case .menu: .menu
        }
    }
}

struct Vidrio<S: InsettableShape>: ViewModifier {
    @Environment(\.accessibilityReduceTransparency) private var reducir
    var forma: S
    var clase: ClaseVidrio
    var interactivo: Bool
    var morfo: (id: String, ns: Namespace.ID)? = nil

    func body(content: Content) -> some View {
        if let m = morfo, !reducir {
            // Dentro de un GlassEffectContainer el vidrio debe ir en la vista misma (no en el fondo):
            // así el sistema lo dibuja detrás del contenido y puede morfarlo con otra pieza del mismo id.
            content
                .glassEffect(Glass.clear.tint(clase.tinte).interactive(interactivo), in: forma)
                .glassEffectID(m.id, in: m.ns)
                .overlay { forma.strokeBorder(clase.borde, lineWidth: 1).allowsHitTesting(false) }
                .background { SombraExterior(forma: forma, sombra: clase.sombra) }
        } else {
            capas(content)
        }
    }

    private func capas(_ content: Content) -> some View {
        // El vidrio va como capa de fondo: el contenido encima conserva sus colores exactos (azul #0A84FF, textos).
        content
            .background {
                ZStack {
                    SombraExterior(forma: forma, sombra: clase.sombra)
                    Color.clear.modifier(Cristal(forma: forma, clase: clase, interactivo: interactivo, reducir: reducir, morfo: morfo))
                    forma.strokeBorder(clase.borde, lineWidth: 1)
                }
                .allowsHitTesting(false)
            }
    }
}

private struct Cristal<S: Shape>: ViewModifier {
    var forma: S, clase: ClaseVidrio, interactivo: Bool, reducir: Bool
    var morfo: (id: String, ns: Namespace.ID)?
    func body(content: Content) -> some View {
        if reducir || clase == .acento {
            content.background(forma.fill(clase.solido))
        } else if let m = morfo {
            // Vidrio líquido que se transforma en otra pieza con el mismo id (dock ↔ pestaña).
            content.glassEffect((clase == .menu || clase == .hoja ? Glass.regular : Glass.clear).tint(clase.tinte).interactive(interactivo), in: forma)
                .glassEffectID(m.id, in: m.ns)
        } else {
            content.glassEffect((clase == .menu || clase == .hoja ? Glass.regular : Glass.clear).tint(clase.tinte).interactive(interactivo), in: forma)
        }
    }
}

/// Sombra que solo se ve por fuera de la forma (para no oscurecer el vidrio por dentro).
public struct SombraExterior<S: Shape>: View {
    var forma: S, sombra: Sombra
    public init(forma: S, sombra: Sombra) { self.forma = forma; self.sombra = sombra }
    public var body: some View {
        forma.fill(Color.black)
            .shadow(color: sombra.color, radius: sombra.radio, y: sombra.y)
            .mask {
                Rectangle().padding(-sombra.radio * 4)
                    .overlay(forma.blendMode(.destinationOut))
                    .compositingGroup()
            }
            .allowsHitTesting(false)
    }
}

public extension View {
    func vidrio<S: InsettableShape>(_ forma: S, _ clase: ClaseVidrio = .control, interactivo: Bool = false) -> some View {
        modifier(Vidrio(forma: forma, clase: clase, interactivo: interactivo))
    }
    /// Vidrio que morfa con otra pieza del mismo `id` dentro de un `GlassEffectContainer`.
    func vidrio<S: InsettableShape>(_ forma: S, _ clase: ClaseVidrio, morfo id: String, en ns: Namespace.ID) -> some View {
        modifier(Vidrio(forma: forma, clase: clase, interactivo: true, morfo: (id, ns)))
    }
    func vidrio(radio: CGFloat, _ clase: ClaseVidrio = .control, interactivo: Bool = false) -> some View {
        modifier(Vidrio(forma: RoundedRectangle(cornerRadius: radio, style: .continuous), clase: clase, interactivo: interactivo))
    }
}
