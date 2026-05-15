import { LayoutDashboard, BarChart3, LogOut, Calendar, ChevronLeft, ChevronRight, Users, FileText, History } from "lucide-react";
import { User } from "../types";
import { clsx } from "clsx";

interface SidebarProps {
  activeTab: "schedule" | "metrics" | "forms";
  setActiveTab: (tab: "schedule" | "metrics" | "forms") => void;
  user: User | null;
  isCollapsed: boolean;
  setIsCollapsed: (v: boolean) => void;
}

export default function Sidebar({ activeTab, setActiveTab, user, isCollapsed, setIsCollapsed }: SidebarProps) {
  const tabs = [
    { id: "schedule", label: "Malla Horaria", icon: Calendar },
    { id: "metrics", label: "Métricas", icon: BarChart3 },
    { id: "forms", label: "Formularios", icon: FileText },
  ];

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    localStorage.removeItem("ritmo_token");
    window.location.reload();
  };

  return (
    <aside className={clsx(
      "bg-white border-r border-stone-200 flex flex-col h-screen sticky top-0 transition-all duration-300 ease-in-out z-30",
      isCollapsed ? "w-20" : "w-72"
    )}>
      <div className={clsx("p-6 flex flex-col h-full", isCollapsed && "items-center")}>
        <div className={clsx("flex items-center gap-3 mb-10 relative", isCollapsed ? "justify-center" : "justify-between")}>
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-10 h-10 bg-primary rounded-xl flex shrink-0 items-center justify-center shadow-lg shadow-primary/20">
              <LayoutDashboard className="text-white" size={24} />
            </div>
            {!isCollapsed && (
              <span className="text-xl font-bold text-stone-900 tracking-tight whitespace-nowrap">Ritmo TOTTO</span>
            )}
          </div>
          
          <button 
            onClick={() => setIsCollapsed(!isCollapsed)}
            className={clsx(
              "absolute -right-9 top-2 w-6 h-6 bg-white border border-stone-200 rounded-full flex items-center justify-center text-stone-400 hover:text-stone-600 hover:border-stone-300 transition-all shadow-sm",
              isCollapsed && "-right-3"
            )}
          >
            {isCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>
        </div>

        <nav className="space-y-2 flex-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                title={isCollapsed ? tab.label : undefined}
                className={clsx(
                  "w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all group",
                  isActive 
                    ? "bg-primary/10 text-primary shadow-sm shadow-primary/10" 
                    : "text-stone-500 hover:bg-stone-50 hover:text-stone-900",
                  isCollapsed && "justify-center px-0"
                )}
              >
                <Icon size={18} className={clsx(
                  "transition-colors shrink-0",
                  isActive ? "text-primary" : "text-stone-400 group-hover:text-stone-600"
                )} />
                {!isCollapsed && <span className="whitespace-nowrap">{tab.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="mt-auto pt-6 border-t border-stone-100 space-y-4">
          <div className={clsx(
            "flex items-center gap-3 p-2 bg-stone-50 rounded-xl border border-stone-200 overflow-hidden",
            isCollapsed && "justify-center p-1"
          )}>
            <img 
              src={user?.picture || "https://picsum.photos/seed/user/100"} 
              alt="Profile" 
              className="w-10 h-10 rounded-lg object-cover shrink-0"
            />
            {!isCollapsed && (
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-stone-900 truncate">{user?.name || "Usuario Demo"}</p>
                <p className="text-[10px] text-stone-500 truncate uppercase font-bold tracking-widest opacity-60">
                  {user?.role?.replace('_', ' ') || "Líder"}
                </p>
              </div>
            )}
          </div>

          <button 
            onClick={handleLogout}
            title={isCollapsed ? "Cerrar Sesión" : undefined}
            className={clsx(
              "w-full flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-rose-600 hover:bg-rose-50 transition-all border border-transparent hover:border-rose-100",
              isCollapsed ? "justify-center px-0" : "justify-center"
            )}
          >
            <LogOut size={16} className="shrink-0" />
            {!isCollapsed && <span className="whitespace-nowrap">Cerrar Sesión</span>}
          </button>
        </div>
      </div>
    </aside>
  );
}
