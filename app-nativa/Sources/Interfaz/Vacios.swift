import SwiftUI
import Nucleo
import Diseno

/// Widgets de la cuenta real cuando aún no hay datos: dicen qué falta y ofrecen cómo empezar.
struct WidgetVacio: View {
    var titulo: String, app: AppID, mensaje: String, detalle: String, boton: String
    var accion: () -> Void
    var body: some View {
        TarjetaWidget(luz: LuzTarjeta(x: -70, y: -110, w: 300, h: 240, a: 0.18)) {
            VStack(alignment: .leading, spacing: 0) {
                EncabezadoWidget(titulo, colores: app.colores, simbolo: app.simbolo)
                Spacer(minLength: 8)
                Text(mensaje).texto(.titulo).lineLimit(2)
                Text(detalle).texto(.detalle, Tono.texto2).lineLimit(3).fixedSize(horizontal: false, vertical: true).padding(.top, 4)
                Spacer(minLength: 8)
                Boton(boton, icono: "mas") { accion() }.fixedSize()
            }
            .padding(16)
        }
    }
}

struct VistaWidgetReal: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    @Environment(EstadoChat.self) private var c
    let w: WidgetColocado

    var body: some View {
        contenido.task(id: c.config.proyectos.map(\.ruta)) { await e.leerDocumentos() }
    }

    @ViewBuilder private var contenido: some View {
        switch w.clase {
        case .hoy where e.datos.tareas.isEmpty:
            vacio("Hoy", .tareas, "Tu día está en blanco", "Crea una tarea y aquí verás tu avance.", "Crear tarea") { e.nuevaTarea() }
        case .hoy: WidgetHoy(tamano: telefono ? .mediano : w.tamano)
        case .tareas where e.datos.tareas.isEmpty:
            vacio("Tareas", .tareas, "Sin tareas", "Lo que anotes se guarda en tu cuenta.", "Crear tarea") { e.nuevaTarea() }
        case .tareas: WidgetTareas()
        case .lineaDelDia:
            vacio("Calendario", .planificador, "Nada agendado", "Empieza anotando lo que harás hoy.", "Crear tarea") { e.nuevaTarea() }
        case .ventas:
            vacio("Ventas", .ventas, "Aún no hay ventas", "Conecta un modelo y pídele que te ayude a registrarlas.", telefono ? "Abrir Chat" : "Conectar un modelo") { if telefono { e.cambiar(workspace: .chat) } else { e.irAjustes("modelos") } }
        case .proyectos where c.config.proyectos.isEmpty:
            vacio("Proyectos", .proyectos, "Sin proyectos", "Un proyecto es una carpeta de tu Mac.", telefono ? "Abrir Proyectos" : "Agregar carpeta") { if telefono { e.ir(a: .proyectos) } else { c.elegirCarpeta() } }
        case .proyectos:
            lista("Proyectos", .proyectos, c.config.proyectos.prefix(3).map { ($0.nombre, $0.ruta) }, "Agregar carpeta") { c.elegirCarpeta() }
        case .archivos where e.documentos.isEmpty:
            vacio("Archivos", .archivos, c.proyecto == nil ? "Sin archivos" : "Sin documentos", c.proyecto == nil ? "Agrega una carpeta de proyecto: aquí verás sus documentos." : "Aquí aparecen los .md y .txt de tus carpetas de proyecto.", telefono ? "Abrir Biblioteca" : "Agregar carpeta") { if telefono { e.ir(a: .biblioteca) } else { c.elegirCarpeta() } }
        case .archivos:
            WidgetArchivos(documentos: e.documentos)
        case .mensajes:
            vacio("Mensajes", .mensajes, "Sin mensajes", "Las conversaciones del equipo aparecerán aquí.", "Abrir Mensajes") { e.ir(a: .mensajes) }
        case .agentes:
            vacio("Agentes", .agentes, "Ningún agente trabajando", "Conecta un modelo para ponerlos a trabajar.", "Conectar un modelo") { e.irAjustes("modelos") }
        case .biblioteca:
            vacio("Biblioteca", .biblioteca, "Biblioteca vacía", "Tus documentos saldrán de tus carpetas.", "Agregar carpeta") { c.elegirCarpeta() }
        default:
            let t = CatalogoWidgets.tipo(w.clase)
            vacio(t.nombre, t.app, "Aún sin datos", t.descripcion, "Conectar un modelo") { e.irAjustes("modelos") }
        }
    }

    private func vacio(_ t: String, _ a: AppID, _ m: String, _ d: String, _ b: String, _ f: @escaping () -> Void) -> WidgetVacio {
        WidgetVacio(titulo: t, app: a, mensaje: m, detalle: d, boton: b, accion: f)
    }

    private func lista(_ titulo: String, _ app: AppID, _ filas: [(String, String)], _ boton: String, _ accion: @escaping () -> Void) -> some View {
        TarjetaWidget {
            VStack(alignment: .leading, spacing: 8) {
                EncabezadoWidget(titulo, colores: app.colores, simbolo: app.simbolo)
                ForEach(Array(filas.enumerated()), id: \.offset) { _, f in
                    HStack { Text(f.0).texto(.interfazFuerte).lineLimit(1); Spacer(); Text(f.1).texto(.pequeno, Tono.texto3).lineLimit(1).truncationMode(.head).frame(maxWidth: 160, alignment: .trailing) }
                        .padding(.horizontal, 10).frame(height: 30).background(RoundedRectangle(cornerRadius: Radio.filaTarjeta, style: .continuous).fill(Tono.hundido))
                }
                if filas.isEmpty { Text("La carpeta está vacía.").texto(.detalle, Tono.texto3) }
                Spacer(minLength: 0)
                Boton(boton, icono: "mas") { accion() }.fixedSize()
            }
            .padding(14)
        }
    }

    static func recientes(_ carpeta: String) -> [String] {
        let claves: [URLResourceKey] = [.contentModificationDateKey, .isRegularFileKey]
        let urls = (try? FileManager.default.contentsOfDirectory(at: URL(fileURLWithPath: carpeta), includingPropertiesForKeys: claves, options: .skipsHiddenFiles)) ?? []
        return urls.compactMap { u -> (String, Date)? in
            guard let v = try? u.resourceValues(forKeys: Set(claves)), v.isRegularFile == true else { return nil }
            return (u.lastPathComponent, v.contentModificationDate ?? .distantPast)
        }
        .sorted { $0.1 > $1.1 }.prefix(3).map(\.0)
    }
}

/// Mis tareas en la cuenta real: todo lo que se ha creado.
struct PaginaTareas: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack { Text("Tareas").texto(.pantalla); Spacer(); Boton("Crear tarea", icono: "mas", estilo: .principal) { e.nuevaTarea() }.fixedSize() }
                .padding(.top, telefono ? 8 : 98)
            TarjetaWidget {
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(e.datos.tareas) { t in FilaTarea(t: t).frame(height: 41) }
                    if e.datos.tareas.isEmpty { Text("Aún no tienes tareas. Crea la primera y quedará guardada.").texto(.fila, Tono.texto2).frame(height: 41) }
                }
                .padding(16)
            }
            .fixedSize(horizontal: false, vertical: true).frame(maxWidth: 720)
        }
    }
}

/// Insignia que recuerda que se están viendo datos de ejemplo.
struct InsigniaPrueba: View {
    var body: some View {
        Text("Prueba").texto(.pequenoFuerte, Tono.naranja).fixedSize()
            .padding(.horizontal, 8).frame(height: 20)
            .background(Capsule().fill(Tono.naranja.opacity(0.14)))
            .overlay(Capsule().strokeBorder(Tono.naranja.opacity(0.35)))
            .help("Cuenta de prueba: todo lo que ves son datos de ejemplo.")
            .accessibilityLabel("Cuenta de prueba")
    }
}
