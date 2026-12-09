import SwiftUI
import Observation
import Nucleo
import Diseno

/// Estado del Chat Interface: motor local, proyectos (carpetas), conversaciones, llaves y superficies web.
@MainActor @Observable
public final class EstadoChat {
    public struct Resumen: Identifiable, Equatable {
        public var id: String
        public var titulo: String
        public var carpeta: String
        public var actualizada: Date
        public var fijada = false
    }

    public let motor = Motor()
    public private(set) var config = ConfigChat()
    public private(set) var sesiones: [Resumen] = []
    public private(set) var conteo: [String: Int] = [:]
    public var sesionActual: String?
    /// Página del Chat Interface que se ve (chat, proyectos, biblioteca, programadas o artefactos).
    public var pagina = "chat"
    /// Página o cliente abierto dentro de esa vista, y la ruta abierta en la Biblioteca del OS.
    public var foco = ""
    public var focoBiblioteca = ""
    public var terminalAbierta = false
    public var filtro = ""
    @ObservationIgnored public lazy var chat = SuperficieWeb(pagina: "chat.html")
    @ObservationIgnored public lazy var ajustes = SuperficieWeb(pagina: "chat.html?vista=ajustes")
    @ObservationIgnored public lazy var biblioteca = SuperficieWeb(pagina: "chat.html?vista=biblioteca-os")
    @ObservationIgnored weak var app: EstadoApp?
    @ObservationIgnored private let archivo: URL?
    @ObservationIgnored private var arrancado = false
    /// Escena de fidelidad: no se recarga del motor.
    @ObservationIgnored public var demo = false
    /// Al arrancar, abrir la conversación más reciente del proyecto (escena de captura y primer uso).
    @ObservationIgnored public var abrirUltima = false

    public let cuenta: Cuenta

    public init(archivo: URL?, cuenta: Cuenta = .prueba, carpetaMotor: URL? = nil) {
        self.archivo = archivo
        self.cuenta = cuenta
        motor.carpetaDatos = carpetaMotor?.path
        if let archivo, let d = try? Data(contentsOf: archivo), let c = try? JSONDecoder().decode(ConfigChat.self, from: d) { config = c }
        if config.motor == nil { config.motor = try? JSONSerialization.data(withJSONObject: ConfigChat.motorInicial(para: cuenta)) }
    }

    public var proyecto: ConfigChat.Proyecto? { config.proyectos.first { $0.ruta == config.proyectoActual } }

    /// Lanza el motor y conecta las superficies (una vez).
    public func arrancar() {
        guard !arrancado else { return }
        arrancado = true
        motor.alArrancar = { [weak self] in Task { await self?.configurarMotor(); await self?.recargar() } }
        motor.alEvento = { [weak self] sesion, e in self?.evento(sesion, e) }
        for (s, vista) in [(chat, "chat"), (ajustes, "ajustes"), (biblioteca, "biblioteca-os")] {
            s.alRecibir = { [weak self, weak s] tipo, d in if let s { self?.web(tipo, d, desde: s) } }
            s.alEstarLista = { [weak self, weak s] in
                guard let self, let s else { return }
                s.enviar("acento", ["valor": Apariencia.shared.acento.rawValue])
                s.enviar("contexto", ["vista": vista, "persona": self.cuenta == .real ? self.app?.persona.nombre ?? "" : "", "cuenta": self.cuenta.rawValue])
                self.app?.enviarPerfil()
                guard !self.demo else { return }
                self.mandarConfig(a: s)
                if vista == "chat" { self.mandarAbrir() }
            }
            _ = s.vista
            // Si la página avisó antes de que hubiera quien escuchara, se le contesta ahora.
            if s.lista { s.alEstarLista?() }
        }
        motor.arrancar()
    }

    // MARK: Configuración y llaves

    @ObservationIgnored var servidor: [String: String]?

    var motorJSON: [String: Any] {
        guard let d = config.motor, var o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return ConfigChat.motorInicial(para: cuenta) }
        if o["clientes"] == nil { o["clientes"] = cuenta.clientesIniciales }
        // Una carpeta de la Biblioteca con CONTEXTO.md es un cliente.
        var clientes = o["clientes"] as? [String] ?? []
        let carpetas = (try? FileManager.default.contentsOfDirectory(atPath: raizContextos.path)) ?? []
        for n in carpetas.sorted() where FileManager.default.fileExists(atPath: raizContextos.appendingPathComponent("\(n)/CONTEXTO.md").path) {
            if !clientes.contains(where: { ConfigChat.nombreSeguro($0).localizedCaseInsensitiveCompare(n) == .orderedSame }) { clientes.append(n) }
        }
        o["clientes"] = clientes
        return o
    }

    /// Junta la configuración con las llaves del Llavero y se la manda al motor (solo por stdin).
    func configurarMotor() async {
        let nombres = ((motorJSON["proveedores"] as? [[String: Any]]) ?? []).compactMap { ($0["id"] as? String).map { "proveedor:\($0)" } }
            + ((motorJSON["mcp"] as? [[String: Any]]) ?? []).flatMap { s in ((s["secretos"] as? [String]) ?? []).map { "mcp:\(s["nombre"] as? String ?? ""):\($0)" } }
        let llaves = await Llavero.leerVarias(nombres)
        var c = motorJSON
        let provs = (c["proveedores"] as? [[String: Any]]) ?? []
        c["proveedores"] = provs.map { p -> [String: Any] in
            var p = p
            if let id = p["id"] as? String, let llave = llaves["proveedor:\(id)"] { p["llave"] = llave }
            return p
        }
        c["mcp"] = conSecretos((c["mcp"] as? [[String: Any]]) ?? [])
        // La sesión del servidor: el motor pregunta por topes y datos privados, y reporta el uso.
        c["servidor"] = servidor ?? NSNull()
        c["contextos"] = raizContextos.path
        _ = try? await motor.pedir("configurar", c)
        mandarConfigATodas()
    }

    func conSecretos(_ servidores: [[String: Any]]) -> [[String: Any]] {
        servidores.map { s in
            var s = s
            let nombre = s["nombre"] as? String ?? ""
            var entorno = s["entorno"] as? [String: String] ?? [:], cabeceras = s["cabeceras"] as? [String: String] ?? [:]
            for v in (s["secretos"] as? [String]) ?? [] {
                guard let valor = Llavero.leer("mcp:\(nombre):\(v)") else { continue }
                if s["tipo"] as? String == "http" { cabeceras[v] = valor } else { entorno[v] = valor }
            }
            s["entorno"] = entorno; s["cabeceras"] = cabeceras
            return s
        }
    }

    func mandarConfigATodas() { mandarConfig(a: chat); mandarConfig(a: ajustes) }

    func mandarConfig(a s: SuperficieWeb) {
        Task {
            let vista = (try? await motor.pedir("proveedores.vista")) as? [String: Any] ?? [:]
            // La web recibe la configuración sin llaves y la vista del motor (solo «tieneLlave»).
            s.enviar("config", ["config": ReglasMotor.limpiar(motorJSON), "proveedores": vista["proveedores"] ?? [], "modelos": vista["modelos"] ?? []])
        }
    }

    /// El token de un servidor MCP (inicio de sesión) va al Llavero; la configuración solo lleva el nombre del secreto.
    func guardarSesionMCP(nombre: String, valor: String) {
        guard Llavero.guardar(valor, cuenta: "mcp:\(nombre):Authorization") else { return }
        var o = motorJSON
        var lista = (o["mcp"] as? [[String: Any]]) ?? []
        guard let i = lista.firstIndex(where: { $0["nombre"] as? String == nombre }) else { return }
        var secretos = (lista[i]["secretos"] as? [String]) ?? []
        if !secretos.contains("Authorization") { secretos.append("Authorization") }
        lista[i]["secretos"] = secretos; lista[i]["activo"] = true
        o["mcp"] = lista
        if let d = try? JSONSerialization.data(withJSONObject: o) { fijar(motor: d); mandarConfigATodas() }
        app?.web.avisar("Sesión iniciada en \(nombre)", detalle: "Ya puedes probar la conexión")
    }

    func fijar(motor datos: Data) { config.motor = datos; guardar(); Task { await configurarMotor() } }

    func guardar() {
        guard let archivo else { return }
        try? FileManager.default.createDirectory(at: archivo.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? JSONEncoder().encode(config).write(to: archivo, options: [.atomic])
    }

    public func pedirLlave(cuenta: String, titulo: String, detalle: String) {
        guard let cuenta = ReglasMotor.cuenta(cuenta) else { return }
        Plataforma.pedirSecreto(titulo: titulo, detalle: detalle) { [weak self] valor in
            guard let valor, !valor.isEmpty else { return }
            Llavero.guardar(valor.trimmingCharacters(in: .whitespacesAndNewlines), cuenta: cuenta)
            Task { await self?.configurarMotor() }
            self?.app?.web.avisar("Llave guardada en el Llavero", detalle: titulo)
        }
    }

    // MARK: Proyectos y conversaciones

    /// Carpetas de contexto: <raíz>/<Cliente>/CONTEXTO.md y <raíz>/<Cliente>/<Proyecto>/CONTEXTO.md.
    var raizContextos: URL {
        FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent("Documents/Inherent labs\(cuenta == .real ? "" : " (prueba)")", isDirectory: true)
    }

    /// Crea (si falta) el archivo de contexto de una carpeta con su plantilla.
    private func contexto(en carpeta: URL, titulo: String, puntos: [String]) -> URL? {
        let archivo = carpeta.appendingPathComponent("CONTEXTO.md")
        do {
            try FileManager.default.createDirectory(at: carpeta, withIntermediateDirectories: true)
            if !FileManager.default.fileExists(atPath: archivo.path) {
                let texto = "# \(titulo)\n\nEscribe aquí lo que el asistente debe saber siempre.\n\n" + puntos.map { "- \($0): " }.joined(separator: "\n") + "\n"
                try texto.write(to: archivo, atomically: true, encoding: .utf8)
            }
        } catch { app?.web.avisar("No se pudo crear el contexto", detalle: carpeta.path); return nil }
        return archivo
    }

    private func contextoCliente(_ cliente: String) -> URL? {
        let n = ConfigChat.nombreSeguro(cliente)
        guard !n.isEmpty else { return nil }
        return contexto(en: raizContextos.appendingPathComponent(n, isDirectory: true), titulo: "Cliente: \(cliente)",
                        puntos: ["Qué hace", "Público", "Tono y marca", "Objetivos", "Restricciones"])
    }

    public func crearProyecto(cliente: String, nombre: String) {
        let n = ConfigChat.nombreSeguro(nombre)
        guard !n.isEmpty, let c = contextoCliente(cliente) else { return }
        let carpeta = c.deletingLastPathComponent().appendingPathComponent(n, isDirectory: true).standardizedFileURL
        guard contexto(en: carpeta, titulo: "Proyecto: \(nombre) (\(cliente))",
                       puntos: ["Objetivo", "Entregables", "Fechas", "Equipo", "Estado"]) != nil else { return }
        if !config.proyectos.contains(where: { $0.ruta == carpeta.path }) {
            config.proyectos.insert(.init(ruta: carpeta.path, nombre: nombre, cliente: cliente), at: 0)
        }
        config.proyectoActual = carpeta.path
        guardar()
        sesionActual = nil
        mandarAbrir()
        Task { await recargar() }
    }

    func abrirContexto(cliente: String, proyecto ruta: String?) {
        if let ruta, config.proyectos.contains(where: { $0.ruta == ruta }) {
            let carpeta = URL(fileURLWithPath: ruta)
            if let a = contexto(en: carpeta, titulo: "Proyecto: \(carpeta.lastPathComponent)", puntos: ["Objetivo", "Entregables", "Fechas", "Equipo", "Estado"]) { Plataforma.abrir(archivo: a.path) }
        } else if let a = contextoCliente(cliente) { Plataforma.abrir(archivo: a.path) }
    }

    /// Instrucciones que el asistente lee siempre: las de la empresa y las personales.
    func abrirInstrucciones(_ cual: String) {
        let empresa = cual == "EMPRESA"
        let archivo = raizContextos.appendingPathComponent(empresa ? "EMPRESA.md" : "PERSONAL.md")
        do {
            try FileManager.default.createDirectory(at: raizContextos, withIntermediateDirectories: true)
            if !FileManager.default.fileExists(atPath: archivo.path) {
                let texto = empresa
                    ? "# Inherent labs\n\nLo que el asistente debe saber siempre de la empresa.\n\n- Qué hacemos: \n- Servicios y productos: \n- Clientes ideales: \n- Tono: \n- Reglas: \n"
                    : "# Mis instrucciones\n\nCómo quiero que trabaje el asistente conmigo.\n\n- Quién soy: \n- Cómo respondo mejor: \n- Qué evitar: \n"
                try texto.write(to: archivo, atomically: true, encoding: .utf8)
            }
            Plataforma.abrir(archivo: archivo.path)
        } catch { app?.web.avisar("No se pudo abrir las instrucciones", detalle: archivo.path) }
    }

    public func elegirCarpeta() {
        Plataforma.elegirCarpeta { [weak self] ruta in
            guard let self, let ruta else { return }
            guard ConfigChat.carpetaValida(ruta) else { self.app?.web.avisar("Elige una carpeta de proyecto", detalle: "No la raíz ni tu carpeta personal"); return }
            self.config.agregar(proyecto: ruta)
            self.guardar()
            self.sesionActual = nil
            self.mandarAbrir()
            Task { await self.recargar() }
        }
    }

    public func elegir(proyecto p: ConfigChat.Proyecto) {
        config.proyectoActual = p.ruta
        guardar()
        if sesionActual != nil { sesionActual = sesiones.first { $0.carpeta == p.ruta }?.id }
        mandarAbrir()
    }

    public func cambiar(acento a: Acento) {
        withAnimation(Movimiento.suave) { Apariencia.shared.acento = a }
        for s in [chat, ajustes, biblioteca] { s.enviar("acento", ["valor": a.rawValue]) }
        app?.web.enviar("acento", ["valor": a.rawValue])
    }

    /// Desde la barra lateral: cambia la página que muestra la web.
    public func ver(_ p: String, foco f: String = "") {
        pagina = p
        foco = f
        chat.enviar("ir", ["pagina": p, p == "proyecto" ? "cliente" : "doc": f])
        app?.cambiar(workspace: .chat)
    }

    public func nuevoChat() {
        ver("chat")
        foco = "nueva"
        sesionActual = nil
        config.proyectoActual = nil
        mandarAbrir()
        app?.cambiar(workspace: .chat)
    }

    public func renombrar(_ id: String, titulo: String) {
        let t = titulo.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return }
        Task { _ = try? await motor.pedir("sesion.renombrar", ["id": id, "titulo": t]); await recargar() }
    }

    public func fijar(_ id: String, _ si: Bool) {
        Task { _ = try? await motor.pedir("sesion.fijar", ["id": id, "fijada": si]); await recargar() }
    }

    public func abrir(_ id: String) {
        if pagina != "chat" { ver("chat") }
        foco = ""
        guard let s = sesiones.first(where: { $0.id == id }) else { return }
        let carpeta = config.proyectos.contains { $0.ruta == s.carpeta } ? s.carpeta : nil
        if carpeta != config.proyectoActual { config.proyectoActual = carpeta; guardar() }
        sesionActual = id
        mandarAbrir()
    }

    public func borrar(_ id: String) {
        Task {
            _ = try? await motor.pedir("sesion.borrar", ["id": id])
            if sesionActual == id { sesionActual = nil; mandarAbrir() }
            await recargar()
        }
    }

    func mandarAbrir() {
        guard !demo else { return }
        var d: [String: Any] = ["sesion": sesionActual ?? NSNull()]
        if let p = proyecto { d["proyecto"] = ["ruta": p.ruta, "nombre": p.nombre, "cliente": p.cliente ?? ""] }
        var lista = config.proyectos.map { ["ruta": $0.ruta, "nombre": $0.nombre, "cliente": $0.cliente ?? ""] }
        // Proyectos de la empresa que aún no tienen carpeta: se crea al elegirlos.
        for p in app?.datos.proyectos ?? [] where !config.proyectos.contains(where: { $0.cliente == p.cliente && $0.nombre == p.nombre }) {
            lista.append(["ruta": "", "nombre": p.nombre, "cliente": p.cliente])
        }
        d["proyectos"] = lista
        chat.enviar("abrir", d)
    }

    public var visibles: [Resumen] {
        // Recientes de todo: con carpeta de proyecto elegida, solo las suyas.
        let base = proyecto.map { p in sesiones.filter { $0.carpeta == p.ruta } } ?? sesiones
        return filtro.isEmpty ? base : sesiones.filter { $0.titulo.localizedCaseInsensitiveContains(filtro) }
    }

    func recargar() async {
        guard !demo else { return }
        guard let r = try? await motor.pedir("sesion.lista") as? [String: Any], let l = r["sesiones"] as? [[String: Any]] else { return }
        sesiones = l.compactMap { s in
            guard let id = s["id"] as? String, let c = s["carpeta"] as? String else { return nil }
            let t = (s["actualizada"] as? Double) ?? 0
            let fijada = (s["fijada"] as? Bool) ?? ((s["fijada"] as? Int) ?? 0 != 0)
            return Resumen(id: id, titulo: (s["titulo"] as? String) ?? "Nueva conversación", carpeta: c, actualizada: Date(timeIntervalSince1970: t / 1000), fijada: fijada)
        }
        conteo = Dictionary(grouping: sesiones, by: \.carpeta).mapValues(\.count)
        if abrirUltima, sesionActual == nil, let s = visibles.first { abrirUltima = false; abrir(s.id) }
    }

    // MARK: Motor → web

    /// Chats laterales (editar una app): reciben los eventos de su propia sesión.
    @ObservationIgnored public var oyentes: [String: ([String: Any]) -> Void] = [:]

    /// Nombre del primer proveedor listo (con llave o local) o nil si no hay modelo conectado.
    public func proveedorListo() async -> String? {
        guard let v = try? await motor.pedir("proveedores.vista") as? [String: Any], let l = v["proveedores"] as? [[String: Any]] else { return nil }
        return l.first { $0["listo"] as? Bool == true }?["nombre"] as? String
    }

    /// Abre una sesión «Preguntar» sin proyecto para un chat lateral y la escucha.
    public func sesionLateral(_ alEvento: @escaping ([String: Any]) -> Void) async throws -> String {
        let r = try await motor.pedir("sesion.crear", ["modo": "preguntar", "modelo": "auto"]) as? [String: Any]
        guard let id = r?["id"] as? String else { throw Motor.ErrorMotor.respuesta("No se pudo abrir la conversación") }
        oyentes[id] = alEvento
        return id
    }

    func evento(_ sesion: String?, _ e: [String: Any]) {
        if let sesion, let o = oyentes[sesion] { o(e); return }
        var d: [String: Any] = ["e": e]
        if let sesion { d["sesion"] = sesion }
        chat.enviar("evento", d)
        let tipo = e["tipo"] as? String
        if tipo == "usuario" || tipo == "listo" || tipo == "titulo" { Task { await recargar() } }
        if let tipo, tipo.hasPrefix("empleado.") { app?.recibir(empleado: e) }
        if tipo == "mcp.token", let nombre = e["nombre"] as? String, let valor = e["valor"] as? String { guardarSesionMCP(nombre: nombre, valor: valor) }
        if tipo == "programada.lista" {
            let nombre = e["nombre"] as? String ?? "Tarea programada"
            app?.web.avisar("Tarea lista: \(nombre)", detalle: "Está en tus chats")
            Plataforma.notificar(titulo: nombre, texto: "Tu tarea programada terminó.")
            Task { await recargar() }
        }
    }

    // MARK: Web → app

    func web(_ tipo: String, _ d: [String: Any], desde s: SuperficieWeb) {
        switch tipo {
        case "motor":
            guard let rid = d["rid"] as? Int, let comando = d["comando"] as? String else { return }
            guard ReglasMotor.acepta(comando: comando) else { s.enviar("respuesta", ["rid": rid, "ok": false, "error": "Comando no permitido"]); return }
            var datos = ReglasMotor.limpiar(d["datos"] ?? [:]) as? [String: Any] ?? [:]
            // La prueba de un servidor MCP se arma aquí, con sus secretos del Llavero (la web solo manda el nombre).
            if comando == "mcp.probar", let nombre = (datos["servidor"] as? [String: Any])?["nombre"] as? String,
               let conf = ((motorJSON["mcp"] as? [[String: Any]]) ?? []).first(where: { $0["nombre"] as? String == nombre }) {
                datos["servidor"] = conSecretos([conf])[0]
            }
            if comando == "sesion.enviar", let a = datos["adjuntos"] as? [[String: Any]] { datos["adjuntos"] = a.map(Documentos.convertir) }
            Task {
                do {
                    let r = try await motor.pedir(comando, datos)
                    s.enviar("respuesta", ["rid": rid, "ok": true, "datos": r])
                    if comando == "sesion.crear", let id = (r as? [String: Any])?["id"] as? String { sesionActual = id; await recargar() }
                } catch {
                    s.enviar("respuesta", ["rid": rid, "ok": false, "error": error.localizedDescription])
                }
            }
        case "config.guardar":
            guard let c = d["config"], let limpio = ReglasMotor.limpiar(c) as? [String: Any], let datos = try? JSONSerialization.data(withJSONObject: limpio) else { return }
            config.motor = datos
            guardar()
            Task { await configurarMotor() }
        case "llave.pedir":
            pedirLlave(cuenta: d["cuenta"] as? String ?? "", titulo: d["titulo"] as? String ?? "Llave", detalle: d["detalle"] as? String ?? "")
        case "llave.borrar":
            if let c = d["cuenta"] as? String, let cuenta = ReglasMotor.cuenta(c) { Llavero.borrar(cuenta); Task { await configurarMotor() } }
        case "cuenta.cambiar":
            if let c = (d["id"] as? String).flatMap(Cuenta.init) { app?.cambiar(cuenta: c) }
        case "carpeta.elegir":
            elegirCarpeta()
        case "terminal":
            withAnimation(Movimiento.suave) { terminalAbierta = d["abrir"] as? Bool ?? !terminalAbierta }
        case "abrir.archivo":
            if let r = d["ruta"] as? String, let base = proyecto?.ruta ?? sesiones.first(where: { $0.id == sesionActual })?.carpeta {
                let raiz = URL(fileURLWithPath: base).standardizedFileURL
                let abs = (r.hasPrefix("/") ? URL(fileURLWithPath: r) : raiz.appendingPathComponent(r)).standardizedFileURL.path
                if abs.hasPrefix(raiz.path + "/") { Plataforma.abrir(archivo: abs) }
            }
        case "guardar.archivo":
            if let n = d["nombre"] as? String, let t = d["texto"] as? String { Plataforma.guardar(texto: t, nombre: ConfigChat.nombreSeguro(n)) }
        case "proyecto.nuevo":
            if let c = d["cliente"] as? String, let n = d["nombre"] as? String { crearProyecto(cliente: c, nombre: n) }
        case "contexto.abrir":
            if let g = d["general"] as? String { abrirInstrucciones(g) }
            else if let c = d["cliente"] as? String { abrirContexto(cliente: c, proyecto: d["ruta"] as? String) }
        case "voz":
            guard d["activo"] as? Bool == true else { VozViva.shared.colgar(); return }
            hablar(sesion: d["sesion"] as? String, cliente: d["cliente"] as? String, privado: d["privado"] as? Bool ?? false, en: s)
        case "cuenta.abrirTerminal":
            // Solo estos comandos oficiales; se copian para que la persona los pegue y los corra.
            let permitidos = ["claude auth login", "codex login", "curl -fsSL https://claude.ai/install.sh | bash", "npm install -g @openai/codex"]
            if let c = d["comando"] as? String, permitidos.contains(c) { Plataforma.copiarYAbrirTerminal(c) }
        case "biblioteca.importar":
            Plataforma.elegirExportacion { [weak self] ruta in
                guard let self, let ruta else { return }
                Task { @MainActor in
                    do {
                        let r = try await self.motor.pedir("biblioteca.importar", ["origen": ruta]) as? [String: Any] ?? [:]
                        s.enviar("biblioteca.importada", ["paginas": r["paginas"] ?? 0, "omitidos": r["omitidos"] ?? 0, "carpeta": r["carpeta"] ?? ""])
                    } catch {
                        s.enviar("biblioteca.importada", ["error": error.localizedDescription])
                    }
                }
            }
        case "acento":
            if let a = Acento(rawValue: d["valor"] as? String ?? "") { cambiar(acento: a) }
        case "enlace.abrir":
            if let u = (d["url"] as? String).flatMap(URL.init(string:)), ["https", "http"].contains(u.scheme?.lowercased() ?? "") { Plataforma.abrir(enlace: u) }
        case "dictado":
            Dictado.shared.alternar(d["activo"] as? Bool ?? false, en: s)
        case "navegar":
            let id = d["id"] as? String ?? ""
            if id.hasPrefix("vista:") {
                let partes = id.dropFirst(6).split(separator: "|", maxSplits: 1).map(String.init)
                let donde = partes.count > 1 ? partes[1] : ""
                if s === biblioteca { focoBiblioteca = donde } else { pagina = partes.first ?? "chat"; foco = donde }
            }
            else if id.hasPrefix("usar:") { nuevoChat(); chat.enviar("modelo", ["ref": String(id.dropFirst(5))]) }
            else if id.hasPrefix("preguntar:") { nuevoChat(); chat.enviar("borrador", ["texto": String(id.dropFirst(10))]) }
            else if id.hasPrefix("abrir:") { let chatId = String(id.dropFirst(6)); Task { await recargar(); abrir(chatId) } }
            else if id == "chat:nuevo" { foco = "nueva"; sesionActual = nil; config.proyectoActual = nil; mandarAbrir() }
            else if id.hasPrefix("proyecto:"), let p = config.proyectos.first(where: { $0.ruta == String(id.dropFirst(9)) }) { elegir(proyecto: p) }
            else if id.hasPrefix("chat:") { sesionActual = String(id.dropFirst(5)); Task { await recargar() } }
            else if id.hasPrefix("ajustes:") {
                ajustes.enviar("contexto", ["vista": "ajustes", "seccion": String(id.dropFirst(8))])
                app?.ir(a: .ajustes)
            } else if let app, let p = (app.secciones.flatMap(\.paginas) + [.ajustes]).first(where: { $0.id == id }) { app.ir(a: p) }
        default: break
        }
    }

    // MARK: Voz

    private func hablar(sesion: String?, cliente: String?, privado: Bool, en s: SuperficieWeb) {
        let avisar: ([String: Any]) -> Void = { [weak s] d in s?.enviar("voz", d) }
        if privado { return avisar(["estado": "cerrada", "error": "La voz usa Google y este chat es privado. Usa el dictado: no sale de tu Mac."]) }
        guard let llave = Llavero.leer("proveedor:google") else {
            return avisar(["estado": "cerrada", "error": "La voz usa Google Gemini. Conecta tu llave en Ajustes › Modelos."])
        }
        var sistema = "Eres el asistente de Inherent labs en una conversación por voz. Habla en español natural, claro y breve; pregunta cuando falte algo. No inventes datos."
        // Datos vivos de la empresa: lo que está pasando hoy (cobros, tareas, agentes), para que la voz responda con contexto.
        if let app { sistema += "\n\n## Estado de la empresa ahora\n" + app.resumenParaAgentes() }
        var archivos = ["EMPRESA.md", "PERSONAL.md", "MEMORIA.md"]
        if let cliente, !cliente.isEmpty {
            let n = ConfigChat.nombreSeguro(cliente)
            archivos += ["\(n)/CONTEXTO.md", "\(n)/MEMORIA.md"]
            sistema += " Ahora trabajan sobre el cliente \(cliente)."
        }
        for a in archivos {
            if let t = try? String(contentsOf: raizContextos.appendingPathComponent(a), encoding: .utf8) { sistema += "\n\n## \(a)\n\(t.prefix(4000))" }
        }
        VozViva.shared.empezar(.init(llave: llave, sistema: sistema, sesion: sesion, cliente: cliente), avisar: avisar) { [weak self] pedido, mensajes in
            Task {
                guard let self else { return }
                var datos: [String: Any] = ["mensajes": mensajes, "cliente": pedido.cliente ?? NSNull()]
                if let id = pedido.sesion { datos["id"] = id }
                guard let r = try? await self.motor.pedir("sesion.anotar", datos) as? [String: Any], let id = r["id"] as? String else { return }
                await self.recargar()
                // Si la persona sigue en ese chat, se vuelve a cargar para mostrar lo hablado.
                if self.sesionActual == pedido.sesion { self.sesionActual = nil; self.mandarAbrir(); self.abrir(id) }
            }
        }
    }

    // MARK: Escena de fidelidad (R3)

    /// Para comparar con Figma: la conversación de R3 pasa por el mismo reductor de eventos que una real.
    public func escenaR3() {
        demo = true
        config.proyectos = [.init(ruta: "/tmp/Cerantola", nombre: "Cerantola · Contenido Q1"), .init(ruta: "/tmp/NAO", nombre: "NAO · Lanzamiento"), .init(ruta: "/tmp/AKAI", nombre: "AKAI · Outbound")]
        conteo = ["/tmp/Cerantola": 6, "/tmp/NAO": 3, "/tmp/AKAI": 2]
        config.proyectoActual = "/tmp/Cerantola"
        let eventos: [[String: Any]] = [
            ["tipo": "usuario", "texto": "Arma el calendario de enero para Cerantola con la Estrategia Q1 y deja los borradores en el Planificador."],
            ["tipo": "propuesta", "peticion": "p1", "texto": "Para armar el calendario de enero propongo activar", "agentes": [["nombre": "Marketing", "descripcion": ""], ["nombre": "Diseño gráfico", "descripcion": ""], ["nombre": "Posting", "descripcion": ""]]],
            ["tipo": "modelo", "nombre": "Kimi K3", "ref": "inherent:cp-kimi-k3"],
            ["tipo": "texto", "id": "m1", "agente": "de Marketing", "modelo": "Kimi K3", "texto": "Ya leí el brief y la Estrategia Q1. Propongo 3 pilares y 12 piezas. Para dejar los borradores en el Planificador necesito tu permiso."],
            ["tipo": "tareas", "lista": [["id": "1", "titulo": "Leer el brief y la Estrategia Q1", "estado": "completed"], ["id": "2", "titulo": "Proponer 3 pilares y 12 piezas", "estado": "completed"], ["id": "3", "titulo": "Crear los borradores en el Planificador", "estado": "in_progress"], ["id": "4", "titulo": "Armar el shot list del rodaje", "estado": "pending"], ["id": "5", "titulo": "Asignar a Ana con fecha límite 12 dic", "estado": "pending"]]],
            ["tipo": "permiso", "peticion": "p2", "clase": "mcp", "herramienta": "mcp__planificador__crear_borradores", "titulo": "El agente quiere crear 12 publicaciones en el Planificador", "sub": "Cerantola · enero · quedan como borrador; nada se publica sin una persona", "resumen": ["Antes: enero sin piezas  ·  Después: 12 borradores en enero", "0 publicaciones  ·  se puede deshacer"], "entrada": ["cliente": "Cerantola", "mes": "enero", "piezas": 12]],
        ]
        chat.enviar("demo", ["eventos": eventos, "proyecto": ["ruta": "/tmp/Cerantola", "nombre": "Cerantola · Contenido Q1"], "titulo": "Calendario de enero"])
        sesiones = [
            .init(id: "d1", titulo: "Calendario de enero", carpeta: "/tmp/Cerantola", actualizada: .now),
            .init(id: "d2", titulo: "Outbound AKAI", carpeta: "/tmp/Cerantola", actualizada: .now.addingTimeInterval(-86400)),
            .init(id: "d3", titulo: "Brief NAO", carpeta: "/tmp/Cerantola", actualizada: .now.addingTimeInterval(-86400 * 2)),
            .init(id: "d4", titulo: "Stories Cerantola", carpeta: "/tmp/Cerantola", actualizada: .now.addingTimeInterval(-86400 * 5)),
            .init(id: "d5", titulo: "Resumen semanal", carpeta: "/tmp/Cerantola", actualizada: .now.addingTimeInterval(-86400 * 7)),
        ]
        sesionActual = "d1"
    }
}
