import SwiftUI

// Componentes base reutilizables (tablero de componentes 440:17106).

// MARK: Fila de la barra lateral (440:17125: Normal / Activa)
public struct FilaBarra: View {
    var icono: String, etiqueta: String, contador: String?, activa: Bool
    var accion: () -> Void
    @State private var encima = false
    @Environment(\.esTelefono) private var telefono
    public init(icono: String, etiqueta: String, contador: String? = nil, activa: Bool = false, accion: @escaping () -> Void) {
        self.icono = icono; self.etiqueta = etiqueta; self.contador = contador; self.activa = activa; self.accion = accion
    }
    public var body: some View {
        Button(action: accion) {
            HStack(spacing: 10) {
                Icono(icono, 18, activa ? Tono.sobreAzul : Tono.texto2)
                Text(etiqueta).texto(activa ? .interfazFuerte : .interfaz, activa ? Tono.sobreAzul : Tono.texto2).lineLimit(1)
                Spacer(minLength: 4)
                if let contador { Text(contador).texto(.detalle, activa ? .white.opacity(0.8) : Tono.texto3).monospacedDigit() }
            }
            .padding(.horizontal, telefono ? 14 : 8).frame(height: telefono ? 46 : 28)
            .background {
                RoundedRectangle(cornerRadius: Radio.fila, style: .continuous)
                    .fill(activa ? Tono.azul : (encima ? Color.white.opacity(0.06) : .clear))
            }
            .contentShape(RoundedRectangle(cornerRadius: Radio.fila))
        }
        .buttonStyle(Presionable(escala: 0.985))
        .onHover { encima = $0 }
        .animation(Movimiento.rapido, value: activa)
        .accessibilityAddTraits(activa ? .isSelected : [])
    }
}

// MARK: Sección plegable (440:17159)
public struct SeccionPlegable: View {
    var titulo: String
    @Binding var abierta: Bool
    public init(_ titulo: String, abierta: Binding<Bool>) { self.titulo = titulo; _abierta = abierta }
    public var body: some View {
        Button { withAnimation(Movimiento.suave) { abierta.toggle() } } label: {
            HStack {
                Text(titulo.uppercased()).texto(.seccion, Tono.texto3)
                Spacer()
                Icono("chevron-abajo", 14, Tono.texto3, peso: .medium).rotationEffect(.degrees(abierta ? 0 : -90))
            }
            .padding(.leading, 8).padding(.trailing, 6).frame(height: 26).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(titulo), \(abierta ? "abierta" : "cerrada")")
    }
}

// MARK: Botones
/// Escala al presionar con resorte: respuesta inmediata.
public struct Presionable: ButtonStyle {
    var escala: CGFloat = 0.96
    public init(escala: CGFloat = 0.96) { self.escala = escala }
    public func makeBody(configuration c: Configuration) -> some View {
        c.label.scaleEffect(c.isPressed ? escala : 1).brightness(c.isPressed ? -0.04 : 0)
            .animation(.spring(duration: 0.22, bounce: 0.3), value: c.isPressed)
    }
}

public enum EstiloBoton { case principal, vidrio, secundario }

public struct Boton: View {
    var titulo: String, icono: String?, estilo: EstiloBoton, accion: () -> Void
    public init(_ titulo: String, icono: String? = nil, estilo: EstiloBoton = .vidrio, accion: @escaping () -> Void) {
        self.titulo = titulo; self.icono = icono; self.estilo = estilo; self.accion = accion
    }
    public var body: some View {
        Button(action: accion) {
            HStack(spacing: 6) {
                if let icono { Icono(icono, icono == "mas" ? 12 : 16, estilo == .principal ? Tono.sobreAzul : Tono.texto, peso: .medium) }
                Text(titulo).texto(.interfaz, estilo == .principal ? Tono.sobreAzul : Tono.texto)
            }
            .padding(.horizontal, estilo == .principal ? 16 : 14).frame(height: estilo == .principal ? 34 : 36)
            .modifier(FondoBoton(estilo: estilo))
            .contentShape(Capsule())
        }
        .buttonStyle(Presionable())
    }
}

private struct FondoBoton: ViewModifier {
    var estilo: EstiloBoton
    func body(content: Content) -> some View {
        switch estilo {
        case .principal: content.background(Capsule().fill(Tono.azul)).sombra(.boton)
        case .vidrio: content.vidrio(Capsule(), .control, interactivo: true)
        case .secundario: content.background(Capsule().fill(Tono.hover)).overlay(Capsule().strokeBorder(Color.white.opacity(0.1)))
        }
    }
}

/// Botón redondo de vidrio (435:2608): música, notificaciones, ＋.
public struct BotonRedondo: View {
    var icono: String, tam: CGFloat, acento: Bool, accion: () -> Void
    public init(_ icono: String, tam: CGFloat = 36, acento: Bool = false, accion: @escaping () -> Void) {
        self.icono = icono; self.tam = tam; self.acento = acento; self.accion = accion
    }
    public var body: some View {
        Button(action: accion) {
            Icono(icono, tam * 0.56, acento ? Tono.sobreAzul : Tono.texto2, peso: acento ? .medium : .regular)
                .frame(width: tam, height: tam)
                .vidrio(Circle(), acento ? .acento : .control, interactivo: true)
                .contentShape(Circle())
        }
        .buttonStyle(Presionable(escala: 0.92))
    }
}

// MARK: Chip y píldora
public enum TonoChip { case azul, naranja, rojo, verde, neutro
    var fondo: Color { switch self { case .azul: Tono.azulSuave; case .naranja: Tono.naranjaSuave; case .rojo: Color(hex: 0x45201D); case .verde: Color(hex: 0x173B24); case .neutro: Tono.hover } }
    var texto: Color { switch self { case .azul: Tono.azulTexto; case .naranja: Tono.naranja; case .rojo: Tono.rojo; case .verde: Tono.verde; case .neutro: Tono.texto2 } }
}

public struct Chip: View {
    var texto: String, tono: TonoChip, alto: CGFloat
    public init(_ texto: String, _ tono: TonoChip = .azul, alto: CGFloat = 20) { self.texto = texto; self.tono = tono; self.alto = alto }
    public var body: some View {
        Text(texto).texto(.pequenoFuerte, tono.texto).lineLimit(1)
            .padding(.horizontal, 9).frame(height: alto)
            .background(Capsule().fill(tono.fondo))
    }
}

/// Píldora de vidrio con contenido libre (reloj del time tracker, atajos).
public struct Pildora<Contenido: View>: View {
    var alto: CGFloat
    @ViewBuilder var contenido: Contenido
    public init(alto: CGFloat = 36, @ViewBuilder contenido: () -> Contenido) { self.alto = alto; self.contenido = contenido() }
    public var body: some View {
        HStack(spacing: 8) { contenido }.frame(height: alto).vidrio(Capsule(), .control)
    }
}

/// Tecla de atajo (⌘K).
public struct Tecla: View {
    var texto: String
    public init(_ texto: String) { self.texto = texto }
    public var body: some View {
        Text(texto).texto(.detalle, Tono.texto3).padding(.horizontal, 7).padding(.vertical, 3)
            .background(RoundedRectangle(cornerRadius: 6, style: .continuous).fill(Color.white.opacity(0.07)))
    }
}

// MARK: Insignias
/// Ícono de app a color (App color/Base 441:19471): degradado, brillo superior y sombra.
public struct InsigniaApp: View {
    var colores: (UInt32, UInt32), simbolo: String, tam: CGFloat
    public init(colores: (UInt32, UInt32), simbolo: String, tam: CGFloat = 38) { self.colores = colores; self.simbolo = simbolo; self.tam = tam }
    public var body: some View {
        let r = RoundedRectangle(cornerRadius: tam * 0.345, style: .continuous)
        Icono(simbolo, tam * (tam < 30 ? 0.66 : 0.55), .white, peso: tam < 30 ? .semibold : .medium)
            .frame(width: tam, height: tam)
            .background(r.fill(Tono.degradado(colores)))
            .overlay(r.strokeBorder(LinearGradient(colors: [.white.opacity(0.4), .clear, .black.opacity(0.18)], startPoint: .top, endPoint: .bottom), lineWidth: tam < 30 ? 0.5 : 1))
            .sombra(tam < 30 ? Sombra(color: .black.opacity(0.25), radio: 2, y: 1) : .icono)
    }
}

/// Ícono de app en vidrio oscuro (Agentes y Mensajes en el dock).
public struct InsigniaVidrio: View {
    var simbolo: String, tam: CGFloat
    public init(_ simbolo: String, tam: CGFloat = 38) { self.simbolo = simbolo; self.tam = tam }
    public var body: some View {
        let r = RoundedRectangle(cornerRadius: tam * 0.345, style: .continuous)
        Icono(simbolo, tam * 0.55, Tono.texto, peso: .medium)
            .frame(width: tam, height: tam)
            .background(r.fill(LinearGradient(colors: [Color(hex: 0x4A4A47), Color(hex: 0x2A2A28)], startPoint: .top, endPoint: .bottom)))
            .overlay(r.strokeBorder(LinearGradient(colors: [.white.opacity(0.35), .white.opacity(0.04)], startPoint: .top, endPoint: .bottom), lineWidth: 1))
            .sombra(.icono)
    }
}

/// Insignia circular de no leídos o notificaciones.
public struct InsigniaConteo: View {
    var numero: Int, tam: CGFloat, bordeColor: Color
    public init(_ numero: Int, tam: CGFloat = 18, borde: Color = Tono.fondo) { self.numero = numero; self.tam = tam; self.bordeColor = borde }
    public var body: some View {
        Text("\(numero)").texto(.pequenoFuerte, Tono.sobreAzul).monospacedDigit()
            .padding(.horizontal, numero > 9 ? 5 : 0)
            .frame(minWidth: tam, minHeight: tam)
            .background(Capsule().fill(Tono.azul))
            .overlay(Capsule().strokeBorder(bordeColor, lineWidth: 2).padding(-2))
            .contentTransition(.numericText())
    }
}

// MARK: Tarjeta de widget
/// Contenido sólido con profundidad: degradado #3C3C39 → #282826, borde #4A4A46, radio 26.
/// Brillo azul dentro de la tarjeta: elipse con degradado radial medida desde la esquina (como en Figma).
public struct LuzTarjeta: Sendable {
    public var x: CGFloat, y: CGFloat, w: CGFloat, h: CGFloat, a: Double
    public init(x: CGFloat, y: CGFloat, w: CGFloat, h: CGFloat, a: Double) { self.x = x; self.y = y; self.w = w; self.h = h; self.a = a }
}

public struct TarjetaWidget<Contenido: View>: View {
    var brillo: UnitPoint?, intensidad: Double, luz: LuzTarjeta?
    @ViewBuilder var contenido: Contenido
    public init(brillo: UnitPoint? = nil, intensidad: Double = 0.3, luz: LuzTarjeta? = nil, @ViewBuilder contenido: () -> Contenido) {
        self.brillo = brillo; self.intensidad = intensidad; self.luz = luz; self.contenido = contenido()
    }
    public var body: some View {
        let r = RoundedRectangle(cornerRadius: Radio.widget, style: .continuous)
        contenido
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .background {
                ZStack {
                    r.fill(Tono.degradadoTarjeta)
                    if let brillo {
                        RadialGradient(colors: [Tono.azul.opacity(intensidad), Tono.azul.opacity(0)], center: brillo, startRadius: 0, endRadius: 170)
                    }
                    if let l = luz {
                        Rectangle().fill(EllipticalGradient(colors: [Tono.azul.opacity(l.a), Tono.azul.opacity(0)], startRadiusFraction: 0, endRadiusFraction: 0.5))
                            .frame(width: l.w, height: l.h).offset(x: l.x, y: l.y)
                            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
                    }
                }
            }
            .clipShape(r)
            .overlay(r.strokeBorder(Tono.borde, lineWidth: 1))
            .sombra(.widget)
    }
}

/// Encabezado de widget: solo el título (ronda 1: sin ícono de app encima; el widget entero abre su app).
public struct EncabezadoWidget: View {
    var titulo: String, colores: (UInt32, UInt32), simbolo: String, colorTitulo: Color
    public init(_ titulo: String, colores: (UInt32, UInt32), simbolo: String, colorTitulo: Color = Tono.texto) {
        self.titulo = titulo; self.colores = colores; self.simbolo = simbolo; self.colorTitulo = colorTitulo
    }
    public var body: some View {
        Text(titulo).texto(.titulo, colorTitulo).frame(height: 24, alignment: .leading)
    }
}

// MARK: Campo de búsqueda (435:2623)
public struct CampoBusqueda: View {
    var placeholder: String, atajo: String, ancho: CGFloat, accion: () -> Void
    public init(_ placeholder: String = "Buscar cualquier cosa", atajo: String = "⌘K", ancho: CGFloat = 330, accion: @escaping () -> Void) {
        self.placeholder = placeholder; self.atajo = atajo; self.ancho = ancho; self.accion = accion
    }
    public var body: some View {
        Button(action: accion) {
            HStack(spacing: 12) {
                Icono("buscar", 20, Tono.texto2)
                Text(placeholder).texto(.cuerpo, Tono.texto3)
                Spacer()
                Tecla(atajo)
            }
            .padding(.leading, 18).padding(.trailing, 14).frame(width: ancho, height: 56)
            .vidrio(Capsule(), .control, interactivo: true)
            .contentShape(Capsule())
        }
        .buttonStyle(Presionable(escala: 0.985))
        .accessibilityLabel("Buscar cualquier cosa, atajo comando K")
    }
}

// MARK: Hoja y menú de vidrio
public struct HojaVidrio<Contenido: View>: View {
    @ViewBuilder var contenido: Contenido
    public init(@ViewBuilder contenido: () -> Contenido) { self.contenido = contenido() }
    public var body: some View { contenido.vidrio(radio: Radio.barra + 6, .hoja) }
}

public struct MenuVidrio<Contenido: View>: View {
    var radio: CGFloat
    @ViewBuilder var contenido: Contenido
    public init(radio: CGFloat = Radio.popover, @ViewBuilder contenido: () -> Contenido) { self.radio = radio; self.contenido = contenido() }
    public var body: some View { contenido.vidrio(radio: radio, .menu) }
}

/// Fila de menú simple (Ajustes, Atajos…).
public struct FilaMenu: View {
    var titulo: String, detalle: String?, destructiva: Bool, accion: () -> Void
    @State private var encima = false
    public init(_ titulo: String, detalle: String? = nil, destructiva: Bool = false, accion: @escaping () -> Void = {}) {
        self.titulo = titulo; self.detalle = detalle; self.destructiva = destructiva; self.accion = accion
    }
    public var body: some View {
        Button(action: accion) {
            HStack {
                Text(titulo).texto(tam: 13.5, peso: 500, destructiva ? Tono.rojo : Tono.texto)
                Spacer()
                if let detalle { Text(detalle).texto(.detalle, Tono.texto3) }
            }
            .padding(.horizontal, 12).frame(height: 30)
            .background(RoundedRectangle(cornerRadius: 8, style: .continuous).fill(encima ? Color.white.opacity(0.07) : .clear))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain).onHover { encima = $0 }
    }
}

// MARK: Teléfono
private struct ClaveTelefono: EnvironmentKey { static let defaultValue = false }
public extension EnvironmentValues {
    /// Verdadero dentro del cascarón de teléfono: las páginas se acomodan a una columna.
    var esTelefono: Bool { get { self[ClaveTelefono.self] } set { self[ClaveTelefono.self] = newValue } }
}
public extension View {
    /// Escape en la Mac; en el teléfono no existe esa tecla.
    @ViewBuilder func alSalir(_ accion: @escaping () -> Void) -> some View {
        #if os(macOS)
        onExitCommand(perform: accion)
        #else
        self
        #endif
    }
}
