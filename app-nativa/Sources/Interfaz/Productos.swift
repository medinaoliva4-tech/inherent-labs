import SwiftUI
import Nucleo
import Diseno

/// Productos (imagen del 7 dic): mis productos, todas las apps con filtros, asignar (solo CEO) e íconos de integración.
/// Cada app tiene dos acciones: «Abrir» (su lista) y «Editar» (ajustes, apps y workflows conectados, permisos y chat).
struct PaginaProductos: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    @State private var soloTodas = false
    @State private var filtro: CategoriaApp?
    @Namespace private var ns

    private let columnas = [GridItem(.adaptive(minimum: 226, maximum: 300), spacing: 16, alignment: .top)]

    @ViewBuilder var body: some View {
        if telefono { enTelefono } else { escritorio }
    }

    /// Figma S2: íconos de mis productos y debajo todas las apps por categoría.
    private var enTelefono: some View {
        let mios = CatalogoApps.mios(e.persona)
        return VStack(alignment: .leading, spacing: 0) {
            Text("\(CatalogoApps.productos.count) apps · \(mios.count) mías").texto(.interfaz, Tono.texto2).padding(.top, 8)
            Text("Productos").texto(.pantalla)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 4), spacing: 16) {
                ForEach(mios) { f in
                    Button { e.abrirApp(f.id) } label: {
                        VStack(spacing: 6) {
                            InsigniaApp(colores: f.id.colores, simbolo: f.id.simbolo, tam: 60)
                            Text(f.nombre).texto(.pequeno).lineLimit(2).multilineTextAlignment(.center).frame(height: 28, alignment: .top)
                        }
                    }
                    .buttonStyle(Presionable(escala: 0.92))
                }
            }
            .padding(.top, 14)
            ForEach(CategoriaApp.filtros, id: \.self) { c in
                let apps = CatalogoApps.filtrar(c)
                if !apps.isEmpty {
                    Text(c.rawValue).texto(.filaFuerte).padding(.top, 20).padding(.bottom, 4)
                    ForEach(apps) { f in
                        let tiene = Reglas.tieneApp(f.id, e.persona)
                        HStack(spacing: 12) {
                            InsigniaApp(colores: f.id.colores, simbolo: f.id.simbolo, tam: 40)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(f.nombre).texto(.filaFuerte).lineLimit(1)
                                Text(f.detalle).texto(.detalle, Tono.texto3).lineLimit(1)
                            }
                            Spacer(minLength: 8)
                            Button { e.abrirApp(f.id) } label: {
                                Text(tiene ? "Abrir" : "Sin acceso").texto(.interfaz, tiene ? Tono.azulTexto : Tono.texto3)
                                    .padding(.horizontal, 16).frame(height: 36).background(Capsule().fill(tiene ? Tono.azulSuave : Color.white.opacity(0.06)))
                            }
                            .buttonStyle(Presionable()).disabled(!tiene)
                        }
                        .frame(height: 54)
                    }
                }
            }
        }
    }

    private var escritorio: some View {
        let mios = CatalogoApps.mios(e.persona)
        let ceo = e.persona.rol == .ceo
        return VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 10) {
                    Text("Productos").texto(.pantalla)
                    Text("Las apps que te da tu rol, qué hace cada una y su acceso. Solo el CEO asigna.").texto(.cuerpo, Tono.texto2)
                }
                Spacer()
                if ceo { Chip("Vista del CEO: tú asignas las apps", alto: 34).padding(.top, 14) }
            }
            .padding(.top, 98)

            Segmentado(opciones: ["Mis productos · \(mios.count)", "Todas · \(CatalogoApps.productos.count)"], elegido: Binding(get: { soloTodas ? 1 : 0 }, set: { v in withAnimation(Movimiento.suave) { soloTodas = v == 1 } }))
                .padding(.top, 28)

            if !soloTodas {
                Text("Mis productos").texto(tam: 20, peso: 600).padding(.top, 30).padding(.bottom, 14)
                if mios.isEmpty {
                    Text("Aún no tienes productos asignados. El CEO te los asigna desde aquí.").texto(.fila, Tono.texto2)
                } else {
                    LazyVGrid(columns: columnas, alignment: .leading, spacing: 16) {
                        ForEach(mios) { f in TarjetaProducto(f: f, mia: true) }
                    }
                }
            }

            HStack(spacing: 8) {
                Text("Todas las apps").texto(tam: 20, peso: 600).padding(.trailing, 28)
                ScrollView(.horizontal) {
                    HStack(spacing: 8) {
                        FiltroChip("Todas", elegido: filtro == nil, ns: ns) { filtro = nil }
                        ForEach(CategoriaApp.filtros, id: \.self) { c in FiltroChip(c.rawValue, elegido: filtro == c, ns: ns) { filtro = c } }
                    }
                }
                .scrollIndicators(.never)
            }
            .padding(.top, 34).padding(.bottom, 14)

            LazyVGrid(columns: columnas, alignment: .leading, spacing: 16) {
                ForEach(CatalogoApps.filtrar(filtro)) { f in TarjetaProducto(f: f, mia: false) }
            }
            .animation(Movimiento.suave, value: filtro)
        }
    }
}

private struct FiltroChip: View {
    let titulo: String, elegido: Bool, ns: Namespace.ID, accion: () -> Void
    init(_ t: String, elegido: Bool, ns: Namespace.ID, accion: @escaping () -> Void) { titulo = t; self.elegido = elegido; self.ns = ns; self.accion = accion }
    var body: some View {
        Button { withAnimation(Movimiento.rapido) { accion() } } label: {
            Text(titulo).texto(.interfaz, elegido ? Tono.azulTexto : Tono.texto2)
                .padding(.horizontal, 14).frame(height: 32)
                .background {
                    if elegido { Capsule().fill(Tono.azulSuave).matchedGeometryEffect(id: "filtro", in: ns) }
                    else { Capsule().fill(Color.white.opacity(0.06)) }
                }
                .contentShape(Capsule())
        }
        .buttonStyle(Presionable(escala: 0.95))
    }
}

/// Control segmentado con la píldora que se desliza (matchedGeometry).
struct Segmentado: View {
    let opciones: [String]
    @Binding var elegido: Int
    @Namespace private var ns
    var body: some View {
        HStack(spacing: 2) {
            ForEach(opciones.indices, id: \.self) { i in
                Button { elegido = i } label: {
                    Text(opciones[i]).texto(.cuerpo, elegido == i ? Tono.texto : Tono.texto2)
                        .padding(.horizontal, 22).frame(height: 40)
                        .background { if elegido == i { RoundedRectangle(cornerRadius: 11, style: .continuous).fill(Color(hex: 0x3A3A37)).matchedGeometryEffect(id: "seg", in: ns) } }
                        .contentShape(Rectangle())
                }
                .buttonStyle(Presionable(escala: 0.97))
            }
        }
        .padding(3)
        .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.black.opacity(0.25)))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Color.white.opacity(0.08)))
        .fixedSize()
    }
}

struct TarjetaProducto: View {
    @Environment(EstadoApp.self) private var e
    let f: FichaApp, mia: Bool
    @State private var encima = false
    var body: some View {
        let ceo = e.persona.rol == .ceo
        let tiene = Reglas.tieneApp(f.id, e.persona)
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top) {
                InsigniaApp(colores: f.id.colores, simbolo: f.id.simbolo, tam: 76)
                Spacer()
                HStack(spacing: 6) { ForEach(f.integraciones.prefix(3), id: \.self) { IconoIntegracion(i: $0) } }
            }
            Text(f.nombre).texto(tam: 17, peso: 600).lineLimit(1).minimumScaleFactor(0.8).padding(.top, 16)
            Text(f.detalle.replacingOccurrences(of: " · ", with: "  ·  ")).texto(.fila, Tono.texto3).padding(.top, 3)
            Text(mia ? "Asignada" : usan).texto(.fila, Tono.texto3).padding(.top, 2)
            HStack(spacing: 8) {
                Button { e.abrirApp(f.id) } label: {
                    Text("Abrir").texto(.cuerpo, Tono.sobreAzul).frame(maxWidth: .infinity).frame(height: 38).background(Capsule().fill(Tono.azul)).contentShape(Capsule())
                }
                .buttonStyle(Presionable()).disabled(!tiene).opacity(tiene ? 1 : 0.45)
                Button { e.abrirApp(f.id, editar: true) } label: {
                    Text("Editar").texto(.cuerpo, Tono.texto).frame(maxWidth: .infinity).frame(height: 38).background(Capsule().fill(Color.white.opacity(0.08))).contentShape(Capsule())
                }
                .buttonStyle(Presionable()).disabled(!tiene).opacity(tiene ? 1 : 0.45)
                if ceo && !mia { MenuAsignar(app: f.id) }
            }
            .padding(.top, 14)
        }
        .padding(20)
        .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(encima ? Color(hex: 0x353533) : Color(hex: 0x2E2E2C)))
        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(Color.white.opacity(encima ? 0.1 : 0.05)))
        .onHover { h in withAnimation(Movimiento.rapido) { encima = h } }
        .contextMenu {
            Button("Abrir") { e.abrirApp(f.id) }
            Button("Editar") { e.abrirApp(f.id, editar: true) }
        }
    }
    private var usan: String {
        let n = e.usuarios(f.id)
        return n == 0 ? "Sin asignar" : (n == 1 ? "La usa 1 persona" : "La usan \(n) personas")
    }
}

/// «Asignar…»: solo el CEO; alterna la app para cada persona del equipo.
private struct MenuAsignar: View {
    @Environment(EstadoApp.self) private var e
    let app: AppID
    var body: some View {
        let equipo = e.personasDePrueba.filter { $0.rol != .ceo }
        Menu {
            if equipo.isEmpty { Text("Aún no hay personas en tu equipo") }
            ForEach(equipo) { p in
                Button { e.alternarAsignacion(app, persona: p.id) } label: {
                    if (e.asignaciones[p.id] ?? []).contains(app) { Label(p.nombreCompleto, systemImage: "checkmark") } else { Text(p.nombreCompleto) }
                }
            }
        } label: {
            Image(systemName: "person.badge.plus").font(.system(size: 13, weight: .medium)).foregroundStyle(Tono.azulTexto)
                .frame(width: 38, height: 38).background(Circle().fill(Color.white.opacity(0.08))).contentShape(Circle())
        }
        .menuStyle(.button).buttonStyle(Presionable()).menuIndicator(.hidden).fixedSize()
        .help("Asignar…")
    }
}

/// Ícono de integración (Simple Icons, CC0) con el color de su marca.
struct IconoIntegracion: View {
    let i: Integracion
    var body: some View {
        let (archivo, color): (String, UInt32) = switch i {
        case .instagram: ("instagram", 0xE4405F)
        case .tiktok: ("tiktok", 0xFAF9F5)
        case .pinterest: ("pinterest", 0xE60023)
        case .figma: ("figma", 0xF24E1E)
        case .meta: ("meta", 0x0866FF)
        case .gmail: ("gmail", 0xEA4335)
        case .whatsapp: ("whatsapp", 0x25D366)
        case .drive: ("googledrive", 0x4285F4)
        case .youtube: ("youtube", 0xFF0000)
        }
        Group {
            if let img = Plataforma.plantilla(svg: RecursosApp.paquete.url(forResource: archivo, withExtension: "svg", subdirectory: "Recursos/integraciones")) {
                img.resizable().scaledToFit().foregroundStyle(Color(hex: color))
            } else { Circle().fill(Color(hex: color)) }
        }
        .frame(width: 20, height: 20)
        .help(archivo.capitalized)
    }
}
