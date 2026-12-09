import SwiftUI
import Nucleo
import Diseno

/// Tareas (Figma D1 / E1). Referencias: Linear y Things: capturar en una línea, agrupar por cuándo toca y abrir al lado.
struct PaginaTareas: View {
    @Environment(EstadoApp.self) private var e
    @State private var alcance = 0           // 0 mías · 1 todas
    @State private var filtro: UUID?
    @State private var buscado = ""
    @State private var verTerminadas = false

    private var visibles: [Tarea] {
        e.datos.tareas.filter { t in
            !t.titulo.isEmpty
                && ((alcance == 1 && e.veTodasLasTareas) || t.responsable == e.persona.nombre)
                && (filtro == nil || t.proyecto == filtro)
                && (buscado.isEmpty || t.titulo.localizedCaseInsensitiveContains(buscado))
        }
    }

    var body: some View {
        let lista = visibles
        let ahora = Date()
        let grupos = Dictionary(grouping: lista) { Plan.grupo($0, ahora: ahora) }
        let hoy = grupos[.hoy]?.count ?? 0, vencidas = grupos[.vencidas]?.count ?? 0
        VStack(alignment: .leading, spacing: 18) {
            CabezaPagina(titulo: "Tareas", detalle: resumen(hoy, vencidas)) {
                HStack(spacing: 10) {
                    if e.veTodasLasTareas { Segmentos(opciones: [(0, "Mías"), (1, "Todas")], elegida: $alcance) }
                    Menu {
                        Button("Todos los proyectos") { filtro = nil }
                        ForEach(e.proyectos) { p in Button(p.titulo) { filtro = p.id } }
                    } label: {
                        Text(e.proyecto(filtro)?.cliente ?? "Proyecto").texto(.interfaz, filtro == nil ? Tono.texto2 : Tono.azulTexto)
                            .padding(.horizontal, 14).frame(height: 36).background(Capsule().fill(Color.white.opacity(0.07)))
                    }
                    .menuStyle(.button).buttonStyle(.plain).menuIndicator(.hidden).fixedSize()
                    Boton("Nueva tarea", icono: "mas", estilo: .principal) { e.nuevaTarea(proyecto: filtro) }.fixedSize()
                }
            }
            VStack(alignment: .leading, spacing: 14) {
                EscribirTarea(proyecto: filtro)
                HStack(spacing: 8) {
                    Icono("buscar", 14, Tono.texto3)
                    TextField("Buscar en tus tareas", text: $buscado).textFieldStyle(.plain).texto(.interfaz)
                    if !buscado.isEmpty { Button("Limpiar") { buscado = "" }.buttonStyle(.plain).texto(.detalle, Tono.azulTexto) }
                }
                .padding(.horizontal, 4)
                if lista.isEmpty {
                    Vacio(titulo: buscado.isEmpty ? "Sin tareas por aquí" : "Nada coincide",
                          detalle: buscado.isEmpty ? "Escribe arriba la primera y presiona Intro." : "Prueba con otra palabra.")
                }
                ForEach(GrupoFecha.allCases) { g in
                    if let x = grupos[g], !x.isEmpty { grupo(g, Plan.ordenar(x)) }
                }
            }
            .frame(maxWidth: 820, alignment: .leading)
        }
    }

    private func resumen(_ hoy: Int, _ vencidas: Int) -> String {
        var p = [hoy == 1 ? "1 vence hoy" : "\(hoy) vencen hoy"]
        if vencidas > 0 { p.append(vencidas == 1 ? "1 atrasada" : "\(vencidas) atrasadas") }
        return p.joined(separator: " · ")
    }

    @ViewBuilder private func grupo(_ g: GrupoFecha, _ tareas: [Tarea]) -> some View {
        let plegado = g == .terminadas && !verTerminadas
        VStack(alignment: .leading, spacing: 6) {
            Button { if g == .terminadas { withAnimation(Movimiento.suave) { verTerminadas.toggle() } } } label: {
                HStack(spacing: 6) {
                    Text(g.rawValue.uppercased()).texto(.seccion, g == .vencidas ? Tono.rojo : Tono.texto3)
                    Text("\(tareas.count)").texto(.seccion, Tono.texto3)
                    if g == .terminadas { Icono(plegado ? "chevron-der" : "chevron-abajo", 10, Tono.texto3, peso: .bold) }
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if !plegado {
                VStack(spacing: 0) {
                    ForEach(tareas) { t in
                        RenglonTarea(t: t)
                        if t.id != tareas.last?.id { Rectangle().fill(Color.white.opacity(0.06)).frame(height: 1).padding(.leading, 46) }
                    }
                }
                .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Color.white.opacity(0.05)))
                .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).strokeBorder(Color.white.opacity(0.08)))
            }
        }
    }
}

struct RenglonTarea: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    let t: Tarea
    @State private var encima = false

    var body: some View {
        HStack(spacing: 12) {
            Button { e.mover(tarea: t.id, a: t.hecha ? .porHacer : .terminada) } label: { CirculoEstado(estado: t.estado) }
                .buttonStyle(Presionable(escala: 0.8))
                .accessibilityLabel(t.hecha ? "Marcar como pendiente" : "Marcar como hecha")
            VStack(alignment: .leading, spacing: 2) {
                Text(t.titulo).texto(.fila, t.hecha ? Tono.texto3 : Tono.texto).strikethrough(t.hecha, color: Tono.texto3).lineLimit(telefono ? 2 : 1)
                HStack(spacing: 8) {
                    Text(e.proyecto(t.proyecto)?.titulo ?? t.origen).texto(.detalle, Tono.texto3).lineLimit(1)
                    if !t.subtareas.isEmpty { Text("\(t.subtareas.filter(\.hecha).count)/\(t.subtareas.count)").texto(.detalle, Tono.texto3) }
                }
            }
            Spacer(minLength: 6)
            if t.estado == .enRevision && !telefono { Chip("En revisión") }
            MarcaPrioridad(p: t.prioridad)
            if let f = t.fecha {
                Text(Plan.etiqueta(f, ahora: Date())).texto(.detalle, Plan.grupo(t, ahora: Date()) == .vencidas ? Tono.rojo : Tono.texto2)
                    .frame(width: telefono ? 64 : 84, alignment: .trailing).lineLimit(1)
            }
            if !telefono { Avatar(nombre: t.responsable) }
        }
        .padding(.horizontal, 14).padding(.vertical, 8).frame(minHeight: 52)
        .background(Color.white.opacity(e.tareaAbierta == t.id ? 0.09 : encima ? 0.04 : 0))
        .contentShape(Rectangle())
        .onTapGesture { withAnimation(Movimiento.menu) { e.tareaAbierta = t.id } }
        .onHover { encima = $0 }
        .contextMenu {
            ForEach(EstadoTarea.allCases) { s in Button(s.nombre) { e.mover(tarea: t.id, a: s) } }
            Divider()
            Button("Medir tiempo") { e.medir(t.titulo) }
            Button("Borrar", role: .destructive) { e.borrar(tarea: t.id) }
        }
    }
}
