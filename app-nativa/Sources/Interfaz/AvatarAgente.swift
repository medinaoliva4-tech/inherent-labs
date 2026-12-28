import SwiftUI
import Nucleo
import Diseno

/// Figura peluda con ojos: el cuerpo de un agente. Se dibuja con formas, degradado y un borde borroso que imita el pelo.
struct Hexagono: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path(); let c = CGPoint(x: r.midX, y: r.midY), rad = min(r.width, r.height) / 2
        for i in 0..<6 { let a = CGFloat(i) * .pi / 3 - .pi / 2; let pt = CGPoint(x: c.x + rad * cos(a), y: c.y + rad * sin(a)); i == 0 ? p.move(to: pt) : p.addLine(to: pt) }
        p.closeSubpath(); return p
    }
}
struct Triangulo: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path(); p.move(to: CGPoint(x: r.midX, y: r.minY)); p.addLine(to: CGPoint(x: r.maxX, y: r.maxY)); p.addLine(to: CGPoint(x: r.minX, y: r.maxY)); p.closeSubpath(); return p
    }
}

struct CuerpoAvatar: View {
    let a: AvatarAgente
    var tam: CGFloat = 56
    var vivo = false
    @State private var parpadeo = false

    private var color: Color { Color(red: Double((a.color >> 16) & 0xFF) / 255, green: Double((a.color >> 8) & 0xFF) / 255, blue: Double(a.color & 0xFF) / 255) }

    private var oscuro: Color { Color(red: Double((a.color >> 16) & 0xFF) / 255 * 0.62, green: Double((a.color >> 8) & 0xFF) / 255 * 0.62, blue: Double(a.color & 0xFF) / 255 * 0.62) }

    @ViewBuilder private func figura<F: Shape>(_ f: F) -> some View {
        f.fill(LinearGradient(colors: [color.opacity(0.95), oscuro], startPoint: .top, endPoint: .bottom))
            .overlay(f.stroke(color.opacity(0.55), style: StrokeStyle(lineWidth: tam * 0.07, lineCap: .round, dash: [0.5, tam * 0.045])).blur(radius: 0.4))
            .overlay(f.fill(RadialGradient(colors: [.white.opacity(0.35), .clear], center: .init(x: 0.3, y: 0.2), startRadius: 0, endRadius: tam * 0.6)))
            .shadow(color: color.opacity(0.35), radius: tam * 0.12, y: tam * 0.07)
    }

    var body: some View {
        ZStack {
            switch a.forma {
            case .cubo: figura(RoundedRectangle(cornerRadius: tam * 0.3, style: .continuous))
            case .bolita: figura(Circle())
            case .pildora: figura(Capsule()).frame(width: tam, height: tam * 0.72)
            case .hexagono: figura(Hexagono())
            case .triangulo: figura(Triangulo()).scaleEffect(0.94)
            }
            ojos.offset(y: a.forma == .triangulo ? tam * 0.12 : 0)
        }
        .frame(width: tam, height: tam)
        .scaleEffect(vivo ? 1.04 : 1).animation(vivo ? .easeInOut(duration: 1.1).repeatForever(autoreverses: true) : .default, value: vivo)
        .task {
            while !Task.isCancelled && !Movimiento.reducir {
                try? await Task.sleep(nanoseconds: UInt64.random(in: 2_500_000_000...5_000_000_000))
                withAnimation(.easeInOut(duration: 0.08)) { parpadeo = true }
                try? await Task.sleep(nanoseconds: 110_000_000)
                withAnimation(.easeInOut(duration: 0.1)) { parpadeo = false }
            }
        }
    }

    private var ojos: some View {
        let d = tam * 0.17, sep = tam * 0.2
        return HStack(spacing: sep) {
            ForEach(0..<2, id: \.self) { i in
                Group {
                    switch a.ojos {
                    case 1: Capsule().fill(.white).frame(width: d * 0.8, height: d * 1.5).rotationEffect(.degrees(i == 0 ? -14 : 14))
                    case 2: if i == 0 { Capsule().fill(.white).frame(width: d * 1.2, height: d * 0.35) } else { Circle().fill(.white).frame(width: d, height: d) }
                    case 3: Circle().fill(.white).frame(width: d * 1.3, height: d * 1.3).overlay(Circle().fill(.black.opacity(0.75)).frame(width: d * 0.55, height: d * 0.55))
                    default: Circle().fill(.white).frame(width: d, height: d)
                    }
                }
                .scaleEffect(y: parpadeo ? 0.1 : 1)
            }
        }
    }
}

