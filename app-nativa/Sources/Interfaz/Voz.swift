import Foundation
import AVFoundation

/// Conversación por voz con Gemini Live. La llave de Google sale del Llavero y viaja solo en la cabecera
/// de la conexión: nunca llega a la web ni al historial. Entra PCM16 a 16 kHz y sale a 24 kHz, con la
/// cancelación de eco del sistema para poder interrumpir. Lo hablado se guarda como un chat más.
@MainActor
final class VozViva {
    static let shared = VozViva()

    struct Pedido {
        var llave: String
        var sistema: String
        var sesion: String?
        var cliente: String?
    }

    private let motor = AVAudioEngine()
    private let altavoz = AVAudioPlayerNode()
    private let salida = AVAudioFormat(standardFormatWithSampleRate: 24000, channels: 1)!
    private var ws: URLSessionWebSocketTask?
    private var turno = 0
    private var pendientes = 0
    private var listo = false
    private var conBusqueda = true
    private var modelo = ""
    private var yo = "", ia = ""
    private var mensajes: [[String: String]] = []
    private var pedido: Pedido?
    private var avisar: ([String: Any]) -> Void = { _ in }
    private var guardar: (Pedido, [[String: String]]) -> Void = { _, _ in }
    private var conectado = false

    var activa: Bool { pedido != nil }

    func empezar(_ p: Pedido, avisar: @escaping ([String: Any]) -> Void, guardar: @escaping (Pedido, [[String: String]]) -> Void) {
        colgar()
        pedido = p; self.avisar = avisar; self.guardar = guardar
        conBusqueda = true
        turno += 1
        let mio = turno
        avisar(["estado": "conectando", "yo": "", "ia": "", "error": ""])
        AVCaptureDevice.requestAccess(for: .audio) { ok in
            Task { @MainActor in
                guard mio == self.turno else { return }
                guard ok else { return self.fallar("Permite el micrófono en Ajustes del Sistema › Privacidad › Micrófono.") }
                do { self.modelo = try await Self.modeloEnVivo(llave: p.llave) } catch {
                    if mio == self.turno { self.fallar(error.localizedDescription) }
                    return
                }
                if mio == self.turno { self.conectar(p) }
            }
        }
    }

    /// Termina y guarda lo hablado.
    func colgar() {
        guard let p = pedido else { return }
        cerrarTurno()
        let dicho = mensajes
        apagar()
        if !dicho.isEmpty { guardar(p, dicho) }
        avisar(["estado": "cerrada", "error": ""])
    }

    private func apagar() {
        turno += 1
        pedido = nil
        ws?.cancel(with: .normalClosure, reason: nil); ws = nil
        if conectado {
            motor.inputNode.removeTap(onBus: 0)
            altavoz.stop()
            motor.stop()
            try? motor.inputNode.setVoiceProcessingEnabled(false)
            conectado = false
        }
        listo = false; pendientes = 0; mensajes = []; yo = ""; ia = ""
    }

    private func fallar(_ mensaje: String) {
        let p = pedido
        cerrarTurno()
        let dicho = mensajes
        apagar()
        if let p, !dicho.isEmpty { guardar(p, dicho) }
        avisar(["estado": "cerrada", "error": mensaje])
    }

    // MARK: Conexión

    private static func modeloEnVivo(llave: String) async throws -> String {
        var r = URLRequest(url: URL(string: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=200")!, timeoutInterval: 20)
        r.setValue(llave, forHTTPHeaderField: "x-goog-api-key")
        let (datos, respuesta) = try await URLSession.shared.data(for: r)
        guard (respuesta as? HTTPURLResponse)?.statusCode == 200,
              let o = try JSONSerialization.jsonObject(with: datos) as? [String: Any], let lista = o["models"] as? [[String: Any]] else {
            throw Falla("Google no aceptó tu llave. Revísala en Ajustes › Modelos.")
        }
        let vivos = lista.filter { (($0["supportedGenerationMethods"] as? [String]) ?? []).contains("bidiGenerateContent") }
            .compactMap { $0["name"] as? String }
            .filter { !$0.contains("translate") && !$0.contains("tts") }
            .sorted { $0.compare($1, options: .numeric) == .orderedDescending }
        guard let m = vivos.first(where: { $0.contains("native-audio") || $0.contains("live") }) ?? vivos.first else {
            throw Falla("Tu llave de Google no tiene ningún modelo de voz en vivo.")
        }
        return m
    }

    struct Falla: LocalizedError { var errorDescription: String?; init(_ t: String) { errorDescription = t } }

    private func conectar(_ p: Pedido) {
        var r = URLRequest(url: URL(string: "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent")!)
        r.setValue(p.llave, forHTTPHeaderField: "x-goog-api-key")
        let s = URLSession.shared.webSocketTask(with: r)
        s.maximumMessageSize = 16 << 20
        ws = s
        s.resume()
        var setup: [String: Any] = [
            "model": modelo,
            "generationConfig": ["responseModalities": ["AUDIO"], "speechConfig": ["voiceConfig": ["prebuiltVoiceConfig": ["voiceName": "Aoede"]]]],
            "systemInstruction": ["parts": [["text": p.sistema]]],
            "inputAudioTranscription": [String: Any](), "outputAudioTranscription": [String: Any](),
            "contextWindowCompression": ["slidingWindow": [String: Any]()],
        ]
        if conBusqueda { setup["tools"] = [["googleSearch": [String: Any]()]] }
        Self.mandar(["setup": setup], por: s)
        recibir(s, turno)
    }

    nonisolated private static func mandar(_ o: [String: Any], por s: URLSessionWebSocketTask) {
        guard let d = try? JSONSerialization.data(withJSONObject: o), let t = String(data: d, encoding: .utf8) else { return }
        s.send(.string(t)) { _ in }
    }

    private func recibir(_ s: URLSessionWebSocketTask, _ mio: Int) {
        s.receive { [weak self] resultado in
            Task { @MainActor in
                guard let self, mio == self.turno, s === self.ws else { return }
                switch resultado {
                case .success(let m):
                    let datos: Data? = switch m { case .data(let d): d; case .string(let t): Data(t.utf8); @unknown default: nil }
                    if let datos, let o = try? JSONSerialization.jsonObject(with: datos) as? [String: Any] { self.leer(o) }
                    if mio == self.turno { self.recibir(s, mio) }
                case .failure:
                    // Algunos modelos de voz no admiten búsqueda: se vuelve a intentar sin ella.
                    if !self.listo, self.conBusqueda, let p = self.pedido { self.conBusqueda = false; self.conectar(p); return }
                    let motivo = s.closeReason.flatMap { String(data: $0, encoding: .utf8) } ?? ""
                    self.fallar(motivo.isEmpty ? "Se cortó la conversación de voz." : "Google cerró la voz: \(motivo)")
                }
            }
        }
    }

    private func leer(_ o: [String: Any]) {
        if o["setupComplete"] != nil {
            listo = true
            do { try abrirAudio() } catch { return fallar("No se pudo abrir el micrófono.") }
            avisar(["estado": "escuchando"])
            return
        }
        guard let c = o["serverContent"] as? [String: Any] else { return }
        if c["interrupted"] as? Bool == true { altavoz.stop(); altavoz.play(); pendientes = 0; cerrarTurno(); avisar(["estado": "escuchando"]) }
        if let t = (c["inputTranscription"] as? [String: Any])?["text"] as? String {
            if !ia.isEmpty && pendientes == 0 { cerrarTurno() }
            yo += t; avisar(["yo": yo])
        }
        if let t = (c["outputTranscription"] as? [String: Any])?["text"] as? String { ia += t; avisar(["ia": ia, "estado": "hablando"]) }
        for parte in ((c["modelTurn"] as? [String: Any])?["parts"] as? [[String: Any]]) ?? [] {
            if let b = (parte["inlineData"] as? [String: Any])?["data"] as? String, let d = Data(base64Encoded: b) { sonar(d) }
        }
        if c["turnComplete"] as? Bool == true {
            cerrarTurno()
            if pendientes == 0 { avisar(["estado": "escuchando"]) }
        }
    }

    private func cerrarTurno() {
        let a = yo.trimmingCharacters(in: .whitespacesAndNewlines), b = ia.trimmingCharacters(in: .whitespacesAndNewlines)
        if !a.isEmpty { mensajes.append(["de": "yo", "texto": a]) }
        if !b.isEmpty { mensajes.append(["de": "ia", "texto": b]) }
        yo = ""; ia = ""
    }

    // MARK: Audio

    private func abrirAudio() throws {
        guard let ws else { return }
        let entrada = motor.inputNode
        try entrada.setVoiceProcessingEnabled(true)
        if altavoz.engine == nil { motor.attach(altavoz) }
        motor.connect(altavoz, to: motor.mainMixerNode, format: salida)
        let mio = turno
        Self.escuchar(entrada, mandandoA: ws) { [weak self] nivel in
            Task { @MainActor in if let self, mio == self.turno { self.avisar(["nivel": nivel]) } }
        }
        conectado = true
        motor.prepare()
        try motor.start()
        altavoz.play()
    }

    /// Corre en el hilo de audio: toma el primer canal, lo baja a 16 kHz y lo manda.
    nonisolated private static func escuchar(_ entrada: AVAudioInputNode, mandandoA ws: URLSessionWebSocketTask, nivel: @escaping @Sendable (Double) -> Void) {
        let formato = entrada.outputFormat(forBus: 0)
        let paso = formato.sampleRate / 16000
        var resto = 0.0
        var cuenta = 0
        entrada.removeTap(onBus: 0)
        entrada.installTap(onBus: 0, bufferSize: 2048, format: formato) { buffer, _ in
            guard let canal = buffer.floatChannelData?[0] else { return }
            let n = Int(buffer.frameLength)
            var muestras: [Int16] = []
            muestras.reserveCapacity(Int(Double(n) / paso) + 1)
            var i = resto, energia = 0.0
            while Int(i) < n {
                let v = max(-1, min(1, canal[Int(i)]))
                muestras.append(Int16(v * 32767))
                energia += Double(v * v)
                i += paso
            }
            resto = i - Double(n)
            let datos = muestras.withUnsafeBufferPointer { Data(buffer: $0) }
            mandar(["realtimeInput": ["audio": ["data": datos.base64EncodedString(), "mimeType": "audio/pcm;rate=16000"]]], por: ws)
            cuenta += 1
            if cuenta % 2 == 0, !muestras.isEmpty { nivel((energia / Double(muestras.count)).squareRoot()) }
        }
    }

    private func sonar(_ d: Data) {
        let n = d.count / 2
        guard conectado, n > 0, let b = AVAudioPCMBuffer(pcmFormat: salida, frameCapacity: AVAudioFrameCount(n)), let c = b.floatChannelData?[0] else { return }
        b.frameLength = AVAudioFrameCount(n)
        d.withUnsafeBytes { bytes in
            for i in 0..<n { c[i] = Float(Int16(littleEndian: bytes.loadUnaligned(fromByteOffset: i * 2, as: Int16.self))) / 32768 }
        }
        pendientes += 1
        let mio = turno
        altavoz.scheduleBuffer(b, completionCallbackType: .dataPlayedBack) { [weak self] _ in
            Task { @MainActor in
                guard let self, mio == self.turno else { return }
                self.pendientes = max(0, self.pendientes - 1)
                if self.pendientes == 0 { self.avisar(["estado": "escuchando"]) }
            }
        }
    }
}
