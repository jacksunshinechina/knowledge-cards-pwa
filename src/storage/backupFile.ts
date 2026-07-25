import {
  createBackupFileName,
  createProgressBackup,
  MAX_BACKUP_FILE_SIZE_BYTES,
  serializeProgressBackup,
} from '../domain/backup'
import type { ProgressDocument } from '../domain/progress'
import type { ProvinceLevelRegion } from '../domain/region'

export interface DownloadAdapter {
  createJsonBlob(content: string): unknown
  createObjectUrl(blob: unknown): string
  triggerDownload(url: string, fileName: string): void
  revokeObjectUrl(url: string): void
}

export interface BackupFileLike {
  readonly size: number
  text(): Promise<string>
}

export type DownloadBackupResult =
  | {
      readonly isSuccess: true
      readonly fileName: string
      readonly message: string
    }
  | {
      readonly isSuccess: false
      readonly message: string
    }

export type ReadBackupFileResult =
  | {
      readonly isSuccess: true
      readonly text: string
      readonly size: number
    }
  | {
      readonly isSuccess: false
      readonly message: string
    }

function getBrowserDownloadAdapter(): DownloadAdapter | null {
  if (
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function' ||
    typeof document === 'undefined'
  ) {
    return null
  }

  return {
    createJsonBlob: (content) =>
      new Blob([content], { type: 'application/json;charset=utf-8' }),
    createObjectUrl: (blob) => URL.createObjectURL(blob as Blob),
    triggerDownload: (url, fileName) => {
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = fileName
      anchor.hidden = true
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
    },
    revokeObjectUrl: (url) => URL.revokeObjectURL(url),
  }
}

export function downloadProgressBackup(
  progress: ProgressDocument,
  regions: readonly ProvinceLevelRegion[],
  now = new Date(),
  adapter: DownloadAdapter | null = getBrowserDownloadAdapter(),
): DownloadBackupResult {
  if (!adapter) {
    return {
      isSuccess: false,
      message: '当前浏览器无法下载备份文件。',
    }
  }

  let objectUrl: string | null = null

  try {
    const backup = createProgressBackup(progress, regions, now)
    const content = serializeProgressBackup(backup)
    const fileName = createBackupFileName(now)
    const blob = adapter.createJsonBlob(content)
    objectUrl = adapter.createObjectUrl(blob)
    adapter.triggerDownload(objectUrl, fileName)
    return {
      isSuccess: true,
      fileName,
      message: '学习进度已导出。',
    }
  } catch {
    return {
      isSuccess: false,
      message: '导出失败，请稍后重试。',
    }
  } finally {
    if (objectUrl !== null) {
      adapter.revokeObjectUrl(objectUrl)
    }
  }
}

export async function readBackupFile(
  file: BackupFileLike,
): Promise<ReadBackupFileResult> {
  if (file.size === 0) {
    return { isSuccess: false, message: '所选文件是空文件。' }
  }

  if (file.size > MAX_BACKUP_FILE_SIZE_BYTES) {
    return {
      isSuccess: false,
      message: '备份文件超过1 MB，请选择正确的知识卡备份。',
    }
  }

  try {
    const text = await file.text()

    if (text.trim().length === 0) {
      return { isSuccess: false, message: '所选文件是空文件。' }
    }

    return { isSuccess: true, text, size: file.size }
  } catch {
    return {
      isSuccess: false,
      message: '无法读取所选文件，请重新选择。',
    }
  }
}
