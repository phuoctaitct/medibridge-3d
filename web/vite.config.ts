import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/** Dev & preview middleware mirroring Vercel's /api/tts serverless function locally. */
function localTtsMiddlewarePlugin(): Plugin {
  const ALLOWED: Record<string, string> = {
    vi: 'vi',
    'vi-vn': 'vi',
    en: 'en',
    'en-us': 'en',
    'en-gb': 'en-GB',
    'en-in': 'en-IN',
  };
  const handler = async (
    req: { url?: string; method?: string },
    res: { statusCode: number; setHeader: (k: string, v: string) => void; end: (b?: Buffer | string) => void },
    next: () => void
  ) => {
    if (!req.url || !req.url.startsWith('/api/tts')) {
      next();
      return;
    }
    try {
      const parsed = new URL(req.url, 'http://localhost');
      const text = (parsed.searchParams.get('text') ?? '')
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 200);
      const rawLang = (parsed.searchParams.get('lang') ?? 'vi').toLowerCase().trim();
      const tl = ALLOWED[rawLang] ?? 'vi';
      if (!text) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'missing_text' }));
        return;
      }
      const upstream = `https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(text)}`;
      const upstreamRes = await fetch(upstream, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          Referer: 'https://translate.google.com/',
        },
      });
      if (!upstreamRes.ok) {
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: 'tts_upstream_unavailable' }));
        return;
      }
      const buf = Buffer.from(await upstreamRes.arrayBuffer());
      res.statusCode = 200;
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.end(buf);
    } catch {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: 'tts_upstream_unavailable' }));
    }
  };
  return {
    name: 'medibridge-local-tts-api',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}

export default defineConfig({
  plugins: [
    localTtsMiddlewarePlugin(),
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
