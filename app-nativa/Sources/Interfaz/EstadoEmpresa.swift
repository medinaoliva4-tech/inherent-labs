import SwiftUI
import Nucleo
import Diseno

/// Lo de la empresa que conecta las páginas: mensajes con personas y agentes, agentes que trabajan,
/// clientes, facturas, gastos y ventas. Todo se guarda con el resto del estado.
extension EstadoApp {
    // MARK: Mensajes

    public func hilo(_ id: UUID?) -> Hilo? { id.flatMap { i in empresa.hilos.first { $0.id == i } } }
    public func agente(_ id: UUID?) -> AgenteIA? { id.flatMap { i in empresa.agentes.first { $0.id == i } } }
    public func cliente(_ id: UUID?) -> Cliente? { id.flatMap { i in empresa.clientes.first { $0.id == i } } }

    public func abrir(hilo id: UUID) {
        if let i = empresa.hilos.firstIndex(where: { $0.id == id }) { empresa.hilos[i].noLeidos = 0 }
        hiloAbierto = id; guardar()
    }

    /// Un hilo con la persona o el agente; si no existe lo crea.
    @discardableResult public func hilo(con nombre: String, agente: UUID? = nil) -> UUID {
        if let h = empresa.hilos.first(where: { $0.nombre == nombre && $0.agente == agente }) { return h.id }
        let h = Hilo(nombre: nombre, agente: agente)
        empresa.hilos.insert(h, at: 0); guardar(); return h.id
    }

    // MARK: Grupos, chats de cliente, notas de voz y llamadas

    /// Grupo con personas y agentes (como los equipos de Grok Bot, hasta 6 agentes).
    @discardableResult public func nuevoGrupo(nombre: String, personas: [String], agentes: [UUID], cliente: UUID? = nil) -> UUID {
        var h = Hilo(nombre: nombre.isEmpty ? "Grupo nuevo" : nombre)
        h.tipo = cliente == nil ? .grupo : .cliente; h.personas = personas; h.agentes = Array(agentes.prefix(6)); h.cliente = cliente
        h.mensajes = [MensajeHilo(autor: "Sistema", texto: "\(persona.nombre) creó el grupo.")]
        withAnimation(Movimiento.suave) { empresa.hilos.insert(h, at: 0) }; guardar(); abrir(hilo: h.id); return h.id
    }

    /// Chat con un cliente: uno solo por cliente, y reúne a quien lleva la cuenta.
    @discardableResult public func chat(con c: Cliente) -> UUID {
        if let h = empresa.hilos.first(where: { $0.cliente == c.id }) { abrir(hilo: h.id); return h.id }
        return nuevoGrupo(nombre: c.nombre, personas: [c.nombre], agentes: [], cliente: c.id)
    }

    public func integrantes(de h: Hilo) -> [String] {
        var n: [String] = []
        if h.agente != nil, let a = agente(h.agente) { n.append(a.nombre) }
        n += h.personas ?? []; n += (h.agentes ?? []).compactMap { agente($0)?.nombre }
        return n
    }

    /// Manda una nota de voz. Se pasa a texto en el equipo; si el hilo es con un agente (o nombra a uno), responde.
    public func enviar(nota archivo: String, segundos: Double, a id: UUID) {
        guard let i = empresa.hilos.firstIndex(where: { $0.id == id }) else { return }
        let m = MensajeHilo(autor: persona.nombre, texto: "Nota de voz", vozSegundos: segundos, audio: archivo)
        withAnimation(Movimiento.suave) { empresa.hilos[i].mensajes.append(m) }; guardar()
        Task { @MainActor in
            guard let t = await Notas.transcribir(archivo), !t.isEmpty, let hi = empresa.hilos.firstIndex(where: { $0.id == id }), let mi = empresa.hilos[hi].mensajes.firstIndex(where: { $0.id == m.id }) else { return }
            empresa.hilos[hi].mensajes[mi].texto = t; guardar()
            despachar(t, en: id)
        }
    }

    /// Llamada de voz con un agente (con el modelo conectado). Entre personas hace falta el servidor.
    public func llamar(hilo id: UUID) {
        guard llamada == nil || llamada?.estado == .terminada, let h = hilo(id) else { return }
        guard let aid = h.agente ?? h.agentes?.first, let a = agente(aid) else { web.avisar("Llamada entre personas", detalle: "Se activa cuando la app esté conectada al servidor."); return }
        if a.estado == .pausado { web.avisar("\(a.nombre) está en pausa", detalle: "Reactívalo para llamarle."); return }
        let l = LlamadaVoz(app: self, hilo: id, agente: aid, nombre: a.nombre)
        llamada = l; l.empezar()
    }

    func registrarLlamada(hilo id: UUID, duracion: String, lineas: [String]) {
        guard let i = empresa.hilos.firstIndex(where: { $0.id == id }) else { return }
        empresa.hilos[i].mensajes.append(MensajeHilo(autor: persona.nombre, texto: (["Llamada · \(duracion)"] + lineas).joined(separator: "\n"), esLlamada: true)); guardar()
    }

    /// Quién responde a un mensaje: el agente del hilo directo, o el agente nombrado con @ en un grupo.
    private func despachar(_ t: String, en id: UUID) {
        guard let h = hilo(id) else { return }
        let contexto = h.esGrupo ? "Conversación del grupo «\(h.nombre)» (últimos mensajes):\n" + h.mensajes.suffix(8).map { "\($0.autor): \($0.texto)" }.joined(separator: "\n") + "\nResponde solo a lo último que se te pidió.\n" : ""
        if let a = h.agente { ejecutar(agente: a, instruccion: contexto + t, hilo: id); return }
        let candidatos = h.esGrupo ? (h.agentes ?? []).compactMap { agente($0) } : empresa.agentes
        for a in candidatos where t.localizedCaseInsensitiveContains("@\(a.nombre)") {
            ejecutar(agente: a.id, instruccion: contexto + t.replacingOccurrences(of: "@\(a.nombre)", with: "", options: .caseInsensitive), hilo: id)
        }
    }

    public func enviar(mensaje texto: String, a id: UUID) {
        let t = texto.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty, let i = empresa.hilos.firstIndex(where: { $0.id == id }) else { return }
        withAnimation(Movimiento.suave) { empresa.hilos[i].mensajes.append(MensajeHilo(autor: persona.nombre, texto: t)) }
        guardar()
        despachar(t, en: id)
    }

    /// Un mensaje se vuelve tarea; si el hilo es con un agente, queda a su cargo y empieza.
    public func convertirEnTarea(mensaje mid: UUID, en hid: UUID) {
        guard let hi = empresa.hilos.firstIndex(where: { $0.id == hid }), let mi = empresa.hilos[hi].mensajes.firstIndex(where: { $0.id == mid }) else { return }
        let h = empresa.hilos[hi], m = h.mensajes[mi]
        let titulo = String(m.texto.prefix(80))
        var t = Tarea(titulo: titulo, origen: "Mensaje de \(m.autor)", responsable: h.agente != nil ? h.nombre : persona.nombre, fecha: nil)
        t.notas = m.texto
        withAnimation(Movimiento.rebote) { datos.tareas.insert(t, at: 0) }
        empresa.hilos[hi].mensajes[mi].tarea = t.id
        cambiaron()
        web.avisar("Tarea creada", detalle: titulo)
        if let a = h.agente { ejecutar(agente: a, instruccion: "Haz esta tarea: \(m.texto)", hilo: hid, tarea: t.id) }
    }

    // MARK: Agentes

    public func cambiar(agente id: UUID, _ f: (inout AgenteIA) -> Void) {
        guard let i = empresa.agentes.firstIndex(where: { $0.id == id }) else { return }
        f(&empresa.agentes[i]); guardar()
    }

    public func nuevoAgente() {
        var a = AgenteIA(nombre: "Agente nuevo", rol: "Describe qué hace")
        a.avatar = AvatarAgente.al_azar()
        withAnimation(Movimiento.rebote) { empresa.agentes.insert(a, at: 0); agenteAbierto = a.id; agenteNuevo = a.id }
        guardar()
    }

    public func borrar(agente id: UUID) {
        withAnimation(Movimiento.menu) { agenteAbierto = nil; empresa.agentes.removeAll { $0.id == id }; empresa.hilos.removeAll { $0.agente == id } }
        guardar()
    }

    /// Le pregunta al modelo conectado y entrega el texto al terminar. Si no hay modelo, `fin` recibe `nil` y el motivo.
    func consultar(_ contexto: String, fin: @escaping @MainActor (String?, String?) -> Void) {
        Task { @MainActor in
            guard await chat.proveedorListo() != nil else { fin(nil, "No hay un modelo conectado. Conéctalo en Ajustes › Modelos."); return }
            var texto = "", sesion: String?, cerrado = false
            let cerrar = { [weak self] (error: String?) in
                guard !cerrado, let self else { return }
                cerrado = true
                if let s = sesion { self.chat.oyentes[s] = nil }
                fin(error == nil && !texto.isEmpty ? texto : nil, error ?? (texto.isEmpty ? "El modelo no respondió." : nil))
            }
            do {
                sesion = try await chat.sesionLateral { ev in
                    switch ev["tipo"] as? String ?? "" {
                    case "delta": texto += ev["texto"] as? String ?? ""
                    case "texto": texto = ev["texto"] as? String ?? texto
                    case "error": cerrar(ev["texto"] as? String ?? "El modelo no respondió")
                    case "listo", "fin": cerrar(nil)
                    default: break
                    }
                }
                _ = try await chat.motor.pedir("sesion.enviar", ["id": sesion!, "texto": contexto])
            } catch { cerrar(error.localizedDescription) }
        }
    }

    private func registrar(_ agente: UUID, corrida: UUID, _ f: (inout Corrida) -> Void) {
        cambiar(agente: agente) { a in
            var cs = a.corridas ?? []
            if let i = cs.firstIndex(where: { $0.id == corrida }) { f(&cs[i]) }
            a.corridas = cs
        }
    }

    /// Pone a trabajar a un agente con el modelo conectado. Respeta pausa, permiso vigente y tope de gasto. Cada corrida queda
    /// con sus pasos; si el agente pide aprobación, la corrida espera a una persona.
    public func ejecutar(agente id: UUID, instruccion: String, hilo hid: UUID? = nil, tarea tid: UUID? = nil, origen: String? = nil) {
        guard let a = agente(id) else { return }
        let hilo = hid ?? hilo(con: a.nombre, agente: id)
        func decir(_ t: String) {
            guard let hi = empresa.hilos.firstIndex(where: { $0.id == hilo }) else { return }
            empresa.hilos[hi].mensajes.append(MensajeHilo(autor: a.nombre, texto: t, tarea: tid)); guardar()
        }
        if a.estado == .pausado { decir("Estoy en pausa. Reactívame en Agentes para seguir."); return }
        if !a.permisoVigente { decir("Mi permiso venció. Renuévalo en Agentes para que pueda seguir."); return }
        if a.superoTope { decir("Llegué al tope del mes (US$ \(Int(a.topeMensual))). Súbelo en Agentes para que siga."); return }
        guard !agenteEjecutando.contains(id) else { decir("Sigo con lo anterior; termino y sigo con esto."); return }
        agenteEjecutando.insert(id)
        var corrida = Corrida(titulo: String(instruccion.prefix(70)), origen: origen ?? (tid != nil ? "Tarea" : "Mensaje"), tarea: tid)
        corrida.pasos = [PasoAgente(.pensamiento, "Leyó la petición y el contexto de la empresa")]
        let cid = corrida.id
        cambiar(agente: id) { $0.estado = .trabajando; $0.tareaActual = String(instruccion.prefix(80)); $0.corridas = [corrida] + ($0.corridas ?? []) }
        if let tid { cambiar(tid) { $0.estado = .enCurso } }
        let contexto = """
        Eres «\(a.nombre)», agente de Inherent labs. Rol: \(a.rol). Departamento: \(a.departamento). Instrucciones: \(a.instrucciones)
        Herramientas que puedes pedir: \(a.herramientas.joined(separator: ", ")). Responde en español, breve y concreto.
        Contexto de la empresa: \(resumenParaAgentes())
        Petición: \(instruccion)
        """
        registrar(id, corrida: cid) { $0.pasos.append(PasoAgente(.herramienta, "Pidió respuesta al modelo conectado")) }
        consultar(contexto) { [weak self] texto, error in
            guard let self else { return }
            self.agenteEjecutando.remove(id)
            let hecho = texto != nil
            decir(texto ?? error ?? "No pude responder.")
            let espera = hecho && a.pideAprobacion
            self.registrar(id, corrida: cid) {
                $0.pasos.append(PasoAgente(hecho ? .respuesta : .error, texto ?? error ?? "Sin respuesta"))
                $0.estado = hecho ? (espera ? .espera : .lista) : .error; $0.fin = Date()
            }
            self.cambiar(agente: id) {
                $0.estado = espera ? .espera : .libre; $0.tareaActual = espera ? $0.tareaActual : ""
                $0.bitacora.insert(Actividad(hecho ? "Respondió: \(instruccion.prefix(60))" : "Falló: \(error ?? "sin respuesta")"), at: 0)
            }
            if let tid, hecho { self.cambiar(tid) { $0.estado = a.pideAprobacion ? .enRevision : .terminada } }
            if let hi = self.empresa.hilos.firstIndex(where: { $0.id == hilo }), self.hiloAbierto != hilo { self.empresa.hilos[hi].noLeidos += 1; self.guardar() }
        }
    }

    /// Una persona aprueba o rechaza lo que entregó un agente.
    public func decidir(corrida cid: UUID, de aid: UUID, aprueba: Bool) {
        registrar(aid, corrida: cid) { $0.estado = aprueba ? .aprobada : .rechazada }
        guard let c = agente(aid)?.corridas?.first(where: { $0.id == cid }) else { return }
        if let t = c.tarea { mover(tarea: t, a: aprueba ? .terminada : .enCurso) }
        cambiar(agente: aid) { a in
            if !(a.corridas ?? []).contains(where: { $0.estado == .espera }) { a.estado = .libre; a.tareaActual = "" }
            a.bitacora.insert(Actividad(aprueba ? "Aprobada: \(c.titulo)" : "Rechazada: \(c.titulo)"), at: 0)
        }
    }

    /// Todo lo que espera a una persona: entregas de agentes por aprobar, errores y facturas por recordar.
    public struct Pendiente: Identifiable { public var id: UUID; public var agente: UUID; public var corrida: Corrida }
    public var porAprobar: [Pendiente] { empresa.agentes.flatMap { a in (a.corridas ?? []).filter { $0.estado == .espera }.map { Pendiente(id: $0.id, agente: a.id, corrida: $0) } } }
    public var conError: [Pendiente] { empresa.agentes.flatMap { a in (a.corridas ?? []).filter { $0.estado == .error }.map { Pendiente(id: $0.id, agente: a.id, corrida: $0) } } }

    // MARK: Resumir y explicar (como @grok: pedir desde el contexto)

    /// Resumen corto de un hilo. Con modelo lo escribe el modelo; sin modelo, deja lo esencial de los últimos mensajes.
    public func resumir(hilo id: UUID, alTerminar: @escaping @MainActor (String) -> Void) {
        guard let h = hilo(id), !h.mensajes.isEmpty else { alTerminar("No hay nada que resumir."); return }
        let texto = h.mensajes.suffix(30).map { "\($0.autor): \($0.texto)" }.joined(separator: "\n")
        consultar("Resume en 3 líneas, en español, esta conversación y di qué quedó pendiente:\n\(texto)") { r, _ in
            alTerminar(r ?? "Últimos mensajes:\n" + h.mensajes.suffix(3).map { "• \($0.autor): \($0.texto)" }.joined(separator: "\n"))
        }
    }

    public func explicar(_ texto: String, alTerminar: @escaping @MainActor (String) -> Void) {
        consultar("Explica de forma simple, en español y en pocas líneas, qué significa esto y qué conviene hacer:\n\(texto)") { r, e in alTerminar(r ?? (e ?? "No pude explicarlo.")) }
    }

    /// El agente aprobado por una persona: su tarea pasa a terminada y él queda libre.
    public func aprobar(agente id: UUID) {
        guard let a = agente(id) else { return }
        for c in a.corridas ?? [] where c.estado == .espera { decidir(corrida: c.id, de: id, aprueba: true) }
        for t in datos.tareas where t.responsable == a.nombre && t.estado == .enRevision { mover(tarea: t.id, a: .terminada) }
        cambiar(agente: id) { $0.estado = .libre; $0.tareaActual = "" }
    }

    func resumenParaAgentes() -> String {
        let ahora = Date()
        let pend = datos.tareas.filter { !$0.hecha && !$0.titulo.isEmpty }.prefix(8).map(\.titulo).joined(separator: "; ")
        let cl = empresa.clientes.filter { $0.etapa == .activo }.map(\.nombre).joined(separator: ", ")
        let venc = empresa.facturas.filter { Finanzas.estadoReal($0, ahora: ahora) == "Vencida" }.map { "\($0.numero) \(cliente($0.cliente)?.nombre ?? "") \(dinero($0.monto))" }.joined(separator: "; ")
        let ag = empresa.agentes.map { "\($0.nombre) (\($0.estado.rawValue))" }.joined(separator: ", ")
        return "hoy es \(PaginaMensajes.hora(ahora)). Clientes activos: \(cl.isEmpty ? "ninguno" : cl). Tareas pendientes: \(pend.isEmpty ? "ninguna" : pend). Por cobrar \(dinero(Finanzas.porCobrar(empresa.facturas))); vencido: \(venc.isEmpty ? "nada" : venc). Cobrado del mes \(dinero(Finanzas.cobrado(empresa.facturas, mes: ahora))). Agentes: \(ag.isEmpty ? "ninguno" : ag)."
    }

    /// Ejecuta una programada ahora (la hora real la lleva el servidor).
    public func correr(programada p: Programada, de id: UUID) {
        ejecutar(agente: id, instruccion: p.instruccion, origen: "Programada")
    }

    // MARK: Clientes

    public func nuevoCliente() {
        let c = Cliente(nombre: "Cliente nuevo", etapa: .prospecto)
        withAnimation(Movimiento.rebote) { empresa.clientes.insert(c, at: 0); clienteAbierto = c.id }
        guardar()
    }
    public func cambiar(cliente id: UUID, _ f: (inout Cliente) -> Void) {
        guard let i = empresa.clientes.firstIndex(where: { $0.id == id }) else { return }
        f(&empresa.clientes[i]); guardar()
    }
    public func borrar(cliente id: UUID) {
        withAnimation(Movimiento.menu) { clienteAbierto = nil; empresa.clientes.removeAll { $0.id == id } }
        for i in empresa.facturas.indices where empresa.facturas[i].cliente == id { empresa.facturas[i].cliente = nil }
        guardar()
    }
    public func proyectos(de c: Cliente) -> [Proyecto] { proyectos.filter { $0.cliente.lowercased() == c.nombre.lowercased() } }
    public func facturas(de c: Cliente) -> [Factura] { empresa.facturas.filter { $0.cliente == c.id } }
    /// Horas medidas en las tareas de los proyectos del cliente.
    public func horas(de c: Cliente) -> Double {
        let titulos = Set(datos.tareas.filter { t in proyectos(de: c).contains { $0.id == t.proyecto } }.map(\.titulo))
        return tiempo.registros.filter { titulos.contains($0.tarea) }.reduce(0) { $0 + $1.segundos(hasta: Date()) } / 3600
    }
    /// Un proyecto nuevo ya atado al cliente.
    public func nuevoProyecto(de c: Cliente) {
        let p = Proyecto(nombre: "Proyecto de \(c.nombre)", cliente: c.nombre, responsable: persona.nombre, vence: Calendar.current.date(byAdding: .day, value: 30, to: Date()))
        withAnimation(Movimiento.rebote) { proyectos.insert(p, at: 0) }
        cambiaron(); ir(a: .proyectos); proyectoAbierto = p.id
    }

    // MARK: Finanzas

    @discardableResult public func nuevaFactura(cliente: UUID?, concepto: String, monto: Double) -> UUID {
        var f = Factura(numero: Finanzas.siguienteNumero(empresa.facturas), cliente: cliente, concepto: concepto, monto: monto)
        f.estado = .enviada
        withAnimation(Movimiento.rebote) { empresa.facturas.insert(f, at: 0) }
        guardar(); return f.id
    }
    public func marcarPagada(_ id: UUID) {
        guard let i = empresa.facturas.firstIndex(where: { $0.id == id }) else { return }
        withAnimation(Movimiento.rebote) { empresa.facturas[i].estado = .pagada; empresa.facturas[i].pagadaEl = Date() }
        guardar(); web.avisar("Cobro registrado", detalle: empresa.facturas[i].numero)
    }
    public func anular(factura id: UUID) {
        guard let i = empresa.facturas.firstIndex(where: { $0.id == id }) else { return }
        withAnimation(Movimiento.suave) { empresa.facturas[i].estado = .anulada }; guardar()
    }
    public func marcarIncobrable(_ id: UUID) {
        guard let i = empresa.facturas.firstIndex(where: { $0.id == id }) else { return }
        withAnimation(Movimiento.suave) { empresa.facturas[i].estado = .incobrable }; guardar()
    }

    /// Guarda el link de cobro de una factura (lo crea el servidor con Recurrente o Stripe; también se puede pegar a mano).
    public func fijarEnlace(_ id: UUID, url: String, proveedor: ProveedorPago) {
        guard let i = empresa.facturas.firstIndex(where: { $0.id == id }) else { return }
        empresa.facturas[i].enlace = url; empresa.facturas[i].proveedor = proveedor; guardar()
    }

    /// Recordatorios fijos (−7, −1, +1, +7 días del vencimiento): deja el aviso en Mensajes y no repite el mismo día.
    @discardableResult public func recordarCobros(ahora: Date = Date()) -> Int {
        var n = 0
        for i in empresa.facturas.indices {
            guard let motivo = Finanzas.recordatorio(empresa.facturas[i], ahora: ahora) else { continue }
            let f = empresa.facturas[i]
            let hilo = hilo(con: "Cobros", agente: nil)
            if let hi = empresa.hilos.firstIndex(where: { $0.id == hilo }) {
                empresa.hilos[hi].mensajes.append(MensajeHilo(autor: "Cobros", texto: "\(f.numero) · \(cliente(f.cliente)?.nombre ?? "") \(motivo) (\(dinero(f.monto))).")); empresa.hilos[hi].noLeidos += 1
            }
            empresa.facturas[i].ultimoRecordatorio = ahora; n += 1
        }
        if n > 0 { guardar() }
        return n
    }

    public func emitirIgualas() {
        for c in Finanzas.igualasPendientes(empresa.clientes, empresa.facturas, mes: Date()) { nuevaFactura(cliente: c.id, concepto: "Iguala · \(c.nombre)", monto: c.iguala) }
    }
    public func agregarGasto(_ concepto: String, _ monto: Double, categoria: String, cliente: UUID? = nil) {
        withAnimation(Movimiento.rebote) { empresa.gastos.insert(Gasto(concepto: concepto, monto: monto, categoria: categoria, cliente: cliente), at: 0) }
        guardar()
    }
    public func quitar(gasto id: UUID) { withAnimation(Movimiento.suave) { empresa.gastos.removeAll { $0.id == id } }; guardar() }

    // MARK: Ventas

    public func nuevaOportunidad(_ titulo: String, valor: Double, cliente: UUID? = nil) {
        withAnimation(Movimiento.rebote) { empresa.oportunidades.insert(Oportunidad(titulo: titulo, cliente: cliente, valor: valor), at: 0) }
        guardar()
    }
    /// Al ganar una oportunidad se factura el anticipo y, si el cliente era prospecto, pasa a activo.
    public func mover(oportunidad id: UUID, a etapa: EtapaVenta) {
        guard let i = empresa.oportunidades.firstIndex(where: { $0.id == id }), empresa.oportunidades[i].etapa != etapa else { return }
        withAnimation(Movimiento.rebote) { empresa.oportunidades[i].etapa = etapa }
        if etapa == .ganada, let cid = empresa.oportunidades[i].cliente {
            cambiar(cliente: cid) { if $0.etapa == .prospecto { $0.etapa = .activo } }
            web.avisar("Venta ganada", detalle: empresa.oportunidades[i].titulo)
        }
        guardar()
    }
    public func borrar(oportunidad id: UUID) { withAnimation(Movimiento.suave) { empresa.oportunidades.removeAll { $0.id == id } }; guardar() }
}
