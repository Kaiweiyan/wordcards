import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  plugins: [
    react(),
    // Tests run in jsdom, not in the Workers runtime.
    process.env.VITEST ? null : cloudflare(),
    VitePWA({
      // Never reload on its own: the home page offers the update (spec: 安裝與更新).
      registerType: 'prompt',
      injectRegister: false,
      // The Cloudflare plugin puts the web files here, next to the Worker's own folder.
      outDir: 'dist/client',
      manifest: {
        id: '/',
        name: 'WordCards',
        short_name: 'WordCards',
        description: '外語單字複習',
        lang: 'zh-Hant',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        theme_color: '#e3e9e7',
        background_color: '#e3e9e7',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: '/icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'app',
          include: ['src/**/*.test.{ts,tsx}'],
          environment: 'jsdom',
          setupFiles: ['./src/test/setup.ts'],
        },
      },
      { test: { name: 'worker', include: ['worker/**/*.test.ts'], environment: 'node' } },
    ],
  },
});
