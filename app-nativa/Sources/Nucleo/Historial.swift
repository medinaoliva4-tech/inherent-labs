/// Atrás y adelante, como en un navegador. Un lugar es una página del OS o del Chat Interface.
public struct Lugar: Equatable, Sendable {
    public var chat: Bool
    public var pagina: Pagina          // OS: la página. Chat: no cuenta.
    public var vista: String           // Chat: chat, proyectos, biblioteca…
    public var foco: String            // carpeta, página o cliente abierto
    public var sesion: String?         // conversación abierta
    public init(chat: Bool, pagina: Pagina = .overview, vista: String = "", foco: String = "", sesion: String? = nil) {
        self.chat = chat; self.pagina = pagina; self.vista = vista; self.foco = foco; self.sesion = sesion
    }
}

public struct Historial: Sendable {
    public private(set) var lugares: [Lugar] = []
    public private(set) var indice = -1
    public init() {}

    public var puedeAtras: Bool { indice > 0 }
    public var puedeAdelante: Bool { indice < lugares.count - 1 }

    public mutating func registrar(_ l: Lugar) {
        if indice >= 0 {
            let a = lugares[indice]
            if a == l { return }
            // Un chat nuevo que recibe su identificador sigue siendo el mismo lugar.
            if a.chat, l.chat, a.vista == "chat", l.vista == "chat", a.sesion == nil, l.sesion != nil, indice == lugares.count - 1, a.foco == "nueva" {
                lugares[indice] = l; return
            }
        }
        lugares.removeSubrange((indice + 1)...)
        lugares.append(l)
        if lugares.count > 60 { lugares.removeFirst() }
        indice = lugares.count - 1
    }

    public mutating func atras() -> Lugar? {
        guard puedeAtras else { return nil }
        indice -= 1; return lugares[indice]
    }

    public mutating func adelante() -> Lugar? {
        guard puedeAdelante else { return nil }
        indice += 1; return lugares[indice]
    }
}
