import SwiftUI
import Nucleo
import Diseno

/// Barra superior derecha: música, reloj del time tracker y notificaciones con insignia.
struct BarraSuperior: View {
    @Environment(EstadoApp.self) private var e
    var body: some View {
        HStack(spacing: 8) {
            BotonRedondo("musica") { e.web.avisar("Música", detalle: "La conexión con tu música llega en una fase siguiente.") }
                .help("Música")
            if e.cuenta == .real { RelojPropio() } else { RelojTiempo() }
            ZStack(alignment: .topTrailing) {
                BotonRedondo("campana") { withAnimation(Movimiento.menu) { e.menu = e.menu == .notificaciones ? nil : .notificaciones } }
                    // Idea de notification-bell (Rare UI): la campana se mece cuando llega algo nuevo.
                    .symbolEffect(.wiggle, value: e.datos.notificaciones)
                if e.datos.notificaciones > 0 {
                    InsigniaConteo(e.datos.notificaciones, tam: 17).offset(x: 3, y: -3).allowsHitTesting(false)
                }
            }
            .help("Notificaciones y aprobaciones")
        }
    }
}

/// Reloj del time tracker (435:2631). No es widget: es herramienta (plan 17 §1).
struct RelojTiempo: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    @State private var corriendo = true
    @State private var desde = Date()
    @State private var acumulado: Double = 0

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { ctx in
            let seg = e.tiempoBase + acumulado + (corriendo ? ctx.date.timeIntervalSince(desde) : 0)
            HStack(spacing: 8) {
                Circle().fill(corriendo ? Tono.enCurso : Tono.texto3).frame(width: 8, height: 8)
                Text(reloj(seg)).texto(.reloj).monospacedDigit().contentTransition(.numericText())
                if !telefono { Text(e.datos.tiempoTarea).texto(.interfaz, Tono.texto3) }
                Button {
                    if corriendo { acumulado += Date().timeIntervalSince(desde) } else { desde = Date() }
                    withAnimation(Movimiento.rapido) { corriendo.toggle() }
                } label: {
                    Icono(corriendo ? "pausa" : "play", 14, Tono.texto2, peso: .semibold)
                        .frame(width: 26, height: 26).background(Circle().fill(Color.white.opacity(0.07)))
                }
                .buttonStyle(Presionable(escala: 0.9))
                .help(corriendo ? "Pausar" : "Seguir")
            }
            .padding(.leading, 13).padding(.trailing, 5).frame(height: 36)
            .vidrio(Capsule(), .control)
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Time tracker, \(e.datos.tiempoTarea)")
    }
}

/// El mismo reloj en la cuenta real: empieza en cero y guarda lo que se mide.
struct RelojPropio: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { ctx in
            let t = e.tiempo
            HStack(spacing: 8) {
                Circle().fill(t.corriendo ? Tono.enCurso : Tono.texto3).frame(width: 8, height: 8)
                Text(reloj(t.totalDelDia(ctx.date))).texto(.reloj).monospacedDigit()
                if !telefono { Text(t.actual?.tarea ?? "Sin tarea").texto(.interfaz, Tono.texto3).lineLimit(1).frame(maxWidth: 140).fixedSize() }
                Button { withAnimation(Movimiento.rapido) { e.alternarReloj() } } label: {
                    Icono(t.corriendo ? "pausa" : "play", 14, Tono.texto2, peso: .semibold).frame(width: 26, height: 26).background(Circle().fill(Color.white.opacity(0.07)))
                }
                .buttonStyle(Presionable(escala: 0.9)).help(t.corriendo ? "Pausar" : "Empezar")
            }
            .padding(.leading, 13).padding(.trailing, 5).frame(height: 36)
            .vidrio(Capsule(), .control)
        }
    }
}

/// Barra inferior: «Buscar cualquier cosa», ＋ Crear y dock de apps. Se esconde (✕ o ⌘D) y vuelve con una pestaña;
/// va abajo o a la derecha. El vidrio del dock morfa en la pestaña (mismo `glassEffectID`).
struct BarraInferior: View {
    @Environment(EstadoApp.self) private var e
    @Namespace private var ns
    var body: some View {
        let derecha = e.dock.posicion == .derecha
        Group {
            if derecha { columna } else {
                // En ventanas angostas se omite «Crear» (abre lo mismo que la búsqueda) para no pisar la barra.
                ViewThatFits(in: .horizontal) { fila(crear: true); fila(crear: false) }
            }
        }
        .contextMenu { opciones }
    }

    @ViewBuilder private var opciones: some View {
        Button(e.dock.visible ? "Esconder dock y buscador (⌘D)" : "Mostrar dock y buscador (⌘D)") { e.alternarDock() }
        Button("Dock abajo") { e.colocarDock(.abajo) }.disabled(e.dock.posicion == .abajo)
        Button("Dock a la derecha") { e.colocarDock(.derecha) }.disabled(e.dock.posicion == .derecha)
    }

    /// Solo el dock y la pestaña van en el contenedor de vidrio: el sistema los morfa entre sí.
    /// (El resto lleva su vidrio de fondo; dentro del contenedor se vería borroso.)
    private func vidrioDock(vertical: Bool) -> some View {
        GlassEffectContainer(spacing: 30) {
            if e.dock.visible { Dock(vertical: vertical, ns: ns) }
            else { PestanaDock(vertical: vertical) { e.alternarDock() }.vidrio(Capsule(), .control, morfo: "dock", en: ns) }
        }
    }

    private func fila(crear: Bool) -> some View {
        HStack(spacing: 10) {
            if e.dock.visible {
                CampoBusqueda { e.alternarPaleta() }.transition(Transicion.desde(.trailing, escala: 0.9))
                if crear { BotonRedondo("mas", tam: 56, acento: true) { e.alternarPaleta() }.help("Crear").transition(Transicion.desde(.trailing, escala: 0.8)) }
            }
            vidrioDock(vertical: false)
            if e.dock.visible { ControlesDock(vertical: false).transition(.opacity) }
        }
    }

    private var columna: some View {
        VStack(spacing: 10) {
            if e.dock.visible {
                BotonRedondo("buscar", tam: 48) { e.alternarPaleta() }.help("Buscar cualquier cosa (⌘K)").transition(.opacity)
                BotonRedondo("mas", tam: 48, acento: true) { e.alternarPaleta() }.help("Crear").transition(.opacity)
            }
            vidrioDock(vertical: true)
            if e.dock.visible { ControlesDock(vertical: true).transition(.opacity) }
        }
    }
}

/// Mover de lugar y esconder: dos botones pequeños junto al dock.
private struct ControlesDock: View {
    @Environment(EstadoApp.self) private var e
    let vertical: Bool
    var body: some View {
        let pila = vertical ? AnyLayout(HStackLayout(spacing: 6)) : AnyLayout(VStackLayout(spacing: 6))
        pila {
            BotonMini(vertical ? "arrow.down.to.line" : "arrow.right.to.line") { e.colocarDock(vertical ? .abajo : .derecha) }
                .help(vertical ? "Llevar el dock abajo" : "Llevar el dock a la derecha")
            BotonMini("xmark") { e.alternarDock() }.help("Esconder dock y buscador (⌘D)")
        }
    }
}

struct BotonMini: View {
    let simbolo: String, accion: () -> Void
    init(_ s: String, accion: @escaping () -> Void) { simbolo = s; self.accion = accion }
    @State private var encima = false
    var body: some View {
        Button(action: accion) {
            Image(systemName: simbolo).font(.system(size: 10, weight: .bold)).foregroundStyle(encima ? Tono.texto : Tono.texto3)
                .frame(width: 22, height: 22).vidrio(Circle(), .control, interactivo: true).contentShape(Circle())
        }
        .buttonStyle(Presionable(escala: 0.86)).onHover { encima = $0 }
        .accessibilityLabel(simbolo == "xmark" ? "Esconder dock" : "Mover dock")
    }
}

/// Pestaña discreta que recupera el dock.
struct PestanaDock: View {
    let vertical: Bool, accion: () -> Void
    @State private var encima = false
    var body: some View {
        Button(action: accion) {
            Image(systemName: vertical ? "chevron.left" : "chevron.up").font(.system(size: 11, weight: .bold)).foregroundStyle(Tono.texto2)
                .frame(width: vertical ? 22 : (encima ? 84 : 64), height: vertical ? (encima ? 84 : 64) : 22)
                .contentShape(Capsule())
        }
        .buttonStyle(Presionable(escala: 0.92))
        .onHover { h in withAnimation(Movimiento.rapido) { encima = h } }
        .help("Mostrar dock y buscador (⌘D)")
        .accessibilityLabel("Mostrar dock y buscador")
    }
}

struct Dock: View {
    @Environment(EstadoApp.self) private var e
    var vertical = false
    var ns: Namespace.ID
    @State private var encima: AppID?

    /// En un departamento, primero sus apps (las que la persona tiene); si no, sus favoritas.
    private var favoritas: [AppID] {
        let base: [AppID] = [.planificador, .estudio, .moodboards, .competencia, .outbound]
        var suyas = e.persona.rol == .ceo ? base : e.persona.apps
        if case .departamento(let d) = e.espacio, let f = e.org.ficha(d.id), !f.apps.isEmpty { suyas = f.apps + suyas.filter { !f.apps.contains($0) } }
        return Array(suyas.filter { Reglas.tieneApp($0, e.persona) }.prefix(6))
    }

    var body: some View {
        let pila = vertical ? AnyLayout(VStackLayout(spacing: 8)) : AnyLayout(HStackLayout(spacing: 8))
        pila {
            ForEach(favoritas) { a in
                Button { e.abrirApp(a) } label: {
                    InsigniaApp(colores: a.colores, simbolo: a.simbolo, tam: 38)
                        // Ampliación suave al pasar (idea de floating-dock, sin su código).
                        .scaleEffect(encima == a ? 1.12 : 1, anchor: vertical ? .trailing : .bottom)
                }
                .buttonStyle(Presionable(escala: 0.9))
                .onHover { h in withAnimation(Movimiento.rapido) { encima = h ? a : (encima == a ? nil : encima) } }
                .help(CatalogoApps.ficha(a).nombre)
            }
            Rectangle().fill(Color.white.opacity(0.14)).frame(width: vertical ? 28 : 1, height: vertical ? 1 : 28)
            Button { e.ir(a: .agentes) } label: { InsigniaVidrio("agentes") }.buttonStyle(Presionable(escala: 0.9)).help("Agentes")
            Button { e.ir(a: .mensajes) } label: { InsigniaVidrio("chat") }.buttonStyle(Presionable(escala: 0.9)).help("Mensajes")
        }
        .padding(8)
        .vidrio(RoundedRectangle(cornerRadius: Radio.dock, style: .continuous), .control, morfo: "dock", en: ns)
    }
}
