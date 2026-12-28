import SwiftUI
import Nucleo
import Diseno

/// Overview de Mi trabajo (R1). Encabezado + cuadrícula de widgets que se acomoda por filas.
struct Overview: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.accessibilityReduceMotion) private var reducirMovimiento
    @Environment(\.esTelefono) private var telefono

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            let cabeza = telefono ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12)) : AnyLayout(HStackLayout(alignment: .bottom))
            cabeza {
                VStack(alignment: .leading, spacing: 4) {
                    Text(telefono ? e.datos.fecha : "\(e.datos.fecha) · \(e.datos.resumen)").texto(.interfaz, Tono.texto2).frame(height: 18)
                    Text(e.datos.saludo).texto(.pantalla).lineLimit(1).minimumScaleFactor(0.6).frame(height: 43)
                }
                if !telefono { Spacer() }
                HStack(spacing: 8) {
                    if e.editando {
                        Boton("Listo", estilo: .principal) { withAnimation(Movimiento.rebote) { e.editando = false }; e.guardar() }
                            .transition(.scale.combined(with: .opacity))
                    } else if !telefono {
                        Boton("Editar", icono: "lapiz") { withAnimation(Movimiento.rebote) { e.editando = true } }
                    }
                    if !telefono { Boton("Widget", icono: "mas", estilo: .principal) { withAnimation(Movimiento.menu) { e.galeriaAbierta = true } } }
                }
                .padding(.trailing, 9).padding(.bottom, 1)
            }
            .padding(.top, telefono ? 8 : 76)

            CuadriculaWidgets(espacio: telefono ? 12 : Espacio.entreWidgets, entreFilas: telefono ? 12 : Espacio.entreFilas) {
                ForEach(e.widgets) { w in
                    CeldaWidget(w: w)
                        .layoutValue(key: MedidaIdeal.self, value: medida(w))
                }
            }
            .padding(.top, telefono ? 14 : 31)
            .animation(reducirMovimiento ? .linear(duration: 0.12) : Movimiento.rebote, value: e.widgets)
        }
    }

    private func medida(_ w: WidgetColocado) -> CGSize {
        let t = CatalogoWidgets.tipo(w.clase)
        let base = CGSize(width: t.medida.ancho, height: t.medida.alto)
        let preferido = t.tamanos.contains(.mediano) ? TamanoWidget.mediano : t.tamanos[0]
        // Teléfono: una columna; cada widget ocupa el ancho.
        if telefono { return CGSize(width: 1000, height: base.height) }
        guard w.tamano != preferido else { return base }
        switch w.tamano {
        case .pequeno: return CGSize(width: max(240, base.width * 0.72), height: base.height)
        case .grande: return CGSize(width: base.width * 1.45, height: base.height)
        case .mediano: return base
        }
    }
}

/// Un widget con su modo edición: tiembla un poco, se quita con «−» y se arrastra para reordenar.
struct CeldaWidget: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    @Environment(\.accessibilityReduceMotion) private var reducirMovimiento
    let w: WidgetColocado
    @State private var destino = false
    @State private var fase = false

    var body: some View {
        VistaWidget(w: w)
            .allowsHitTesting(!e.editando)
            // Tocar el widget abre su app o página (los botones de adentro, como las casillas, responden primero).
            .contentShape(RoundedRectangle(cornerRadius: Radio.widget, style: .continuous))
            .onTapGesture { e.abrir(widget: w) }
            .accessibilityAddTraits(.isButton)
            .accessibilityHint("Abre \(CatalogoWidgets.destino(w.clase).titulo)")
            .overlay {
                if destino { RoundedRectangle(cornerRadius: Radio.widget, style: .continuous).strokeBorder(Tono.azul, lineWidth: 2) }
            }
            .overlay(alignment: .topLeading) {
                if e.editando {
                    Button { e.quitar(widget: w.id) } label: {
                        Icono("menos", 14, Tono.texto, peso: .bold).frame(width: 26, height: 26).vidrio(Circle(), .control)
                    }
                    .buttonStyle(Presionable(escala: 0.85)).offset(x: -8, y: -8)
                    .transition(.scale.combined(with: .opacity))
                    .accessibilityLabel("Quitar widget \(CatalogoWidgets.tipo(w.clase).nombre)")
                }
            }
            .overlay(alignment: .bottomTrailing) {
                // Editar: cambiar el tamaño ahí mismo (P · M · G, solo los que soporta).
                let tamanos = CatalogoWidgets.tipo(w.clase).tamanos
                if e.editando && tamanos.count > 1 && !telefono {
                    HStack(spacing: 2) {
                        ForEach(tamanos, id: \.self) { t in
                            Button { e.cambiarTamano(w.id, t) } label: {
                                Text(t.letra).texto(.pequenoFuerte, w.tamano == t ? Tono.sobreAzul : Tono.texto2).frame(width: 26, height: 22)
                                    .background(Capsule().fill(w.tamano == t ? Tono.azul : .clear)).contentShape(Capsule())
                            }
                            .buttonStyle(Presionable(escala: 0.9)).help(t.nombre)
                        }
                    }
                    .padding(3).vidrio(Capsule(), .control).padding(10)
                    .transition(Transicion.desde(.bottomTrailing))
                }
            }
            .rotationEffect(.degrees(e.editando && !reducirMovimiento ? (fase ? 0.35 : -0.35) : 0))
            .scaleEffect(e.arrastrando == w.id ? 0.96 : 1)
            .opacity(e.arrastrando == w.id ? 0.55 : 1)
            .onChange(of: e.editando) { _, v in
                if v && !reducirMovimiento { withAnimation(.easeInOut(duration: 0.14).repeatForever()) { fase.toggle() } } else { fase = false }
            }
            .draggable(w.id.uuidString) {
                VistaWidget(w: w).frame(width: 260, height: 180).environment(e).opacity(0.9)
                    .onAppear { e.arrastrando = w.id }
            }
            .dropDestination(for: String.self) { items, _ in
                defer { e.arrastrando = nil }
                guard let s = items.first, let id = UUID(uuidString: s) else { return false }
                if !e.editando { withAnimation(Movimiento.rebote) { e.editando = true } }
                e.mover(id, antesDe: w.id); e.guardar()
                return true
            } isTargeted: { t in withAnimation(Movimiento.rapido) { destino = t } }
            .contextMenu {
                Button("Editar widgets") { withAnimation(Movimiento.rebote) { e.editando = true } }
                Button("Quitar widget", role: .destructive) { e.quitar(widget: w.id) }
            }
    }
}

// MARK: Cuadrícula por filas

struct MedidaIdeal: LayoutValueKey { static let defaultValue = CGSize(width: 360, height: 232) }

/// Acomoda los widgets en filas como en Figma: llena cada fila con sus anchos ideales y los estira para cerrar el ancho.
struct CuadriculaWidgets: Layout {
    var espacio: CGFloat, entreFilas: CGFloat

    private func filas(_ ancho: CGFloat, _ s: Subviews) -> [(indices: [Int], alto: CGFloat, escala: CGFloat)] {
        var res: [(indices: [Int], alto: CGFloat, escala: CGFloat)] = []
        var actual: [Int] = [], suma: CGFloat = 0
        func cerrar() {
            guard !actual.isEmpty else { return }
            let alto = actual.map { s[$0][MedidaIdeal.self].height }.max() ?? 0
            let libre = ancho - espacio * CGFloat(actual.count - 1)
            // La última fila incompleta no se estira de más.
            let escala = ancho < 500 ? libre / suma : min(libre / suma, actual.count == 1 ? 1.6 : 1.5)
            res.append((actual, alto, escala)); actual = []; suma = 0
        }
        for i in s.indices {
            let w = s[i][MedidaIdeal.self].width
            let necesario = suma + w + espacio * CGFloat(actual.count)
            if !actual.isEmpty && necesario > ancho * 1.04 { cerrar() }
            actual.append(i); suma += w
        }
        cerrar()
        return res
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let ancho = proposal.width ?? 1132
        let f = filas(ancho, subviews)
        return CGSize(width: ancho, height: f.map(\.alto).reduce(0, +) + entreFilas * CGFloat(max(0, f.count - 1)))
    }

    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = b.minY
        for fila in filas(b.width, subviews) {
            var x = b.minX
            for i in fila.indices {
                let w = (subviews[i][MedidaIdeal.self].width * fila.escala).rounded()
                subviews[i].place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(width: w, height: fila.alto))
                x += w + espacio
            }
            y += fila.alto + entreFilas
        }
    }
}
