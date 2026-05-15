import React, { useState, useEffect } from "react";
import { JerarquiaItem, Tienda, Headcount, ActividadAdministrativa, DiaSinOperacion } from "../types";
import { Store, Clock, Save, Loader2, AlertCircle, CheckCircle2, UserPlus, FileText, CalendarOff, Plus, Trash2, Users } from "lucide-react";

interface FormsProps {
  jerarquia: JerarquiaItem[] | null;
  selectedTienda: string;
  selectedRegional: string;
}

/**
 * Forms.tsx - Componente de gestión de configuración por tienda.
 * Permite definir horarios de apertura, headcount de personal,
 * actividades administrativas y días especiales sin servicio.
 * Al guardar, sincroniza con la base de datos y genera un reporte CSV exportable.
 */
export default function Forms({ jerarquia, selectedTienda, selectedRegional }: FormsProps) {
  // --- Estados de Datos de Tiendas ---
  const [tiendasData, setTiendasData] = useState<Tienda[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Tienda que se está editando actualmente (clon local)
  const [editedTienda, setEditedTienda] = useState<Tienda | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  /**
   * Efecto Inicial: Carga la lista completa de configuraciones de tiendas
   * desde el endpoint /api/data/tiendas.
   */
  useEffect(() => {
    const fetchTiendas = async () => {
      try {
        const res = await fetch("/api/data/tiendas");
        if (res.ok) {
          const data = await res.json();
          setTiendasData(data);
        }
      } catch (err) {
        console.error("Error fetching tiendas:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchTiendas();
  }, []);

  /**
   * Sincronización con Filtros:
   * Cuando cambia la tienda seleccionada en el menú global,
   * este efecto busca la información de dicha tienda o inicializa
   * un objeto nuevo si no existe préviamente.
   */
  useEffect(() => {
    if (selectedTienda) {
      let store = tiendasData.find(t => t.PV === selectedTienda);
      
      /**
       * formatTime: Normaliza horarios (ej: de número 8 a string "08:00").
       * Implementa una heurística para horas de cierre (PM).
       */
      const formatTime = (hour: string | number | undefined, isClausura = false) => {
        if (hour === undefined || hour === null || hour === "") return "";
        if (typeof hour === "string" && hour.includes(":")) return hour;
        let h = Number(hour);
        if (isNaN(h)) return "";
        
        if (isClausura && h <= 11) h += 12;
        return `${h.toFixed(0).padStart(2, "0")}:00`;
      };

      // Si la tienda es nueva en el sistema, crear plantilla por defecto
      if (!store) {
        const jerarquiaItem = jerarquia?.find(j => j.PV === selectedTienda);
        store = {
          PV: selectedTienda,
          TIENDA: jerarquiaItem ? jerarquiaItem["PUNTO DE VENTA"] : `Tienda ${selectedTienda}`,
          REGIONAL: jerarquiaItem ? jerarquiaItem["NOMBRE DIRECCION  REGIONAL"] : "N/A",
          apertura_lj: "08:00",
          clausura_lj: "20:00",
          apertura_vs: "08:00",
          clausura_vs: "21:00",
          apertura_df: "09:00",
          clausura_df: "19:00",
          headcount: [
            { cargo: "lider comercial", cantidad: 0 },
            { cargo: "asesor integral", cantidad: 0 }
          ],
          actividades: [],
          dias_sin_operacion: []
        };
      }

      // Preparar el estado local para edición
      setEditedTienda({
        ...store,
        apertura_lj: formatTime(store.apertura_lj) || "08:00",
        clausura_lj: formatTime(store.clausura_lj, true) || "20:00",
        apertura_vs: formatTime(store.apertura_vs) || "08:00",
        clausura_vs: formatTime(store.clausura_vs, true) || "21:00",
        apertura_df: formatTime(store.apertura_df) || "09:00",
        clausura_df: formatTime(store.clausura_df, true) || "19:00",
        headcount: store.headcount && store.headcount.length > 0 ? store.headcount : [
          { cargo: "lider comercial", cantidad: 0 },
          { cargo: "asesor integral", cantidad: 0 }
        ],
        actividades: store.actividades || [],
        dias_sin_operacion: store.dias_sin_operacion || []
      });
      
      setMessage(null);
    } else {
      setEditedTienda(null);
    }
  }, [selectedTienda, tiendasData, jerarquia]);

  // --- Manejadores de Eventos y Lógica de UI ---

  const handleInputChange = (field: keyof Tienda, value: any) => {
    if (!editedTienda) return;
    setEditedTienda({ ...editedTienda, [field]: value });
  };

  const handleHeadcountChange = (index: number, cantidad: number) => {
    if (!editedTienda || !editedTienda.headcount) return;
    const newHeadcount = [...editedTienda.headcount];
    newHeadcount[index] = { ...newHeadcount[index], cantidad };
    handleInputChange("headcount", newHeadcount);
  };

  const addActividad = () => {
    if (!editedTienda) return;
    const newActividades = [
      ...(editedTienda.actividades || []),
      {
        id: crypto.randomUUID(),
        fecha: new Date().toISOString().split("T")[0],
        horaInicio: "08:00",
        horaFin: "20:00",
        descripcion: "",
        cargos: []
      }
    ];
    handleInputChange("actividades", newActividades);
  };

  const removeActividad = (id: string) => {
    if (!editedTienda || !editedTienda.actividades) return;
    const newActividades = editedTienda.actividades.filter(a => a.id !== id);
    handleInputChange("actividades", newActividades);
  };

  const updateActividad = (id: string, field: keyof ActividadAdministrativa, value: any) => {
    if (!editedTienda || !editedTienda.actividades) return;
    const newActividades = editedTienda.actividades.map(a => 
      a.id === id ? { ...a, [field]: value } : a
    );
    handleInputChange("actividades", newActividades);
  };

  const addDiaSinOperacion = () => {
    if (!editedTienda) return;
    const newDias = [
      ...(editedTienda.dias_sin_operacion || []),
      {
        id: crypto.randomUUID(),
        fecha: new Date().toISOString().split("T")[0],
        novedad: ""
      }
    ];
    handleInputChange("dias_sin_operacion", newDias);
  };

  const removeDiaSinOperacion = (id: string) => {
    if (!editedTienda || !editedTienda.dias_sin_operacion) return;
    const newDias = editedTienda.dias_sin_operacion.filter(d => d.id !== id);
    handleInputChange("dias_sin_operacion", newDias);
  };

  const updateDiaSinOperacion = (id: string, field: keyof DiaSinOperacion, value: any) => {
    if (!editedTienda || !editedTienda.dias_sin_operacion) return;
    const newDias = editedTienda.dias_sin_operacion.map(d => 
      d.id === id ? { ...d, [field]: value } : d
    );
    handleInputChange("dias_sin_operacion", newDias);
  };

  /**
   * handleSave: Valida los datos del formulario, los envía al servidor
   * y genera automáticamente un archivo CSV para el usuario.
   */
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editedTienda) return;

    // --- Validaciones Críticas de Negocio ---
    const errors: string[] = [];

    // Sección 1: Horarios base
    if (!editedTienda.apertura_lj || !editedTienda.clausura_lj || 
        !editedTienda.apertura_vs || !editedTienda.clausura_vs || 
        !editedTienda.apertura_df || !editedTienda.clausura_df) {
      errors.push("Todos los horarios de operación en la Sección 1 son obligatorios.");
    }

    // Sección 2: Headcount (No puede ser 0)
    const headcountTotal = editedTienda.headcount?.reduce((acc, curr) => acc + curr.cantidad, 0) || 0;
    const hasZeroQuantity = editedTienda.headcount?.some(hc => hc.cantidad === 0);
    if (headcountTotal === 0 || hasZeroQuantity) {
      errors.push("Debe especificar una cantidad mayor a cero para cada cargo en el headcount (Sección 2).");
    }

    // Sección 3: Al menos 1 actividad configurada
    if (!editedTienda.actividades || editedTienda.actividades.length === 0) {
      errors.push("Debe registrar al menos una actividad operativa (Sección 3).");
    } else {
      const incompleteAct = editedTienda.actividades.some(a => 
        !a.descripcion.trim() || !a.horaInicio || !a.horaFin || a.cargos.length === 0
      );
      if (incompleteAct) {
        errors.push("Todas las actividades de la Sección 3 deben tener descripción, horario y al menos un cargo seleccionado.");
      }
    }

    if (errors.length > 0) {
      setMessage({ type: "error", text: errors.join(" ") });
      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      /**
       * generateCSV: Convierte el objeto de tienda a un formato plano (CSV)
       * para importación en otros sistemas de planificación.
       */
      const generateCSV = (data: Tienda) => {
        const headers = [
          "PV", "TIENDA", "apertura_lj", "clausura_lj", 
          "apertura_vs", "cierre_vs", "apertura_df", "clausura_df", 
          "cant_lider", "cant_Asesor", 
          "fecha_actividad", "inicio_actividad", "fin_actividad", "Descripcion", "Cargos",
          "fecha_sin_operacion", "novedad_justificacion"
        ];

        const rows: string[][] = [];
        const cantLider = data.headcount?.find(h => h.cargo === "lider comercial")?.cantidad || 0;
        const cantAsesor = data.headcount?.find(h => h.cargo === "asesor integral")?.cantidad || 0;

        const baseData = [
          data.PV, 
          data.TIENDA, 
          data.apertura_lj || "", 
          data.clausura_lj || "", 
          data.apertura_vs || "", 
          data.clausura_vs || "", 
          data.apertura_df || "", 
          data.clausura_df || "",
          cantLider.toString(),
          cantAsesor.toString()
        ];

        const actividades = data.actividades || [];
        const diasSinOp = data.dias_sin_operacion || [];
        const rowCount = Math.max(1, actividades.length, diasSinOp.length);

        for (let i = 0; i < rowCount; i++) {
          const act = actividades[i];
          const dia = diasSinOp[i];
          const row = [...baseData];
          
          row.push(act ? act.fecha : "");
          row.push(act ? act.horaInicio : "");
          row.push(act ? act.horaFin : "");
          row.push(act ? act.descripcion : "");
          row.push(act ? act.cargos.join(" & ") : "");

          row.push(dia ? dia.fecha : "");
          row.push(dia ? dia.novedad : "");

          rows.push(row);
        }

        const csvContent = "\uFEFF" + [headers, ...rows].map(e => e.map(val => `"${val.replace(/"/g, '""')}"`).join(",")).join("\n");
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        const regionalPart = selectedRegional ? `_${selectedRegional.replace(/\s+/g, '_')}` : "";
        link.setAttribute("download", `Reporte_Regional${regionalPart}_Tienda_${data.PV}_${new Date().toISOString().split('T')[0]}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      };

      const updatedData = tiendasData.some(t => t.PV === editedTienda.PV)
        ? tiendasData.map(t => t.PV === editedTienda.PV ? editedTienda : t)
        : [...tiendasData, editedTienda];

      const token = localStorage.getItem("ritmo_token");
      const res = await fetch("/api/data/tiendas", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Auth-Token": token || ""
        },
        body: JSON.stringify({ data: updatedData })
      });

      if (res.ok) {
        generateCSV(editedTienda);
        setTiendasData(updatedData);
        setMessage({ type: "success", text: "Configuración guardada y reporte CSV descargado." });
      } else {
        setMessage({ type: "error", text: "Error al guardar los cambios." });
      }
    } catch (err) {
      setMessage({ type: "error", text: "Error de conexión." });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-20 space-y-4">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
        <p className="text-stone-500 font-medium">Cargando configuración de tiendas...</p>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-12">
      {/* Contenedor Principal del Formulario */}
      <div className="bg-white border border-stone-200 rounded-2xl p-8 shadow-sm">
        <header className="mb-8">
          <h2 className="text-2xl font-bold text-stone-900 flex items-center gap-2">
            <Store className="text-primary" size={28} />
            Formulario de Tienda
          </h2>
          <p className="text-stone-500 text-sm mt-1">
            Gestione horarios, headcount y novedades operativas. La información se guarda por tienda seleccionada.
          </p>
        </header>

        <div className="space-y-6">
          {!editedTienda && (
            <div className="bg-stone-50 border border-dashed border-stone-200 rounded-2xl p-12 text-center space-y-4">
              <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto shadow-sm">
                <Store className="w-8 h-8 text-stone-300" />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-semibold text-stone-900">Selecciona una tienda</h3>
                <p className="text-stone-500 max-w-xs mx-auto text-sm">
                  Utiliza los filtros superiores para seleccionar el punto de venta que deseas configurar.
                </p>
              </div>
            </div>
          )}

          {editedTienda && (
            <form onSubmit={handleSave} className="space-y-12">
              {/* Información Básica Bloqueada (Lectura) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-stone-50/50 p-6 rounded-2xl border border-stone-100">
                <div className="space-y-2 opacity-70">
                  <label className="block text-[10px] font-bold text-stone-400 uppercase tracking-widest px-1">
                    Tienda Seleccionada
                  </label>
                  <input
                    type="text"
                    value={editedTienda.TIENDA}
                    readOnly
                    className="w-full bg-white border border-stone-200 rounded-xl px-4 py-3 text-sm cursor-not-allowed font-medium text-stone-700"
                  />
                </div>
                <div className="space-y-2 opacity-70">
                  <label className="block text-[10px] font-bold text-stone-400 uppercase tracking-widest px-1">
                    ID Punto de Venta (PV)
                  </label>
                  <input
                    type="text"
                    value={editedTienda.PV}
                    readOnly
                    className="w-full bg-white border border-stone-200 rounded-xl px-4 py-3 text-sm cursor-not-allowed font-medium text-stone-700"
                  />
                </div>
              </div>

              {/* SECCIÓN 1: Horarios de Operación */}
              <section className="space-y-6">
                <div className="flex items-center gap-3 border-b border-stone-100 pb-3">
                  <div className="w-8 h-8 bg-amber-50 text-amber-600 rounded-lg flex items-center justify-center">
                    <Clock size={18} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-stone-900">
                      Sección 1: Horarios de operación <span className="text-rose-500">*</span>
                    </h3>
                    <p className="text-xs text-stone-400 italic">Ingrese los horarios de apertura y cierre de la tienda en general</p>
                  </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {/* Lunes - Jueves */}
                  <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm space-y-5">
                    <div className="bg-stone-100 -mx-5 -mt-5 px-5 py-3 rounded-t-2xl border-b border-stone-200">
                      <span className="text-xs font-bold text-stone-600 uppercase tracking-wider block">Lunes a jueves</span>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-[10px] font-bold text-stone-400 uppercase">Apertura (H)</label>
                        <input
                          type="time"
                          value={editedTienda.apertura_lj || "08:00"}
                          onChange={(e) => handleInputChange("apertura_lj", e.target.value)}
                          className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="block text-[10px] font-bold text-stone-400 uppercase">Cierre (H)</label>
                        <input
                          type="time"
                          value={editedTienda.clausura_lj || "20:00"}
                          onChange={(e) => handleInputChange("clausura_lj", e.target.value)}
                          className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Viernes y Sábado */}
                  <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm space-y-5">
                    <div className="bg-stone-100 -mx-5 -mt-5 px-5 py-3 rounded-t-2xl border-b border-stone-200">
                      <span className="text-xs font-bold text-stone-600 uppercase tracking-wider block">Viernes y sábado</span>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-[10px] font-bold text-stone-400 uppercase">Apertura (H)</label>
                        <input
                          type="time"
                          value={editedTienda.apertura_vs || "08:00"}
                          onChange={(e) => handleInputChange("apertura_vs", e.target.value)}
                          className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="block text-[10px] font-bold text-stone-400 uppercase">Cierre (H)</label>
                        <input
                          type="time"
                          value={editedTienda.clausura_vs || "21:00"}
                          onChange={(e) => handleInputChange("clausura_vs", e.target.value)}
                          className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Domingo y Festivo */}
                  <div className="p-5 bg-white rounded-2xl border border-stone-200 shadow-sm space-y-5">
                    <div className="bg-stone-100 -mx-5 -mt-5 px-5 py-3 rounded-t-2xl border-b border-stone-200">
                      <span className="text-xs font-bold text-stone-600 uppercase tracking-wider block">Domingo y festivo</span>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-[10px] font-bold text-stone-400 uppercase">Apertura (H)</label>
                        <input
                          type="time"
                          value={editedTienda.apertura_df || "09:00"}
                          onChange={(e) => handleInputChange("apertura_df", e.target.value)}
                          className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="block text-[10px] font-bold text-stone-400 uppercase">Cierre (H)</label>
                        <input
                          type="time"
                          value={editedTienda.clausura_df || "19:00"}
                          onChange={(e) => handleInputChange("clausura_df", e.target.value)}
                          className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-primary/20 outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* SECCIÓN 2: Headcount (Personal Requerido) */}
              <section className="space-y-6">
                <div className="flex items-center gap-3 border-b border-stone-100 pb-3">
                  <div className="w-8 h-8 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center">
                    <Users size={18} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-stone-900">
                      Sección 2: Headcount tienda <span className="text-rose-500">*</span>
                    </h3>
                    <p className="text-xs text-stone-400 italic">Escoja el cargo y la cantidad de personas con ese cargo en la tienda</p>
                  </div>
                </div>

                <div className="overflow-hidden border border-stone-200 rounded-2xl shadow-sm">
                  <table className="w-full text-sm text-left">
                    <thead className="bg-stone-100 text-stone-600 uppercase text-[10px] font-bold">
                      <tr>
                        <th className="px-6 py-4">Cargo</th>
                        <th className="px-6 py-4">Cantidad</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 bg-white">
                      {editedTienda.headcount?.map((hc, idx) => (
                        <tr key={idx} className="hover:bg-stone-50/50">
                          <td className="px-6 py-4 font-medium text-stone-700 capitalize">{hc.cargo}</td>
                          <td className="px-6 py-4">
                            <select
                              value={hc.cantidad}
                              onChange={(e) => handleHeadcountChange(idx, parseInt(e.target.value) || 0)}
                              className="w-32 bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/20 appearance-none cursor-pointer"
                            >
                              {[...Array(16).keys()].map(n => (
                                <option key={n} value={n}>{n}</option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* SECCIÓN 3: Actividades Administrativas y Operativas */}
              <section className="space-y-6">
                <div className="flex items-center gap-3 border-b border-stone-100 pb-3">
                  <div className="w-8 h-8 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center">
                    <FileText size={18} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-stone-900">
                      Sección 3: Actividades administrativas y operativas tienda <span className="text-rose-500">*</span>
                    </h3>
                    <p className="text-xs text-stone-400 italic">Rellene la información de acuerdo con la novedad presentada como Reunión de lideres, y otras novedades.</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="overflow-x-auto border border-stone-200 rounded-2xl shadow-sm">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-stone-100 text-stone-600 uppercase text-[10px] font-bold">
                        <tr>
                          <th className="px-6 py-4">Fecha</th>
                          <th className="px-6 py-4">Hora Inicio</th>
                          <th className="px-6 py-4">Hora Fin</th>
                          <th className="px-6 py-4">Descripción</th>
                          <th className="px-6 py-4">Cargos</th>
                          <th className="px-6 py-4 w-10">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 bg-white">
                        {editedTienda.actividades?.map((act) => (
                          <tr key={act.id} className="hover:bg-stone-50/50">
                            <td className="px-6 py-4 min-w-[150px]">
                              <input
                                type="date"
                                value={act.fecha}
                                onChange={(e) => updateActividad(act.id, "fecha", e.target.value)}
                                className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm"
                              />
                            </td>
                            <td className="px-6 py-4 min-w-[120px]">
                              <input
                                type="time"
                                value={act.horaInicio}
                                onChange={(e) => updateActividad(act.id, "horaInicio", e.target.value)}
                                className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm"
                              />
                            </td>
                            <td className="px-6 py-4 min-w-[120px]">
                              <input
                                type="time"
                                value={act.horaFin}
                                onChange={(e) => updateActividad(act.id, "horaFin", e.target.value)}
                                className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm"
                              />
                            </td>
                            <td className="px-6 py-4 min-w-[250px]">
                              <textarea
                                value={act.descripcion}
                                onChange={(e) => updateActividad(act.id, "descripcion", e.target.value)}
                                placeholder="Ej: Reunión lideres..."
                                rows={2}
                                className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm resize-none focus:ring-2 focus:ring-primary/20 outline-none"
                              />
                            </td>
                            <td className="px-6 py-4 min-w-[200px]">
                              <div className="flex flex-wrap gap-2">
                                {["lider comercial", "asesor integral"].map((cargo) => (
                                  <label key={cargo} className="flex items-center gap-1.5 cursor-pointer group">
                                    <input
                                      type="checkbox"
                                      checked={act.cargos.includes(cargo as any)}
                                      onChange={(e) => {
                                        const newCargos = e.target.checked
                                          ? [...act.cargos, cargo as any]
                                          : act.cargos.filter(c => c !== cargo);
                                        updateActividad(act.id, "cargos", newCargos);
                                      }}
                                      className="w-3.5 h-3.5 rounded border-stone-300 text-primary focus:ring-primary"
                                    />
                                    <span className="text-[10px] uppercase font-bold text-stone-500 group-hover:text-stone-700">{cargo}</span>
                                  </label>
                                ))}
                              </div>
                            </td>
                            <td className="px-6 py-4 text-center">
                              <button
                                type="button"
                                onClick={() => removeActividad(act.id)}
                                className="p-2 text-stone-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                                title="Eliminar actividad"
                              >
                                <Trash2 size={18} />
                              </button>
                            </td>
                          </tr>
                        ))}
                        {(!editedTienda.actividades || editedTienda.actividades.length === 0) && (
                          <tr>
                            <td colSpan={6} className="px-6 py-8 text-center text-stone-400 italic text-xs">
                              No hay actividades registradas. Presione "+ Agregar" para añadir una.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <button
                    type="button"
                    onClick={addActividad}
                    className="w-full py-3 bg-stone-50 border border-dashed border-stone-300 rounded-2xl text-stone-500 font-bold text-xs flex items-center justify-center gap-2 hover:bg-stone-100 hover:border-stone-400 transition-all uppercase tracking-widest"
                  >
                    <Plus size={16} />
                    Agregar Actividad
                  </button>
                </div>
              </section>

              {/* SECCIÓN 4: Días sin Operación */}
              <section className="space-y-6">
                <div className="flex items-center gap-3 border-b border-stone-100 pb-3">
                  <div className="w-8 h-8 bg-rose-50 text-rose-600 rounded-lg flex items-center justify-center">
                    <CalendarOff size={18} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-stone-900">Sección 4: Días sin operación</h3>
                    <p className="text-xs text-stone-400 italic">Registre la información del día o de los días en los cuales la tienda no prestara servicio al publico junto con su justificación</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="overflow-x-auto border border-stone-200 rounded-2xl shadow-sm">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-stone-100 text-stone-600 uppercase text-[10px] font-bold">
                        <tr>
                          <th className="px-6 py-4">Fecha</th>
                          <th className="px-6 py-4">Novedad / Justificación</th>
                          <th className="px-6 py-4 w-10">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100 bg-white">
                        {editedTienda.dias_sin_operacion?.map((dia) => (
                          <tr key={dia.id} className="hover:bg-stone-50/50">
                            <td className="px-6 py-4 min-w-[200px]">
                              <input
                                type="date"
                                value={dia.fecha}
                                onChange={(e) => updateDiaSinOperacion(dia.id, "fecha", e.target.value)}
                                className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm"
                              />
                            </td>
                            <td className="px-6 py-4">
                              <input
                                type="text"
                                value={dia.novedad}
                                onChange={(e) => updateDiaSinOperacion(dia.id, "novedad", e.target.value)}
                                placeholder="Ej: No se abre por carnavales..."
                                className="w-full bg-stone-50 border border-stone-200 rounded-lg px-3 py-2 text-sm"
                              />
                            </td>
                            <td className="px-6 py-4 text-center">
                              <button
                                type="button"
                                onClick={() => removeDiaSinOperacion(dia.id)}
                                className="p-2 text-stone-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                                title="Eliminar novedad"
                              >
                                <Trash2 size={18} />
                              </button>
                            </td>
                          </tr>
                        ))}
                        {(!editedTienda.dias_sin_operacion || editedTienda.dias_sin_operacion.length === 0) && (
                          <tr>
                            <td colSpan={3} className="px-6 py-8 text-center text-stone-400 italic text-xs">
                              No hay días sin operación registrados.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                  <button
                    type="button"
                    onClick={addDiaSinOperacion}
                    className="w-full py-3 bg-stone-50 border border-dashed border-stone-300 rounded-2xl text-stone-500 font-bold text-xs flex items-center justify-center gap-2 hover:bg-stone-100 hover:border-stone-400 transition-all uppercase tracking-widest"
                  >
                    <Plus size={16} />
                    Agregar Novedad
                  </button>
                </div>
              </section>

              {message && (
                <div className={`flex items-center gap-3 p-5 rounded-2xl border ${
                  message.type === "success" ? "bg-emerald-50 border-emerald-100 text-emerald-800" : "bg-rose-50 border-rose-100 text-rose-800"
                }`}>
                  {message.type === "success" ? <CheckCircle2 size={24} className="text-emerald-500" /> : <AlertCircle size={24} className="text-rose-500" />}
                  <div className="space-y-0.5">
                    <p className="font-bold text-sm">{message.type === "success" ? "Éxito" : "Error"}</p>
                    <p className="text-xs opacity-80">{message.text}</p>
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-8 border-t border-stone-100">
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-primary text-white px-10 py-4 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-primary/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center gap-3 disabled:opacity-50 disabled:active:scale-100 disabled:hover:scale-100"
                >
                  {saving ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      Procesando...
                    </>
                  ) : (
                    <>
                      <Save size={18} />
                      Guardar
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Formulario Externo (Microsoft Forms) */}
      <div className="bg-white border border-stone-200 rounded-2xl p-8 shadow-sm overflow-hidden">
        <header className="mb-6">
          <h2 className="text-xl font-bold text-stone-900 flex items-center gap-2">
            <FileText className="text-primary" size={24} />
            Formulario de Registro Externo
          </h2>
          <p className="text-stone-500 text-sm mt-1">
            Por favor, complete la siguiente información requerida por la dirección regional.
          </p>
        </header>
        
        <div className="w-full flex justify-center bg-stone-50 rounded-xl p-4 min-h-[500px]">
          <iframe 
            width="640px" 
            height="480px" 
            src="https://forms.office.com/Pages/ResponsePage.aspx?id=RMvVFJQF7kmEBB6Kmi4ab_XBOphbrVpPpYb4wCpJ3HJUOVM0S0NaRkJNVDk4WUZVVEZaTzk0UVRSWS4u&embed=true" 
            frameBorder="0" 
            marginWidth={0} 
            marginHeight={0} 
            style={{ border: "none", maxWidth: "100%", maxHeight: "100vh" }} 
            allowFullScreen 
          />
        </div>
      </div>
    </div>
  );
}
