import SwiftUI
import Nucleo
import Diseno

/// Time tracker (Figma D4 / E3). Referencia: Toggl Track: un botón para medir, pausa de almuerzo,
/// el día como línea, la semana en barras y el registro para retomar.
struct PaginaTiempo: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    @State private var libre = ""

    private let jornada: Double = 8 * 3600

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { ctx in
            let ahora = ctx.date
            VStack(alignment: .leading, spacing: 16) {
                CabezaPagina(titulo: "Time tracker", detalle: "Hoy llevas \(corto(e.tiempo.totalDelDia(ahora)))") { EmptyView() }
                if telefono {
                    cronometro(ahora); semana(ahora); linea(ahora); registro(ahora)
                } else {
                    HStack(alignment: .top, spacing: 14) { cronometro(ahora); semana(ahora).frame(width: 320) }
                    linea(ahora)
                    registro(ahora)
                }
            }
        }
    }

    private func cronometro(_ ahora: Date) -> some View {
        let actual = e.tiempo.actual
        let seg = actual?.segundos(hasta: ahora) ?? 0
        let total = e.tiempo.totalDelDia(ahora)
        let pendientes = Plan.ordenar(e.datos.tareas.filter { !$0.hecha && !$0.titulo.isEmpty && $0.responsable == e.persona.nombre })
        return TarjetaWidget(brillo: .topTrailing, intensidad: e.tiempo.corriendo ? 0.28 : 0.1) {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 18) {
                    ZStack {
                        Circle().stroke(Tono.anilloFondo, lineWidth: 12)
                        Circle().trim(from: 0, to: min(1, total / jornada))
                            .stroke(Tono.degradadoAzul, style: StrokeStyle(lineWidth: 12, lineCap: .round)).rotationEffect(.degrees(-90))
                        VStack(spacing: 0) {
                            Text("\(Int(min(9.99, total / jornada) * 100)) %").texto(.titulo)
                            Text("de 8 h").texto(.pequeno, Tono.texto3)
                        }
                    }
                    .frame(width: 104, height: 104)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(reloj(seg)).texto(tam: telefono ? 40 : 52, peso: 600).monospacedDigit().contentTransition(.numericText())
                        Text(actual.map { e.tiempo.corriendo ? $0.tarea : "En pausa · \($0.tarea)" } ?? "Nada en marcha").texto(.fila, Tono.texto2).lineLimit(2)
                    }
                }
                if actual != nil {
                    HStack(spacing: 8) {
                        Boton(e.tiempo.corriendo ? "Pausar" : "Seguir", icono: e.tiempo.corriendo ? "pausa" : "play", estilo: .principal) { withAnimation(Movimiento.rapido) { e.alternarReloj() } }
                        Boton("Detener", estilo: .secundario) { e.detenerReloj() }
                    }
                }
                HStack(spacing: 10) {
                    TextField(actual == nil ? "¿En qué vas a trabajar?" : "Cambiar a otra cosa…", text: $libre)
                        .textFieldStyle(.plain).texto(.fila)
                        .onSubmit { empezar() }
                    Menu {
                        ForEach(pendientes.prefix(8)) { t in Button(t.titulo) { e.medir(t.titulo) } }
                        if pendientes.isEmpty { Text("No tienes tareas pendientes") }
                    } label: { Text("Mis tareas").texto(.interfaz, Tono.azulTexto) }
                    .menuStyle(.button).buttonStyle(.plain).menuIndicator(.hidden).fixedSize()
                    if !libre.isEmpty { Boton("Empezar", icono: "play", estilo: .principal) { empezar() }.fixedSize() }
                }
                .padding(.horizontal, 14).frame(height: 46)
                .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(Color.white.opacity(0.06)))
            }
            .padding(20)
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    private func empezar() {
        let t = libre.trimmingCharacters(in: .whitespaces)
        if !t.isEmpty { e.medir(t); libre = "" }
    }

    private func semana(_ ahora: Date) -> some View {
        var c = Calendar.current; c.firstWeekday = 2
        let i = c.dateInterval(of: .weekOfYear, for: ahora)?.start ?? c.startOfDay(for: ahora)
        let dias = (0..<7).compactMap { c.date(byAdding: .day, value: $0, to: i) }
        let horas = dias.map { d -> Double in
            let fin = min(ahora, c.date(byAdding: .day, value: 1, to: d) ?? d)
            return fin <= d ? 0 : e.tiempo.registros.reduce(0) { $0 + $1.segundos(desde: d, hasta: fin) }
        }
        let tope = max(jornada, horas.max() ?? 0)
        return BloqueFicha(titulo: "Esta semana · \(corto(horas.reduce(0, +)))") {
            HStack(alignment: .bottom, spacing: 8) {
                ForEach(Array(dias.enumerated()), id: \.offset) { n, d in
                    VStack(spacing: 6) {
                        ZStack(alignment: .bottom) {
                            RoundedRectangle(cornerRadius: 5).fill(Tono.pista)
                            RoundedRectangle(cornerRadius: 5).fill(c.isDateInToday(d) ? Tono.azul : Tono.azulBarra).frame(height: 96 * horas[n] / tope)
                        }
                        .frame(height: 96)
                        Text(["L", "M", "M", "J", "V", "S", "D"][n]).texto(.eje, c.isDateInToday(d) ? Tono.azulTexto : Tono.texto3)
                    }
                    .frame(maxWidth: .infinity)
                    .help("\(Plan.etiqueta(d, ahora: ahora)): \(corto(horas[n]))")
                }
            }
            .padding(.top, 8)
        }
    }

    private func linea(_ ahora: Date) -> some View {
        let c = Calendar.current
        let desde = c.date(bySettingHour: 7, minute: 0, second: 0, of: ahora) ?? ahora
        let total: Double = 14 * 3600
        let tramos: [(String, Date, Date)] = e.tiempo.registros.flatMap { r in
            r.tramos.compactMap { t in
                let fin = t.fin ?? ahora
                return fin > desde && t.inicio < desde.addingTimeInterval(total) && c.isDate(fin, inSameDayAs: ahora) ? (r.tarea, max(t.inicio, desde), fin) : nil
            }
        }
        return BloqueFicha(titulo: "Tu día") {
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    RoundedRectangle(cornerRadius: 8).fill(Tono.pista)
                    ForEach(Array(tramos.enumerated()), id: \.offset) { n, t in
                        RoundedRectangle(cornerRadius: 6).fill(n % 2 == 0 ? Tono.azul : Tono.azulTexto)
                            .frame(width: max(4, g.size.width * t.2.timeIntervalSince(t.1) / total))
                            .offset(x: g.size.width * t.1.timeIntervalSince(desde) / total)
                            .help("\(t.0): \(t.1.formatted(.dateTime.hour().minute())) – \(t.2.formatted(.dateTime.hour().minute()))")
                    }
                }
            }
            .frame(height: 28)
            HStack {
                ForEach(["07", "09", "11", "13", "15", "17", "19", "21"], id: \.self) { h in
                    Text(h).texto(.eje, Tono.texto3)
                    if h != "21" { Spacer(minLength: 0) }
                }
            }
            .padding(.top, 4)
        }
    }

    private func registro(_ ahora: Date) -> some View {
        let c = Calendar.current
        let porDia = Dictionary(grouping: e.tiempo.registros.filter { $0.tramos.first != nil }) { c.startOfDay(for: $0.tramos[0].inicio) }
        return VStack(alignment: .leading, spacing: 12) {
            if porDia.isEmpty { Vacio(titulo: "Sin registros", detalle: "Lo que midas queda aquí.") }
            ForEach(porDia.keys.sorted(by: >).prefix(7), id: \.self) { d in
                let regs = (porDia[d] ?? []).sorted { $0.tramos[0].inicio > $1.tramos[0].inicio }
                BloqueFicha(titulo: "\(Plan.etiqueta(d, ahora: ahora)) · \(corto(regs.reduce(0) { $0 + $1.segundos(hasta: ahora) }))") {
                    ForEach(regs) { r in
                        HStack(spacing: 12) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(r.tarea).texto(.interfaz).lineLimit(1)
                                Text("\(r.tramos[0].inicio.formatted(.dateTime.hour().minute())) – \(r.terminado ? (r.tramos.last?.fin ?? ahora).formatted(.dateTime.hour().minute()) : "ahora")").texto(.detalle, Tono.texto3)
                            }
                            Spacer(minLength: 6)
                            Text(corto(r.segundos(hasta: ahora))).texto(.interfazFuerte).monospacedDigit()
                            Button { e.medir(r.tarea) } label: { Icono("play", 12, Tono.azulTexto, peso: .bold).frame(width: 30, height: 30).background(Circle().fill(Color.white.opacity(0.07))) }
                                .buttonStyle(Presionable(escala: 0.9)).help("Retomar")
                        }
                        .padding(.vertical, 4)
                        .contentShape(Rectangle())
                        .contextMenu { Button("Borrar registro", role: .destructive) { e.borrar(registro: r.id) } }
                    }
                }
            }
        }
    }

    private func corto(_ s: TimeInterval) -> String {
        let m = Int(s) / 60
        return m < 60 ? "\(m) min" : "\(m / 60) h \(String(format: "%02d", m % 60))"
    }
}
