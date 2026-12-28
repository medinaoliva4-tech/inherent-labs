import SwiftUI
import Nucleo
import Interfaz

/// Inherent labs para iPhone: el mismo estado y las mismas páginas que en la Mac, con el cascarón de teléfono.
@main
struct InherentLabsiPhone: App {
    @State private var sesion = Sesion()
    var body: some Scene {
        WindowGroup {
            CascaronMovil(menuAbierto: sesion.escena == "menu")
                .environment(sesion.estado)
                .id(sesion.estado.cuenta)
        }
    }
}

@MainActor @Observable
final class Sesion {
    private(set) var estado: EstadoApp
    /// Solo para las capturas automáticas: `--escena productos --cuenta prueba`.
    let escena: String?
    private let cuentas = Cuentas(base: FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Inherent labs"))

    init() {
        let args = ProcessInfo.processInfo.arguments
        func valor(_ k: String) -> String? { args.firstIndex(of: k).flatMap { args.count > $0 + 1 ? args[$0 + 1] : nil } }
        escena = valor("--escena")
        try? cuentas.migrar()
        estado = Self.nuevo(cuentas, valor("--cuenta").flatMap(Cuenta.init) ?? cuentas.activa)
        escuchar()
        if let escena { estado.preparar(escena: escena) }
    }

    private static func nuevo(_ cuentas: Cuentas, _ c: Cuenta) -> EstadoApp {
        EstadoApp(cuenta: c, almacen: Almacen(url: cuentas.estado(c)),
                  chat: EstadoChat(archivo: cuentas.chat(c), cuenta: c, carpetaMotor: cuentas.motor(c)))
    }

    private func escuchar() {
        estado.alCambiarCuenta = { [weak self] c in
            guard let self else { return }
            try? cuentas.elegir(c)
            estado = Self.nuevo(cuentas, c)
            escuchar()
        }
    }
}
