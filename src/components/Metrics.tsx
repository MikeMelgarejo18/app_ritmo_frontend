import { useMemo } from "react";
import { HorariosSemana, JerarquiaItem } from "../types";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, ReferenceLine } from "recharts";
import { AlertCircle, CheckCircle2 } from "lucide-react";

interface MetricsProps {
  horarios: HorariosSemana | null;
  jerarquia: JerarquiaItem[] | null;
  selectedTienda: string;
  selectedSemana: string;
}

const COLORS = ["#F23847", "#F2B807", "#000000", "#3b82f6", "#8b5cf6"];
const DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

export default function Metrics({ horarios, jerarquia, selectedTienda, selectedSemana }: MetricsProps) {
  // Encontrar el nombre de la tienda
  const storeName = useMemo(() => {
    if (!jerarquia || !selectedTienda) return selectedTienda;
    const item = jerarquia.find(j => j.PV === selectedTienda);
    return item ? item["PUNTO DE VENTA"] : selectedTienda;
  }, [jerarquia, selectedTienda]);

  // Cálculo de estadísticas de advisors (Asesores)
  const stats = useMemo(() => {
    if (!horarios || !selectedTienda || !selectedSemana) return null;

    const tiendaData = horarios[selectedTienda]?.horario_del_mes?.[selectedSemana]?.horario_semanal;
    if (!tiendaData) return null;

    // Procesa cada asesor para calcular horas totales y días de descanso
    const advisorStats = Object.entries(tiendaData).map(([name, days]: [string, any]) => {
      let total = 0;
      const dailyData = DAYS.map((day) => {
        const hours = days[day]?.length || 0;
        total += hours;
        return { day, hours, isRest: hours === 0 };
      });
      
      const restDays = dailyData.filter(d => d.isRest);
      
      // Validación de reglas de descanso (no consecutivos, reglas de Jueves-Viernes)
      const weekNum = parseInt(selectedSemana.replace("Semana ", ""));
      const prevWeekKey = `Semana ${weekNum - 1}`;
      const prevWeekData = horarios[selectedTienda]?.horario_del_mes?.[prevWeekKey]?.horario_semanal?.[name];
      
      let prevRestDay = "";
      if (prevWeekData) {
        prevRestDay = DAYS.find(d => (prevWeekData[d]?.length || 0) === 0) || "";
      }

      return { name, total, dailyData, restDays, prevRestDay };
    });

    // Distribución diaria para los gráficos de barras
    const dailyDistribution = DAYS.map((day) => {
      const data: any = { day };
      advisorStats.forEach((advisor) => {
        const dayData = advisor.dailyData.find((d) => d.day === day);
        data[advisor.name] = dayData ? dayData.hours : 0;
      });
      return data;
    });

    // Validación de cobertura de almuerzos (mínimo 2 personas en franjas pico)
    const lunchValidation = DAYS.map((day) => {
      const at12 = Object.values(tiendaData).filter((days: any) => days[day]?.includes("12:00")).length;
      const at13 = Object.values(tiendaData).filter((days: any) => days[day]?.includes("13:00")).length;
      const isValid = at12 >= 2 && at13 >= 2;
      return { day, at12, at13, isValid };
    });

    return { advisorStats, dailyDistribution, lunchValidation };
  }, [horarios, selectedTienda, selectedSemana]);

  // Cálculo de costos proyectados (Tarifas Normales vs Dominicales/Festivos)
  const weeklyCosts = useMemo(() => {
    if (!horarios || !selectedTienda || !selectedSemana) return null;

    const tiendaData = horarios[selectedTienda]?.horario_del_mes?.[selectedSemana]?.horario_semanal;
    if (!tiendaData) return null;

    const RATE_NORMAL = 7959; // Tarifa hora normal
    const RATE_HOLIDAY = 13928; // Tarifa hora dominical/festiva
    
    const results = Object.entries(tiendaData).map(([name, days]: [string, any]) => {
      let normalHours = 0;
      let holidayHours = 0;

      DAYS.forEach((day) => {
        const hours = days[day]?.length || 0;
        if (day === "Domingo") {
          holidayHours += hours;
        } else {
          normalHours += hours;
        }
      });

      const totalCost = (normalHours * RATE_NORMAL) + (holidayHours * RATE_HOLIDAY);
      
      return {
        name,
        normalHours,
        holidayHours,
        totalCost
      };
    });

    const grandTotal = results.reduce((acc, curr) => acc + curr.totalCost, 0);

    return { results, grandTotal };
  }, [horarios, selectedTienda, selectedSemana]);

  if (!stats || !weeklyCosts) {
    return (
      <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center text-stone-500 shadow-sm">
        Selecciona una tienda y semana con datos para ver las métricas.
      </div>
    );
  }

  const restDayValidations = useMemo(() => {
    const validations = stats.advisorStats.map((advisor) => {
      const issues = [];
      const currentRestDay = advisor.restDays.length === 1 ? advisor.restDays[0].day : null;
      
      // 1. Exactly one rest day
      if (advisor.restDays.length !== 1) {
        issues.push(`Debe tener 1 descanso (tiene ${advisor.restDays.length})`);
      }

      // 2. No consecutive Sundays
      if (currentRestDay === "Domingo" && advisor.prevRestDay === "Domingo") {
        issues.push("Descanso dominical consecutivo prohibido");
      }

      // 3. Thursday to Friday sequence
      if (currentRestDay === "Viernes" && advisor.prevRestDay === "Jueves") {
        issues.push("Secuencia Jueves -> Viernes prohibida");
      }

      return {
        name: advisor.name,
        restDay: currentRestDay || "Múltiples/Ninguno",
        isValid: issues.length === 0,
        issues
      };
    });

    return {
      list: validations
    };
  }, [stats]);

  const storeSummary = useMemo(() => {
    if (!stats || !restDayValidations) return null;

    const totalAdvisors = stats.advisorStats.length;
    const restComplianceCount = restDayValidations.list.filter(v => v.isValid).length;
    const costComplianceCount = stats.advisorStats.filter(a => a.total <= 44).length;
    const lunchComplianceCount = stats.lunchValidation.filter(v => v.isValid).length;
    
    // Weighted compliance rate: 40% rest, 30% cost (hours), 30% lunch
    const restRate = totalAdvisors > 0 ? (restComplianceCount / totalAdvisors) : 0;
    const costRate = totalAdvisors > 0 ? (costComplianceCount / totalAdvisors) : 0;
    const lunchRate = stats.lunchValidation.length > 0 ? (lunchComplianceCount / stats.lunchValidation.length) : 0;
    const overallComplianceRate = Math.round((restRate * 0.4 + costRate * 0.3 + lunchRate * 0.3) * 100);

    return {
      totalAdvisors,
      restComplianceCount,
      costComplianceCount,
      lunchComplianceCount,
      overallComplianceRate
    };
  }, [stats, restDayValidations]);

  const alerts = stats.advisorStats.flatMap((advisor) => {
    const issues = [];
    
    // 1. Total hours check
    if (advisor.total > 43) {
      issues.push({
        type: "error",
        message: `${advisor.name} excede las 43h semanales (${advisor.total}h)`,
      });
    }

    // 2. Daily hours check
    advisor.dailyData.forEach((d) => {
      if (d.hours > 8) {
        issues.push({
          type: "warning",
          message: `${advisor.name} trabaja más de 8h el ${d.day} (${d.hours}h)`,
        });
      }
    });

    return issues;
  });

  return (
    <div className="space-y-8">
      {/* Header with Store Name */}
      <div className="flex items-center justify-between bg-white border border-stone-200 rounded-2xl p-6 shadow-sm">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-stone-900 flex items-center gap-2">
            Métricas de Malla: <span className="text-primary font-bold">{storeName}</span>
            <span className="text-stone-400 text-sm font-normal">({selectedSemana})</span>
          </h2>
          <p className="text-xs text-stone-500">Visualización de indicadores de cumplimiento y costos.</p>
        </div>
      </div>

      {/* General Store Summary Section */}
      {storeSummary && (
        <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-6">
              <div className="relative w-20 h-20 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90">
                  <circle
                    cx="40"
                    cy="40"
                    r="36"
                    stroke="currentColor"
                    strokeWidth="8"
                    fill="transparent"
                    className="text-stone-100"
                  />
                  <circle
                    cx="40"
                    cy="40"
                    r="36"
                    stroke="currentColor"
                    strokeWidth="8"
                    fill="transparent"
                    strokeDasharray={226.2}
                    strokeDashoffset={226.2 - (226.2 * storeSummary.overallComplianceRate) / 100}
                    className={`${storeSummary.overallComplianceRate === 100 ? 'text-emerald-500' : storeSummary.overallComplianceRate > 70 ? 'text-primary' : 'text-rose-500'} transition-all duration-1000`}
                  />
                </svg>
                <span className="absolute text-lg font-black text-stone-900">{storeSummary.overallComplianceRate}%</span>
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider">Cumplimiento General Tienda</h3>
                <p className="text-[10px] text-stone-400 font-medium uppercase tracking-tight">Resumen de métricas operativas y legales</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 flex-1 max-w-3xl">
              <div className="space-y-1">
                <span className="text-[10px] text-stone-400 uppercase font-bold block">Total Asesores</span>
                <span className="text-2xl font-black text-stone-900 tracking-tighter">{storeSummary.totalAdvisors}</span>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] text-stone-400 uppercase font-bold block">Descansos</span>
                <div className="flex items-center gap-2">
                  <span className={`text-2xl font-black tracking-tighter ${storeSummary.restComplianceCount === storeSummary.totalAdvisors ? 'text-emerald-600' : 'text-stone-900'}`}>
                    {storeSummary.restComplianceCount}
                  </span>
                  <div className="flex-1 h-1.5 bg-stone-100 rounded-full overflow-hidden min-w-[40px]">
                    <div 
                      className="h-full bg-emerald-500 transition-all duration-1000" 
                      style={{ width: `${(storeSummary.restComplianceCount / storeSummary.totalAdvisors) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] text-stone-400 uppercase font-bold block">Horas (≤44)</span>
                <div className="flex items-center gap-2">
                  <span className={`text-2xl font-black tracking-tighter ${storeSummary.costComplianceCount === storeSummary.totalAdvisors ? 'text-emerald-600' : 'text-stone-900'}`}>
                    {storeSummary.costComplianceCount}
                  </span>
                  <div className="flex-1 h-1.5 bg-stone-100 rounded-full overflow-hidden min-w-[40px]">
                    <div 
                      className="h-full bg-primary transition-all duration-1000" 
                      style={{ width: `${(storeSummary.costComplianceCount / storeSummary.totalAdvisors) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] text-stone-400 uppercase font-bold block">Almuerzos</span>
                <div className="flex items-center gap-2">
                  <span className={`text-2xl font-black tracking-tighter ${storeSummary.lunchComplianceCount === 7 ? 'text-emerald-600' : 'text-stone-900'}`}>
                    {storeSummary.lunchComplianceCount}/7
                  </span>
                  <div className="flex-1 h-1.5 bg-stone-100 rounded-full overflow-hidden min-w-[40px]">
                    <div 
                      className="h-full bg-amber-500 transition-all duration-1000" 
                      style={{ width: `${(storeSummary.lunchComplianceCount / 7) * 100}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lunch Coverage Validation Section */}
      <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider">Validación Hora de Almuerzo (12pm - 2pm)</h3>
            <p className="text-[10px] text-stone-400 font-medium uppercase tracking-tight">Mínimo 2 asesores simultáneos para permitir relevos</p>
          </div>
          <div className="flex gap-4 text-[10px] font-bold uppercase tracking-widest">
            <span className="flex items-center gap-1 text-emerald-600">
              <div className="w-2 h-2 rounded-full bg-emerald-500" /> Cobertura OK
            </span>
            <span className="flex items-center gap-1 text-rose-600">
              <div className="w-2 h-2 rounded-full bg-rose-500" /> Insuficiente
            </span>
          </div>
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-4">
          {stats.lunchValidation.map((val) => (
            <div 
              key={val.day}
              className={`p-4 rounded-xl border transition-all ${
                val.isValid 
                  ? "bg-emerald-50/30 border-emerald-100" 
                  : "bg-rose-50/30 border-rose-100"
              }`}
            >
              <div className="flex justify-between items-start mb-3">
                <span className="text-xs font-bold text-stone-900">{val.day}</span>
                {val.isValid ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-500" />
                )}
              </div>
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-[9px] text-stone-400 uppercase font-medium">12:00 - 13:00:</span>
                  <span className={`text-[10px] font-bold ${val.at12 >= 2 ? "text-emerald-700" : "text-rose-700"}`}>
                    {val.at12} pers.
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[9px] text-stone-400 uppercase font-medium">13:00 - 14:00:</span>
                  <span className={`text-[10px] font-bold ${val.at13 >= 2 ? "text-emerald-700" : "text-rose-700"}`}>
                    {val.at13} pers.
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Rest Day Validation Section */}
      <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider">Detalle Validación de Descansos</h3>
          <div className="flex gap-4 text-[10px] font-bold uppercase tracking-widest">
            <span className="flex items-center gap-1 text-emerald-600">
              <div className="w-2 h-2 rounded-full bg-emerald-500" /> Cumple
            </span>
            <span className="flex items-center gap-1 text-rose-600">
              <div className="w-2 h-2 rounded-full bg-rose-500" /> Incumple
            </span>
          </div>
        </div>
        
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {restDayValidations.list.map((val) => (
            <div 
              key={val.name}
              className={`p-4 rounded-xl border transition-all ${
                val.isValid 
                  ? "bg-emerald-50/30 border-emerald-100" 
                  : "bg-rose-50/30 border-rose-100"
              }`}
            >
              <div className="flex justify-between items-start mb-2">
                <span className="text-xs font-bold text-stone-900 truncate max-w-[120px]">{val.name}</span>
                {val.isValid ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-500" />
                )}
              </div>
              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] text-stone-400 uppercase font-medium">Descanso:</span>
                  <span className={`text-[10px] font-bold ${val.isValid ? "text-emerald-700" : "text-rose-700"}`}>
                    {val.restDay}
                  </span>
                </div>
                {!val.isValid && val.issues.map((issue, i) => (
                  <p key={i} className="text-[9px] text-rose-600 font-medium leading-tight mt-1">
                    • {issue}
                  </p>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Weekly Costs Section */}
      <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider">Costos Semanales Estimados ({selectedSemana})</h3>
            <p className="text-[10px] text-stone-400 font-medium uppercase tracking-tight">Cálculo basado en la semana seleccionada (Normal: $7.959 | Dom/Fest: $13.928)</p>
          </div>
          <div className="text-right">
            <span className="text-[10px] text-stone-400 uppercase font-bold block">Total Semana</span>
            <span className="text-xl font-black text-primary tracking-tighter">
              ${weeklyCosts.grandTotal.toLocaleString('es-CO')}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-100">
                <th className="py-3 text-[10px] font-bold text-stone-400 uppercase tracking-widest">Asesor</th>
                <th className="py-3 text-[10px] font-bold text-stone-400 uppercase tracking-widest text-center">Horas Normales</th>
                <th className="py-3 text-[10px] font-bold text-stone-400 uppercase tracking-widest text-center">Horas Dom/Fest</th>
                <th className="py-3 text-[10px] font-bold text-stone-400 uppercase tracking-widest text-right">Costo Total</th>
              </tr>
            </thead>
            <tbody>
              {weeklyCosts.results.map((advisor) => (
                <tr key={advisor.name} className="border-b border-stone-50 last:border-0 hover:bg-stone-50/50 transition-colors">
                  <td className="py-4 text-xs font-bold text-stone-900">{advisor.name}</td>
                  <td className="py-4 text-xs text-stone-600 text-center font-mono">{advisor.normalHours}h</td>
                  <td className="py-4 text-xs text-stone-600 text-center font-mono">{advisor.holidayHours}h</td>
                  <td className="py-4 text-xs font-black text-stone-900 text-right">
                    ${advisor.totalCost.toLocaleString('es-CO')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Total Hours Pie Chart */}
        <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm flex flex-col">
          <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider mb-6">Distribución de Horas Totales</h3>
          <div className="flex-1 min-h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stats.advisorStats}
                  dataKey="total"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                >
                  {stats.advisorStats.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-4">
            {stats.advisorStats.map((advisor, index) => (
              <div 
                key={advisor.name} 
                className={`flex items-center gap-2 p-1 rounded transition-colors ${advisor.total > 44 ? 'bg-rose-50 border border-rose-100' : ''}`}
              >
                <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                <span className={`text-xs truncate ${advisor.total > 44 ? 'text-rose-700 font-bold' : 'text-stone-600'}`}>
                  {advisor.name}: {advisor.total}h
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Daily Distribution Bar Chart */}
        <div className="lg:col-span-2 bg-white border border-stone-200 rounded-2xl p-6 shadow-sm">
          <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider mb-6">Carga Diaria por Asesor</h3>
          <div className="h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.dailyDistribution}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 600, fill: '#a8a29e' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fontWeight: 600, fill: '#a8a29e' }} domain={[0, 12]} />
                <Tooltip 
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                />
                <ReferenceLine y={4} stroke="#f59e0b" strokeDasharray="3 3" label={{ position: 'right', value: 'Min 4h', fill: '#f59e0b', fontSize: 10, fontWeight: 600 }} />
                <ReferenceLine y={9} stroke="#ef4444" strokeDasharray="3 3" label={{ position: 'right', value: 'Max 9h', fill: '#ef4444', fontSize: 10, fontWeight: 600 }} />
                {stats.advisorStats.map((advisor, index) => (
                  <Bar 
                    key={advisor.name} 
                    dataKey={advisor.name} 
                    fill={COLORS[index % COLORS.length]} 
                    radius={[4, 4, 0, 0]} 
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Alerts Panel */}
      <div className="bg-white border border-stone-200 rounded-2xl p-6 shadow-sm">
        <h3 className="text-sm font-bold text-stone-900 uppercase tracking-wider mb-6">Alertas y Cumplimiento</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {alerts.length > 0 ? (
            alerts.map((alert, i) => (
              <div 
                key={i} 
                className={`flex items-start gap-3 p-4 rounded-xl border ${
                  alert.type === 'error' ? 'bg-rose-50 border-rose-100 text-rose-700' : 'bg-amber-50 border-amber-100 text-amber-700'
                }`}
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <span className="text-sm font-medium">{alert.message}</span>
              </div>
            ))
          ) : (
            <div className="col-span-2 flex items-center gap-3 p-4 bg-primary/10 border border-primary/20 text-primary rounded-xl">
              <CheckCircle2 className="w-5 h-5" />
              <span className="text-sm font-medium">Todos los horarios cumplen con las normativas vigentes.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
