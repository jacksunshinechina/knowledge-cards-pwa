import type { ManifestOptions } from 'vite-plugin-pwa'

const repositoryName = 'knowledge-cards-pwa'
const githubPagesBase = `/${repositoryName}/`

export const appConfig = {
  name: '知识卡',
  shortName: '知识卡',
  description: '学习中国34个省级行政区名称、简称和省级行政中心的知识卡',
  repositoryName,
  basePath: githubPagesBase,
  pwaScope: githubPagesBase,
  pwaStartUrl: githubPagesBase,
  themeColor: '#0f766e',
  backgroundColor: '#f5fbfa',
} as const

export const pwaManifest = {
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
  icons: [
    {
      src: `${appConfig.basePath}icons/app-icon-192.png`,
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: `${appConfig.basePath}icons/app-icon-512.png`,
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
    {
      src: `${appConfig.basePath}icons/app-icon-maskable-512.png`,
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
  ],
} satisfies Partial<ManifestOptions>
