import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['assets/body-map.png', 'assets/symptoms.png', 'models/*.glb', 'models/ASSET_MANIFEST.json', 'textures/*'],
      manifest: {
        name: 'MediBridge 3D — Clinical Communication',
        short_name: 'MediBridge 3D',
        description: 'Bilingual Vietnamese–English clinical communication training tool with interactive 3D anatomy.',
        theme_color: '#0b2236',
        background_color: '#f2f7fa',
        display: 'standalone',
        orientation: 'any',
        lang: 'vi',
        icons: [
          {
            src: 'assets/ctump-logo.png',
            sizes: '200x200',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'pwa-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        // Offline-first cache for static assets only; never cache API/session endpoints
        maximumFileSizeToCacheInBytes: 15 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,png,glb,json,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /\/api\//,
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  server: {
    port: 4312,
  },
});
