import SwiftUI
import Nucleo
import Diseno

/// Proyectos (Figma D2 / V1 / V2). Referencias: Linear Projects y Asana: dirección, KPI contra meta,
/// estado en palabras calculado de las tareas y lo que espera aprobación.
struct PaginaProyectos: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    @State private var filtro = 0     // 0 todos · 1 míos · 2 en riesgo

    private var visibles: [Proyecto] {
        let ahora = Date()
        return e.proyectos.filter { p in
            let t = e.tareas(de: p.id)
            let mio = p.responsable == e.persona.nombre || t.contains { $0.responsable == e.persona.nombre }
            if !e.veTodasLasTareas && !mio { return false }
            if filtro == 1 { return mio }
            if filtro == 2 { let s = Plan.salud(p, tareas: t, ahora: ahora); return s == .enRiesgo || s == .atrasado }
            return true
        }
    }

    var body: some View {
        if let id = e.proyectoAbierto, e.proyecto(id) != nil { DetalleProyecto(id: id) } else { lista }
    }

    private var lista: some View {
        let porRevisar = e.datos.tareas.filter { $0.estado == .enRevision }.count
        let siguiente = e.eventos.filter { $0.proyecto != nil && $0.fin > Date() }.min { $0.inicio < $1.inicio }
        return VStack(alignment: .leading, spacing: 18) {
            CabezaPagina(titulo: "Proyectos", detalle: "\(e.proyectos.count) proyectos · \(porRevisar) entregas por revisar") {
                HStack(spacing: 10) {
                    Segmentos(opciones: [(0, "Todos"), (1, "Míos"), (2, "En riesgo")], elegida: $filtro)
                    Boton("Nuevo proyecto", icono: "mas", estilo: .principal) { e.nuevoProyecto() }.fixedSize()
                }
            }
            if let ev = siguiente { franja(ev) }
            if visibles.isEmpty {
                Vacio(titulo: filtro == 2 ? "Nada en riesgo" : "Sin proyectos", detalle: filtro == 2 ? "Todo va en tiempo." : "Un proyecto junta tareas, fechas y reuniones.")
            }
            LazyVGrid(columns: telefono ? [GridItem(.flexible())] : [GridItem(.adaptive(minimum: 280), spacing: 14)], alignment: .leading, spacing: 14) {
                ForEach(visibles) { tarjeta($0) }
            }
        }
    }

    private func franja(_ ev: Evento) -> some View {
        HStack(spacing: 14) {
            Text(ev.inicio.formatted(.dateTime.hour().minute())).texto(.evento, Tono.azulTexto).monospacedDigit()
            VStack(alignment: .leading, spacing: 2) {
                Text(ev.titulo).texto(.filaFuerte).lineLimit(1)
                Text("\(Plan.etiqueta(ev.inicio, ahora: Date())) · \(e.proyecto(ev.proyecto)?.titulo ?? "")").texto(.detalle, Tono.texto3).lineLimit(1)
            }
            Spacer(minLength: 8)
            Boton("Abrir", estilo: .principal) { withAnimation(Movimiento.menu) { e.eventoEditado = ev.id } }.fixedSize()
        }
        .padding(14)
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Tono.azul.opacity(0.10)))
        .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Tono.azul.opacity(0.5)))
    }

    private func tarjeta(_ p: Proyecto) -> some View {
        let t = e.tareas(de: p.id)
        let avance = Plan.avance(t)
        let salud = Plan.salud(p, tareas: t, ahora: Date())
        let proxima = Plan.ordenar(t.filter { !$0.hecha }).min { ($0.fecha ?? .distantFuture) < ($1.fecha ?? .distantFuture) }
        return Button { withAnimation(Movimiento.suave) { e.proyectoAbierto = p.id } } label: {
            TarjetaWidget {
                VStack(alignment: .leading, spacing: 10) {
                    HStack(alignment: .top) {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(p.nombre).texto(.titulo).lineLimit(1)
                            Text([p.cliente, p.vence.map { "vence \(Plan.etiqueta($0, ahora: Date()))" } ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")).texto(.detalle, Tono.texto3).lineLimit(1)
                        }
                        Spacer(minLength: 6)
                        Chip(salud.rawValue, salud.tono)
                    }
                    if p.kpiMeta > 0 {
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            Text(p.kpiActual.formatted()).texto(.cifraMedia)
                            Text("de \(p.kpiMeta.formatted()) \(p.kpi)").texto(.detalle, Tono.texto3).lineLimit(1)
                        }
                        BarraAvance(valor: p.kpiActual / p.kpiMeta)
                    }
                    if let proxima {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("SIGUIENTE").texto(.seccion, Tono.texto3)
                            Text(proxima.titulo).texto(.interfaz, Tono.texto2).lineLimit(1)
                        }
                    }
                    Spacer(minLength: 0)
                    HStack(spacing: 8) {
                        HStack(spacing: -6) { ForEach(Array(Set(t.map(\.responsable))).sorted().prefix(4), id: \.self) { Avatar(nombre: $0) } }
                        Spacer()
                        Text("\(t.filter(\.hecha).count) de \(t.count) tareas · \(Int(avance * 100)) %").texto(.detalle, Tono.texto3)
                    }
                    BarraAvance(valor: avance)
                }
                .padding(18)
            }
            .frame(minHeight: 232)
        }
        .buttonStyle(Presionable(escala: 0.985))
        .contextMenu { Button("Borrar proyecto", role: .destructive) { e.borrar(proyecto: p.id) } }
    }
}

private struct DetalleProyecto: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    let id: UUID
    @State private var confirmar = false

    private func campo<V>(_ k: WritableKeyPath<Proyecto, V>, _ vacio: V) -> Binding<V> {
        Binding(get: { e.proyecto(id)?[keyPath: k] ?? vacio }, set: { v in e.cambiar(proyecto: id) { $0[keyPath: k] = v } })
    }

    var body: some View {
        if let p = e.proyecto(id) {
            let tareas = e.tareas(de: id)
            let salud = Plan.salud(p, tareas: tareas, ahora: Date())
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 6) {
                    Button { withAnimation(Movimiento.suave) { e.proyectoAbierto = nil } } label: {
                        Text("‹  Proyectos").texto(.interfaz, Tono.azulTexto).frame(height: 28).contentShape(Rectangle())
                    }.buttonStyle(.plain)
                    TextField("Nombre del proyecto", text: campo(\.nombre, "")).textFieldStyle(.plain).texto(tam: telefono ? 30 : 38, peso: 600)
                    HStack(spacing: 8) {
                        Chip(salud.rawValue, salud.tono)
                        Text("\(tareas.filter(\.hecha).count) de \(tareas.count) tareas · \(Int(Plan.avance(tareas) * 100)) %").texto(.interfaz, Tono.texto3)
                    }
                }
                .padding(.top, telefono ? 8 : 62)
                if telefono {
                    columnaTrabajo(tareas); columnaLateral(p, tareas)
                } else {
                    HStack(alignment: .top, spacing: 14) {
                        columnaTrabajo(tareas)
                        columnaLateral(p, tareas).frame(width: 300)
                    }
                }
            }
            .confirmationDialog("¿Borrar este proyecto? Sus tareas se quedan sin proyecto.", isPresented: $confirmar) {
                Button("Borrar proyecto", role: .destructive) { e.borrar(proyecto: id) }
            }
        }
    }

    private func columnaTrabajo(_ tareas: [Tarea]) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            BloqueFicha(titulo: "Dirección") {
                TextField("Qué se quiere lograr y con qué criterio", text: campo(\.objetivo, ""), axis: .vertical)
                    .textFieldStyle(.plain).texto(.cuerpo).lineLimit(2...6)
            }
            EscribirTarea(proyecto: id, pista: "Asignar una tarea…  viernes  !alta  @persona")
            if tareas.isEmpty { Vacio(titulo: "Sin tareas", detalle: "Escribe la primera arriba.") }
            ForEach(EstadoTarea.allCases) { s in
                let x = Plan.ordenar(tareas.filter { $0.estado == s && !$0.titulo.isEmpty })
                if !x.isEmpty {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("\(s.nombre.uppercased())  \(x.count)").texto(.seccion, Tono.texto3)
                        VStack(spacing: 0) { ForEach(x) { RenglonTarea(t: $0) } }
                            .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Color.white.opacity(0.05)))
                            .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                    }
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func columnaLateral(_ p: Proyecto, _ tareas: [Tarea]) -> some View {
        let revisar = tareas.filter { $0.estado == .enRevision }
        let reuniones = e.eventos.filter { $0.proyecto == id && $0.fin > Date() }.sorted { $0.inicio < $1.inicio }
        return VStack(alignment: .leading, spacing: 12) {
            if !revisar.isEmpty {
                BloqueFicha(titulo: "Por aprobar · \(revisar.count)") {
                    ForEach(revisar) { t in
                        VStack(alignment: .leading, spacing: 8) {
                            Text(t.titulo).texto(.interfazFuerte).lineLimit(2)
                            Text(t.responsable).texto(.detalle, Tono.texto3)
                            HStack(spacing: 8) {
                                Boton("Aprobar", estilo: .principal) { e.mover(tarea: t.id, a: .terminada) }
                                Boton("Pedir cambios", estilo: .secundario) { e.mover(tarea: t.id, a: .enCurso); e.tareaAbierta = t.id }
                            }
                        }
                        .padding(.vertical, 6)
                    }
                }
            }
            BloqueFicha(titulo: "Ficha") {
                CampoTexto(etiqueta: "Cliente", texto: campo(\.cliente, ""))
                CampoMenu(etiqueta: "Dirige", valor: p.responsable.isEmpty ? "Nadie" : p.responsable) {
                    ForEach(e.nombresDelEquipo, id: \.self) { n in Button(n) { e.cambiar(proyecto: id) { $0.responsable = n } } }
                }
                CampoFecha(etiqueta: "Vence", fecha: campo(\.vence, nil))
                CampoTexto(etiqueta: "KPI", texto: campo(\.kpi, ""), pista: "p. ej. reservas al mes")
                numero("Ahora", campo(\.kpiActual, 0))
                numero("Meta", campo(\.kpiMeta, 0))
                if p.kpiMeta > 0 { BarraAvance(valor: p.kpiActual / p.kpiMeta).padding(.top, 6) }
            }
            BloqueFicha(titulo: "Reuniones") {
                ForEach(reuniones.prefix(4)) { ev in
                    Button { withAnimation(Movimiento.menu) { e.eventoEditado = ev.id } } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text("\(Plan.etiqueta(ev.inicio, ahora: Date())) · \(ev.inicio.formatted(.dateTime.hour().minute()))").texto(.detalle, Tono.azulTexto)
                            Text(ev.titulo).texto(.interfaz).lineLimit(1)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 5).contentShape(Rectangle())
                    }.buttonStyle(.plain)
                }
                Button("＋ Agendar reunión") {
                    let m = Calendar.current.date(byAdding: .day, value: 1, to: Date()) ?? Date()
                    e.nuevoEvento(Calendar.current.date(bySettingHour: 10, minute: 0, second: 0, of: m) ?? m, minutos: 45)
                    if let n = e.eventoEditado { e.cambiar(evento: n) { $0.proyecto = id; $0.titulo = "Reunión · \(p.titulo)" } }
                }
                .buttonStyle(.plain).texto(.interfaz, Tono.azulTexto).padding(.top, 6)
            }
            Button("Borrar proyecto") { confirmar = true }.buttonStyle(.plain).texto(.interfaz, Tono.rojo).padding(.leading, 4)
        }
    }

    private func numero(_ etiqueta: String, _ v: Binding<Double>) -> some View {
        HStack {
            Text(etiqueta).texto(.interfaz, Tono.texto3)
            Spacer()
            TextField("0", value: v, format: .number).textFieldStyle(.plain).texto(.interfaz).multilineTextAlignment(.trailing).frame(width: 90)
        }
        .frame(minHeight: 30)
    }
}
