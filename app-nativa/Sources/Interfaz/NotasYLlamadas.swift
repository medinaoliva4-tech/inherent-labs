import SwiftUI
import AVFoundation
import Speech
import Nucleo
import Diseno

/// Carpeta donde viven las notas de voz de la app.
enum CarpetaNotas {
    static var url: URL {
        let d = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("InherentLabs/notas-voz", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }
}

/// Graba y reproduce notas de voz (AAC) y las pasa a texto en el equipo, sin mandarlas a ningún servicio.
@MainActor @Observable
final class Notas: NSObject, AVAudioPlayerDelegate {
    static let shared = Notas()
    private(set) var grabando = false
    private(set) var segundos: Double = 0
    private(set) var reproduciendo: String?
    private var grabadora: AVAudioRecorder?
    private var reproductor: AVAudioPlayer?
    private var reloj: Timer?
    private var archivoActual: String?

    func empezar(avisar: @escaping (String) -> Void) {
        AVCaptureDevice.requestAccess(for: .audio) { ok in
            Task { @MainActor in
                guard ok else { return avisar("Permite el micrófono en Ajustes del Sistema › Privacidad › Micrófono.") }
                let nombre = "\(UUID().uuidString).m4a"
                let ajustes: [String: Any] = [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 22_050, AVNumberOfChannelsKey: 1, AVEncoderAudioQualityKey: AVAudioQuality.medium.rawValue]
                guard let g = try? AVAudioRecorder(url: CarpetaNotas.url.appendingPathComponent(nombre), settings: ajustes), g.record() else { return avisar("No se pudo abrir el micrófono.") }
                self.grabadora = g; self.archivoActual = nombre; self.grabando = true; self.segundos = 0
                self.reloj = Timer.scheduledTimer(withTimeInterval: 0.2, repeats: true) { _ in Task { @MainActor in self.segundos = self.grabadora?.currentTime ?? 0 } }
            }
        }
    }

    /// Termina la grabación. Devuelve el archivo y la duración, o nil si fue demasiado corta.
    func terminar(cancelar: Bool = false) -> (archivo: String, segundos: Double)? {
        reloj?.invalidate(); reloj = nil
        guard let g = grabadora, let a = archivoActual else { return nil }
        let dur = g.currentTime
        g.stop(); grabadora = nil; archivoActual = nil; grabando = false
        if cancelar || dur < 0.7 { try? FileManager.default.removeItem(at: CarpetaNotas.url.appendingPathComponent(a)); return nil }
        return (a, dur)
    }

    func reproducir(_ archivo: String) {
        if reproduciendo == archivo { reproductor?.stop(); reproduciendo = nil; return }
        reproductor?.stop()
        guard let p = try? AVAudioPlayer(contentsOf: CarpetaNotas.url.appendingPathComponent(archivo)) else { return }
        p.delegate = self; reproductor = p; reproduciendo = archivo; p.play()
    }
    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) { Task { @MainActor in self.reproduciendo = nil } }

    /// Texto de una nota de voz, en el equipo cuando se puede.
    static func transcribir(_ archivo: String) async -> String? {
        let estado = await withCheckedContinuation { c in SFSpeechRecognizer.requestAuthorization { c.resume(returning: $0) } }
        guard estado == .authorized, let r = SFSpeechRecognizer(locale: Locale(identifier: "es-MX")), r.isAvailable else { return nil }
        let p = SFSpeechURLRecognitionRequest(url: CarpetaNotas.url.appendingPathComponent(archivo))
        if r.supportsOnDeviceRecognition { p.requiresOnDeviceRecognition = true }
        return await withCheckedContinuation { c in
            var listo = false
            r.recognitionTask(with: p) { res, err in
                guard !listo else { return }
                if let res, res.isFinal { listo = true; c.resume(returning: res.bestTranscription.formattedString) }
                else if err != nil { listo = true; c.resume(returning: nil) }
            }
        }
    }
}

/// Llamada de voz con un agente: tú hablas, el equipo te transcribe, el modelo conectado responde y la respuesta se dice en voz alta.
/// Una persona a la vez habla (sin eco). Las llamadas entre personas necesitan el servidor y quedan para cuando esté conectado.
@MainActor @Observable
final class LlamadaVoz: NSObject, AVSpeechSynthesizerDelegate {
    enum Estado { case conectando, escuchando, pensando, hablando, terminada }
    struct Linea: Identifiable { let id = UUID(); let de: String; let texto: String }

    let hilo: UUID
    let agente: UUID
    let nombreAgente: String
    private(set) var estado: Estado = .conectando
    private(set) var lineas: [Linea] = []
    private(set) var parcial = ""
    private(set) var transcurrido = 0
    private(set) var aviso: String?
    var silenciada = false { didSet { if silenciada { detenerEscucha() } else if estado == .escuchando { escuchar() } } }
    private weak var app: EstadoApp?
    private let motor = AVAudioEngine()
    private var peticion: SFSpeechAudioBufferRecognitionRequest?
    private var tarea: SFSpeechRecognitionTask?
    private var reloj: Timer?
    private var silencio: Task<Void, Never>?
    private let voz = AVSpeechSynthesizer()
    private let reconocedor = SFSpeechRecognizer(locale: Locale(identifier: "es-MX"))

    init(app: EstadoApp, hilo: UUID, agente: UUID, nombre: String) {
        self.app = app; self.hilo = hilo; self.agente = agente; nombreAgente = nombre
        super.init(); voz.delegate = self
    }

    func empezar() {
        reloj = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in Task { @MainActor in self?.transcurrido += 1 } }
        SFSpeechRecognizer.requestAuthorization { est in
            Task { @MainActor in
                guard est == .authorized else { return self.fallar("Permite el reconocimiento de voz en Ajustes del Sistema › Privacidad.") }
                AVCaptureDevice.requestAccess(for: .audio) { ok in Task { @MainActor in ok ? self.saludar() : self.fallar("Permite el micrófono en Ajustes del Sistema › Privacidad › Micrófono.") } }
            }
        }
    }

    private func saludar() { decir("Hola, soy \(nombreAgente). ¿En qué te ayudo?") }

    private func fallar(_ m: String) { aviso = m; estado = .terminada }

    private func escuchar() {
        guard !silenciada, estado != .terminada, let reconocedor, reconocedor.isAvailable else { return }
        detenerEscucha()
        estado = .escuchando; parcial = ""
        let p = SFSpeechAudioBufferRecognitionRequest(); p.shouldReportPartialResults = true
        if reconocedor.supportsOnDeviceRecognition { p.requiresOnDeviceRecognition = true }
        peticion = p
        let entrada = motor.inputNode
        entrada.removeTap(onBus: 0)
        entrada.installTap(onBus: 0, bufferSize: 1024, format: entrada.outputFormat(forBus: 0)) { [weak p] b, _ in p?.append(b) }
        do { motor.prepare(); try motor.start() } catch { return fallar("No se pudo abrir el micrófono.") }
        tarea = reconocedor.recognitionTask(with: p) { [weak self] r, _ in
            guard let t = r?.bestTranscription.formattedString else { return }
            Task { @MainActor in
                guard let self, self.estado == .escuchando else { return }
                self.parcial = t
                // Cuando dejas de hablar ~1.3 s, se toma como turno.
                self.silencio?.cancel()
                self.silencio = Task { @MainActor in
                    try? await Task.sleep(nanoseconds: 1_300_000_000)
                    if !Task.isCancelled { self.turno(t) }
                }
            }
        }
    }

    private func detenerEscucha() {
        silencio?.cancel()
        if motor.isRunning { motor.stop(); motor.inputNode.removeTap(onBus: 0) }
        peticion?.endAudio(); peticion = nil; tarea?.cancel(); tarea = nil
    }

    private func turno(_ texto: String) {
        let t = texto.trimmingCharacters(in: .whitespacesAndNewlines)
        detenerEscucha(); parcial = ""
        guard !t.isEmpty, let app else { return escuchar() }
        lineas.append(Linea(de: app.persona.nombre, texto: t)); estado = .pensando
        guard let a = app.agente(agente) else { return }
        let contexto = """
        Estás en una llamada de voz con \(app.persona.nombre). Eres «\(a.nombre)», agente de Inherent labs. Rol: \(a.rol). Instrucciones: \(a.instrucciones)
        Contexto de la empresa: \(app.resumenParaAgentes())
        Conversación hasta ahora:
        \(lineas.suffix(8).map { "\($0.de): \($0.texto)" }.joined(separator: "\n"))
        Responde como se habla: una o dos frases, en español, sin listas ni formato.
        """
        app.consultar(contexto) { [weak self] r, error in
            guard let self, self.estado == .pensando else { return }
            self.decir(r ?? error ?? "No pude responder.")
        }
    }

    private func decir(_ texto: String) {
        guard estado != .terminada else { return }
        detenerEscucha()
        lineas.append(Linea(de: nombreAgente, texto: texto)); estado = .hablando
        let u = AVSpeechUtterance(string: texto)
        u.voice = AVSpeechSynthesisVoice(language: "es-MX") ?? AVSpeechSynthesisVoice(language: "es-ES")
        u.rate = 0.5; voz.speak(u)
    }
    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { Task { @MainActor in if self.estado == .hablando { self.escuchar() } } }

    /// Cuelga y deja en el chat el aviso de la llamada con lo que se dijo.
    func colgar() {
        guard estado != .terminada || aviso == nil else { return }
        let fue = estado; estado = .terminada
        voz.stopSpeaking(at: .immediate); detenerEscucha(); reloj?.invalidate(); reloj = nil
        guard let app, fue != .conectando || !lineas.isEmpty else { return }
        let dur = String(format: "%d:%02d", transcurrido / 60, transcurrido % 60)
        app.registrarLlamada(hilo: hilo, duracion: dur, lineas: lineas.map { "\($0.de): \($0.texto)" })
    }
}

/// Burbuja de nota de voz: play, onda y duración. Debajo, lo que dice.
struct BurbujaVoz: View {
    let m: MensajeHilo
    let yo: Bool
    @State private var notas = Notas.shared
    var body: some View {
        let sonando = notas.reproduciendo == m.audio && m.audio != nil
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 10) {
                Button { if let a = m.audio { notas.reproducir(a) } } label: {
                    Image(systemName: sonando ? "pause.fill" : "play.fill").font(.system(size: 12, weight: .bold)).foregroundStyle(yo ? Tono.azul : Tono.sobreAzul)
                        .frame(width: 30, height: 30).background(Circle().fill(yo ? Tono.sobreAzul : Tono.azul))
                }.buttonStyle(Presionable(escala: 0.92)).disabled(m.audio == nil)
                HStack(spacing: 2) {
                    ForEach(0..<26, id: \.self) { i in
                        Capsule().fill((yo ? Tono.sobreAzul : Tono.texto).opacity(sonando ? 0.95 : 0.55)).frame(width: 2.5, height: 5 + CGFloat(abs(sin(Double(i) * 1.7 + (m.vozSegundos ?? 1))) * 14))
                    }
                }
                Text(String(format: "%d:%02d", Int(m.vozSegundos ?? 0) / 60, Int(m.vozSegundos ?? 0) % 60)).texto(.pequeno, yo ? Tono.sobreAzul : Tono.texto2).monospacedDigit()
            }
            if m.texto != "Nota de voz", !m.texto.isEmpty { Text(m.texto).texto(.interfaz, yo ? Tono.sobreAzul.opacity(0.9) : Tono.texto2).textSelection(.enabled) }
        }
        .padding(.horizontal, 12).padding(.vertical, 9)
        .background(RoundedRectangle(cornerRadius: 17, style: .continuous).fill(yo ? Tono.azul : Color.white.opacity(0.08)))
        .frame(maxWidth: 360, alignment: yo ? .trailing : .leading)
    }
}

/// Tarjeta de llamada dentro del chat: estado, tiempo, transcripción en vivo y colgar.
struct TarjetaLlamada: View {
    let l: LlamadaVoz
    var body: some View {
        let etiqueta: String = switch l.estado { case .conectando: "Conectando…"; case .escuchando: l.silenciada ? "Silenciada" : "Te escucha"; case .pensando: "Pensando…"; case .hablando: "Hablando"; case .terminada: "Terminada" }
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 12) {
                Avatar(nombre: l.nombreAgente, tam: 44).overlay(Circle().strokeBorder(Tono.azul.opacity(l.estado == .hablando ? 0.9 : 0), lineWidth: 2.5).padding(-4))
                VStack(alignment: .leading, spacing: 1) {
                    Text("Llamada con \(l.nombreAgente)").texto(.filaFuerte)
                    Text("\(etiqueta) · \(String(format: "%d:%02d", l.transcurrido / 60, l.transcurrido % 60))").texto(.pequeno, Tono.texto3).monospacedDigit()
                }
                Spacer()
                Button { l.silenciada.toggle() } label: { Image(systemName: l.silenciada ? "mic.slash.fill" : "mic.fill").font(.system(size: 13)).foregroundStyle(l.silenciada ? Tono.rojo : Tono.texto).frame(width: 36, height: 36).background(Circle().fill(Color.white.opacity(0.08))) }.buttonStyle(Presionable(escala: 0.92))
                Button { l.colgar() } label: { Image(systemName: "phone.down.fill").font(.system(size: 13)).foregroundStyle(.white).frame(width: 36, height: 36).background(Circle().fill(Tono.rojo)) }.buttonStyle(Presionable(escala: 0.92))
            }
            if let a = l.aviso { Text(a).texto(.interfaz, Tono.naranja) }
            if !l.lineas.isEmpty || !l.parcial.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    ForEach(l.lineas.suffix(4)) { x in Text("**\(x.de):** \(x.texto)").texto(.interfaz, Tono.texto2) }
                    if !l.parcial.isEmpty { Text(l.parcial).texto(.interfaz, Tono.texto3).italic() }
                }
            }
        }
        .padding(14).background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Tono.azulSuave.opacity(0.55)))
        .padding(.horizontal, 12).padding(.top, 10)
    }
}
