// Usamos el módulo nativo node:sqlite (incluido desde Node 22+, estable en esta versión)
// en vez de better-sqlite3: better-sqlite3 requiere compilar un binario nativo con
// node-gyp/Python, lo que falla en Windows si no hay Python/Visual Studio Build Tools
// instalados. node:sqlite viene listo para usar sin dependencias nativas externas.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { dataDir } from '../config/storage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const db = new DatabaseSync(path.join(dataDir, 'app.db'));
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf-8');
db.exec(schema);

// Migración aditiva para bases de datos creadas antes de que existiera esta columna:
// CREATE TABLE IF NOT EXISTS no altera tablas ya existentes.
const sessionCols = db.prepare("PRAGMA table_info(sessions)").all();
if (!sessionCols.some((c) => c.name === 'num_preguntas')) {
  db.exec('ALTER TABLE sessions ADD COLUMN num_preguntas INTEGER NOT NULL DEFAULT 5');
}

// Migración aditiva: dueño de cada capacitación (id del usuario que la creó). Las
// capacitaciones creadas antes de existir los usuarios quedan con NULL: solo las ven el
// administrador y el rol de consulta.
if (!sessionCols.some((c) => c.name === 'created_by')) {
  db.exec('ALTER TABLE sessions ADD COLUMN created_by TEXT REFERENCES users(id) ON DELETE SET NULL');
}
db.exec('CREATE INDEX IF NOT EXISTS idx_sessions_created_by ON sessions(created_by)');

// Primer arranque con usuarios: si la tabla está vacía, se crea el administrador a partir
// del usuario y el hash que antes vivían en .env, para que el acceso actual siga funcionando.
const { total } = db.prepare('SELECT COUNT(*) AS total FROM users').get();
if (total === 0 && process.env.ADMIN_USER && process.env.ADMIN_PASSWORD_HASH) {
  db.prepare(
    `INSERT INTO users (id, usuario, nombre, password_hash, rol) VALUES (?, ?, ?, ?, 'administrador')`
  ).run(randomUUID(), process.env.ADMIN_USER.trim(), 'Administrador', process.env.ADMIN_PASSWORD_HASH);
  console.log(`Usuario administrador "${process.env.ADMIN_USER.trim()}" creado a partir de .env`);
}

// Pequeño helper para imitar la API de transacciones de better-sqlite3, usada en las rutas.
db.transaction = (fn) => (...args) => {
  db.exec('BEGIN');
  try {
    const result = fn(...args);
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
};

export default db;
