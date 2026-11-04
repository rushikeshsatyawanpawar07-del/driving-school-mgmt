import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      registerType: 'autoUpdate',
      includeAssets: ['favicon.jpeg', 'logo.jpeg', 'pwa-192x192.png', 'pwa-512x512.png'],
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,webmanifest}'],
      },
      manifest: {
        name: 'NEW BHARATIS MOTOR DRIVING SCHOOL',
        short_name: 'Bhartis',
        description: 'Driving school management system',
        start_url: '/',
        display: 'standalone',
        background_color: '#f9fafb',
        theme_color: '#4F46E5',
        orientation: 'portrait-primary',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
        ],
      },
    }),
  ],
})
