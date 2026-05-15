import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import cookieSession from "cookie-session";
import dotenv from "dotenv";

// Importación de módulos internos (Arquitectura Modular)
import authRoutes from "./server/routes/auth.js";
import adminRoutes from "./server/routes/admin.js";
import dataRoutes from "./server/routes/data.js";
import versionRoutes from "./server/routes/versions.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Asegurar que la carpeta de datos existe
const DATA_DIR = path.join(__dirname, "data");
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR);
}

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  const PORT = 3000;

  // Middlewares básicos
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));
  app.use(
    cookieSession({
      name: "ritmo_session",
      keys: ["totto-ritmo-key-2024"],
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
      secure: true,
      sameSite: "none",
    })
  );

  // Logger simple
  app.use((req, res, next) => {
    if (!req.url.includes("/@vite") && !req.url.includes("/src/")) {
      console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
    }
    next();
  });

  // MONTAJE DE RUTAS (API)
  app.use("/api/auth", authRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/data", dataRoutes);
  app.use("/api/versions", versionRoutes);

  // Configuración de Vite para desarrollo o Servidor Estático para producción
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  // Manejo de errores global
  app.use((err: any, req: any, res: any, next: any) => {
    console.error("Server Error:", err);
    res.status(500).json({ error: "Internal Server Error" });
  });

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Backend Modular] Servidor corriendo en http://localhost:${PORT}`);
  });
}

startServer();
