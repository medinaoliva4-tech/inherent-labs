import SwiftUI

/// Íconos de interfaz de Figma (435:2348) traducidos a SF Symbols de trazo fino.
/// Las claves son las del núcleo (`Pagina.icono`, `AppID.simbolo`), iguales en Mac e iPhone.
public struct Icono: View {
    public var clave: String
    public var tam: CGFloat
    public var color: Color
    public var peso: Font.Weight
    public init(_ clave: String, _ tam: CGFloat = 18, _ color: Color = Tono.texto2, peso: Font.Weight = .regular) {
        self.clave = clave; self.tam = tam; self.color = color; self.peso = peso
    }

    public static let simbolos: [String: String] = [
        "overview": "square.grid.2x2", "reportes": "chart.bar.xaxis", "proyectos": "square.stack.3d.up", "ventas": "chart.line.uptrend.xyaxis",
        "finanzas": "banknote", "clientes": "person", "consulting": "safari", "personas": "person.2", "empresa": "building.2",
        "tareas": "checkmark.circle", "calendario": "calendar", "archivos": "folder", "kanban": "rectangle.split.3x1",
        "reloj": "clock", "mensajes": "bubble.left.and.bubble.right", "mas-opciones": "ellipsis", "biblioteca": "book",
        "ajustes": "slider.horizontal.3", "chat": "bubble.left", "check": "checkmark", "buscar": "magnifyingglass", "mas": "plus",
        "campana": "bell", "musica": "music.note", "chevron-der": "chevron.right", "chevron-izq": "chevron.left", "basura": "trash", "dinero": "dollarsign.circle", "factura": "doc.plaintext", "equipo": "person.3", "chevron-abajo": "chevron.down",
        "barra-lateral": "sidebar.left", "lapiz": "pencil", "play": "play", "web": "globe", "destello": "sparkle",
        "estrella": "star", "documento": "doc.text", "compartir": "square.and.arrow.up", "pausa": "pause", "clip": "paperclip",
        "microfono": "mic", "artefactos": "cube.transparent", "programadas": "clock.arrow.circlepath", "fijado": "pin", "cerrar": "xmark", "menos": "minus", "arrastrar": "line.3.horizontal",
    ]

    public var body: some View {
        if clave == "reportes" {
            Barras().stroke(color, style: StrokeStyle(lineWidth: max(1.2, tam * 0.08), lineCap: .round))
                .frame(width: tam * 0.8, height: tam * 0.8).frame(width: tam, height: tam)
        } else if clave == "agentes" {
            Robot().stroke(color, style: StrokeStyle(lineWidth: max(1.2, tam * 0.085), lineCap: .round, lineJoin: .round))
                .frame(width: tam * 0.86, height: tam * 0.86).frame(width: tam, height: tam)
        } else {
            Image(systemName: Self.simbolos[clave] ?? "questionmark")
                .font(.system(size: tam * 0.86, weight: peso))
                .foregroundStyle(color)
                .frame(width: tam, height: tam)
        }
    }
}

/// «Agentes» de Figma: cabeza redondeada con antena y ojos (no hay SF Symbol equivalente).
struct Robot: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        let w = r.width, h = r.height
        p.addRoundedRect(in: CGRect(x: r.minX + w * 0.1, y: r.minY + h * 0.32, width: w * 0.8, height: h * 0.6), cornerSize: CGSize(width: w * 0.16, height: w * 0.16))
        p.move(to: CGPoint(x: r.midX, y: r.minY + h * 0.32)); p.addLine(to: CGPoint(x: r.midX, y: r.minY + h * 0.14))
        p.addEllipse(in: CGRect(x: r.midX - w * 0.07, y: r.minY, width: w * 0.14, height: w * 0.14))
        p.move(to: CGPoint(x: r.minX + w * 0.36, y: r.minY + h * 0.56)); p.addLine(to: CGPoint(x: r.minX + w * 0.36, y: r.minY + h * 0.64))
        p.move(to: CGPoint(x: r.minX + w * 0.64, y: r.minY + h * 0.56)); p.addLine(to: CGPoint(x: r.minX + w * 0.64, y: r.minY + h * 0.64))
        p.move(to: CGPoint(x: r.minX, y: r.minY + h * 0.6)); p.addLine(to: CGPoint(x: r.minX + w * 0.1, y: r.minY + h * 0.6))
        p.move(to: CGPoint(x: r.maxX - w * 0.1, y: r.minY + h * 0.6)); p.addLine(to: CGPoint(x: r.maxX, y: r.minY + h * 0.6))
        return p
    }
}

/// «Reportes» de Figma: tres barras de trazo fino sobre una base.
struct Barras: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        let w = r.width, h = r.height
        p.move(to: CGPoint(x: r.minX, y: r.minY)); p.addLine(to: CGPoint(x: r.minX, y: r.maxY)); p.addLine(to: CGPoint(x: r.maxX, y: r.maxY))
        for (i, alto) in [0.55, 0.8, 0.35].enumerated() {
            let x = r.minX + w * (0.3 + 0.25 * Double(i))
            p.move(to: CGPoint(x: x, y: r.maxY - h * 0.16)); p.addLine(to: CGPoint(x: x, y: r.maxY - h * 0.16 - h * 0.7 * alto))
        }
        return p
    }
}
