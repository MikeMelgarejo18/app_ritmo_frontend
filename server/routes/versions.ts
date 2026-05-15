import { Router } from "express";
import db from "../db.js";
import { isAuthenticated } from "../middleware/auth.js";

const router = Router();

router.get("/", isAuthenticated, (req, res) => {
  const versions = db.prepare(`
    SELECT v.*, u.nombre as user_name 
    FROM version v 
    JOIN usuario u ON v.user_id = u.id_usuario 
    ORDER BY v.timestamp DESC
  `).all();
  res.json(versions);
});

export default router;
