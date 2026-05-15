import React, { useState } from "react";
import { LayoutDashboard, LogIn, Mail, Lock, Loader2 } from "lucide-react";

/**
 * Login.tsx - Pantalla de inicio de sesión.
 * Permite a los usuarios autenticarse mediante correo y contraseña.
 * Almacena el token de sesión en localStorage ("ritmo_token")
 * y recarga la página para activar el estado autenticado en App.tsx.
 */
export default function Login() {
  // --- Estados de Formulario ---
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  /**
   * handlePasswordLogin: Maneja el envío del formulario de login.
   * Envía las credenciales al endpoint /api/auth/login.
   */
  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    
    try {
      // Petición POST al servidor backend (Express)
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      
      if (res.ok) {
        const data = await res.json();
        // Guardar el JWT devuelto por el servidor
        if (data.token) {
          localStorage.setItem("ritmo_token", data.token);
        }
        // Recargar la aplicación para que App.tsx detecte el nuevo usuario
        window.location.reload();
      } else {
        const data = await res.json();
        setError(data.error || "Error al iniciar sesión");
      }
    } catch (err) {
      setError("Error de conexión");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 flex items-center justify-center p-4">
      {/* Contenedor central de la tarjeta de Login */}
      <div className="max-w-md w-full bg-white rounded-3xl shadow-xl shadow-stone-200/50 border border-stone-100 p-8 space-y-8">
        {/* Branding: Logo y Título */}
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="w-16 h-16 bg-primary rounded-2xl flex items-center justify-center shadow-2xl shadow-primary/20 transform -rotate-6">
            <LayoutDashboard className="text-white w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h1 className="text-3xl font-black text-stone-900 tracking-tighter">Ritmo TOTTO</h1>
            <p className="text-stone-500 text-sm font-medium">Gestión de Mallas Horarias</p>
          </div>
        </div>

        {/* Formulario de Acceso */}
        <form onSubmit={handlePasswordLogin} className="space-y-4">
          {/* Campo: Correo Electrónico */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-500 uppercase tracking-wider ml-1">Correo Electrónico</label>
            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@totto.com"
                className="w-full bg-stone-50 border border-stone-200 rounded-2xl pl-12 pr-4 py-3.5 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
              />
            </div>
          </div>

          {/* Campo: Contraseña */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-stone-500 uppercase tracking-wider ml-1">Contraseña</label>
            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-stone-50 border border-stone-200 rounded-2xl pl-12 pr-4 py-3.5 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
              />
            </div>
          </div>

          {/* Mensaje de Error (si existe) */}
          {error && (
            <p className="text-xs font-bold text-rose-500 text-center bg-rose-50 py-2 rounded-xl border border-rose-100 animate-in fade-in slide-in-from-top-1">
              {error}
            </p>
          )}

          {/* Botón de Enviar con estados de carga */}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-primary hover:bg-primary/90 disabled:bg-stone-300 text-white font-bold py-4 px-6 rounded-2xl transition-all flex items-center justify-center gap-3 shadow-lg shadow-primary/20 group"
          >
            {loading ? <Loader2 className="animate-spin" size={20} /> : <LogIn className="group-hover:translate-x-1 transition-transform" size={20} />}
            {loading ? "Iniciando..." : "Entrar al Sistema"}
          </button>
        </form>

        <div className="pt-4 text-center">
          <p className="text-[10px] text-stone-300 uppercase tracking-widest font-bold">Totto &copy; 2026</p>
        </div>
      </div>
    </div>
  );
}
