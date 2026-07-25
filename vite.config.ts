import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { appConfig } from './app.config'

export default defineConfig({
  base: appConfig.basePath,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: {
        id: appConfig.pwaStartUrl,
        name: appConfig.name,
        short_name: appConfig.shortName,
        description: appConfig.description,
        lang: 'zh-CN',
        start_url: appConfig.pwaStartUrl,
        scope: appConfig.pwaScope,
        display: 'standalone',
        theme_color: appConfig.themeColor,
        background_color: appConfig.backgroundColor,
      },
      workbox: {
        globPatterns: ['**/*.{html,js,css,json,svg,png,webp,woff2}'],
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
