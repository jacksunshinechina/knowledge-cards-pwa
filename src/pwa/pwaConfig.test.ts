import {
  describe,
  expect,
  it,
} from 'vitest'
import {
  appConfig,
  pwaManifest,
} from '../../app.config'

describe('PWA配置', () => {
  it('使用知识卡名称和稳定的GitHub Pages子路径', () => {
    expect(pwaManifest.name).toBe('知识卡')
    expect(pwaManifest.short_name).toBe('知识卡')
    expect(pwaManifest.lang).toBe('zh-CN')
    expect(pwaManifest.start_url).toBe('/knowledge-cards-pwa/')
    expect(pwaManifest.scope).toBe('/knowledge-cards-pwa/')
    expect(pwaManifest.id).toBe('/knowledge-cards-pwa/')
    expect(appConfig.basePath).toBe('/knowledge-cards-pwa/')
  })

  it('包含192、512和单独的maskable图标声明', () => {
    expect(pwaManifest.icons).toEqual([
      expect.objectContaining({
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      }),
      expect.objectContaining({
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      }),
      expect.objectContaining({
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      }),
    ])
  })

  it('manifest图标路径全部位于统一base下', () => {
    for (const icon of pwaManifest.icons) {
      expect(icon.src.startsWith(appConfig.basePath)).toBe(true)
    }
  })
})
