import React from 'react';
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "lucide-react";

// Composant SchoolYearSelector
export function SchoolYearSelector() {
  const { selectedYear, setSelectedYear, availableYears } = useSchoolYear();

  return (
    <div className="flex items-center gap-2">
      <Calendar className="w-4 h-4 text-slate-500" />
      <Select value={selectedYear} onValueChange={setSelectedYear}>
        <SelectTrigger className="w-40">
          <SelectValue placeholder="Année scolaire" />
        </SelectTrigger>
        <SelectContent>
          {availableYears.map(year => (
            <SelectItem key={year} value={year}>
              {year}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// Export par défaut pour compatibilité
export default SchoolYearSelector;