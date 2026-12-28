import SwiftUI
import Charts
import Nucleo
import Diseno

// Widgets del Overview (R1 450:37920). Cada uno con su forma: anillos, línea del día, barras, casillas, pila, miniaturas…
// Medidas de `get_design_context`; las posiciones se miden desde la esquina de la tarjeta.

struct VistaWidget: View {
    @Environment(EstadoApp.self) private var e
    let w: WidgetColocado
    @Environment(\.esTelefono) private var telefono
    var body: some View {
        if e.cuenta == .real { VistaWidgetReal(w: w) } else { ejemplo }
    }
    @ViewBuilder private var ejemplo: some View {
        switch w.clase {
        case .hoy: WidgetHoy(tamano: telefono ? .mediano : w.tamano)
        case .lineaDelDia: WidgetCalendario()
        case .ventas: WidgetVentas()
        case .tareas: WidgetTareas()
        case .proyectos: WidgetProyectos()
        case .archivos: WidgetArchivos(documentos: LectorDocumentos.ejemplo())
        case .mensajes: WidgetMensajes()
        case .agentes: WidgetAgente()
        case .biblioteca: WidgetBiblioteca()
        default: WidgetGenerico(tipo: CatalogoWidgets.tipo(w.clase))
        }
    }
}

/// Brillo azul dentro de la tarjeta (elipse con degradado radial, como en Figma).
private struct Brillo: View {
    var x: CGFloat, y: CGFloat, w: CGFloat, h: CGFloat, a: Double
    var body: some View {
        Rectangle().fill(EllipticalGradient(colors: [Tono.azul.opacity(a), Tono.azul.opacity(0)], startRadiusFraction: 0, endRadiusFraction: 0.5))
            .frame(width: w, height: h).offset(x: x, y: y).allowsHitTesting(false)
    }
}

private struct Encabezado: View {
    var titulo: String, app: AppID, y: CGFloat = 16
    var body: some View {
        EncabezadoWidget(titulo, colores: app.colores, simbolo: app.simbolo).padding(.leading, 16).padding(.top, y)
    }
}

// MARK: Hoy · «5 de 9», ventas por día y tres anillos (imagen del 7 dic)
/// Pequeño: anillos y cifra. Mediano: cifra, leyenda y anillos. Grande: además «Ventas por día» (si la persona ve Ventas).
struct WidgetHoy: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    var tamano: TamanoWidget = .grande
    @State private var visto = false
    static let cTareas = Color(hex: 0x6BA8FF), cReuniones = Color(hex: 0x3B86F7), cAprob = Color(hex: 0xC9C4B8)

    var body: some View {
        let d = e.datos
        let ventas = CatalogoWidgets.hoyMuestraVentas(tamano, e.persona) && !d.ventasPorDia.isEmpty
        TarjetaWidget {
            GeometryReader { g in
                let anillos = min(g.size.height - 36, tamano == .pequeno ? g.size.width - 32 : (telefono ? 138 : 196))
                HStack(alignment: .top, spacing: 0) {
                    if tamano != .pequeno { resumen(d).frame(width: ventas ? max(200, g.size.width * 0.31) : nil, alignment: .topLeading) }
                    if ventas { VentasPorDia(datos: d.ventasPorDia, total: d.ventasTotal).padding(.leading, 24).frame(maxWidth: .infinity) }
                    Spacer(minLength: tamano == .pequeno ? 0 : 16)
                    AnillosHoy(t: frac(d.tareasHechas, d.tareasTotal), r: frac(d.reunionesHechas, d.reunionesTotal), a: frac(d.aprobacionesHechas, d.aprobacionesTotal), visto: visto)
                        .frame(width: anillos, height: anillos)
                        .overlay { if tamano == .pequeno { VStack(spacing: 0) { Text("\(d.tareasHechas)").texto(tam: 26, peso: 600); Text("de \(d.tareasTotal)").texto(.pequeno, Tono.texto3) } } }
                        .frame(maxHeight: .infinity)
                        .accessibilityElement().accessibilityLabel("Tareas \(d.tareasHechas) de \(d.tareasTotal), reuniones \(d.reunionesHechas) de \(d.reunionesTotal), aprobaciones \(d.aprobacionesHechas) de \(d.aprobacionesTotal)")
                }
                .padding(.leading, tamano == .pequeno ? 16 : 24).padding(.trailing, 18).padding(.vertical, 18)
            }
        }
        .onAppear { withAnimation(Movimiento.reducir ? nil : .spring(duration: 1.1, bounce: 0).delay(0.15)) { visto = true } }
        .animation(Movimiento.suave, value: d.tareasHechas)
    }

    private func frac(_ a: Int, _ b: Int) -> Double { b == 0 ? 0 : Double(a) / Double(b) }

    private func resumen(_ d: DatosOverview) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Hoy").texto(.titulo)
            Text("\(d.tareasHechas) de \(d.tareasTotal)").texto(tam: 44, peso: 500).monospacedDigit()
                .contentTransition(.numericText(value: Double(d.tareasHechas))).padding(.top, 18).lineLimit(1).minimumScaleFactor(0.7)
            Text("tareas terminadas hoy").texto(.detalle, Tono.texto2).padding(.top, 2)
            Spacer(minLength: 10)
            VStack(spacing: 9) {
                fila("Tareas", "\(d.tareasHechas) / \(d.tareasTotal)", Self.cTareas)
                fila("Reuniones", "\(d.reunionesHechas) de \(d.reunionesTotal)", Self.cReuniones)
                fila("Aprobaciones", "\(d.aprobacionesHechas) de \(d.aprobacionesTotal)", Self.cAprob)
            }
        }
    }
    private func fila(_ t: String, _ v: String, _ c: Color) -> some View {
        HStack(spacing: 9) {
            Circle().fill(c).frame(width: 8, height: 8)
            Text(t).texto(.fila, Tono.texto2)
            Spacer(minLength: 8)
            Text(v).texto(.filaFuerte).monospacedDigit()
        }
    }
}

/// Tres anillos concéntricos con brillo verde tenue detrás (como en la imagen).
struct AnillosHoy: View {
    var t: Double, r: Double, a: Double, visto: Bool
    var body: some View {
        GeometryReader { g in
            let w = g.size.width, grosor = w * 0.072
            ZStack {
                Circle().fill(RadialGradient(colors: [Color(hex: 0x74C493, 0.16), .clear], center: .center, startRadius: w * 0.3, endRadius: w * 0.56)).scaleEffect(1.12)
                anillo(t, WidgetHoy.cTareas, grosor).frame(width: w, height: w)
                anillo(r, WidgetHoy.cReuniones, grosor).frame(width: w - grosor * 2.6, height: w - grosor * 2.6)
                anillo(a, WidgetHoy.cAprob, grosor).frame(width: w - grosor * 5.2, height: w - grosor * 5.2)
            }
            .frame(width: w, height: w)
        }
        .aspectRatio(1, contentMode: .fit)
    }
    private func anillo(_ v: Double, _ c: Color, _ g: CGFloat) -> some View {
        ZStack {
            Circle().inset(by: g / 2).stroke(Color.white.opacity(0.07), lineWidth: g)
            Circle().inset(by: g / 2).trim(from: 0, to: visto ? max(0.001, v) : 0.001)
                .stroke(c, style: StrokeStyle(lineWidth: g, lineCap: .butt)).rotationEffect(.degrees(-90))
                .shadow(color: c.opacity(0.35), radius: 6)
        }
    }
}

/// «Ventas por día · Últimos 7 días · $48 k · +12 %»: días pasados en gris, ayer azul claro y hoy azul.
struct VentasPorDia: View {
    var datos: [(dia: String, valor: Double)], total: Double
    @State private var visto = false
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Ventas por día").texto(.titulo)
            // Si el widget es angosto (dock a la derecha), se omite «Últimos 7 días» en vez de partir la línea.
            ViewThatFits(in: .horizontal) {
                Text("Últimos 7 días  ·  $\(Int(total / 1000)) k  ·  +12 %").lineLimit(1)
                Text("$\(Int(total / 1000)) k  ·  +12 %").lineLimit(1)
            }
            .texto(.detalle, Tono.texto3).padding(.top, 6)
            GeometryReader { g in
                let maximo = datos.map(\.valor).max() ?? 1
                let alto = g.size.height - 26
                HStack(alignment: .bottom, spacing: 0) {
                    ForEach(Array(datos.enumerated()), id: \.offset) { i, p in
                        let hoy = i == datos.count - 1, ayer = i == datos.count - 2
                        VStack(spacing: 8) {
                            Spacer(minLength: 0)
                            RoundedRectangle(cornerRadius: 9, style: .continuous)
                                .fill(hoy ? WidgetHoy.cReuniones : (ayer ? WidgetHoy.cTareas : Color(hex: 0x42423F)))
                                .frame(width: min(46, g.size.width / CGFloat(datos.count) - 12), height: max(8, alto * (visto ? p.valor / maximo : 0.02)))
                            Text(p.dia).texto(.eje, hoy ? Tono.azulTexto : Tono.texto3).fontWeight(hoy ? .semibold : .medium).lineLimit(1).fixedSize()
                        }
                        .frame(maxWidth: .infinity)
                    }
                }
            }
            .padding(.top, 18)
        }
        .onAppear { withAnimation(Movimiento.reducir ? nil : .spring(duration: 0.8, bounce: 0).delay(0.1)) { visto = true } }
        .accessibilityElement(children: .ignore).accessibilityLabel("Ventas por día de los últimos 7 días")
    }
}

struct Anillo: View {
    var avance: Double, color: Color, grosor: CGFloat
    var body: some View {
        ZStack {
            Circle().inset(by: grosor / 2).stroke(Tono.anilloFondo, lineWidth: grosor)
            Circle().inset(by: grosor / 2).trim(from: 0, to: avance)
                .stroke(color, style: StrokeStyle(lineWidth: grosor, lineCap: .butt))
                .rotationEffect(.degrees(-90))
        }
    }
}

// MARK: Calendario · línea del día con «ahora»
struct WidgetCalendario: View {
    @Environment(EstadoApp.self) private var e
    /// «AHORA · 10:00 A 11:00» o «SIGUIENTE · …», según el evento que toca.
    private func rotulo(_ d: DatosOverview) -> String {
        guard e.hayTrabajoPropio else { return "AHORA · 10:00 A 11:00" }
        let f = DateFormatter(); f.dateFormat = "H:mm"
        let ahora = Date()
        guard let ev = e.eventos.filter({ Calendar.current.isDate($0.inicio, inSameDayAs: ahora) && $0.fin > ahora }).min(by: { $0.inicio < $1.inicio }) else { return "HOY" }
        return "\(ev.inicio <= ahora ? "AHORA" : "SIGUIENTE") · \(f.string(from: ev.inicio)) A \(f.string(from: ev.fin))"
    }
    var body: some View {
        let d = e.datos
        TarjetaWidget(luz: LuzTarjeta(x: -60, y: -120, w: 340, h: 240, a: 0.26)) {
            ZStack(alignment: .topLeading) {
                Encabezado(titulo: "Calendario", app: .planificador)
                VStack(alignment: .leading, spacing: 0) {
                    Text(rotulo(d)).texto(.seccion, Tono.azulTexto).frame(height: 13)
                    Text(d.eventoActual.titulo).texto(.evento).frame(height: 26).padding(.top, 3)
                    Text(d.eventoActual.lugar).texto(.detalle, Tono.texto2).padding(.top, 2)
                }
                .offset(x: 16, y: 58)
                LineaDelDia(bloques: d.bloques, ahora: d.ahora).padding(.horizontal, 16).padding(.top, 119).frame(height: 232, alignment: .top)
            }
        }
    }
}

struct LineaDelDia: View {
    var bloques: [BloqueDelDia], ahora: Double
    var desde: Double = 9, hasta: Double = 17
    @State private var pulso = false
    var body: some View {
        GeometryReader { g in
            let ancho = g.size.width - 1
            let x = { (h: Double) in CGFloat((h - desde) / (hasta - desde)) * ancho }
            ZStack(alignment: .topLeading) {
                ForEach([desde, (desde + hasta) / 2, hasta], id: \.self) { h in
                    Rectangle().fill(Tono.guia).frame(width: 1, height: 68).offset(x: x(h), y: 11)
                    Text("\(Int(h)) h").texto(.eje, Tono.texto3).fixedSize().frame(width: 40).offset(x: x(h) - 19.5, y: 85)
                }
                ForEach(bloques) { b in
                    let activo = (b.inicio...b.fin).contains(ahora)
                    Text(b.titulo).texto(activo ? .pequenoFuerte : .pequeno, activo ? Tono.sobreAzul : Tono.azulTexto).lineLimit(1)
                        .padding(.leading, 7).frame(width: x(b.fin) - x(b.inicio), height: 26, alignment: .leading)
                        .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(activo ? Tono.azul : Tono.azulSuave))
                        .offset(x: x(b.inicio), y: 17)
                        .help("\(b.titulo) · \(hora(b.inicio)) a \(hora(b.fin))")
                }
                // Marca de ahora
                Rectangle().fill(Tono.azulTexto).frame(width: 2, height: 82).clipShape(Capsule()).offset(x: x(ahora) - 1, y: 7)
                Circle().fill(Tono.azulTexto).frame(width: 10, height: 10).offset(x: x(ahora) - 5, y: 1)
                    .background(Circle().fill(Tono.azulTexto.opacity(0.35)).frame(width: 10, height: 10).scaleEffect(pulso ? 2.2 : 1).opacity(pulso ? 0 : 1).offset(x: x(ahora) - 5, y: 1))
                Text(hora(ahora)).texto(.pequenoFuerte, Tono.azulTexto).offset(x: x(ahora) + 11, y: 0)
            }
        }
        .onAppear { withAnimation(.easeOut(duration: 1.6).repeatForever(autoreverses: false)) { pulso = true } }
    }
    private func hora(_ h: Double) -> String { String(format: "%d:%02d", Int(h), Int((h - floor(h)) * 60 + 0.5)) }
}

// MARK: Ventas · barras con Swift Charts
struct WidgetVentas: View {
    @Environment(EstadoApp.self) private var e
    var body: some View {
        let d = e.datos
        TarjetaWidget(luz: LuzTarjeta(x: 120, y: -100, w: 260, h: 220, a: 0.30)) {
            ZStack(alignment: .topLeading) {
                Encabezado(titulo: "Ventas", app: .ventas)
                VStack(alignment: .leading, spacing: 0) {
                    Text(d.ventasTotal >= 10_000 ? "$\(Int(d.ventasTotal / 1000)) k" : dinero(d.ventasTotal)).texto(.cifraMedia).monospacedDigit().contentTransition(.numericText(value: d.ventasTotal)).frame(height: 43)
                    Text(d.ventasNota).texto(.detalle, Tono.texto3).frame(height: 14).padding(.top, 1)
                }
                .offset(x: 16, y: 54)
                BarrasDias(datos: d.ventasPorDia).padding(.horizontal, 16).padding(.top, 116).padding(.bottom, 13)
            }
        }
    }
}

struct BarrasDias: View {
    var datos: [(dia: String, valor: Double)]
    @State private var visto = false
    var body: some View {
        let maximo = datos.map(\.valor).max() ?? 1
        Chart(Array(datos.enumerated()), id: \.offset) { i, p in
            let hoy = i == datos.count - 1
            BarMark(x: .value("Día", p.dia), y: .value("Ventas", visto ? p.valor : 0), width: .fixed(hoy ? 32 : 28))
                .cornerRadius(min(hoy ? 9 : 8, max(2, p.valor / 2)))
                .foregroundStyle(hoy ? AnyShapeStyle(LinearGradient(colors: [Color(hex: 0x73B8FF), Tono.azul], startPoint: .top, endPoint: .bottom)) : AnyShapeStyle(Tono.azulBarra))
        }
        .chartYScale(domain: 0...maximo)
        .chartYAxis(.hidden)
        .chartXAxis {
            AxisMarks { v in
                AxisValueLabel(centered: true) {
                    if let s = v.as(String.self) { Text(s).texto(s == "Hoy" ? .eje : .eje, s == "Hoy" ? Tono.azulTexto : Tono.texto3).fontWeight(s == "Hoy" ? .semibold : .medium) }
                }
            }
        }
        .chartPlotStyle { $0.frame(height: maximo) }
        .onAppear { withAnimation(.spring(duration: 0.9, bounce: 0.2).delay(0.1)) { visto = true } }
        .accessibilityLabel("Ventas por día de la semana")
    }
}

// MARK: Tareas · casillas que funcionan
struct WidgetTareas: View {
    @Environment(EstadoApp.self) private var e
    var body: some View {
        TarjetaWidget {
            ZStack(alignment: .topLeading) {
                Encabezado(titulo: "Tareas", app: .tareas)
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(e.datos.tareas.prefix(4)) { t in FilaTarea(t: t).frame(height: 41) }
                }
                .padding(.leading, 16).padding(.trailing, 16).padding(.top, 50)
            }
        }
    }
}

struct FilaTarea: View {
    @Environment(EstadoApp.self) private var e
    let t: Tarea
    var body: some View {
        HStack(spacing: 12) {
            Button { e.alternar(tarea: t.id) } label: {
                ZStack {
                    Circle().fill(t.hecha ? Tono.azul : Color(hex: 0x262625))
                    Circle().strokeBorder(t.hecha ? Color.clear : Color(hex: 0x73706B), lineWidth: 1.6)
                    if t.hecha { Image(systemName: "checkmark").font(.system(size: 11, weight: .bold)).foregroundStyle(.white).transition(.scale.combined(with: .opacity)) }
                }
                .frame(width: 22, height: 22).contentShape(Circle())
            }
            .buttonStyle(Presionable(escala: 0.85))
            .accessibilityLabel(t.hecha ? "Marcar como pendiente" : "Marcar como hecha")
            Text(t.titulo).texto(.fila, t.hecha ? Tono.texto3 : Tono.texto).strikethrough(t.hecha, color: Tono.texto3).lineLimit(1)
            Spacer(minLength: 4)
            if let et = t.fecha.map({ Plan.etiqueta($0, ahora: Date()) }) ?? t.etiqueta, !t.hecha, et == "Hoy" { Chip(et).frame(width: 48) }
        }
        .contentShape(Rectangle())
        .onTapGesture { withAnimation(Movimiento.menu) { e.tareaAbierta = t.id } }
        .help(t.origen)
    }
}

// MARK: Proyectos · pila con avance
struct WidgetProyectos: View {
    @Environment(EstadoApp.self) private var e
    var body: some View {
        TarjetaWidget {
            VStack(alignment: .leading, spacing: 6) {
                EncabezadoWidget("Proyectos", colores: AppID.proyectos.colores, simbolo: AppID.proyectos.simbolo).padding(.bottom, 10)
                ForEach(e.datos.proyectos) { p in FilaProyecto(p: p) }
            }
            .padding(.horizontal, 16).padding(.top, 14)
        }
    }
}

struct FilaProyecto: View {
    let p: ResumenProyecto
    @State private var visto = false
    @State private var encima = false
    var body: some View {
        let color = p.bloqueado ? Tono.rojo : (p.alerta != nil ? Tono.naranja : Tono.azul)
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .center) {
                Text("\(p.nombre) · \(p.cliente)").texto(.interfazFuerte).lineLimit(1)
                Spacer()
                if let a = p.alerta { Chip(a, p.bloqueado ? .rojo : .naranja).fixedSize() }
            }
            .frame(height: 20).padding(.top, 6)
            HStack(spacing: 8) {
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Capsule().fill(Tono.pista)
                        Capsule().fill(color).frame(width: g.size.width * (visto ? p.avance : 0))
                    }
                }
                .frame(height: 6)
                Text("\(Int(p.avance * 100)) %").texto(.pequeno, Tono.texto2).monospacedDigit().frame(width: 102, alignment: .trailing)
            }
            .padding(.top, 5)
        }
        .padding(.horizontal, 14).frame(height: 48, alignment: .top)
        .background(RoundedRectangle(cornerRadius: Radio.filaTarjeta, style: .continuous).fill(encima ? Color(hex: 0x262624) : Tono.hundido))
        .onHover { encima = $0 }
        .onAppear { withAnimation(.spring(duration: 0.9, bounce: 0.1).delay(0.2)) { visto = true } }
        .accessibilityElement(children: .combine)
    }
}

// MARK: Archivos · documentos con su contenido (imagen del 7 dic): título, puntos y nota; Recientes y Sugeridos
struct WidgetArchivos: View {
    @Environment(EstadoApp.self) private var e
    var documentos: [ResumenDocumento]
    @State private var pestana = 0
    @Namespace private var ns
    var body: some View {
        let lista = pestana == 0 ? documentos : LectorDocumentos.sugeridos(documentos)
        TarjetaWidget {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    Text("Archivos").texto(.titulo)
                    Spacer()
                    ForEach(["Recientes", "Sugeridos"].indices, id: \.self) { i in
                        Button { withAnimation(Movimiento.rapido) { pestana = i } } label: {
                            Text(i == 0 ? "Recientes" : "Sugeridos").texto(.interfaz, pestana == i ? Tono.texto : Tono.texto3).padding(.horizontal, 6).frame(height: 24).contentShape(Rectangle())
                        }
                        .buttonStyle(Presionable(escala: 0.95))
                    }
                }
                // Tarjetas en fila; la siguiente asoma por el borde (como en la imagen). Sin ScrollView anidado:
                // dentro del Overview desplazable movía la posición vertical.
                HStack(alignment: .top, spacing: 12) {
                    ForEach(lista.prefix(4)) { d in TarjetaDocumento(d: d) }
                }
                // minWidth 0: la fila se queda en el ancho de la celda y no se mete bajo el widget vecino.
                .frame(minWidth: 0, maxWidth: .infinity, alignment: .leading)
                .clipped()
                .id(pestana)
                .transition(.opacity)
            }
            .padding(.leading, 18).padding(.top, 16).padding(.bottom, 16)
        }
    }
}

struct TarjetaDocumento: View {
    let d: ResumenDocumento
    @State private var encima = false
    var body: some View {
        Button { if !d.ruta.hasPrefix("ejemplo/") { Plataforma.abrir(archivo: d.ruta) } } label: {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 7) {
                    Image(systemName: "doc.text").font(.system(size: 13)).foregroundStyle(Tono.texto2)
                    Text(d.fuente).texto(.detalle, Tono.texto2).lineLimit(1)
                    Spacer(minLength: 6)
                    Text(LectorDocumentos.hace(d.modificado)).texto(.detalle, Tono.texto3)
                }
                Text(d.titulo).texto(tam: 17, peso: 600).lineLimit(1).padding(.top, 10)
                VStack(alignment: .leading, spacing: 4) {
                    ForEach(d.puntos.prefix(4), id: \.self) { p in
                        HStack(alignment: .firstTextBaseline, spacing: 7) { Text("•").texto(.fila, Tono.texto2); Text(p).texto(.fila, Tono.texto2).lineLimit(1) }
                    }
                }
                .padding(.top, 8)
                if !d.nota.isEmpty { Text(d.nota).texto(.detalle, Tono.texto3).lineLimit(3).fixedSize(horizontal: false, vertical: true).padding(.top, 8) }
                Spacer(minLength: 0)
            }
            .padding(14).frame(width: 300, height: 196, alignment: .topLeading)
            .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(encima ? Color(hex: 0x3A3A37) : Color(hex: 0x333331)))
            .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Color.white.opacity(0.08)))
            .contentShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
        }
        .buttonStyle(Presionable(escala: 0.98))
        .onHover { h in withAnimation(Movimiento.rapido) { encima = h } }
        .help(d.ruta.hasPrefix("ejemplo/") ? d.titulo : d.ruta)
    }
}

struct Miniatura: View {
    var nombre: String?
    var video: Bool
    @State private var encima = false
    var body: some View {
        ZStack {
            Color.clear.overlay {
                if let img = Imagenes.cg(RecursosApp.imagen(nombre)) {
                    Image(decorative: img, scale: 1).resizable().aspectRatio(contentMode: .fill)
                        .scaleEffect(encima ? 1.05 : 1)
                } else { Tono.tarjeta }
            }
            .clipped()
            if video {
                Circle().fill(Tono.texto).frame(width: 38, height: 38)
                    .overlay(Image(systemName: "play.fill").font(.system(size: 14)).foregroundStyle(Color(hex: 0x1F1F1D)).offset(x: 1.5))
                    .shadow(color: .black.opacity(0.3), radius: 6, y: 3)
            }
        }
        .clipped()
        .onHover { h in withAnimation(Movimiento.suave) { encima = h } }
    }
}

// MARK: Mensajes · avatares con no leídos
struct WidgetMensajes: View {
    @Environment(EstadoApp.self) private var e
    var body: some View {
        TarjetaWidget {
            VStack(alignment: .leading, spacing: 0) {
                EncabezadoWidget("Mensajes", colores: AppID.mensajes.colores, simbolo: AppID.mensajes.simbolo)
                HStack(alignment: .top, spacing: 24) {
                    ForEach(e.datos.contactos.prefix(5)) { c in
                        Button { e.ir(a: .mensajes) } label: {
                            VStack(spacing: 6) {
                                Text(String(c.nombre.prefix(1))).texto(tam: 19, peso: 600, .white)
                                    .frame(width: 48, height: 48).background(Circle().fill(Tono.degradado(c.colores)))
                                    .overlay(alignment: .topTrailing) {
                                        if c.noLeidos > 0 { InsigniaConteo(c.noLeidos, tam: 20, borde: Tono.pista).offset(x: 4, y: -6) }
                                    }
                                Text(c.nombre).texto(.pequeno, c.noLeidos > 0 ? Tono.texto2 : Tono.texto3)
                            }
                        }
                        .buttonStyle(Presionable(escala: 0.92)).help("Abrir conversación con \(c.nombre)")
                    }
                }
                .padding(.top, 20).padding(.leading, 2)
            }
            .padding(.leading, 16).padding(.top, 14)
        }
    }
}

// MARK: Agente trabajando · progreso por pasos
struct WidgetAgente: View {
    @Environment(EstadoApp.self) private var e
    @State private var latido = false
    var body: some View {
        let a = e.datos.agente
        TarjetaWidget {
            VStack(alignment: .leading, spacing: 0) {
                EncabezadoWidget("Agentes", colores: AppID.agentes.colores, simbolo: AppID.agentes.simbolo)
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(a.titulo).texto(.filaFuerte)
                        Text("Paso \(a.paso) de \(a.pasos) · \(a.accion)").texto(.detalle, Tono.texto2)
                    }
                    Spacer()
                    if a.esperaPermiso { Chip("Espera tu permiso", alto: 22).fixedSize() }
                }
                .padding(.top, 20)
                HStack(spacing: 3.6) {
                    ForEach(1...a.pasos, id: \.self) { i in
                        Capsule().fill(i < a.paso ? Tono.azul : (i == a.paso ? Tono.azulTexto : Tono.pasoVacio))
                            .frame(height: 6)
                            .opacity(i == a.paso && latido ? 0.55 : 1)
                    }
                }
                .padding(.top, 14)
            }
            .padding(.horizontal, 16).padding(.top, 14)
        }
        .onAppear { withAnimation(.easeInOut(duration: 1.1).repeatForever()) { latido = true } }
        .accessibilityElement(children: .combine)
    }
}

// MARK: Biblioteca · documentos apilados
struct WidgetBiblioteca: View {
    @Environment(EstadoApp.self) private var e
    @State private var encima = false
    var body: some View {
        TarjetaWidget {
            ZStack(alignment: .topLeading) {
                EncabezadoWidget("Biblioteca", colores: AppID.biblioteca.colores, simbolo: AppID.biblioteca.simbolo).padding(.leading, 16).padding(.top, 14)
                VStack(alignment: .leading, spacing: 4) {
                    Text(e.datos.documento.titulo).texto(.titulo)
                    Text(e.datos.documento.version).texto(.detalle, Tono.texto2)
                }
                .offset(x: 16, y: 62)
                ZStack(alignment: .topLeading) {
                    RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Color(hex: 0x6B6963)).frame(width: 82, height: 118)
                        .rotationEffect(.degrees(encima ? -4 : 0), anchor: .bottomLeading)
                    RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Color(hex: 0xB8B5AB)).frame(width: 82, height: 118).offset(x: 20, y: 12)
                        .rotationEffect(.degrees(encima ? -2 : 0), anchor: .bottomLeading)
                    ZStack(alignment: .topLeading) {
                        RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Color(hex: 0xF4F2EC)).frame(width: 82, height: 130)
                            .shadow(color: .black.opacity(0.35), radius: 7, x: -4, y: 6)
                        Capsule().fill(Tono.tarjeta).frame(width: 42, height: 7).offset(x: 12, y: 16)
                        Capsule().fill(Color(hex: 0xC7C4BA)).frame(width: 58, height: 4).offset(x: 12, y: 32)
                    }
                    .offset(x: 40, y: encima ? 20 : 24)
                }
                .frame(width: 122, height: 160, alignment: .topLeading)
                .frame(maxWidth: .infinity, alignment: .topTrailing).padding(.trailing, 14).padding(.top, 50)
            }
        }
        .onHover { h in withAnimation(Movimiento.rebote) { encima = h } }
    }
}

/// Widgets de apps que aún no tienen vista propia (galería): muestran su app y lo que harán.
struct WidgetGenerico: View {
    let tipo: TipoWidget
    var body: some View {
        TarjetaWidget {
            VStack(alignment: .leading, spacing: 10) {
                EncabezadoWidget(tipo.nombre, colores: tipo.app.colores, simbolo: tipo.app.simbolo)
                Text(tipo.descripcion).texto(.detalle, Tono.texto2).fixedSize(horizontal: false, vertical: true)
                Spacer()
                Text("Se llena con datos de \(tipo.app.nombre) en su fase").texto(.pequeno, Tono.texto3)
            }
            .padding(16)
        }
    }
}
