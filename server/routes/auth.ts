import { Router } from "express";
import db from "../db.js";
import { getUserId } from "../middleware/auth.js";

const router = Router();

// Ruta de Inicio de Sesión (Login)
router.post("/login", (req, res) => {
  const { email, password } = req.body;
  
  // Bootstrap: Crea el administrador por defecto si no existe
  if (email === "admin@totto.com" && password === "totto2024") {
    const existingAdmin = db.prepare("SELECT * FROM users WHERE email = ?").get(email) as any;
    if (!existingAdmin) {
      db.prepare(`
        INSERT INTO users (email, name, password, picture, role)
        VALUES (?, ?, ?, ?, ?)
      `).run(email, "Administrador TOTTO", password, "https://picsum.photos/seed/totto/200", "admin");
    }
  }

  const user = db.prepare("SELECT * FROM users WHERE email = ? AND password = ?").get(email, password) as any;
  
  if (user) {
    const sessionToken = Math.random().toString(36).substring(2) + Date.now().toString(36);
    db.prepare("UPDATE users SET session_token = ? WHERE id = ?").run(sessionToken, user.id);
    
    if (req.session) req.session.userId = user.id;
    return res.json({ success: true, token: sessionToken });
  }
  
  res.status(401).json({ error: "Credenciales inválidas" });
});

// Obtener información del usuario actual
router.get("/me", (req, res) => {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ error: "Not authenticated" });
  
  const user = db.prepare("SELECT id, name, email, picture, role, tienda_id, regional_id FROM users WHERE id = ?").get(userId);
  if (!user) return res.status(404).json({ error: "User not found" });
  
  res.json(user);
});

// Cerrar Sesión
router.post("/logout", (req, res) => {
  req.session = null;
  res.json({ success: true });
});

export default router;
