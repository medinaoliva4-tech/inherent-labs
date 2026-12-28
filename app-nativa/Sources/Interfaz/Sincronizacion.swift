import SwiftUI
import Nucleo
import Diseno

/// Conexión con el servidor de la empresa: dirección, sesión (token en el Llavero) y estado de la sincronía.
@Observable @MainActor public final class EstadoSync {
    public var direccion: String = UserDefaults.standard.string(forKey: "sync.url") ?? ""
    public var conectado = false
    public var mensaje = ""
    public var ultima: Date?
    public var trabajando = false
    var libro = LibroSync()
    @ObservationIgnored var bucle: Task<Void, Never>?
    public init() {
        conectado = Llavero.leer("sync:token") != nil && URL(string: direccion) != nil
        if let d = try? Data(contentsOf: Self.archivoLibro), let l = try? JSONDecoder().decode(LibroSync.self, from: d) { libro = l }
    }
    static var archivoLibro: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Inherent labs/libro-sync.json")
    }
    func guardarLibro() {
        try? FileManager.default.createDirectory(at: Self.archivoLibro.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? JSONEncoder().encode(libro).write(to: Self.archivoLibro, options: .atomic)
    }
    var cliente: ClienteServidor? {
        guard let t = Llavero.leer("sync:token"), let u = URL(string: direccion), u.scheme == "https" || u.host == "127.0.0.1" || u.host == "localhost" else { return nil }
        return ClienteServidor(base: u, token: t)
    }
}

extension EstadoApp {
    /// Pide el enlace de acceso al correo de la persona.
    public func pedirEnlace(direccion: String, correo: String) async -> String? {
        guard let u = URL(string: direccion.trimmingCharacters(in: .whitespaces)), u.scheme == "https" || u.host == "127.0.0.1" || u.host == "localhost" else { return "La dirección debe empezar con https://" }
        do { try await ClienteServidor.pedirEnlace(base: u, correo: correo); sync.direccion = u.absoluteString; UserDefaults.standard.set(u.absoluteString, forKey: "sync.url"); return nil }
        catch { return error.localizedDescription }
    }

    /// Canjea el enlace del correo, guarda el token en el Llavero y empieza a sincronizar.
    public func entrar(enlace: String) async -> String? {
        guard let u = URL(string: sync.direccion) else { return "Falta la dirección del servidor." }
        do {
            let t = try await ClienteServidor.entrar(base: u, enlace: enlace)
            guard Llavero.guardar(t, cuenta: "sync:token") else { return "No se pudo guardar la sesión en el Llavero." }
            sync.conectado = true; iniciarSincronia(); return nil
        } catch { return error.localizedDescription }
    }

    public func salirDelServidor() {
        _ = Llavero.borrar("sync:token"); sync.bucle?.cancel(); sync.bucle = nil; sync.conectado = false; sync.mensaje = ""
    }

    /// Cada 30 s baja lo nuevo y sube lo cambiado; si no hay red, reintenta sin molestar.
    public func iniciarSincronia() {
        guard sync.conectado, sync.bucle == nil else { return }
        sync.bucle = Task { @MainActor [weak self] in
            while !Task.isCancelled {
                await self?.sincronizarAhora()
                try? await Task.sleep(for: .seconds(30))
            }
        }
    }

    private func estadoParaSync() -> Estado {
        Estado(tareas: datos.tareas, tiempo: tiempo, widgets: widgets, espacio: espacio.id, plegadas: Array(plegadas), dock: dock, organizacion: org, elementos: elementos, ajustesApps: ajustesApps, asignaciones: asignaciones, proyectos: proyectos, eventos: eventos, empresa: empresa)
    }

    public func sincronizarAhora() async {
        guard let c = sync.cliente, !sync.trabajando, cuenta == .real else { return }
        sync.trabajando = true; defer { sync.trabajando = false }
        do {
            let (docs, cursor) = try await c.jalar(desde: sync.libro.cursor)
            var est = estadoParaSync()
            let n = Sincronia.aplicar(docs, a: &est, libro: &sync.libro)
            sync.libro.cursor = cursor
            if n > 0 { datos.tareas = est.tareas; if let p = est.proyectos { proyectos = p }; if let ev = est.eventos { eventos = ev }; if let em = est.empresa { empresa = em }; guardar() }
            let subir = Sincronia.cambios(estadoParaSync(), libro: &sync.libro, ahora: Date(timeIntervalSince1970: Date().timeIntervalSince1970.rounded(.down)))
            let r = try await c.empujar(subir)
            sync.guardarLibro(); sync.ultima = Date()
            sync.mensaje = n + r.aceptados == 0 ? "Todo al día" : "Bajaron \(n), subieron \(r.aceptados)"
        } catch {
            sync.mensaje = error.localizedDescription
            if error.localizedDescription.contains("caducó") { sync.conectado = false; sync.bucle?.cancel(); sync.bucle = nil }
        }
    }
}

struct HojaServidor: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.dismiss) private var cerrar
    @State private var direccion = ""
    @State private var correo = ""
    @State private var enlace = ""
    @State private var enviado = false
    @State private var aviso: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Servidor de la empresa").texto(tam: 20, peso: 600)
            if e.sync.conectado {
                Text("Conectado a \(e.sync.direccion)").texto(.fila)
                Text(e.sync.mensaje.isEmpty ? "Sincronizando…" : e.sync.mensaje + (e.sync.ultima.map { " · " + PaginaMensajes.hora($0) } ?? "")).texto(.interfaz, Tono.texto3)
                HStack { Boton("Sincronizar ahora", estilo: .secundario) { Task { await e.sincronizarAhora() } }.fixedSize(); Boton("Salir del servidor", estilo: .secundario) { e.salirDelServidor() }.fixedSize() }
                if e.cuenta != .real { Text("La sincronía solo corre con tu cuenta real, no con la de prueba.").texto(.pequeno, Tono.naranja) }
            } else {
                TextField("https://tu-servidor", text: $direccion).textFieldStyle(.roundedBorder)
                TextField("Tu correo de la empresa", text: $correo).textFieldStyle(.roundedBorder)
                Boton("Mandarme el enlace de acceso", estilo: .principal) { Task { aviso = await e.pedirEnlace(direccion: direccion, correo: correo); enviado = aviso == nil } }.fixedSize()
                if enviado {
                    Text("Te llegó un enlace al correo. Pégalo aquí:").texto(.interfaz, Tono.texto2)
                    TextField("Enlace del correo", text: $enlace).textFieldStyle(.roundedBorder)
                    Boton("Entrar", icono: "check", estilo: .principal) { Task { aviso = await e.entrar(enlace: enlace); if aviso == nil { cerrar() } } }.fixedSize()
                }
            }
            if let aviso { Text(aviso).texto(.interfaz, Tono.naranja) }
            HStack { Spacer(); Boton("Cerrar", estilo: .secundario) { cerrar() }.fixedSize() }
        }
        .padding(22).frame(width: 440)
        .onAppear { direccion = e.sync.direccion }
    }
}
