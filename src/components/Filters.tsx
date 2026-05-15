import { JerarquiaItem, User } from "../types";
import { useEffect } from "react";

interface FiltersProps {
  jerarquia: JerarquiaItem[] | null;
  selectedRegional: string;
  setSelectedRegional: (v: string) => void;
  selectedJefe: string;
  setSelectedJefe: (v: string) => void;
  selectedTienda: string;
  setSelectedTienda: (v: string) => void;
  selectedSemana: string;
  setSelectedSemana: (v: string) => void;
  user: User | null;
  showSemana?: boolean;
}

/**
 * Filters.tsx - Componente de filtrado organizacional.
 * Permite al usuario seleccionar Regional, Jefe Comercial, Tienda y Semana.
 * Implementa lógica de Control de Acceso Basado en Roles (RBAC) para restringir
 * las opciones según los permisos del usuario logueado.
 */
export default function Filters({
  jerarquia,
  selectedRegional,
  setSelectedRegional,
  selectedJefe,
  setSelectedJefe,
  selectedTienda,
  setSelectedTienda,
  selectedSemana,
  setSelectedSemana,
  user,
  showSemana = true,
}: FiltersProps) {
  
  /**
   * Efecto de Selección Automática (RBAC):
   * Si el usuario es un líder (tienda específica) o un jefe comercial (regional específica),
   * el sistema bloquea y pre-selecciona automáticamente los valores que le corresponden.
   */
  useEffect(() => {
    if (!jerarquia || !user) return;

    // Lógica para Líderes (Acceso limitado a sus tiendas asignadas)
    if (user.role === 'lider' && user.tienda_id) {
      const allowedTiendas = user.tienda_id.split(',');
      if (!allowedTiendas.includes(selectedTienda)) {
        const firstTienda = allowedTiendas[0];
        const item = jerarquia.find(i => i.PV === firstTienda);
        if (item) {
          setSelectedRegional(item["NOMBRE DIRECCION  REGIONAL"]);
          setSelectedJefe(item["JEFE COMERCIAL"]);
          setSelectedTienda(item.PV);
        }
      }
    } 
    // Lógica para Jefes Comerciales (Acceso limitado a su dirección regional)
    else if (user.role === 'jefe_comercial' && user.regional_id) {
      if (selectedRegional !== user.regional_id) {
        setSelectedRegional(user.regional_id);
      }
    }
  }, [user, jerarquia, selectedRegional, selectedTienda, setSelectedRegional, setSelectedJefe, setSelectedTienda]);

  if (!jerarquia) return null;

  // Lista de tiendas autorizadas para restringir las listas desplegables
  const allowedTiendasList = user?.role === 'lider' && user.tienda_id 
    ? user.tienda_id.split(',') 
    : null;

  // --- Lógica de filtrado en cascada: Regional -> Jefe -> Tienda ---
  
  // 1. Obtener todas las regionales únicas disponibles
  const regionales = Array.from(new Set(jerarquia.map(item => item["NOMBRE DIRECCION REGIONAL"] || item["NOMBRE DIRECCION  REGIONAL"])));
  
  // 2. Filtrar Jefes que pertenecen a la Regional seleccionada
  const jefes = Array.from(new Set(
    jerarquia
      .filter(item => 
        (item["NOMBRE DIRECCION REGIONAL"] === selectedRegional || item["NOMBRE DIRECCION  REGIONAL"] === selectedRegional) &&
        (!allowedTiendasList || allowedTiendasList.includes(item.PV))
      )
      .map(item => item["JEFE COMERCIAL"])
  ));

  // 3. Filtrar Tiendas que pertenecen al Jefe y Regional seleccionados
  const tiendas = jerarquia
    .filter(item => 
      (item["NOMBRE DIRECCION REGIONAL"] === selectedRegional || item["NOMBRE DIRECCION  REGIONAL"] === selectedRegional) && 
      item["JEFE COMERCIAL"] === selectedJefe &&
      (!allowedTiendasList || allowedTiendasList.includes(item.PV))
    )
    .map(item => ({ pv: item.PV, nombre: item["PUNTO DE VENTA"] }));

  // Definición estática de las semanas de planificación
  const semanas = [
    "Semana 1",
    "Semana 2",
    "Semana 3",
    "Semana 4",
  ];

  return (
    <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm flex flex-wrap gap-6">
      {/* Selector de Regional */}
      <div className="flex-1 min-w-[200px] space-y-1.5">
        <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Regional</label>
        <select
          value={selectedRegional}
          onChange={(e) => {
            setSelectedRegional(e.target.value);
            setSelectedJefe("");
            setSelectedTienda("");
          }}
          // Desactivar si el rol del usuario no permite cambiar la regional
          disabled={user?.role === 'lider' || (user?.role === 'jefe_comercial' && !!user.regional_id)}
          className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all disabled:opacity-70"
        >
          <option value="">Seleccionar Regional</option>
          {regionales.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </div>

      {/* Selector de Jefe Comercial */}
      <div className="flex-1 min-w-[200px] space-y-1.5">
        <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Jefe Comercial</label>
        <select
          value={selectedJefe}
          onChange={(e) => {
            setSelectedJefe(e.target.value);
            setSelectedTienda("");
          }}
          disabled={!selectedRegional || (user?.role === 'lider' && jefes.length <= 1)}
          className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all disabled:opacity-70"
        >
          <option value="">Seleccionar Jefe</option>
          {jefes.map((j) => (
            <option key={j} value={j}>{j}</option>
          ))}
        </select>
      </div>

      {/* Selector de Tienda (PV) */}
      <div className="flex-1 min-w-[200px] space-y-1.5">
        <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Tienda</label>
        <select
          value={selectedTienda}
          onChange={(e) => setSelectedTienda(e.target.value)}
          disabled={!selectedJefe || (user?.role === 'lider' && tiendas.length <= 1)}
          className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all disabled:opacity-70"
        >
          <option value="">Seleccionar Tienda</option>
          {tiendas.map((t) => (
            <option key={t.pv} value={t.pv}>{t.nombre}</option>
          ))}
        </select>
      </div>

      {/* Selector de Semana (Opcional según la vista activa) */}
      {showSemana && (
        <div className="flex-1 min-w-[200px] space-y-1.5">
          <label className="text-xs font-semibold text-stone-500 uppercase tracking-wider">Semana</label>
          <select
            value={selectedSemana}
            onChange={(e) => setSelectedSemana(e.target.value)}
            className="w-full bg-stone-50 border border-stone-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
          >
            <option value="">Seleccionar Semana</option>
            {semanas.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
