import SwiftUI
import Nucleo
import Diseno

func dinero(_ v: Double) -> String {
    let f = NumberFormatter(); f.numberStyle = .decimal; f.maximumFractionDigits = 0; f.locale = Locale(identifier: "es_MX")
    return (v < 0 ? "-$" : "$") + (f.string(from: NSNumber(value: abs(v))) ?? "0")
}

/// Una cifra con su rótulo.
struct Cifra: View {
    let titulo: String, valor: String
    var nota: String? = nil
    var color: Color = Tono.texto
    var body: some View {
        TarjetaWidget {
            VStack(alignment: .leading, spacing: 3) {
                Text(titulo.uppercased()).texto(.seccion, Tono.texto3)
                Text(valor).texto(tam: 26, peso: 600, color).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
                if let nota { Text(nota).texto(.pequeno, Tono.texto3).lineLimit(1) }
            }
            .padding(14).frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

// MARK: Clientes (Figma H3). Referencias: HubSpot (ficha 360°), Linear (lista limpia).

struct PaginaClientes: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            if let id = e.clienteAbierto, let c = e.cliente(id) { FichaCliente(cliente: c).id(id) }
            else {
                CabezaPagina(titulo: "Clientes", detalle: "\(e.empresa.clientes.filter { $0.etapa == .activo }.count) activos · iguala total \(dinero(e.empresa.clientes.filter { $0.etapa == .activo }.reduce(0) { $0 + $1.iguala })) al mes") {
                    Boton("Nuevo cliente", icono: "mas", estilo: .principal) { e.nuevoCliente() }
                }
                if e.empresa.clientes.isEmpty { TarjetaWidget { Vacio(titulo: "Sin clientes", detalle: "Un cliente reúne sus proyectos, sus facturas y sus horas.", accion: ("Crear cliente", { e.nuevoCliente() })) } }
                else { TarjetaWidget { VStack(spacing: 0) { ForEach(e.empresa.clientes) { fila($0) } }.padding(8) } }
            }
        }
    }

    private func fila(_ c: Cliente) -> some View {
        let fs = e.facturas(de: c), pend = Finanzas.porCobrar(fs)
        return Button { withAnimation(Movimiento.menu) { e.clienteAbierto = c.id } } label: {
            HStack(spacing: 12) {
                Avatar(nombre: c.nombre, tam: 38)
                VStack(alignment: .leading, spacing: 1) {
                    Text(c.nombre).texto(.filaFuerte)
                    Text("\(e.proyectos(de: c).count) proyectos · \(c.contacto.isEmpty ? "sin contacto" : c.contacto)").texto(.pequeno, Tono.texto3).lineLimit(1)
                }
                Spacer()
                if pend > 0 { Chip("Por cobrar \(dinero(pend))", .naranja) }
                Chip(c.etapa.rawValue, c.etapa == .activo ? .azul : .naranja)
            }
            .padding(.horizontal, 10).padding(.vertical, 9).contentShape(Rectangle())
        }
        .buttonStyle(Presionable(escala: 0.99))
    }
}

private struct FichaCliente: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    let cliente: Cliente
    @State private var concepto = ""
    @State private var monto = ""

    private func campo<V>(_ k: WritableKeyPath<Cliente, V>, _ vacio: V) -> Binding<V> {
        Binding(get: { e.cliente(cliente.id)?[keyPath: k] ?? vacio }, set: { v in e.cambiar(cliente: cliente.id) { $0[keyPath: k] = v } })
    }

    var body: some View {
        let c = e.cliente(cliente.id) ?? cliente
        let fs = e.facturas(de: c), ps = e.proyectos(de: c)
        let tareas = e.datos.tareas.filter { t in ps.contains { $0.id == t.proyecto } }
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Button { withAnimation(Movimiento.menu) { e.clienteAbierto = nil } } label: { HStack(spacing: 5) { Icono("chevron-izq", 12, Tono.azulTexto); Text("Clientes").texto(.interfaz, Tono.azulTexto) } }.buttonStyle(.plain)
                Spacer()
                Button { e.borrar(cliente: c.id) } label: { Icono("basura", 14, Tono.rojo).frame(width: 34, height: 34) }.buttonStyle(.plain)
            }.padding(.top, telefono ? 8 : 76)
            HStack(spacing: 14) {
                Avatar(nombre: c.nombre, tam: 56)
                TextField("Nombre", text: campo(\.nombre, "")).textFieldStyle(.plain).texto(tam: 28, peso: 600).frame(height: 40)
            }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 150), spacing: 12)], spacing: 12) {
                Cifra(titulo: "Facturado", valor: dinero(fs.filter { $0.estado == .pagada }.reduce(0) { $0 + $1.monto }), nota: "cobrado")
                Cifra(titulo: "Por cobrar", valor: dinero(Finanzas.porCobrar(fs)), color: Finanzas.vencido(fs, ahora: Date()) > 0 ? Tono.naranja : Tono.texto)
                Cifra(titulo: "Horas", valor: String(format: "%.1f h", e.horas(de: c)), nota: "medidas en sus tareas")
                Cifra(titulo: "Avance", valor: "\(Int(Plan.avance(tareas) * 100)) %", nota: "\(tareas.filter(\.hecha).count) de \(tareas.count) tareas")
            }
            if telefono { datos(c); proyectos(c, ps); facturas(c, fs) }
            else { HStack(alignment: .top, spacing: 14) { VStack(spacing: 14) { proyectos(c, ps); facturas(c, fs) }.frame(maxWidth: .infinity); datos(c).frame(width: 340) } }
        }
    }

    private func datos(_ c: Cliente) -> some View {
        BloqueFicha(titulo: "Datos") {
            CampoMenu(etiqueta: "Etapa", valor: c.etapa.rawValue) { ForEach(EtapaCliente.allCases, id: \.self) { s in Button(s.rawValue) { e.cambiar(cliente: c.id) { $0.etapa = s } } } }
            CampoTexto(etiqueta: "Contacto", texto: campo(\.contacto, ""))
            CampoTexto(etiqueta: "Correo", texto: campo(\.correo, ""))
            HStack { Text("Iguala mensual").texto(.interfaz, Tono.texto3); Spacer(); TextField("0", value: campo(\.iguala, 0), format: .number).textFieldStyle(.plain).multilineTextAlignment(.trailing).texto(.interfaz).frame(width: 90) }.frame(minHeight: 34)
            Text("NOTAS").texto(.seccion, Tono.texto3).padding(.top, 6)
            TextEditor(text: campo(\.notas, "")).scrollContentBackground(.hidden).texto(.interfaz).frame(minHeight: 70)
        }
    }

    private func proyectos(_ c: Cliente, _ ps: [Proyecto]) -> some View {
        BloqueFicha(titulo: "Proyectos") {
            if ps.isEmpty { Text("Sin proyectos todavía.").texto(.interfaz, Tono.texto3) }
            ForEach(ps) { p in
                let ts = e.datos.tareas.filter { $0.proyecto == p.id }
                Button { e.ir(a: .proyectos); e.proyectoAbierto = p.id } label: {
                    HStack { Text(p.nombre).texto(.filaFuerte).lineLimit(1); Spacer(); Chip(Plan.salud(p, tareas: ts, ahora: Date()).rawValue, .azul); Text("\(Int(Plan.avance(ts) * 100)) %").texto(.pequeno, Tono.texto3) }.padding(.vertical, 5).contentShape(Rectangle())
                }.buttonStyle(.plain)
            }
            Boton("Nuevo proyecto", icono: "mas", estilo: .secundario) { e.nuevoProyecto(de: c) }.fixedSize().padding(.top, 6)
        }
    }

    private func facturas(_ c: Cliente, _ fs: [Factura]) -> some View {
        BloqueFicha(titulo: "Facturas") {
            ForEach(fs) { f in FilaFactura(f: f) }
            if fs.isEmpty { Text("Sin facturas.").texto(.interfaz, Tono.texto3) }
            HStack(spacing: 8) {
                TextField("Concepto", text: $concepto).textFieldStyle(.plain).texto(.interfaz)
                TextField("Monto", text: $monto).textFieldStyle(.plain).texto(.interfaz).frame(width: 70).multilineTextAlignment(.trailing)
                Boton("Facturar", estilo: .principal) {
                    if let m = Double(monto.replacingOccurrences(of: ",", with: "")), m > 0 { e.nuevaFactura(cliente: c.id, concepto: concepto.isEmpty ? "Servicios" : concepto, monto: m); concepto = ""; monto = "" }
                }.fixedSize()
            }.padding(.top, 6)
        }
    }
}

struct FilaFactura: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    let f: Factura
    var body: some View {
        let est = Finanzas.estadoReal(f, ahora: Date())
        let titulo = VStack(alignment: .leading, spacing: 1) {
            Text("\(f.numero) · \(f.concepto)").texto(.filaFuerte).lineLimit(telefono ? 2 : 1)
            Text("\(e.cliente(f.cliente)?.nombre ?? "Sin cliente") · vence \(PaginaMensajes.hora(f.vence))").texto(.pequeno, Tono.texto3).lineLimit(1)
        }
        let cobrar = HStack(spacing: 6) {
            if f.estado == .enviada, let u = f.enlace { Boton("Copiar link", estilo: .secundario) { NSPasteboard.general.clearContents(); NSPasteboard.general.setString(u, forType: .string); e.web.avisar("Link copiado", detalle: f.numero) }.fixedSize() }
            if f.estado == .enviada { Boton("Cobrada", icono: "check", estilo: .secundario) { e.marcarPagada(f.id) }.fixedSize() }
        }
        let cifras = HStack(spacing: 8) { Text(dinero(f.monto)).texto(.filaFuerte).monospacedDigit(); Chip(est, est == "Pagada" ? .azul : (est == "Vencida" || est == "Incobrable" ? .rojo : .naranja)).fixedSize() }
        Group {
            if telefono {
                VStack(alignment: .leading, spacing: 6) { titulo; HStack { cifras; Spacer(); cobrar } }
            } else {
                HStack(spacing: 10) { titulo; Spacer(minLength: 6); cifras; cobrar }
            }
        }
        .padding(.vertical, 4)
        .contextMenu {
            if f.estado == .enviada { Button("Marcar incobrable") { e.marcarIncobrable(f.id) } }
            if f.estado != .anulada && f.estado != .pagada { Button("Anular factura") { e.anular(factura: f.id) } }
        }
    }
}

// MARK: Finanzas (Figma F1). Referencias: Stripe Dashboard (cobrado, por cobrar), QuickBooks (facturas y gastos).

struct PaginaFinanzas: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    @State private var gConcepto = ""
    @State private var gMonto = ""
    @State private var gCategoria = "Operación"
    private let ahora = Date()

    var body: some View {
        let em = e.empresa
        let cobrado = Finanzas.cobrado(em.facturas, mes: ahora), gastado = Finanzas.gastado(em.gastos, mes: ahora)
        let pendientes = Finanzas.igualasPendientes(em.clientes, em.facturas, mes: ahora)
        VStack(alignment: .leading, spacing: 16) {
            CabezaPagina(titulo: "Finanzas", detalle: "Este mes · \(dinero(cobrado)) cobrado · \(dinero(gastado)) gastado") {
                if !pendientes.isEmpty { Boton("Emitir \(pendientes.count) \(pendientes.count == 1 ? "iguala" : "igualas")", icono: "factura", estilo: .principal) { e.emitirIgualas() } }
            }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: telefono ? 150 : 180), spacing: 12)], spacing: 12) {
                Cifra(titulo: "Cobrado", valor: dinero(cobrado), nota: "este mes")
                Cifra(titulo: "Por cobrar", valor: dinero(Finanzas.porCobrar(em.facturas)), nota: "facturas enviadas")
                Cifra(titulo: "Vencido", valor: dinero(Finanzas.vencido(em.facturas, ahora: ahora)), color: Finanzas.vencido(em.facturas, ahora: ahora) > 0 ? Tono.rojo : Tono.texto)
                Cifra(titulo: "Gastos", valor: dinero(gastado), nota: "este mes")
                Cifra(titulo: "Utilidad", valor: dinero(Finanzas.utilidad(cobrado: cobrado, gastado: gastado)), color: cobrado - gastado < 0 ? Tono.rojo : Tono.texto)
                Cifra(titulo: "Pronóstico", valor: dinero(Finanzas.pronostico(em.oportunidades)), nota: "ventas por cerrar")
            }
            antiguedad(em)
            flujo(em)
            if telefono { facturas(em); gastos(em) } else { HStack(alignment: .top, spacing: 14) { facturas(em).frame(maxWidth: .infinity); gastos(em).frame(width: 380) } }
        }
        .onAppear { e.recordarCobros() }
    }

    /// Lo que se debe, por antigüedad. Barra única con tramos de color fijo.
    private func antiguedad(_ em: DatosEmpresa) -> some View {
        let a = Finanzas.antiguedad(em.facturas, ahora: ahora), total = a.reduce(0) { $0 + $1.monto }
        let colores: [Color] = [Tono.azul, Tono.naranja, Tono.rojo.opacity(0.75), Tono.rojo]
        return BloqueFicha(titulo: "Por cobrar, por antigüedad") {
            if total == 0 { Text("Nada pendiente de cobro.").texto(.interfaz, Tono.texto3) } else {
                GeometryReader { g in
                    HStack(spacing: 2) { ForEach(a.indices, id: \.self) { i in if a[i].monto > 0 { RoundedRectangle(cornerRadius: 4).fill(colores[i]).frame(width: max(6, g.size.width * a[i].monto / total)) } } }
                }.frame(height: 10)
                HStack(spacing: 14) { ForEach(a.indices, id: \.self) { i in HStack(spacing: 5) { Circle().fill(colores[i]).frame(width: 7, height: 7); Text("\(a[i].rotulo) \(dinero(a[i].monto))").texto(.pequeno, Tono.texto2) } } }
            }
        }
    }

    /// Entradas y salidas de los últimos 14 días (base efectivo).
    private func flujo(_ em: DatosEmpresa) -> some View {
        let d = Finanzas.flujo(em.facturas, em.gastos, dias: 14, ahora: ahora), m = max(1, d.map { max($0.entra, $0.sale) }.max() ?? 1)
        return BloqueFicha(titulo: "Flujo de caja · 14 días") {
            HStack(alignment: .bottom, spacing: 4) {
                ForEach(d.indices, id: \.self) { i in
                    VStack(spacing: 2) {
                        RoundedRectangle(cornerRadius: 2).fill(Tono.azul).frame(height: max(2, 44 * d[i].entra / m))
                        RoundedRectangle(cornerRadius: 2).fill(Tono.rojo.opacity(0.7)).frame(height: max(2, 44 * d[i].sale / m))
                    }.frame(maxWidth: .infinity)
                }
            }.frame(height: 96, alignment: .bottom)
            HStack(spacing: 14) { HStack(spacing: 5) { Circle().fill(Tono.azul).frame(width: 7, height: 7); Text("Entra").texto(.pequeno, Tono.texto2) }; HStack(spacing: 5) { Circle().fill(Tono.rojo.opacity(0.7)).frame(width: 7, height: 7); Text("Sale").texto(.pequeno, Tono.texto2) } }
        }
    }

    private func facturas(_ em: DatosEmpresa) -> some View {
        BloqueFicha(titulo: "Facturas") {
            if em.facturas.isEmpty { Vacio(titulo: "Sin facturas", detalle: "Factura desde la ficha de un cliente o emite las igualas del mes.") }
            ForEach(em.facturas) { FilaFactura(f: $0) }
        }
    }

    private func gastos(_ em: DatosEmpresa) -> some View {
        BloqueFicha(titulo: "Gastos") {
            ForEach(em.gastos) { g in
                HStack { VStack(alignment: .leading, spacing: 1) { Text(g.concepto).texto(.filaFuerte).lineLimit(1); Text("\(g.categoria) · \(PaginaMensajes.hora(g.fecha))").texto(.pequeno, Tono.texto3) }; Spacer(); Text(dinero(g.monto)).texto(.filaFuerte).monospacedDigit()
                    Button { e.quitar(gasto: g.id) } label: { Icono("cerrar", 9, Tono.texto3).frame(width: 22, height: 22) }.buttonStyle(.plain) }.padding(.vertical, 3)
            }
            HStack(spacing: 6) {
                TextField("Gasto", text: $gConcepto).textFieldStyle(.plain).texto(.interfaz)
                TextField("Monto", text: $gMonto).textFieldStyle(.plain).texto(.interfaz).frame(width: 64).multilineTextAlignment(.trailing)
                Menu(gCategoria) { ForEach(["Operación", "Producción", "Herramientas", "Nómina", "Impuestos"], id: \.self) { c in Button(c) { gCategoria = c } } }.menuStyle(.button).buttonStyle(.plain).texto(.pequeno, Tono.azulTexto).fixedSize()
                Boton("Anotar", estilo: .principal) { if let m = Double(gMonto), m > 0 { e.agregarGasto(gConcepto.isEmpty ? "Gasto" : gConcepto, m, categoria: gCategoria); gConcepto = ""; gMonto = "" } }.fixedSize()
            }.padding(.top, 6)
        }
    }
}

// MARK: Ventas (Figma J2). Referencias: Pipedrive (columnas por etapa y pronóstico).

struct PaginaVentas: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    @State private var titulo = ""
    @State private var valor = ""
    @State private var etapa: EtapaVenta = .lead

    var body: some View {
        let os = e.empresa.oportunidades
        VStack(alignment: .leading, spacing: 16) {
            CabezaPagina(titulo: "Ventas", detalle: "Pronóstico \(dinero(Finanzas.pronostico(os))) · ganadas \(dinero(os.filter { $0.etapa == .ganada }.reduce(0) { $0 + $1.valor }))") { EmptyView() }
            HStack(spacing: 8) {
                TextField("Oportunidad nueva…", text: $titulo).textFieldStyle(.plain).texto(.fila)
                TextField("Valor", text: $valor).textFieldStyle(.plain).texto(.fila).frame(width: 80).multilineTextAlignment(.trailing)
                Boton("Agregar", icono: "mas", estilo: .principal) { agregar() }.fixedSize()
            }
            .padding(.horizontal, 14).frame(height: 44).background(RoundedRectangle(cornerRadius: 13, style: .continuous).fill(Color.white.opacity(0.05)))
            if telefono {
                Segmentos(opciones: EtapaVenta.allCases.map { ($0, $0.rawValue) }, elegida: $etapa)
                columna(etapa, os)
            } else {
                HStack(alignment: .top, spacing: 12) { ForEach(EtapaVenta.allCases.filter { $0 != .perdida }, id: \.self) { columna($0, os) } }
            }
        }
    }

    private func agregar() {
        guard !titulo.isEmpty, let v = Double(valor.replacingOccurrences(of: ",", with: "")) else { return }
        e.nuevaOportunidad(titulo, valor: v); titulo = ""; valor = ""
    }

    private func columna(_ et: EtapaVenta, _ os: [Oportunidad]) -> some View {
        let items = os.filter { $0.etapa == et }
        return VStack(alignment: .leading, spacing: 8) {
            HStack { Text(et.rawValue.uppercased()).texto(.seccion, Tono.texto3); Spacer(); Text(dinero(items.reduce(0) { $0 + $1.valor })).texto(.pequeno, Tono.texto3) }
            ForEach(items) { o in
                VStack(alignment: .leading, spacing: 4) {
                    Text(o.titulo).texto(.filaFuerte).lineLimit(2)
                    Text(e.cliente(o.cliente)?.nombre ?? "Sin cliente").texto(.pequeno, Tono.texto3)
                    HStack { Text(dinero(o.valor)).texto(.filaFuerte).monospacedDigit(); Spacer()
                        Menu { ForEach(EtapaVenta.allCases, id: \.self) { s in Button(s.rawValue) { e.mover(oportunidad: o.id, a: s) } }; Divider(); Button("Borrar", role: .destructive) { e.borrar(oportunidad: o.id) } } label: { Icono("mas-opciones", 13, Tono.texto3).frame(width: 26, height: 22) }.menuStyle(.button).buttonStyle(.plain).menuIndicator(.hidden).fixedSize() }
                }
                .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Tono.tarjeta))
            }
            if items.isEmpty { Text("Nada aquí").texto(.interfaz, Tono.texto3).frame(maxWidth: .infinity).padding(.vertical, 18) }
        }
        .padding(10).frame(maxWidth: .infinity, alignment: .topLeading)
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Color.white.opacity(0.04)))
    }
}

// MARK: Team y Overview de empresa

struct PaginaTeam: View {
    @Environment(EstadoApp.self) private var e
    var body: some View {
        let gente = e.personasDePrueba.isEmpty ? [e.persona] : e.personasDePrueba
        VStack(alignment: .leading, spacing: 16) {
            CabezaPagina(titulo: "Team", detalle: "\(gente.count) personas · \(e.empresa.agentes.count) agentes") { EmptyView() }
            TarjetaWidget {
                VStack(spacing: 0) {
                    ForEach(gente, id: \.id) { p in
                        let cadena = Equipo.cadena(de: p.id, personas: gente), a_cargo = Equipo.reportes(de: p.id, personas: gente)
                        let tareas = e.datos.tareas.filter { $0.responsable == p.nombre && !$0.hecha && !$0.titulo.isEmpty }
                        HStack(spacing: 12) {
                            Avatar(nombre: p.nombre, tam: 38).padding(.leading, CGFloat(cadena.count) * 18)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(p.nombreCompleto).texto(.filaFuerte)
                                Text("\(p.rol.nombre)\(cadena.first.map { " · reporta a \($0.nombre)" } ?? "")").texto(.pequeno, Tono.texto3).lineLimit(1)
                            }
                            Spacer()
                            if !a_cargo.isEmpty { Chip("\(a_cargo.count) a cargo", .azul) }
                            Chip("\(tareas.count) pendientes", tareas.count > 5 ? .naranja : .azul)
                            Button { e.abrir(hilo: e.hilo(con: p.nombre)); e.ir(a: .mensajes) } label: { Icono("mensajes", 14, Tono.azulTexto).frame(width: 30, height: 30) }.buttonStyle(.plain).help("Escribirle")
                        }
                        .padding(.horizontal, 12).padding(.vertical, 8)
                    }
                    ForEach(e.empresa.agentes) { a in
                        HStack(spacing: 12) {
                            Avatar(nombre: a.nombre, tam: 38)
                            VStack(alignment: .leading, spacing: 1) { Text(a.nombre).texto(.filaFuerte); Text("Agente · \(a.rol)").texto(.pequeno, Tono.texto3).lineLimit(1) }
                            Spacer(); Chip(a.estado.rawValue, .azul)
                            Button { e.agenteAbierto = a.id; e.ir(a: .agentes) } label: { Icono("chevron-der", 12, Tono.texto3).frame(width: 30, height: 30) }.buttonStyle(.plain)
                        }
                        .padding(.horizontal, 12).padding(.vertical, 8)
                    }
                }
                .padding(.vertical, 6)
            }
        }
    }
}

/// Overview de empresa y Reportes: lo mismo que ya está conectado, en una sola vista de dirección.
struct PaginaDireccion: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    private let ahora = Date()
    var body: some View {
        let em = e.empresa, tareas = e.datos.tareas.filter { !$0.titulo.isEmpty }
        let cobrado = Finanzas.cobrado(em.facturas, mes: ahora), gastado = Finanzas.gastado(em.gastos, mes: ahora)
        VStack(alignment: .leading, spacing: 16) {
            CabezaPagina(titulo: e.pagina.titulo, detalle: "Todo conectado: tareas, clientes, cobros y agentes") { EmptyView() }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: telefono ? 150 : 180), spacing: 12)], spacing: 12) {
                Cifra(titulo: "Utilidad del mes", valor: dinero(cobrado - gastado), nota: "cobrado − gastado", color: cobrado - gastado < 0 ? Tono.rojo : Tono.texto)
                Cifra(titulo: "Por cobrar", valor: dinero(Finanzas.porCobrar(em.facturas)), nota: "\(dinero(Finanzas.vencido(em.facturas, ahora: ahora))) vencido")
                Cifra(titulo: "Pronóstico", valor: dinero(Finanzas.pronostico(em.oportunidades)), nota: "\(em.oportunidades.filter { $0.etapa != .ganada && $0.etapa != .perdida }.count) oportunidades")
                Cifra(titulo: "Avance de tareas", valor: "\(Int(Plan.avance(tareas) * 100)) %", nota: "\(tareas.filter(\.hecha).count) de \(tareas.count)")
                Cifra(titulo: "Clientes activos", valor: "\(em.clientes.filter { $0.etapa == .activo }.count)", nota: "iguala \(dinero(em.clientes.filter { $0.etapa == .activo }.reduce(0) { $0 + $1.iguala }))")
                Cifra(titulo: "Agentes", valor: "\(em.agentes.filter { $0.estado == .trabajando }.count) trabajando", nota: "US$ \(String(format: "%.2f", em.agentes.reduce(0) { $0 + $1.gastoMes })) en IA")
            }
            BloqueFicha(titulo: "Por cliente") {
                ForEach(em.clientes.filter { $0.etapa == .activo }) { c in
                    let ts = tareas.filter { t in e.proyectos(de: c).contains { $0.id == t.proyecto } }, fs = e.facturas(de: c)
                    let gasto = em.gastos.filter { $0.cliente == c.id }.reduce(0) { $0 + $1.monto }, ingreso = fs.filter { $0.estado == .pagada }.reduce(0) { $0 + $1.monto }
                    HStack(spacing: 10) {
                        Avatar(nombre: c.nombre, tam: 30)
                        Text(c.nombre).texto(.filaFuerte).frame(width: 110, alignment: .leading)
                        BarraAvance(valor: Plan.avance(ts))
                        Text("\(Int(Plan.avance(ts) * 100)) %").texto(.pequeno, Tono.texto3).frame(width: 40, alignment: .trailing)
                        Text(dinero(ingreso - gasto)).texto(.filaFuerte, ingreso - gasto < 0 ? Tono.rojo : Tono.texto).monospacedDigit().frame(width: 80, alignment: .trailing)
                    }.padding(.vertical, 4)
                }
            }
        }
    }
}
