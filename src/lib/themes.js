// ✅ Palette de thèmes prédéfinis pour l'application. Chaque thème fournit les 5 couleurs
// de marque utilisées partout dans l'app (via les variables CSS --brand-*, voir src/index.css)
// et dans les documents PDF (voir src/lib/pdfBranding.js).
//
// Important : ce fichier doit contenir les vraies valeurs hexadécimales, jamais des
// références var(--brand-*) — c'est justement lui qui définit ce que ces variables valent.

export const DEFAULT_THEME_KEY = 'navy';

export const THEMES = {
  navy: {
    id: 'navy',
    label: 'Bleu marine',
    primary: '#1e3a5f',
    primaryLight: '#2d5a87',
    accent: '#d4a574',
    accentDark: '#c49464',
    accentLight: '#e6c08f'
  },
  emerald: {
    id: 'emerald',
    label: 'Vert émeraude',
    primary: '#065f46',
    primaryLight: '#0f9d84',
    accent: '#d4af37',
    accentDark: '#b8952e',
    accentLight: '#e8c968'
  },
  burgundy: {
    id: 'burgundy',
    label: 'Bordeaux',
    primary: '#7c2942',
    primaryLight: '#a8425c',
    accent: '#d4a574',
    accentDark: '#c49464',
    accentLight: '#e6c08f'
  },
  violet: {
    id: 'violet',
    label: 'Violet royal',
    primary: '#3730a3',
    primaryLight: '#5b4fcf',
    accent: '#f2b84b',
    accentDark: '#d99f36',
    accentLight: '#f7cf7e'
  },
  slate: {
    id: 'slate',
    label: 'Gris ardoise',
    primary: '#1f2937',
    primaryLight: '#374151',
    accent: '#d4a574',
    accentDark: '#c49464',
    accentLight: '#e6c08f'
  },
  teal: {
    id: 'teal',
    label: 'Bleu turquoise',
    primary: '#0e7490',
    primaryLight: '#14b8a6',
    accent: '#f4b942',
    accentDark: '#dba233',
    accentLight: '#f8cd76'
  }
};

export function getTheme(themeKey) {
  return THEMES[themeKey] || THEMES[DEFAULT_THEME_KEY];
}
