import SwiftUI
import Nucleo
import Diseno

// Acciones de «Mi trabajo»: todas las páginas escriben en los mismos datos y guardan al instante.
extension EstadoApp {
    // MARK: Tareas

    /// Quien dirige ve las tareas de todos; quien ejecuta, las suyas.
    public var veTodasLasTareas: Bool { persona.rol != .operador && persona.rol != .externo }

    public var nombresDelEquipo: [String] {
        var n = [persona.nombre]
        for x in datos.tareas.map(\.responsable) + proyectos.map(\.responsable) + personasDePrueba.map(\.nombre) where !x.isEmpty && !n.contains(x) { n.append(x) }
        return n
    }

    public func tarea(_ id: UUID?) -> Tarea? { datos.tareas.first { $0.id == id } }
    public func proyecto(_ id: UUID?) -> Proyecto? { proyectos.first { $0.id == id } }
    public func tareas(de p: UUID) -> [Tarea] { datos.tareas.filter { $0.proyecto == p } }

    /// Crea y abre la ficha para completarla (funciona igual en Mac y iPhone).
    public func nuevaTarea(estado: EstadoTarea = .porHacer, proyecto p: UUID? = nil, fecha: Date? = nil) {
        var t = Tarea(titulo: "", origen: proyecto(p)?.titulo ?? "Creada por ti", responsable: persona.nombre, fecha: fecha)
        t.estado = estado; t.proyecto = p
        withAnimation(Movimiento.menu) { datos.tareas.insert(t, at: 0); menu = nil; eventoEditado = nil; tareaAbierta = t.id }
        cambiaron()
    }

    /// Una línea de texto: «Mandar propuesta mañana !alta #nao».
    @discardableResult
    public func agregarTarea(rapida texto: String, estado: EstadoTarea = .porHacer, proyecto p: UUID? = nil) -> Bool {
        let r = Plan.leer(texto, ahora: Date(), proyectos: proyectos, personas: nombresDelEquipo)
        guard !r.titulo.isEmpty else { return false }
        var t = Tarea(titulo: r.titulo, origen: proyecto(r.proyecto ?? p)?.titulo ?? "Creada por ti", responsable: r.responsable ?? persona.nombre, fecha: r.fecha)
        t.proyecto = r.proyecto ?? p; t.prioridad = r.prioridad; t.estado = estado
        withAnimation(Movimiento.rebote) { datos.tareas.insert(t, at: 0) }
        cambiaron()
        return true
    }

    public func cambiar(_ id: UUID, _ accion: (inout Tarea) -> Void) {
        guard let i = datos.tareas.firstIndex(where: { $0.id == id }) else { return }
        var t = datos.tareas[i]
        accion(&t)
        if t.proyecto != datos.tareas[i].proyecto { t.origen = proyecto(t.proyecto)?.titulo ?? "Creada por ti" }
        datos.tareas[i] = t
        cambiaron()
    }

    public func mover(tarea id: UUID, a estado: EstadoTarea) {
        guard let t = tarea(id), t.estado != estado else { return }
        withAnimation(Movimiento.rebote) { cambiar(id) { $0.estado = estado } }
        if estado == .terminada { web.avisar("Tarea terminada", detalle: t.titulo, deshacer: id.uuidString) }
    }

    public func borrar(tarea id: UUID) {
        guard let t = tarea(id) else { return }
        withAnimation(Movimiento.menu) { tareaAbierta = nil; datos.tareas.removeAll { $0.id == id } }
        cambiaron()
        if !t.titulo.isEmpty { web.avisar("Tarea borrada", detalle: t.titulo) }
    }

    /// Al cerrar la ficha, una tarea que se quedó sin título no se guarda.
    public func cerrarFicha() {
        if let t = tarea(tareaAbierta), t.titulo.trimmingCharacters(in: .whitespaces).isEmpty { datos.tareas.removeAll { $0.id == t.id } }
        withAnimation(Movimiento.menu) { tareaAbierta = nil; eventoEditado = nil }
        cambiaron()
    }

    // MARK: Proyectos

    public func nuevoProyecto() {
        let p = Proyecto(nombre: "Proyecto nuevo", responsable: persona.nombre, vence: Calendar.current.date(byAdding: .day, value: 30, to: Date()))
        withAnimation(Movimiento.rebote) { proyectos.insert(p, at: 0); proyectoAbierto = p.id }
        cambiaron()
    }

    public func cambiar(proyecto id: UUID, _ accion: (inout Proyecto) -> Void) {
        guard let i = proyectos.firstIndex(where: { $0.id == id }) else { return }
        accion(&proyectos[i])
        for j in datos.tareas.indices where datos.tareas[j].proyecto == id { datos.tareas[j].origen = proyectos[i].titulo }
        cambiaron()
    }

    public func borrar(proyecto id: UUID) {
        withAnimation(Movimiento.menu) {
            proyectoAbierto = nil
            proyectos.removeAll { $0.id == id }
            for i in datos.tareas.indices where datos.tareas[i].proyecto == id { datos.tareas[i].proyecto = nil }
            for i in eventos.indices where eventos[i].proyecto == id { eventos[i].proyecto = nil }
        }
        cambiaron()
    }

    // MARK: Calendario

    public func nuevoEvento(_ inicio: Date, minutos: Int = 60) {
        let e = Evento(titulo: "", inicio: inicio, fin: inicio.addingTimeInterval(Double(minutos) * 60))
        withAnimation(Movimiento.menu) { eventos.append(e); tareaAbierta = nil; eventoEditado = e.id }
        cambiaron()
    }

    public func cambiar(evento id: UUID, _ accion: (inout Evento) -> Void) {
        guard let i = eventos.firstIndex(where: { $0.id == id }) else { return }
        accion(&eventos[i])
        if eventos[i].fin <= eventos[i].inicio { eventos[i].fin = eventos[i].inicio.addingTimeInterval(900) }
        cambiaron()
    }

    public func borrar(evento id: UUID) {
        withAnimation(Movimiento.menu) { eventoEditado = nil; eventos.removeAll { $0.id == id } }
        cambiaron()
    }

    // MARK: Time tracker

    public func alternarReloj(ahora: Date = Date()) {
        if tiempo.corriendo { tiempo.pausar(ahora: ahora) }
        else if tiempo.actual != nil { tiempo.seguir(ahora: ahora) }
        else { tiempo.iniciar(datos.tareas.first { !$0.hecha && !$0.titulo.isEmpty }?.titulo ?? "Trabajo", ahora: ahora) }
        guardar()
    }

    public func medir(_ titulo: String) {
        withAnimation(Movimiento.rebote) { tiempo.iniciar(titulo.isEmpty ? "Trabajo" : titulo, ahora: Date()) }
        guardar()
        web.avisar("Midiendo tiempo", detalle: titulo)
    }

    public func detenerReloj() {
        withAnimation(Movimiento.rebote) { tiempo.detener(ahora: Date()) }
        guardar()
    }

    public func borrar(registro id: UUID) {
        withAnimation(Movimiento.rebote) { tiempo.borrar(id) }
        guardar()
    }

    // MARK: Contadores de la barra

    func cambiaron() {
        contarTrabajo()
        guardar()
    }

    /// Cuando hay trabajo propio (cuenta real o la semilla de la prueba), el Overview sale de él.
    var hayTrabajoPropio: Bool { cuenta == .real || !proyectos.isEmpty || !eventos.isEmpty }

    func contarTrabajo(ahora: Date = Date()) {
        if hayTrabajoPropio { resumirTrabajo(ahora: ahora) }
        let pendientes = datos.tareas.filter { !$0.hecha && !$0.titulo.isEmpty }.count
        let hoy = eventos.filter { Calendar.current.isDate($0.inicio, inSameDayAs: ahora) }.count
        datos.contadores[Pagina.tareas.id] = pendientes > 0 ? "\(pendientes)" : nil
        datos.contadores[Pagina.calendario.id] = hoy > 0 ? "\(hoy) hoy" : nil
        datos.contadores[Pagina.proyectos.id] = proyectos.isEmpty ? nil : "\(proyectos.count)"
        let s = Int(tiempo.totalDelDia(ahora))
        datos.contadores[Pagina.timeTracker.id] = s >= 60 ? "\(s / 3600) h \(String(format: "%02d", s % 3600 / 60))" : nil
    }

    /// Cifras, proyectos y línea del día del Overview, calculados de las tareas, proyectos y eventos reales.
    func resumirTrabajo(ahora: Date) {
        let cal = Calendar.current
        datos.contarTareas()
        let f = DateFormatter(); f.locale = Locale(identifier: "es_MX"); f.dateFormat = "EEEE d 'de' MMMM"
        let dia = f.string(from: ahora).replacingOccurrences(of: ",", with: "")
        datos.fecha = dia.prefix(1).uppercased() + dia.dropFirst()
        let activas = datos.tareas.filter { !$0.titulo.isEmpty }
        datos.proyectos = proyectos.map { p in
            let ts = activas.filter { $0.proyecto == p.id }
            let salud = Plan.salud(p, tareas: ts, ahora: ahora)
            let alerta: String? = switch salud {
            case .atrasado: "Atrasado"
            case .enRiesgo: "En riesgo"
            case .porAprobar: "Aprobación"
            default: nil
            }
            return ResumenProyecto(p.nombre, p.cliente, Plan.avance(ts), alerta: alerta, bloqueado: salud == .atrasado)
        }
        let hoy = eventos.filter { cal.isDate($0.inicio, inSameDayAs: ahora) }.sorted { $0.inicio < $1.inicio }
        func hora(_ d: Date) -> Double { let c = cal.dateComponents([.hour, .minute], from: d); return Double(c.hour ?? 0) + Double(c.minute ?? 0) / 60 }
        datos.ahora = hora(ahora)
        datos.bloques = hoy.compactMap { ev in
            let i = max(9, hora(ev.inicio)), f = min(17, hora(ev.fin))
            return f > i ? BloqueDelDia(ev.titulo, i, f) : nil
        }
        let actual = hoy.first { $0.inicio <= ahora && ahora < $0.fin } ?? hoy.first { $0.inicio > ahora }
        datos.eventoActual = (actual?.titulo ?? "Nada más hoy", actual?.lugar ?? "")
        datos.reunionesTotal = hoy.count
        datos.reunionesHechas = hoy.filter { $0.fin <= ahora }.count
        datos.aprobacionesTotal = activas.filter { $0.estado == .enRevision }.count
        datos.aprobacionesHechas = 0
        let tonos: [(UInt32, UInt32)] = [(0x6B99D9, 0x3361A6), (0x9E998F, 0x615E57), (0x4D73B2, 0x214073), (0xB2AD9E, 0x736E61), (0x80B8F2, 0x4080CC)]
        datos.contactos = empresa.hilos.sorted { ($0.ultimo?.fecha ?? .distantPast) > ($1.ultimo?.fecha ?? .distantPast) }.prefix(5).enumerated()
            .map { Contacto($1.nombre, $1.noLeidos, tonos[$0 % tonos.count], esAgentico: $1.agente != nil) }
        if let a = empresa.agentes.first(where: { $0.estado == .trabajando || $0.estado == .espera }) {
            datos.agente = AgenteTrabajando(titulo: a.nombre, paso: 0, pasos: 0, accion: a.tareaActual.isEmpty ? a.rol : a.tareaActual, esperaPermiso: a.estado == .espera)
        }
        // Ventas por día: lo cobrado en los últimos 7 días.
        let dias = (0..<7).map { cal.date(byAdding: .day, value: $0 - 6, to: ahora)! }
        let abre = DateFormatter(); abre.locale = Locale(identifier: "es_MX"); abre.dateFormat = "EEEEE"
        datos.ventasPorDia = dias.map { d in (abre.string(from: d).capitalized, empresa.facturas.filter { $0.estado == .pagada && ($0.pagadaEl.map { cal.isDate($0, inSameDayAs: d) } ?? false) }.reduce(0) { $0 + $1.monto }) }
        datos.ventasTotal = datos.ventasPorDia.reduce(0) { $0 + $1.valor }
        datos.ventasNota = "cobrado en 7 días"
        let sin = empresa.hilos.reduce(0) { $0 + $1.noLeidos }
        datos.contadores[Pagina.mensajes.id] = sin > 0 ? "\(sin)" : nil
        let trab = empresa.agentes.filter { $0.estado == .trabajando }.count
        datos.contadores[Pagina.agentes.id] = trab > 0 ? "\(trab) trabajando" : nil
        datos.contadores[Pagina.clientes.id] = empresa.clientes.isEmpty ? nil : "\(empresa.clientes.count)"
        datos.contadores[Pagina.proyectosEmpresa.id] = proyectos.isEmpty ? nil : "\(proyectos.count)"
        datos.notificaciones = sin + empresa.agentes.filter { $0.estado == .espera }.count + Finanzas.vencidas(empresa.facturas, ahora: ahora)
    }
}
