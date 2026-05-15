import { useState, useEffect } from "react";
import Sidebar from "./components/Sidebar";
import Filters from "./components/Filters";
import ScheduleGrid from "./components/ScheduleGrid";
import Metrics from "./components/Metrics";
import Login from "./components/Login";
import Forms from "./components/Forms";
import { AlertCircle } from "lucide-react";
import { User, JerarquiaItem, HorariosSemana } from "./types";

/**
 * App.tsx - Componente raíz de la aplicación.
 * Gestiona el estado global, la autenticación, la carga de datos iniciales
 * (jerarquía y horarios) y el enrutamiento básico mediante pestañas.
 */
export default function App() {
  // --- Estados de Autenticación y Navegación ---
  // Usuario actualmente logueado
  const [user, setUser] = useState<User | null>(null);
  // Controla qué vista se muestra (Malla, Métricas o Formularios)
  const [activeTab, setActiveTab] = useState<"schedule" | "metrics" | "forms">("schedule");
  // Estados de carga inicial del sistema
  const [loading, setLoading] = useState(true);
  const [loadingStatus, setLoadingStatus] = useState("Iniciando sistema...");
  // Controla si el sidebar está minimizado
  const [isCollapsed, setIsCollapsed] = useState(false);
  // Muestra botón de reintento si la carga demora demasiado
  const [showRetry, setShowRetry] = useState(false);

  // --- Estados Globales de Filtros (Contexto de Negocio) ---
  const [selectedRegional, setSelectedRegional] = useState("");
  const [selectedJefe, setSelectedJefe] = useState("");
  const [selectedTienda, setSelectedTienda] = useState("");
  const [selectedSemana, setSelectedSemana] = useState("Semana 1");

  // --- Estados de Datos de Negocio ---
  // Estructura organizacional (Regional -> Jefe -> Tienda)
  const [jerarquia, setJerarquia] = useState<JerarquiaItem[] | null>(null);
  // Datos de horarios planificados cargados desde el servidor
  const [horarios, setHorarios] = useState<HorariosSemana | null>(null);
  // Indica qué mes se cargó exitosamente (ej: "febrero", "marzo")
  const [loadedMonth, setLoadedMonth] = useState<string>("febrero"); 
  
  // Estadísticas y validaciones por tienda (bloqueos, cambios realizados)
  const [storeStats, setStoreStats] = useState<Record<string, {
    originalBlocks: number;
    currentChanges: number;
    isBlocked: boolean;
    lastValidData: any;
  }>>({});

  /**
   * useEffect de Inicialización:
   * 1. Verifica si hay una sesión activa mediante el API /auth/me.
   * 2. Si hay sesión, carga la jerarquía organizacional.
   * 3. Intenta cargar los horarios del mes próximo, con fallback al mes actual
   *    si no existen datos para el mes futuro.
   */
  useEffect(() => {
    const init = async () => {
      setLoadingStatus("Verificando sesión...");
      
      // Utilidad interna para manejar nombres de meses en español
      const getMonthName = (monthIndex: number) => {
        const meses = [
          "enero", "febrero", "marzo", "abril", "mayo", "junio",
          "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
        ];
        const normalizedIndex = ((monthIndex % 12) + 12) % 12;
        return meses[normalizedIndex];
      };

      const now = new Date();
      const mesActual = getMonthName(now.getMonth());
      const mesProximo = getMonthName(now.getMonth() + 1);
      
      setLoadedMonth(mesProximo);
      
      // Temporizador para mostrar opción de reintento tras 5 segundos de espera
      const retryTimeout = setTimeout(() => setShowRetry(true), 5000);

      try {
        const token = localStorage.getItem("ritmo_token");
        const headers: any = {};
        if (token) headers["X-Auth-Token"] = token;

        // Validar token con el servidor
        const userRes = await fetch("/api/auth/me", { headers });
        
        if (userRes.ok) {
          const userData = await userRes.json();
          setUser(userData);
          
          // Cargar datos estructurales
          setLoadingStatus("Cargando jerarquía...");
          const jerarquiaRes = await fetch("/api/data/jerarquia");
          if (jerarquiaRes.ok) setJerarquia(await jerarquiaRes.json());

          setLoadingStatus("Cargando horarios...");
          // Prioridad: Cargar mes próximo para planificación adelantada
          let horariosRes = await fetch(`/api/data/horarios/${mesProximo}`);
          
          // Fallback 1: Si no hay mes próximo, intentar con mes actual
          if (!horariosRes.ok) {
            console.warn(`No se encontró el archivo para ${mesProximo}, intentando con ${mesActual}...`);
            horariosRes = await fetch(`/api/data/horarios/${mesActual}`);
            if (horariosRes.ok) setLoadedMonth(mesActual);
          }

          // Fallback 2: Opción por defecto (febrero) para entornos de prueba o falta de archivos
          if (!horariosRes.ok && mesActual !== "febrero" && mesProximo !== "febrero") {
            console.warn(`No se encontró el archivo para ${mesActual}, intentando con febrero...`);
            horariosRes = await fetch("/api/data/horarios/febrero");
            if (horariosRes.ok) setLoadedMonth("febrero");
          }

          if (horariosRes.ok) {
            setHorarios(await horariosRes.json());
          } else {
            console.error("No se pudo cargar ningún archivo de horarios.");
            setLoadingStatus("Aviso: No se encontraron datos para este periodo.");
          }
        }
      } catch (error) {
        console.error("Initialization error:", error);
        setLoadingStatus("Error al iniciar el sistema. Revisa tu conexión.");
      } finally {
        clearTimeout(retryTimeout);
        setLoading(false);
      }
    };

    init();
  }, []);

  /**
   * handleSave: Envía la versión actualizada de los horarios al servidor.
   * Se guarda en el archivo correspondiente al mes cargado (loadedMonth).
   */
  const handleSave = async (updatedHorarios: HorariosSemana) => {
    try {
      const token = localStorage.getItem("ritmo_token");
      const headers: any = { "Content-Type": "application/json" };
      if (token) headers["X-Auth-Token"] = token;

      const res = await fetch(`/api/data/horarios/${loadedMonth}`, {
        method: "POST",
        headers,
        body: JSON.stringify({ data: updatedHorarios, description: "Actualización de malla" }),
      });

      if (res.ok) {
        setHorarios(updatedHorarios);
        alert("Cambios guardados localmente.");
      } else {
        let errorMessage = "Error desconocido";
        try {
          const errorData = await res.json();
          errorMessage = errorData.error || errorMessage;
        } catch (e) {
          try {
            errorMessage = await res.text();
          } catch (e2) {}
        }
        alert(`Error al guardar los cambios: ${errorMessage}`);
      }
    } catch (error) {
      console.error("Save error:", error);
      alert("Error de conexión al guardar.");
    }
  };

  // Renderizado del estado de carga (Loading Screen)
  if (loading) {
    return (
      <div className="min-h-screen bg-stone-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-6 max-w-xs w-full text-center">
          <div className="relative">
            <div className="w-16 h-16 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-2 h-2 bg-primary rounded-full animate-pulse" />
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-stone-900 font-bold tracking-tight">{loadingStatus}</p>
            <p className="text-stone-400 text-xs">Preparando tu espacio de trabajo...</p>
          </div>
          
          {showRetry && (
            <button 
              onClick={() => setLoading(false)}
              className="mt-4 text-xs font-bold text-primary hover:underline uppercase tracking-widest"
            >
              ¿Demora mucho? Ir al inicio
            </button>
          )}
        </div>
      </div>
    );
  }

  // Si no hay usuario autenticado, redirigir al login
  if (!user) {
    return <Login />;
  }

  return (
    <div className="min-h-screen bg-stone-50 flex">
      {/* Barra lateral de navegación */}
      <Sidebar 
        activeTab={activeTab} 
        setActiveTab={setActiveTab} 
        user={user} 
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
      />

      {/* Área principal de contenido */}
      <main className="flex-1 p-8 overflow-y-auto">
        <div className="max-w-7xl mx-auto space-y-8">
          {/* Encabezado dinámico según pestaña activa */}
          <header className="flex flex-col gap-1">
            <div className="flex justify-between items-start">
              <div>
                <h1 className="text-3xl font-bold text-stone-900 tracking-tight">
                  {activeTab === "schedule" && "Gestión de Malla Horaria"}
                  {activeTab === "metrics" && "Panel de Indicadores"}
                  {activeTab === "forms" && "Configuración de Tienda"}
                </h1>
                <p className="text-stone-500">
                  {activeTab === "schedule" && "Visualiza y edita los turnos de trabajo de tus asesores."}
                  {activeTab === "metrics" && "Análisis de cumplimiento, costos y cobertura horaria."}
                  {activeTab === "forms" && "Gestión de horarios base, actividades y novedades de operación."}
                </p>
              </div>
              {/* Badge que indica el mes cargado */}
              {horarios && (
                <div className="bg-primary/10 border border-primary/20 rounded-full px-4 py-1.5 flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                  <span className="text-xs font-bold text-primary uppercase tracking-widest">
                    Mes: {loadedMonth}
                  </span>
                </div>
              )}
            </div>
          </header>

          {/* Manejo de estados de error de carga */}
          {(!jerarquia || !horarios) && !loading && user ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center space-y-6 shadow-sm">
              <div className="w-20 h-20 bg-rose-50 rounded-full flex items-center justify-center mx-auto">
                <AlertCircle className="w-10 h-10 text-rose-500" />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-bold text-stone-900">No se pudieron cargar los datos</h2>
                <p className="text-stone-500 max-w-sm mx-auto">
                  Hubo un problema al conectar con el servidor de datos. 
                  Esto podría deberse a una falla en la red o a que los archivos de configuración no se encuentran disponibles.
                </p>
              </div>
              <button 
                onClick={() => window.location.reload()}
                className="bg-primary text-white px-8 py-3 rounded-xl font-bold hover:scale-105 transition-transform shadow-lg shadow-primary/20"
              >
                Reintentar Carga
              </button>
            </div>
          ) : (
            <>
              {/* Filtros transversales a toda la aplicación */}
              <Filters
                jerarquia={jerarquia}
                selectedRegional={selectedRegional}
                setSelectedRegional={setSelectedRegional}
                selectedJefe={selectedJefe}
                setSelectedJefe={setSelectedJefe}
                selectedTienda={selectedTienda}
                setSelectedTienda={setSelectedTienda}
                selectedSemana={selectedSemana}
                setSelectedSemana={setSelectedSemana}
                user={user}
                showSemana={activeTab !== "forms"}
              />

              {/* Renderizado condicional de vistas (Pestañas) */}
              {activeTab === "forms" ? (
                <Forms 
                  jerarquia={jerarquia} 
                  selectedTienda={selectedTienda} 
                  selectedRegional={selectedRegional} 
                />
              ) : activeTab === "schedule" ? (
                <ScheduleGrid
                  horarios={horarios}
                  jerarquia={jerarquia}
                  selectedTienda={selectedTienda}
                  selectedSemana={selectedSemana}
                  selectedRegional={selectedRegional}
                  onSave={handleSave}
                  onChange={(updated) => setHorarios(updated)}
                  storeStats={storeStats}
                  setStoreStats={setStoreStats}
                  user={user}
                />
              ) : (
                <Metrics
                  horarios={horarios}
                  jerarquia={jerarquia}
                  selectedTienda={selectedTienda}
                  selectedSemana={selectedSemana}
                />
              )}
            </>
          )}

        </div>
      </main>
    </div>
  );
}
