import AppKit
import SwiftUI
import Nucleo
import Interfaz

// Inherent labs para Mac.
// Uso normal: abre la app.
// `--captura archivo.png [escena] [--tinte 0.9]`: abre la ventana real (con su vidrio), la captura y sale.
// Escenas: r1 (por defecto), r2, r11, r11b, r12, edicion, paleta, aviso, chat, marketing.

let args = CommandLine.arguments
func valor(_ k: String) -> String? { args.firstIndex(of: k).flatMap { args.count > $0 + 1 ? args[$0 + 1] : nil } }
let captura = valor("--captura")
let escena: String = {
    guard let i = args.firstIndex(of: "--captura"), args.count > i + 2, !args[i + 2].hasPrefix("--") else { return "r1" }
    return args[i + 2]
}()
if let t = valor("--tinte"), let v = Double(t) { MainActor.assumeIsolated { Fondo.opacidadTinte = v } }

/// En modo captura la ventana mide 1440 × 900 aunque la pantalla sea más chica (para compararla con Figma).
final class Ventana: NSWindow {
    var libre = false
    override func constrainFrameRect(_ r: NSRect, to s: NSScreen?) -> NSRect { libre ? r : super.constrainFrameRect(r, to: s) }
}

final class Delegado: NSObject, NSApplicationDelegate, NSWindowDelegate {
    var ventana: NSWindow!
    var estado: EstadoApp!
    var monitor: Any?
    var vista: NSHostingView<AnyView>!
    let cuentas = Cuentas(base: FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Inherent labs"))

    func applicationDidFinishLaunching(_ n: Notification) {
        MainActor.assumeIsolated { arrancar() }
    }

    @MainActor func arrancar() {
        try? cuentas.migrar()
        let pedida = valor("--cuenta").flatMap(Cuenta.init)
        estado = nuevoEstado(pedida ?? (captura == nil ? cuentas.activa : .prueba))

        let visible = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1440, height: 900)
        let tam = captura != nil ? tamCaptura : NSSize(width: min(1440, visible.width - 40), height: min(900, visible.height - 20))
        let v = Ventana(contentRect: NSRect(origin: .zero, size: tam),
                           styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        v.libre = captura != nil
        ventana = v
        ventana.titlebarAppearsTransparent = true
        ventana.titleVisibility = .hidden
        ventana.title = "Inherent labs"
        ventana.appearance = NSAppearance(named: .darkAqua)
        ventana.isOpaque = false
        ventana.backgroundColor = .clear
        ventana.minSize = args.contains("--movil") ? NSSize(width: 393, height: 600) : NSSize(width: 1000, height: 620)
        ventana.delegate = self
        ventana.acceptsMouseMovedEvents = true

        // Vidrio esmerilado de la ventana (detrás): el tinte #262624 casi opaco lo pone SwiftUI encima.
        let esmerilado = NSVisualEffectView()
        esmerilado.material = .underWindowBackground
        esmerilado.blendingMode = .behindWindow
        esmerilado.state = .active
        vista = NSHostingView(rootView: raiz())
        // La ventana manda sobre el tamaño; el contenido no la estira.
        vista.sizingOptions = []
        vista.translatesAutoresizingMaskIntoConstraints = false
        esmerilado.addSubview(vista)
        NSLayoutConstraint.activate([
            vista.leadingAnchor.constraint(equalTo: esmerilado.leadingAnchor), vista.trailingAnchor.constraint(equalTo: esmerilado.trailingAnchor),
            vista.topAnchor.constraint(equalTo: esmerilado.topAnchor), vista.bottomAnchor.constraint(equalTo: esmerilado.bottomAnchor),
        ])
        ventana.contentView = esmerilado
        ventana.center()
        controles(visibles: false)

        // Botones de la ventana: aparecen al acercarse a la esquina superior izquierda (el logo se aparta).
        monitor = NSEvent.addLocalMonitorForEvents(matching: [.mouseMoved]) { [weak self] ev in
            MainActor.assumeIsolated {
                guard let self, ev.window === self.ventana else { return }
                let p = ev.locationInWindow, alto = self.ventana.contentView?.bounds.height ?? 0
                let cerca = p.x < 150 && p.y > alto - 60
                if cerca != self.estado.controlesVentana { self.estado.controlesVentana = cerca; self.controles(visibles: cerca) }
            }
            return ev
        }

        menuPrincipal()
        if let captura {
            estado.preparar(escena: escena)
            ventana.setFrame(NSRect(origin: .zero, size: tamCaptura), display: true)
            ventana.orderFrontRegardless()
            let web = ["aviso", "paleta", "clics", "r3", "chat", "chat-real", "ajustes-modelos", "ajustes-conexiones", "ajustes-cuenta", "terminal", "chat-nuevo"].contains(escena)
            DispatchQueue.main.asyncAfter(deadline: .now() + 3.0) { [self] in
                if web { estado.preparar(escena: escena) }
                // Autoprueba de clics reales (pasan por la capa web): marca una tarea y abre el menú de la cuenta.
                if escena == "clics" { clic(311, 539); clic(136, 848) }
                if escena == "ajustes-conexiones" || escena == "ajustes-cuenta" { estado.chat.ajustes.enviar("contexto", ["vista": "ajustes", "seccion": String(escena.dropFirst(8)), "cuenta": estado.cuenta.rawValue]) }
                DispatchQueue.main.asyncAfter(deadline: .now() + (web ? 2.5 : 0)) { [self] in capturar(captura) }
            }
        } else {
            ventana.makeKeyAndOrderFront(nil)
            NSApp.activate()
            if args.contains("--flujo") { flujo() }
        }
    }

    /// `--tamano 1000x620` cambia el tamaño de la ventana en las capturas.
    var tamCaptura: NSSize {
        if args.contains("--movil") { return NSSize(width: 393, height: 852) }
        let p = (valor("--tamano") ?? "").split(separator: "x").compactMap { Double($0) }
        return p.count == 2 ? NSSize(width: p[0], height: p[1]) : NSSize(width: 1440, height: 900)
    }

    @MainActor func nuevoEstado(_ c: Cuenta) -> EstadoApp {
        let leeChat = captura == nil || valor("--cuenta") != nil || escena.hasPrefix("ajustes") || ["chat-real", "terminal", "chat-nuevo"].contains(escena)
        let e = EstadoApp(cuenta: c, almacen: captura == nil ? Almacen(url: cuentas.estado(c)) : nil,
                          chat: EstadoChat(archivo: leeChat ? cuentas.chat(c) : nil, cuenta: c, carpetaMotor: cuentas.motor(c)))
        e.alCambiarCuenta = { [weak self] nueva in DispatchQueue.main.async { MainActor.assumeIsolated { self?.abrir(cuenta: nueva) } } }
        return e
    }

    @MainActor func raiz() -> AnyView {
        // `--movil` (solo capturas): el cascarón de teléfono en una ventana de 393 × 852.
        if args.contains("--movil") { return AnyView(CascaronMovil(menuAbierto: escena == "menu").environment(estado).id(estado.cuenta)) }
        return AnyView(Cascaron().environment(estado).id(estado.cuenta))
    }

    /// Cambiar de cuenta: motor, estado y superficies web nuevos, para que nada se mezcle.
    @MainActor func abrir(cuenta c: Cuenta) {
        estado.chat.motor.detener()
        try? cuentas.elegir(c)
        estado = nuevoEstado(c)
        vista.rootView = raiz()
        controles(visibles: false)
    }

    /// Coloca los botones de la ventana a la altura del logo y los muestra u oculta con un fundido.
    @MainActor func controles(visibles: Bool) {
        for (i, t) in [NSWindow.ButtonType.closeButton, .miniaturizeButton, .zoomButton].enumerated() {
            guard let b = ventana.standardWindowButton(t) else { continue }
            if let sup = b.superview { b.setFrameOrigin(NSPoint(x: 28 + CGFloat(i) * 20, y: sup.bounds.height - 41)) }
            NSAnimationContext.runAnimationGroup { c in c.duration = 0.18; b.animator().alphaValue = visibles ? 1 : 0 }
        }
    }

    func windowDidResize(_ n: Notification) { MainActor.assumeIsolated { controles(visibles: estado.controlesVentana) } }

    /// Prueba de uso real (solo desarrollo, `--flujo`): nuevo chat, cliente, escribir, enviar, aprobar el permiso,
    /// cambiar de modelo y abrir la terminal, actuando sobre la interfaz como lo haría una persona.
    @MainActor func flujo() {
        let js = """
        (async () => {
          const esperar = (ms) => new Promise(r => setTimeout(r, ms))
          const hasta = async (f, ms = 120000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = f(); if (v) return v; await esperar(300) } }
          const escribir = (t) => { const a = document.querySelector('.compositor textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(a, t); a.dispatchEvent(new Event('input', { bubbles: true })) }
          const boton = (sel, texto) => [...document.querySelectorAll(sel)].find(b => !texto || b.textContent.includes(texto))
          window.__flujo = 'cliente'
          boton('.selector-pildora', 'Cliente').click(); await esperar(400)
          boton('.menu-selector .fila-menu', 'Cerantola').click(); await esperar(600)
          window.__flujo = 'enviar'
          escribir('Crea el archivo hola-desde-la-app.txt con el texto: funciona desde la app'); await esperar(500)
          document.querySelector('.compositor .enviar').click()
          const permitir = await hasta(() => boton('.permiso .boton.principal', 'Permitir'))
          window.__flujo = 'permiso'; await esperar(6000)
          permitir.click()
          await hasta(() => !document.querySelector('.enviar.detener') && document.querySelector('.meta-fin'))
          window.__flujo = 'modelo'; await esperar(3000)
          document.querySelector('.modelo-boton').click(); await esperar(800)
          const otro = await hasta(() => [...document.querySelectorAll('.selector .fila-menu')].find(b => /Minimax/i.test(b.textContent)), 5000)
          window.__flujo = 'selector'; await esperar(3000)
          if (otro) otro.click(); await esperar(600)
          escribir('Responde en una línea: ¿qué archivo creaste?'); await esperar(300)
          document.querySelector('.compositor .enviar').click()
          await hasta(() => document.querySelectorAll('.meta-fin').length >= 2)
          window.__flujo = 'listo'
        })()
        """
        DispatchQueue.main.asyncAfter(deadline: .now() + 3) { [self] in
            estado.cambiar(workspace: .chat)
            estado.chat.nuevoChat()
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [self] in estado.chat.chat.vista.evaluateJavaScript(js) }
            // La terminal se abre al final del flujo.
            DispatchQueue.main.asyncAfter(deadline: .now() + 90) { [self] in estado.chat.terminalAbierta = true }
        }
    }

    /// Clic sintético en coordenadas de Figma (origen arriba a la izquierda).
    @MainActor func clic(_ x: CGFloat, _ y: CGFloat) {
        let p = NSPoint(x: x, y: (ventana.contentView?.bounds.height ?? 900) - y)
        for t in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
            if let ev = NSEvent.mouseEvent(with: t, location: p, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: ventana.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1) {
                ventana.sendEvent(ev)
            }
        }
    }

    @MainActor func capturar(_ ruta: String) {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
        p.arguments = ["-x", "-o", "-l\(ventana.windowNumber)", ruta]
        try? p.run(); p.waitUntilExit()
        print(FileManager.default.fileExists(atPath: ruta) ? "captura: \(ruta)" : "captura: falló (¿permiso de grabación de pantalla?)")
        exit(p.terminationStatus)
    }

    @MainActor func menuPrincipal() {
        let menu = NSMenu()
        let app = NSMenuItem(), sub = NSMenu()
        sub.addItem(withTitle: "Acerca de Inherent labs", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        sub.addItem(.separator())
        sub.addItem(withTitle: "Ocultar Inherent labs", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        sub.addItem(withTitle: "Salir de Inherent labs", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        app.submenu = sub
        let edicion = NSMenuItem(), subE = NSMenu(title: "Edición")
        subE.addItem(withTitle: "Deshacer", action: Selector(("undo:")), keyEquivalent: "z")
        subE.addItem(withTitle: "Cortar", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        subE.addItem(withTitle: "Copiar", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        subE.addItem(withTitle: "Pegar", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        subE.addItem(withTitle: "Seleccionar todo", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        edicion.submenu = subE
        let ventanaItem = NSMenuItem(), subV = NSMenu(title: "Ventana")
        subV.addItem(withTitle: "Minimizar", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        subV.addItem(withTitle: "Cerrar", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        ventanaItem.submenu = subV
        [app, edicion, ventanaItem].forEach(menu.addItem)
        NSApp.mainMenu = menu
    }

    func applicationWillTerminate(_ n: Notification) { MainActor.assumeIsolated { estado.chat.motor.detener() } }

    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
}

MainActor.assumeIsolated {
    let app = NSApplication.shared
    app.setActivationPolicy(captura == nil ? .regular : .accessory)
    let d = Delegado()
    app.delegate = d
    withExtendedLifetime(d) { app.run() }
}
