import Foundation
import Nucleo

// Comprobaciones de reglas (sin Xcode no hay XCTest). Uso: swift run Pruebas
nonisolated(unsafe) var fallos = 0
nonisolated(unsafe) var total = 0
func comprobar(_ nombre: String, _ ok: Bool) { total += 1; print(ok ? "pasa  " : "FALLA ", nombre); if !ok { fallos += 1 } }
func lanza(_ e: ErrorPermiso, _ f: () throws -> Void) -> Bool { do { try f(); return false } catch { return error as? ErrorPermiso == e } }
func lanzaOrg(_ e: ErrorOrganizacion, _ f: () throws -> Void) -> Bool { do { try f(); return false } catch { return error as? ErrorOrganizacion == e } }

// MARK: Time tracker
var utc = Calendar(identifier: .gregorian); utc.timeZone = TimeZone(identifier: "UTC")!
let base = utc.date(from: DateComponents(year: 2026, month: 12, day: 1, hour: 9))!
func en(_ m: Double) -> Date { base.addingTimeInterval(m * 60) }
var t = TimeTracker()
t.iniciar("A", ahora: en(0)); t.pausar(ahora: en(30)); t.seguir(ahora: en(90))
comprobar("la pausa del almuerzo no cuenta", t.totalDelDia(en(120), calendario: utc) == 60 * 60)
t.iniciar("B", ahora: en(120))
comprobar("iniciar otra detiene la anterior", t.registros.count == 2 && t.registros[0].terminado && t.corriendo)
t.detener(ahora: en(130)); t.seguir(ahora: en(140))
comprobar("detenida no se puede seguir", !t.corriendo && t.totalDelDia(en(200), calendario: utc) == 70 * 60)
var n = TimeTracker(); n.iniciar("noche", ahora: en(14 * 60 + 30))
comprobar("de un día a otro solo cuenta lo de hoy", n.totalDelDia(en(15 * 60 + 20), calendario: utc) == 20 * 60)
comprobar("formato del reloj", reloj(5048) == "01:24:08")

// MARK: Personas de prueba
let ceo = DatosDeEjemplo.rodrigo
let hm = Persona(id: "h", nombre: "Head", rol: .headManager, espacios: [.departamento(.sales)])
var ana = DatosDeEjemplo.ana           // operadora con 3 workspaces
let luis = DatosDeEjemplo.luis         // advisor de Consulting
let otro = Persona(id: "o", nombre: "Otro", rol: .operador, espacios: [.departamento(.videoEditing)])
let cliente = Persona(id: "c", nombre: "Cliente", rol: .cliente)
let externo = Persona(id: "x", nombre: "Externo", rol: .externo, espacios: [.departamento(.graphicDesign)])
let experto = Persona(id: "e", nombre: "Experta", rol: .experto, espacios: [.departamento(.creativity)])

// MARK: Capas y páginas
comprobar("capas: CEO y Head son Management", ceo.rol.capa == .management && hm.rol.capa == .management)
comprobar("capas: experto 2 · advisor 3 · operador 4", experto.rol.capa == .experto && luis.rol.capa == .advisor && ana.rol.capa == .operador)
comprobar("quien no es Management no ve Empresa", !Reglas.puedeVer(.finanzas, ana) && !Reglas.puedeVer(.team, luis) && Reglas.puedeVer(.tareas, ana))
comprobar("CEO y Head Manager ven Finanzas", Reglas.puedeVer(.finanzas, ceo) && Reglas.puedeVer(.finanzas, hm))
let todas: [Pagina] = Pagina.empresa + Pagina.miTrabajo + Pagina.siempre
comprobar("un cliente no entra a la app", todas.allSatisfy { !Reglas.puedeVer($0, cliente) } && Navegacion.secciones(cliente, en: .direccion).isEmpty)
comprobar("un externo tampoco (usa el dashboard web)", !Reglas.puedeEntrar(.departamento(.graphicDesign), externo))
comprobar("aprobar: Management y advisors sí, operador no", Reglas.puedeAprobar(ceo) && Reglas.puedeAprobar(luis) && !Reglas.puedeAprobar(ana))
comprobar("crear proyectos: el experto sí, el operador no", Reglas.puedeCrearProyectos(experto) && !Reglas.puedeCrearProyectos(ana))

// MARK: Workspaces asignados
comprobar("el CEO entra a cualquier workspace", EspacioDeTrabajo.todos.allSatisfy { Reglas.puedeEntrar($0, ceo) } && Reglas.espaciosVisibles(ceo).count == 9)
comprobar("la operadora ve solo sus 3 workspaces, en el orden asignado", Reglas.espaciosVisibles(ana) == [.departamento(.marketing), .departamento(.branding), .departamento(.graphicDesign)])
comprobar("el Head Manager ve Dirección y los suyos", Reglas.espaciosVisibles(hm) == [.direccion, .departamento(.sales)])
comprobar("nadie entra a un workspace no asignado", !Reglas.puedeEntrar(.departamento(.sales), ana) && !Reglas.puedeEntrar(.direccion, luis))
comprobar("solo el CEO asigna workspaces", lanza(.soloCEO) { try Reglas.asignar(espacio: .departamento(.sales), a: &ana, por: hm) })
try Reglas.asignar(espacio: .departamento(.sales), a: &ana, por: ceo)
comprobar("asignado por el CEO, ya entra", Reglas.puedeEntrar(.departamento(.sales), ana))
try Reglas.quitar(espacio: .departamento(.sales), a: &ana, por: ceo)
comprobar("quitado, ya no entra", !Reglas.puedeEntrar(.departamento(.sales), ana))
comprobar("abre en su primer workspace (o Dirección si es Management)", Navegacion.espacioInicial(ana) == .departamento(.marketing) && Navegacion.espacioInicial(ceo) == .direccion)

// MARK: Barra lateral por rol y departamento
let barraCEO = Navegacion.secciones(ceo, en: .direccion)
comprobar("CEO en Dirección: Empresa, Mi trabajo y fijas", barraCEO.map(\.id) == ["empresa", "mi-trabajo", "siempre"] && barraCEO[0].abiertaAlInicio)
comprobar("Empresa trae sus 9 páginas y Mi trabajo 8", barraCEO[0].paginas.count == 9 && barraCEO[1].paginas.count == 8)
let barraCEOMkt = Navegacion.secciones(ceo, en: .departamento(.marketing))
comprobar("CEO en Marketing: Empresa cerrada y sección Marketing", barraCEOMkt.map(\.id) == ["empresa", "mi-trabajo", "marketing", "siempre"] && !barraCEOMkt[0].abiertaAlInicio)
let barraAna = Navegacion.secciones(ana, en: .departamento(.branding))
comprobar("operadora en Branding: sin Empresa, con sus 4 páginas", barraAna.map(\.id) == ["mi-trabajo", "branding", "siempre"] && barraAna[1].paginas.count == 4)
comprobar("cambiar de workspace no mezcla secciones", !Navegacion.secciones(ana, en: .departamento(.marketing)).contains { $0.id == "branding" })
comprobar("cada departamento tiene de 3 a 5 páginas", Departamento.allCases.allSatisfy { (3...5).contains($0.paginas.count) })
comprobar("las páginas del departamento se ven solo con acceso", Reglas.puedeVer(.departamento(.branding, "Moodboards"), ana) && !Reglas.puedeVer(.departamento(.videoEditing, "Edición"), ana))

// MARK: Apps y dock
comprobar("solo el CEO asigna apps", lanza(.soloCEO) { try Reglas.asignar(app: .editorReels, a: &ana, por: hm) })
try Reglas.asignar(app: .editorReels, a: &ana, por: ceo)
comprobar("la app asignada se ve", Reglas.puedeVer(.app(.editorReels), ana))
try Reglas.ordenar([.outbound, .planificador, .estudio, .moodboards, .competencia, .editorReels], de: &ana, por: ana)
comprobar("cada quien ordena su dock", ana.apps.first == .outbound)
comprobar("ordenar no agrega apps", lanza(.soloCEO) { try Reglas.ordenar(ana.apps + [.winners], de: &ana, por: ana) })
comprobar("nadie ordena lo ajeno", lanza(.soloElPropio) { try Reglas.ordenar(ana.apps, de: &ana, por: otro) })
try Reglas.quitar(app: .editorReels, a: &ana, por: ceo)
comprobar("quitar la app quita el permiso", !Reglas.puedeVer(.app(.editorReels), ana))
comprobar("las apps de base las tiene todo el equipo", [AppID.tareas, .mensajes, .agentes].allSatisfy { Reglas.tieneApp($0, otro) })

// MARK: Widgets por app
comprobar("el Time tracker no es widget", !CatalogoWidgets.todos.contains { $0.nombre.contains("Time") })
comprobar("cada widget pertenece a una app", CatalogoWidgets.todos.allSatisfy { !$0.app.nombre.isEmpty && !$0.tamanos.isEmpty })
let galAna = CatalogoWidgets.galeria(para: ana)
comprobar("la galería solo lista apps que la persona tiene", galAna.conAcceso.allSatisfy { Reglas.tieneApp($0.0, ana) } && galAna.sinAcceso.contains(.calculadora))
var lista = CatalogoWidgets.inicial(para: ana)
comprobar("el Overview de la operadora no trae Ventas", !lista.contains { $0.clase == .ventas } && CatalogoWidgets.inicial(para: ceo).count == 8)
comprobar("no se agrega un widget de una app sin acceso", lanza(.sinAcceso) { try CatalogoWidgets.agregar(.calculadora, .mediano, a: &lista, de: ana) })
try CatalogoWidgets.agregar(.moodboardReciente, .grande, a: &lista, de: ana)
comprobar("un tamaño no soportado cae al primero", lista.last?.tamano == .pequeno)
try Reglas.quitar(app: .moodboards, a: &ana, por: ceo)
comprobar("quitar la app quita sus widgets", !CatalogoWidgets.depurar(lista, para: ana).contains { $0.clase == .moodboardReciente })

// MARK: Tiempo, publicación y tareas
comprobar("tiempo: persona y jefe sí, otro no", Reglas.puedeVerTiempo(de: ana, ana) && Reglas.puedeVerTiempo(de: luis, ceo) && !Reglas.puedeVerTiempo(de: ana, otro))
comprobar("lo interno no se publica", ![TipoDato.costos, .margenes, .horas, .notasInternas].contains { $0.publicable } && TipoDato.kpis.publicable)
comprobar("una tarea sin control lo dice", Tarea(titulo: "x", origen: "", responsable: "Ana").faltantes.count == 4)
let datos = DatosDeEjemplo.overview(para: ceo)
comprobar("los datos de ejemplo reproducen Figma", datos.tareasHechas == 5 && datos.tareasTotal == 9 && datos.saludo == "Buenos días, Rodrigo" && datos.contadores[Pagina.agentes.id] == "2 trabajando")

// MARK: Puente web
comprobar("el puente acepta el marco principal de inherent://", ReglasPuente.acepta(tipo: "navegar", marcoPrincipal: true, esquemaOrigen: "inherent"))
comprobar("el puente rechaza iframes", !ReglasPuente.acepta(tipo: "navegar", marcoPrincipal: false, esquemaOrigen: "inherent"))
comprobar("el puente rechaza otras páginas y tipos desconocidos", !ReglasPuente.acepta(tipo: "navegar", marcoPrincipal: true, esquemaOrigen: "https") && !ReglasPuente.acepta(tipo: "ejecutar", marcoPrincipal: true, esquemaOrigen: "inherent"))
comprobar("la web no sale de su carpeta", ReglasPuente.rutaSegura("assets/app.js") && !ReglasPuente.rutaSegura("../Diseno/x") && !ReglasPuente.rutaSegura("/etc/passwd"))

let tmp = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString).appendingPathComponent("estado.json")
let almacen = Almacen(url: tmp)
try almacen.guardar(Estado(tareas: [Tarea(titulo: "Guion", origen: "Cerantola", responsable: "Ana")], tiempo: t, widgets: lista))
let leido = try almacen.cargar()
comprobar("se guarda y se recupera (con widgets)", leido?.tareas.first?.titulo == "Guion" && leido?.tiempo.registros.count == 2 && leido?.widgets?.count == lista.count)
try? FileManager.default.removeItem(at: tmp.deletingLastPathComponent())

// MARK: Chat Interface (motor, llaves, proyectos)
comprobar("la web no puede mandar «configurar» (lleva llaves) al motor", !ReglasMotor.acepta(comando: "configurar") && ReglasMotor.acepta(comando: "sesion.enviar"))
comprobar("la web no puede pedir comandos desconocidos", !ReglasMotor.acepta(comando: "ejecutar") && !ReglasMotor.acepta(comando: ""))
let sucio: [String: Any] = ["proveedores": [["id": "openai", "llave": "sk-x", "Token": "t", "base": "b"]], "mcp": [["nombre": "g", "secreto": "s", "apiKey": "k"]]]
let limpio = ReglasMotor.limpiar(sucio) as? [String: Any]
let p0 = (limpio?["proveedores"] as? [[String: Any]])?.first, m0 = (limpio?["mcp"] as? [[String: Any]])?.first
comprobar("se quitan llaves y secretos de lo que llega de la web", p0?["llave"] == nil && p0?["Token"] == nil && p0?["base"] as? String == "b" && m0?["secreto"] == nil && m0?["apiKey"] == nil)
comprobar("cuentas del Llavero válidas", ReglasMotor.cuenta("proveedor:openai") != nil && ReglasMotor.cuenta("mcp:github:GITHUB_TOKEN") != nil && ReglasMotor.cuenta("a b") == nil && ReglasMotor.cuenta("x/../y") == nil)
comprobar("tipos del chat en lista cerrada", ReglasMotor.tiposWeb.contains("llave.pedir") && !ReglasMotor.tiposWeb.contains("llave.leer"))
comprobar("no se aceptan la raíz ni la carpeta personal como proyecto", !ConfigChat.carpetaValida("/") && !ConfigChat.carpetaValida(NSHomeDirectory()) && ConfigChat.carpetaValida(NSHomeDirectory() + "/workspace/x"))
var cc = ConfigChat(); cc.agregar(proyecto: "/tmp/a/"); cc.agregar(proyecto: "/tmp/b"); cc.agregar(proyecto: "/tmp/a")
comprobar("proyectos sin duplicados y el último elegido queda activo", cc.proyectos.count == 2 && cc.proyectoActual == "/tmp/a")
let ini = ConfigChat.motorInicial
comprobar("configuración inicial sin llaves y con clientes", (ini["clientes"] as? [String])?.isEmpty == false && !String(describing: ini).contains("llave"))
let datosCfg = try JSONEncoder().encode(cc)
comprobar("la configuración del chat se guarda sin llaves", !(String(data: datosCfg, encoding: .utf8) ?? "").contains("llave"))

// MARK: Cuentas locales
let vacia = Cuenta.real.overview(para: Cuenta.real.persona)
comprobar("la cuenta real no trae datos de ejemplo", vacia.tareas.isEmpty && vacia.proyectos.isEmpty && vacia.archivos.isEmpty && vacia.contactos.isEmpty && vacia.bloques.isEmpty && vacia.ventasPorDia.isEmpty && vacia.ventasTotal == 0)
comprobar("la cuenta real empieza sin contadores, avisos ni reloj", vacia.contadores.isEmpty && vacia.notificaciones == 0 && vacia.tiempoSegundos == 0 && vacia.tiempoTarea.isEmpty && Cuenta.real.personasDePrueba.isEmpty)
let textoReal = String(describing: vacia) + String(describing: ConfigChat.motorInicial(para: .real)) + String(describing: Cuenta.real.persona)
comprobar("ningún nombre de ejemplo en la cuenta real", ["Cerantola", "NAO", "AKAI", "Lucía", "Ana Torres", "Luis"].allSatisfy { !textoReal.contains($0) })
let llena = Cuenta.prueba.overview(para: Cuenta.prueba.persona)
comprobar("la cuenta de prueba trae los ejemplos y no usa nombre de persona", !llena.tareas.isEmpty && !llena.proyectos.isEmpty && Cuenta.prueba.clientesIniciales.contains("Cerantola") && Cuenta.prueba.persona.nombreCompleto == "Cuenta de prueba" && !llena.saludo.contains("Rodrigo") && !Cuenta.prueba.personasDePrueba.contains { $0.nombre == "Rodrigo" })
let raizC = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
let cu = Cuentas(base: raizC)
try FileManager.default.createDirectory(at: raizC.appendingPathComponent("motor"), withIntermediateDirectories: true)
try Data("h".utf8).write(to: raizC.appendingPathComponent("motor/historial.sqlite"))
try JSONEncoder().encode(cc).write(to: raizC.appendingPathComponent("chat.json"))
try cu.migrar()
comprobar("lo de antes pasa a la cuenta de prueba sin borrarse", FileManager.default.fileExists(atPath: cu.motor(.prueba).appendingPathComponent("historial.sqlite").path) && FileManager.default.fileExists(atPath: cu.chat(.prueba).path) && !FileManager.default.fileExists(atPath: cu.chat(.real).path) && !FileManager.default.fileExists(atPath: cu.motor(.real).path))
comprobar("cada cuenta tiene sus propias carpetas", Set(Cuenta.allCases.flatMap { [cu.estado($0).path, cu.chat($0).path, cu.motor($0).path] }).count == 6)
comprobar("sin elegir, abre la cuenta real", cu.activa == .real)
try Almacen(url: cu.estado(.real)).guardar(Estado(tareas: [Tarea(titulo: "Mía", origen: "", responsable: "R")]))
try cu.elegir(.prueba)
comprobar("cambiar de cuenta no mezcla datos", try cu.activa == .prueba && Almacen(url: cu.estado(.prueba)).cargar() == nil && Almacen(url: cu.estado(.real)).cargar()?.tareas.map(\.titulo) == ["Mía"])
try Almacen(url: cu.estado(.prueba)).guardar(Estado(tareas: llena.tareas))
try cu.elegir(.real); try cu.migrar()
comprobar("volver a la real conserva solo lo suyo", try cu.activa == .real && Almacen(url: cu.estado(.real)).cargar()?.tareas.count == 1)
var contada = vacia; contada.tareas = [Tarea(titulo: "a", origen: "", responsable: "R"), Tarea(titulo: "b", origen: "", responsable: "R", hecha: true)]; contada.contarTareas()
comprobar("las cifras de la cuenta real salen de sus tareas", contada.tareasTotal == 2 && contada.tareasHechas == 1 && contada.contadores[Pagina.tareas.id] == "1")
try? FileManager.default.removeItem(at: raizC)

// MARK: Ronda 1 · widgets
let iniCEO = CatalogoWidgets.inicial(para: ceo)
comprobar("«Hoy» abre grande para quien ve Ventas (trae ventas por día) y sin widget de Ventas aparte", iniCEO.first?.clase == .hoy && iniCEO.first?.tamano == .grande && !iniCEO.contains { $0.clase == .ventas })
comprobar("«Hoy» de la operadora es mediano y no muestra ventas", CatalogoWidgets.inicial(para: ana).first?.tamano == .mediano && !CatalogoWidgets.hoyMuestraVentas(.grande, ana) && CatalogoWidgets.hoyMuestraVentas(.grande, ceo))
comprobar("tocar un widget abre su app o página", CatalogoWidgets.destino(.hoy) == .tareas && CatalogoWidgets.destino(.archivos) == .archivos && CatalogoWidgets.destino(.moodboardReciente) == .app(.moodboards) && CatalogoWidgets.destino(.lineaDelDia) == .calendario)
var wl = [WidgetColocado(.hoy, .grande), WidgetColocado(.tareas), WidgetColocado(.archivos)]
let (w0, w2) = (wl[0].id, wl[2].id)
CatalogoWidgets.mover(w0, antesDe: w2, en: &wl)
comprobar("reordenar: el primero pasa al lugar del último", wl.map(\.clase) == [.tareas, .archivos, .hoy])
CatalogoWidgets.mover(w0, antesDe: wl[0].id, en: &wl)
comprobar("reordenar hacia arriba", wl.map(\.clase) == [.hoy, .tareas, .archivos])
CatalogoWidgets.cambiar(w2, a: .pequeno, en: &wl)
comprobar("editar tamaño: Archivos no admite pequeño", wl.first { $0.id == w2 }?.tamano == .mediano)
CatalogoWidgets.cambiar(w0, a: .pequeno, en: &wl)
comprobar("editar tamaño: «Hoy» pasa a pequeño", wl.first { $0.id == w0 }?.tamano == .pequeno)

// MARK: Ronda 1 · documentos del widget Archivos
let md = "# Estrategia Q1\n\nAntes de grabar, confirmar locación.\n\n- Pilares de contenido\n- **Calendario** de enero\n1. KPIs\n- Shot list\n- Quinto\n"
let rs = LectorDocumentos.resumir(md, nombre: "estrategia.md")
comprobar("documento: título, 4 puntos y nota", rs.titulo == "Estrategia Q1" && rs.puntos == ["Pilares de contenido", "Calendario de enero", "KPIs", "Shot list"] && rs.nota == "Antes de grabar, confirmar locación.")
comprobar("documento sin título usa el nombre del archivo", LectorDocumentos.resumir("hola", nombre: "brief-de-akai.md").titulo == "Brief de akai")
let carpetaDocs = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
try FileManager.default.createDirectory(at: carpetaDocs.appendingPathComponent("node_modules"), withIntermediateDirectories: true)
try "# Plan\n- a".write(to: carpetaDocs.appendingPathComponent("plan.md"), atomically: true, encoding: .utf8)
try "# Ruido".write(to: carpetaDocs.appendingPathComponent("node_modules/x.md"), atomically: true, encoding: .utf8)
try "binario".write(to: carpetaDocs.appendingPathComponent("foto.jpg"), atomically: true, encoding: .utf8)
let leidos = LectorDocumentos.leer(carpetas: [(carpetaDocs.path, "Mi proyecto")])
comprobar("lee documentos reales de la carpeta (sin dependencias ni imágenes)", leidos.map(\.titulo) == ["Plan"] && leidos.first?.fuente == "Mi proyecto")
try? FileManager.default.removeItem(at: carpetaDocs)
comprobar("los documentos de ejemplo traen la tarjeta de la imagen", LectorDocumentos.ejemplo().first?.titulo == "Estrategia Q1 · Cerantola" && LectorDocumentos.ejemplo().first?.puntos.count == 4)

// MARK: Ronda 1 · dock
var dk = AjustesDock()
comprobar("el dock empieza visible y abajo", dk.visible && dk.posicion == .abajo)
dk.alternar(); dk.posicion = .derecha
let dkLeido = try JSONDecoder().decode(AjustesDock.self, from: JSONEncoder().encode(dk))
comprobar("esconder y mover el dock se guarda", !dkLeido.visible && dkLeido.posicion == .derecha)
let tmpDock = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".json")
try Almacen(url: tmpDock).guardar(Estado(dock: dk))
comprobar("el dock se recuerda por cuenta (en su estado)", try Almacen(url: tmpDock).cargar()?.dock == dk)
try? FileManager.default.removeItem(at: tmpDock)

comprobar("soltar el dock en el borde derecho lo imanta a la derecha", PosicionDock.decidir(x: 1250, y: 400, ancho: 1280, alto: 832, actual: .abajo) == .derecha)
comprobar("soltarlo abajo lo imanta abajo", PosicionDock.decidir(x: 700, y: 800, ancho: 1280, alto: 832, actual: .derecha) == .abajo)
comprobar("soltarlo en medio no lo mueve", PosicionDock.decidir(x: 600, y: 300, ancho: 1280, alto: 832, actual: .derecha) == .derecha)

// MARK: Ronda 1 · departamentos y jerarquía
var org = Organizacion.inicial(conEjemplo: true)
comprobar("hay ocho departamentos de base", org.activos.count == 8 && org.espacios.count == 9)
comprobar("solo el CEO crea departamentos", (try? org.crear(nombre: "Eventos", por: hm)) == nil)
let creado = try org.crear(nombre: "Producción audiovisual", por: ceo)
comprobar("crear: id limpio, sin gente y con su Overview", creado.id == "produccion-audiovisual" && creado.paginas == ["Overview"] && creado.jerarquia.personas.isEmpty)
comprobar("no se repite un nombre", lanzaOrg(.nombreRepetido) { try org.crear(nombre: "consulting", por: ceo) })
var ed = creado
ed.nombre = "Producción"; ed.paginas = ["Rodajes", "Edición"]; ed.apps = [.editorReels]
ed.jerarquia = Jerarquia(headOperaciones: "Elena", advisors: ["Tomás"], operadores: ["Paula"], outsource: ["Estudio Norte"])
try org.guardar(ed, por: ceo)
let barraNueva = Navegacion.secciones(ceo, en: .departamento(Departamento(ed.id)), org: org)
comprobar("lo editado se refleja en la barra", barraNueva.first { $0.id == ed.id }.map { $0.titulo == "Producción" && $0.paginas.map(\.titulo) == ["Rodajes", "Edición"] } == true)
comprobar("y en el menú de workspaces", Reglas.espaciosVisibles(ceo, org: org).contains { $0.nombre == "Producción" })
comprobar("coordinador: por defecto el Head of Operations", org.ficha(ed.id)?.jerarquia.coordinadorEfectivo == "Elena")
var malo = ed; malo.jerarquia.advisors = ["A", "B", "C"]
comprobar("máximo dos advisors", lanzaOrg(.demasiadosAdvisors) { try org.guardar(malo, por: ceo) })
malo = ed; malo.jerarquia.operadores = ["A", "B", "C"]
comprobar("máximo dos operadores", lanzaOrg(.demasiadosOperadores) { try org.guardar(malo, por: ceo) })
malo = ed; malo.jerarquia.headOperaciones = ""; malo.jerarquia.coordinador = ""
comprobar("outsource sin coordinador no se guarda", lanzaOrg(.outsourceSinCoordinador) { try org.guardar(malo, por: ceo) })
malo.jerarquia.coordinador = "Paula"
comprobar("con coordinador elegido, sí", (try? org.guardar(malo, por: ceo)) != nil)
comprobar("un departamento sin gente dice qué le falta", Jerarquia().faltantes().count == 3 && ed.jerarquia.faltantes().isEmpty)
try org.archivar(ed.id, por: ceo)
comprobar("archivar lo saca del menú y no se puede entrar", !Reglas.espaciosVisibles(ceo, org: org).contains { $0.id == ed.id } && !Reglas.puedeEntrar(.departamento(Departamento(ed.id)), ceo, org: org))
try org.archivar(ed.id, false, por: ceo)
comprobar("restaurar lo devuelve", Reglas.espaciosVisibles(ceo, org: org).contains { $0.id == ed.id })
comprobar("solo el CEO archiva", lanzaOrg(.soloCEO) { try org.archivar("sales", por: luis) })
let anaOrg = Reglas.espaciosVisibles(ana, org: org)
comprobar("la operadora sigue viendo solo los suyos", anaOrg.allSatisfy { if case .departamento(let d) = $0 { return ana.espacios.contains(.departamento(d)) }; return false })
let orgDatos = try JSONEncoder().encode(org)
comprobar("la organización se guarda y se lee", try JSONDecoder().decode(Organizacion.self, from: orgDatos) == org)
comprobar("Departamento se guarda como antes (solo su id)", String(data: try JSONEncoder().encode([Departamento.marketing]), encoding: .utf8) == "[\"marketing\"]")

// MARK: Ronda 1 · cuenta real sin ejemplos
let orgReal = Organizacion.inicial(conEjemplo: false)
let textoOrgReal = String(describing: orgReal)
comprobar("la cuenta real trae los departamentos sin personas de ejemplo", orgReal.activos.count == 8 && orgReal.activos.allSatisfy { $0.jerarquia.personas.isEmpty } && !["Elena", "Luis", "Ana", "Valeria", "Nico"].contains { textoOrgReal.contains("\"\($0)\"") })
comprobar("las listas de apps de ejemplo existen solo para la prueba", !EjemplosApps.elementos(.eventos).isEmpty)
comprobar("cada producto tiene ficha y es uno de los 14", CatalogoApps.productos.count == 14 && Set(CatalogoApps.productos.map(\.id)).count == 14)
comprobar("Mis productos de la operadora = sus apps", CatalogoApps.mios(DatosDeEjemplo.ana).map(\.id) == DatosDeEjemplo.ana.apps)
comprobar("filtro Marketing incluye Branding y no Ventas", CatalogoApps.filtrar(.marketing).contains { $0.id == .moodboards } && !CatalogoApps.filtrar(.marketing).contains { $0.id == .outbound })

// Atrás y adelante
var h = Historial()
let inicio = Lugar(chat: false), biblio = Lugar(chat: false, pagina: .biblioteca), carpeta = Lugar(chat: false, pagina: .biblioteca, foco: "Clientes")
for l in [inicio, biblio, biblio, carpeta] { h.registrar(l) }
comprobar("historial: no repite el mismo lugar", h.lugares.count == 3 && h.puedeAtras && !h.puedeAdelante)
comprobar("historial: atrás vuelve a la carpeta anterior", h.atras() == biblio && h.atras() == inicio && h.atras() == nil)
comprobar("historial: adelante avanza", h.adelante() == biblio && h.puedeAdelante)
h.registrar(Lugar(chat: true, vista: "chat", foco: "nueva"))
h.registrar(Lugar(chat: true, vista: "chat", foco: "nueva", sesion: "s1"))
comprobar("historial: navegar corta lo de adelante y un chat nuevo no se duplica", h.lugares.count == 3 && !h.puedeAdelante && h.lugares.last?.sesion == "s1")

print(fallos == 0 ? "TODO PASA (\(total) comprobaciones)" : "\(fallos) FALLOS de \(total)"); exit(fallos == 0 ? 0 : 1)
