import { Router } from "express";
import db from "../db.js";
import { isAdmin, getUserId } from "../middleware/auth.js";

const router = Router();

// Todas las rutas aquí requieren rol de administrador
router.use(isAdmin);

router.get("/users", (req, res) => {
  const users = db.prepare("SELECT id, name, email, role, tienda_id, regional_id, picture FROM users").all();
  res.json(users);
});

router.post("/users", (req, res) => {
  const { name, email, password, role, tienda_id, regional_id } = req.body;
  try {
    const stmt = db.prepare(`
      INSERT INTO users (name, email, password, role, tienda_id, regional_id, picture)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(name, email, password, role, tienda_id, regional_id, `https://picsum.photos/seed/${email}/200`);
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.delete("/users/:id", (req, res) => {
  const userId = getUserId(req);
  const targetId = req.params.id;
  
  if (parseInt(targetId) === userId) return res.status(400).json({ error: "No puedes eliminarte a ti mismo" });

  db.prepare("DELETE FROM users WHERE id = ?").run(targetId);
  res.json({ success: true });
});

export default router;
