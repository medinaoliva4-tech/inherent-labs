// Convierte adjuntos PDF y Word a texto en el Mac, para que cualquier modelo pueda leerlos.
import Foundation
#if canImport(PDFKit)
import PDFKit
#endif
#if canImport(AppKit)
import AppKit
#endif

enum Documentos {
    static func convertir(_ a: [String: Any]) -> [String: Any] {
        guard let b64 = a["binario"] as? String, let datos = Data(base64Encoded: b64) else { return a }
        var r = a; r.removeValue(forKey: "binario")
        let nombre = (a["nombre"] as? String ?? "").lowercased()
        var texto: String?
        #if canImport(PDFKit)
        if nombre.hasSuffix(".pdf") { texto = PDFDocument(data: datos)?.string }
        #endif
        #if canImport(AppKit)
        if nombre.hasSuffix(".docx") { texto = try? NSAttributedString(data: datos, options: [.documentType: NSAttributedString.DocumentType.officeOpenXML], documentAttributes: nil).string }
        if nombre.hasSuffix(".rtf") { texto = try? NSAttributedString(data: datos, options: [.documentType: NSAttributedString.DocumentType.rtf], documentAttributes: nil).string }
        #endif
        let limpio = texto?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        r["texto"] = limpio.isEmpty ? "(No se pudo leer texto de este archivo; puede ser un escaneo o un formato no admitido.)" : String(limpio.prefix(120_000))
        return r
    }
}
