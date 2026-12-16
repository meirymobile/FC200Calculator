import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'casio-icon.svg'],
      manifest: {
        name: 'Casio FC-200V & fx-991EX Studio',
        short_name: 'Casio Calc',
        description: 'Casio FC-200V Financial & fx-991EX ClassWiz Statistical Calculator Studio (Offline PWA)',
        theme_color: '#18191c',
        background_color: '#121316',
        display: 'standalone',
        orientation: 'portrait',
        shortcuts: [
          {
            name: 'Casio FC-200V (פיננסי)',
            short_name: 'FC-200V',
            description: 'פתיחה ישירה של מחשבון פיננסי FC-200V',
            url: './?calc=fc200v',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }]
          },
          {
            name: 'Casio fx-991EX (סטטיסטי)',
            short_name: 'fx-991EX',
            description: 'פתיחה ישירה של מחשבון סטטיסטי fx-991EX ClassWiz',
            url: './?calc=fx991ex',
            icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }]
          }
        ],
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      }
    })
  ],
})

