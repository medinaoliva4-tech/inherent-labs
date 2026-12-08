import SwiftUI
import Nucleo
import Diseno

/// Departamentos (imagen del 7 dic): quién está en cada uno, quién lo dirige y qué le corresponde.
/// El CEO crea, edita y archiva; lo que cambia se ve en la barra lateral y en el menú de workspaces.
struct PaginaDepartamentos: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    @State private var verArchivados = false
    private let columnas = [GridItem(.adaptive(minimum: 300, maximum: 420), spacing: 16, alignment: .top)]

    var body: some View {
        let ceo = e.persona.rol == .ceo
        VStack(alignment: .leading, spacing: 0) {
            let cabeza = telefono ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12)) : AnyLayout(HStackLayout(alignment: .bottom))
            cabeza {
                VStack(alignment: .leading, spacing: 10) {
                    Text("Departamentos").texto(.pantalla)
                    Text("Quién está en cada uno, quién lo dirige y qué le corresponde. El departamento define el workspace; el rol, las responsabilidades.")
                        .texto(.cuerpo, Tono.texto2).fixedSize(horizontal: false, vertical: true)
                }
                if !telefono { Spacer(minLength: 20) }
                if ceo { Boton("Nuevo departamento", icono: "mas", estilo: .principal) { e.nuevoDepartamento() }.fixedSize() }
            }
            .padding(.top, telefono ? 8 : 98)

            LazyVGrid(columns: columnas, alignment: .leading, spacing: 16) {
                ForEach(e.org.activos) { f in TarjetaDepartamento(f: f) }
            }
            .padding(.top, 26)
            .animation(Movimiento.suave, value: e.org)

            if !e.org.archivados.isEmpty {
                Button { withAnimation(Movimiento.suave) { verArchivados.toggle() } } label: {
                    HStack(spacing: 6) {
                        Text("ARCHIVADOS · \(e.org.archivados.count)").texto(.seccion, Tono.texto3)
                        Image(systemName: "chevron.down").font(.system(size: 10, weight: .semibold)).foregroundStyle(Tono.texto3).rotationEffect(.degrees(verArchivados ? 0 : -90))
                    }
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain).padding(.top, 28)
                if verArchivados {
                    ForEach(e.org.archivados) { f in
                        HStack {
                            Text(f.nombre).texto(.fila, Tono.texto2)
                            Spacer()
                            if ceo { Boton("Restaurar") { e.archivar(departamento: f.id, false) }.fixedSize() }
                        }
                        .padding(.horizontal, 16).frame(height: 48).background(RoundedRectangle(cornerRadius: 14, style: .continuous).fill(Color.white.opacity(0.04)))
                        .transition(.opacity)
                    }
                }
            }
        }
    }
}

struct TarjetaDepartamento: View {
    @Environment(EstadoApp.self) private var e
    let f: FichaDepartamento
    @State private var encima = false
    var body: some View {
        let ceo = e.persona.rol == .ceo
        Button { if ceo { withAnimation(Movimiento.menu) { e.departamentoEditado = f } } else { e.entrar(a: .departamento(f.departamento)) } } label: {
            VStack(alignment: .leading, spacing: 0) {
                HStack(alignment: .firstTextBaseline) {
                    Text(f.nombre).texto(tam: 19, peso: 600).lineLimit(1)
                    Spacer()
                    Chip(personasTexto, .neutro, alto: 22)
                }
                Text("Dirige: \(f.dirige.map { "\($0) (\(f.jerarquia.advisors.isEmpty ? "Head" : "advisor"))" } ?? "sin asignar")").texto(.fila, Tono.texto2).padding(.top, 10)
                Text("Equipo: \(f.equipo.isEmpty ? "sin asignar" : f.equipo.joined(separator: ", "))").texto(.detalle, Tono.texto3).lineLimit(1).padding(.top, 4)
                Text("PÁGINAS EN SU BARRA").texto(.seccion, Tono.texto3).padding(.top, 14)
                Text(f.paginas.joined(separator: "  ·  ")).texto(.fila).lineLimit(2).fixedSize(horizontal: false, vertical: true).padding(.top, 5)
                Text("APPS").texto(.seccion, Tono.texto3).padding(.top, 12)
                HStack(spacing: 6) {
                    ForEach(f.apps) { a in InsigniaApp(colores: a.colores, simbolo: a.simbolo, tam: 30).help(CatalogoApps.ficha(a).nombre) }
                    if f.apps.isEmpty { Text("Ninguna todavía").texto(.detalle, Tono.texto3).frame(height: 30) }
                }
                .padding(.top, 6)
                if !f.descripcion.isEmpty { Text(f.descripcion).texto(.detalle, Tono.texto3).lineLimit(2).fixedSize(horizontal: false, vertical: true).padding(.top, 10) }
                if !f.jerarquia.faltantes().isEmpty {
                    Text("Falta: \(f.jerarquia.faltantes().joined(separator: ", "))").texto(.pequeno, Tono.naranja).padding(.top, 8)
                }
            }
            .padding(20).frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 22, style: .continuous).fill(encima ? Color(hex: 0x353533) : Color(hex: 0x2E2E2C)))
            .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).strokeBorder(Color.white.opacity(encima ? 0.1 : 0.05)))
            .contentShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        }
        .buttonStyle(Presionable(escala: 0.99))
        .onHover { h in withAnimation(Movimiento.rapido) { encima = h } }
        .contextMenu {
            Button("Abrir su workspace") { e.entrar(a: .departamento(f.departamento)) }
            if ceo { Button("Editar…") { e.departamentoEditado = f }; Button("Archivar") { e.archivar(departamento: f.id) } }
        }
        .help(ceo ? "Editar \(f.nombre)" : "Entrar a \(f.nombre)")
    }
    private var personasTexto: String {
        let n = f.personas, ag = f.jerarquia.agenticos.count
        return "\(n) \(n == 1 ? "persona" : "personas")" + (ag > 0 ? " · \(ag) agéntico" : "")
    }
}

/// Crear o editar un departamento: nombre, jerarquía, páginas de su barra y apps. Esc o clic fuera cancelan.
struct EditorDepartamento: View {
    @Environment(EstadoApp.self) private var e
    @Environment(\.esTelefono) private var telefono
    @State var f: FichaDepartamento
    @State private var nuevaPagina = ""
    @State private var confirmarArchivo = false
    @FocusState private var foco: Bool
    init(ficha: FichaDepartamento) { _f = State(initialValue: ficha) }

    var body: some View {
        let errores = f.jerarquia.errores()
        HojaVidrio {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("DEPARTAMENTO").texto(.seccion, Tono.texto3)
                        TextField("Nombre", text: $f.nombre).textFieldStyle(.plain).texto(tam: 26, peso: 600).focused($foco)
                    }
                    Spacer()
                    BotonMini("xmark") { e.cerrarArriba() }
                }
                ScrollView {
                    VStack(alignment: .leading, spacing: 18) {
                        Campo("Qué hace", texto: $f.descripcion, ayuda: "Una línea: lo que le corresponde")
                        jerarquia
                        paginas
                        VStack(alignment: .leading, spacing: 8) {
                            Text("APPS DEL DEPARTAMENTO").texto(.seccion, Tono.texto3)
                            FlujoChips(CatalogoApps.productos.map { ($0.id.rawValue, $0.nombre, f.apps.contains($0.id)) }) { id in
                                guard let a = AppID(rawValue: id) else { return }
                                if f.apps.contains(a) { f.apps.removeAll { $0 == a } } else { f.apps.append(a) }
                            }
                        }
                    }
                    .padding(.vertical, 18)
                }
                .scrollIndicators(.automatic)
                if let er = errores.first { Text(EstadoApp.texto(er)).texto(.pequeno, Tono.rojo).padding(.bottom, 8) }
                HStack {
                    Button {
                        if confirmarArchivo { e.archivar(departamento: f.id) } else { withAnimation(Movimiento.rapido) { confirmarArchivo = true } }
                    } label: {
                        Label(confirmarArchivo ? "¿Archivar? Clic otra vez" : "Archivar", systemImage: "archivebox").texto(.interfaz, Tono.naranja)
                            .padding(.horizontal, 14).frame(height: 34).background(Capsule().fill(Tono.naranja.opacity(confirmarArchivo ? 0.18 : 0.08)))
                    }
                    .buttonStyle(Presionable())
                    .help("Sale de la barra y del menú de workspaces; se puede restaurar")
                    Spacer()
                    Boton("Cancelar", estilo: .secundario) { e.cerrarArriba() }
                    Boton("Guardar", estilo: .principal) { if e.guardar(departamento: f) { e.cerrarArriba() } }
                        .keyboardShortcut(.defaultAction).disabled(!errores.isEmpty || f.nombre.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .padding(telefono ? 18 : 24).frame(width: telefono ? nil : 640).frame(maxHeight: 700)
        }
        .padding(.vertical, 40)
        .onAppear { foco = f.nombre.isEmpty || f.jerarquia.personas.isEmpty }
    }

    private var jerarquia: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("JERARQUÍA").texto(.seccion, Tono.texto3)
            Text("Head of Operations → advisor (uno o dos) → operadores (uno o dos) u outsource. El coordinador lleva lo que dicta el advisor al outsource.")
                .texto(.detalle, Tono.texto3).fixedSize(horizontal: false, vertical: true)
            HStack(alignment: .top, spacing: 12) {
                Campo("Head of Operations", texto: $f.jerarquia.headOperaciones, ayuda: "Nombre")
                Campo("Coordinador", texto: $f.jerarquia.coordinador, ayuda: f.jerarquia.headOperaciones.isEmpty ? "Por defecto, el Head" : "Por defecto, \(f.jerarquia.headOperaciones)")
            }
            ListaNombres(titulo: "Advisors", maximo: Jerarquia.maxAdvisors, nombres: $f.jerarquia.advisors)
            ListaNombres(titulo: "Operadores", maximo: Jerarquia.maxOperadores, nombres: $f.jerarquia.operadores)
            ListaNombres(titulo: "Outsource", maximo: 6, nombres: $f.jerarquia.outsource)
            ListaNombres(titulo: "Empleados agénticos", maximo: 6, nombres: $f.jerarquia.agenticos)
            // Vista de la cadena, para entender de un vistazo quién responde a quién.
            CadenaJerarquia(j: f.jerarquia)
        }
    }

    private var paginas: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("PÁGINAS EN SU BARRA").texto(.seccion, Tono.texto3)
            FlujoLayout(espacio: 8) {
                ForEach(Array(f.paginas.enumerated()), id: \.offset) { i, p in
                    HStack(spacing: 6) {
                        if i > 0 {
                            Button { f.paginas.swapAt(i, i - 1) } label: { Image(systemName: "chevron.left").font(.system(size: 9, weight: .bold)) }.buttonStyle(.plain).help("Mover antes")
                        }
                        Text(p).texto(.interfaz)
                        Button { _ = withAnimation(Movimiento.rapido) { f.paginas.remove(at: i) } } label: { Image(systemName: "xmark").font(.system(size: 9, weight: .bold)) }.buttonStyle(.plain).help("Quitar")
                    }
                    .foregroundStyle(Tono.texto2)
                    .padding(.horizontal, 12).frame(height: 30).background(Capsule().fill(Color.white.opacity(0.07)))
                }
                TextField("+ Página", text: $nuevaPagina).textFieldStyle(.plain).texto(.interfaz).frame(width: 120)
                    .padding(.horizontal, 12).frame(height: 30).background(Capsule().strokeBorder(Color.white.opacity(0.14), style: StrokeStyle(lineWidth: 1, dash: [4, 3])))
                    .onSubmit {
                        let t = nuevaPagina.trimmingCharacters(in: .whitespaces)
                        if !t.isEmpty, !f.paginas.contains(t) { withAnimation(Movimiento.rapido) { f.paginas.append(t) } }
                        nuevaPagina = ""
                    }
            }
        }
    }
}

/// Nombres con «+» y «×» (hasta un máximo).
struct ListaNombres: View {
    let titulo: String, maximo: Int
    @Binding var nombres: [String]
    @State private var nuevo = ""
    var body: some View {
        HStack(alignment: .center, spacing: 8) {
            Text(titulo).texto(.pequeno, Tono.texto3).frame(width: 96, alignment: .leading)
            FlujoLayout(espacio: 6) {
                ForEach(Array(nombres.enumerated()), id: \.offset) { i, n in
                    HStack(spacing: 6) {
                        Text(n).texto(.interfaz)
                        Button { _ = withAnimation(Movimiento.rapido) { nombres.remove(at: i) } } label: { Image(systemName: "xmark").font(.system(size: 9, weight: .bold)) }.buttonStyle(.plain)
                    }
                    .foregroundStyle(Tono.texto)
                    .padding(.horizontal, 11).frame(height: 28).background(Capsule().fill(Tono.azulSuave))
                }
                if nombres.count < maximo {
                    TextField("+ Agregar", text: $nuevo).textFieldStyle(.plain).texto(.interfaz).frame(width: 96)
                        .padding(.horizontal, 10).frame(height: 28).background(Capsule().strokeBorder(Color.white.opacity(0.14), style: StrokeStyle(lineWidth: 1, dash: [4, 3])))
                        .onSubmit {
                            let t = nuevo.trimmingCharacters(in: .whitespaces)
                            if !t.isEmpty { withAnimation(Movimiento.rapido) { nombres.append(t) } }
                            nuevo = ""
                        }
                } else {
                    Text("máximo \(maximo)").texto(.pequeno, Tono.texto3).frame(height: 28)
                }
            }
        }
    }
}

struct CadenaJerarquia: View {
    let j: Jerarquia
    var body: some View {
        let cadena: [(String, String)] = [
            ("Head", j.headOperaciones.isEmpty ? "—" : j.headOperaciones),
            ("Advisor", j.advisors.isEmpty ? "—" : j.advisors.joined(separator: ", ")),
            ("Opera", (j.operadores + j.outsource.map { "\($0) (out)" }).joined(separator: ", ").ifEmpty("—")),
        ]
        HStack(spacing: 8) {
            ForEach(Array(cadena.enumerated()), id: \.offset) { i, c in
                if i > 0 { Image(systemName: "arrow.right").font(.system(size: 10, weight: .semibold)).foregroundStyle(Tono.texto3) }
                VStack(alignment: .leading, spacing: 1) { Text(c.0).texto(.pequeno, Tono.texto3); Text(c.1).texto(.interfazFuerte).lineLimit(1) }
            }
            Spacer()
            if !j.outsource.isEmpty { Text("Coordina: \(j.coordinadorEfectivo.ifEmpty("falta"))").texto(.pequeno, j.coordinadorEfectivo.isEmpty ? Tono.rojo : Tono.azulTexto) }
        }
        .padding(12).background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(Color.black.opacity(0.18)))
    }
}

extension String { func ifEmpty(_ s: String) -> String { isEmpty ? s : self } }
