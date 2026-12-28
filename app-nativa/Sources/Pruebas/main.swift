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
comprobar("Empresa trae sus 9 páginas y Mi trabajo 7 (Archivos se unió a Biblioteca)", barraCEO[0].paginas.count == 9 && barraCEO[1].paginas.count == 7)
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

// Mi trabajo
var cal = Calendar(identifier: .gregorian); cal.timeZone = TimeZone(identifier: "America/Guatemala")!
let martes = cal.date(from: DateComponents(year: 2026, month: 12, day: 8, hour: 10))!
let pNao = Proyecto(nombre: "Lanzamiento", cliente: "NAO")
let r = Plan.leer("Mandar propuesta !alta #nao @ana viernes", ahora: martes, proyectos: [pNao], personas: ["Rodrigo", "Ana"], calendario: cal)
comprobar("escribir rápido separa fecha, prioridad, proyecto y persona", r.titulo == "Mandar propuesta" && r.prioridad == .alta && r.proyecto == pNao.id && r.responsable == "Ana" && cal.component(.day, from: r.fecha!) == 11)
comprobar("una fecha en medio del título no se come", Plan.leer("Plan del lunes para NAO", ahora: martes, calendario: cal).titulo == "Plan del lunes para NAO")
comprobar("«mañana» al final es fecha y una palabra sola no", cal.component(.day, from: Plan.leer("Llamar mañana", ahora: martes, calendario: cal).fecha!) == 9 && Plan.leer("Mañana", ahora: martes, calendario: cal).titulo == "Mañana")
var tv = Tarea(titulo: "x", origen: "", responsable: "R", fecha: cal.date(byAdding: .day, value: -1, to: martes))
comprobar("vencida se agrupa como vencida", Plan.grupo(tv, ahora: martes, calendario: cal) == .vencidas && Plan.salud(pNao, tareas: [tv], ahora: martes, calendario: cal) == .enRiesgo)
tv.estado = .enRevision
comprobar("en revisión no está hecha", !tv.hecha && tv.estado == .enRevision)
tv.estado = .terminada
comprobar("terminar y destildar quedan coherentes", tv.hecha && Plan.salud(pNao, tareas: [tv], ahora: martes, calendario: cal) == .terminado)
tv.hecha = false
comprobar("destildar la regresa a Por hacer", tv.estado == .porHacer)
let viejo = #"{"id":"00000000-0000-0000-0000-000000000001","titulo":"vieja","origen":"","responsable":"R","kpi":"","terminadoCuando":"","escalaA":"","hecha":true}"#
comprobar("las tareas guardadas antes siguen abriendo", (try? JSONDecoder().decode(Tarea.self, from: Data(viejo.utf8)))?.estado == .terminada)
func ev(_ h: Double, _ d: Double) -> Evento { Evento(titulo: "", inicio: martes.addingTimeInterval(h * 3600), fin: martes.addingTimeInterval((h + d) * 3600)) }
let (e1, e2, e3) = (ev(0, 2), ev(1, 1), ev(3, 1))
let cols = Plan.columnas([e1, e2, e3])
comprobar("los eventos encimados se reparten en columnas", cols[e1.id]!.de == 2 && cols[e1.id]!.col != cols[e2.id]!.col && cols[e3.id]!.de == 1)
let sem = SemillaTrabajo.llenar(tareas: DatosDeEjemplo.overview(para: DatosDeEjemplo.demo).tareas, persona: "Prueba", ahora: martes, calendario: cal)
comprobar("el ejemplo de trabajo queda conectado", sem.tareas.contains { $0.proyecto == sem.proyectos[0].id } && sem.eventos.allSatisfy { $0.fin > $0.inicio } && sem.tiempo.corriendo)

let em = SemillaEmpresa.llenar(persona: "Prueba", ahora: martes)
comprobar("la empresa de ejemplo trae clientes, facturas y agentes", em.clientes.count == 4 && em.facturas.count == 4 && em.agentes.count == 2 && em.hilos.count == 5)
comprobar("las facturas vencidas salen de la fecha", Finanzas.estadoReal(em.facturas[1], ahora: martes) == "Vencida" && Finanzas.vencido(em.facturas, ahora: martes) == 2400)
comprobar("por cobrar suma lo enviado", Finanzas.porCobrar(em.facturas) == 5600)
comprobar("lo cobrado cuenta solo el mes del pago", Finanzas.cobrado(em.facturas, mes: martes, calendario: cal) == 900)
comprobar("el pronóstico pondera por etapa", abs(Finanzas.pronostico(em.oportunidades) - (14400 * 0.35 + 5200 * 0.65 + 3000 * 0.1)) < 0.01)
comprobar("el número de factura es consecutivo", Finanzas.siguienteNumero(em.facturas) == "INH-0005")
comprobar("las igualas pendientes son los activos sin factura del mes", Finanzas.igualasPendientes(em.clientes, em.facturas, mes: martes).map(\.nombre) == ["NAO"])
let tope = AgenteIA(nombre: "X", rol: "r", topeMensual: 10)
var topeLleno = tope; topeLleno.gastoMes = 10
comprobar("el agente se frena en su tope", !tope.superoTope && topeLleno.superoTope && topeLleno.usoTope == 1)
let jer = [Persona(id: "a", nombre: "A", nombreCompleto: "A", rol: .ceo), Persona(id: "b", nombre: "B", nombreCompleto: "B", rol: .advisor, jefe: "a"), Persona(id: "c", nombre: "C", nombreCompleto: "C", rol: .operador, jefe: "b")]
comprobar("la jerarquía sube y baja", Equipo.cadena(de: "c", personas: jer).map(\.id) == ["b", "a"] && Equipo.reportes(de: "a", personas: jer).map(\.id) == ["b", "c"])
let ciclo = [Persona(id: "a", nombre: "A", nombreCompleto: "A", rol: .ceo, jefe: "b"), Persona(id: "b", nombre: "B", nombreCompleto: "B", rol: .ceo, jefe: "a")]
comprobar("un ciclo de jefes no se queda dando vueltas", Equipo.cadena(de: "a", personas: ciclo).map(\.id) == ["b"])
let guardado = try JSONEncoder().encode(em)
comprobar("la empresa se guarda y se lee igual", (try? JSONDecoder().decode(DatosEmpresa.self, from: guardado)) == em)

// Sincronía entre dos equipos
var eA = Estado(tareas: [Tarea(titulo: "Brief NAO", origen: "", responsable: "R", fecha: nil)]), eB = Estado()
var lA = LibroSync(), lB = LibroSync()
let t0 = martes, t1 = martes.addingTimeInterval(60), t2 = martes.addingTimeInterval(120)
let sube = Sincronia.cambios(eA, libro: &lA, ahora: t0)
comprobar("lo nuevo se sube una vez", sube.count == 1 && Sincronia.cambios(eA, libro: &lA, ahora: t1).isEmpty)
Sincronia.aplicar(sube, a: &eB, libro: &lB)
comprobar("el otro equipo recibe la tarea", eB.tareas.map(\.titulo) == ["Brief NAO"])
eB.tareas[0].titulo = "Brief NAO v2"
let cambioB = Sincronia.cambios(eB, libro: &lB, ahora: t1)
Sincronia.aplicar(cambioB, a: &eA, libro: &lA)
comprobar("un cambio viaja de vuelta", eA.tareas[0].titulo == "Brief NAO v2")
let viejoCambio = DocSync(tipo: "tarea", id: eA.tareas[0].id, datos: sube[0].datos, borrado: false, modificado: t0)
comprobar("un cambio más viejo no pisa al nuevo", Sincronia.aplicar([viejoCambio], a: &eA, libro: &lA) == 0 && eA.tareas[0].titulo == "Brief NAO v2")
eA.tareas.removeAll()
let borrado = Sincronia.cambios(eA, libro: &lA, ahora: t2)
comprobar("borrar deja marca que viaja", borrado.count == 1 && borrado[0].borrado)
Sincronia.aplicar(borrado, a: &eB, libro: &lB)
comprobar("el borrado llega al otro equipo", eB.tareas.isEmpty)
var lC = LibroSync()
let todo = Sincronia.cambios(Estado(empresa: em), libro: &lC, ahora: t0)
var eD = Estado(), lD = LibroSync()
Sincronia.aplicar(todo, a: &eD, libro: &lD)
comprobar("clientes, facturas y agentes llegan iguales", eD.empresa == em)

// Cobros: antigüedad, recordatorios, flujo, corridas
let ant = Finanzas.antiguedad(em.facturas, ahora: martes, calendario: cal)
comprobar("la antigüedad reparte lo enviado y suma lo por cobrar", abs(ant.reduce(0) { $0 + $1.monto } - Finanzas.porCobrar(em.facturas)) < 0.01 && ant.count == 4)
var fr = Factura(numero: "INH-9", cliente: em.clientes[0].id, concepto: "x", monto: 100, emision: martes, vence: cal.date(byAdding: .day, value: 7, to: martes))
fr.estado = .enviada
comprobar("recordatorio a 7 días del vencimiento", Finanzas.recordatorio(fr, ahora: martes, calendario: cal) == "vence en 7 días")
fr.ultimoRecordatorio = martes
comprobar("no repite el recordatorio el mismo día", Finanzas.recordatorio(fr, ahora: martes, calendario: cal) == nil)
fr.estado = .pagada
comprobar("una pagada no recibe recordatorio", Finanzas.recordatorio(fr, ahora: martes, calendario: cal) == nil)
comprobar("el flujo cubre los días pedidos", Finanzas.flujo(em.facturas, em.gastos, dias: 14, ahora: martes, calendario: cal).count == 14)
comprobar("hay una corrida esperando permiso y una con error", em.agentes.flatMap { $0.corridas ?? [] }.contains { $0.estado == .espera } && em.agentes.flatMap { $0.corridas ?? [] }.contains { $0.estado == .error })
comprobar("el permiso del agente vence a los 30 días", em.agentes[0].permisoVigente)

var emp = AgenteIA(nombre: "Sofía", rol: "ventas")
emp.empleado = PerfilEmpleado(descripcion: "x", mision: "3 reuniones", skills: ["prospeccion"], autonomia: 2, rutinas: [Rutina(nombre: "Cobros", instruccion: "revisa", cadencia: "habiles", hora: "09:00"), Rutina(nombre: "Cada rato", instruccion: "x", cadencia: "cada", minutos: 240)])
let eData = try! JSONEncoder().encode(emp)
comprobar("un empleado agéntico se guarda y se lee igual", (try? JSONDecoder().decode(AgenteIA.self, from: eData)) == emp)
comprobar("un agente guardado antes de existir los empleados sigue leyéndose", ((try? JSONDecoder().decode(AgenteIA.self, from: try! JSONEncoder().encode(AgenteIA(nombre: "A", rol: "b")))) ?? emp).empleado == nil)
comprobar("las rutinas se leen en español", emp.empleado!.rutinas[0].cuando == "Lunes a viernes 09:00" && emp.empleado!.rutinas[1].cuando == "Cada 4 h")

// Cliente del servidor con un servidor de mentira (URLProtocol).
final class Falso: URLProtocol, @unchecked Sendable {
    nonisolated(unsafe) static var vistas: [(String, String, [String: Any]?)] = []
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        let u = request.url!
        var datosCuerpo = request.httpBody
        if datosCuerpo == nil, let f = request.httpBodyStream { f.open(); var d = Data(); var b = [UInt8](repeating: 0, count: 4096); while f.hasBytesAvailable { let n = f.read(&b, maxLength: 4096); if n <= 0 { break }; d.append(b, count: n) }; datosCuerpo = d }
        let cuerpo = datosCuerpo.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
        Self.vistas.append((request.httpMethod ?? "GET", u.path + (u.query.map { "?" + $0 } ?? ""), cuerpo))
        var cab = ["Content-Type": "application/json"]; var json: Any = [String: Any]()
        if u.path == "/v1/sync/empujar" { json = ["aceptados": (cuerpo?["docs"] as? [[String: Any]])?.compactMap { $0["id"] } ?? [], "ignorados": [], "cursor": 5] }
        else if u.path == "/v1/sync/jalar" { json = ["docs": [["tipo": "cliente", "id": "00000000-0000-0000-0000-0000000000AA", "datos": ["x": 1], "borrado": false, "modificado": "2026-12-08T10:00:00.123Z", "ambito": "org", "version": 5, "de": "00000000-0000-0000-0000-0000000000BB"]], "cursor": 5, "hayMas": false] }
        else if u.path.hasSuffix("/magic-link/verify") { cab["set-auth-token"] = "tok-123" }
        let r = HTTPURLResponse(url: u, statusCode: 200, httpVersion: nil, headerFields: cab)!
        client?.urlProtocol(self, didReceive: r, cacheStoragePolicy: .notAllowed); client?.urlProtocol(self, didLoad: (try? JSONSerialization.data(withJSONObject: json)) ?? Data()); client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}
let cfgFalsa = URLSessionConfiguration.ephemeral; cfgFalsa.protocolClasses = [Falso.self]
let sesionFalsa = URLSession(configuration: cfgFalsa)
let cli = ClienteServidor(base: URL(string: "https://empresa.test")!, token: "abc", sesion: sesionFalsa)
let semaforo = DispatchSemaphore(value: 0)
nonisolated(unsafe) var resultadoSync: (Int, Int, Int, Int, String)?
Task.detached {
    let doc = DocSync(tipo: "tarea", id: UUID(), datos: Data("{\"titulo\":\"x\"}".utf8), borrado: false, modificado: Date(timeIntervalSince1970: 1_800_000_000))
    let e = try? await cli.empujar([doc]); let j = try? await cli.jalar(desde: 0)
    let t = try? await ClienteServidor.entrar(base: URL(string: "https://empresa.test")!, enlace: "https://empresa.test/api/auth/magic-link/verify?token=zzz&callbackURL=/", sesion: sesionFalsa)
    resultadoSync = (e?.aceptados ?? -1, e?.ignorados ?? -1, j?.docs.count ?? -1, j?.cursor ?? -1, t ?? "")
    semaforo.signal()
}
semaforo.wait()
comprobar("el cliente sube un documento y el servidor lo acepta", resultadoSync?.0 == 1 && resultadoSync?.1 == 0 && Falso.vistas.contains { $0.0 == "POST" && $0.1 == "/v1/sync/empujar" && (($0.2?["docs"] as? [[String: Any]])?.first?["ambito"] as? String) == "persona" })
comprobar("el cliente baja lo nuevo con fecha con milisegundos", resultadoSync?.2 == 1 && resultadoSync?.3 == 5)
comprobar("el enlace de acceso se canjea por un token", resultadoSync?.4 == "tok-123")

// MARK: Actualización de la web (firma, hashes, retroceso)
import CryptoKit
nonisolated(unsafe) var resAct: [String] = []
let semAct = DispatchSemaphore(value: 0)
Task.detached {
    let llave = Curve25519.Signing.PrivateKey(); let publica = llave.publicKey.rawRepresentation
    let otra = Curve25519.Signing.PrivateKey()
    let idx = Data("<html>v2</html>".utf8), js = Data("console.log(2)".utf8)
    func paquete(version: Int, puente: Int = 1, archivos: [String: Data], hashMalo: String? = nil, firmaCon: Curve25519.Signing.PrivateKey? = nil) -> [String: Data] {
        var todos = archivos; todos["version.json"] = Data("{\"version\":\(version),\"puente\":\(puente)}".utf8)
        var h: [String: String] = [:]; for (r, d) in todos { h[r] = ActualizacionWeb.hex(d) }
        if let hashMalo, let k = h.keys.sorted().first { h[k] = hashMalo }
        let m = try! JSONEncoder().encode(ManifiestoWeb(version: version, puente: puente, archivos: h))
        var out = todos; out["manifiesto.json"] = m; out["manifiesto.firma"] = try! (firmaCon ?? llave).signature(for: m)
        return out
    }
    func baja(_ p: [String: Data]) -> @Sendable (URL) async throws -> Data { { u in
        guard let d = p[String(u.path.dropFirst())] else { throw URLError(.fileDoesNotExist) }; return d } }
    func almacen() -> AlmacenWeb { AlmacenWeb(raiz: FileManager.default.temporaryDirectory.appendingPathComponent("act-\(UUID().uuidString)")) }
    let base = URL(string: "https://web.test")!

    let a1 = almacen()
    let r1 = await a1.buscar(base: base, clave: publica, versionIncluida: 100, descargar: baja(paquete(version: 200, archivos: ["index.html": idx, "assets/app.js": js])))
    resAct.append("1:" + (r1 == .descargada(200) && a1.vigente()?.version == 200 && (try? Data(contentsOf: a1.vigente()!.url.appendingPathComponent("assets/app.js"))) == js ? "ok" : "\(r1)"))
    let r2 = await a1.buscar(base: base, clave: publica, versionIncluida: 100, descargar: baja(paquete(version: 200, archivos: ["index.html": idx])))
    resAct.append("2:" + (r2 == .alDia ? "ok" : "\(r2)"))
    let a3 = almacen()
    let r3 = await a3.buscar(base: base, clave: publica, versionIncluida: 100, descargar: baja(paquete(version: 300, archivos: ["index.html": idx], firmaCon: otra)))
    resAct.append("3:" + ({ if case .rechazada = r3, a3.vigente() == nil { return "ok" }; return "\(r3)" }()))
    let a4 = almacen()
    let r4 = await a4.buscar(base: base, clave: publica, versionIncluida: 100, descargar: baja(paquete(version: 300, archivos: ["index.html": idx], hashMalo: String(repeating: "0", count: 64))))
    resAct.append("4:" + ({ if case .rechazada = r4, a4.vigente() == nil { return "ok" }; return "\(r4)" }()))
    let a5 = almacen()
    let r5 = await a5.buscar(base: base, clave: publica, versionIncluida: 500, descargar: baja(paquete(version: 400, archivos: ["index.html": idx])))
    resAct.append("5:" + (r5 == .alDia && a5.vigente() == nil ? "ok" : "\(r5)"))
    let a6 = almacen()
    let r6 = await a6.buscar(base: base, clave: publica, versionIncluida: 1, descargar: baja(paquete(version: 600, puente: 2, archivos: ["index.html": idx])))
    resAct.append("6:" + ({ if case .rechazada = r6 { return "ok" }; return "\(r6)" }()))
    let a7 = almacen()
    let r7 = await a7.buscar(base: base, clave: publica, versionIncluida: 1, descargar: baja(paquete(version: 700, archivos: ["../fuera.html": idx])))
    resAct.append("7:" + ({ if case .rechazada = r7 { return "ok" }; return "\(r7)" }()))
    let r8 = await almacen().buscar(base: URL(string: "http://web.test")!, clave: publica, versionIncluida: 1, descargar: baja(paquete(version: 800, archivos: ["index.html": idx])))
    resAct.append("8:" + ({ if case .rechazada = r8 { return "ok" }; return "\(r8)" }()))
    // Retroceso: una versión que no confirma en 2 arranques se descarta y vuelve la anterior.
    let a9 = almacen()
    _ = await a9.buscar(base: base, clave: publica, versionIncluida: 1, descargar: baja(paquete(version: 10, archivos: ["index.html": idx])))
    a9.alArrancar(); a9.confirmar()
    _ = await a9.buscar(base: base, clave: publica, versionIncluida: 1, descargar: baja(paquete(version: 11, archivos: ["index.html": idx])))
    a9.alArrancar(); a9.alArrancar(); a9.alArrancar()
    let r9b = await a9.buscar(base: base, clave: publica, versionIncluida: 1, descargar: baja(paquete(version: 11, archivos: ["index.html": idx])))
    resAct.append("9:" + (a9.vigente()?.version == 10 && a9.estado().malas == [11] && { if case .rechazada = r9b { return true }; return false }() ? "ok" : "\(String(describing: a9.vigente()?.version)) \(a9.estado()) \(r9b)"))
    semAct.signal()
}
semAct.wait()
let nombresAct = ["una versión firmada y íntegra se instala", "la misma versión no se baja otra vez", "una firma ajena se rechaza", "un archivo alterado se rechaza y no instala nada", "no se acepta una versión más vieja que la incluida", "una versión que pide un puente más nuevo se ignora", "una ruta que sale de la carpeta se rechaza", "sin https no se busca", "una versión que no abre se descarta y vuelve la anterior"]
for (i, nombre) in nombresAct.enumerated() { comprobar(nombre, resAct.contains("\(i + 1):ok")) }

// Prueba contra el hosting real (solo con --en-vivo): baja lo publicado y lo verifica con la llave pública de la app.
if CommandLine.arguments.contains("--en-vivo") {
    let semVivo = DispatchSemaphore(value: 0)
    nonisolated(unsafe) var vivo: (AlmacenWeb.Resultado, Int?, Int)?
    Task.detached {
        let al = AlmacenWeb(raiz: FileManager.default.temporaryDirectory.appendingPathComponent("vivo-\(UUID().uuidString)"))
        let r = await al.buscar(base: URL(string: ActualizacionWeb.base)!, clave: Data(base64Encoded: ActualizacionWeb.clavePublica)!, versionIncluida: 1) { u in
            let (d, resp) = try await URLSession.shared.data(from: u); guard (resp as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }; return d }
        let n = al.vigente().map { (try? FileManager.default.contentsOfDirectory(atPath: $0.url.path).count) ?? 0 } ?? 0
        vivo = (r, al.vigente()?.version, n); semVivo.signal()
    }
    semVivo.wait()
    print("en vivo:", String(describing: vivo))
    if case .descargada = vivo?.0 {} else { fallos += 1 }
}
print(fallos == 0 ? "TODO PASA (\(total) comprobaciones)" : "\(fallos) FALLOS de \(total)"); exit(fallos == 0 ? 0 : 1)
