import { describe, expect, it } from 'vitest'
import { regions } from '../data/regions'
import {
  createEmptyProgressDocument,
  recordStudyResult,
  setKnowledgeUnitTooEasy,
} from '../domain/progress'
import {
  loadProgress,
  PROGRESS_STORAGE_KEY,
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

function createValidDocument() {
  return recordStudyResult(createEmptyProgressDocument(now), {
    regionId: 'beijing',
    field: 'abbreviation',
    isCorrect: true,
    isRetry: false,
    now,
  }).document
}

describe('本地进度存储', () => {
  it('空存储返回空进度', () => {
    const result = loadProgress(regions, {
      storage: new MemoryStorage(),
      now,
    })

    expect(result.warning).toBeNull()
    expect(result.canSave).toBe(true)
    expect(result.document.items).toEqual({})
  })

  it('合法数据可以保存并重新读取', () => {
    const storage = new MemoryStorage()
    const document = createValidDocument()

    expect(saveProgress(document, storage).isSaved).toBe(true)
    expect(loadProgress(regions, { storage, now })).toEqual({
      document,
      warning: null,
      canSave: true,
    })
  })

  it('太简单了标记通过localStorage长期保存', () => {
    const storage = new MemoryStorage()
    const document = setKnowledgeUnitTooEasy(
      createValidDocument(),
      'beijing:abbreviation',
      true,
      now,
    )

    expect(saveProgress(document, storage).isSaved).toBe(true)
    expect(
      loadProgress(regions, { storage, now }).document.tooEasyUnitIds,
    ).toEqual(['beijing:abbreviation'])
  })

  it('损坏JSON安全回退且不删除原始数据', () => {
    const storage = new MemoryStorage()
    storage.setItem(PROGRESS_STORAGE_KEY, '{broken')

    const result = loadProgress(regions, { storage, now })

    expect(result.document.items).toEqual({})
    expect(result.canSave).toBe(false)
    expect(result.warning).toContain('已损坏')
    expect(storage.getItem(PROGRESS_STORAGE_KEY)).toBe('{broken')
  })

  it('拒绝不支持的schemaVersion', () => {
    const storage = new MemoryStorage()
    storage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({ ...createValidDocument(), schemaVersion: 2 }),
    )

    const result = loadProgress(regions, { storage, now })

    expect(result.document.items).toEqual({})
    expect(result.canSave).toBe(false)
    expect(result.warning).toContain('不受支持')
  })

  it.each([
    ['regionId', 'unknown'],
    ['field', 'name'],
    ['level', 6],
    ['dueAt', 'not-a-date'],
  ] as const)('拒绝非法进度字段 %s', (field, value) => {
    const storage = new MemoryStorage()
    const document = createValidDocument()
    const item = {
      ...document.items['beijing:abbreviation'],
      [field]: value,
    }
    storage.setItem(
      PROGRESS_STORAGE_KEY,
      JSON.stringify({
        ...document,
        items: { 'beijing:abbreviation': item },
      }),
    )

    const result = loadProgress(regions, { storage, now })

    expect(result.document.items).toEqual({})
    expect(result.canSave).toBe(false)
    expect(result.warning).toContain('不受支持')
  })

  it('写入失败不会抛错或阻断运行状态', () => {
    const failingStorage: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota')
      },
      removeItem: () => undefined,
    }

    expect(() => saveProgress(createValidDocument(), failingStorage)).not.toThrow()
    expect(saveProgress(createValidDocument(), failingStorage)).toEqual({
      isSaved: false,
      warning: '本机进度保存失败，但本轮学习可以继续。',
    })
  })

  it('没有window或可用存储时不会意外崩溃', () => {
    expect(() =>
      loadProgress(regions, { storage: null, now }),
    ).not.toThrow()
    expect(saveProgress(createValidDocument(), null).isSaved).toBe(false)
  })
})
