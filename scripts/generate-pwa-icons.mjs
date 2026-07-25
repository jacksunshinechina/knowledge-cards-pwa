import {
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { dirname, resolve } from 'node:path'
import {
  deflateSync,
  inflateSync,
} from 'node:zlib'

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
])

const outputs = [
  ['public/icons/app-icon-192.png', 192],
  ['public/icons/app-icon-512.png', 512],
  ['public/icons/app-icon-maskable-512.png', 512],
  ['public/icons/apple-touch-icon.png', 180],
  ['public/icons/favicon-48.png', 48],
]

function readPng(path) {
  const input = readFileSync(path)

  if (!input.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('图标源文件不是有效的 PNG')
  }

  let offset = 8
  let width = 0
  let height = 0
  let bitDepth = 0
  let colorType = 0
  let interlace = 0
  const compressedParts = []

  while (offset < input.length) {
    const length = input.readUInt32BE(offset)
    const type = input.toString('ascii', offset + 4, offset + 8)
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    const data = input.subarray(dataStart, dataEnd)

    if (type === 'IHDR') {
      width = data.readUInt32BE(0)
      height = data.readUInt32BE(4)
      bitDepth = data[8]
      colorType = data[9]
      interlace = data[12]
    } else if (type === 'IDAT') {
      compressedParts.push(data)
    } else if (type === 'IEND') {
      break
    }

    offset = dataEnd + 4
  }

  if (
    width <= 0
    || height <= 0
    || bitDepth !== 8
    || ![2, 6].includes(colorType)
    || interlace !== 0
    || compressedParts.length === 0
  ) {
    throw new Error('图标源文件必须是非交错的 8 位 RGB 或 RGBA PNG')
  }

  const channels = colorType === 6 ? 4 : 3
  const rowLength = width * channels
  const filtered = inflateSync(Buffer.concat(compressedParts))
  const pixels = Buffer.alloc(width * height * channels)

  for (let y = 0; y < height; y += 1) {
    const filteredRowStart = y * (rowLength + 1)
    const filterType = filtered[filteredRowStart]
    const sourceRowStart = filteredRowStart + 1
    const targetRowStart = y * rowLength

    for (let x = 0; x < rowLength; x += 1) {
      const raw = filtered[sourceRowStart + x]
      const left = x >= channels ? pixels[targetRowStart + x - channels] : 0
      const up = y > 0 ? pixels[targetRowStart + x - rowLength] : 0
      const upLeft =
        y > 0 && x >= channels
          ? pixels[targetRowStart + x - rowLength - channels]
          : 0

      let value
      switch (filterType) {
        case 0:
          value = raw
          break
        case 1:
          value = raw + left
          break
        case 2:
          value = raw + up
          break
        case 3:
          value = raw + Math.floor((left + up) / 2)
          break
        case 4:
          value = raw + paethPredictor(left, up, upLeft)
          break
        default:
          throw new Error(`不支持的 PNG 滤镜类型：${filterType}`)
      }

      pixels[targetRowStart + x] = value & 0xff
    }
  }

  return {
    width,
    height,
    channels,
    colorType,
    pixels,
  }
}

function paethPredictor(left, up, upLeft) {
  const estimate = left + up - upLeft
  const leftDistance = Math.abs(estimate - left)
  const upDistance = Math.abs(estimate - up)
  const diagonalDistance = Math.abs(estimate - upLeft)

  if (leftDistance <= upDistance && leftDistance <= diagonalDistance) {
    return left
  }

  return upDistance <= diagonalDistance ? up : upLeft
}

function resizeSquare(image, size) {
  const output = Buffer.alloc(size * size * image.channels)
  const xScale = image.width / size
  const yScale = image.height / size

  for (let targetY = 0; targetY < size; targetY += 1) {
    const sourceY = Math.max(0, (targetY + 0.5) * yScale - 0.5)
    const y0 = Math.floor(sourceY)
    const y1 = Math.min(image.height - 1, y0 + 1)
    const yWeight = sourceY - y0

    for (let targetX = 0; targetX < size; targetX += 1) {
      const sourceX = Math.max(0, (targetX + 0.5) * xScale - 0.5)
      const x0 = Math.floor(sourceX)
      const x1 = Math.min(image.width - 1, x0 + 1)
      const xWeight = sourceX - x0

      for (let channel = 0; channel < image.channels; channel += 1) {
        const topLeft = pixelAt(image, x0, y0, channel)
        const topRight = pixelAt(image, x1, y0, channel)
        const bottomLeft = pixelAt(image, x0, y1, channel)
        const bottomRight = pixelAt(image, x1, y1, channel)
        const top = topLeft + (topRight - topLeft) * xWeight
        const bottom = bottomLeft + (bottomRight - bottomLeft) * xWeight
        const value = Math.round(top + (bottom - top) * yWeight)
        const outputIndex =
          (targetY * size + targetX) * image.channels + channel
        output[outputIndex] = value
      }
    }
  }

  return {
    ...image,
    width: size,
    height: size,
    pixels: output,
  }
}

function pixelAt(image, x, y, channel) {
  return image.pixels[
    (y * image.width + x) * image.channels + channel
  ]
}

function writePng(path, image) {
  const rowLength = image.width * image.channels
  const scanlines = Buffer.alloc((rowLength + 1) * image.height)

  for (let y = 0; y < image.height; y += 1) {
    const scanlineStart = y * (rowLength + 1)
    scanlines[scanlineStart] = 0
    image.pixels.copy(
      scanlines,
      scanlineStart + 1,
      y * rowLength,
      (y + 1) * rowLength,
    )
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(image.width, 0)
  ihdr.writeUInt32BE(image.height, 4)
  ihdr[8] = 8
  ihdr[9] = image.colorType
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  const png = Buffer.concat([
    PNG_SIGNATURE,
    createChunk('IHDR', ihdr),
    createChunk('IDAT', deflateSync(scanlines, { level: 9 })),
    createChunk('IEND', Buffer.alloc(0)),
  ])

  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, png)
}

function createChunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii')
  const chunk = Buffer.alloc(data.length + 12)
  chunk.writeUInt32BE(data.length, 0)
  typeBuffer.copy(chunk, 4)
  data.copy(chunk, 8)
  chunk.writeUInt32BE(
    crc32(Buffer.concat([typeBuffer, data])),
    data.length + 8,
  )
  return chunk
}

function crc32(data) {
  let crc = 0xffffffff

  for (const byte of data) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
  }

  return (crc ^ 0xffffffff) >>> 0
}

const projectRoot = resolve(import.meta.dirname, '..')
const sourcePath = resolve(projectRoot, 'design/app-icon-source.png')
const source = readPng(sourcePath)

if (source.width !== source.height) {
  throw new Error('图标源文件必须是正方形')
}

for (const [relativePath, size] of outputs) {
  const outputPath = resolve(projectRoot, relativePath)
  writePng(outputPath, resizeSquare(source, size))
  console.log(`已生成 ${relativePath}（${size}×${size}）`)
}
