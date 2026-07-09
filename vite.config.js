import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'path'

// Détecte si on build pour Electron (desktop) ou pour le web (PWA)
const isElectronBuild = process.env.ELECTRON_BUILD === 'true'

export default defineConfig({
  base: './', // ✅ Chemins relatifs, indispensable pour Electron (file://)
  plugins: [
    react(),
    // ✅ Le plugin PWA n'est chargé QUE pour une build web classique,
    // jamais pour la version desktop Electron
    !isElectronBuild && VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'icon-192.png', 'icon-512.png'],
      manifest: {
        name: 'EduGestion - Gestion Scolaire',
        short_name: 'EduGestion',
        description: 'Système complet de gestion scolaire pour les établissements',
        theme_color: '#1e3a5f',
        background_color: '#ffffff',
        display: 'standalone',
        scope: '/',
        start_url: '/',
        orientation: 'any',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }
        ],
        screenshots: [
          { src: 'screenshot-wide.png', sizes: '1280x720', type: 'image/png', form_factor: 'wide', label: 'Dashboard EduGestion' },
          { src: 'screenshot-mobile.png', sizes: '750x1334', type: 'image/png', label: 'Application mobile EduGestion' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'supabase-cache',
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 },
              cacheableResponse: { statuses: [0, 200] }
            }
          }
        ]
      },
      devOptions: { enabled: true }
    })
  ].filter(Boolean),
  server: {
    port: 5173,
    strictPort: true,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  }
})