// Ícono de la app de teléfono: la marca original, sin cambios, centrada sobre el fondo de la app.
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let args = CommandLine.arguments
let marca = CGImageSourceCreateImageAtIndex(CGImageSourceCreateWithURL(URL(fileURLWithPath: args[1]) as CFURL, nil)!, 0, nil)!
for lado in [180, 512, 1024] {
    let c = CGContext(data: nil, width: lado, height: lado, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    c.setFillColor(red: 0.07, green: 0.07, blue: 0.07, alpha: 1)
    c.fill(CGRect(x: 0, y: 0, width: lado, height: lado))
    c.interpolationQuality = .high
    let alto = Double(lado) * 0.62, ancho = alto * Double(marca.width) / Double(marca.height)
    c.draw(marca, in: CGRect(x: (Double(lado) - ancho) / 2, y: (Double(lado) - alto) / 2, width: ancho, height: alto))
    let d = CGImageDestinationCreateWithURL(URL(fileURLWithPath: "\(args[2])/icono-\(lado).png") as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(d, c.makeImage()!, nil)
    CGImageDestinationFinalize(d)
}
