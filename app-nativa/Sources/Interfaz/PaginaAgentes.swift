import SwiftUI
import Nucleo
import Diseno

/// Agentes (Figma R17). Referencias: Grok Tasks (tareas programadas y qué está haciendo), Linear for Agents
/// (un agente es un compañero al que se le asigna trabajo) y Claude (instrucciones y herramientas).
/// Un agente trabaja con el modelo conectado, respeta pausa y tope de gasto, y entrega para aprobación.
struct PaginaAgentes: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    enum Vista: Hashable { case agentes, aprobaciones, errores }
    @State private var vista: Vista = .agentes

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            if let id = e.agenteAbierto, e.agente(id) != nil {
                DetalleAgente(id: id).id(id)
            } else {
                CabezaPagina(titulo: "Agentes", detalle: resumen) { Boton("Nuevo agente", icono: "mas", estilo: .principal) { e.nuevoAgente() } }
                Segmentos(opciones: [(Vista.agentes, "Agentes"), (.aprobaciones, "Aprobaciones \(e.porAprobar.count)"), (.errores, "Errores \(e.conError.count)")], elegida: $vista)
                switch vista {
                case .agentes:
                    if e.empresa.agentes.isEmpty {
                        TarjetaWidget { Vacio(titulo: "Aún no tienes agentes", detalle: "Un agente es un empleado digital: tiene rol, instrucciones, tope de gasto y tareas programadas.", accion: ("Crear el primero", { e.nuevoAgente() })) }
                    } else {
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: telefono ? 300 : 340), spacing: 14)], spacing: 14) { ForEach(e.empresa.agentes) { tarjeta($0) } }
                    }
                case .aprobaciones: bandeja(e.porAprobar, vacio: "Nada espera tu permiso", aprobable: true)
                case .errores: bandeja(e.conError, vacio: "Sin errores", aprobable: false)
                }
            }
        }
    }

    private func bandeja(_ l: [EstadoApp.Pendiente], vacio: String, aprobable: Bool) -> some View {
        TarjetaWidget {
            VStack(spacing: 0) {
                if l.isEmpty { Vacio(titulo: vacio, detalle: aprobable ? "Cuando un agente termine algo que pide aprobación, aparece aquí." : "Si una corrida falla, la verás aquí para reintentarla.") }
                ForEach(l) { p in
                    let a = e.agente(p.agente)
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(spacing: 10) {
                            Avatar(nombre: a?.nombre ?? "?", tam: 34)
                            VStack(alignment: .leading, spacing: 1) { Text(p.corrida.titulo).texto(.filaFuerte).lineLimit(2); Text("\(a?.nombre ?? "") · \(p.corrida.origen) · \(PaginaMensajes.hora(p.corrida.inicio))").texto(.pequeno, Tono.texto3) }
                            Spacer()
                            if p.corrida.costo > 0 { Text("US$ \(String(format: "%.2f", p.corrida.costo))").texto(.pequeno, Tono.texto3) }
                        }
                        if let r = p.corrida.pasos.last { Text(r.texto).texto(.interfaz, Tono.texto2).lineLimit(3) }
                        HStack(spacing: 8) {
                            if aprobable {
                                Boton("Aprobar", icono: "check", estilo: .principal) { e.decidir(corrida: p.corrida.id, de: p.agente, aprueba: true) }.fixedSize()
                                Boton("Rechazar", estilo: .secundario) { e.decidir(corrida: p.corrida.id, de: p.agente, aprueba: false) }.fixedSize()
                            } else {
                                Boton("Reintentar", icono: "play", estilo: .secundario) { e.ejecutar(agente: p.agente, instruccion: p.corrida.titulo, origen: p.corrida.origen) }.fixedSize()
                            }
                            Boton("Ver agente", estilo: .secundario) { e.agenteAbierto = p.agente }.fixedSize()
                        }
                    }
                    .padding(14)
                    if p.id != l.last?.id { Divider().overlay(Color.white.opacity(0.06)) }
                }
            }
        }
    }

    private var resumen: String {
        let t = e.empresa.agentes.filter { $0.estado == .trabajando }.count, w = e.empresa.agentes.filter { $0.estado == .espera }.count
        let gasto = e.empresa.agentes.reduce(0) { $0 + $1.gastoMes }
        return "\(t) trabajando · \(w) esperan tu permiso · US$ \(String(format: "%.2f", gasto)) este mes"
    }

    private func tarjeta(_ a: AgenteIA) -> some View {
        Button { withAnimation(Movimiento.menu) { e.agenteAbierto = a.id } } label: {
            TarjetaWidget {
                VStack(alignment: .leading, spacing: 10) {
                    HStack(spacing: 12) {
                        Avatar(nombre: a.nombre, tam: 40)
                            .overlay(Circle().strokeBorder(Tono.azul.opacity(a.estado == .trabajando ? 0.9 : 0), lineWidth: 2).padding(-3))
                        VStack(alignment: .leading, spacing: 1) { Text(a.nombre).texto(.filaFuerte); Text(a.rol).texto(.pequeno, Tono.texto3).lineLimit(1) }
                        Spacer()
                        PuntoVivo(activo: a.estado == .trabajando)
                        Chip(a.estado.rawValue, tono(a.estado))
                    }
                    Text(a.tareaActual.isEmpty ? "Sin tarea en marcha" : a.tareaActual).texto(.interfaz, a.tareaActual.isEmpty ? Tono.texto3 : Tono.texto2).lineLimit(2)
                    HStack(spacing: 8) {
                        BarraAvance(valor: a.usoTope, color: a.superoTope ? Tono.rojo : (a.usoTope > 0.8 ? Tono.naranja : Tono.azul))
                        Text("US$ \(String(format: "%.0f", a.gastoMes)) / \(Int(a.topeMensual))").texto(.pequeno, Tono.texto3).fixedSize()
                    }
                }
                .padding(16)
            }
        }
        .buttonStyle(Presionable(escala: 0.98))
    }

    func tono(_ s: EstadoAgente) -> TonoChip { switch s { case .libre: .azul; case .trabajando: .azul; case .espera: .naranja; case .pausado: .rojo } }
}

private extension PaginaAgentes { }

private struct DetalleAgente: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    let id: UUID
    @State private var encargo = ""
    @State private var nuevaHerramienta = ""

    private func campo<V>(_ k: WritableKeyPath<AgenteIA, V>, _ vacio: V) -> Binding<V> {
        Binding(get: { e.agente(id)?[keyPath: k] ?? vacio }, set: { v in e.cambiar(agente: id) { $0[keyPath: k] = v } })
    }

    var body: some View {
        if e.agenteNuevo == id, e.agente(id) != nil {
            OnboardingAgente(id: id).padding(.top, telefono ? 8 : 76)
        } else if let a = e.agente(id) {
            VStack(alignment: .leading, spacing: 14) {
                HStack(spacing: 10) {
                    Button { withAnimation(Movimiento.menu) { e.agenteAbierto = nil } } label: { HStack(spacing: 5) { Icono("chevron-izq", 12, Tono.azulTexto); Text("Agentes").texto(.interfaz, Tono.azulTexto) } }.buttonStyle(.plain)
                    Spacer()
                    Chip(a.estado.rawValue, PaginaAgentes().tono(a.estado))
                }.padding(.top, telefono ? 8 : 76)
                HStack(spacing: 14) {
                    Avatar(nombre: a.nombre, tam: 56)
                    VStack(alignment: .leading, spacing: 2) {
                        TextField("Nombre", text: campo(\.nombre, "")).textFieldStyle(.plain).texto(tam: 28, peso: 600)
                        TextField("Qué hace", text: campo(\.rol, "")).textFieldStyle(.plain).texto(.fila, Tono.texto2)
                    }
                }
                acciones(a)
                if telefono { columnaA(a); columnaB(a) } else { HStack(alignment: .top, spacing: 14) { VStack(spacing: 14) { columnaA(a) }.frame(maxWidth: .infinity); VStack(spacing: 14) { columnaB(a) }.frame(width: 360) } }
            }
        }
    }

    private func acciones(_ a: AgenteIA) -> some View {
        HStack(spacing: 8) {
            Boton("Conversar", icono: "mensajes", estilo: .principal) { e.abrir(hilo: e.hilo(con: a.nombre, agente: id)); e.ir(a: .mensajes) }
            if a.estado == .espera { Boton("Aprobar entrega", icono: "check") { e.aprobar(agente: id) } }
            Boton(a.estado == .pausado ? "Reactivar" : "Pausar", icono: a.estado == .pausado ? "play" : "pausa", estilo: .secundario) {
                e.cambiar(agente: id) { $0.estado = $0.estado == .pausado ? .libre : .pausado }
            }
            Spacer()
            Button { e.borrar(agente: id) } label: { Icono("basura", 14, Tono.rojo).frame(width: 34, height: 34).contentShape(Circle()) }.buttonStyle(.plain).help("Borrar agente")
        }
    }

    @ViewBuilder private func columnaA(_ a: AgenteIA) -> some View {
        BloqueFicha(titulo: "Encargo") {
            HStack(spacing: 8) {
                TextField("Asígnale una tarea…", text: $encargo).textFieldStyle(.plain).texto(.fila).onSubmit(asignar)
                Boton("Asignar", estilo: .principal) { asignar() }.fixedSize()
            }
            if !a.tareaActual.isEmpty { Text("Ahora: \(a.tareaActual)").texto(.interfaz, Tono.texto2).padding(.top, 6) }
        }
        BloqueFicha(titulo: "Instrucciones") {
            TextEditor(text: campo(\.instrucciones, "")).scrollContentBackground(.hidden).texto(.fila).frame(minHeight: 110)
        }
        if let p = a.empleado {
            BloqueFicha(titulo: "Empleado agéntico") {
                HStack(spacing: 8) {
                    Chip(p.pausado ? "En pausa" : "Trabaja solo", p.pausado ? .naranja : .azul).fixedSize()
                    Chip(["", "Propone", "Trabaja", "Autónomo"][min(max(p.autonomia, 1), 3)], .neutro).fixedSize()
                    Spacer()
                    Boton("Revisar ahora", icono: "destello", estilo: .secundario) { e.revisarAhora(agente: id) }.fixedSize()
                    Boton(p.pausado ? "Reanudar" : "Pausar", estilo: .secundario) { e.pausar(empleado: id, !p.pausado) }.fixedSize()
                }
                if !p.mision.isEmpty { Text(p.mision).texto(.fila, Tono.texto2) }
                if !p.skills.isEmpty { Text("Skills: " + p.skills.joined(separator: " · ")).texto(.pequeno, Tono.texto3) }
                Text("Sus rutinas").texto(.pequenoFuerte, Tono.texto3).padding(.top, 4)
                if p.rutinas.isEmpty && p.propias.isEmpty { Text("Todavía no tiene. Él mismo puede programarse las suyas cuando revisa la empresa.").texto(.interfaz, Tono.texto3) }
                ForEach(p.rutinas + p.propias) { r in
                    let propia = p.propias.contains(where: { $0.id == r.id })
                    HStack(spacing: 10) {
                        Circle().fill(r.activa ? Tono.verde : Tono.naranja).frame(width: 7, height: 7)
                        VStack(alignment: .leading, spacing: 1) { Text(r.nombre).texto(.filaFuerte); Text(r.cuando + (propia ? " · la creó él" : "")).texto(.pequeno, Tono.texto3) }
                        Spacer()
                        if propia && !r.activa { Boton("Aprobar", icono: "check", estilo: .principal) { e.aprobar(rutina: r) }.fixedSize() }
                    }.padding(.vertical, 3)
                }
                Text("Corre mientras la app está abierta en este Mac; lo que pida permiso espera a una persona.").texto(.pequeno, Tono.texto3)
            }
        }
        BloqueFicha(titulo: "Corridas") {
            let cs = a.corridas ?? []
            if cs.isEmpty { Text("Aún no ha corrido. Asígnale algo arriba o usa «Correr ahora».").texto(.interfaz, Tono.texto3) }
            ForEach(cs.prefix(6)) { c in LineaCorrida(agente: a.id, corrida: c) }
        }
        BloqueFicha(titulo: "Tareas programadas") {
            if a.programadas.isEmpty { Text("Ninguna. Una programada hace que el agente trabaje solo a la hora que pongas.").texto(.interfaz, Tono.texto3) }
            ForEach(a.programadas) { p in
                HStack(spacing: 10) {
                    Toggle("", isOn: Binding(get: { p.activa }, set: { v in e.cambiar(agente: id) { if let i = $0.programadas.firstIndex(where: { $0.id == p.id }) { $0.programadas[i].activa = v } } })).labelsHidden().toggleStyle(.switch)
                    VStack(alignment: .leading, spacing: 1) { Text(p.nombre).texto(.filaFuerte); Text(p.cuando).texto(.pequeno, Tono.texto3) }
                    Spacer()
                    Boton("Correr ahora", estilo: .secundario) { e.correr(programada: p, de: id) }.fixedSize()
                    Button { e.cambiar(agente: id) { $0.programadas.removeAll { $0.id == p.id } } } label: { Icono("cerrar", 10, Tono.texto3).frame(width: 24, height: 24) }.buttonStyle(.plain)
                }
                .padding(.vertical, 4)
            }
            Menu {
                Button("Cada día · 9:00") { agregar("Resumen diario", "Cada día 9:00") }
                Button("Lunes · 8:00") { agregar("Plan de la semana", "Lunes 8:00") }
                Button("Viernes · 16:00") { agregar("Cierre de semana", "Viernes 16:00") }
            } label: { Text("+ Agregar programada").texto(.interfaz, Tono.azulTexto) }.menuStyle(.button).buttonStyle(.plain).menuIndicator(.hidden).fixedSize().padding(.top, 4)
        }
    }

    @ViewBuilder private func columnaB(_ a: AgenteIA) -> some View {
        BloqueFicha(titulo: "Reglas") {
            HStack { Text("Pide aprobación antes de entregar").texto(.interfaz); Spacer(); Toggle("", isOn: campo(\.pideAprobacion, true)).labelsHidden().toggleStyle(.switch) }.frame(minHeight: 34)
            HStack { Text("Tope mensual (US$)").texto(.interfaz, Tono.texto3); Spacer()
                TextField("0", value: campo(\.topeMensual, 0), format: .number).textFieldStyle(.plain).multilineTextAlignment(.trailing).texto(.interfaz).frame(width: 70) }.frame(minHeight: 34)
            HStack(spacing: 8) { BarraAvance(valor: a.usoTope, color: a.superoTope ? Tono.rojo : Tono.azul); Text("US$ \(String(format: "%.2f", a.gastoMes))").texto(.pequeno, Tono.texto3).fixedSize() }
            CampoTexto(etiqueta: "Departamento", texto: campo(\.departamento, ""), pista: "Marketing…")
            HStack {
                Text("Permiso hasta").texto(.interfaz, Tono.texto3); Spacer()
                Text(a.permisoHasta.map { PaginaMensajes.hora($0) } ?? "sin límite").texto(.interfaz, a.permisoVigente ? Tono.texto : Tono.rojo)
                Boton("Renovar 30 días", estilo: .secundario) { e.cambiar(agente: id) { $0.permisoHasta = Date(timeIntervalSince1970: (Date().timeIntervalSince1970 + 30 * 86400).rounded(.down)) } }.fixedSize()
            }.frame(minHeight: 34)
        }
        BloqueFicha(titulo: "Herramientas") {
            FlowChips(items: a.herramientas) { h in e.cambiar(agente: id) { $0.herramientas.removeAll { $0 == h } } }
            HStack { TextField("Agregar herramienta", text: $nuevaHerramienta).textFieldStyle(.plain).texto(.interfaz).onSubmit(agregarHerramienta); Boton("Agregar", estilo: .secundario) { agregarHerramienta() }.fixedSize() }.padding(.top, 4)
        }
        BloqueFicha(titulo: "Bitácora") {
            if a.bitacora.isEmpty { Text("Todavía no ha hecho nada.").texto(.interfaz, Tono.texto3) }
            ForEach(a.bitacora.prefix(8)) { b in
                HStack(alignment: .top) { Text(b.texto).texto(.interfaz).lineLimit(2); Spacer(minLength: 8); Text(PaginaMensajes.hora(b.fecha)).texto(.pequeno, Tono.texto3).fixedSize() }.padding(.vertical, 3)
            }
        }
    }

    private func asignar() {
        let t = encargo.trimmingCharacters(in: .whitespacesAndNewlines); guard !t.isEmpty, let a = e.agente(id) else { return }
        encargo = ""
        var tarea = Tarea(titulo: String(t.prefix(80)), origen: "Asignada a \(a.nombre)", responsable: a.nombre, fecha: nil)
        tarea.notas = t
        withAnimation(Movimiento.rebote) { e.datos.tareas.insert(tarea, at: 0) }
        e.cambiaron()
        e.ejecutar(agente: id, instruccion: "Haz esta tarea: \(t)", tarea: tarea.id)
    }
    private func agregar(_ n: String, _ c: String) { e.cambiar(agente: id) { $0.programadas.append(Programada(n, cuando: c, instruccion: "\(n): \($0.rol)")) } }
    private func agregarHerramienta() {
        let t = nuevaHerramienta.trimmingCharacters(in: .whitespaces); guard !t.isEmpty else { return }
        nuevaHerramienta = ""; e.cambiar(agente: id) { if !$0.herramientas.contains(t) { $0.herramientas.append(t) } }
    }
}

struct FlowChips: View {
    let items: [String]
    var quitar: (String) -> Void
    var body: some View {
        HStack(spacing: 6) {
            ForEach(items, id: \.self) { i in
                Button { quitar(i) } label: { HStack(spacing: 4) { Text(i).texto(.pequenoFuerte, Tono.azulTexto); Icono("cerrar", 8, Tono.texto3) }.padding(.horizontal, 9).frame(height: 22).background(Capsule().fill(Tono.azulSuave)) }.buttonStyle(.plain)
            }
            if items.isEmpty { Text("Sin herramientas").texto(.interfaz, Tono.texto3) }
        }
    }
}

/// Punto que late mientras el agente trabaja.
struct PuntoVivo: View {
    let activo: Bool
    @State private var late = false
    var body: some View {
        Circle().fill(activo ? Tono.azul : Tono.texto3.opacity(0.5)).frame(width: 8, height: 8)
            .overlay(Circle().stroke(Tono.azul.opacity(0.5), lineWidth: 2).scaleEffect(late && activo ? 2.4 : 1).opacity(late && activo ? 0 : 0.8))
            .onAppear { if activo && !Movimiento.reducir { withAnimation(.easeOut(duration: 1.4).repeatForever(autoreverses: false)) { late = true } } }
    }
}

/// Una corrida con su línea de pasos: pensamiento, herramienta, respuesta. Al pasar el cursor, lo que costó cada paso.
struct LineaCorrida: View {
    @Environment(EstadoApp.self) private var e
    let agente: UUID
    let corrida: Corrida
    @State private var abierta = false
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button { withAnimation(Movimiento.rapido) { abierta.toggle() } } label: {
                HStack(spacing: 8) {
                    Icono(abierta ? "chevron-abajo" : "chevron-der", 10, Tono.texto3)
                    Text(corrida.titulo).texto(.filaFuerte).lineLimit(1)
                    Spacer(minLength: 6)
                    if corrida.costo > 0 { Text("US$ \(String(format: "%.2f", corrida.costo))").texto(.pequeno, Tono.texto3) }
                    Chip(corrida.estado.rawValue, corrida.estado == .error || corrida.estado == .rechazada ? .rojo : (corrida.estado == .espera ? .naranja : .azul)).fixedSize()
                }.contentShape(Rectangle())
            }.buttonStyle(.plain)
            if abierta {
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(corrida.pasos) { p in
                        HStack(alignment: .top, spacing: 10) {
                            VStack(spacing: 0) { Circle().fill(color(p.tipo)).frame(width: 8, height: 8).padding(.top, 5); Rectangle().fill(Tono.guia).frame(width: 1).frame(maxHeight: .infinity) }.frame(width: 8)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(rotulo(p.tipo).uppercased()).texto(.seccion, Tono.texto3)
                                Text(p.texto).texto(.interfaz, Tono.texto2).textSelection(.enabled)
                            }.padding(.bottom, 8)
                            Spacer(minLength: 0)
                        }
                        .help(p.costo > 0 ? "Costó US$ \(String(format: "%.3f", p.costo))" : "Sin costo")
                    }
                    if corrida.estado == .espera {
                        HStack { Boton("Aprobar", icono: "check", estilo: .principal) { e.decidir(corrida: corrida.id, de: agente, aprueba: true) }.fixedSize(); Boton("Rechazar", estilo: .secundario) { e.decidir(corrida: corrida.id, de: agente, aprueba: false) }.fixedSize() }
                    }
                }.padding(.leading, 4).transition(.opacity)
            }
        }
        .padding(.vertical, 4)
    }
    private func color(_ t: TipoPaso) -> Color { switch t { case .pensamiento: Tono.texto3; case .herramienta: Tono.azulTexto; case .pregunta: Tono.naranja; case .respuesta: Tono.azul; case .error: Tono.rojo } }
    private func rotulo(_ t: TipoPaso) -> String { switch t { case .pensamiento: "Pensamiento"; case .herramienta: "Herramienta"; case .pregunta: "Pregunta"; case .respuesta: "Respuesta"; case .error: "Error" } }
}

/// Primer uso de un agente nuevo: darle cuerpo, decirle qué hace y ponerle reglas. Tres pasos, como entrar a trabajar.
struct OnboardingAgente: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    let id: UUID
    @State private var paso = 0
    @State private var formalizando = false
    @State private var aviso: String?
    @State private var instaladas: [[String: Any]] = []
    @State private var consulta = ""
    @State private var resultados: [SkillRemota] = []
    @State private var buscando = false
    @State private var vista: (SkillRemota, String)?
    @State private var consultaMCP = ""
    @State private var servidores: [ServidorMCP] = []

    private let plantillas: [(String, String, String, String)] = [
        ("Contenido", "Redacta captions y guiones", "Marketing", "Escribes en español, tono cercano, frases cortas. Nunca publicas: dejas el texto para aprobación."),
        ("Reportes", "Resume el avance de cada cliente", "Operaciones", "Resumes tareas hechas, pendientes y riesgos en 5 líneas."),
        ("Cobros", "Recuerda facturas por vencer", "Finanzas", "Revisas facturas enviadas y redactas recordatorios amables. No envías nada sin aprobación."),
        ("Atención", "Responde dudas de clientes", "Cuentas", "Respondes con calma y datos de la Biblioteca. Si no sabes, lo dices y escalas."),
    ]
    private let herramientas = ["Biblioteca", "Calendario", "Tareas", "Proyectos", "Clientes", "Finanzas", "Mensajes"]

    private func campo<V>(_ k: WritableKeyPath<AgenteIA, V>, _ vacio: V) -> Binding<V> {
        Binding(get: { e.agente(id)?[keyPath: k] ?? vacio }, set: { v in e.cambiar(agente: id) { $0[keyPath: k] = v } })
    }
    private var av: AvatarAgente { e.agente(id)?.avatar ?? AvatarAgente() }
    private func poner(_ f: (inout AvatarAgente) -> Void) { e.cambiar(agente: id) { a in var x = a.avatar ?? AvatarAgente(); f(&x); a.avatar = x } }

    var body: some View {
        let a = e.agente(id)
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 6) {
                ForEach(0..<5, id: \.self) { i in Capsule().fill(i <= paso ? Tono.azul : Tono.texto3.opacity(0.3)).frame(height: 4) }
            }
            HStack(alignment: .top, spacing: 22) {
                CuerpoAvatar(a: av, tam: telefono ? 96 : 140, vivo: true).frame(width: telefono ? 96 : 150, height: telefono ? 96 : 150)
                    .id(av)
                VStack(alignment: .leading, spacing: 14) {
                    switch paso {
                    case 0: cuerpo
                    case 1: describir
                    case 2: skillsPaso
                    case 3: autonomiaPaso
                    default: reglas(a)
                    }
                }
            }
            HStack {
                if paso > 0 { Boton("Atrás", estilo: .secundario) { withAnimation(Movimiento.suave) { paso -= 1 } }.fixedSize() }
                Spacer()
                Boton(paso < 4 ? "Seguir" : "Listo, ponerlo a trabajar", icono: paso < 4 ? nil : "check", estilo: .principal) {
                    if paso < 4 { withAnimation(Movimiento.suave) { paso += 1 } } else { withAnimation(Movimiento.rebote) { e.agenteNuevo = nil }; e.guardar(); e.contratar(agente: id) }
                }.fixedSize()
            }
        }
        .padding(telefono ? 14 : 22)
        .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Color.white.opacity(0.05)).overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(Color.white.opacity(0.08))))
        .frame(maxWidth: 820, alignment: .leading)
        .onAppear { paso = e.pasoCaptura; if e.agente(id)?.empleado == nil { e.cambiar(agente: id) { $0.empleado = PerfilEmpleado() } } }
    }

    private var cuerpo: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Dale cuerpo").texto(tam: 24, peso: 600)
            Text("Así lo vas a ver en Mensajes, Tareas y el equipo.").texto(.interfaz, Tono.texto2)
            HStack(spacing: 10) {
                ForEach(FormaAvatar.allCases, id: \.self) { f in
                    Button { withAnimation(Movimiento.rebote) { poner { $0.forma = f } } } label: {
                        CuerpoAvatar(a: AvatarAgente(forma: f, color: av.color, ojos: av.ojos), tam: 40).frame(width: 52, height: 52)
                            .background(RoundedRectangle(cornerRadius: 14).fill(av.forma == f ? Tono.azul.opacity(0.22) : Color.white.opacity(0.05)))
                    }.buttonStyle(.plain)
                }
            }
            HStack(spacing: 9) {
                ForEach(AvatarAgente.colores, id: \.self) { c in
                    Button { withAnimation(Movimiento.suave) { poner { $0.color = c } } } label: {
                        Circle().fill(Color(red: Double((c >> 16) & 0xFF) / 255, green: Double((c >> 8) & 0xFF) / 255, blue: Double(c & 0xFF) / 255)).frame(width: 26, height: 26)
                            .overlay(Circle().strokeBorder(.white, lineWidth: av.color == c ? 2.5 : 0).padding(-3))
                    }.buttonStyle(.plain)
                }
            }
            HStack(spacing: 10) {
                ForEach(0..<4, id: \.self) { o in
                    Button { withAnimation(Movimiento.suave) { poner { $0.ojos = o } } } label: {
                        CuerpoAvatar(a: AvatarAgente(forma: .bolita, color: 0x55555A, ojos: o), tam: 34).frame(width: 44, height: 44)
                            .background(RoundedRectangle(cornerRadius: 12).fill(av.ojos == o ? Tono.azul.opacity(0.22) : Color.white.opacity(0.05)))
                    }.buttonStyle(.plain)
                }
                Boton("Sorpréndeme", icono: "destello", estilo: .secundario) { withAnimation(Movimiento.rebote) { poner { $0 = AvatarAgente.al_azar() } } }.fixedSize()
            }
        }
    }

    private var perfil: Binding<PerfilEmpleado> {
        Binding(get: { e.agente(id)?.empleado ?? PerfilEmpleado() }, set: { v in e.cambiar(agente: id) { $0.empleado = v } })
    }

    private var describir: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Cuéntame qué quieres").texto(tam: 24, peso: 600)
            Text("Con tus palabras, sin formato: qué debe lograr, con quién trabaja, qué no debe hacer. Después la IA lo convierte en su ficha de puesto.").texto(.interfaz, Tono.texto2)
            TextField("Ej. Quiero a alguien que cada mañana revise qué clientes están por vencer y les escriba, y que busque prospectos nuevos para Inherent…", text: perfil.descripcion, axis: .vertical)
                .textFieldStyle(.plain).texto(.fila).lineLimit(3...7)
                .padding(12).background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.black.opacity(0.22)))
            HStack(spacing: 8) {
                ForEach(plantillas, id: \.0) { p in Boton(p.0, estilo: .secundario) { perfil.wrappedValue.descripcion = "\(p.0): \(p.1). \(p.3)" }.fixedSize() }
            }
            HStack {
                Boton(formalizando ? "Formalizando…" : "Formalizar con IA", icono: "destello", estilo: .principal) {
                    formalizando = true; aviso = nil
                    e.formalizar(agente: id) { error in formalizando = false; aviso = error }
                }.fixedSize().disabled(formalizando)
                if let aviso { Text(aviso).texto(.interfaz, Tono.naranja) }
            }
            if let a = e.agente(id), !a.instrucciones.isEmpty {
                Divider().overlay(Color.white.opacity(0.08))
                Text("Su ficha (edítala si quieres)").texto(.pequenoFuerte, Tono.texto3)
                TextField("Nombre", text: campo(\.nombre, "")).textFieldStyle(.plain).texto(tam: 20, peso: 600)
                TextField("Qué hace en una frase", text: campo(\.rol, "")).textFieldStyle(.plain).texto(.fila, Tono.texto2)
                TextField("Misión medible", text: Binding(get: { perfil.wrappedValue.mision }, set: { perfil.wrappedValue.mision = $0 })).textFieldStyle(.plain).texto(.interfaz, Tono.texto2)
                TextField("Quién es y cómo trabaja", text: campo(\.instrucciones, ""), axis: .vertical).textFieldStyle(.plain).texto(.interfaz).lineLimit(4...10)
                    .padding(10).background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.white.opacity(0.04)))
            }
        }
    }

    private var skillsPaso: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Dale skills").texto(tam: 24, peso: 600)
            Text("Una skill es un archivo con el método para hacer algo bien. Elige las instaladas o busca más en el directorio abierto.").texto(.interfaz, Tono.texto2)
            if !instaladas.isEmpty {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 8)], alignment: .leading, spacing: 8) {
                    ForEach(instaladas.indices, id: \.self) { i in
                        let sid = instaladas[i]["id"] as? String ?? ""
                        let activa = perfil.wrappedValue.skills.contains(sid)
                        Button { if activa { perfil.wrappedValue.skills.removeAll { $0 == sid } } else { perfil.wrappedValue.skills.append(sid) } } label: {
                            Text(instaladas[i]["nombre"] as? String ?? sid).texto(.interfaz, activa ? Tono.sobreAzul : Tono.texto).lineLimit(1)
                                .padding(.horizontal, 12).padding(.vertical, 8).frame(maxWidth: .infinity)
                                .background(Capsule().fill(activa ? Tono.azul : Color.white.opacity(0.07)))
                        }.buttonStyle(.plain).help(instaladas[i]["descripcion"] as? String ?? "")
                    }
                }
            }
            HStack(spacing: 8) {
                TextField("Buscar skills: prospección, SEO, reportes…", text: $consulta).textFieldStyle(.plain).texto(.fila).onSubmit(buscarSkills)
                    .padding(.horizontal, 12).padding(.vertical, 8).background(Capsule().fill(Color.black.opacity(0.22)))
                Boton(buscando ? "Buscando…" : "Buscar", estilo: .secundario) { buscarSkills() }.fixedSize().disabled(buscando)
            }
            if let p = e.agente(id)?.empleado, !p.sugeridas.isEmpty, resultados.isEmpty {
                HStack(spacing: 6) { Text("La IA sugiere").texto(.pequeno, Tono.texto3); ForEach(p.sugeridas.prefix(4), id: \.self) { k in Boton(k, estilo: .secundario) { consulta = k; buscarSkills() }.fixedSize() } }
            }
            ForEach(resultados.prefix(6)) { r in
                HStack {
                    VStack(alignment: .leading, spacing: 1) { Text(r.nombre).texto(.filaFuerte).lineLimit(1); Text("\(r.fuente) · \(r.instalaciones) instalaciones").texto(.pequeno, Tono.texto3).lineLimit(1) }
                    Spacer()
                    Boton("Ver", estilo: .secundario) { Task { if let t = try? await EstadoApp.traerSkill(r) { vista = (r, t) } else { aviso = "No pude bajar esa skill." } } }.fixedSize()
                }
            }
            if let (r, t) = vista {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Revisa antes de instalar: una skill puede traer instrucciones o scripts.").texto(.pequenoFuerte, Tono.naranja)
                    ScrollView { Text(t.prefix(1800)).texto(.pequeno, Tono.texto2).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading) }.frame(maxHeight: 140)
                    HStack {
                        Boton("Instalar y usar", icono: "check", estilo: .principal) { Task {
                            do { try await e.instalar(skill: r.skillId, texto: t); perfil.wrappedValue.skills.append(r.skillId); vista = nil; resultados = []; instaladas = await e.skillsInstaladas() } catch { aviso = "No se pudo instalar: \(error.localizedDescription)" }
                        } }.fixedSize()
                        Boton("Cancelar", estilo: .secundario) { vista = nil }.fixedSize()
                    }
                }
                .padding(12).background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.white.opacity(0.05)))
            }
            Divider().overlay(Color.white.opacity(0.08))
            Text("Herramientas conectables (MCP)").texto(.pequenoFuerte, Tono.texto3)
            HStack(spacing: 8) {
                TextField("Buscar herramienta: Gmail, Notion, Stripe…", text: $consultaMCP).textFieldStyle(.plain).texto(.fila).onSubmit(buscarMCP)
                    .padding(.horizontal, 12).padding(.vertical, 8).background(Capsule().fill(Color.black.opacity(0.22)))
                Boton("Buscar", estilo: .secundario) { buscarMCP() }.fixedSize()
            }
            ForEach(servidores.prefix(5)) { s in
                HStack {
                    VStack(alignment: .leading, spacing: 1) { Text(s.nombre).texto(.fila).lineLimit(1); Text(s.descripcion).texto(.pequeno, Tono.texto3).lineLimit(1) }
                    Spacer()
                    if s.url != nil { Boton("Agregar", estilo: .secundario) { e.agregar(mcp: s) }.fixedSize() } else { Text("local").texto(.pequeno, Tono.texto3) }
                }
            }
            if let aviso { Text(aviso).texto(.interfaz, Tono.naranja) }
        }
        .task { instaladas = await e.skillsInstaladas() }
    }

    private func buscarSkills() {
        guard !consulta.trimmingCharacters(in: .whitespaces).isEmpty else { return }
        buscando = true; aviso = nil
        Task { do { resultados = try await EstadoApp.buscarSkills(consulta) } catch { aviso = "No pude buscar ahora (¿sin internet?)." }; buscando = false }
    }

    private func buscarMCP() {
        guard !consultaMCP.trimmingCharacters(in: .whitespaces).isEmpty else { return }
        Task { do { servidores = try await EstadoApp.buscarMCP(consultaMCP) } catch { aviso = "No pude buscar herramientas ahora." } }
    }

    private var autonomiaPaso: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Autonomía").texto(tam: 24, peso: 600)
            Text("Un empleado agéntico trabaja sin que le pidas nada: revisa, decide y se programa sus propias rutinas.").texto(.interfaz, Tono.texto2)
            HStack(spacing: 8) {
                ForEach([(1, "Propone", "Todo lo que cambie algo espera tu visto bueno."), (2, "Trabaja", "Actúa solo y te propone lo importante."), (3, "Autónomo", "Decide dentro de su tope y te informa.")], id: \.0) { n in
                    Button { perfil.wrappedValue.autonomia = n.0 } label: {
                        VStack(alignment: .leading, spacing: 4) { Text(n.1).texto(.filaFuerte); Text(n.2).texto(.pequeno, Tono.texto3).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true) }
                            .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                            .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(perfil.wrappedValue.autonomia == n.0 ? Tono.azul.opacity(0.22) : Color.white.opacity(0.05)))
                            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(perfil.wrappedValue.autonomia == n.0 ? Tono.azul : .clear))
                    }.buttonStyle(.plain)
                }
            }
            Text("Rutinas: lo que hace solo").texto(.pequenoFuerte, Tono.texto3)
            ForEach(perfil.wrappedValue.rutinas.indices, id: \.self) { i in
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        TextField("Nombre", text: Binding(get: { perfil.wrappedValue.rutinas[i].nombre }, set: { perfil.wrappedValue.rutinas[i].nombre = $0 })).textFieldStyle(.plain).texto(.filaFuerte)
                        Menu(perfil.wrappedValue.rutinas[i].cuando) {
                            ForEach([("diaria", "Cada día"), ("habiles", "Lunes a viernes"), ("semanal", "Cada semana"), ("cada", "Cada pocas horas")], id: \.0) { c in Button(c.1) { perfil.wrappedValue.rutinas[i].cadencia = c.0 } }
                        }.menuStyle(.button).fixedSize()
                        TextField("09:00", text: Binding(get: { perfil.wrappedValue.rutinas[i].hora }, set: { perfil.wrappedValue.rutinas[i].hora = $0 })).textFieldStyle(.plain).texto(.interfaz).frame(width: 52)
                        Button { perfil.wrappedValue.rutinas.remove(at: i) } label: { Icono("cerrar", 9, Tono.texto3).frame(width: 24, height: 24) }.buttonStyle(.plain)
                    }
                    TextField("Qué hace cada vez", text: Binding(get: { perfil.wrappedValue.rutinas[i].instruccion }, set: { perfil.wrappedValue.rutinas[i].instruccion = $0 }), axis: .vertical).textFieldStyle(.plain).texto(.interfaz, Tono.texto2).lineLimit(1...3)
                }
                .padding(12).background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.white.opacity(0.05)))
            }
            Boton("Añadir rutina", icono: "mas", estilo: .secundario) { perfil.wrappedValue.rutinas.append(Rutina(nombre: "Nueva rutina", instruccion: "")) }.fixedSize()
            Text("Además, él mismo podrá programarse rutinas (máximo 8, nunca más de una vez por hora). Aparecen en su ficha.").texto(.pequeno, Tono.texto3)
        }
    }

    private func reglas(_ a: AgenteIA?) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Reglas").texto(tam: 24, peso: 600)
            Toggle("Pide aprobación antes de entregar", isOn: campo(\.pideAprobacion, true)).toggleStyle(.switch).texto(.interfaz)
            HStack(spacing: 8) {
                Text("Tope por mes").texto(.interfaz, Tono.texto2)
                ForEach([10.0, 25, 50, 100], id: \.self) { v in
                    Boton("US$ \(Int(v))", estilo: (a?.topeMensual ?? 0) == v ? .principal : .secundario) { e.cambiar(agente: id) { $0.topeMensual = v } }.fixedSize()
                }
            }
            Text("Puede usar").texto(.pequeno, Tono.texto3)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 8)], alignment: .leading, spacing: 8) {
                ForEach(herramientas, id: \.self) { h in
                    let on = a?.herramientas.contains(h) ?? false
                    Boton(h, icono: on ? "check" : nil, estilo: on ? .principal : .secundario) { e.cambiar(agente: id) { if on { $0.herramientas.removeAll { $0 == h } } else { $0.herramientas.append(h) } } }
                }
            }
            Text("Su permiso vale 30 días y lo renuevas cuando quieras.").texto(.pequeno, Tono.texto3)
        }
    }
}
