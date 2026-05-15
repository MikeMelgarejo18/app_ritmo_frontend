import React, { useState, useMemo, useCallback, useEffect } from "react";
import { HorariosSemana, User, JerarquiaItem } from "../types";
import { Save, User as UserIcon, AlertCircle, GripVertical, X, Plus, RotateCcw, RotateCw, Lock, CheckCircle2, Loader2, Pencil, Download } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { clsx } from "clsx";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragOverlay,
  useDraggable,
  useDroppable,
} from "@dnd-kit/core";
import {
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";

interface ScheduleGridProps {
  horarios: HorariosSemana | null;
  jerarquia: JerarquiaItem[] | null;
  selectedTienda: string;
  selectedSemana: string;
  selectedRegional: string;
  onSave: (data: HorariosSemana) => void;
  onChange: (data: HorariosSemana) => void;
  storeStats: Record<string, {
    originalBlocks: number;
    currentChanges: number;
    isBlocked: boolean;
    lastValidData: any;
  }>;
  setStoreStats: React.Dispatch<React.SetStateAction<Record<string, any>>>;
  user: User | null;
}

const DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const HOURS = Array.from({ length: 17 }, (_, i) => i + 6); // 06:00 to 22:00
const PREDEFINED_ACTIVITIES = [
  "Piso de Ventas",
  "Inventario",
  "Caja",
  "Descanso",
  "Capacitación",
  "Organización",
  "Reunión"
];

interface DraggableBlockProps {
  id: string;
  hour: number;
  activity?: string;
  onRemove: (e: React.MouseEvent) => void;
  onEdit: (e: React.MouseEvent) => void;
}

function DraggableBlock({ id, hour, activity, onRemove, onEdit, disabled }: DraggableBlockProps & { disabled?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: id,
    disabled: disabled
  });

  const style = transform ? {
    transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
  } : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      className={clsx(
        "h-10 rounded-lg bg-primary text-white shadow-sm shadow-primary/20 flex flex-col items-center justify-center text-[10px] font-bold cursor-grab active:cursor-grabbing group/block relative z-20 px-1",
        isDragging && "opacity-0"
      )}
    >
      <GripVertical size={10} className="absolute left-1 opacity-0 group-hover/block:opacity-50 transition-opacity" />
      <span>{hour.toString().padStart(2, '0')}:00</span>
      {activity && (
        <span className="text-[8px] font-medium opacity-80 truncate w-full text-center leading-tight">
          {activity}
        </span>
      )}
      
      <div className="absolute -top-1.5 -right-1.5 flex gap-0.5 opacity-0 group-hover/block:opacity-100 transition-opacity z-30">
        <button
          onMouseDown={(e) => {
            e.stopPropagation();
            if (!disabled) onRemove(e as any);
          }}
          disabled={disabled}
          className={clsx(
            "w-5 h-5 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center shadow-sm hover:bg-rose-200 transition-colors border border-rose-200",
            disabled && "hidden"
          )}
        >
          <X size={10} />
        </button>
      </div>
    </div>
  );
}

interface DroppableCellProps {
  id: string;
  children: React.ReactNode;
  isActive: boolean;
  onAction: () => void;
}

function DroppableCell({ id, children, isActive, onAction }: DroppableCellProps) {
  const { isOver, setNodeRef } = useDroppable({
    id: id,
  });

  return (
    <td
      ref={setNodeRef}
      onMouseDown={(e) => {
        // Only trigger on left click AND if it's NOT active (empty cell)
        if (e.button === 0 && !isActive) {
          onAction();
        }
      }}
      className={clsx(
        "p-1 border-r border-b border-stone-100 last:border-r-0 relative transition-colors group/cell",
        !isActive && "cursor-pointer",
        isOver && !isActive && "bg-secondary/10",
        isOver && isActive && "bg-rose-50"
      )}
    >
      {children}
    </td>
  );
}

/**
 * ScheduleGrid.tsx - El corazón de la gestión de turnos.
 * Utiliza @dnd-kit para permitir el arrastre de bloques horarios entre días.
 * Implementa una lógica de bloqueo si se supera el 15% de cambios permitidos (Business Rule).
 * Gestiona el historial de deshacer/rehacer y la exportación de planificación JSON.
 */
export default function ScheduleGrid({
  horarios,
  jerarquia,
  selectedTienda,
  selectedSemana,
  selectedRegional,
  onSave,
  onChange,
  storeStats,
  setStoreStats,
  user,
}: ScheduleGridProps) {
  // --- Estados Locales ---
  // localData: Copia de trabajo de los horarios para permitir edición fluida antes de persistir.
  const [localData, setLocalData] = useState<any>(null);
  const [localActivities, setLocalActivities] = useState<any>(null);
  // Identifica al asesor seleccionado actualmente para mostrar su cuadrícula
  const [selectedAdvisor, setSelectedAdvisor] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [editingCell, setEditingCell] = useState<{ day: string; hour: number } | null>(null);
  const [customActivity, setCustomActivity] = useState("");
  const [showSuccess, setShowSuccess] = useState(false);
  
  // Encontrar el nombre de la tienda en la jerarquía
  const storeName = useMemo(() => {
    if (!jerarquia || !selectedTienda) return selectedTienda;
    const item = jerarquia.find(j => j.PV === selectedTienda);
    return item ? item["PUNTO DE VENTA"] : selectedTienda;
  }, [jerarquia, selectedTienda]);
  
  // --- Gestión de Historial (Undo/Redo) ---
  const [history, setHistory] = useState<any[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const activeActivity = useMemo(() => {
    if (!activeId || !selectedAdvisor) return null;
    const [day, hour] = activeId.split("-");
    return localActivities?.[selectedAdvisor]?.[day]?.[hour];
  }, [activeId, selectedAdvisor, localActivities]);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  /**
   * getAdvisorStats: Calcula el resumen de horas de un asesor.
   * Divide el total entre horas de Lunes-Sábado y Domingos/Festivos.
   * Si cambia el JSON para incluir cédula y nombre, 'advisorName' contendrá ese string.
   */
  const getAdvisorStats = useCallback((advisorName: string) => {
    if (!localData || !localData[advisorName]) return { totalNormal: 0, totalSunday: 0, total: 0 };
    const advisorData = localData[advisorName];
    let totalNormal = 0;
    let totalSunday = 0;

    DAYS.forEach((day) => {
      const hours = advisorData[day]?.length || 0;
      if (day === "Domingo") {
        totalSunday += hours;
      } else {
        totalNormal += hours;
      }
    });

    return { totalNormal, totalSunday, total: totalNormal + totalSunday };
  }, [localData]);

  const updateParent = useCallback((newData: any, newActivities?: any) => {
    if (!horarios) return;
    const updatedHorarios = { ...horarios };
    const weekObj = updatedHorarios[selectedTienda]?.horario_del_mes?.[selectedSemana];
    
    if (weekObj) {
      weekObj.horario_semanal = newData;
      if (newActivities || localActivities) {
        weekObj.actividades_detalladas = newActivities || localActivities;
      }
    }
    
    onChange(updatedHorarios);
  }, [horarios, selectedTienda, selectedSemana, onChange, localActivities]);

  // Initialize stats and local data
  useEffect(() => {
    if (horarios && selectedTienda && selectedSemana) {
      const weekObj = horarios?.[selectedTienda]?.horario_del_mes?.[selectedSemana];
      const data = weekObj?.horario_semanal;
      const activities = weekObj?.actividades_detalladas;

      if (data) {
        const advisors = Object.keys(data);
        const clonedData = JSON.parse(JSON.stringify(data));
        setLocalData(clonedData);
        
        if (activities) {
          setLocalActivities(JSON.parse(JSON.stringify(activities)));
        } else {
          setLocalActivities(null);
        }
        
        // Initialize history with the original state
        setHistory([{
          data: clonedData,
          activities: activities ? JSON.parse(JSON.stringify(activities)) : null
        }]);
        setHistoryIndex(0);

        if (advisors.length > 0 && !selectedAdvisor) {
          setSelectedAdvisor(advisors[0]);
        }

        // Initialize stats if not present
        if (!storeStats[selectedTienda]) {
          let blockCount = 0;
          Object.values(data).forEach((advisor: any) => {
            Object.values(advisor).forEach((days: any) => {
              blockCount += days.length;
            });
          });

          setStoreStats(prev => ({
            ...prev,
            [selectedTienda]: {
              originalBlocks: blockCount || 1, // Avoid division by zero
              currentChanges: 0,
              isBlocked: false,
              lastValidData: clonedData
            }
          }));
        }
      } else {
        setLocalData(null);
        setSelectedAdvisor(null);
        setHistory([]);
        setHistoryIndex(-1);
      }
    }
  }, [horarios, selectedTienda, selectedSemana]); // Only re-init on store/week change

  const currentStats = storeStats[selectedTienda];
  const changePercentage = currentStats 
    ? Math.round((currentStats.currentChanges / currentStats.originalBlocks) * 100)
    : 0;

  // Lógica de permisos de edición basada en el rol y tienda seleccionada
  const isViewOnly = user?.role === 'jefe_comercial';
  const isLider = user?.role === 'lider';
  const allowedTiendas = user?.tienda_id ? user.tienda_id.split(',') : [];
  const canEdit = !isViewOnly && (!isLider || allowedTiendas.includes(selectedTienda));

  /**
   * handleAction: Punto de entrada para cualquier cambio en la cuadrícula.
   * Valida permisos, límites de cambios por tienda y actualiza el historial.
   */
  const handleAction = useCallback((newData: any, newActivities?: any, isUndoRedo = false) => {
    if (!canEdit) return;
    if (currentStats?.isBlocked && !isUndoRedo) return;

    setLocalData(newData);
    if (newActivities) setLocalActivities(newActivities);
    updateParent(newData, newActivities);

    // Registro en el historial para capacidad de Deshacer/Rehacer
    if (!isUndoRedo) {
      const newHistory = history.slice(0, historyIndex + 1);
      newHistory.push({
        data: JSON.parse(JSON.stringify(newData)),
        activities: newActivities ? JSON.parse(JSON.stringify(newActivities)) : (localActivities ? JSON.parse(JSON.stringify(localActivities)) : null)
      });
      setHistory(newHistory);
      setHistoryIndex(newHistory.length - 1);

      // --- Lógica de Control de Cambios (Máximo 15%) ---
      const newChanges = currentStats.currentChanges + 1;
      const newPercentage = (newChanges / currentStats.originalBlocks) * 100;

      if (newPercentage >= 15) {
        // Bloqueo instantáneo y restauración si se excede la política
        setStoreStats(prev => ({
          ...prev,
          [selectedTienda]: {
            ...prev[selectedTienda],
            currentChanges: newChanges,
            isBlocked: true,
          }
        }));
        
        // Restaurar al último estado seguro conservado en la historia
        const lastValid = history[historyIndex];
        if (lastValid) {
          setLocalData(lastValid.data);
          setLocalActivities(lastValid.activities);
          updateParent(lastValid.data, lastValid.activities);
        }
        
        alert(`Tienda ${selectedTienda} bloqueada: Se ha alcanzado el 15% de cambios permitidos. El horario ha sido restaurado a la última versión válida.`);
      } else {
        // Actualización normal de estadísticas
        setStoreStats(prev => ({
          ...prev,
          [selectedTienda]: {
            ...prev[selectedTienda],
            currentChanges: newChanges
          }
        }));
      }
    }
  }, [history, historyIndex, currentStats, selectedTienda, setStoreStats, updateParent, localActivities, canEdit, localData]);

  const undo = () => {
    if (historyIndex > 0) {
      const prevIndex = historyIndex - 1;
      const prevState = history[prevIndex];
      setHistoryIndex(prevIndex);
      setLocalData(prevState.data);
      setLocalActivities(prevState.activities);
      updateParent(prevState.data, prevState.activities);
      
      // Reduce changes and potentially unblock
      setStoreStats(prev => {
        const stats = prev[selectedTienda];
        const newChanges = Math.max(0, stats.currentChanges - 1);
        const newPercentage = (newChanges / stats.originalBlocks) * 100;
        return {
          ...prev,
          [selectedTienda]: {
            ...stats,
            currentChanges: newChanges,
            isBlocked: newPercentage >= 15
          }
        };
      });
    }
  };

  const redo = () => {
    if (historyIndex < history.length - 1 && !currentStats?.isBlocked) {
      const nextIndex = historyIndex + 1;
      const nextState = history[nextIndex];
      setHistoryIndex(nextIndex);
      setLocalData(nextState.data);
      setLocalActivities(nextState.activities);
      updateParent(nextState.data, nextState.activities);
      
      // Increase changes
      setStoreStats(prev => ({
        ...prev,
        [selectedTienda]: {
          ...prev[selectedTienda],
          currentChanges: prev[selectedTienda].currentChanges + 1
        }
      }));
    }
  };

  const toggleHour = (day: string, hour: number) => {
    if (!selectedAdvisor || !localData) return;

    const advisorData = localData[selectedAdvisor];
    const dayHours = advisorData[day] || [];
    
    const newDayHours = dayHours.includes(hour)
      ? dayHours.filter((h: number) => h !== hour)
      : [...dayHours, hour].sort((a: number, b: number) => a - b);
      
    const newAdvisorData = {
      ...advisorData,
      [day]: newDayHours
    };
    
    const newData = {
      ...localData,
      [selectedAdvisor]: newAdvisorData
    };

    handleAction(newData);
  };

  const handleDragStart = (event: any) => {
    setActiveId(event.active.id);
  };

  const handleDragEnd = (event: any) => {
    const { active, over } = event;
    setActiveId(null);

    if (!over || !selectedAdvisor || !localData) return;

    const activeId = active.id as string; // format: "day-hour"
    const overId = over.id as string;   // format: "day-hour"

    const [activeDay, activeHourStr] = activeId.split("-");
    const activeHour = parseInt(activeHourStr);

    const [overDay, overHourStr] = overId.split("-");
    const overHour = parseInt(overHourStr);

    if (activeDay === overDay && activeHour === overHour) return;

    const advisorData = { ...localData[selectedAdvisor] };
    
    // Remove from old day
    advisorData[activeDay] = (advisorData[activeDay] || []).filter((h: number) => h !== activeHour);
    
    // Add to new day (if not already there)
    const targetDayHours = [...(advisorData[overDay] || [])];
    if (!targetDayHours.includes(overHour)) {
      advisorData[overDay] = [...targetDayHours, overHour].sort((a, b) => a - b);
    }

    const newData = {
      ...localData,
      [selectedAdvisor]: advisorData
    };

    // Also move activity if it exists
    let newActivities = localActivities ? { ...localActivities } : {};
    if (newActivities[selectedAdvisor]?.[activeDay]?.[activeHour]) {
      const activity = newActivities[selectedAdvisor][activeDay][activeHour];
      
      // Remove from old
      delete newActivities[selectedAdvisor][activeDay][activeHour];
      
      // Add to new
      if (!newActivities[selectedAdvisor]) newActivities[selectedAdvisor] = {};
      if (!newActivities[selectedAdvisor][overDay]) newActivities[selectedAdvisor][overDay] = {};
      newActivities[selectedAdvisor][overDay][overHour] = activity;
    }

    handleAction(newData, newActivities);
  };

  const updateActivity = (activity: string) => {
    if (!editingCell || !selectedAdvisor) return;
    const { day, hour } = editingCell;
    
    const newActivities = localActivities ? JSON.parse(JSON.stringify(localActivities)) : {};
    if (!newActivities[selectedAdvisor]) newActivities[selectedAdvisor] = {};
    if (!newActivities[selectedAdvisor][day]) newActivities[selectedAdvisor][day] = {};
    
    newActivities[selectedAdvisor][day][hour.toString()] = activity;
    
    handleAction(localData, newActivities);
    setEditingCell(null);
    setCustomActivity("");
  };

  // 1. Identificar el mes de referencia de forma centralizada
  const dateInfo = useMemo(() => {
    if (!horarios) return null;
    
    const refMonth = (horarios as any)?._metadata?.mesReferencia || 2;
    const refYear = (horarios as any)?._metadata?.añoReferencia || 2026;

    // Identificar el primer lunes del mes de referencia
    const firstMonday = new Date(refYear, refMonth - 1, 1);
    while (firstMonday.getDay() !== 1) {
      firstMonday.setDate(firstMonday.getDate() + 1);
    }

    const weekNumber = parseInt(selectedSemana.split(' ')[1]) || 1;
    const weekIdx = weekNumber - 1;
    
    const weekStart = new Date(firstMonday);
    weekStart.setDate(firstMonday.getDate() + (weekIdx * 7));

    const weekDates: Record<string, Date> = {};
    DAYS.forEach((day, idx) => {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + idx);
      weekDates[day] = d;
    });

    return {
      refMonth,
      refYear,
      firstMonday,
      weekStart,
      weekDates
    };
  }, [horarios, selectedSemana]);

  const getPlanificacionJSON = () => {
    if (!horarios || !selectedTienda || !dateInfo) return null;
    
    const storeData = horarios?.[selectedTienda];
    if (!storeData || !storeData.horario_del_mes) return null;

    const { refMonth, refYear, firstMonday } = dateInfo;

    const usuarios_a_planificar: any[] = [];
    const weeksOrder = ["Semana 1", "Semana 2", "Semana 3", "Semana 4"];
    const dayNames = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

    // 4. Transformar los datos
    weeksOrder.forEach((semanaKey, weekIdx) => {
      const semanaData = storeData.horario_del_mes[semanaKey];
      let currentSemanaHorario = semanaData?.horario_semanal;
      
      if (semanaKey === selectedSemana) {
        currentSemanaHorario = localData;
      }

      if (!currentSemanaHorario) return;

      Object.entries(currentSemanaHorario).forEach(([advisor, days]: [string, any]) => {
        dayNames.forEach((dia, dayIdx) => {
          const hours = days[dia];
          if (hours && hours.length > 0) {
            const minHour = Math.min(...hours);
            const maxHour = Math.max(...hours);

            const currentDate = new Date(firstMonday);
            currentDate.setDate(firstMonday.getDate() + (weekIdx * 7) + dayIdx);

            const year = currentDate.getFullYear();
            const month = (currentDate.getMonth() + 1).toString().padStart(2, '0');
            const dayNum = currentDate.getDate().toString().padStart(2, '0');
            const dateStr = `${year}${month}${dayNum}00000`;

            usuarios_a_planificar.push({
              "User": advisor,
              "StartTime": `${minHour.toString().padStart(2, '0')}:00`,
              "ExitTime": `${maxHour.toString().padStart(2, '0')}:00`,
              "Date": dateStr
            });
          }
        });
      });
    });

    return {
      data: { usuarios_a_planificar },
      fileName: `planificacion_${selectedRegional.replace(/\s+/g, '_')}_${selectedTienda.replace(/\s+/g, '_')}_${refYear}_${refMonth}.json`
    };
  };

  const handleFinalSave = async () => {
    if (!horarios || !localData || !canEdit) return;
    
    // Generar el JSON de planificación para descarga
    const planificacion = getPlanificacionJSON();
    if (planificacion) {
      const dataStr = JSON.stringify(planificacion.data, null, 2);
      const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
      
      const linkElement = document.createElement('a');
      linkElement.setAttribute('href', dataUri);
      linkElement.setAttribute('download', planificacion.fileName);
      linkElement.click();
    }
    
    // Save to server
    const updatedHorarios = { ...horarios };
    if (!updatedHorarios[selectedTienda]) updatedHorarios[selectedTienda] = { horario_del_mes: {} };
    if (!updatedHorarios[selectedTienda].horario_del_mes[selectedSemana]) {
      updatedHorarios[selectedTienda].horario_del_mes[selectedSemana] = { horario_semanal: {} };
    }
    
    updatedHorarios[selectedTienda].horario_del_mes[selectedSemana].horario_semanal = localData;
    onSave(updatedHorarios);
    
    setShowSuccess(true);
    setTimeout(() => setShowSuccess(false), 3000);
  };

  const weekObj = horarios?.[selectedTienda]?.horario_del_mes?.[selectedSemana];
  
  // Memoize the date range display text
  const dateRangeText = useMemo(() => {
    if (!dateInfo) return null;
    
    const { weekDates } = dateInfo;
    const startDate = weekDates["Lunes"];
    const endDate = weekDates["Domingo"];
    
    const formatOptions: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' };
    const startStr = startDate.toLocaleDateString('es-ES', formatOptions);
    const endStr = endDate.toLocaleDateString('es-ES', formatOptions);
    
    return `${startStr} - ${endStr}`;
  }, [dateInfo]);

  if (!selectedTienda || !selectedSemana || !localData) {
    return (
      <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center space-y-4 shadow-sm">
        <div className="w-16 h-16 bg-stone-50 rounded-full flex items-center justify-center mx-auto">
          <Save className="w-8 h-8 text-stone-300" />
        </div>
        <div className="space-y-1">
          <h3 className="text-lg font-semibold text-stone-900">No hay datos para esta selección</h3>
          <p className="text-stone-500 max-w-xs mx-auto">
            Asegúrate de seleccionar una tienda y semana válidas.
          </p>
        </div>
      </div>
    );
  }

  const advisors = Object.keys(localData);

  return (
    <div className="space-y-6">
      <AnimatePresence>
        {showSuccess && (
          <motion.div
            initial={{ opacity: 0, y: -20, x: "-50%" }}
            animate={{ opacity: 1, y: 0, x: "-50%" }}
            exit={{ opacity: 0, y: -20, x: "-50%" }}
            className="fixed top-8 left-1/2 z-[200] bg-green-600 text-white px-6 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-green-500/20"
          >
            <CheckCircle2 size={20} />
            <span className="font-bold">Cambios guardados correctamente</span>
          </motion.div>
        )}
      </AnimatePresence>

      {currentStats?.isBlocked && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center gap-4 text-rose-800 animate-in fade-in slide-in-from-top-4 duration-500">
          <div className="w-10 h-10 bg-rose-100 rounded-full flex items-center justify-center shrink-0">
            <Lock size={20} className="text-rose-600" />
          </div>
          <div className="flex-1">
            <p className="font-bold text-sm">Edición Bloqueada</p>
            <p className="text-xs opacity-80">Se ha alcanzado el límite de cambios (15%) para la tienda {selectedTienda}. El horario ha sido restaurado a la última versión segura.</p>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-stone-900 flex items-center gap-2">
            Malla Horaria: <span className="text-primary font-bold">{storeName}</span>
            <div className="flex items-center gap-1.5">
              <span className="text-stone-400 text-sm font-normal">({selectedSemana})</span>
              {dateRangeText && (
                <span className="bg-stone-100 text-stone-500 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                  {dateRangeText}
                </span>
              )}
            </div>
          </h2>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <div className="w-32 h-2 bg-stone-100 rounded-full overflow-hidden">
                <div 
                  className={clsx(
                    "h-full transition-all duration-500",
                    changePercentage > 60 ? "bg-rose-500" : changePercentage > 30 ? "bg-secondary" : "bg-primary"
                  )}
                  style={{ width: `${Math.min(100, changePercentage)}%` }}
                />
              </div>
              <span className={clsx(
                "text-[10px] font-bold uppercase tracking-wider",
                changePercentage > 60 ? "text-rose-600" : "text-stone-400"
              )}>
                Cambios: {changePercentage}%
              </span>
            </div>
            
            <div className="flex items-center gap-1 border-l border-stone-200 pl-4">
              <button
                onClick={undo}
                disabled={historyIndex <= 0}
                className="p-1.5 text-stone-400 hover:text-stone-600 disabled:opacity-30 transition-colors"
                title="Deshacer"
              >
                <RotateCcw size={18} />
              </button>
              <button
                onClick={redo}
                disabled={historyIndex >= history.length - 1 || currentStats?.isBlocked}
                className="p-1.5 text-stone-400 hover:text-stone-600 disabled:opacity-30 transition-colors"
                title="Rehacer"
              >
                <RotateCw size={18} />
              </button>
            </div>
          </div>
        </div>
        <button
          onClick={handleFinalSave}
          disabled={!canEdit || currentStats?.isBlocked || isUploading}
          className="bg-primary hover:bg-primary/90 disabled:bg-stone-300 text-white px-6 py-2.5 rounded-xl font-medium transition-all flex items-center gap-2 shadow-sm shadow-primary/20"
        >
          {isUploading ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
          {isUploading ? "Subiendo..." : "Guardar Cambios"}
        </button>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 h-[calc(100vh-300px)]">
        {/* Left Panel: Advisor List */}
        <div className="w-full lg:w-72 flex flex-col gap-4 overflow-y-auto pr-2">
          <h3 className="text-xs font-bold text-stone-400 uppercase tracking-widest px-2">Asesores</h3>
          {advisors.map((advisorName) => {
            const stats = getAdvisorStats(advisorName);
            const isSelected = selectedAdvisor === advisorName;
            const isOverLimit = stats.total > 43;

            return (
              <button
                key={advisorName}
                onClick={() => setSelectedAdvisor(advisorName)}
                className={clsx(
                  "text-left p-4 rounded-2xl border transition-all relative group",
                  isSelected 
                    ? "bg-white border-primary shadow-md shadow-primary/10 ring-2 ring-primary/10" 
                    : "bg-white border-stone-200 hover:border-stone-300 shadow-sm"
                )}
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className={clsx(
                    "w-10 h-10 rounded-xl flex items-center justify-center transition-colors",
                    isSelected ? "bg-primary text-white" : "bg-stone-100 text-stone-400"
                  )}>
                    <UserIcon size={20} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className={clsx("font-bold truncate", isSelected ? "text-stone-900" : "text-stone-700")}>
                      {advisorName}
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-[10px] font-bold text-stone-400 uppercase tracking-wider">
                    <span>L-S: {stats.totalNormal}h</span>
                    <span>D/F: {stats.totalSunday}h</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-stone-500">Total</span>
                    <div className="flex items-center gap-1.5">
                      <span className={clsx("text-sm font-bold", isOverLimit ? "text-rose-500" : "text-primary")}>
                        {stats.total}h
                      </span>
                      {isOverLimit && <AlertCircle size={14} className="text-rose-500" />}
                    </div>
                  </div>
                </div>

                {isSelected && (
                  <div className="absolute -right-1 top-1/2 -translate-y-1/2 w-1.5 h-8 bg-primary rounded-l-full" />
                )}
              </button>
            );
          })}
        </div>

        {/* Right Panel: Schedule Grid */}
        <div className="flex-1 bg-white border border-stone-200 rounded-2xl shadow-sm overflow-hidden flex flex-col">
          <div className="p-4 border-b border-stone-100 bg-stone-50/50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-stone-900">{selectedAdvisor}</span>
              <span className="text-xs text-stone-400">— Arrastra bloques para reorganizar</span>
            </div>
          </div>

          <div className="flex-1 overflow-auto">
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              disabled={!canEdit || currentStats?.isBlocked}
            >
              <table className="w-full border-collapse table-fixed min-w-[800px]">
                <thead>
                  <tr className="sticky top-0 z-10 bg-white border-b border-stone-100">
                    <th className="w-20 p-3 text-left text-[10px] font-bold text-stone-400 uppercase tracking-widest border-r border-stone-100">Hora</th>
                    {DAYS.map((day) => {
                      const dayHours = localData[selectedAdvisor!]?.[day]?.length || 0;
                      const actualDate = dateInfo?.weekDates[day];
                      
                      return (
                        <th key={day} className="p-3 text-center border-r border-stone-100 last:border-r-0">
                          <div className="flex flex-col items-center">
                            <span className="text-[10px] font-bold text-stone-500 uppercase tracking-widest">{day}</span>
                            {actualDate && (
                              <span className="text-xs font-bold text-primary tabular-nums">
                                {actualDate.getDate().toString().padStart(2, '0')}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] font-medium text-stone-400 mt-0.5">{dayHours}h</div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {HOURS.map((hour) => (
                    <tr key={hour} className="group/row hover:bg-stone-50/30 transition-colors">
                      <td className="p-3 text-right border-r border-b border-stone-100 bg-stone-50/30">
                        <span className="text-xs font-medium text-stone-400">{hour.toString().padStart(2, '0')}:00</span>
                      </td>
                      {DAYS.map((day) => {
                        const isActive = localData[selectedAdvisor!]?.[day]?.includes(hour);
                        const id = `${day}-${hour}`;
                        const activity = localActivities?.[selectedAdvisor!]?.[day]?.[hour.toString()];
                        
                        return (
                          <React.Fragment key={day}>
                            <DroppableCell 
                              id={id} 
                              isActive={isActive}
                              onAction={() => canEdit && toggleHour(day, hour)}
                            >
                              {isActive ? (
                                <DraggableBlock 
                                  id={id} 
                                  hour={hour} 
                                  activity={activity}
                                  onRemove={() => canEdit && toggleHour(day, hour)}
                                  onEdit={() => {}}
                                  disabled={!canEdit || currentStats?.isBlocked}
                                />
                              ) : (
                                <div className="h-10 rounded-lg bg-transparent group-hover/row:bg-stone-100/50 pointer-events-none flex items-center justify-center">
                                  {canEdit && !currentStats?.isBlocked && (
                                    <Plus size={14} className="text-secondary opacity-0 group-hover/cell:opacity-100 transition-opacity" />
                                  )}
                                </div>
                              )}
                            </DroppableCell>
                          </React.Fragment>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <DragOverlay>
                {activeId ? (
                  <div className="h-10 w-24 rounded-lg bg-primary text-white shadow-lg flex flex-col items-center justify-center text-[10px] font-bold opacity-90 px-1">
                    <span>{activeId.split("-")[1].padStart(2, '0')}:00</span>
                    {activeActivity && (
                      <span className="text-[8px] font-medium opacity-80 truncate w-full text-center">
                        {activeActivity}
                      </span>
                    )}
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>
          </div>
        </div>
      </div>

      {/* Modal de Edición de Actividad */}
      {editingCell && (
        <div 
          className="fixed inset-0 bg-stone-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
          onClick={() => setEditingCell(null)}
        >
          <div 
            className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 border-b border-stone-100 flex items-center justify-between bg-stone-50/50">
              <div className="space-y-1">
                <h3 className="font-bold text-stone-900">Actividad Detallada</h3>
                <p className="text-[10px] text-stone-400 uppercase tracking-widest font-bold">
                  {editingCell.day} — {editingCell.hour.toString().padStart(2, '0')}:00
                </p>
              </div>
              <button 
                onClick={() => setEditingCell(null)}
                className="w-10 h-10 rounded-full flex items-center justify-center text-stone-400 hover:bg-stone-100 transition-colors"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                {PREDEFINED_ACTIVITIES.map((act) => (
                  <button
                    key={act}
                    onClick={() => updateActivity(act)}
                    className="p-3 text-xs font-bold rounded-2xl border border-stone-200 text-stone-600 hover:border-primary hover:text-primary hover:bg-primary/5 transition-all"
                  >
                    {act}
                  </button>
                ))}
              </div>
              
              <div className="pt-4 border-t border-stone-100 space-y-3">
                <label className="text-[10px] font-bold text-stone-400 uppercase tracking-widest px-1">Otra Actividad</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customActivity}
                    onChange={(e) => setCustomActivity(e.target.value)}
                    placeholder="Ej: Auditoría"
                    className="flex-1 bg-stone-50 border border-stone-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                  />
                  <button
                    onClick={() => customActivity && updateActivity(customActivity)}
                    disabled={!customActivity}
                    className="bg-primary text-white p-3 rounded-xl disabled:opacity-50"
                  >
                    <Plus size={20} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
