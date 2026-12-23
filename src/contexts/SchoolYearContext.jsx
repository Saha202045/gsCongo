import React, { createContext, useContext, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSettings } from '@/contexts/SettingsContext';
import { notify } from '@/lib/notify';

const SchoolYearContext = createContext();
const PERSONAL_OVERRIDE_KEY = 'edugestion_personal_year';

export const useSchoolYear = () => {
  const context = useContext(SchoolYearContext);
  if (!context) {
    throw new Error('useSchoolYear doit être utilisé dans SchoolYearProvider');
  }
  return context;
};

function getCurrentSchoolYear() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  if (month >= 8) {
    return `${year}-${year + 1}`;
  } else {
    return `${year - 1}-${year}`;
  }
}

function getAvailableYears() {
  const currentYear = new Date().getFullYear();
  const years = [];

  for (let i = -5; i <= 2; i++) {
    const startYear = currentYear + i;
    years.push(`${startYear}-${startYear + 1}`);
  }

  return years;
}

// L'année scolaire active est partagée par toute l'école (stockée dans
// app_settings, comme le nom/logo/thème). Seul un compte ayant le droit de
// modifier les paramètres peut la changer, depuis la page Paramètres — avec
// le choix de l'appliquer à toute l'école, ou juste à sa propre consultation
// (ex: regarder d'anciennes données sans perturber les autres utilisateurs).
export const SchoolYearProvider = ({ children }) => {
  const { settings, refreshSettings } = useSettings();
  const [personalYear, setPersonalYear] = useState(() => localStorage.getItem(PERSONAL_OVERRIDE_KEY) || null);

  const sharedYear = settings.selected_year || getCurrentSchoolYear();
  const selectedYear = personalYear || sharedYear;

  const setSelectedYear = async (year, scope = 'school') => {
    if (scope === 'me') {
      localStorage.setItem(PERSONAL_OVERRIDE_KEY, year);
      setPersonalYear(year);
      notify('Vue personnelle appliquée (les autres utilisateurs ne sont pas affectés)');
      return;
    }

    try {
      // Revérifie juste avant d'écrire (plutôt que de se fier à `settings.id` mis en
      // cache, qui peut encore valoir le sentinel 'default' si le chargement initial
      // des paramètres n'est pas encore terminé) — même pattern que Settings.jsx.
      const { data: existing, error: selectError } = await supabase.from('app_settings').select('id').maybeSingle();
      if (selectError) throw selectError;

      if (existing) {
        const { error } = await supabase.from('app_settings').update({ selected_year: year }).eq('id', existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('app_settings').insert([{ selected_year: year }]);
        if (error) throw error;
      }
      // Revient à suivre la valeur partagée de l'école
      localStorage.removeItem(PERSONAL_OVERRIDE_KEY);
      setPersonalYear(null);
      await refreshSettings();
      notify("Année scolaire appliquée à toute l'école");
    } catch (error) {
      console.error('Erreur mise à jour année scolaire:', error);
      notify("Erreur lors du changement d'année scolaire", { variant: 'destructive' });
    }
  };

  const clearPersonalOverride = () => {
    localStorage.removeItem(PERSONAL_OVERRIDE_KEY);
    setPersonalYear(null);
  };

  const value = {
    selectedYear,
    sharedYear,
    isPersonalOverride: !!personalYear,
    setSelectedYear,
    clearPersonalOverride,
    availableYears: getAvailableYears(),
    getCurrentSchoolYear
  };

  return (
    <SchoolYearContext.Provider value={value}>
      {children}
    </SchoolYearContext.Provider>
  );
};
