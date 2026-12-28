import SwiftUI
import Nucleo
import Diseno

/// Página de una app. «Abrir» = plantilla que empieza por la LISTA (ver todo, crear, abrir); vacía en la cuenta real.
/// «Editar» = ajustes, apps y workflows conectados, permisos y un chat al lado con el proveedor activo del motor.
struct PaginaApp: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    let app: AppID

    var body: some View {
        let f = CatalogoApps.ficha(app)
        VStack(alignment: .leading, spacing: 0) {
            let cabeza = telefono ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12)) : AnyLayout(HStackLayout(spacing: 16))
            cabeza {
                InsigniaApp(colores: app.colores, simbolo: app.simbolo, tam: 56)
                VStack(alignment: .leading, spacing: 4) {
                    Text(e.ajustes(app).nombreVisible.isEmpty ? f.nombre : e.ajustes(app).nombreVisible).texto(.pantalla).lineLimit(1)
                    Text(f.descripcion).texto(.fila, Tono.texto2).lineLimit(1)
                }
                if !telefono { Spacer() }
                Segmentado(opciones: ["Abrir", "Editar"], elegido: Binding(get: { e.editandoApp ? 1 : 0 }, set: { v in withAnimation(Movimiento.suave) { e.editandoApp = v == 1 } }))
            }
            .padding(.top, telefono ? 8 : 92)

            Group {
                if e.editandoApp { EditorApp(app: app).transition(.opacity) } else { ListaApp(app: app).transition(.opacity) }
            }
            .padding(.top, 26)
        }
    }
}

// MARK: - Abrir: la lista

struct ListaApp: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    let app: AppID
    @State private var buscar = ""
    @FocusState private var enfocado: Bool

    var body: some View {
        let f = CatalogoApps.ficha(app)
        let todos = e.lista(app)
        let lista = buscar.isEmpty ? todos : todos.filter { $0.titulo.localizedCaseInsensitiveContains(buscar) }
        VStack(alignment: .leading, spacing: 14) {
            let fila = telefono ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))
            fila {
                Text("\(f.elementos.plural) · \(todos.count)").texto(tam: 20, peso: 600)
                if !telefono { Spacer() }
                HStack(spacing: 8) {
                    Image(systemName: "magnifyingglass").font(.system(size: 13)).foregroundStyle(Tono.texto3)
                    TextField("Buscar en \(f.elementos.plural.lowercased())", text: $buscar).textFieldStyle(.plain).texto(.fila).focused($enfocado)
                        .alSalir { buscar = ""; enfocado = false }
                }
                .padding(.horizontal, 14).frame(width: telefono ? nil : 260, height: telefono ? 44 : 36)
                .background(Capsule().fill(Color.white.opacity(0.06)))
                .overlay(Capsule().strokeBorder(enfocado ? Tono.azul.opacity(0.8) : Color.white.opacity(0.08)))
                Boton("Crear \(f.elementos.singular)", icono: "mas", estilo: .principal) { e.crearElemento(app) }.fixedSize()
            }
            TarjetaWidget {
                VStack(spacing: 0) {
                    if todos.isEmpty {
                        VStack(spacing: 10) {
                            InsigniaApp(colores: app.colores, simbolo: app.simbolo, tam: 44).opacity(0.85)
                            Text("Aún no hay \(f.elementos.plural.lowercased())").texto(tam: 17, peso: 600)
                            Text("Crea el primero; quedará guardado en tu cuenta y conectado con su proyecto.").texto(.fila, Tono.texto2)
                            Boton("Crear \(f.elementos.singular)", icono: "mas", estilo: .principal) { e.crearElemento(app) }.fixedSize().padding(.top, 6)
                        }
                        .frame(maxWidth: .infinity).padding(.vertical, 48)
                    } else if lista.isEmpty {
                        Text("Nada coincide con «\(buscar)».").texto(.fila, Tono.texto2).frame(maxWidth: .infinity, alignment: .leading).padding(18)
                    } else {
                        ForEach(Array(lista.enumerated()), id: \.element.id) { i, el in
                            if i > 0 { Rectangle().fill(Color.white.opacity(0.06)).frame(height: 1).padding(.horizontal, 16) }
                            FilaElemento(el: el) { withAnimation(Movimiento.menu) { e.elementoAbierto = el } }
                        }
                    }
                }
                .padding(6)
            }
            .fixedSize(horizontal: false, vertical: true)
        }
    }
}

private struct FilaElemento: View {
    let el: ElementoApp, abrir: () -> Void
    @State private var encima = false
    var body: some View {
        Button(action: abrir) {
            HStack(spacing: 14) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(el.titulo).texto(.filaFuerte).lineLimit(1)
                    Text(el.detalle).texto(.detalle, Tono.texto3).lineLimit(1)
                }
                Spacer()
                Chip(el.estado, tonoEstado(el.estado))
                Image(systemName: "chevron.right").font(.system(size: 11, weight: .semibold)).foregroundStyle(Tono.texto3)
            }
            .padding(.horizontal, 14).frame(height: 58)
            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(encima ? Color.white.opacity(0.05) : .clear))
            .contentShape(Rectangle())
        }
        .buttonStyle(Presionable(escala: 0.99))
        .onHover { h in withAnimation(Movimiento.rapido) { encima = h } }
    }
}

func tonoEstado(_ s: String) -> TonoChip {
    let l = s.lowercased()
    if l.contains("aprob") && !l.contains("por") || l.contains("confirm") || l.contains("guardado") { return .verde }
    if l.contains("por ") || l.contains("revis") || l == "hoy" { return .azul }
    return .neutro
}

/// Abrir un elemento: se edita ahí mismo. Esc o clic fuera cierran; Return guarda.
struct HojaElemento: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    let app: AppID
    @State var elemento: ElementoApp
    @State private var confirmarQuitar = false
    @FocusState private var foco: Bool
    init(app: AppID, elemento: ElementoApp) { self.app = app; _elemento = State(initialValue: elemento) }

    var body: some View {
        HojaVidrio {
            VStack(alignment: .leading, spacing: 14) {
                HStack {
                    Text(CatalogoApps.ficha(app).elementos.singular.capitalized).texto(.seccion, Tono.texto3)
                    Spacer()
                    BotonMini("xmark") { e.cerrarArriba() }.keyboardShortcut(.cancelAction)
                }
                TextField("Título", text: $elemento.titulo).textFieldStyle(.plain).texto(tam: 24, peso: 600).focused($foco).onSubmit(guardar)
                Campo("Detalle", texto: $elemento.detalle)
                Campo("Estado", texto: $elemento.estado)
                VStack(alignment: .leading, spacing: 6) {
                    Text("Notas").texto(.pequeno, Tono.texto3)
                    TextEditor(text: $elemento.notas).font(.system(size: 13.5)).scrollContentBackground(.hidden).frame(height: 110)
                        .padding(8).background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.black.opacity(0.2)))
                }
                HStack {
                    // Borrar en dos pasos (idea de delete-button de Rare UI): el primer clic pide confirmación ahí mismo.
                    Button {
                        if confirmarQuitar { e.quitar(elemento: elemento.id, de: app) } else { withAnimation(Movimiento.rapido) { confirmarQuitar = true } }
                    } label: {
                        Label(confirmarQuitar ? "¿Quitar? Clic otra vez" : "Quitar", systemImage: "trash").texto(.interfaz, Tono.rojo)
                            .padding(.horizontal, 14).frame(height: 34).background(Capsule().fill(Tono.rojo.opacity(confirmarQuitar ? 0.18 : 0.08)))
                    }
                    .buttonStyle(Presionable())
                    Spacer()
                    Boton("Cancelar", estilo: .secundario) { e.cerrarArriba() }
                    Boton("Guardar", estilo: .principal, accion: guardar).keyboardShortcut(.defaultAction)
                }
            }
            .padding(telefono ? 18 : 24).frame(width: telefono ? nil : 520)
        }
        .onAppear { foco = true }
    }
    private func guardar() { e.guardar(elemento: elemento, en: app); e.cerrarArriba() }
}

struct Campo: View {
    let etiqueta: String
    @Binding var texto: String
    var ayuda: String = ""
    @FocusState private var foco: Bool
    init(_ e: String, texto: Binding<String>, ayuda: String = "") { etiqueta = e; _texto = texto; self.ayuda = ayuda }
    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(etiqueta).texto(.pequeno, Tono.texto3)
            TextField(ayuda, text: $texto).textFieldStyle(.plain).texto(.fila).focused($foco)
                .padding(.horizontal, 12).frame(height: 34)
                .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Color.black.opacity(0.2)))
                .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).strokeBorder(foco ? Tono.azul.opacity(0.9) : Color.white.opacity(0.07)))
                .animation(Movimiento.rapido, value: foco)
        }
    }
}

// MARK: - Editar: ajustes, conexiones, permisos y chat lateral

struct EditorApp: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    let app: AppID
    @State private var aj = AjustesApp()

    var body: some View {
        let ceo = e.persona.rol == .ceo
        let columnas = telefono ? AnyLayout(VStackLayout(alignment: .leading, spacing: 18)) : AnyLayout(HStackLayout(alignment: .top, spacing: 18))
        columnas {
            VStack(alignment: .leading, spacing: 16) {
                Seccion("Ajustes") {
                    Campo("Nombre visible", texto: $aj.nombreVisible)
                    Interruptor("Avisos de esta app", valor: $aj.avisos)
                    Interruptor("Pedir aprobación antes de publicar o enviar", valor: $aj.aprobacionAntesDePublicar)
                }
                Seccion("Apps conectadas") {
                    let otras = CatalogoApps.productos.filter { $0.id != app }
                    FlujoChips(otras.map { ($0.id.rawValue, $0.nombre, aj.apps.contains($0.id)) }) { id in
                        guard let a = AppID(rawValue: id) else { return }
                        if aj.apps.contains(a) { aj.apps.removeAll { $0 == a } } else { aj.apps.append(a) }
                    }
                }
                Seccion("Workflows conectados") {
                    ForEach(AjustesApp.workflowsDisponibles, id: \.self) { w in
                        Interruptor(w, valor: Binding(get: { aj.workflows.contains(w) }, set: { v in if v { aj.workflows.append(w) } else { aj.workflows.removeAll { $0 == w } } }))
                    }
                }
                Seccion(ceo ? "Permisos · quién la puede usar" : "Permisos (los cambia el CEO)") {
                    ForEach([Rol.headManager, .experto, .advisor, .operador], id: \.self) { r in
                        Interruptor(r.nombre, valor: Binding(get: { aj.roles.contains(r) }, set: { v in if v { aj.roles.append(r) } else { aj.roles.removeAll { $0 == r } } }))
                            .disabled(!ceo)
                    }
                }
                HStack {
                    Spacer()
                    Boton("Descartar", estilo: .secundario) { aj = e.ajustes(app) }
                    Boton("Guardar cambios", estilo: .principal) { e.guardar(ajustes: aj, de: app); e.web.avisar("App actualizada", detalle: CatalogoApps.ficha(app).nombre) }
                }
            }
            .frame(maxWidth: .infinity)
            if telefono { Boton("Abrir el Chat", estilo: .principal) { e.cambiar(workspace: .chat) }.fixedSize() }
            else { ChatLateralApp(app: app, ajustes: aj).frame(width: 360).frame(minHeight: 520) }
        }
        .onAppear { aj = e.ajustes(app) }
        .animation(Movimiento.rapido, value: aj)
    }
}

struct Seccion<C: View>: View {
    let titulo: String
    @ViewBuilder var contenido: C
    init(_ t: String, @ViewBuilder contenido: () -> C) { titulo = t; self.contenido = contenido() }
    var body: some View {
        TarjetaWidget {
            VStack(alignment: .leading, spacing: 12) {
                Text(titulo.uppercased()).texto(.seccion, Tono.texto3)
                contenido
            }
            .padding(18)
        }
        .fixedSize(horizontal: false, vertical: true)
    }
}

struct Interruptor: View {
    let titulo: String
    @Binding var valor: Bool
    init(_ t: String, valor: Binding<Bool>) { titulo = t; _valor = valor }
    var body: some View {
        Toggle(isOn: $valor) { Text(titulo).texto(.fila) }.toggleStyle(.switch).tint(Tono.azul).controlSize(.small)
    }
}

/// Chips que se eligen (envuelven en filas).
struct FlujoChips: View {
    let items: [(String, String, Bool)]
    let alternar: (String) -> Void
    init(_ items: [(String, String, Bool)], alternar: @escaping (String) -> Void) { self.items = items; self.alternar = alternar }
    var body: some View {
        FlujoLayout(espacio: 8) {
            ForEach(items, id: \.0) { id, t, on in
                Button { alternar(id) } label: {
                    HStack(spacing: 6) {
                        if on { Image(systemName: "checkmark").font(.system(size: 10, weight: .bold)) }
                        Text(t).texto(.interfaz, on ? Tono.azulTexto : Tono.texto2)
                    }
                    .foregroundStyle(Tono.azulTexto)
                    .padding(.horizontal, 12).frame(height: 30)
                    .background(Capsule().fill(on ? Tono.azulSuave : Color.white.opacity(0.06)))
                    .contentShape(Capsule())
                }
                .buttonStyle(Presionable(escala: 0.95))
            }
        }
    }
}

struct FlujoLayout: Layout {
    var espacio: CGFloat = 8
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let ancho = proposal.width ?? 600
        var x: CGFloat = 0, y: CGFloat = 0, fila: CGFloat = 0
        for s in subviews { let t = s.sizeThatFits(.unspecified); if x + t.width > ancho, x > 0 { x = 0; y += fila + espacio; fila = 0 }; x += t.width + espacio; fila = max(fila, t.height) }
        return CGSize(width: ancho, height: y + fila)
    }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = b.minX, y = b.minY, fila: CGFloat = 0
        for s in subviews { let t = s.sizeThatFits(.unspecified); if x + t.width > b.maxX, x > b.minX { x = b.minX; y += fila + espacio; fila = 0 }; s.place(at: CGPoint(x: x, y: y), proposal: .unspecified); x += t.width + espacio; fila = max(fila, t.height) }
    }
}

/// «¿Qué quieres cambiar de esta app?» con el proveedor activo del motor. Sin modelo conectado, invita a conectarlo.
struct ChatLateralApp: View {
    @Environment(EstadoApp.self) private var e
    @Environment(EstadoChat.self) private var c
    let app: AppID
    let ajustes: AjustesApp
    @State private var proveedor: String?
    @State private var revisado = false
    @State private var mensajes: [(id: String, yo: Bool, texto: String)] = []
    @State private var texto = ""
    @State private var sesion: String?
    @State private var ocupado = false
    @FocusState private var foco: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                Image(systemName: "sparkle").foregroundStyle(Tono.azulTexto)
                Text("¿Qué quieres cambiar de esta app?").texto(.filaFuerte)
            }
            if let proveedor {
                HStack(spacing: 5) { LogoModelo(nombre: proveedor); Text("Con \(proveedor)").texto(.pequeno, Tono.texto3) }.padding(.top, 3)
            }
            ScrollViewReader { sv in
                ScrollView {
                    VStack(alignment: .leading, spacing: 10) {
                        if mensajes.isEmpty {
                            Text(revisado && proveedor == nil ? "Para pedir cambios necesitas un modelo conectado." : "Pide un cambio en palabras: «agrega un campo de presupuesto», «avisa a Sales cuando se apruebe».")
                                .texto(.fila, Tono.texto2).fixedSize(horizontal: false, vertical: true)
                            if revisado && proveedor == nil {
                                Boton("Conectar un modelo", estilo: .principal) { e.irAjustes("modelos") }.fixedSize()
                            }
                        }
                        ForEach(mensajes, id: \.id) { m in
                            Text(m.texto).texto(.fila, m.yo ? Tono.sobreAzul : Tono.texto).textSelection(.enabled)
                                .padding(.horizontal, 12).padding(.vertical, 8)
                                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(m.yo ? Tono.azul : Color.white.opacity(0.06)))
                                .frame(maxWidth: .infinity, alignment: m.yo ? .trailing : .leading)
                                .id(m.id)
                                .transition(.opacity)
                        }
                        if ocupado { PensandoTexto().id("pensando") }
                    }
                    .padding(.vertical, 14)
                }
                .scrollIndicators(.never)
                .onChange(of: mensajes.count) { withAnimation(Movimiento.suave) { sv.scrollTo(mensajes.last?.id, anchor: .bottom) } }
            }
            HStack(spacing: 8) {
                TextField(proveedor == nil ? "Conecta un modelo para escribir" : "Escribe el cambio…", text: $texto, axis: .vertical)
                    .textFieldStyle(.plain).texto(.fila).lineLimit(1...4).focused($foco).onSubmit(enviar).disabled(proveedor == nil)
                Button(action: enviar) {
                    Image(systemName: "arrow.up").font(.system(size: 13, weight: .bold)).foregroundStyle(texto.isEmpty || ocupado ? Color.white : Tono.sobreAzul)
                        .frame(width: 30, height: 30).background(Circle().fill(texto.isEmpty || ocupado ? Tono.hover : Tono.azul))
                }
                .buttonStyle(Presionable(escala: 0.9)).disabled(texto.isEmpty || ocupado || proveedor == nil)
            }
            .padding(.leading, 14).padding(.trailing, 6).padding(.vertical, 6)
            .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Color.black.opacity(0.22)))
            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(foco ? Tono.azul.opacity(0.8) : Color.white.opacity(0.08)))
        }
        .padding(18)
        .vidrio(RoundedRectangle(cornerRadius: Radio.widget, style: .continuous), .hoja)
        .task { proveedor = await c.proveedorListo(); revisado = true }
        .onDisappear { if let sesion { c.oyentes[sesion] = nil } }
    }

    private func enviar() {
        let t = texto.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty, !ocupado, proveedor != nil else { return }
        texto = ""
        withAnimation(Movimiento.suave) { mensajes.append((UUID().uuidString, true, t)); ocupado = true }
        let f = CatalogoApps.ficha(app)
        let contexto = """
        Estás ayudando a editar la app «\(f.nombre)» de Inherent labs (\(f.descripcion)). Ajustes actuales: avisos \(ajustes.avisos ? "sí" : "no"), \
        aprobación antes de publicar \(ajustes.aprobacionAntesDePublicar ? "sí" : "no"), apps conectadas: \(ajustes.apps.map(\.nombre).joined(separator: ", ")), \
        workflows: \(ajustes.workflows.joined(separator: ", ")). Responde en español, breve, con los cambios concretos que harías en la app. Petición: \(t)
        """
        Task {
            do {
                if sesion == nil { sesion = try await c.sesionLateral { ev in recibir(ev) } }
                _ = try await c.motor.pedir("sesion.enviar", ["id": sesion!, "texto": contexto])
            } catch {
                ocupado = false
                mensajes.append((UUID().uuidString, false, "No pude hablar con el modelo: \(error.localizedDescription)"))
            }
        }
    }

    private func recibir(_ ev: [String: Any]) {
        let tipo = ev["tipo"] as? String ?? ""
        switch tipo {
        case "delta":
            let id = ev["id"] as? String ?? "r", t = ev["texto"] as? String ?? ""
            if let i = mensajes.firstIndex(where: { $0.id == id }) { mensajes[i].texto += t } else { mensajes.append((id, false, t)) }
        case "texto":
            let id = ev["id"] as? String ?? "r", t = ev["texto"] as? String ?? ""
            if let i = mensajes.firstIndex(where: { $0.id == id }) { mensajes[i].texto = t } else { mensajes.append((id, false, t)) }
        case "error":
            mensajes.append((UUID().uuidString, false, ev["texto"] as? String ?? "El modelo no respondió")); ocupado = false
        case "listo", "fin", "cancelado":
            withAnimation(Movimiento.suave) { ocupado = false }
        default: break
        }
    }
}

/// «Pensando…» con brillo que recorre el texto (idea de ai-status de Rare UI, hecho en SwiftUI).
struct PensandoTexto: View {
    @State private var fase = false
    var body: some View {
        Text("Pensando…").texto(.fila, Tono.texto3)
            .overlay {
                LinearGradient(colors: [.clear, .white.opacity(0.7), .clear], startPoint: .leading, endPoint: .trailing)
                    .frame(width: 60).offset(x: fase ? 70 : -70)
                    .mask(Text("Pensando…").texto(.fila))
            }
            .onAppear { if !Movimiento.reducir { withAnimation(.linear(duration: 1.3).repeatForever(autoreverses: false)) { fase = true } } }
    }
}

/// La marca de quien hace el modelo, junto a su nombre.
struct LogoModelo: View {
    let nombre: String
    var body: some View {
        let n = nombre.lowercased()
        let claude = ["claude", "sonnet", "opus", "haiku", "anthropic"].contains { n.contains($0) }
        let openai = ["gpt", "openai", "codex"].contains { n.contains($0) }
        if claude || openai, let i = Plataforma.plantilla(svg: RecursosApp.paquete.url(forResource: claude ? "claude" : "openai", withExtension: "svg", subdirectory: "Recursos/logos")) {
            i.resizable().scaledToFit().frame(width: 13, height: 13).foregroundStyle(claude ? Color(hex: 0xD97757) : Tono.texto).accessibilityHidden(true)
        }
    }
}
