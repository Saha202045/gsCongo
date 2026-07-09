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
  ChevronRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SchoolYearSelector } from "@/components/common/SchoolYearFilter";
import NotificationBell from "@/components/common/NotificationBell";

const createPageUrl = (pageName) => {
  const routes = {
    Dashboard: "/",
    Students: "/students",
    Classes: "/classes",
    Teachers: "/teachers",
    Grades: "/grades",
    ReportCards: "/report-cards",
    Payments: "/payments",
    StudentsByClass: "/students-by-class",
    FinancialReport: "/financial-report",
    DatabaseQuery: "/database-query",
    Payroll: "/payroll",
    ChatbotSaha: "/chatbot-saha",
    Archives: "/archives"
  };
  return routes[pageName] || "/";
};

const menuItems = [
  { name: "Tableau de bord", icon: LayoutDashboard, page: "Dashboard" },
  { name: "Élèves", icon: GraduationCap, page: "Students" },
  { name: "Classes", icon: BookOpen, page: "Classes" },
  { name: "Enseignants", icon: Users, page: "Teachers" },
  { name: "Notes", icon: ClipboardList, page: "Grades" },
  { name: "Bulletins", icon: Receipt, page: "ReportCards" },
  { name: "Paiements", icon: CreditCard, page: "Payments" },
  { name: "Élèves par classe", icon: Users, page: "StudentsByClass" },
//  { name: "Fiches de paie", icon: Receipt, page: "Payroll" },
  { name: "Requêteur", icon: Settings, page: "DatabaseQuery" },
//  { name: "Archivage", icon: Archive, page: "Archives" },
//  { name: "Chatbot Saha", icon: MessageCircle, page: "ChatbotSaha" }
];

export default function Layout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const location = useLocation();
  
  const user = {
    full_name: "Utilisateur Test",
    email: "user@test.com",
    role: "admin"
  };

  const handleLogout = () => {
    window.location.reload();
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Mobile header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-white border-b border-slate-200 z-50 flex items-center justify-between px-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#1e3a5f] to-[#2d5a87] flex items-center justify-center">
            <School className="w-5 h-5 text-white" />
          </div>
          <span className="font-semibold text-slate-800">EduGestion</span>
        </div>
        <div className="flex items-center gap-2">
          <NotificationBell />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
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
        <div className="h-20 flex items-center justify-between px-6 border-b border-slate-100 flex-shrink-0">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#1e3a5f] to-[#2d5a87] flex items-center justify-center shadow-lg shadow-blue-900/20">
                <School className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="font-bold text-lg text-slate-800">EduGestion</h1>
                <p className="text-xs text-slate-500">Gestion Scolaire</p>
              </div>
            </div>
          )}
          
          {sidebarCollapsed && (
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#1e3a5f] to-[#2d5a87] flex items-center justify-center shadow-lg shadow-blue-900/20 mx-auto">
              <School className="w-6 h-6 text-white" />
            </div>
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
        </div>

        {/* Navigation - SCROLLABLE */}
        <nav className="flex-1 overflow-y-auto p-4 space-y-1">
          {menuItems.map((item) => {
            const isActive = location.pathname === createPageUrl(item.page);
            return (
              <Link
                key={item.page}
                to={createPageUrl(item.page)}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
                  isActive
                    ? "bg-gradient-to-r from-[#1e3a5f] to-[#2d5a87] text-white shadow-lg shadow-blue-900/20"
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
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#d4a574] to-[#c49464] flex items-center justify-center text-white font-semibold">
                  {user.full_name?.[0]?.toUpperCase() || user.email?.[0]?.toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm text-slate-800 truncate">{user.full_name || user.email}</p>
                  <p className="text-xs text-slate-500 capitalize">{user.role}</p>
                </div>
                <Button variant="ghost" size="icon" onClick={handleLogout} className="text-slate-400 hover:text-slate-600">
                  <LogOut className="w-4 h-4" />
                </Button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#d4a574] to-[#c49464] flex items-center justify-center text-white font-semibold">
                  {user.full_name?.[0]?.toUpperCase() || user.email?.[0]?.toUpperCase()}
                </div>
                <Button 
                  variant="ghost" 
                  size="icon" 
                  onClick={handleLogout} 
                  className="text-slate-400 hover:text-slate-600"
                  title="Déconnexion"
                >
                  <LogOut className="w-4 h-4" />
                </Button>
              </div>
            )}
          </div>
        )}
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
          // Mobile : padding-top pour le header + padding-bottom
          "pt-16 pb-6",
          // Desktop : marge à gauche pour la sidebar + padding-top pour la barre supérieure
          "lg:pt-0 lg:pb-8",
          sidebarCollapsed ? "lg:ml-20" : "lg:ml-72"
        )}
      >
        {/* ✅ Barre supérieure Desktop - STICKY */}
        <div className="hidden lg:block sticky top-0 z-20 bg-white border-b border-slate-200 shadow-sm">
          <div className="flex items-center justify-between px-8 py-4">
            <div className="flex items-center gap-3">
              <SchoolYearSelector />
            </div>

            <div className="flex items-center gap-4">
              <NotificationBell />
              {user && (
                <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-slate-50">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#d4a574] to-[#c49464] flex items-center justify-center text-white font-semibold text-sm">
                    {user.full_name?.[0]?.toUpperCase() || user.email?.[0]?.toUpperCase()}
                  </div>
                  <div>
                    <p className="text-sm font-medium text-slate-800">{user.full_name || user.email}</p>
                    <p className="text-xs text-slate-500 capitalize">{user.role}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ✅ Contenu de la page - AVEC padding pour ne pas être caché */}
        <div className="p-6 lg:p-8">
          {children}
        </div>
      </main>
    </div>
  );
}