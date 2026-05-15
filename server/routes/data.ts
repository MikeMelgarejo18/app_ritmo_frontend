import { Router } from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import db from "../db.js";
import { isAuthenticated, getUserId } from "../middleware/auth.js";

const router = Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// Ajustamos la ruta para que apunte a la carpeta 'data' en la raíz del proyecto
const DATA_DIR = path.join(__dirname, "../../data");

// Rutas de administración de datos
router.get("/usuarios_detalle", async (req, res) => {
  try {
    const data = db.prepare(`
      SELECT 
        u.id_usuario,
        u.nombre,
        u.correo,
        u.rol,
        GROUP_CONCAT(DISTINCT r.nombre_regional) as nombre_regional,
        GROUP_CONCAT(DISTINCT t.nombre_tienda) as nombre_tienda,
        GROUP_CONCAT(DISTINCT t.id_pv) as id_pv
      FROM usuario u
      LEFT JOIN tienda t ON (u.id_usuario = t.lider_tienda_user_id OR u.id_usuario = t.jefe_comercial_user_id)
      LEFT JOIN regional r ON t.id_regional = r.id_regional
      GROUP BY u.id_usuario
    `).all();
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Ruta para ver datos crudos (Debug)
router.get("/debug_db", async (req, res) => {
  try {
    const usuarios = db.prepare("SELECT * FROM usuario").all();
    const regionales = db.prepare("SELECT * FROM regional").all();
    const tiendas = db.prepare("SELECT * FROM tienda").all();
    res.json({ usuarios, regionales, tiendas });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/jerarquia", async (req, res) => {
  try {
    const data = db.prepare(`
      SELECT DISTINCT
        t.id_pv as PV,
        t.nombre_tienda as "PUNTO DE VENTA",
        COALESCE(u.nombre, 'SIN ASIGNAR') as "JEFE COMERCIAL",
        COALESCE(r.nombre_regional, 'SIN REGIONAL') as "NOMBRE DIRECCION  REGIONAL"
      FROM tienda t
      LEFT JOIN regional r ON t.id_regional = r.id_regional
      LEFT JOIN usuario u ON t.jefe_comercial_user_id = u.id_usuario
    `).all();
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/tiendas", async (req, res) => {
  try {
    const data = db.prepare(`
      SELECT 
        id_pv as PV,
        nombre_tienda as TIENDA,
        id_regional,
        lider_tienda_user_id,
        CAST(apertura_lj AS INTEGER) as apertura_lj,
        CAST(clausura_lj AS INTEGER) as clausura_lj,
        CAST(apertura_vs AS INTEGER) as apertura_vs,
        CAST(clausura_vs AS INTEGER) as clausura_vs,
        CAST(apertura_df AS INTEGER) as apertura_df,
        CAST(clausura_df AS INTEGER) as clausura_df,
        headcount
      FROM tienda
    `).all();
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// Ruta genérica para horarios por mes
router.get("/horarios/:mes", async (req, res) => {
  try {
    const mesNombre = req.params.mes; // ej: "febrero", "marzo"
    const filePath = path.join(DATA_DIR, `horarios_${mesNombre}.json`);
    
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, "utf-8");
      const data = JSON.parse(content);
      
      // Mapeo simple de nombres a números de mes
      const mesesMap: { [key: string]: number } = {
        "enero": 1, "febrero": 2, "marzo": 3, "abril": 4, "mayo": 5, "junio": 6,
        "julio": 7, "agosto": 8, "septiembre": 9, "octubre": 10, "noviembre": 11, "diciembre": 12
      };

      const response = {
        ...data,
        _metadata: {
          mesReferencia: mesesMap[mesNombre.toLowerCase()] || 1,
          añoReferencia: 2026
        }
      };
      
      res.json(response);
    } else {
      res.status(404).json({ error: `Archivo de horarios para ${mesNombre} no encontrado.` });
    }
  } catch (error: any) {
    res.status(500).json({ error: "Error al leer horarios: " + error.message });
  }
});

router.get("/:file", (req, res) => {
  const fileName = req.params.file;
  
  // Si es horarios o cualquier otro archivo que aún sea JSON
  const filePath = path.join(DATA_DIR, `${fileName}.json`);
  
  if (fs.existsSync(filePath)) {
    try {
      const content = fs.readFileSync(filePath, "utf-8");
      res.json(JSON.parse(content));
    } catch (error) {
      res.status(500).json({ error: "Failed to parse data file" });
    }
  } else {
    res.status(404).json({ error: "File not found" });
  }
});

// Guardar nueva versión de Horarios (Requiere autenticación)
router.post("/horarios/:mes", isAuthenticated, async (req, res) => {
  try {
    const mesNombre = req.params.mes;
    const userId = getUserId(req);
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as any;
    
    if (!user) {
      return res.status(404).json({ error: "Usuario no encontrado." });
    }

    if (user.role === 'jefe_comercial') {
      return res.status(403).json({ error: "Los Jefes Comerciales solo pueden visualizar." });
    }

    const { data, description } = req.body;
    const filePath = path.join(DATA_DIR, `horarios_${mesNombre}.json`);
    
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
    const dataStr = JSON.stringify(data);
    
    // Buscar el ID en la tabla 'usuario' vinculada a la tabla 'version'
    let dbUser = db.prepare("SELECT id_usuario FROM usuario WHERE correo = ?").get(user.email) as any;
    
    // Si no existe en 'usuario', crearlo para evitar fallo de FK
    if (!dbUser) {
      const result = db.prepare("INSERT INTO usuario (nombre, correo, rol) VALUES (?, ?, ?)").run(
        user.name || user.email, 
        user.email, 
        user.role
      );
      dbUser = { id_usuario: result.lastInsertRowid };
    }

    const finalUserId = dbUser.id_usuario;

    db.prepare("INSERT INTO version (user_id, data, description) VALUES (?, ?, ?)")
      .run(finalUserId, dataStr, description || "Cambio manual");
    res.json({ success: true });
  } catch (error: any) {
    console.error("Error al guardar horarios:", error);
    res.status(500).json({ error: `Server Error: ${error.message}` });
  }
});

// Guardar datos de tiendas
router.post("/tiendas", isAuthenticated, async (req, res) => {
  const { data } = req.body;
  
  try {
    const updateStmt = db.prepare(`
      UPDATE tienda 
      SET apertura_lj = ?, clausura_lj = ?, 
          apertura_vs = ?, clausura_vs = ?, 
          apertura_df = ?, clausura_df = ?
      WHERE id_pv = ?
    `);

    const transaction = db.transaction((tiendas: any[]) => {
      for (const t of tiendas) {
        updateStmt.run(
          t.apertura_lj?.toString(),
          t.clausura_lj?.toString(),
          t.apertura_vs?.toString(),
          t.clausura_vs?.toString(),
          t.apertura_df?.toString(),
          t.clausura_df?.toString(),
          t.PV
        );
      }
    });

    transaction(data);
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: "Failed to save stores configuration in database: " + error.message });
  }
});

export default router;
