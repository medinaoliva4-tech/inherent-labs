import SwiftUI
import Nucleo
import Diseno

/// Calendario (Figma K1 / P1). Referencias: Notion Calendar y Google Calendar: semana por horas, línea de «ahora»,
/// tocar un hueco para crear y arrastrar para mover. Las tareas con fecha aparecen arriba de cada día.
struct PaginaCalendario: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    @State private var dia = Calendar.current.startOfDay(for: Date())
    @State private var vista = 1    // 0 día · 1 semana

    private let alto: CGFloat = 48, primera = 7, ultima = 21
    private var cal: Calendar { var c = Calendar.current; c.firstWeekday = 2; return c }
    private var semana: [Date] {
        let i = cal.dateInterval(of: .weekOfYear, for: dia)?.start ?? dia
        return (0..<7).compactMap { cal.date(byAdding: .day, value: $0, to: i) }
    }
    private var mes: String {
        let m = dia.formatted(.dateTime.month(.wide).year().locale(Locale(identifier: "es")))
        return m.prefix(1).uppercased() + m.dropFirst()
    }
    private var dias: [Date] { telefono || vista == 0 ? [dia] : semana }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            CabezaPagina(titulo: "Calendario", detalle: mes) {
                HStack(spacing: 10) {
                    HStack(spacing: 4) {
                        flecha("‹", -1)
                        Boton("Hoy", estilo: .secundario) { withAnimation(Movimiento.rapido) { dia = cal.startOfDay(for: Date()) } }.fixedSize()
                        flecha("›", 1)
                    }
                    if !telefono { Segmentos(opciones: [(0, "Día"), (1, "Semana")], elegida: $vista) }
                    Boton("Nuevo evento", icono: "mas", estilo: .principal) {
                        let h = max(primera, min(ultima - 1, cal.component(.hour, from: Date()) + 1))
                        e.nuevoEvento(cal.date(bySettingHour: h, minute: 0, second: 0, of: dia) ?? dia)
                    }.fixedSize()
                }
            }
            if telefono { tira }
            rejilla
        }
    }

    private func flecha(_ s: String, _ paso: Int) -> some View {
        Button {
            withAnimation(Movimiento.rapido) { dia = cal.date(byAdding: .day, value: paso * (!telefono && vista == 1 ? 7 : telefono ? 7 : 1), to: dia) ?? dia }
        } label: {
            Text(s).texto(.evento, Tono.texto2).frame(width: 34, height: 34).background(Circle().fill(Color.white.opacity(0.07)))
        }
        .buttonStyle(Presionable(escala: 0.9))
        .accessibilityLabel(paso < 0 ? "Anterior" : "Siguiente")
    }

    private var tira: some View {
        HStack(spacing: 4) {
            ForEach(semana, id: \.self) { d in
                let elegido = cal.isDate(d, inSameDayAs: dia)
                Button { withAnimation(Movimiento.rapido) { dia = d } } label: {
                    VStack(spacing: 4) {
                        Text(inicial(d)).texto(.pequeno, elegido ? Tono.sobreAzul : Tono.texto3)
                        Text("\(cal.component(.day, from: d))").texto(.titulo, elegido ? Tono.sobreAzul : cal.isDateInToday(d) ? Tono.azulTexto : Tono.texto)
                        Circle().fill(e.eventos.contains { cal.isDate($0.inicio, inSameDayAs: d) } ? (elegido ? Tono.sobreAzul : Tono.azul) : .clear).frame(width: 5, height: 5)
                    }
                    .frame(maxWidth: .infinity).padding(.vertical, 8)
                    .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(elegido ? Tono.azul : Color.white.opacity(0.05)))
                }
                .buttonStyle(Presionable())
            }
        }
    }

    private func inicial(_ d: Date) -> String {
        d.formatted(.dateTime.weekday(.abbreviated).locale(Locale(identifier: "es"))).replacingOccurrences(of: ".", with: "").capitalized
    }

    private var rejilla: some View {
        VStack(spacing: 0) {
            HStack(alignment: .top, spacing: 0) {
                Color.clear.frame(width: 46, height: 1)
                ForEach(dias, id: \.self) { cabeza($0) }
            }
            .padding(.bottom, 8)
            HStack(alignment: .top, spacing: 0) {
                VStack(alignment: .trailing, spacing: 0) {
                    ForEach(primera..<ultima, id: \.self) { h in
                        Text(String(format: "%02d:00", h)).texto(.eje, Tono.texto3).offset(y: -6).frame(width: 40, height: alto, alignment: .topTrailing)
                    }
                }
                .padding(.trailing, 6)
                ForEach(dias, id: \.self) { columna($0) }
            }
        }
        .padding(12)
        .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Color.white.opacity(0.04)))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(Color.white.opacity(0.08)))
    }

    private func cabeza(_ d: Date) -> some View {
        let tareas = e.datos.tareas.filter { !$0.hecha && !$0.titulo.isEmpty && $0.fecha.map { cal.isDate($0, inSameDayAs: d) } == true }
        return VStack(spacing: 4) {
            if !telefono {
                HStack(spacing: 5) {
                    Text(inicial(d)).texto(.detalle, Tono.texto3)
                    Text("\(cal.component(.day, from: d))").texto(.filaFuerte, cal.isDateInToday(d) ? Tono.sobreAzul : Tono.texto)
                        .frame(minWidth: 24, minHeight: 24)
                        .background(Circle().fill(cal.isDateInToday(d) ? Tono.azul : .clear))
                }
            }
            ForEach(tareas.prefix(2)) { t in
                Button { withAnimation(Movimiento.menu) { e.tareaAbierta = t.id } } label: {
                    HStack(spacing: 5) {
                        CirculoEstado(estado: t.estado, tam: 11)
                        Text(t.titulo).texto(.pequeno, Tono.texto2).lineLimit(1)
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 6).frame(height: 20)
                    .background(RoundedRectangle(cornerRadius: 6).fill(Color.white.opacity(0.07)))
                }.buttonStyle(.plain)
            }
            if tareas.count > 2 { Text("＋\(tareas.count - 2) tareas").texto(.pequeno, Tono.texto3) }
        }
        .padding(.horizontal, 2).frame(maxWidth: .infinity)
    }

    private func columna(_ d: Date) -> some View {
        let del = e.eventos.filter { cal.isDate($0.inicio, inSameDayAs: d) }
        let cols = Plan.columnas(del)
        return GeometryReader { g in
            ZStack(alignment: .topLeading) {
                Color.white.opacity(cal.isDateInToday(d) && dias.count > 1 ? 0.03 : 0.001)
                    .onTapGesture(coordinateSpace: .local) { p in
                        let medias = Int(p.y / (alto / 2))
                        e.nuevoEvento(cal.date(byAdding: .minute, value: primera * 60 + medias * 30, to: d) ?? d)
                    }
                ForEach(primera..<ultima, id: \.self) { h in
                    Rectangle().fill(Color.white.opacity(0.07)).frame(height: 1).offset(y: CGFloat(h - primera) * alto).allowsHitTesting(false)
                }
                ForEach(del) { ev in
                    let c = cols[ev.id] ?? (0, 1)
                    let ancho = (g.size.width - 3) / CGFloat(max(1, c.de))
                    BloqueEvento(ev: ev, alto: alto, anchoDia: g.size.width, muestraHora: true, puedeCambiarDia: dias.count > 1)
                        .frame(width: max(20, ancho - 2), height: max(22, horas(ev.fin.timeIntervalSince(ev.inicio)) - 2))
                        .offset(x: 2 + ancho * CGFloat(c.col), y: y(ev.inicio, d))
                }
                if cal.isDateInToday(d) {
                    TimelineView(.periodic(from: .now, by: 60)) { ctx in
                        let yy = y(ctx.date, d)
                        if yy >= 0 && yy <= CGFloat(ultima - primera) * alto {
                            HStack(spacing: 0) { Circle().fill(Tono.rojo).frame(width: 7, height: 7); Rectangle().fill(Tono.rojo).frame(height: 1.5) }
                                .offset(x: -3, y: yy - 3.5)
                        }
                    }
                    .allowsHitTesting(false)
                }
            }
        }
        .frame(height: CGFloat(ultima - primera) * alto)
        .overlay(alignment: .leading) { Rectangle().fill(Color.white.opacity(0.07)).frame(width: 1) }
    }

    private func horas(_ s: TimeInterval) -> CGFloat { CGFloat(s / 3600) * alto }
    private func y(_ f: Date, _ d: Date) -> CGFloat {
        horas(f.timeIntervalSince(cal.date(bySettingHour: primera, minute: 0, second: 0, of: d) ?? d))
    }
}

private struct BloqueEvento: View {
    @Environment(EstadoApp.self) private var e
    let ev: Evento
    let alto: CGFloat, anchoDia: CGFloat
    let muestraHora: Bool, puedeCambiarDia: Bool
    @State private var arrastre = CGSize.zero

    var body: some View {
        let elegido = e.eventoEditado == ev.id
        VStack(alignment: .leading, spacing: 1) {
            Text(ev.titulo.isEmpty ? "Sin título" : ev.titulo).texto(.pequenoFuerte, elegido ? Tono.sobreAzul : Tono.texto).lineLimit(2)
            if muestraHora && ev.fin.timeIntervalSince(ev.inicio) >= 2700 {
                Text("\(ev.inicio.formatted(.dateTime.hour().minute()))\(ev.lugar.isEmpty ? "" : " · \(ev.lugar)")").texto(.eje, elegido ? Tono.sobreAzul : Tono.texto2).lineLimit(1)
            }
        }
        .padding(.leading, 8).padding(.trailing, 4).padding(.vertical, 3)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(elegido ? Tono.azul : Tono.azulSuave))
        .overlay(alignment: .leading) { Capsule().fill(Tono.azul).frame(width: 3).padding(.vertical, 3).padding(.leading, 2) }
        .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
        .contentShape(Rectangle())
        .offset(arrastre)
        .shadow(color: .black.opacity(arrastre == .zero ? 0 : 0.4), radius: 10, y: 6)
        .zIndex(arrastre == .zero ? 0 : 1)
        .onTapGesture { withAnimation(Movimiento.menu) { e.tareaAbierta = nil; e.eventoEditado = ev.id } }
        // En el teléfono el dedo desplaza la página; para mover se cambia la hora en la ficha.
        #if os(macOS)
        .gesture(DragGesture(minimumDistance: 6)
            .onChanged { arrastre = CGSize(width: puedeCambiarDia ? $0.translation.width : 0, height: $0.translation.height) }
            .onEnded { g in
                let cuartos = Int((g.translation.height / (alto / 4)).rounded())
                let saltoDias = puedeCambiarDia ? Int((g.translation.width / anchoDia).rounded()) : 0
                e.cambiar(evento: ev.id) {
                    let d = $0.fin.timeIntervalSince($0.inicio)
                    var n = Calendar.current.date(byAdding: .day, value: saltoDias, to: $0.inicio) ?? $0.inicio
                    n = n.addingTimeInterval(Double(cuartos) * 900)
                    $0.inicio = n; $0.fin = n.addingTimeInterval(d)
                }
                arrastre = .zero
            })
        #endif
        .contextMenu { Button("Borrar evento", role: .destructive) { e.borrar(evento: ev.id) } }
    }
}
