import { describe, expect, it } from 'vitest'
import { regions } from '../data/regions'
import {
  createEmptyProgressDocument,
  recordStudyResult,
  setKnowledgeUnitTooEasy,
} from './progress'
import {
  BACKUP_APP_ID,
  BACKUP_SCHEMA_VERSION,
  createBackupFileName,
  createBackupPreview,
  createProgressBackup,
  MAX_BACKUP_FILE_SIZE_BYTES,
  parseProgressBackup,
  serializeProgressBackup,
} from './backup'

const now = new Date('2026-07-25T06:05:00.000Z')

function createStudiedProgress() {
  return recordStudyResult(createEmptyProgressDocument(now), {
    regionId: 'sichuan',
    field: 'abbreviation',
    isCorrect: true,
    isRetry: false,
    now,
  }).document
}

function createValidBackupText() {
  return serializeProgressBackup(
    createProgressBackup(createStudiedProgress(), regions, now),
  )
}

function mutateBackup(
  mutate: (backup: Record<string, unknown>) => void,
): string {
  const backup = JSON.parse(createValidBackupText()) as Record<string, unknown>
  mutate(backup)
  return JSON.stringify(backup)
}

describe('进度备份生成', () => {
  it('空进度可以生成合法备份', () => {
    const progress = createEmptyProgressDocument(now)
    const backup = createProgressBackup(progress, regions, now)

    expect(backup.progress.items).toEqual({})
    expect(parseProgressBackup(
      serializeProgressBackup(backup),
      regions,
    ).isValid).toBe(true)
  })

  it('有学习记录时保留完整ProgressDocument', () => {
    const progress = createStudiedProgress()
    const backup = createProgressBackup(progress, regions, now)

    expect(backup.progress).toEqual(progress)
    expect(Object.keys(backup.progress.items)).toEqual([
      'sichuan:abbreviation',
    ])
  })

  it('新格式导出并导入太简单了过滤数据', () => {
    const progress = setKnowledgeUnitTooEasy(
      createStudiedProgress(),
      'sichuan:abbreviation',
      true,
      now,
    )
    const text = serializeProgressBackup(
      createProgressBackup(progress, regions, now),
    )
    const result = parseProgressBackup(text, regions)

    expect(text).toContain('"tooEasyUnitIds"')
    expect(result.isValid).toBe(true)
    if (result.isValid) {
      expect(result.backup.progress.tooEasyUnitIds).toEqual([
        'sichuan:abbreviation',
      ])
    }
  })

  it('旧备份缺少过滤字段时仍可导入为空集合', () => {
    const text = mutateBackup((backup) => {
      const progress = backup.progress as Record<string, unknown>
      delete progress.tooEasyUnitIds
    })
    const result = parseProgressBackup(text, regions)

    expect(result.isValid).toBe(true)
    if (result.isValid) {
      expect(result.backup.progress.tooEasyUnitIds).toEqual([])
    }
  })

  it('备份中的无效知识单元ID被忽略且不会崩溃', () => {
    const text = mutateBackup((backup) => {
      const progress = backup.progress as Record<string, unknown>
      progress.tooEasyUnitIds = [
        'sichuan:abbreviation',
        'unknown:capital',
      ]
    })
    const result = parseProgressBackup(text, regions)

    expect(result.isValid).toBe(true)
    if (result.isValid) {
      expect(result.backup.progress.tooEasyUnitIds).toEqual([
        'sichuan:abbreviation',
      ])
    }
  })

  it('包含正确appId、双层schemaVersion和固定导出时间', () => {
    const backup = createProgressBackup(createStudiedProgress(), regions, now)

    expect(backup).toMatchObject({
      schemaVersion: BACKUP_SCHEMA_VERSION,
      appId: BACKUP_APP_ID,
      exportedAt: now.toISOString(),
      progress: { schemaVersion: 1 },
    })
  })

  it('固定本地时间生成可重复文件名', () => {
    const localNow = new Date(2026, 6, 25, 14, 5)

    expect(createBackupFileName(localNow)).toBe(
      'knowledge-cards-progress-2026-07-25-1405.json',
    )
    expect(createBackupFileName(localNow)).toBe(
      createBackupFileName(new Date(localNow)),
    )
  })

  it('格式化JSON可重新解析且不包含页面临时状态或教材内容', () => {
    const text = createValidBackupText()
    const parsed = JSON.parse(text) as Record<string, unknown>

    expect(Object.keys(parsed)).toEqual([
      'schemaVersion',
      'appId',
      'exportedAt',
      'progress',
    ])
    expect(text).toContain('\n  "progress"')
    expect(text).not.toContain('selectedAnswer')
    expect(text).not.toContain('question')
    expect(text).not.toContain('四川省')
  })
})

describe('进度备份解析与校验', () => {
  it('合法备份通过并返回经过校验的完整进度', () => {
    const result = parseProgressBackup(createValidBackupText(), regions)

    expect(result.isValid).toBe(true)
    if (result.isValid) {
      expect(result.backup.progress).toEqual(createStudiedProgress())
    }
  })

  it.each([
    ['', 'EMPTY_FILE'],
    ['   \n', 'EMPTY_FILE'],
    ['{broken', 'INVALID_JSON'],
    ['[]', 'INVALID_TOP_LEVEL'],
  ] as const)('拒绝无效内容 %#', (text, code) => {
    const result = parseProgressBackup(text, regions)

    expect(result.isValid).toBe(false)
    if (!result.isValid) {
      expect(result.code).toBe(code)
    }
  })

  it('拒绝错误appId', () => {
    const result = parseProgressBackup(
      mutateBackup((backup) => {
        backup.appId = 'another-app'
      }),
      regions,
    )

    expect(result).toMatchObject({ isValid: false, code: 'WRONG_APP' })
  })

  it('拒绝不支持的备份版本', () => {
    const result = parseProgressBackup(
      mutateBackup((backup) => {
        backup.schemaVersion = 2
      }),
      regions,
    )

    expect(result).toMatchObject({
      isValid: false,
      code: 'UNSUPPORTED_BACKUP_VERSION',
    })
  })

  it('拒绝无效导出时间和缺失进度', () => {
    const invalidDate = parseProgressBackup(
      mutateBackup((backup) => {
        backup.exportedAt = 'yesterday'
      }),
      regions,
    )
    const missingProgress = parseProgressBackup(
      mutateBackup((backup) => {
        delete backup.progress
      }),
      regions,
    )

    expect(invalidDate).toMatchObject({
      isValid: false,
      code: 'INVALID_EXPORTED_AT',
    })
    expect(missingProgress).toMatchObject({
      isValid: false,
      code: 'MISSING_PROGRESS',
    })
  })

  it('拒绝不支持的ProgressDocument版本', () => {
    const result = parseProgressBackup(
      mutateBackup((backup) => {
        const progress = backup.progress as Record<string, unknown>
        progress.schemaVersion = 2
      }),
      regions,
    )

    expect(result).toMatchObject({
      isValid: false,
      code: 'INVALID_PROGRESS',
    })
  })

  it.each([
    ['regionId', 'unknown'],
    ['field', 'name'],
    ['level', 8],
    ['correctCount', -1],
    ['incorrectCount', 1.5],
    ['dueAt', 'not-an-iso-date'],
  ] as const)('拒绝非法进度字段 %s', (field, value) => {
    const result = parseProgressBackup(
      mutateBackup((backup) => {
        const progress = backup.progress as Record<string, unknown>
        const items = progress.items as Record<string, unknown>
        const item = items['sichuan:abbreviation'] as Record<string, unknown>
        item[field] = value
      }),
      regions,
    )

    expect(result).toMatchObject({
      isValid: false,
      code: 'INVALID_PROGRESS',
    })
    expect('backup' in result).toBe(false)
  })

  it('拒绝学习单元键与item内容不一致', () => {
    const result = parseProgressBackup(
      mutateBackup((backup) => {
        const progress = backup.progress as Record<string, unknown>
        const items = progress.items as Record<string, unknown>
        items['beijing:abbreviation'] = items['sichuan:abbreviation']
        delete items['sichuan:abbreviation']
      }),
      regions,
    )

    expect(result).toMatchObject({
      isValid: false,
      code: 'INVALID_PROGRESS',
    })
  })

  it('文件超过1 MB时在解析前拒绝', () => {
    const result = parseProgressBackup(
      createValidBackupText(),
      regions,
      MAX_BACKUP_FILE_SIZE_BYTES + 1,
    )

    expect(result).toMatchObject({
      isValid: false,
      code: 'FILE_TOO_LARGE',
    })
  })

  it('危险对象键不会进入有效数据或污染原型', () => {
    const dangerousText = createValidBackupText().replace(
      '"items": {',
      '"items": {"__proto__": {"polluted": true},',
    )
    const result = parseProgressBackup(dangerousText, regions)

    expect(result).toMatchObject({
      isValid: false,
      code: 'DANGEROUS_KEY',
    })
    expect(
      ({} as Record<string, unknown>).polluted,
    ).toBeUndefined()
  })

  it('预览分别计算导入进度和当前本机已学习数量', () => {
    const backup = createProgressBackup(
      createStudiedProgress(),
      regions,
      now,
    )
    const preview = createBackupPreview(
      backup,
      createEmptyProgressDocument(now),
      regions,
      now,
    )

    expect(preview.exportedAt).toBe(now.toISOString())
    expect(preview.importedSummary.studiedCount).toBe(1)
    expect(preview.importedSummary.unlearnedCount).toBe(67)
    expect(preview.importedSummary.filteredCount).toBe(0)
    expect(preview.currentStudiedCount).toBe(0)
  })

  it('导入预览包含太简单了数量', () => {
    const filtered = setKnowledgeUnitTooEasy(
      createStudiedProgress(),
      'sichuan:abbreviation',
      true,
      now,
    )
    const preview = createBackupPreview(
      createProgressBackup(filtered, regions, now),
      createEmptyProgressDocument(now),
      regions,
      now,
    )

    expect(preview.importedSummary.filteredCount).toBe(1)
    expect(preview.importedSummary.participatingCount).toBe(67)
  })
})
