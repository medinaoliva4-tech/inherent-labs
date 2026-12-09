// Herramienta de publicación de la web (se corre en tu Mac, nunca en la nube).
//   swift herramientas/firmar.swift nueva-llave          crea la llave privada y muestra la pública
//   swift herramientas/firmar.swift firmar <carpeta>     escribe manifiesto.json y manifiesto.firma en <carpeta>
import Foundation
import CryptoKit

let archivoLlave = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent(".inherent-llaves/web-ed25519.key")
let args = CommandLine.arguments
guard args.count >= 2 else { print("uso: nueva-llave | firmar <carpeta>"); exit(2) }

if args[1] == "nueva-llave" {
    guard !FileManager.default.fileExists(atPath: archivoLlave.path) else { print("ya existe \(archivoLlave.path); no se sobreescribe"); exit(1) }
    let k = Curve25519.Signing.PrivateKey()
    try k.rawRepresentation.base64EncodedString().write(to: archivoLlave, atomically: true, encoding: .utf8)
    try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: archivoLlave.path)
    print("clave pública: " + k.publicKey.rawRepresentation.base64EncodedString())
} else if args[1] == "clave-publica" {
    let k = try Curve25519.Signing.PrivateKey(rawRepresentation: Data(base64Encoded: String(contentsOf: archivoLlave, encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines))!)
    print(k.publicKey.rawRepresentation.base64EncodedString())
} else if args[1] == "firmar", args.count >= 3 {
    let carpeta = URL(fileURLWithPath: args[2])
    let k = try Curve25519.Signing.PrivateKey(rawRepresentation: Data(base64Encoded: String(contentsOf: archivoLlave, encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines))!)
    struct Ver: Codable { var version: Int; var puente: Int }
    let v = try JSONDecoder().decode(Ver.self, from: Data(contentsOf: carpeta.appendingPathComponent("version.json")))
    var hashes: [String: String] = [:]
    let en = FileManager.default.enumerator(at: carpeta, includingPropertiesForKeys: [.isRegularFileKey])!
    for case let u as URL in en {
        guard (try u.resourceValues(forKeys: [.isRegularFileKey])).isRegularFile == true else { continue }
        let ruta = String(u.standardizedFileURL.path.dropFirst(carpeta.standardizedFileURL.path.count + 1))
        if ruta.hasPrefix("manifiesto") || ruta.hasPrefix(".") || ruta.hasPrefix("vercel") { continue }
        hashes[ruta] = SHA256.hash(data: try Data(contentsOf: u)).map { String(format: "%02x", $0) }.joined()
    }
    struct M: Codable { var version: Int; var puente: Int; var archivos: [String: String] }
    let enc = JSONEncoder(); enc.outputFormatting = [.sortedKeys]
    let m = try enc.encode(M(version: v.version, puente: v.puente, archivos: hashes))
    try m.write(to: carpeta.appendingPathComponent("manifiesto.json"))
    try k.signature(for: m).write(to: carpeta.appendingPathComponent("manifiesto.firma"))
    print("firmada versión \(v.version) con \(hashes.count) archivos")
} else { print("uso: nueva-llave | clave-publica | firmar <carpeta>"); exit(2) }
