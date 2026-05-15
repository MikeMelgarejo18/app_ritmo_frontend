import { Request, Response, NextFunction } from "express";
import db from "../db.js";

// Función ayudante para obtener el ID del usuario desde la sesión o el encabezado X-Auth-Token
export const getUserId = (req: Request) => {
  let userId = (req as any).session?.userId;
  const token = req.headers["x-auth-token"];

  if (!userId && token) {
    const userByToken = db.prepare("SELECT id FROM users WHERE session_token = ?").get(token) as any;
    if (userByToken) {
      userId = userByToken.id;
      if ((req as any).session) (req as any).session.userId = userId;
    }
  }
  return userId;
};

// Middleware para verificar si el usuario está autenticado
export const isAuthenticated = (req: Request, res: Response, next: NextFunction) => {
  const userId = getUserId(req);
  if (!userId) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  next();
};

// Middleware para verificar si el usuario es administrador
export const isAdmin = (req: Request, res: Response, next: NextFunction) => {
  const userId = getUserId(req);
  if (!userId) return res.status(401).json({ error: "Not authenticated" });

  const user = db.prepare("SELECT role FROM users WHERE id = ?").get(userId) as any;
  if (user?.role !== 'admin') {
    return res.status(403).json({ error: "Forbidden: Admin access required" });
  }
  next();
};
