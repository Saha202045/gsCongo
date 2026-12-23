import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { getTheme, DEFAULT_THEME_KEY } from '@/lib/themes';
import { useAuth } from '@/contexts/AuthContext';

const SettingsContext = createContext();

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings doit être utilisé dans SettingsProvider');
  }
  return context;
};

const DEFAULT_SETTINGS = {
  id: 'default', // sentinelle locale : "pas encore de ligne réelle en base", pas un vrai id
  school_name: null,
  logo_url: null,
  theme_key: DEFAULT_THEME_KEY,
  selected_year: null
};

function applyThemeToDocument(themeKey) {
  const theme = getTheme(themeKey);
  const root = document.documentElement;
  root.style.setProperty('--brand-primary', theme.primary);
  root.style.setProperty('--brand-primary-light', theme.primaryLight);
  root.style.setProperty('--brand-accent', theme.accent);
  root.style.setProperty('--brand-accent-dark', theme.accentDark);
  root.style.setProperty('--brand-accent-light', theme.accentLight);
}

export const SettingsProvider = ({ children }) => {
  const { user } = useAuth();
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);

  const refreshSettings = async () => {
    try {
      // RLS limite déjà la visibilité à l'école de l'utilisateur connecté, et
      // une seule ligne app_settings par école est garantie côté base (unique(school_id)).
      const { data, error } = await supabase.from('app_settings').select('*').maybeSingle();
      if (error) throw error;
      const next = data || DEFAULT_SETTINGS;
      setSettings(next);
      applyThemeToDocument(next.theme_key);
    } catch (error) {
      console.error('Erreur chargement des paramètres:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    // Dépend de l'utilisateur connecté (pas juste du montage) : au démarrage,
    // la session Supabase peut ne pas encore être restaurée quand ce premier
    // chargement part, auquel cas la RLS ne renvoie rien et on reste bloqué
    // sur les valeurs par défaut (ex: année scolaire non définie) tant que
    // rien ne redéclenche un rechargement. Se re-synchroniser à chaque
    // changement d'utilisateur (login/logout/switch de compte) élimine ce cas.
    refreshSettings();
  }, [user?.id]);

  return (
    <SettingsContext.Provider value={{ settings, refreshSettings, isLoading }}>
      {children}
    </SettingsContext.Provider>
  );
};
