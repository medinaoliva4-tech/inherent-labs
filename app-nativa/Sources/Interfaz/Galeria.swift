import SwiftUI
import Nucleo
import Diseno

/// Galería de widgets por app (R12 448:34322). Solo las apps que la persona tiene; las demás, para pedir acceso.
struct GaleriaWidgets: View {
    @Environment(EstadoApp.self) private var e
    @State private var buscar = ""
    @State private var elegido: ClaseWidget = .lineaDelDia
    @State private var tamano: TamanoWidget = .mediano

    var body: some View {
        let gal = CatalogoWidgets.galeria(para: e.persona)
        let tipo = CatalogoWidgets.tipo(elegido)
        HojaVidrio {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("Galería de widgets").texto(tam: 26, peso: 600)
                        Text("Solo aparecen los widgets de las apps que tienes en Inherent labs").texto(.interfaz, Tono.texto2)
                    }
                    Spacer()
                    Boton("Listo", estilo: .principal) { cerrar() }.frame(height: 40)
                }
                .padding(.horizontal, 28).padding(.top, 24)

                HStack(alignment: .top, spacing: 0) {
                    lista(gal).frame(width: 296)
                    Rectangle().fill(Color.white.opacity(0.08)).frame(width: 1).padding(.vertical, 8).padding(.horizontal, 24)
                    detalle(tipo)
                }
                .padding(.top, 22).padding(.horizontal, 28).padding(.bottom, 28)
            }
            .frame(width: 1100, height: 704)
        }
    }

    private func lista(_ gal: (conAcceso: [(AppID, [TipoWidget])], sinAcceso: [AppID])) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 6) {
                TextField("Buscar widgets o apps", text: $buscar).textFieldStyle(.plain).texto(.fila)
                    .padding(.horizontal, 14).frame(height: 40)
                    .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.white.opacity(0.07)))
                    .padding(.bottom, 10)
                ForEach(gal.conAcceso.filter { coincide($0.0, $0.1) }, id: \.0) { app, tipos in
                    HStack(spacing: 10) {
                        InsigniaApp(colores: app.colores, simbolo: app.simbolo, tam: 32)
                        Text(app.nombre).texto(tam: 15, peso: 600)
                        Spacer()
                        Text(tipos.count == 1 ? "1 widget" : "\(tipos.count) widgets").texto(.pequeno, Tono.texto3)
                    }
                    .padding(.trailing, 8).frame(height: 40)
                    ForEach(tipos) { t in
                        Button { withAnimation(Movimiento.rapido) { elegido = t.id; tamano = t.tamanos.contains(.mediano) ? .mediano : t.tamanos[0] } } label: {
                            HStack {
                                Text(t.nombre).texto(.fila, elegido == t.id ? Tono.azulTexto : Tono.texto)
                                Spacer()
                                Text(t.tamanos.map(\.letra).joined(separator: " · ")).texto(.pequeno, elegido == t.id ? Tono.azulTexto : Tono.texto3)
                            }
                            .padding(.horizontal, 14).frame(height: 38)
                            .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(elegido == t.id ? Tono.azulSuave : .clear))
                            .contentShape(Rectangle())
                        }
                        .buttonStyle(Presionable(escala: 0.985))
                    }
                }
                ForEach(gal.sinAcceso.filter { coincide($0, []) }, id: \.self) { app in
                    HStack(spacing: 10) {
                        InsigniaApp(colores: app.colores, simbolo: app.simbolo, tam: 32).saturation(0.2).opacity(0.6)
                        Text(app.nombre).texto(tam: 15, peso: 600, Tono.texto2)
                        Spacer()
                        Text("Sin acceso").texto(.pequeno, Tono.texto3)
                    }
                    .padding(.trailing, 8).frame(height: 40).padding(.top, 8)
                }
                if let pedir = gal.sinAcceso.first {
                    Button { e.web.avisar("Solicitud enviada", detalle: "El CEO decide el acceso a \(pedir.nombre).") } label: {
                        Text("Pedir acceso · \(pedir.nombre)").texto(.interfaz, Tono.azulTexto).frame(maxWidth: .infinity).frame(height: 44)
                            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(Tono.azul.opacity(0.8), lineWidth: 1))
                    }
                    .buttonStyle(Presionable(escala: 0.985)).padding(.top, 10)
                }
            }
        }
        .scrollIndicators(.never)
        .defaultScrollAnchor(.top)
    }

    private func detalle(_ t: TipoWidget) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(t.nombre).texto(tam: 22, peso: 600)
            Text("\(t.app.nombre) · \(t.descripcion)").texto(.interfaz, Tono.texto2).padding(.top, 6)
            HStack(alignment: .top, spacing: 24) {
                // Como en R12: dos vistas previas (la pequeña y la mediana, o la grande si se eligió).
                ForEach(t.tamanos.filter { tamano == .grande ? $0 == .grande || $0 == .pequeno : $0 != .grande }, id: \.self) { tm in
                    VStack(alignment: .leading, spacing: 10) {
                        vistaPrevia(t, tm)
                        Text("\(tm.nombre) · \(tm == .pequeno ? "2 × 2" : tm == .mediano ? "4 × 2" : "6 × 2")").texto(.interfaz, tm == tamano ? Tono.azulTexto : Tono.texto2)
                    }
                    .onTapGesture { withAnimation(Movimiento.rapido) { tamano = tm } }
                }
            }
            .padding(.top, 30)
            Spacer()
            HStack {
                SelectorTamano(tamanos: t.tamanos, elegido: $tamano)
                Spacer()
                Boton("Cancelar", estilo: .secundario) { cerrar() }
                Boton("Agregar al Overview", estilo: .principal) { e.agregar(widget: t.id, tamano: tamano); cerrar() }
            }
        }
    }

    @ViewBuilder private func vistaPrevia(_ t: TipoWidget, _ tm: TamanoWidget) -> some View {
        let w = WidgetColocado(t.id, tm)
        let (ancho, alto): (CGFloat, CGFloat) = tm == .pequeno ? (160, 160) : tm == .mediano ? (466, 232) : (560, 232)
        Group {
            if tm == .pequeno && t.id == .lineaDelDia && e.cuenta == .prueba { MiniAhora() } else { VistaWidget(w: w) }
        }
        .frame(width: ancho, height: alto)
        .scaleEffect(tm == .grande ? 0.82 : 1, anchor: .topLeading)
        .frame(width: tm == .grande ? ancho * 0.82 : ancho, height: tm == .grande ? alto * 0.82 : alto, alignment: .topLeading)
        .clipped()
        .allowsHitTesting(false)
        .overlay(RoundedRectangle(cornerRadius: Radio.widget, style: .continuous).strokeBorder(Tono.azul, lineWidth: tm == tamano ? 2 : 0))
    }

    private func coincide(_ a: AppID, _ ts: [TipoWidget]) -> Bool {
        buscar.isEmpty || a.nombre.localizedCaseInsensitiveContains(buscar) || ts.contains { $0.nombre.localizedCaseInsensitiveContains(buscar) }
    }
    private func cerrar() { withAnimation(Movimiento.menu) { e.galeriaAbierta = false } }
}

/// Versión pequeña de la línea del día (2 × 2): solo lo que pasa ahora.
private struct MiniAhora: View {
    @Environment(EstadoApp.self) private var e
    var body: some View {
        TarjetaWidget {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 8) { Text("AHORA").texto(.seccion, Tono.azulTexto) }
                Spacer()
                Text(e.datos.eventoActual.titulo).texto(tam: 16, peso: 600).fixedSize(horizontal: false, vertical: true)
                Text("10:00 a 11:00 · Cerantola").texto(.pequeno, Tono.texto2).padding(.top, 4)
                GeometryReader { g in
                    ZStack(alignment: .leading) { Capsule().fill(Tono.pista); Capsule().fill(Tono.azul).frame(width: g.size.width * 0.53) }
                }
                .frame(height: 5).padding(.top, 10)
            }
            .padding(14)
        }
    }
}

struct SelectorTamano: View {
    let tamanos: [TamanoWidget]
    @Binding var elegido: TamanoWidget
    @Namespace private var ns
    var body: some View {
        HStack(spacing: 4) {
            ForEach(TamanoWidget.allCases, id: \.self) { t in
                let ok = tamanos.contains(t)
                Button { if ok { withAnimation(Movimiento.rebote) { elegido = t } } } label: {
                    Text(t.nombre).texto(.interfaz, elegido == t ? .white : (ok ? Tono.texto2 : Tono.texto3.opacity(0.5)))
                        .frame(width: 92, height: 36)
                        .background { if elegido == t { RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Tono.azul).matchedGeometryEffect(id: "t", in: ns) } }
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain).disabled(!ok)
            }
        }
        .padding(4)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.white.opacity(0.06)))
    }
}
