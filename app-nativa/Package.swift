// swift-tools-version: 6.2
import PackageDescription

// Mac primero; la capa compartida (Nucleo, Diseno, Interfaz) no usa AppKit fuera de Plataforma.swift,
// para que el target de iPhone se agregue cuando haya Xcode y SDK de iOS.
let package = Package(
    name: "InherentLabs",
    platforms: [.macOS(.v26), .iOS(.v26)],
    // La app de iPhone (ios/project.yml) enlaza esta biblioteca.
    products: [.library(name: "Interfaz", targets: ["Interfaz", "Nucleo"])],
    dependencies: [
        // Terminal real (PTY) para el panel del Chat. MIT, verificada con gh (migueldeicaza/SwiftTerm).
        .package(url: "https://github.com/migueldeicaza/SwiftTerm", from: "1.2.0"),
    ],
    targets: [
        // Reglas y datos, sin interfaz: lo comparten Mac, iPhone y el servidor.
        .target(name: "Nucleo", swiftSettings: [.swiftLanguageMode(.v6)]),
        // Tokens, tipografía 42dot Sans (OFL) y componentes base.
        .target(name: "Diseno", resources: [.copy("Recursos")], swiftSettings: [.swiftLanguageMode(.v5)]),
        // Cascarón, Overview, widgets, menús y superficie web.
        .target(name: "Interfaz", dependencies: ["Nucleo", "Diseno", .product(name: "SwiftTerm", package: "SwiftTerm", condition: .when(platforms: [.macOS]))], resources: [.copy("Recursos")], swiftSettings: [.swiftLanguageMode(.v5)]),
        .executableTarget(name: "InherentLabs", dependencies: ["Interfaz"], swiftSettings: [.swiftLanguageMode(.v5)]),
        // Sin Xcode no hay XCTest: las pruebas son un ejecutable (`swift run Pruebas`).
        // Ayudante de «Usar el computador» (solo Mac); lo lanza el motor.
        .executableTarget(name: "Control", swiftSettings: [.swiftLanguageMode(.v5)]),
        .executableTarget(name: "Pruebas", dependencies: ["Nucleo"], swiftSettings: [.swiftLanguageMode(.v6)]),
    ]
)
