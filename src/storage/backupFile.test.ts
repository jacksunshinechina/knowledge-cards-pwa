import { describe, expect, it } from 'vitest'
import { regions } from '../data/regions'
import { createEmptyProgressDocument } from '../domain/progress'
import {
  downloadProgressBackup,
  readBackupFile,
  type DownloadAdapter,
} from './backupFile'

const now = new Date(2026, 6, 25, 14, 5)

describe('浏览器备份文件适配', () => {
  it('下载使用正确JSON、文件名并释放对象URL', () => {
    let blobContent = ''
    let downloadedUrl = ''
    let downloadedName = ''
    const revokedUrls: string[] = []
    const adapter: DownloadAdapter = {
      createJsonBlob: (content) => {
        blobContent = content
        return { content }
      },
      createObjectUrl: () => 'blob:test-url',
      triggerDownload: (url, fileName) => {
        downloadedUrl = url
        downloadedName = fileName
      },
      revokeObjectUrl: (url) => revokedUrls.push(url),
    }

    const result = downloadProgressBackup(
      createEmptyProgressDocument(now),
      regions,
      now,
      adapter,
    )

    expect(result.isSuccess).toBe(true)
    expect(downloadedUrl).toBe('blob:test-url')
    expect(downloadedName).toBe(
      'knowledge-cards-progress-2026-07-25-1405.json',
    )
    expect(JSON.parse(blobContent)).toMatchObject({
      appId: 'knowledge-cards-pwa',
      progress: { items: {} },
    })
    expect(revokedUrls).toEqual(['blob:test-url'])
  })

  it('触发下载失败时仍释放对象URL并返回可处理错误', () => {
    const revokedUrls: string[] = []
    const adapter: DownloadAdapter = {
      createJsonBlob: () => ({}),
      createObjectUrl: () => 'blob:failed',
      triggerDownload: () => {
        throw new Error('download failed')
      },
      revokeObjectUrl: (url) => revokedUrls.push(url),
    }

    const result = downloadProgressBackup(
      createEmptyProgressDocument(now),
      regions,
      now,
      adapter,
    )

    expect(result.isSuccess).toBe(false)
    expect(revokedUrls).toEqual(['blob:failed'])
  })

  it('下载API不可用时返回错误而不抛异常', () => {
    expect(
      downloadProgressBackup(
        createEmptyProgressDocument(now),
        regions,
        now,
        null,
      ),
    ).toEqual({
      isSuccess: false,
      message: '当前浏览器无法下载备份文件。',
    })
  })

  it('文件读取成功返回文本和实际大小', async () => {
    await expect(
      readBackupFile({
        size: 12,
        text: async () => '{"ok":true}',
      }),
    ).resolves.toEqual({
      isSuccess: true,
      text: '{"ok":true}',
      size: 12,
    })
  })

  it('文件读取错误不会产生未处理异常', async () => {
    await expect(
      readBackupFile({
        size: 12,
        text: async () => {
          throw new Error('read failed')
        },
      }),
    ).resolves.toEqual({
      isSuccess: false,
      message: '无法读取所选文件，请重新选择。',
    })
  })

  it('空文件和超大文件在读取前被拒绝', async () => {
    const shouldNotRead = () => Promise.reject(new Error('不应读取'))

    await expect(
      readBackupFile({ size: 0, text: shouldNotRead }),
    ).resolves.toMatchObject({ isSuccess: false })
    await expect(
      readBackupFile({ size: 1_048_577, text: shouldNotRead }),
    ).resolves.toMatchObject({ isSuccess: false })
  })
})
