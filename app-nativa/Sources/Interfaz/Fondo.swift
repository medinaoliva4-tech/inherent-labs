import SwiftUI
import Diseno

/// Fondo de la ventana: tinte #262624 casi opaco sobre el esmerilado del sistema y las cuatro luces de la plantilla 442:19721.
/// «Siempre debe haber algo detrás» del vidrio: azul tras la barra lateral, azul suave arriba, cálida abajo a la izquierda.
public struct Fondo: View {
    @Environment(\.accessibilityReduceTransparency) private var reducir
    /// Opacidad del tinte sobre el vidrio de la ventana (1 = opaco). Calibrado a ojo contra Figma.
    public static var opacidadTinte: Double = 0.9
    public init() {}

    public var body: some View {
        GeometryReader { g in
            let W = g.size.width, H = g.size.height
            ZStack(alignment: .topLeading) {
                Tono.fondo.opacity(reducir ? 1 : Self.opacidadTinte)
                luz(0xFAF9F5, 0.07, x: W - 820, y: -420, w: 1100, h: 760)       // luz ambiente
                luz(0xFAF7F0, 0.13, x: -200, y: H - 340, w: 700, h: 560)        // cálida · abajo a la izquierda
                luz(Apariencia.shared.acento.luz.suave, 0.16, x: W - 680, y: -380, w: 900, h: 620)        // azul · contenida arriba
                luz(Apariencia.shared.acento.luz.fuerte, 0.42, x: -260, y: -220, w: 820, h: 760)           // azul · detrás del sidebar
            }
            .frame(width: W, height: H, alignment: .topLeading)
        }
        .ignoresSafeArea()
        .allowsHitTesting(false)
    }

    private func luz(_ c: UInt32, _ a: Double, x: CGFloat, y: CGFloat, w: CGFloat, h: CGFloat) -> some View {
        Rectangle()
            .fill(EllipticalGradient(colors: [Color(hex: c, a), Color(hex: c, 0)], center: .center, startRadiusFraction: 0, endRadiusFraction: 0.5))
            .frame(width: w, height: h)
            .offset(x: x, y: y)
    }
}
