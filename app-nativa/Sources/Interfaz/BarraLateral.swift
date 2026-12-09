import SwiftUI
import Nucleo
import Diseno

/// Barra lateral v3 (441:17964): logo, selector de workspace, secciones plegables, Ajustes y cuenta.
struct BarraLateral: View {
    @Environment(EstadoApp.self) private var e

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            encabezado
            SelectorWorkspace()
            Color.clear.frame(height: 10)
            ScrollView(.vertical) {
                VStack(alignment: .leading, spacing: 0) {
                    if e.workspace == .lab { secciones } else { conversaciones }
                }
            }
            .scrollIndicators(.never)
            .scrollBounceBehavior(.basedOnSize)
            FilaBarra(icono: "ajustes", etiqueta: "Ajustes", activa: e.pagina == .ajustes && e.workspace == .lab) { e.ir(a: .ajustes) }
            BotonCuenta()
        }
        .padding(13)
        .frame(width: 248)
        .frame(maxHeight: .infinity)
        .vidrio(RoundedRectangle(cornerRadius: Radio.barra, style: .continuous), .barra)
    }

    private var encabezado: some View {
        HStack {
            Marca().opacity(e.controlesVentana ? 0 : 1).animation(Movimiento.rapido, value: e.controlesVentana)
            if e.cuenta == .prueba { InsigniaPrueba().padding(.leading, 6) }
            Spacer()
            AtrasAdelante()
            Button { withAnimation(Movimiento.suave) { e.barraVisible.toggle() } } label: { Icono("barra-lateral", 20, Tono.texto2) }
                .buttonStyle(Presionable()).help("Ocultar la barra lateral (⌃⌘S)")
        }
        .padding(.leading, 8).padding(.trailing, 6).frame(height: 44)
    }

    @ViewBuilder private var secciones: some View {
        let lista = e.secciones
        ForEach(Array(lista.enumerated()), id: \.element.id) { i, s in
            if let titulo = s.titulo {
                if i > 0 { Color.clear.frame(height: 8) }
                SeccionPlegable(titulo, abierta: e.abierta(s))
                if e.abierta(s).wrappedValue {
                    filas(s.paginas).transition(.opacity.combined(with: .move(edge: .top)))
                }
            } else {
                Color.clear.frame(height: 18)
                filas(s.paginas)
            }
        }
    }

    private func filas(_ ps: [Pagina]) -> some View {
        VStack(spacing: 0) {
            ForEach(ps.filter { Reglas.puedeVer($0, e.persona) }) { p in
                FilaBarra(icono: p.icono, etiqueta: p.titulo, contador: e.contador(p), activa: e.pagina == p && e.workspace == .lab) { e.ir(a: p) }
            }
        }
        .clipped()
    }

    /// Variante Chat (R3, 441:17771): nuevo chat, buscar, proyectos (carpetas) y chats recientes del proyecto.
    private var conversaciones: some View {
        ConversacionesBarra()
    }
}

/// Atrás y adelante entre las páginas visitadas (⌘[ y ⌘]). Van en la barra, donde no tapan nada.
struct AtrasAdelante: View {
    @Environment(EstadoApp.self) private var e
    var body: some View {
        HStack(spacing: 2) {
            flecha("chevron.left", "Atrás (⌘[)", e.historial.puedeAtras) { e.atras() }
            flecha("chevron.right", "Adelante (⌘])", e.historial.puedeAdelante) { e.adelante() }
        }
    }

    private func flecha(_ simbolo: String, _ ayuda: String, _ activa: Bool, _ accion: @escaping () -> Void) -> some View {
        Button(action: accion) {
            Image(systemName: simbolo).font(.system(size: 13, weight: .semibold)).foregroundStyle(activa ? Tono.texto2 : Tono.texto3.opacity(0.45))
                .frame(width: 24, height: 28).contentShape(Rectangle())
        }
        .buttonStyle(Presionable()).disabled(!activa).help(ayuda).accessibilityLabel(ayuda)
    }
}

struct ConversacionesBarra: View {
    @Environment(EstadoChat.self) private var c
    @State private var buscando = false
    @State private var fijadosAbierto = true
    @State private var recientesAbierto = true
    @State private var renombrando: String?
    @State private var nombre = ""
    @State private var todos = false
    @FocusState private var enNombre: Bool

    private var filtradas: [EstadoChat.Resumen] {
        c.filtro.isEmpty ? c.sesiones : c.sesiones.filter { $0.titulo.localizedCaseInsensitiveContains(c.filtro) }
    }

    var body: some View {
        @Bindable var c = c
        let fijadas = filtradas.filter(\.fijada)
        let resto = filtradas.filter { !$0.fijada }
        VStack(alignment: .leading, spacing: 0) {
            FilaBarra(icono: "mas", etiqueta: "Nuevo chat", contador: "⌘N", activa: false) { c.nuevoChat() }
            if buscando {
                HStack(spacing: 10) {
                    Image(systemName: "magnifyingglass").font(.system(size: 13, weight: .medium)).foregroundStyle(Tono.texto2).frame(width: 20)
                    TextField("Buscar en mis chats", text: $c.filtro).textFieldStyle(.plain).texto(.fila).alSalir { c.filtro = ""; buscando = false }
                }
                .padding(.horizontal, 8).frame(height: 28)
            } else {
                FilaBarra(icono: "buscar", etiqueta: "Buscar en mis chats", contador: "⌘K", activa: false) { buscando = true }
            }
            Color.clear.frame(height: 10)
            FilaBarra(icono: "proyectos", etiqueta: "Proyectos", activa: c.pagina == "proyectos" || c.pagina == "proyecto") { c.ver("proyectos") }
            FilaBarra(icono: "biblioteca", etiqueta: "Biblioteca", activa: c.pagina == "biblioteca") { c.ver("biblioteca") }
            FilaBarra(icono: "programadas", etiqueta: "Programadas", activa: c.pagina == "programadas") { c.ver("programadas") }
            FilaBarra(icono: "artefactos", etiqueta: "Artefactos", activa: c.pagina == "artefactos") { c.ver("artefactos") }
            FilaBarra(icono: "programadas", etiqueta: "Conexiones", activa: c.pagina == "conexiones") { c.ver("conexiones") }
            if !fijadas.isEmpty {
                Color.clear.frame(height: 14)
                SeccionPlegable("Fijados", abierta: $fijadosAbierto)
                if fijadosAbierto { ForEach(fijadas) { fila($0) } }
            }
            Color.clear.frame(height: 14)
            SeccionPlegable(c.filtro.isEmpty ? "Recientes" : "Resultados", abierta: $recientesAbierto)
            if recientesAbierto {
                ForEach(Array(resto.prefix(todos || !c.filtro.isEmpty ? resto.count : 14))) { fila($0) }
                if !todos && c.filtro.isEmpty && resto.count > 14 {
                    FilaBarra(icono: "mas-opciones", etiqueta: "Ver todos", contador: "\(resto.count)") { todos = true }.opacity(0.75)
                }
                if resto.isEmpty { Text("Tus conversaciones aparecen aquí.").texto(.detalle, Tono.texto3).padding(.horizontal, 8).padding(.top, 6) }
            }
            Text("Solo ves tus chats. Los de otras personas no aparecen aquí.").texto(.pequeno, Tono.texto3).fixedSize(horizontal: false, vertical: true).padding(.top, 24)
            if let error = c.motor.error { Text(error).texto(.pequeno, Tono.rojo).fixedSize(horizontal: false, vertical: true).padding(.top, 8) }
        }
    }

    @ViewBuilder private func fila(_ s: EstadoChat.Resumen) -> some View {
        if renombrando == s.id {
            TextField("Nombre del chat", text: $nombre)
                .textFieldStyle(.plain).texto(.fila).focused($enNombre)
                .padding(.horizontal, 8).frame(height: 28)
                .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(Color.white.opacity(0.08)))
                .onSubmit { c.renombrar(s.id, titulo: nombre); renombrando = nil }
                .alSalir { renombrando = nil }
                .onAppear { enNombre = true }
        } else {
            FilaBarra(icono: s.fijada ? "fijado" : "chat", etiqueta: s.titulo, contador: Self.fecha(s.actualizada), activa: c.pagina == "chat" && s.id == c.sesionActual) { c.abrir(s.id) }
                .contextMenu {
                    Button(s.fijada ? "Quitar de fijados" : "Fijar") { c.fijar(s.id, !s.fijada) }
                    Button("Renombrar") { nombre = s.titulo; renombrando = s.id }
                    Divider()
                    Button("Borrar conversación", role: .destructive) { c.borrar(s.id) }
                }
        }
    }

    static func fecha(_ d: Date) -> String {
        let cal = Calendar.current
        if cal.isDateInToday(d) { return "" }
        if cal.isDateInYesterday(d) { return "ayer" }
        let dias = cal.dateComponents([.day], from: d, to: .now).day ?? 0
        let f = DateFormatter(); f.locale = Locale(identifier: "es_MX")
        f.dateFormat = dias < 7 ? "EEE" : "d MMM"
        return f.string(from: d).replacingOccurrences(of: ".", with: "")
    }
}

/// Selector de workspace bajo el logo (441:17186) con su menú (441:17965).
struct SelectorWorkspace: View {
    @Environment(EstadoApp.self) private var e
    var body: some View {
        Button { withAnimation(Movimiento.menu) { e.menu = e.menu == .workspace ? nil : .workspace } } label: {
            HStack(spacing: 10) {
                Iniciales(e.workspace.iniciales)
                VStack(alignment: .leading, spacing: 1) {
                    Text(e.workspace.nombre).texto(.interfazFuerte)
                    Text("Inherent labs").texto(.pequeno, Tono.texto3)
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.up.chevron.down").font(.system(size: 11, weight: .semibold)).foregroundStyle(Tono.texto2)
            }
            .padding(.leading, 8).padding(.trailing, 10).frame(height: 50)
            .background(RoundedRectangle(cornerRadius: Radio.selector, style: .continuous).fill(Color.white.opacity(e.menu == .workspace ? 0.1 : 0.06)))
            .overlay(RoundedRectangle(cornerRadius: Radio.selector, style: .continuous).strokeBorder(Color.white.opacity(0.1)))
            .contentShape(Rectangle())
        }
        .buttonStyle(Presionable(escala: 0.98))
        .frame(width: 222)
        .accessibilityLabel("Workspace: \(e.workspace.nombre). Cambiar")
    }
}

struct Iniciales: View {
    var texto: String
    init(_ t: String) { texto = t }
    var body: some View {
        Text(texto).texto(tam: 12, peso: 600)
            .frame(width: 32, height: 32)
            .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(Tono.superficie))
            .overlay(RoundedRectangle(cornerRadius: 8, style: .continuous).strokeBorder(Color.white.opacity(0.22)))
    }
}

/// Botón de la cuenta (abajo): abre el menú de workspaces por departamento (R11).
struct BotonCuenta: View {
    @Environment(EstadoApp.self) private var e
    var body: some View {
        let abierto = e.menu == .cuenta
        Button { withAnimation(Movimiento.menu) { e.menu = abierto ? nil : .cuenta } } label: {
            HStack(spacing: 10) {
                Text(e.persona.inicial).texto(tam: 12, peso: 600).frame(width: 30, height: 30).background(Circle().fill(Tono.hover))
                VStack(alignment: .leading, spacing: 1) {
                    Text(e.persona.nombreCompleto).texto(.interfazFuerte).lineLimit(1)
                    Text(subtitulo).texto(.pequeno, Tono.texto3).lineLimit(1)
                }
                Spacer(minLength: 0)
                Icono("chevron-abajo", 16, Tono.texto2).rotationEffect(.degrees(abierto ? 180 : 0))
            }
            .padding(.leading, 8).padding(.trailing, 10).frame(width: 224, height: 52)
            .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.white.opacity(abierto ? 0.08 : 0.05)))
            .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(Tono.azul, lineWidth: abierto ? 2 : 0))
            .contentShape(Rectangle())
        }
        .buttonStyle(Presionable(escala: 0.98))
        .accessibilityLabel("Cuenta de \(e.persona.nombre) y workspaces")
    }
    private var subtitulo: String {
        if e.persona.id == DatosDeEjemplo.demo.id { return "Datos de ejemplo" }
        return e.persona.rol.capa == .management ? "\(e.persona.rol.nombre) · Inherent labs" : "\(e.persona.rol == .operador ? "Operadora" : e.persona.rol.nombre) · \(e.espacio.nombre)"
    }
}
