import React, { useState } from "react";
import { Link, useLocation } from "react-router-dom";

import {
  LayoutDashboard,
  GraduationCap,
  Users,
  BookOpen,
  ClipboardList,
  CreditCard,
  Receipt,
  Settings,
  Menu,
  X,
  LogOut,
  School,
  Archive,
  MessageCircle,
  ChevronLeft,
  ChevronRight,
  BookMarked,
  CalendarClock,
  SlidersHorizontal,
  ShieldCheck
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SchoolYearSelector } from "@/components/common/SchoolYearFilter";
import NotificationBell from "@/components/common/NotificationBell";
import { useAuth } from '@/contexts/AuthContext';
import { notify } from "@/lib/notify";
import { useSettings } from '@/contexts/SettingsContext';

const createPageUrl = (pageName) => {
  const routes = {
    Dashboard: "/",
    Students: "/students",
    Classes: "/classes",
    Subjects: "/subjects",
    Teachers: "/teachers",
    Timetable: "/timetable",
    Grades: "/grades",
    ReportCards: "/report-cards",
    Payments: "/payments",
    //StudentsByClass: "/students-by-class",
    //FinancialReport: "/financial-report",
    DatabaseQuery: "/database-query",
    Payroll: "/payroll",
    //ChatbotSaha: "/chatbot-saha",
    //Archives: "/archives"
    SettingsPage: "/settings",
    UsersRoles: "/users"
  };
  return routes[pageName] || "/";
};

// `resource` absent = toujours visible (ex: Tableau de bord), sinon soumis à can(resource, 'view')
const menuItems = [
  { name: "Tableau de bord", icon: LayoutDashboard, page: "Dashboard" },
  { name: "Classes", icon: BookOpen, page: "Classes", resource: "classes" },
  { name: "Élèves", icon: GraduationCap, page: "Students", resource: "students" },
  { name: "Matières", icon: BookMarked, page: "Subjects", resource: "subjects" },
  { name: "Enseignants", icon: Users, page: "Teachers", resource: "teachers" },
  { name: "Emploi du temps", icon: CalendarClock, page: "Timetable", resource: "timetable" },
  { name: "Notes", icon: ClipboardList, page: "Grades", resource: "grades" },
  { name: "Bulletins", icon: Receipt, page: "ReportCards", resource: "report_cards" },
  { name: "Paiements", icon: CreditCard, page: "Payments", resource: "payments" },
  { name: "Requêteur", icon: Settings, page: "DatabaseQuery", resource: "database_query" },
  { name: "Utilisateurs & Rôles", icon: ShieldCheck, page: "UsersRoles", resource: "users" },
  { name: "Paramètres", icon: SlidersHorizontal, page: "SettingsPage", resource: "settings" },
];

export default function Layout({ children }) {
  const { user, signOut, can } = useAuth();
  const { settings } = useSettings();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [loading, setLoading] = useState(false); // ✅ Ajout du useState manquant
  const location = useLocation();
  
  // ✅ Fonction de déconnexion
  const handleLogout = async () => {
    setLoading(true);
    try {
      await signOut();
    } catch (error) {
      console.error('Erreur lors de la déconnexion:', error);
      notify('Erreur lors de la déconnexion', { variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  // ✅ Extraction correcte des données utilisateur Supabase
  const displayName = user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Utilisateur';
  const userEmail = user?.email || '';
  const userInitial = displayName?.[0]?.toUpperCase() || 'U';

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Mobile header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-white border-b border-slate-200 z-50 flex items-center justify-between px-4">
        <div className="flex items-center gap-3">
          {settings.logo_url ? (
            <img src={settings.logo_url} alt="Logo" className="w-10 h-10 rounded-xl object-cover flex-shrink-0" />
          ) : (
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[var(--brand-primary)] to-[var(--brand-primary-light)] flex items-center justify-center">
              <School className="w-5 h-5 text-white" />
            </div>
          )}
          <span className="font-semibold text-slate-800">EduGestion</span>
        </div>
        <div className="flex items-center gap-1">
          <NotificationBell />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden"
          >
            <Menu className="w-5 h-5" />
          </Button>
        </div>
      </div>

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 bg-white border-r border-slate-200 z-40 transform transition-all duration-300 ease-out flex flex-col",
          "lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
          sidebarCollapsed ? "lg:w-20" : "lg:w-72",
          "w-72"
        )}
      >
        {/* Logo - FIXE en haut */}
        <div className="min-h-20 flex items-center justify-between px-6 py-3 border-b border-slate-100 flex-shrink-0">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-3 min-w-0">
              {settings.logo_url ? (
                <img src={settings.logo_url} alt="Logo" className="w-12 h-12 rounded-xl object-cover shadow-lg shadow-blue-900/20 flex-shrink-0" />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[var(--brand-primary)] to-[var(--brand-primary-light)] flex items-center justify-center shadow-lg shadow-blue-900/20 flex-shrink-0">
                  <School className="w-6 h-6 text-white" />
                </div>
              )}
              <div className="min-w-0">
                <h1 className="font-bold text-lg text-slate-800">EduGestion</h1>
                {settings.school_name && (
                  <p className="text-sm font-medium truncate text-[var(--brand-primary)]">{settings.school_name}</p>
                )}
              </div>
            </div>
          )}
          
          {sidebarCollapsed && (
            settings.logo_url ? (
              <img src={settings.logo_url} alt="Logo" className="w-12 h-12 rounded-xl object-cover shadow-lg shadow-blue-900/20 mx-auto" />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[var(--brand-primary)] to-[var(--brand-primary-light)] flex items-center justify-center shadow-lg shadow-blue-900/20 mx-auto">
                <School className="w-6 h-6 text-white" />
              </div>
            )
          )}

          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="hidden lg:block p-2 hover:bg-slate-100 rounded-lg transition-colors"
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4 text-slate-600" />
            ) : (
              <ChevronLeft className="w-4 h-4 text-slate-600" />
            )}
          </button>

          {/* Bouton fermer mobile */}
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-2 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-slate-600" />
          </button>
        </div>

        {/* Navigation - SCROLLABLE */}
        <nav className="flex-1 overflow-y-auto p-4 space-y-1">
          {menuItems.filter(item => !item.resource || can(item.resource, 'view')).map((item) => {
            const isActive = location.pathname === createPageUrl(item.page);
            return (
              <Link
                key={item.page}
                to={createPageUrl(item.page)}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
                  isActive
                    ? "bg-gradient-to-r from-[var(--brand-primary)] to-[var(--brand-primary-light)] text-white shadow-lg shadow-blue-900/20"
                    : "text-slate-600 hover:bg-slate-100",
                  sidebarCollapsed && "lg:justify-center lg:px-2"
                )}
                title={sidebarCollapsed ? item.name : ""}
              >
                <item.icon className={cn("w-5 h-5 flex-shrink-0", isActive ? "text-white" : "text-slate-500")} />
                {!sidebarCollapsed && <span className="font-medium">{item.name}</span>}
              </Link>
            );
          })}
        </nav>

        {/* User section - FIXE en bas */}
        {user && (
          <div className="flex-shrink-0 p-4 border-t border-slate-100">
            {!sidebarCollapsed ? (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[var(--brand-accent)] to-[var(--brand-accent-dark)] flex items-center justify-center text-white font-semibold">
                  {userInitial}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm text-slate-800 truncate">{displayName}</p>
                  <p className="text-xs text-slate-500 truncate">{userEmail}</p>
                </div>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  onClick={handleLogout}
                  disabled={loading}
                  className="text-slate-400 hover:text-slate-600"
                  title="Déconnexion"
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[var(--brand-accent)] to-[var(--brand-accent-dark)] flex items-center justify-center text-white font-semibold">
                  {userInitial}
                </div>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  onClick={handleLogout}
                  disabled={loading}
                  className="text-slate-400 hover:text-slate-600"
                  title="Déconnexion"
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Version & Copyright - toujours visible */}
        <div className="flex-shrink-0 px-4 py-3 border-t border-slate-100">
          {!sidebarCollapsed ? (
            <p className="text-[11px] text-slate-400 text-center">
              v{window.electronAPI?.appVersion || '1.0.0'} · © {new Date().getFullYear()} Sahadath Albath
            </p>
          ) : (
            <p className="text-[9px] text-slate-400 text-center">
              v{window.electronAPI?.appVersion || '1.0.0'}
            </p>
          )}
        </div>
        
      </aside>

      {/* Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/20 backdrop-blur-sm z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main content */}
      <main 
        className={cn(
          "min-h-screen transition-all duration-300",
          "pt-16 pb-6",
          "lg:pt-0 lg:pb-8",
          sidebarCollapsed ? "lg:ml-20" : "lg:ml-72"
        )}
      >
        {/* Barre supérieure Desktop - STICKY */}
        <div className="hidden lg:block sticky top-0 z-20 bg-white border-b border-slate-200 shadow-sm">
          <div className="flex items-center justify-between px-8 py-4">
            <div className="flex items-center gap-3">
              <SchoolYearSelector />
            </div>
            <NotificationBell />
          </div>
        </div>

        {/* Contenu de la page */}
        <div className="p-6 lg:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}