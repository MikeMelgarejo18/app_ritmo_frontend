import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("database.db");

// Habilitar claves foráneas
db.pragma("foreign_keys = ON");

// Tabla usuario
db.exec(`
  CREATE TABLE IF NOT EXISTS usuario (
    id_usuario INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre TEXT NOT NULL,
    correo TEXT UNIQUE NOT NULL,
    cognito_sub TEXT,
    rol TEXT CHECK(rol IN ('jefe_comercial', 'lider', 'admin')) DEFAULT 'lider'
  );
`);

// Tabla regional
db.exec(`
  CREATE TABLE IF NOT EXISTS regional (
    id_regional INTEGER PRIMARY KEY AUTOINCREMENT,
    nombre_regional TEXT NOT NULL,
    jefe_comercial_user_id INTEGER,
    FOREIGN KEY(jefe_comercial_user_id) REFERENCES usuario(id_usuario)
  );
`);

// Tabla tienda
db.exec(`
  CREATE TABLE IF NOT EXISTS tienda (
    id_pv TEXT PRIMARY KEY,
    nombre_tienda TEXT NOT NULL,
    id_regional INTEGER,
    lider_tienda_user_id INTEGER,
    jefe_comercial_user_id INTEGER,
    apertura_lj TEXT,
    clausura_lj TEXT,
    apertura_vs TEXT,
    clausura_vs TEXT,
    apertura_df TEXT,
    clausura_df TEXT,
    headcount INTEGER,
    FOREIGN KEY(id_regional) REFERENCES regional(id_regional),
    FOREIGN KEY(lider_tienda_user_id) REFERENCES usuario(id_usuario),
    FOREIGN KEY(jefe_comercial_user_id) REFERENCES usuario(id_usuario)
  );
`);

// Asegurar que la columna nueva existe si la tabla ya estaba creada
try {
  db.exec("ALTER TABLE tienda ADD COLUMN jefe_comercial_user_id INTEGER REFERENCES usuario(id_usuario)");
} catch (e) {
  // Ignorar si la columna ya existe
}

// Tabla version
db.exec(`
  CREATE TABLE IF NOT EXISTS version (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    data TEXT,
    description TEXT,
    FOREIGN KEY(user_id) REFERENCES usuario(id_usuario)
  );
`);

// Mantener compatibilidad con el sistema actual (users table)
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE,
    name TEXT,
    picture TEXT,
    password TEXT,
    role TEXT DEFAULT 'lider',
    tienda_id TEXT,
    regional_id TEXT,
    session_token TEXT
  );
`);

// Función de migración inicial
const migrateInitialData = () => {
  console.log("Sincronizando datos de JSON a SQLite...");
  
  const DATA_DIR = path.join(__dirname, "../data");
  const hierarchyPath = path.join(DATA_DIR, "jerarquia.json");
  const storesPath = path.join(DATA_DIR, "tiendas.json");

  if (fs.existsSync(hierarchyPath) && fs.existsSync(storesPath)) {
    const hierarchy = JSON.parse(fs.readFileSync(hierarchyPath, "utf-8"));
    const stores = JSON.parse(fs.readFileSync(storesPath, "utf-8"));

    // 0. Limpiar tablas de estructura para asegurar paridad total
    db.pragma("foreign_keys = OFF");
    db.exec("DELETE FROM tienda");
    db.exec("DELETE FROM regional");
    db.exec("DELETE FROM usuario WHERE rol IN ('jefe_comercial', 'lider')");
    // Limpiar también usuarios legacy que no sean admin para evitar duplicados/ghosts
    db.exec("DELETE FROM users WHERE role IN ('jefe_comercial', 'lider')");
    db.pragma("foreign_keys = ON");

    // 1. Sincronizar usuarios de la tabla 'users' (auth legacy)
    const existingAuthUsers = db.prepare("SELECT * FROM users").all() as any[];
    existingAuthUsers.forEach(u => {
      db.prepare("INSERT OR IGNORE INTO usuario (nombre, correo, rol) VALUES (?, ?, ?)").run(
        u.name, u.email, u.role
      );
    });

    // 2. Insertar regionales y jefes comerciales del JSON
    const regionales = new Set<string>();
    const jefes = new Map<string, string>();

    // Normalize utility
    const normalizeStr = (s: string) => s.trim().replace(/\s+/g, ' ');

    hierarchy.forEach((h: any) => {
      const rawRegName = h["NOMBRE DIRECCION  REGIONAL"] || h["NOMBRE DIRECCION REGIONAL"];
      if (rawRegName) {
        const regName = normalizeStr(rawRegName);
        regionales.add(regName);
        if (h["JEFE COMERCIAL"]) {
          jefes.set(h["JEFE COMERCIAL"], regName);
        }
      }
    });

    const regionalIds = new Map<string, number>();
    regionales.forEach(regName => {
      const result = db.prepare("INSERT INTO regional (nombre_regional) VALUES (?)").run(regName);
      regionalIds.set(regName, result.lastInsertRowid as number);
    });

    const jefeUserIds = new Map<string, number>();
    jefes.forEach((regName, jefeName) => {
      // Intentar actualizar si ya existe (por sincronización de auth) o insertar
      db.prepare(`
        INSERT INTO usuario (nombre, correo, rol) 
        VALUES (?, ?, ?)
        ON CONFLICT(correo) DO UPDATE SET 
          rol = 'jefe_comercial',
          nombre = excluded.nombre
      `).run(
        jefeName, 
        `${jefeName.toLowerCase().replace(/\s/g, '.')}@totto.com`, 
        'jefe_comercial'
      );
      
      const user = db.prepare("SELECT id_usuario FROM usuario WHERE nombre = ? ORDER BY id_usuario DESC").get(jefeName) as any;
      if (user) {
        jefeUserIds.set(jefeName, user.id_usuario);
        // Mantener el link en regional como backup (solo el primero encontrado)
        db.prepare("UPDATE regional SET jefe_comercial_user_id = ? WHERE nombre_regional = ? AND jefe_comercial_user_id IS NULL").run(
          user.id_usuario,
          regName
        );
      }
    });

    // 3. Insertar tiendas
    const insertTienda = db.prepare(`
      INSERT INTO tienda (
        id_pv, nombre_tienda, id_regional, jefe_comercial_user_id,
        apertura_lj, clausura_lj, apertura_vs, clausura_vs, apertura_df, clausura_df, headcount
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seedTransaction = db.transaction(() => {
      stores.forEach((s: any) => {
        const h = hierarchy.find((item: any) => item.PV === s.PV);
        const rawRegName = h ? (h["NOMBRE DIRECCION  REGIONAL"] || h["NOMBRE DIRECCION REGIONAL"]) : null;
        const regName = rawRegName ? normalizeStr(rawRegName) : null;
        const regId = regName ? regionalIds.get(regName) : null;
        const jefeName = h ? h["JEFE COMERCIAL"] : null;
        const jefeId = jefeName ? jefeUserIds.get(jefeName) : null;
        
        insertTienda.run(
          s.PV,
          s.TIENDA || (h ? (h["PUNTO DE VENTA"] || h["PV"]) : s.PV),
          regId,
          jefeId,
          s.apertura_lj?.toString(),
          s.clausura_lj?.toString(),
          s.apertura_vs?.toString(),
          s.clausura_vs?.toString(),
          s.apertura_df?.toString(),
          s.clausura_df?.toString(),
          s.headcount || 4
        );
      });
    });

    seedTransaction();
    console.log("Sincronización completada.");
  }
};

migrateInitialData();

export default db;
