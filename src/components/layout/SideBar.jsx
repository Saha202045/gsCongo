import React from "react";
import { NavLink } from "react-router-dom";
import { 
  LayoutDashboard, 
  Users, 
  GraduationCap, 
  BookOpen, 
  ClipboardList, 
  FileText, 
  CreditCard, 
  Receipt,
  UserCheck,
  X
} from "lucide-react";

const menuItems = [
  { path: "/dashboard", icon: LayoutDashboard, label: "Tableau de bord" },
  { path: "/students", icon: Users, label: "Élèves" },
  { path: "/teachers", icon: UserCheck, label: "Enseignants" },
  { path: "/classes", icon: BookOpen, label: "Classes" },
  { path: "/subjects", icon: ClipboardList, label: "Matières" },
  { path: "/grades", icon: FileText, label: "Notes" },
  { path: "/report-cards", icon: Receipt, label: "Bulletins" },
  { path: "/payments", icon: CreditCard, label: "Paiements" },
  { path: "/payroll", icon: Receipt, label: "Salaires" },
];

export default function Sidebar({ open, onClose }) {
  return (
    <>
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col w-64 bg-gradient-to-b from-[var(--brand-primary)] to-[var(--brand-primary-light)] text-white">
        <div className="p-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold">EduGestion</h1>
              <p className="text-xs text-white/70">Gestion Scolaire</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "text-white/70 hover:bg-white/10 hover:text-white"
                }`
              }
            >
              <item.icon className="w-5 h-5 flex-shrink-0" />
              <span className="text-sm font-medium">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10">
          <p className="text-xs text-white/50 text-center">
            v{window.electronAPI?.appVersion || '1.0.0'} · © {new Date().getFullYear()} Sahadath Albath
          </p>
        </div>
      </aside>

      {/* Sidebar Mobile */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-gradient-to-b from-[var(--brand-primary)] to-[var(--brand-primary-light)] text-white transform transition-transform duration-300 lg:hidden ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/20 flex items-center justify-center">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold">EduGestion</h1>
              <p className="text-xs text-white/70">Gestion Scolaire</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="lg:hidden p-2 hover:bg-white/10 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={onClose}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "text-white/70 hover:bg-white/10 hover:text-white"
                }`
              }
            >
              <item.icon className="w-5 h-5 flex-shrink-0" />
              <span className="text-sm font-medium">{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10">
          <p className="text-xs text-white/50 text-center">
            v{window.electronAPI?.appVersion || '1.0.0'} · © {new Date().getFullYear()} Sahadath Albath
          </p>
        </div>
      </aside>
    </>
  );
}