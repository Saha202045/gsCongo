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
  MessageCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SchoolYearProvider, SchoolYearSelector } from "@/components/common/SchoolYearFilter";
import NotificationBell from "@/components/common/NotificationBell";
import Archives from "./pages/Archives";
import { ScrollArea } from "@/components/ui/scroll-area";

// Fonction pour créer les URLs des pages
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
  //{ name: "Bilan financier", icon: Receipt, page: "FinancialReport" },
  { name: "Fiches de paie", icon: Receipt, page: "Payroll" },
  { name: "Requêteur", icon: Settings, page: "DatabaseQuery" },
  { name: "Archivage", icon: Archive, page: "Archives" },
  { name: "Chatbot Saha", icon: MessageCircle, page: "ChatbotSaha" }
];

export default function Layout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation(); // ✅ AJOUTÉ : Hook pour détecter la page active
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    return localStorage.getItem("sidebar_collapsed") === "true";
  });
  
  // Utilisateur fictif pour le moment (on ajoutera l'auth plus tard)
  const user = {
    full_name: "Utilisateur Test",
    email: "user@test.com",
    role: "admin"
  };

  const handleLogout = () => {
    // Pour le moment, juste recharger la page
    // On ajoutera la vraie déconnexion avec Supabase plus tard
    window.location.reload();
  };


  return (
    <SchoolYearProvider>
    <div className="min-h-screen bg-slate-50">
      {/* Mobile header */}
      <div className="lg:hidden fixed top-0 left-0 right-0 h-16 bg-white border-b border-slate-200 z-50 flex items-center justify-between px-4">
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
          "fixed inset-y-0 left-0 bg-white border-r border-slate-200 z-40 transform transition-all duration-300 ease-out",
          sidebarCollapsed ? "w-20" : "w-72",
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Logo */}
        <div className="h-20 flex items-center justify-between px-6 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#1e3a5f] to-[#2d5a87] flex items-center justify-center shadow-lg shadow-blue-900/20">
              <School className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="font-bold text-lg text-slate-800">EduGestion</h1>
              <p className="text-xs text-slate-500">Gestion Scolaire</p>
            </div>
          </div>
          <SchoolYearSelector />
        </div>

        {/* Navigation */}
        <ScrollArea className="h-[calc(100vh-240px)]">
          <nav className="p-4 space-y-1">
            {menuItems.map((item) => {
              return (
                <Link
                  key={item.page}
                  to={createPageUrl(item.page)}
                  onClick={() => setSidebarOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200",
                    isActive ? "text-white shadow-lg" : "text-slate-600 hover:bg-slate-100",
                    sidebarCollapsed && "justify-center"
                  )}
                  title={sidebarCollapsed ? item.name : ""}
                >
                  <item.icon className={cn("w-5 h-5", isActive ? "text-white" : "text-slate-500")} />
                  {!sidebarCollapsed && <span className="font-medium text-sm">{item.name}</span>}
                </Link>
              );
            })}
          </nav>
        </ScrollArea>

        {/* User section */}
        {user && (
          <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-slate-100">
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
      <main className={cn(
        "min-h-screen pt-16 lg:pt-0 transition-all duration-300",
        sidebarCollapsed ? "lg:ml-20" : "lg:ml-72"
      )}>
        <div className="p-6 lg:p-8">
          {/* Barre supérieure avec filtre année scolaire */}
          <div className="flex items-center justify-between mb-6 bg-white p-4 rounded-xl border border-slate-200">
            <SchoolYearSelector />
            <div className="hidden lg:flex items-center gap-3">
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
          {children}
        </div>
      </main>
    </div>
    </SchoolYearProvider>
  );
}