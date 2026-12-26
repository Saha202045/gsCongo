import { createClient } from '@supabase/supabase-js'

// L'app se connecte au serveur Supabase auto-hébergé sur le PC admin de
// l'école (réseau local, pas internet). Chaque installation a sa propre
// adresse, enregistrée via l'écran de connexion au serveur (src/pages/ServerSetup.jsx)
// et lue ici au démarrage — il n'y a donc plus d'URL unique figée dans le code.
function loadServerConfig() {
  if (window.electronAPI?.config) {
    return window.electronAPI.config.get()
  }
  return null
}

const config = loadServerConfig()

export const supabaseUrl = config?.url ?? null
export const supabaseAnonKey = config?.anonKey ?? null
export const isServerConfigured = Boolean(supabaseUrl && supabaseAnonKey)

// Client factice tant que le serveur n'est pas configuré : évite un crash au
// chargement du module. ServerSetup.jsx s'affiche avant tout accès aux
// données tant que isServerConfigured est faux.
export const supabase = isServerConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : createClient('https://placeholder.invalid', 'placeholder')