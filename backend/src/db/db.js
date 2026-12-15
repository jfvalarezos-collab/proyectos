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
import { cifrar, cifradoActivo, avisarSiNoHayClave } from '../services/crypto.service.js';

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

// Migración aditiva: empresa a la que pertenece cada capacitación (NULL = sin asignar).
if (!sessionCols.some((c) => c.name === 'empresa_id')) {
  db.exec('ALTER TABLE sessions ADD COLUMN empresa_id TEXT REFERENCES empresas(id) ON DELETE SET NULL');
}
db.exec('CREATE INDEX IF NOT EXISTS idx_sessions_empresa ON sessions(empresa_id)');

// Migración aditiva: consentimiento del asistente para el tratamiento de sus datos (LOPDP).
// Los registros anteriores quedan con NULL (se firmaron antes de existir el aviso).
const attendeeCols = db.prepare('PRAGMA table_info(attendees)').all();
if (!attendeeCols.some((c) => c.name === 'consentimiento_at')) {
  db.exec('ALTER TABLE attendees ADD COLUMN consentimiento_at TEXT');
  db.exec('ALTER TABLE attendees ADD COLUMN consentimiento_version TEXT');
}

// Migración aditiva (punto 4): formato propio de cada empresa para el registro de asistencia.
// Vacíos = se usa el formato genérico de siempre.
const empresaCols = db.prepare('PRAGMA table_info(empresas)').all();
const nuevasEmpresa = [
  ['logo_url', "TEXT NOT NULL DEFAULT ''"],
  ['formato_codigo', "TEXT NOT NULL DEFAULT ''"],
  ['formato_version', "TEXT NOT NULL DEFAULT ''"],
  ['formato_fecha', "TEXT NOT NULL DEFAULT ''"],
  ['formato_titulo', "TEXT NOT NULL DEFAULT ''"],
  ['formato_sistema', "TEXT NOT NULL DEFAULT ''"],
  ['campos_extra', "TEXT NOT NULL DEFAULT '[]'"],
];
for (const [col, def] of nuevasEmpresa) {
  if (!empresaCols.some((c) => c.name === col)) db.exec(`ALTER TABLE empresas ADD COLUMN ${col} ${def}`);
}
// Cada capacitación guarda una copia del formato con que se creó (los registros antiguos
// conservan su versión) y los valores de los campos adicionales que se llenan por capacitación.
if (!sessionCols.some((c) => c.name === 'formato_snapshot')) {
  db.exec('ALTER TABLE sessions ADD COLUMN formato_snapshot TEXT');
}
if (!sessionCols.some((c) => c.name === 'campos_extra_valores')) {
  db.exec("ALTER TABLE sessions ADD COLUMN campos_extra_valores TEXT NOT NULL DEFAULT '{}'");
}

// Cifrado de cédulas y firmas ya guardadas en texto plano (solo si hay clave configurada).
// Es idempotente: los valores ya cifrados se saltan.
avisarSiNoHayClave();
if (cifradoActivo()) {
  const pendientes = db
    .prepare("SELECT id, cedula, firma_png FROM attendees WHERE cedula NOT LIKE 'enc:v1:%' OR firma_png NOT LIKE 'enc:v1:%'")
    .all();
  if (pendientes.length) {
    const upd = db.prepare('UPDATE attendees SET cedula = ?, firma_png = ? WHERE id = ?');
    db.exec('BEGIN');
    try {
      for (const a of pendientes) upd.run(cifrar(a.cedula), cifrar(a.firma_png), a.id);
      db.exec('COMMIT');
      console.log(`Cifrado de datos personales: ${pendientes.length} registro(s) de asistentes cifrados`);
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}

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
