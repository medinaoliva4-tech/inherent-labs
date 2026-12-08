import Foundation
import Speech
import AVFoundation

/// Dictado real con el reconocimiento de voz del sistema (SFSpeechRecognizer, español de México).
/// Pide permiso de micrófono y de reconocimiento (textos en Info.plist); manda el texto parcial a la web
/// del chat como `{tipo: "dictado", texto, final}`. Si el sistema no lo permite, avisa con `error`.
@MainActor
final class Dictado {
    static let shared = Dictado()
    private let motor = AVAudioEngine()
    private var peticion: SFSpeechAudioBufferRecognitionRequest?
    private var tarea: SFSpeechRecognitionTask?
    private weak var destino: SuperficieWeb?
    private let reconocedor = SFSpeechRecognizer(locale: Locale(identifier: "es-MX"))
    var activo: Bool { tarea != nil }

    func alternar(_ activo: Bool, en web: SuperficieWeb) {
        destino = web
        if !activo { detener(); return }
        SFSpeechRecognizer.requestAuthorization { estado in
            Task { @MainActor in
                guard estado == .authorized else { return self.fallar("Permite el reconocimiento de voz en Ajustes del Sistema › Privacidad › Reconocimiento de voz.") }
                AVCaptureDevice.requestAccess(for: .audio) { ok in
                    Task { @MainActor in ok ? self.empezar() : self.fallar("Permite el micrófono en Ajustes del Sistema › Privacidad › Micrófono.") }
                }
            }
        }
    }

    private func empezar() {
        guard let reconocedor, reconocedor.isAvailable else { return fallar("El reconocimiento de voz no está disponible ahora.") }
        detener()
        let p = SFSpeechAudioBufferRecognitionRequest()
        p.shouldReportPartialResults = true
        if reconocedor.supportsOnDeviceRecognition { p.requiresOnDeviceRecognition = true }   // privado: no sale del Mac
        peticion = p
        let entrada = motor.inputNode
        let formato = entrada.outputFormat(forBus: 0)
        entrada.removeTap(onBus: 0)
        entrada.installTap(onBus: 0, bufferSize: 1024, format: formato) { [weak p] buffer, _ in p?.append(buffer) }
        do { motor.prepare(); try motor.start() } catch { return fallar("No se pudo abrir el micrófono.") }
        tarea = reconocedor.recognitionTask(with: p) { [weak self] r, e in
            let texto = r?.bestTranscription.formattedString
            let final = r?.isFinal ?? false
            Task { @MainActor in
                guard let self else { return }
                if let texto { self.destino?.enviar("dictado", ["texto": texto, "final": final]) }
                if final || e != nil { self.detener() }
            }
        }
    }

    func detener() {
        if motor.isRunning { motor.stop(); motor.inputNode.removeTap(onBus: 0) }
        peticion?.endAudio(); peticion = nil
        tarea?.cancel(); tarea = nil
        destino?.enviar("dictado", ["activo": false])
    }

    private func fallar(_ m: String) { destino?.enviar("dictado", ["error": m, "activo": false]) }
}
