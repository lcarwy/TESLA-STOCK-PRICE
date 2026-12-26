/// <reference types="vitest/config" />
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages 把站点放在 /<仓库名>/ 下；在 Actions 里自动取仓库名
const repo = process.env.GITHUB_REPOSITORY?.split('/')[1] ?? 'plan-de-quartier-idf';

export default defineConfig({
  base: `/${repo}/`,
  build: {
    // 地图库本身约 1 MB，已单独拆包、按需加载
    chunkSizeWarningLimit: 1200,
  },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'autoUpdate',
      // 底图瓦片需要自定义缓存规则，所以 service worker 自己写
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectManifest: {
        // plans/*.json 有近千个，看过哪个存哪个，不预先下载
        globPatterns: [
          '**/*.{js,mjs,css,html,svg,png,ico,woff2}',
          'data/stations.json',
          'data/rail.json',
        ],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
      manifest: {
        name: 'Plan du quartier – Île-de-France',
        short_name: 'Plan du quartier',
        description:
          'Les rues, les sorties et les bus autour de toutes les gares et stations d’Île-de-France.',
        lang: 'fr',
        display: 'standalone',
        theme_color: '#201b22',
        background_color: '#201b22',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'maskable-icon-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
});
