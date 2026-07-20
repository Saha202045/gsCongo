import React from "react";
import { cn } from "@/lib/utils";

export default function StatCard({ title, value, icon: Icon, trend, trendUp, color = "blue" }) {
  const colors = {
    blue: "from-[var(--brand-primary)] to-[var(--brand-primary-light)]",
    gold: "from-[var(--brand-accent)] to-[var(--brand-accent-dark)]",
    green: "from-emerald-500 to-emerald-600",
    purple: "from-violet-500 to-violet-600",
    rose: "from-rose-500 to-rose-600"
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{title}</p>
          <p className="text-3xl font-bold text-slate-800 mt-2">{value}</p>
          {trend && (
            <p className={cn("text-sm mt-2 font-medium", trendUp ? "text-emerald-600" : "text-rose-600")}>
              {trendUp ? "↑" : "↓"} {trend}
            </p>
          )}
        </div>
        <div className={cn("w-12 h-12 rounded-xl bg-gradient-to-br flex items-center justify-center", colors[color])}>
          <Icon className="w-6 h-6 text-white" />
        </div>
      </div>
    </div>
  );
}