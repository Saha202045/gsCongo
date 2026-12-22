import React from 'react';
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { Calendar } from "lucide-react";

// Affichage seul de l'année scolaire active — le changement se fait depuis
// la page Paramètres (réservé aux droits "settings").
export function SchoolYearSelector() {
  const { selectedYear, isPersonalOverride } = useSchoolYear();

  return (
    <div className="flex items-center gap-2 text-slate-600">
      <Calendar className="w-4 h-4 text-slate-500" />
      <span className="text-sm font-medium">{selectedYear}</span>
      {isPersonalOverride && (
        <span className="text-xs text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">
          Vue personnelle
        </span>
      )}
    </div>
  );
}

// Export par défaut pour compatibilité
export default SchoolYearSelector;
