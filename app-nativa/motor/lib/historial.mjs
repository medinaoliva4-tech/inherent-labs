// Historial local en SQLite (node:sqlite, sin dependencias nativas).
// Guarda sesiones, eventos para volver a pintarlas, cambios de archivos, reglas «siempre» y el registro
// de todo lo ejecutado. Nunca guarda llaves de API: el motor no las escribe en ningún lado.
import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'

export class Historial {
  constructor(archivo) {
    fs.mkdirSync(path.dirname(archivo), { recursive: true })
    this.db = new DatabaseSync(archivo)
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS sesiones (
        id TEXT PRIMARY KEY, carpeta TEXT NOT NULL, titulo TEXT, modelo TEXT, esfuerzo TEXT, modo TEXT,
        sdk TEXT, creada INTEGER, actualizada INTEGER,
        costo REAL DEFAULT 0, entrada INTEGER DEFAULT 0, salida INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS eventos (
        n INTEGER PRIMARY KEY AUTOINCREMENT, sesion TEXT NOT NULL, ts INTEGER, datos TEXT);
      CREATE INDEX IF NOT EXISTS eventos_sesion ON eventos(sesion, n);
      CREATE TABLE IF NOT EXISTS cambios (
        sesion TEXT, carpeta TEXT, ruta TEXT, antes TEXT, nuevo INTEGER, estado TEXT DEFAULT 'pendiente', ts INTEGER,
        PRIMARY KEY (sesion, ruta));
      CREATE TABLE IF NOT EXISTS reglas (carpeta TEXT, clave TEXT, ts INTEGER, PRIMARY KEY (carpeta, clave));
      CREATE TABLE IF NOT EXISTS registro (
        n INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, sesion TEXT, carpeta TEXT, herramienta TEXT, entrada TEXT, decision TEXT);
    `)
    for (const col of ['cliente TEXT', 'privado INTEGER DEFAULT 0', 'sinCensura INTEGER DEFAULT 0', 'computador INTEGER DEFAULT 0', 'punto TEXT', 'fijada INTEGER DEFAULT 0']) try { this.db.exec(`ALTER TABLE sesiones ADD COLUMN ${col}`) } catch {}
  }

  // Sesiones
  guardarSesion(s) {
    this.db.prepare(`INSERT INTO sesiones (id, carpeta, titulo, modelo, esfuerzo, modo, sdk, creada, actualizada, cliente, privado, sinCensura, computador)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET titulo = excluded.titulo, modelo = excluded.modelo, esfuerzo = excluded.esfuerzo,
        modo = excluded.modo, sdk = COALESCE(excluded.sdk, sesiones.sdk), actualizada = excluded.actualizada, cliente = COALESCE(excluded.cliente, sesiones.cliente),
        privado = MAX(sesiones.privado, excluded.privado), computador = excluded.computador`) // privado nunca se quita
      .run(s.id, s.carpeta, s.titulo ?? null, s.modelo ?? null, s.esfuerzo ?? null, s.modo ?? null, s.sdk ?? null, s.creada ?? Date.now(), Date.now(), s.cliente ?? null, s.privado ? 1 : 0, s.sinCensura ? 1 : 0, s.computador ? 1 : 0)
  }
  sumarUso(id, costo, entrada, salida) {
    this.db.prepare('UPDATE sesiones SET costo = costo + ?, entrada = entrada + ?, salida = salida + ?, actualizada = ? WHERE id = ?')
      .run(costo || 0, entrada || 0, salida || 0, Date.now(), id)
  }
  sesion(id) { return this.db.prepare('SELECT * FROM sesiones WHERE id = ?').get(id) }
  sesiones(carpeta) {
    return carpeta
      ? this.db.prepare('SELECT * FROM sesiones WHERE carpeta = ? ORDER BY actualizada DESC LIMIT 200').all(carpeta)
      : this.db.prepare('SELECT * FROM sesiones ORDER BY actualizada DESC LIMIT 200').all()
  }
  borrarSesion(id) {
    for (const t of ['eventos', 'cambios']) this.db.prepare(`DELETE FROM ${t} WHERE sesion = ?`).run(id)
    this.db.prepare('DELETE FROM sesiones WHERE id = ?').run(id)
  }

  // Eventos (para retomar y volver a pintar la conversación)
  evento(sesion, datos) { this.db.prepare('INSERT INTO eventos (sesion, ts, datos) VALUES (?, ?, ?)').run(sesion, Date.now(), JSON.stringify(datos)) }
  eventos(sesion) { return this.db.prepare('SELECT datos FROM eventos WHERE sesion = ? ORDER BY n').all(sesion).map((r) => JSON.parse(r.datos)) }

  /** Marca dónde quedó la conversación del modelo, para poder rehacer desde un mensaje. */
  ponerPunto(id, sdk, punto) { this.db.prepare('UPDATE sesiones SET sdk = ?, punto = ? WHERE id = ?').run(sdk ?? null, punto ?? null, id) }
  fijar(id, si) { this.db.prepare('UPDATE sesiones SET fijada = ? WHERE id = ?').run(si ? 1 : 0, id) }
  ponerTitulo(id, titulo) { this.db.prepare('UPDATE sesiones SET titulo = ? WHERE id = ?').run(titulo, id) }
  /** Quita el mensaje número k del usuario (0 el primero) y todo lo que vino después; devuelve ese mensaje. */
  cortar(sesion, k) {
    const filas = this.db.prepare('SELECT n, datos FROM eventos WHERE sesion = ? ORDER BY n').all(sesion)
    const suyos = filas.filter((r) => JSON.parse(r.datos).tipo === 'usuario')
    const fila = suyos[k]
    if (!fila) return null
    this.db.prepare('DELETE FROM eventos WHERE sesion = ? AND n >= ?').run(sesion, fila.n)
    return JSON.parse(fila.datos)
  }

  // Cambios de archivos (se guarda el contenido de antes; el de después se lee del disco)
  anotarCambio(sesion, carpeta, ruta, antes) {
    this.db.prepare(`INSERT INTO cambios (sesion, carpeta, ruta, antes, nuevo, ts) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(sesion, ruta) DO UPDATE SET estado = 'pendiente', ts = excluded.ts`)
      .run(sesion, carpeta, ruta, antes, antes === null ? 1 : 0, Date.now())
  }
  cambios(sesion) { return this.db.prepare("SELECT * FROM cambios WHERE sesion = ? AND estado = 'pendiente' ORDER BY ts").all(sesion) }
  cerrarCambio(sesion, ruta, estado) { this.db.prepare('UPDATE cambios SET estado = ? WHERE sesion = ? AND ruta = ?').run(estado, sesion, ruta) }

  // Reglas «Siempre en este proyecto»
  regla(carpeta, clave) { return !!this.db.prepare('SELECT 1 FROM reglas WHERE carpeta = ? AND clave = ?').get(carpeta, clave) }
  ponerRegla(carpeta, clave) { this.db.prepare('INSERT OR IGNORE INTO reglas (carpeta, clave, ts) VALUES (?, ?, ?)').run(carpeta, clave, Date.now()) }
  reglas(carpeta) { return this.db.prepare('SELECT clave FROM reglas WHERE carpeta = ?').all(carpeta).map((r) => r.clave) }
  quitarRegla(carpeta, clave) { this.db.prepare('DELETE FROM reglas WHERE carpeta = ? AND clave = ?').run(carpeta, clave) }

  // Registro de lo ejecutado
  registrar(sesion, carpeta, herramienta, entrada, decision) {
    this.db.prepare('INSERT INTO registro (ts, sesion, carpeta, herramienta, entrada, decision) VALUES (?, ?, ?, ?, ?, ?)')
      .run(Date.now(), sesion, carpeta, herramienta, JSON.stringify(entrada).slice(0, 4000), decision)
  }
  registro(limite = 200) { return this.db.prepare('SELECT * FROM registro ORDER BY n DESC LIMIT ?').all(limite) }
}
