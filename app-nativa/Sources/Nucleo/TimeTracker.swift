import Foundation

public struct Tramo: Codable, Sendable { public var inicio: Date; public var fin: Date? }

public struct Registro: Codable, Identifiable, Sendable {
    public var id: UUID
    public var tarea: String
    public var tramos: [Tramo]
    public var terminado: Bool
    public func segundos(desde: Date = .distantPast, hasta ahora: Date) -> TimeInterval {
        tramos.reduce(0) { total, t in
            total + max(0, min(t.fin ?? ahora, ahora).timeIntervalSince(max(t.inicio, desde)))
        }
    }
}

/// Iniciar, pausar (almuerzo), seguir y detener. Solo corre un registro a la vez.
public struct TimeTracker: Codable, Sendable {
    public private(set) var registros: [Registro] = []
    public init() {}

    public var actual: Registro? { registros.last.flatMap { $0.terminado ? nil : $0 } }
    public var corriendo: Bool { actual?.tramos.last.map { $0.fin == nil } ?? false }

    public mutating func iniciar(_ tarea: String, ahora: Date) {
        detener(ahora: ahora)
        registros.append(Registro(id: UUID(), tarea: tarea, tramos: [Tramo(inicio: ahora)], terminado: false))
    }
    public mutating func pausar(ahora: Date) {
        guard corriendo else { return }
        let i = registros.count - 1
        registros[i].tramos[registros[i].tramos.count - 1].fin = ahora
    }
    public mutating func seguir(ahora: Date) {
        guard actual != nil, !corriendo else { return }
        registros[registros.count - 1].tramos.append(Tramo(inicio: ahora))
    }
    public mutating func detener(ahora: Date) {
        guard actual != nil else { return }
        pausar(ahora: ahora)
        registros[registros.count - 1].terminado = true
    }
    public mutating func borrar(_ id: UUID) { registros.removeAll { $0.id == id } }

    /// Total del día, contando solo la parte de cada tramo que cae en ese día.
    public func totalDelDia(_ ahora: Date, calendario: Calendar = .current) -> TimeInterval {
        let inicio = calendario.startOfDay(for: ahora)
        return registros.reduce(0) { $0 + $1.segundos(desde: inicio, hasta: ahora) }
    }
}

public func reloj(_ s: TimeInterval) -> String {
    let t = Int(s)
    return String(format: "%02d:%02d:%02d", t / 3600, t % 3600 / 60, t % 60)
}
