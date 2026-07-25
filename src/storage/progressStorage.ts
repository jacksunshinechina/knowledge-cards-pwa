import type { ProvinceLevelRegion } from '../domain/region'
import {
  createEmptyProgressDocument,
  validateProgressDocument,
  type ProgressDocument,
} from '../domain/progress'

export const PROGRESS_STORAGE_KEY = 'knowledge-cards:progress:v1'

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface LoadProgressResult {
  readonly document: ProgressDocument
  readonly warning: string | null
  readonly canSave: boolean
}

export interface SaveProgressResult {
  readonly isSaved: boolean
  readonly warning: string | null
}

function getBrowserStorage(): StorageLike | null {
  if (typeof window === 'undefined') {
    return null
  }

  try {
    return window.localStorage
  } catch {
    return null
  }
}

function resolveStorage(storage: StorageLike | null | undefined) {
  return storage === undefined ? getBrowserStorage() : storage
}

export function loadProgress(
  regions: readonly ProvinceLevelRegion[],
  options: {
    readonly storage?: StorageLike | null
    readonly now?: Date
  } = {},
): LoadProgressResult {
  const emptyDocument = createEmptyProgressDocument(options.now)
  const storage = resolveStorage(options.storage)

  if (!storage) {
    return {
      document: emptyDocument,
      canSave: false,
      warning:
        typeof window === 'undefined'
          ? null
          : '无法读取本机学习进度，本次学习仍可继续。',
    }
  }

  let storedValue: string | null

  try {
    storedValue = storage.getItem(PROGRESS_STORAGE_KEY)
  } catch {
    return {
      document: emptyDocument,
      canSave: false,
      warning: '读取本机学习进度失败，已使用空进度继续。',
    }
  }

  if (storedValue === null) {
    return { document: emptyDocument, warning: null, canSave: true }
  }

  let parsedValue: unknown

  try {
    parsedValue = JSON.parse(storedValue)
  } catch {
    return {
      document: emptyDocument,
      canSave: false,
      warning: '本机学习进度文件已损坏，已安全使用空进度；原数据未被删除。',
    }
  }

  const validation = validateProgressDocument(parsedValue, regions)

  if (!validation.isValid) {
    return {
      document: emptyDocument,
      canSave: false,
      warning: '本机学习进度格式不受支持，已安全使用空进度；原数据未被删除。',
    }
  }

  return {
    document: validation.document,
    warning: null,
    canSave: true,
  }
}

export function saveProgress(
  document: ProgressDocument,
  storage?: StorageLike | null,
): SaveProgressResult {
  const resolvedStorage = resolveStorage(storage)

  if (!resolvedStorage) {
    return {
      isSaved: false,
      warning: '暂时无法保存到本机，但本轮学习可以继续。',
    }
  }

  try {
    resolvedStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(document))
    return { isSaved: true, warning: null }
  } catch {
    return {
      isSaved: false,
      warning: '本机进度保存失败，但本轮学习可以继续。',
    }
  }
}

export function replaceProgressAtomically(
  document: ProgressDocument,
  storage?: StorageLike | null,
): SaveProgressResult {
  const resolvedStorage = resolveStorage(storage)

  if (!resolvedStorage) {
    return {
      isSaved: false,
      warning: '浏览器无法保存导入的学习进度。',
    }
  }

  let previousValue: string | null

  try {
    previousValue = resolvedStorage.getItem(PROGRESS_STORAGE_KEY)
  } catch {
    return {
      isSaved: false,
      warning: '无法读取当前本机进度，导入已取消。',
    }
  }

  const nextValue = JSON.stringify(document)

  try {
    resolvedStorage.setItem(PROGRESS_STORAGE_KEY, nextValue)

    if (resolvedStorage.getItem(PROGRESS_STORAGE_KEY) !== nextValue) {
      throw new Error('写入后校验失败')
    }

    return { isSaved: true, warning: null }
  } catch {
    try {
      if (previousValue === null) {
        resolvedStorage.removeItem(PROGRESS_STORAGE_KEY)
      } else {
        resolvedStorage.setItem(PROGRESS_STORAGE_KEY, previousValue)
      }
    } catch {
      return {
        isSaved: false,
        warning: '导入写入失败，且无法确认旧进度是否完整，请勿刷新页面。',
      }
    }

    return {
      isSaved: false,
      warning: '导入写入失败，原有学习进度已保留。',
    }
  }
}
