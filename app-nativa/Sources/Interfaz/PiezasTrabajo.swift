import SwiftUI
import Nucleo
import Diseno

// Piezas que comparten Tareas, Kanban, Proyectos, Calendario y Time tracker.

extension Prioridad {
    var color: Color {
        switch self {
        case .urgente: Tono.rojo
        case .alta: Tono.naranja
        case .media: Tono.azulTexto
        case .baja, .ninguna: Tono.texto3
        }
    }
}

extension SaludProyecto {
    var tono: TonoChip {
        switch self {
        case .atrasado: .rojo
        case .enRiesgo: .naranja
        case .porAprobar: .azul
        case .terminado, .enTiempo: .verde
        case .sinTareas: .neutro
        }
    }
}

/// Prioridad como tres barras (de un vistazo, sin leer).
struct MarcaPrioridad: View {
    let p: Prioridad
    var body: some View {
        HStack(alignment: .bottom, spacing: 1.5) {
            ForEach(1...3, id: \.self) { i in
                RoundedRectangle(cornerRadius: 1).fill(i <= min(p.rawValue, 3) ? p.color : Tono.pasoVacio)
                    .frame(width: 3, height: CGFloat(3 + i * 3))
            }
        }
        .frame(width: 14, height: 12)
        .opacity(p == .ninguna ? 0.35 : 1)
        .accessibilityLabel(p.nombre)
    }
}

struct CirculoEstado: View {
    let estado: EstadoTarea
    var tam: CGFloat = 20
    var body: some View {
        ZStack {
            Circle().strokeBorder(color.opacity(estado == .porHacer ? 0.7 : 1), lineWidth: 1.6)
            switch estado {
            case .porHacer: EmptyView()
            case .enCurso: Circle().trim(from: 0, to: 0.5).fill(color).rotationEffect(.degrees(-90)).padding(4)
            case .enRevision: Circle().trim(from: 0, to: 0.75).fill(color).rotationEffect(.degrees(-90)).padding(4)
            case .terminada:
                Circle().fill(color)
                Image(systemName: "checkmark").font(.system(size: tam * 0.48, weight: .bold)).foregroundStyle(Tono.sobreAzul)
                    .transition(.scale.combined(with: .opacity))
            }
        }
        .frame(width: tam, height: tam)
        .contentShape(Circle())
    }
    private var color: Color {
        switch estado {
        case .porHacer: Tono.texto3
        case .enCurso: Tono.naranja
        case .enRevision, .terminada: Tono.azul
        }
    }
}

struct Avatar: View {
    @Environment(EstadoApp.self) private var e: EstadoApp?
    let nombre: String
    var tam: CGFloat = 22
    var body: some View {
        if let av = e?.empresa.agentes.first(where: { $0.nombre == nombre })?.avatar {
            CuerpoAvatar(a: av, tam: tam * 1.05).frame(width: tam, height: tam).help(nombre)
        } else { letra }
    }
    private var letra: some View {
        Text(String(nombre.prefix(1)).uppercased()).texto(tam: tam * 0.46, peso: 600)
            .frame(width: tam, height: tam)
            .background(Circle().fill(Tono.degradado((0x6E6D66, 0x3E3E3A))))
            .help(nombre)
    }
}

struct BarraAvance: View {
    let valor: Double
    var color: Color? = nil
    var body: some View {
        GeometryReader { g in
            ZStack(alignment: .leading) {
                Capsule().fill(Tono.pista)
                Capsule().fill(color ?? Tono.azul).frame(width: max(0, min(1, valor)) * g.size.width)
            }
        }
        .frame(height: 5)
        .animation(Movimiento.suave, value: valor)
    }
}

/// Selector de pestañas en píldora (Mías · Todas, columnas del Kanban…).
struct Segmentos<T: Hashable>: View {
    let opciones: [(T, String)]
    @Binding var elegida: T
    @Namespace private var ns
    var body: some View {
        HStack(spacing: 2) {
            ForEach(opciones, id: \.0) { valor, nombre in
                Button { withAnimation(Movimiento.rapido) { elegida = valor } } label: {
                    Text(nombre).texto(.interfaz, elegida == valor ? Tono.sobreAzul : Tono.texto2).lineLimit(1).fixedSize()
                        .padding(.horizontal, 12).frame(height: 30)
                        .background { if elegida == valor { Capsule().fill(Tono.azul).matchedGeometryEffect(id: "s", in: ns) } }
                        .contentShape(Capsule())
                }
                .buttonStyle(Presionable())
                .accessibilityAddTraits(elegida == valor ? .isSelected : [])
            }
        }
        .padding(3).background(Capsule().fill(Color.white.opacity(0.07)))
    }
}

/// Encabezado de página: fecha o resumen, título grande y acciones.
struct CabezaPagina<Acciones: View>: View {
    @Environment(\.esTelefono) private var telefono
    let titulo: String
    let detalle: String
    @ViewBuilder var acciones: Acciones
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(detalle).texto(.interfaz, Tono.texto3).lineLimit(2)
            if telefono {
                Text(titulo).texto(tam: 34, peso: 600)
                acciones.padding(.top, 8)
            } else {
                HStack(alignment: .center, spacing: 12) {
                    Text(titulo).texto(.pantalla).lineLimit(1)
                    Spacer(minLength: 12)
                    acciones
                }
            }
        }
        .padding(.top, telefono ? 8 : 76)
    }
}

/// Campo de una línea para crear tareas sin abrir nada.
struct EscribirTarea: View {
    @Environment(EstadoApp.self) private var e
    var estado: EstadoTarea = .porHacer
    var proyecto: UUID? = nil
    var pista = "Escribe una tarea…  mañana  !alta  #proyecto"
    @State private var texto = ""
    @FocusState private var enfocado: Bool
    var body: some View {
        HStack(spacing: 10) {
            Icono("mas", 12, enfocado ? Tono.azulTexto : Tono.texto3, peso: .bold)
            TextField(pista, text: $texto)
                .textFieldStyle(.plain).texto(.fila)
                .focused($enfocado)
                .onSubmit { if e.agregarTarea(rapida: texto, estado: estado, proyecto: proyecto) { texto = ""; enfocado = true } }
        }
        .padding(.horizontal, 14).frame(height: 42)
        .background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(Color.white.opacity(0.05)))
        .overlay(RoundedRectangle(cornerRadius: 13, style: .continuous).strokeBorder(enfocado ? Tono.azul : Color.white.opacity(0.08)))
    }
}

/// Estado vacío con una sola acción.
struct Vacio: View {
    let titulo: String, detalle: String
    var accion: (String, () -> Void)? = nil
    var body: some View {
        VStack(spacing: 8) {
            Text(titulo).texto(.titulo)
            Text(detalle).texto(.interfaz, Tono.texto3).multilineTextAlignment(.center)
            if let accion { Boton(accion.0, icono: "mas", estilo: .principal, accion: accion.1).padding(.top, 6) }
        }
        .frame(maxWidth: .infinity).padding(.vertical, 36).padding(.horizontal, 20)
    }
}

/// Fila de un menú desplegable dentro de una ficha.
struct CampoMenu<Opciones: View>: View {
    let etiqueta: String, valor: String
    var color: Color = Tono.texto
    @ViewBuilder var opciones: Opciones
    var body: some View {
        HStack {
            Text(etiqueta).texto(.interfaz, Tono.texto3)
            Spacer(minLength: 12)
            Menu { opciones } label: {
                HStack(spacing: 5) {
                    Text(valor).texto(.interfaz, color).lineLimit(1)
                    Icono("chevron-abajo", 10, Tono.texto3, peso: .semibold)
                }
                .contentShape(Rectangle())
            }
            .menuStyle(.button).buttonStyle(.plain).menuIndicator(.hidden).fixedSize()
        }
        .frame(minHeight: 34)
    }
}

struct CampoTexto: View {
    let etiqueta: String
    @Binding var texto: String
    var pista = "Sin definir"
    var body: some View {
        HStack(spacing: 12) {
            Text(etiqueta).texto(.interfaz, Tono.texto3).fixedSize()
            TextField(pista, text: $texto).textFieldStyle(.plain).texto(.interfaz).multilineTextAlignment(.trailing)
        }
        .frame(minHeight: 34)
    }
}

/// Fecha que puede no estar puesta.
struct CampoFecha: View {
    let etiqueta: String
    @Binding var fecha: Date?
    var body: some View {
        HStack {
            Text(etiqueta).texto(.interfaz, Tono.texto3)
            Spacer()
            if let f = fecha {
                DatePicker("", selection: Binding(get: { f }, set: { fecha = $0 }), displayedComponents: .date).labelsHidden()
                Button { fecha = nil } label: { Icono("cerrar", 10, Tono.texto3, peso: .bold).frame(width: 24, height: 24).contentShape(Circle()) }
                    .buttonStyle(.plain).help("Quitar fecha")
            } else {
                Button("Hoy") { fecha = Calendar.current.startOfDay(for: Date()) }.buttonStyle(.plain).texto(.interfaz, Tono.azulTexto)
                Button("Mañana") { fecha = Calendar.current.date(byAdding: .day, value: 1, to: Calendar.current.startOfDay(for: Date())) }
                    .buttonStyle(.plain).texto(.interfaz, Tono.azulTexto).padding(.leading, 8)
            }
        }
        .frame(minHeight: 34)
    }
}

struct BloqueFicha<C: View>: View {
    var titulo: String? = nil
    @ViewBuilder var contenido: C
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            if let titulo { Text(titulo.uppercased()).texto(.seccion, Tono.texto3).padding(.bottom, 4) }
            contenido
        }
        .padding(14).frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color.white.opacity(0.05)))
    }
}

// MARK: - Ficha de una tarea (panel a la derecha en Mac, hoja en iPhone)

struct FichaTarea: View {
    @Environment(EstadoApp.self) private var e
    let id: UUID
    @State private var paso = ""
    @FocusState private var enTitulo: Bool

    private func campo<V>(_ k: WritableKeyPath<Tarea, V>, _ vacio: V) -> Binding<V> {
        Binding(get: { e.tarea(id)?[keyPath: k] ?? vacio }, set: { v in e.cambiar(id) { $0[keyPath: k] = v } })
    }

    var body: some View {
        if let t = e.tarea(id) {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    HStack(alignment: .top, spacing: 12) {
                        Button { e.mover(tarea: id, a: t.hecha ? .porHacer : .terminada) } label: { CirculoEstado(estado: t.estado, tam: 24) }
                            .buttonStyle(Presionable(escala: 0.85)).padding(.top, 2)
                        TextField("¿Qué hay que hacer?", text: campo(\.titulo, ""), axis: .vertical)
                            .textFieldStyle(.plain).texto(.evento).focused($enTitulo)
                        Button { e.cerrarFicha() } label: { Icono("cerrar", 12, Tono.texto2, peso: .bold).frame(width: 30, height: 30).background(Circle().fill(Color.white.opacity(0.08))) }
                            .buttonStyle(Presionable(escala: 0.9)).help("Cerrar")
                    }
                    BloqueFicha {
                        CampoMenu(etiqueta: "Estado", valor: t.estado.nombre) {
                            ForEach(EstadoTarea.allCases) { s in Button(s.nombre) { e.mover(tarea: id, a: s) } }
                        }
                        CampoMenu(etiqueta: "Prioridad", valor: t.prioridad.nombre, color: t.prioridad.color) {
                            ForEach(Prioridad.allCases.reversed()) { p in Button(p.nombre) { e.cambiar(id) { $0.prioridad = p } } }
                        }
                        CampoFecha(etiqueta: "Fecha límite", fecha: campo(\.fecha, nil))
                        CampoMenu(etiqueta: "Proyecto", valor: e.proyecto(t.proyecto)?.titulo ?? "Ninguno") {
                            Button("Ninguno") { e.cambiar(id) { $0.proyecto = nil } }
                            ForEach(e.proyectos) { p in Button(p.titulo) { e.cambiar(id) { $0.proyecto = p.id } } }
                        }
                        CampoMenu(etiqueta: "Responsable", valor: t.responsable.isEmpty ? "Nadie" : t.responsable) {
                            ForEach(e.nombresDelEquipo, id: \.self) { n in Button(n) { e.cambiar(id) { $0.responsable = n } } }
                        }
                    }
                    BloqueFicha(titulo: "Pasos") {
                        ForEach(t.subtareas) { s in
                            HStack(spacing: 10) {
                                Button { e.cambiar(id) { x in if let i = x.subtareas.firstIndex(where: { $0.id == s.id }) { x.subtareas[i].hecha.toggle() } } } label: {
                                    CirculoEstado(estado: s.hecha ? .terminada : .porHacer, tam: 18)
                                }.buttonStyle(Presionable(escala: 0.85))
                                Text(s.titulo).texto(.interfaz, s.hecha ? Tono.texto3 : Tono.texto).strikethrough(s.hecha)
                                Spacer()
                                Button { e.cambiar(id) { $0.subtareas.removeAll { $0.id == s.id } } } label: { Icono("cerrar", 9, Tono.texto3, peso: .bold).frame(width: 24, height: 24).contentShape(Circle()) }
                                    .buttonStyle(.plain).help("Quitar paso")
                            }
                            .frame(minHeight: 30)
                        }
                        TextField("Agregar un paso", text: $paso).textFieldStyle(.plain).texto(.interfaz).frame(minHeight: 30)
                            .onSubmit {
                                let x = paso.trimmingCharacters(in: .whitespaces)
                                if !x.isEmpty { e.cambiar(id) { $0.subtareas.append(Subtarea(x)) }; paso = "" }
                            }
                    }
                    BloqueFicha(titulo: "Control") {
                        CampoTexto(etiqueta: "KPI", texto: campo(\.kpi, ""))
                        CampoTexto(etiqueta: "Terminado cuando", texto: campo(\.terminadoCuando, ""))
                        CampoTexto(etiqueta: "Escala a", texto: campo(\.escalaA, ""))
                        if !t.faltantes.isEmpty && !t.hecha {
                            Text("Falta: \(t.faltantes.joined(separator: ", ")).").texto(.detalle, Tono.naranja).padding(.top, 4)
                        }
                    }
                    BloqueFicha(titulo: "Notas") {
                        TextField("Lo que haya que recordar", text: campo(\.notas, ""), axis: .vertical)
                            .textFieldStyle(.plain).texto(.interfaz).lineLimit(3...10)
                    }
                    HStack(spacing: 8) {
                        Boton(e.tiempo.corriendo && e.tiempo.actual?.tarea == t.titulo ? "Midiendo" : "Medir tiempo", icono: "reloj", estilo: .secundario) { e.medir(t.titulo) }
                        if t.estado != .enRevision && !t.hecha {
                            Boton("Pedir revisión", icono: "check", estilo: .principal) { e.mover(tarea: id, a: .enRevision) }
                        }
                        Spacer()
                        Button("Borrar") { e.borrar(tarea: id) }.buttonStyle(.plain).texto(.interfaz, Tono.rojo)
                    }
                    .padding(.top, 4)
                }
                .padding(18)
            }
            .scrollDismissesKeyboard(.interactively)
            .onAppear { if t.titulo.isEmpty { enTitulo = true } }
        }
    }
}

// MARK: - Ficha de un evento

struct FichaEvento: View {
    @Environment(EstadoApp.self) private var e
    let id: UUID
    @FocusState private var enTitulo: Bool

    private func campo<V>(_ k: WritableKeyPath<Evento, V>, _ vacio: V) -> Binding<V> {
        Binding(get: { e.eventos.first { $0.id == id }?[keyPath: k] ?? vacio }, set: { v in e.cambiar(evento: id) { $0[keyPath: k] = v } })
    }

    var body: some View {
        if let ev = e.eventos.first(where: { $0.id == id }) {
            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    HStack(spacing: 12) {
                        TextField("Título del evento", text: campo(\.titulo, "")).textFieldStyle(.plain).texto(.evento).focused($enTitulo)
                        Button { e.cerrarFicha() } label: { Icono("cerrar", 12, Tono.texto2, peso: .bold).frame(width: 30, height: 30).background(Circle().fill(Color.white.opacity(0.08))) }
                            .buttonStyle(Presionable(escala: 0.9)).help("Cerrar")
                    }
                    BloqueFicha {
                        HStack {
                            Text("Empieza").texto(.interfaz, Tono.texto3); Spacer()
                            DatePicker("", selection: Binding(get: { ev.inicio }, set: { v in
                                e.cambiar(evento: id) { let d = $0.fin.timeIntervalSince($0.inicio); $0.inicio = v; $0.fin = v.addingTimeInterval(d) }
                            })).labelsHidden()
                        }.frame(minHeight: 34)
                        HStack {
                            Text("Termina").texto(.interfaz, Tono.texto3); Spacer()
                            DatePicker("", selection: campo(\.fin, Date()), displayedComponents: [.date, .hourAndMinute]).labelsHidden()
                        }.frame(minHeight: 34)
                        CampoTexto(etiqueta: "Lugar", texto: campo(\.lugar, ""))
                        CampoTexto(etiqueta: "Enlace", texto: campo(\.enlace, ""), pista: "Pega el enlace de la llamada")
                        CampoMenu(etiqueta: "Proyecto", valor: e.proyecto(ev.proyecto)?.titulo ?? "Ninguno") {
                            Button("Ninguno") { e.cambiar(evento: id) { $0.proyecto = nil } }
                            ForEach(e.proyectos) { p in Button(p.titulo) { e.cambiar(evento: id) { $0.proyecto = p.id } } }
                        }
                    }
                    HStack(spacing: 8) {
                        if let u = URL(string: ev.enlace), u.scheme == "https" {
                            Link(destination: u) { Text("Unirse").texto(.interfaz, Tono.sobreAzul).padding(.horizontal, 16).frame(height: 34).background(Capsule().fill(Tono.azul)) }
                        }
                        Boton("Medir tiempo", icono: "reloj", estilo: .secundario) { e.medir(ev.titulo) }
                        Spacer()
                        Button("Borrar") { e.borrar(evento: id) }.buttonStyle(.plain).texto(.interfaz, Tono.rojo)
                    }
                }
                .padding(18)
            }
            .scrollDismissesKeyboard(.interactively)
            .onAppear { if ev.titulo.isEmpty { enTitulo = true } }
        }
    }
}
