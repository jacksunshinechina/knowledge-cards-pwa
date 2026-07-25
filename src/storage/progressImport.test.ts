import { describe, expect, it } from 'vitest'
import { regions } from '../data/regions'
import { createKnowledgeUnits } from '../domain/knowledge'
import {
  createEmptyProgressDocument,
  getProgressSummary,
  recordStudyResult,
  setKnowledgeUnitTooEasy,
} from '../domain/progress'
import { applyProgressImport } from './progressImport'
import {
  loadProgress,
  PROGRESS_STORAGE_KEY,
  replaceProgressAtomically,
  saveProgress,
  type StorageLike,
} from './progressStorage'

class MemoryStorage implements StorageLike {
  readonly values = new Map<string, string>()

  getItem(key: string) {
    return this.values.get(key) ?? null
  }

  setItem(key: string, value: string) {
    this.values.set(key, value)
  }

  removeItem(key: string) {
    this.values.delete(key)
  }
}

const now = new Date('2026-07-25T06:00:00.000Z')

function createStudiedProgress(regionId: string) {
  return recordStudyResult(createEmptyProgressDocument(now), {
    regionId,
    field: 'capital',
    isCorrect: true,
    isRetry: false,
    now,
  }).document
}

describe('安全覆盖学习进度', () => {
  it('取消导入不调用写入器且不修改当前进度', () => {
    const current = createStudiedProgress('beijing')
    const imported = createStudiedProgress('sichuan')
    let writeCount = 0

    const result = applyProgressImport(
      current,
      imported,
      false,
      () => {
        writeCount += 1
        return { isSaved: true, warning: null }
      },
    )

    expect(writeCount).toBe(0)
    expect(result.progress).toBe(current)
    expect(result.isImported).toBe(false)
  })

  it('确认成功后先保存并返回新的内存状态', () => {
    const storage = new MemoryStorage()
    const current = createStudiedProgress('beijing')
    const imported = createStudiedProgress('sichuan')
    saveProgress(current, storage)

    const result = applyProgressImport(
      current,
      imported,
      true,
      (document) => replaceProgressAtomically(document, storage),
    )

    expect(result.isImported).toBe(true)
    expect(result.progress).toBe(imported)
    expect(loadProgress(regions, { storage, now }).document).toEqual(imported)
  })

  it('导入成功后立即使用备份中的过滤状态', () => {
    const current = createStudiedProgress('beijing')
    const imported = setKnowledgeUnitTooEasy(
      createStudiedProgress('sichuan'),
      'sichuan:capital',
      true,
      now,
    )
    const result = applyProgressImport(
      current,
      imported,
      true,
      () => ({ isSaved: true, warning: null }),
    )

    expect(result.progress.tooEasyUnitIds).toEqual(['sichuan:capital'])
  })

  it('写入失败时保持当前状态并恢复原有存储数据', () => {
    const baseStorage = new MemoryStorage()
    const current = createStudiedProgress('beijing')
    const imported = createStudiedProgress('sichuan')
    saveProgress(current, baseStorage)
    let shouldFail = true
    const failingOnceStorage: StorageLike = {
      getItem: (key) => baseStorage.getItem(key),
      setItem: (key, value) => {
        baseStorage.setItem(key, value)
        if (shouldFail) {
          shouldFail = false
          throw new Error('写入中断')
        }
      },
      removeItem: (key) => baseStorage.removeItem(key),
    }

    const result = applyProgressImport(
      current,
      imported,
      true,
      (document) =>
        replaceProgressAtomically(document, failingOnceStorage),
    )

    expect(result.isImported).toBe(false)
    expect(result.progress).toBe(current)
    expect(loadProgress(regions, { storage: baseStorage, now }).document).toEqual(
      current,
    )
  })

  it('导入成功后统计摘要使用新进度', () => {
    const current = createEmptyProgressDocument(now)
    const imported = createStudiedProgress('sichuan')
    const result = applyProgressImport(
      current,
      imported,
      true,
      () => ({ isSaved: true, warning: null }),
    )
    const summary = getProgressSummary(
      result.progress,
      createKnowledgeUnits(regions),
      now,
    )

    expect(summary.studiedCount).toBe(1)
    expect(summary.unlearnedCount).toBe(67)
  })

  it('合法空进度可以明确覆盖现有记录', () => {
    const storage = new MemoryStorage()
    const current = createStudiedProgress('beijing')
    const empty = createEmptyProgressDocument(now)
    saveProgress(current, storage)

    const result = applyProgressImport(
      current,
      empty,
      true,
      (document) => replaceProgressAtomically(document, storage),
    )

    expect(result.isImported).toBe(true)
    expect(result.progress.items).toEqual({})
    expect(
      JSON.parse(storage.getItem(PROGRESS_STORAGE_KEY) ?? '').items,
    ).toEqual({})
  })
})
