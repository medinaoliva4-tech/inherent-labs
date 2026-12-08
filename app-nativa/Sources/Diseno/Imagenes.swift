import SwiftUI
import ImageIO

/// Carga imágenes de archivo sin AppKit ni UIKit (sirve en Mac e iPhone).
public enum Imagenes {
    nonisolated(unsafe) private static var cache: [URL: CGImage] = [:]
    public static func cg(_ url: URL?) -> CGImage? {
        guard let url else { return nil }
        if let c = cache[url] { return c }
        guard let src = CGImageSourceCreateWithURL(url as CFURL, nil), let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else { return nil }
        cache[url] = img
        return img
    }
}

/// Marca «Inherent labs» exportada de Figma (Marca/Inherent labs 415:1860, a 4x).
public struct Marca: View {
    var alto: CGFloat
    public init(alto: CGFloat = 22.4) { self.alto = alto }
    public var body: some View {
        if let img = Imagenes.cg(RecursosDiseno.url("logo", "png")) {
            Image(decorative: img, scale: 4).resizable().interpolation(.high).aspectRatio(contentMode: .fit).frame(height: alto)
                .accessibilityLabel("Inherent labs")
        } else {
            Text("Inherent labs").texto(tam: 22, peso: 600)
        }
    }
}
