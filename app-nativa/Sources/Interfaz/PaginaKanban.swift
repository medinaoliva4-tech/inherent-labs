import SwiftUI
import Nucleo
import Diseno

/// Kanban (Figma D3 / E4). Referencias: Linear y Trello: las mismas tareas, arrastrar para cambiar de estado.
struct PaginaKanban: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    @State private var alcance = 0
    @State private var columna = EstadoTarea.porHacer
    @State private var destino: EstadoTarea?

    private func tareas(_ s: EstadoTarea) -> [Tarea] {
        Plan.ordenar(e.datos.tareas.filter {
            $0.estado == s && !$0.titulo.isEmpty && ((alcance == 1 && e.veTodasLasTareas) || $0.responsable == e.persona.nombre)
        })
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            CabezaPagina(titulo: "Kanban", detalle: telefono ? "Mantén presionada una tarjeta para moverla" : "Arrastra una tarjeta para cambiar su estado") {
                HStack(spacing: 10) {
                    if e.veTodasLasTareas { Segmentos(opciones: [(0, "Personal"), (1, "Equipo")], elegida: $alcance) }
                    Boton("Nueva tarea", icono: "mas", estilo: .principal) { e.nuevaTarea(estado: telefono ? columna : .porHacer) }.fixedSize()
                }
            }
            if telefono {
                ScrollView(.horizontal) {
                    Segmentos(opciones: EstadoTarea.allCases.map { ($0, "\($0.nombre) \(tareas($0).count)") }, elegida: $columna)
                }
                .scrollIndicators(.hidden)
                lado(columna)
                    .gesture(DragGesture(minimumDistance: 40).onEnded { g in
                        guard abs(g.translation.width) > abs(g.translation.height), let i = EstadoTarea.allCases.firstIndex(of: columna) else { return }
                        let j = min(max(i + (g.translation.width < 0 ? 1 : -1), 0), EstadoTarea.allCases.count - 1)
                        withAnimation(Movimiento.rapido) { columna = EstadoTarea.allCases[j] }
                    })
            } else {
                HStack(alignment: .top, spacing: 12) {
                    ForEach(EstadoTarea.allCases) { lado($0) }
                }
            }
        }
    }

    private func lado(_ s: EstadoTarea) -> some View {
        let x = tareas(s)
        return VStack(alignment: .leading, spacing: 8) {
            if !telefono {
                HStack(spacing: 8) {
                    CirculoEstado(estado: s, tam: 14)
                    Text(s.nombre).texto(.interfazFuerte)
                    Text("\(x.count)").texto(.detalle, Tono.texto3)
                    Spacer()
                }
                .padding(.horizontal, 4).padding(.bottom, 2)
            }
            ForEach(x) { TarjetaKanban(t: $0) }
            if s != .terminada { EscribirTarea(estado: s, pista: "Nueva…") }
            if destino == s {
                Text("Suelta aquí").texto(.detalle, Tono.azulTexto).frame(maxWidth: .infinity).frame(height: 48)
                    .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Tono.azul, style: StrokeStyle(lineWidth: 1.5, dash: [5, 4])))
            }
            Color.clear.frame(height: telefono ? 8 : 80)
        }
        .padding(telefono ? 0 : 10)
        .frame(maxWidth: .infinity, alignment: .top)
        .background { if !telefono { RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Color.white.opacity(destino == s ? 0.07 : 0.035)) } }
        .contentShape(Rectangle())
        .dropDestination(for: String.self) { ids, _ in
            guard let id = ids.first.flatMap(UUID.init) else { return false }
            e.mover(tarea: id, a: s)
            return true
        } isTargeted: { dentro in withAnimation(Movimiento.rapido) { destino = dentro ? s : (destino == s ? nil : destino) } }
    }
}

private struct TarjetaKanban: View {
    @Environment(EstadoApp.self) private var e
    let t: Tarea
    @State private var encima = false
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(t.titulo).texto(.fila).lineLimit(3).fixedSize(horizontal: false, vertical: true)
            if let p = e.proyecto(t.proyecto) { Text(p.titulo).texto(.detalle, Tono.texto3).lineLimit(1) }
            HStack(spacing: 8) {
                MarcaPrioridad(p: t.prioridad)
                if let f = t.fecha { Text(Plan.etiqueta(f, ahora: Date())).texto(.detalle, Plan.grupo(t, ahora: Date()) == .vencidas ? Tono.rojo : Tono.texto2).lineLimit(1) }
                if !t.subtareas.isEmpty { Text("\(t.subtareas.filter(\.hecha).count)/\(t.subtareas.count)").texto(.detalle, Tono.texto3) }
                Spacer(minLength: 0)
                Avatar(nombre: t.responsable, tam: 20)
            }
        }
        .padding(12).frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Tono.degradadoTarjeta))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(e.tareaAbierta == t.id ? Tono.azul : encima ? Color.white.opacity(0.25) : Tono.borde))
        .contentShape(RoundedRectangle(cornerRadius: 14))
        .onTapGesture { withAnimation(Movimiento.menu) { e.tareaAbierta = t.id } }
        .onHover { encima = $0 }
        .draggable(t.id.uuidString) {
            Text(t.titulo).texto(.fila).padding(12).background(RoundedRectangle(cornerRadius: 14).fill(Tono.hover)).rotationEffect(.degrees(2))
        }
        .contextMenu {
            ForEach(EstadoTarea.allCases.filter { $0 != t.estado }) { s in Button("Mover a \(s.nombre)") { e.mover(tarea: t.id, a: s) } }
            Divider()
            Button("Borrar", role: .destructive) { e.borrar(tarea: t.id) }
        }
    }
}
