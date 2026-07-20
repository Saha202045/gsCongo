import React, { createContext, useContext, useState, useEffect } from 'react';
import { supabase } from '@/lib/database';
import { getTheme, DEFAULT_THEME_KEY } from '@/lib/themes';

const SettingsContext = createContext();

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings doit être utilisé dans SettingsProvider');
  }
  return context;
};

const DEFAULT_SETTINGS = {
  id: 'default',
  school_name: null,
  logo_url: null,
  theme_key: DEFAULT_THEME_KEY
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
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);

  const refreshSettings = async () => {
    try {
      const { data } = await supabase.from('app_settings').select('*').eq('id', 'default').maybeSingle();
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
    refreshSettings();
  }, []);

  return (
    <SettingsContext.Provider value={{ settings, refreshSettings, isLoading }}>
      {children}
    </SettingsContext.Provider>
  );
};
