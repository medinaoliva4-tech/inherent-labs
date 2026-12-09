import SwiftUI
import Nucleo
import Diseno

/// Mensajes (Figma R8). Referencias: Slack (hilos y lista), iMessage (burbujas), Grok y Claude (hablar con un agente
/// que contesta y puede hacer la tarea). Cada mensaje se puede volver tarea; si el hilo es con un agente, la hace él.
struct PaginaMensajes: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    enum Filtro: Hashable { case todos, sinLeer, grupos, agentes, equipo }
    @State private var filtro: Filtro = .todos
    @State private var armandoGrupo = false

    /// A pantalla completa y sin cuadros: la lista y el hilo son la propia página, como un mensajero nativo.
    var body: some View {
        Group {
            if telefono {
                if let id = e.hiloAbierto, e.hilo(id) != nil { Hilo2(id: id).id(id) }
                else { columnaLista }
            } else {
                HStack(spacing: 0) {
                    columnaLista.frame(width: 372)
                    Rectangle().fill(Color.white.opacity(0.07)).frame(width: 1)
                    if let id = e.hiloAbierto, e.hilo(id) != nil { Hilo2(id: id).id(id) }
                    else { Vacio(titulo: "Elige una conversación", detalle: "O escribe a una persona o a un agente.").frame(maxWidth: .infinity, maxHeight: .infinity) }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .sheet(isPresented: $armandoGrupo) { NuevoGrupo(cerrar: { armandoGrupo = false }) }
        .onAppear { if !telefono, e.hiloAbierto == nil, let h = e.empresa.hilos.first { e.abrir(hilo: h.id) } }
    }

    private var columnaLista: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) { Text("Mensajes").texto(.titulo); Text(detalle).texto(.interfaz, Tono.texto3) }
                Spacer(); nuevo
            }
            .padding(.horizontal, 16).padding(.top, 8)
            Segmentos(opciones: [(Filtro.todos, "Todos"), (.sinLeer, "Sin leer \(e.empresa.hilos.filter { $0.noLeidos > 0 }.count)"), (.grupos, "Grupos"), (.agentes, "Agentes"), (.equipo, "Equipo")], elegida: $filtro)
                .padding(.horizontal, 12)
            ScrollView { lista.padding(.horizontal, 6).padding(.bottom, 12) }
        }
    }

    private var detalle: String {
        let n = e.empresa.hilos.reduce(0) { $0 + $1.noLeidos }
        return n == 0 ? "Todo al día" : "\(n) \(n == 1 ? "mensaje sin leer" : "mensajes sin leer")"
    }

    private var nuevo: some View {
        Menu {
            ForEach(e.personasDePrueba.filter { $0.id != e.persona.id }, id: \.id) { p in Button(p.nombre) { e.abrir(hilo: e.hilo(con: p.nombre)) } }
            if !e.empresa.agentes.isEmpty { Divider() }
            ForEach(e.empresa.agentes) { a in Button("\(a.nombre) · agente") { e.abrir(hilo: e.hilo(con: a.nombre, agente: a.id)) } }
            Divider()
            Button("Nuevo grupo…") { armandoGrupo = true }
            Menu("Chat con cliente") { ForEach(e.empresa.clientes) { c in Button(c.nombre) { e.chat(con: c) } } }
        } label: { Boton("Nuevo mensaje", icono: "mas", estilo: .principal) {} .allowsHitTesting(false) }
        .menuStyle(.button).buttonStyle(.plain).menuIndicator(.hidden).fixedSize()
    }

    private var lista: some View {
        let orden = e.empresa.hilos.filter { h in
            switch filtro { case .todos: true; case .sinLeer: h.noLeidos > 0; case .grupos: h.esGrupo; case .agentes: h.agente != nil; case .equipo: h.agente == nil && !h.esGrupo }
        }.sorted { ($0.fijado ? 1 : 0, $0.ultimo?.fecha ?? .distantPast) > ($1.fijado ? 1 : 0, $1.ultimo?.fecha ?? .distantPast) }
        return VStack(spacing: 2) {
            if orden.isEmpty { Vacio(titulo: "Sin conversaciones", detalle: "Escribe a alguien del equipo o a un agente.") }
            ForEach(orden) { h in fila(h) }
        }
    }

    private func fila(_ h: Hilo) -> some View {
        let activo = e.hiloAbierto == h.id && !telefono
        return Button { withAnimation(Movimiento.rapido) { e.abrir(hilo: h.id) } } label: {
            HStack(spacing: 12) {
                ZStack(alignment: .bottomTrailing) {
                    if h.esGrupo { AvatarGrupo(nombres: e.integrantes(de: h), tam: 40, cliente: h.tipo == .cliente) } else { Avatar(nombre: h.nombre, tam: 40) }
                    if h.agente != nil { Icono("destello", 9, Tono.sobreAzul).frame(width: 16, height: 16).background(Circle().fill(Tono.azul)).offset(x: 3, y: 3) }
                }
                VStack(alignment: .leading, spacing: 2) {
                    HStack { Text(h.nombre).texto(.filaFuerte).lineLimit(1); Spacer(); if let f = h.ultimo?.fecha { Text(Self.hora(f)).texto(.pequeno, Tono.texto3) } }
                    HStack {
                        Text(h.ultimo.map { resumen($0, grupo: h.esGrupo) } ?? "Sin mensajes").texto(.interfaz, h.noLeidos > 0 ? Tono.texto : Tono.texto3).lineLimit(1)
                        Spacer(minLength: 4)
                        if h.noLeidos > 0 { Text("\(h.noLeidos)").texto(.pequenoFuerte, Tono.sobreAzul).frame(minWidth: 18, minHeight: 18).background(Circle().fill(Tono.azul)) }
                    }
                }
            }
            .padding(.horizontal, 10).padding(.vertical, 9)
            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(activo ? Color.white.opacity(0.09) : .clear))
            .contentShape(Rectangle())
        }
        .buttonStyle(Presionable(escala: 0.98))
    }

    private func resumen(_ m: MensajeHilo, grupo: Bool) -> String {
        let quien = m.autor == e.persona.nombre ? "Tú: " : (grupo ? "\(m.autor): " : "")
        if m.esLlamada == true { return "\(quien)📞 \(m.texto.components(separatedBy: "\n").first ?? "Llamada")" }
        if m.vozSegundos != nil { return "\(quien)🎙 Nota de voz \(Int(m.vozSegundos ?? 0)) s" }
        return quien + m.texto
    }

    static func hora(_ f: Date) -> String {
        let d = DateFormatter(); d.locale = Locale(identifier: "es_MX")
        if Calendar.current.isDateInToday(f) { d.dateFormat = "H:mm" } else if Calendar.current.isDateInYesterday(f) { return "Ayer" } else { d.dateFormat = "d MMM" }
        return d.string(from: f)
    }
}

private struct Hilo2: View {
    @Environment(EstadoApp.self) private var e
    @Environment(EstadoChat.self) private var c
    @Environment(\.esTelefono) private var telefono
    let id: UUID
    @State private var texto = ""
    @State private var proveedor: String?
    @State private var nota: String?
    @State private var pensando = false
    @State private var notas = Notas.shared
    @State private var avisoMic: String?
    @FocusState private var foco: Bool

    var body: some View {
        let h = e.hilo(id)
        let agente = e.agente(h?.agente)
        Group {
            VStack(spacing: 0) {
                cabeza(h, agente)
                Divider().overlay(Color.white.opacity(0.07))
                if let l = e.llamada, l.hilo == id { TarjetaLlamada(l: l).transition(.opacity.combined(with: .offset(y: -6))) }
                if pensando || nota != nil {
                    HStack(alignment: .top, spacing: 10) {
                        Icono("destello", 13, Tono.azulTexto).padding(.top, 2)
                        if pensando { PensandoTexto() } else { Text(nota ?? "").texto(.interfaz, Tono.texto2).textSelection(.enabled) }
                        Spacer(minLength: 0)
                        if !pensando { Button { withAnimation(Movimiento.rapido) { nota = nil } } label: { Icono("cerrar", 9, Tono.texto3).frame(width: 22, height: 22) }.buttonStyle(.plain) }
                    }
                    .padding(12).background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Tono.azulSuave.opacity(0.6))).padding(.horizontal, 12).padding(.top, 10)
                    .transition(.opacity.combined(with: .offset(y: -6)))
                }
                ScrollViewReader { sv in
                    ScrollView {
                        VStack(alignment: .leading, spacing: 8) {
                            ForEach(h?.mensajes ?? []) { m in burbuja(m) .id(m.id) }
                            if let a = agente, e.agenteEjecutando.contains(a.id) { PensandoTexto().padding(.leading, 4).id("pensando") }
                        }
                        .padding(16)
                    }
                    .frame(maxHeight: .infinity)
                    .onChange(of: h?.mensajes.count) { withAnimation(Movimiento.suave) { sv.scrollTo(h?.mensajes.last?.id, anchor: .bottom) } }
                    .onAppear { sv.scrollTo(h?.mensajes.last?.id, anchor: .bottom) }
                }
                if agente != nil && proveedor == nil {
                    HStack { Text("Sin modelo conectado: el agente no puede responder.").texto(.interfaz, Tono.naranja); Spacer(); Boton("Conectar", estilo: .secundario) { e.irAjustes("modelos") } }
                        .padding(.horizontal, 16).padding(.bottom, 8)
                }
                compositor(h, agente)
            }
        }
        .frame(maxWidth: .infinity)
        .task { proveedor = await c.proveedorListo() }
    }

    private func cabeza(_ h: Hilo?, _ a: AgenteIA?) -> some View {
        HStack(spacing: 12) {
            if telefono { Button { e.hiloAbierto = nil } label: { Icono("chevron-izq", 14, Tono.texto2).frame(width: 32, height: 32) }.buttonStyle(.plain) }
            if let h, h.esGrupo { AvatarGrupo(nombres: e.integrantes(de: h), tam: 36, cliente: h.tipo == .cliente) } else { Avatar(nombre: h?.nombre ?? "?", tam: 36) }
            VStack(alignment: .leading, spacing: 1) {
                Text(h?.nombre ?? "").texto(.filaFuerte).lineLimit(1)
                Text(h.map { $0.esGrupo ? ($0.tipo == .cliente ? "Cliente · " : "") + e.integrantes(de: $0).joined(separator: ", ") : (a.map { "\($0.rol) · \($0.estado.rawValue)" } ?? "Equipo") } ?? "").texto(.pequeno, Tono.texto3).lineLimit(1)
            }
            Spacer()
            Button { e.llamar(hilo: id) } label: { Image(systemName: "phone.fill").font(.system(size: 12)).foregroundStyle(Tono.texto).frame(width: 32, height: 32).background(Circle().fill(Color.white.opacity(0.08))) }
                .buttonStyle(Presionable(escala: 0.92)).help("Llamar").disabled(e.llamada != nil && e.llamada?.estado != .terminada)
            if telefono { Button { pedirResumen() } label: { Icono("destello", 13, Tono.texto).frame(width: 32, height: 32).background(Circle().fill(Color.white.opacity(0.08))) }.buttonStyle(Presionable(escala: 0.92)).help("Resumir") }
            else { Boton("Resumir", icono: "destello", estilo: .secundario) { pedirResumen() }.fixedSize() }
            if let a, !telefono { Boton("Ver agente", estilo: .secundario) { e.agenteAbierto = a.id; e.ir(a: .agentes) } }
        }
        .padding(14)
    }

    @ViewBuilder private func burbuja(_ m: MensajeHilo) -> some View {
        if m.autor == "Sistema" { Text(m.texto).texto(.pequeno, Tono.texto3).frame(maxWidth: .infinity) }
        else if m.esLlamada == true { tarjetaLlamada(m) }
        else { burbujaNormal(m) }
    }

    private func tarjetaLlamada(_ m: MensajeHilo) -> some View {
        let partes = m.texto.components(separatedBy: "\n")
        return VStack(spacing: 4) {
            HStack(spacing: 6) { Image(systemName: "phone.fill").font(.system(size: 10)).foregroundStyle(Tono.texto3); Text(partes.first ?? "Llamada").texto(.pequenoFuerte, Tono.texto2) }
            ForEach(Array(partes.dropFirst().prefix(6)), id: \.self) { Text($0).texto(.pequeno, Tono.texto3).lineLimit(2) }
        }
        .padding(.horizontal, 14).padding(.vertical, 8).background(Capsule(style: .continuous).fill(Color.white.opacity(0.05))).frame(maxWidth: .infinity)
    }

    private func burbujaNormal(_ m: MensajeHilo) -> some View {
        let yo = m.autor == e.persona.nombre
        let grupo = e.hilo(id)?.esGrupo == true
        return VStack(alignment: yo ? .trailing : .leading, spacing: 3) {
            if grupo && !yo { HStack(spacing: 6) { Avatar(nombre: m.autor, tam: 18); Text(m.autor).texto(.pequenoFuerte, Tono.texto2); if e.empresa.agentes.contains(where: { $0.nombre == m.autor }) { Chip("agente", .azul).fixedSize() } } }
            if m.vozSegundos != nil { BurbujaVoz(m: m, yo: yo) } else { Text(m.texto).texto(.fila, yo ? Tono.sobreAzul : Tono.texto).textSelection(.enabled)
                .padding(.horizontal, 13).padding(.vertical, 9)
                .background(RoundedRectangle(cornerRadius: 17, style: .continuous).fill(yo ? Tono.azul : Color.white.opacity(0.08)))
                .frame(maxWidth: 440, alignment: yo ? .trailing : .leading) }
            HStack(spacing: 8) {
                Text(PaginaMensajes.hora(m.fecha)).texto(.pequeno, Tono.texto3)
                if let t = m.tarea, let tarea = e.tarea(t) { Button { e.tareaAbierta = t } label: { Chip("Tarea · \(tarea.estado.nombre)", .azul) }.buttonStyle(.plain) }
                else { Button("Explicar") { pensando = true; e.explicar(m.texto) { r in withAnimation(Movimiento.suave) { pensando = false; nota = r } } }.buttonStyle(.plain).texto(.pequeno, Tono.azulTexto)
                    Button("Hacer tarea") { e.convertirEnTarea(mensaje: m.id, en: id) }.buttonStyle(.plain).texto(.pequeno, Tono.azulTexto) }
            }
        }
        .frame(maxWidth: .infinity, alignment: yo ? .trailing : .leading)
        .contextMenu {
            Button("Convertir en tarea") { e.convertirEnTarea(mensaje: m.id, en: id) }
            Button("Explicar esto") { pensando = true; e.explicar(m.texto) { r in withAnimation(Movimiento.suave) { pensando = false; nota = r } } }
        }
    }

    private func compositor(_ h: Hilo?, _ a: AgenteIA?) -> some View {
        HStack(spacing: 8) {
            if notas.grabando {
                Circle().fill(Tono.rojo).frame(width: 9, height: 9).opacity(Int(notas.segundos * 2) % 2 == 0 ? 1 : 0.35)
                Text("Grabando · \(String(format: "%d:%02d", Int(notas.segundos) / 60, Int(notas.segundos) % 60))").texto(.fila, Tono.texto2).monospacedDigit()
                Spacer()
                Button("Cancelar") { _ = notas.terminar(cancelar: true) }.buttonStyle(.plain).texto(.interfaz, Tono.texto3)
            } else {
                TextField(h?.esGrupo == true ? "Mensaje · @ para nombrar a un agente" : (a == nil ? "Escribe un mensaje…" : "Pídele algo a \(a!.nombre)…"), text: $texto, axis: .vertical)
                    .textFieldStyle(.plain).texto(.fila).lineLimit(1...4).focused($foco).onSubmit(enviar)
            }
            if texto.isEmpty || notas.grabando {
                Button { alternarGrabacion() } label: {
                    Image(systemName: notas.grabando ? "stop.fill" : "mic.fill").font(.system(size: 13, weight: .bold)).foregroundStyle(notas.grabando ? .white : Tono.texto)
                        .frame(width: 30, height: 30).background(Circle().fill(notas.grabando ? Tono.rojo : Tono.hover))
                }.buttonStyle(Presionable(escala: 0.9)).help(notas.grabando ? "Enviar nota de voz" : "Grabar nota de voz")
            } else {
            Button(action: enviar) {
                Image(systemName: "arrow.up").font(.system(size: 13, weight: .bold)).foregroundStyle(texto.isEmpty ? Color.white : Tono.sobreAzul)
                    .frame(width: 30, height: 30).background(Circle().fill(texto.isEmpty ? Tono.hover : Tono.azul))
            }
            .buttonStyle(Presionable(escala: 0.9)).disabled(texto.isEmpty)
            }
        }
        .padding(.leading, 14).padding(.trailing, 6).padding(.vertical, 6)
        .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Color.black.opacity(0.22)))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(foco ? Tono.azul.opacity(0.8) : Color.white.opacity(0.08)))
        .padding(12)
    }

    private func alternarGrabacion() {
        if notas.grabando {
            if let (archivo, seg) = notas.terminar() { e.enviar(nota: archivo, segundos: seg, a: id) }
        } else { notas.empezar { m in withAnimation(Movimiento.suave) { nota = m } } }
    }

    private func pedirResumen() {
        withAnimation(Movimiento.suave) { pensando = true; nota = nil }
        e.resumir(hilo: id) { r in withAnimation(Movimiento.suave) { pensando = false; nota = r } }
    }

    private func enviar() {
        let t = texto; texto = ""
        e.enviar(mensaje: t, a: id)
    }
}

/// Avatar de grupo: las caras de quienes están, apiladas. Los de cliente llevan un marco distinto.
struct AvatarGrupo: View {
    let nombres: [String]
    var tam: CGFloat = 40
    var cliente = false
    var body: some View {
        let v = Array(nombres.prefix(3))
        ZStack {
            ForEach(Array(v.enumerated()), id: \.offset) { i, n in
                Avatar(nombre: n, tam: tam * 0.62)
                    .overlay(Circle().strokeBorder(Color(white: 0.16), lineWidth: 1.5))
                    .offset(x: (CGFloat(i) - CGFloat(v.count - 1) / 2) * tam * 0.3, y: (i % 2 == 0 ? -1 : 1) * tam * 0.12)
            }
        }
        .frame(width: tam, height: tam)
        .background(RoundedRectangle(cornerRadius: tam * 0.34, style: .continuous).fill(cliente ? Tono.naranja.opacity(0.16) : Color.white.opacity(0.06)))
    }
}

/// Hoja para armar un grupo: nombre, personas y agentes (hasta 6).
private struct NuevoGrupo: View {
    @Environment(EstadoApp.self) private var e
    let cerrar: () -> Void
    @State private var nombre = ""
    @State private var personas: Set<String> = []
    @State private var agentes: Set<UUID> = []

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Nuevo grupo").texto(tam: 24, peso: 600)
            TextField("Nombre del grupo", text: $nombre).textFieldStyle(.plain).texto(.fila)
                .padding(10).background(RoundedRectangle(cornerRadius: 12).fill(Color.black.opacity(0.22)))
            Text("PERSONAS").texto(.seccion, Tono.texto3)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 120), spacing: 8)], alignment: .leading, spacing: 8) {
                ForEach(e.personasDePrueba.filter { $0.id != e.persona.id }, id: \.id) { p in
                    Boton(p.nombre, icono: personas.contains(p.nombre) ? "check" : nil, estilo: personas.contains(p.nombre) ? .principal : .secundario) { if !personas.insert(p.nombre).inserted { personas.remove(p.nombre) } }
                }
            }
            Text("AGENTES").texto(.seccion, Tono.texto3)
            if e.empresa.agentes.isEmpty { Text("Aún no tienes agentes.").texto(.interfaz, Tono.texto3) }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 140), spacing: 8)], alignment: .leading, spacing: 8) {
                ForEach(e.empresa.agentes) { a in
                    Boton(a.nombre, icono: agentes.contains(a.id) ? "check" : nil, estilo: agentes.contains(a.id) ? .principal : .secundario) { if !agentes.insert(a.id).inserted { agentes.remove(a.id) } }
                }
            }
            Text("En el grupo, un agente responde cuando lo nombras con @.").texto(.pequeno, Tono.texto3)
            HStack { Spacer(); Boton("Cancelar", estilo: .secundario) { cerrar() }.fixedSize()
                Boton("Crear grupo", icono: "check", estilo: .principal) { e.nuevoGrupo(nombre: nombre, personas: personas.sorted(), agentes: Array(agentes)); cerrar() }.fixedSize().disabled(personas.isEmpty && agentes.isEmpty) }
        }
        .padding(22).frame(width: 460).background(Color(white: 0.14))
    }
}
