import SwiftUI
import Nucleo
import Diseno

/// Menú del selector (441:17965): Operative System / Chat Interface. Se abre a la derecha para no tapar la barra (R2).
struct MenuWorkspace: View {
    @Environment(EstadoApp.self) private var e
    var body: some View {
        MenuVidrio {
            VStack(alignment: .leading, spacing: 2) {
                Text("CAMBIAR DE WORKSPACE").texto(.seccion, Tono.texto3).padding(.leading, 9).padding(.top, 1).padding(.bottom, 2)
                ForEach(Workspace.allCases, id: \.self) { w in
                    OpcionWorkspace(w: w, elegida: e.workspace == w) { e.cambiar(workspace: w) }
                }
            }
            .padding(.top, 10).padding(.horizontal, 6).padding(.bottom, 8)
            .frame(width: 280)
        }
    }
}

private struct OpcionWorkspace: View {
    let w: Workspace, elegida: Bool, accion: () -> Void
    @State private var encima = false
    var body: some View {
        Button(action: accion) {
            HStack(spacing: 10) {
                Iniciales(w.iniciales)
                VStack(alignment: .leading, spacing: 2) {
                    Text(w.nombre).texto(.interfazFuerte).lineLimit(1).fixedSize()
                    Text(w.descripcion).texto(.pequeno, Tono.texto2).frame(width: 180, alignment: .leading).fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 0)
                if elegida { Text("✓").texto(tam: 15, peso: 600, Tono.azul).fixedSize() } else { Text(w == .lab ? "⌘ 1" : "⌘ 2").texto(.pequeno, Tono.texto3).fixedSize() }
            }
            .padding(.leading, 8).padding(.trailing, 10).frame(width: 268, height: 100)
            .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(elegida ? Tono.azul.opacity(0.18) : (encima ? Color.white.opacity(0.06) : .clear)))
            .contentShape(Rectangle())
        }
        .buttonStyle(Presionable(escala: 0.985)).onHover { encima = $0 }
    }
}

/// Menú de la cuenta (R11 450:38576): persona, workspaces asignados con ✓, ajustes y sesión.
struct MenuCuenta: View {
    @Environment(EstadoApp.self) private var e
    @State private var mostrarServidor = false
    var body: some View {
        let p = e.persona
        let espacios = Reglas.espaciosVisibles(p, org: e.org)
        MenuVidrio(radio: Radio.menu) {
            // En ventanas bajas el menú se desplaza en lugar de cortarse.
            ViewThatFits(in: .vertical) {
                cuerpo(p, espacios)
                ScrollView(.vertical) { cuerpo(p, espacios) }.scrollIndicators(.never)
            }
            .frame(width: 360)
        }
        .sheet(isPresented: $mostrarServidor) { HojaServidor() }
    }

    private func cuerpo(_ p: Persona, _ espacios: [EspacioDeTrabajo]) -> some View {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 10) {
                    Text(p.inicial).texto(tam: 18, peso: 600, Tono.sobreAzul).frame(width: 40, height: 40).background(Circle().fill(Tono.degradadoAzul))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(p.nombreCompleto).texto(tam: 15, peso: 600)
                        Text([p.rol == .operador ? "Operadora de agentes" : p.rol.nombre, p.correo].filter { !$0.isEmpty }.joined(separator: " · ")).texto(tam: 11.5, peso: 500, Tono.texto2).lineLimit(1)
                    }
                    Spacer(minLength: 4)
                    if p.rol == .ceo { Chip("Acceso total", alto: 24) }
                }
                .padding(.horizontal, 16).padding(.top, 14)

                Text("CUENTAS").texto(tam: 10.5, peso: 600, Tono.texto3).tracking(0.84).padding(.horizontal, 18).padding(.top, 16).padding(.bottom, 6)
                VStack(spacing: 0) {
                    ForEach(Cuenta.allCases, id: \.self) { c in FilaCuenta(c: c, actual: c == e.cuenta) { e.cambiar(cuenta: c) } }
                }
                .padding(.horizontal, 8)

                HStack {
                    Text("WORKSPACES").texto(tam: 10.5, peso: 600, Tono.texto3).tracking(0.84)
                    Spacer()
                    Text(p.rol == .ceo ? "Entras a cualquiera" : "\(espacios.count) asignados").texto(.pequeno, Tono.texto3)
                }
                .padding(.horizontal, 18).padding(.top, 14).padding(.bottom, 9)

                VStack(spacing: 0) {
                    ForEach(espacios) { esp in
                        FilaEspacio(esp: esp, actual: esp == e.espacio, asignadoPor: p.rol == .ceo ? nil : "Asignado por dirección") { e.entrar(a: esp) }
                    }
                }
                .padding(.horizontal, 8)

                Rectangle().fill(Tono.separador).frame(height: 1).padding(.horizontal, 16).padding(.top, 10).padding(.bottom, 4)
                VStack(spacing: 0) {
                    FilaMenu("Servidor de la empresa", detalle: e.sync.conectado ? "Conectado" : "Conectar") { mostrarServidor = true }
                    FilaMenu("Ajustes", detalle: "⌘,") { e.ir(a: .ajustes) }
                    FilaMenu("Atajos de teclado") { e.web.avisar("Atajos", detalle: "⌘K buscar · ⌘1 Lab · ⌘2 Chat · ⌘E editar widgets") ; e.menu = nil }
                    FilaMenu("Idioma", detalle: "Español ›")
                    FilaMenu("Obtener ayuda")
                    FilaMenu("Enviar comentarios")
                    FilaMenu("Más información")
                }
                .padding(.horizontal, 8)
                Rectangle().fill(Tono.separador).frame(height: 1).padding(.horizontal, 16).padding(.vertical, 6)
                VStack(spacing: 0) {
                    // Solo en la cuenta de prueba: entrar como otra persona de ejemplo.
                    if e.cuenta == .prueba { Menu {
                        ForEach(e.personasDePrueba) { o in Button("\(o.nombreCompleto) · \(o.rol.nombre)") { e.entrarComo(o) } }
                    } label: { Text("Entrar como persona de ejemplo").texto(tam: 13.5, peso: 500).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 12).frame(height: 28) }
                    .menuStyle(.button).buttonStyle(.plain).menuIndicator(.hidden) }
                    FilaMenu("Cerrar sesión", destructiva: true)
                }
                .padding(.horizontal, 8).padding(.bottom, 8)
            }
            .frame(width: 360)
    }
}

private struct FilaCuenta: View {
    let c: Cuenta, actual: Bool, accion: () -> Void
    @State private var encima = false
    var body: some View {
        Button(action: accion) {
            HStack {
                Text(c.nombre).texto(actual ? .filaFuerte : .fila)
                if c == .prueba { InsigniaPrueba() }
                Spacer()
                if actual { Text("✓").texto(.titulo, Tono.azulTexto) }
            }
            .padding(.horizontal, 10).frame(height: 32)
            .background(RoundedRectangle(cornerRadius: 11, style: .continuous).fill(actual ? Tono.azulSuave : (encima ? Color.white.opacity(0.06) : .clear)))
            .contentShape(Rectangle())
        }
        .buttonStyle(Presionable(escala: 0.985)).onHover { encima = $0 }
        .accessibilityAddTraits(actual ? .isSelected : [])
    }
}

private struct FilaEspacio: View {
    let esp: EspacioDeTrabajo, actual: Bool, asignadoPor: String?, accion: () -> Void
    @State private var encima = false
    var body: some View {
        Button(action: accion) {
            HStack(spacing: 10) {
                Icono(esp.icono, 20, actual ? Tono.sobreAzul : Tono.texto2)
                    .frame(width: 26, height: 26)
                    .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(actual ? AnyShapeStyle(Tono.degradadoAzul) : AnyShapeStyle(Tono.borde)))
                VStack(alignment: .leading, spacing: 1) {
                    Text(esp.nombre).texto(actual ? .filaFuerte : .fila)
                    if let asignadoPor { Text(asignadoPor).texto(.pequeno, Tono.texto3) }
                }
                Spacer()
                if actual { Text("✓").texto(.titulo, Tono.azulTexto) }
            }
            .padding(.horizontal, 8).frame(height: asignadoPor == nil ? 36 : 48)
            .background(RoundedRectangle(cornerRadius: 11, style: .continuous).fill(actual ? Tono.azulSuave : (encima ? Color.white.opacity(0.06) : .clear)))
            .contentShape(Rectangle())
        }
        .buttonStyle(Presionable(escala: 0.985)).onHover { encima = $0 }
        .accessibilityAddTraits(actual ? .isSelected : [])
    }
}

/// Notificaciones y aprobaciones (vista mínima; la página completa llega en Ajustes › Notificaciones, R6).
struct MenuNotificaciones: View {
    @Environment(EstadoApp.self) private var e
    var body: some View {
        MenuVidrio {
            VStack(alignment: .leading, spacing: 8) {
                Text("POR APROBAR").texto(.seccion, Tono.texto3).padding(.leading, 6)
                if e.cuenta == .real {
                    Text("Nada por aprobar. Cuando un agente o tu equipo pidan permiso, aparecerá aquí.").texto(.detalle, Tono.texto2).fixedSize(horizontal: false, vertical: true).padding(6)
                    Boton("Conectar un modelo") { e.menu = nil; e.irAjustes("modelos") }.fixedSize()
                } else {
                ForEach([("Guion del reel · Cerantola", "Lucía pide tu aprobación"), ("Lote de correos · AKAI", "El agente Outbound espera tu permiso"), ("Presupuesto · NAO", "Marco subió la versión 2")], id: \.0) { t in
                    HStack(spacing: 10) {
                        Circle().fill(Tono.azul).frame(width: 8, height: 8)
                        VStack(alignment: .leading, spacing: 2) { Text(t.0).texto(.interfazFuerte); Text(t.1).texto(.pequeno, Tono.texto2) }
                        Spacer()
                    }
                    .padding(10).background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Color.white.opacity(0.05)))
                }
                }
            }
            .padding(10).frame(width: 320)
        }
    }
}
