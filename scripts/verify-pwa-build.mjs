import {
  existsSync,
  readFileSync,
  readdirSync,
} from 'node:fs'
import { resolve } from 'node:path'
import { appConfig } from '../app.config.ts'

const projectRoot = resolve(import.meta.dirname, '..')
const distRoot = resolve(projectRoot, 'dist')

function assert(condition, message) {
  if (!condition) {
    throw new Error(`PWA构建检查失败：${message}`)
  }
}

function readDist(relativePath) {
  return readFileSync(resolve(distRoot, relativePath), 'utf8')
}

function readPngSize(relativePath) {
  const data = readFileSync(resolve(distRoot, relativePath))
  return {
    width: data.readUInt32BE(16),
    height: data.readUInt32BE(20),
  }
}

assert(existsSync(distRoot), 'dist目录不存在，请先执行生产构建')
assert(existsSync(resolve(distRoot, 'manifest.webmanifest')), '缺少manifest')
assert(existsSync(resolve(distRoot, 'sw.js')), '缺少Service Worker')

const manifest = JSON.parse(readDist('manifest.webmanifest'))
assert(manifest.name === '知识卡', 'manifest名称不正确')
assert(manifest.short_name === '知识卡', 'manifest短名称不正确')
assert(manifest.start_url === appConfig.pwaStartUrl, 'start_url不正确')
assert(manifest.scope === appConfig.pwaScope, 'scope不正确')
assert(manifest.id === appConfig.pwaStartUrl, 'manifest id不正确')

const expectedIcons = new Map([
  ['icons/app-icon-192.png', { width: 192, height: 192 }],
  ['icons/app-icon-512.png', { width: 512, height: 512 }],
  ['icons/app-icon-maskable-512.png', { width: 512, height: 512 }],
  ['icons/apple-touch-icon.png', { width: 180, height: 180 }],
  ['icons/favicon-48.png', { width: 48, height: 48 }],
])

for (const [path, expectedSize] of expectedIcons) {
  assert(existsSync(resolve(distRoot, path)), `缺少图标 ${path}`)
  const actualSize = readPngSize(path)
  assert(
    actualSize.width === expectedSize.width
      && actualSize.height === expectedSize.height,
    `${path}尺寸不正确`,
  )
}

const html = readDist('index.html')
assert(html.includes('apple-touch-icon'), 'HTML缺少Apple Touch图标')
assert(html.includes('favicon-48.png'), 'HTML缺少favicon')
assert(!html.includes('vite.svg'), 'HTML仍引用临时Vite图标')

const sw = readDist('sw.js')
const assetFiles = readdirSync(resolve(distRoot, 'assets'))
for (const requiredPath of [
  'index.html',
  'manifest.webmanifest',
  ...expectedIcons.keys(),
  ...assetFiles.map((file) => `assets/${file}`),
]) {
  assert(sw.includes(requiredPath), `${requiredPath}未进入预缓存`)
}

const runtimeFiles = [
  html,
  ...assetFiles
    .filter((file) => /\.(?:css|js)$/.test(file))
    .map((file) => readDist(`assets/${file}`)),
]
const runtimeSource = runtimeFiles.join('\n')
assert(!/vite\.svg|react\.svg/.test(runtimeSource), '仍引用临时Vite资源')
assert(
  !/https?:\/\/(?:fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|unpkg)\./
    .test(runtimeSource),
  '构建产物包含远程字体或CDN依赖',
)

const regions = JSON.parse(
  readFileSync(resolve(projectRoot, 'src/data/regions.json'), 'utf8'),
)
assert(regions.length === 34, '源数据不是34个行政区')
for (const region of regions) {
  assert(
    runtimeSource.includes(region.name),
    `${region.name}未进入离线应用代码`,
  )
}

console.log(
  `PWA构建检查通过：${manifest.icons.length}个manifest图标、`
  + `${assetFiles.length}个构建资源、34个行政区均可离线获得。`,
)
