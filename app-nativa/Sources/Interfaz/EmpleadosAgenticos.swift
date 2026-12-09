import SwiftUI
import Nucleo
import Diseno

/// Una skill de un directorio abierto (skills.sh): se instala bajándola de su repositorio en GitHub.
public struct SkillRemota: Identifiable, Equatable, Sendable {
    public var id: String { fuente + "/" + skillId }
    public let skillId: String, nombre: String, fuente: String, instalaciones: Int
}

/// Servidor MCP del registro oficial.
public struct ServidorMCP: Identifiable, Equatable, Sendable {
    public var id: String { nombre }
    public let nombre: String, descripcion: String, url: String?
}

extension EstadoApp {
    // MARK: Formalizar con IA

    /// Convierte lo que la persona describió en identidad, misión y rutinas sugeridas.
    public func formalizar(agente id: UUID, fin: @escaping @MainActor (String?) -> Void) {
        guard let a = agente(id), let d = a.empleado?.descripcion, d.trimmingCharacters(in: .whitespacesAndNewlines).count > 8 else { fin("Cuéntame primero qué quieres que haga."); return }
        let pedido = """
        Eres quien redacta las fichas de puesto de una empresa pequeña. La persona describió a un empleado agéntico (una IA que trabaja sola, sin que se le pida cada cosa).
        Descripción: «\(d)»
        Empresa y estado actual: \(resumenParaAgentes())
        Responde SOLO con un objeto JSON (sin texto antes ni después, sin bloques de código) con estas claves:
        "nombre": nombre corto y humano (1-2 palabras),
        "rol": una frase de lo que hace,
        "departamento": uno de Marketing, Ventas, Finanzas, Operaciones, Cuentas, Dirección,
        "identidad": 120-220 palabras en segunda persona («Eres…»): quién es, cómo habla, qué valora, qué nunca hace, cómo decide cuando duda, cómo escala a una persona. Concreto, no genérico,
        "mision": una frase medible de lo que debe lograr,
        "skills": hasta 4 palabras clave de skills útiles para buscar en un directorio (en inglés),
        "rutinas": entre 1 y 3 objetos {"nombre","instruccion" (qué hace cada vez, en una o dos frases),"cadencia" ("diaria"|"habiles"|"semanal"|"cada"),"hora":"HH:MM","dia":0-6,"minutos":60-1440}
        """
        consultar(pedido) { [weak self] r, error in
            guard let self else { return }
            guard let r, let o = Self.json(r) else { fin(error ?? "No pude armar la ficha. Inténtalo otra vez."); return }
            self.cambiar(agente: id) { a in
                if let n = o["nombre"] as? String, !n.isEmpty { a.nombre = n }
                if let n = o["rol"] as? String { a.rol = n }
                if let n = o["departamento"] as? String { a.departamento = n }
                if let n = o["identidad"] as? String { a.instrucciones = n }
                var p = a.empleado ?? PerfilEmpleado()
                if let n = o["mision"] as? String { p.mision = n }
                p.sugeridas = (o["skills"] as? [String]) ?? []
                if let rs = o["rutinas"] as? [[String: Any]] {
                    p.rutinas = rs.prefix(3).compactMap { x in
                        guard let n = x["nombre"] as? String, let i = x["instruccion"] as? String else { return nil }
                        let cad = ["diaria", "habiles", "semanal", "cada"].contains(x["cadencia"] as? String ?? "") ? x["cadencia"] as! String : "diaria"
                        let hora = (x["hora"] as? String).flatMap { $0.range(of: #"^\d{2}:\d{2}$"#, options: .regularExpression) != nil ? $0 : nil } ?? "09:00"
                        return Rutina(nombre: n, instruccion: i, cadencia: cad, hora: hora, dia: (x["dia"] as? Int) ?? 1, minutos: max(60, (x["minutos"] as? Int) ?? 120))
                    }
                }
                a.empleado = p
            }
            fin(nil)
        }
    }

    static func json(_ t: String) -> [String: Any]? {
        guard let i = t.firstIndex(of: "{"), let j = t.lastIndex(of: "}"), i < j else { return nil }
        return (try? JSONSerialization.jsonObject(with: Data(t[i...j].utf8))) as? [String: Any]
    }

    // MARK: Contratar (llevarlo al motor)

    /// Manda la definición y las rutinas al motor, que las corre solo mientras la app esté abierta.
    public func contratar(agente id: UUID) {
        guard let a = agente(id), let p = a.empleado else { return }
        let rutinas: [[String: Any]] = p.rutinas.map { ["nombre": $0.nombre, "instruccion": $0.instruccion, "cadencia": $0.cadencia, "hora": $0.hora, "dia": $0.dia, "minutos": $0.minutos, "activa": $0.activa] }
        let def: [String: Any] = ["id": id.uuidString, "nombre": a.nombre, "rol": a.rol, "identidad": a.instrucciones, "mision": p.mision, "skills": p.skills, "autonomia": p.autonomia, "pausado": p.pausado]
        escribirEstadoEmpresa(); mantenerDespierto()
        Task { @MainActor in
            _ = try? await chat.motor.pedir("empleado.guardar", ["def": def, "rutinas": rutinas])
            await refrescarEmpleado(id)
        }
    }

    /// Mientras haya empleados con rutinas activas, el Mac no se duerme solo (si no, no trabajan de noche).
    public func mantenerDespierto() {
        #if os(macOS)
        let hay = empresa.agentes.contains { $0.empleado != nil && $0.empleado?.pausado == false }
        if hay, Self.actividad == nil { Self.actividad = ProcessInfo.processInfo.beginActivity(options: [.idleSystemSleepDisabled, .suddenTerminationDisabled], reason: "Empleados agénticos trabajando") }
        else if !hay, let a = Self.actividad { ProcessInfo.processInfo.endActivity(a); Self.actividad = nil }
        #endif
    }
    nonisolated(unsafe) static var actividad: NSObjectProtocol?

    public func refrescarEmpleado(_ id: UUID) async {
        guard let r = try? await chat.motor.pedir("empleado.estado", ["id": id.uuidString]) as? [String: Any], let lista = r["rutinas"] as? [[String: Any]] else { return }
        cambiar(agente: id) { a in
            guard var p = a.empleado else { return }
            p.propias = lista.filter { ($0["creadaPor"] as? String) == "empleado" }.map { x in
                var r = Rutina(nombre: x["nombre"] as? String ?? "Rutina", instruccion: x["instruccion"] as? String ?? "", cadencia: x["cadencia"] as? String ?? "diaria", hora: x["hora"] as? String ?? "09:00", dia: x["dia"] as? Int ?? 1, minutos: x["minutos"] as? Int ?? 120, activa: x["activa"] as? Bool ?? true)
                if let i = (x["id"] as? String).flatMap(UUID.init) { r.id = i }
                return r
            }
            a.empleado = p
        }
    }

    public func revisarAhora(agente id: UUID) {
        guard agente(id)?.empleado != nil else { return }
        Task { @MainActor in _ = try? await chat.motor.pedir("empleado.latir", ["id": id.uuidString]) }
    }

    public func pausar(empleado id: UUID, _ pausado: Bool) {
        cambiar(agente: id) { $0.empleado?.pausado = pausado }; mantenerDespierto()
        Task { @MainActor in _ = try? await chat.motor.pedir("empleado.pausar", ["id": id.uuidString, "pausado": pausado]); await refrescarEmpleado(id) }
    }

    public func aprobar(rutina r: Rutina) { Task { @MainActor in _ = try? await chat.motor.pedir("empleado.aprobarRutina", ["id": r.id.uuidString]); for a in empresa.agentes where a.empleado != nil { await refrescarEmpleado(a.id) } } }

    /// El estado de la empresa en la Biblioteca: lo primero que lee un empleado al despertar.
    public func escribirEstadoEmpresa() {
        let url = chat.raizContextos.appendingPathComponent("ESTADO-EMPRESA.md")
        try? FileManager.default.createDirectory(at: chat.raizContextos, withIntermediateDirectories: true)
        try? ("# Estado de la empresa\n\n" + resumenParaAgentes() + "\n").write(to: url, atomically: true, encoding: .utf8)
    }

    /// Lo que un empleado hace por su cuenta: avisar, pedir una tarea, proponer una rutina.
    public func recibir(empleado e: [String: Any]) {
        guard let tipo = e["tipo"] as? String, let id = (e["empleado"] as? String).flatMap(UUID.init), let a = agente(id) else { return }
        switch tipo {
        case "empleado.avisar":
            let t = e["texto"] as? String ?? ""
            let h = hilo(con: a.nombre, agente: id)
            if let i = empresa.hilos.firstIndex(where: { $0.id == h }) {
                empresa.hilos[i].mensajes.append(MensajeHilo(autor: a.nombre, texto: t)); empresa.hilos[i].noLeidos += 1; guardar()
            }
            Plataforma.notificar(titulo: a.nombre, texto: t)
            web.avisar(a.nombre, detalle: t)
        case "empleado.tarea":
            var t = Tarea(titulo: e["titulo"] as? String ?? "Tarea", origen: "Pedida por \(a.nombre)", responsable: persona.nombre)
            t.estado = .porHacer; datos.tareas.insert(t, at: 0); cambiaron()
            web.avisar("\(a.nombre) te dejó una tarea", detalle: t.titulo)
        case "empleado.rutinas":
            Task { @MainActor in await refrescarEmpleado(id) }
            if e["propuesta"] as? Bool == true { web.avisar("\(a.nombre) propone una rutina", detalle: e["rutina"] as? String) }
        default: break
        }
    }

    // MARK: Skills

    public func skillsInstaladas() async -> [[String: Any]] {
        ((try? await chat.motor.pedir("skills.lista")) as? [String: Any])?["skills"] as? [[String: Any]] ?? []
    }

    public func instalar(skill id: String, texto: String) async throws {
        _ = try await chat.motor.pedir("skills.guardar", ["id": id, "texto": texto])
    }

    /// skills.sh: directorio abierto, sin clave (API no documentada: si cambia, la búsqueda avisa).
    public static func buscarSkills(_ q: String) async throws -> [SkillRemota] {
        var c = URLComponents(string: "https://skills.sh/api/search")!
        c.queryItems = [URLQueryItem(name: "q", value: q), URLQueryItem(name: "limit", value: "20")]
        let (d, _) = try await URLSession.shared.data(from: c.url!)
        guard let o = try JSONSerialization.jsonObject(with: d) as? [String: Any], let l = o["skills"] as? [[String: Any]] else { throw URLError(.cannotParseResponse) }
        return l.compactMap { x in
            guard let sid = x["skillId"] as? String, let src = x["source"] as? String else { return nil }
            return SkillRemota(skillId: sid, nombre: x["name"] as? String ?? sid, fuente: src, instalaciones: x["installs"] as? Int ?? 0)
        }
    }

    /// Baja el SKILL.md del repositorio: busca su carpeta en el árbol (cambia según el repositorio).
    public static func traerSkill(_ s: SkillRemota) async throws -> String {
        let (d, _) = try await URLSession.shared.data(from: URL(string: "https://api.github.com/repos/\(s.fuente)/git/trees/HEAD?recursive=1")!)
        guard let o = try JSONSerialization.jsonObject(with: d) as? [String: Any], let arbol = o["tree"] as? [[String: Any]],
              let ruta = arbol.compactMap({ $0["path"] as? String }).first(where: { $0.hasSuffix("/\(s.skillId)/SKILL.md") || $0 == "\(s.skillId)/SKILL.md" }) else { throw URLError(.fileDoesNotExist) }
        let (t, _) = try await URLSession.shared.data(from: URL(string: "https://raw.githubusercontent.com/\(s.fuente)/HEAD/\(ruta)")!)
        guard let texto = String(data: t, encoding: .utf8) else { throw URLError(.cannotDecodeContentData) }
        return texto
    }

    // MARK: Herramientas (registro oficial de MCP)

    public static func buscarMCP(_ q: String) async throws -> [ServidorMCP] {
        var c = URLComponents(string: "https://registry.modelcontextprotocol.io/v0.1/servers")!
        c.queryItems = [URLQueryItem(name: "search", value: q), URLQueryItem(name: "version", value: "latest"), URLQueryItem(name: "limit", value: "15")]
        let (d, _) = try await URLSession.shared.data(from: c.url!)
        guard let o = try JSONSerialization.jsonObject(with: d) as? [String: Any], let l = o["servers"] as? [[String: Any]] else { throw URLError(.cannotParseResponse) }
        return l.compactMap { x in
            let s = (x["server"] as? [String: Any]) ?? x
            guard let n = s["name"] as? String else { return nil }
            let url = ((s["remotes"] as? [[String: Any]])?.first?["url"] as? String)
            return ServidorMCP(nombre: n, descripcion: s["description"] as? String ?? "", url: url)
        }
    }

    /// Lo deja en Conexiones (inactivo hasta que la persona lo pruebe y lo active en Ajustes).
    public func agregar(mcp s: ServidorMCP) {
        guard let url = s.url else { return }
        var o = chat.motorJSON
        var lista = (o["mcp"] as? [[String: Any]]) ?? []
        guard !lista.contains(where: { $0["url"] as? String == url }) else { return }
        lista.append(["nombre": String(s.nombre.split(separator: "/").last ?? "mcp"), "tipo": "http", "url": url, "activo": false])
        o["mcp"] = lista
        if let d = try? JSONSerialization.data(withJSONObject: o) { chat.fijar(motor: d) }
        web.avisar("Conexión agregada", detalle: "Pruébala y actívala en Ajustes › Conexiones")
    }
}
