import { describe, expect, it } from 'vitest'
import { regions } from '../data/regions'
import { createKnowledgeUnits } from './knowledge'
import {
  addLocalCalendarDays,
  createEmptyProgressDocument,
  daysUntilDue,
  getProgressSummary,
  getTooEasyUnitIds,
  isDueOnLocalDate,
  recordStudyResult,
  restoreAllTooEasyKnowledgeUnits,
  setKnowledgeUnitTooEasy,
  validateProgressDocument,
  type ProgressDocument,
  type ProgressItem,
} from './progress'

function localDate(
  year: number,
  month: number,
  day: number,
  hour = 12,
): Date {
  return new Date(year, month - 1, day, hour, 0, 0, 0)
}

function expectLocalDate(
  iso: string,
  year: number,
  month: number,
  day: number,
) {
  const value = new Date(iso)
  expect([
    value.getFullYear(),
    value.getMonth() + 1,
    value.getDate(),
  ]).toEqual([year, month, day])
}

function answer(
  document: ProgressDocument,
  now: Date,
  isCorrect: boolean,
  isRetry = false,
) {
  return recordStudyResult(document, {
    regionId: 'beijing',
    field: 'abbreviation',
    isCorrect,
    isRetry,
    now,
  })
}

describe('Leitner复习调度', () => {
  it('首次答对进入第1级并安排1个本地日历日后复习', () => {
    const result = answer(
      createEmptyProgressDocument(localDate(2026, 1, 10)),
      localDate(2026, 1, 10, 23),
      true,
    )

    expect(result.item.level).toBe(1)
    expectLocalDate(result.item.dueAt, 2026, 1, 11)
    expect(result.item.correctCount).toBe(1)
    expect(result.item.incorrectCount).toBe(0)
  })

  it('跨轮答对按1、3、7、14、30天逐级升级', () => {
    let document = createEmptyProgressDocument(localDate(2026, 1, 1))
    const expectedDueDates = [
      [2026, 1, 2],
      [2026, 1, 5],
      [2026, 1, 10],
      [2026, 1, 18],
      [2026, 2, 4],
    ] as const

    for (let level = 1; level <= 5; level += 1) {
      const result = answer(
        document,
        localDate(2026, 1, level),
        true,
      )
      document = result.document
      expect(result.item.level).toBe(level)
      const expectedDueDate = expectedDueDates[level - 1]!
      expectLocalDate(
        result.item.dueAt,
        expectedDueDate[0],
        expectedDueDate[1],
        expectedDueDate[2],
      )
    }
  })

  it('第5级再次答对保持第5级并顺延30天', () => {
    const item: ProgressItem = {
      regionId: 'beijing',
      field: 'abbreviation',
      level: 5,
      dueAt: addLocalCalendarDays(localDate(2026, 4, 1), 30),
      correctCount: 5,
      incorrectCount: 0,
      firstStudiedAt: localDate(2026, 1, 1).toISOString(),
      lastStudiedAt: localDate(2026, 4, 1).toISOString(),
    }
    const document: ProgressDocument = {
      schemaVersion: 1,
      updatedAt: item.lastStudiedAt,
      items: { 'beijing:abbreviation': item },
    }

    const result = answer(document, localDate(2026, 12, 15), true)

    expect(result.item.level).toBe(5)
    expectLocalDate(result.item.dueAt, 2027, 1, 14)
  })

  it('任意等级答错回到第1级并安排1天后复习', () => {
    let document = createEmptyProgressDocument(localDate(2026, 5, 1))

    for (let index = 0; index < 4; index += 1) {
      document = answer(
        document,
        localDate(2026, 5, index + 1),
        true,
      ).document
    }

    const result = answer(document, localDate(2026, 5, 20), false)

    expect(result.item.level).toBe(1)
    expectLocalDate(result.item.dueAt, 2026, 5, 21)
    expect(result.item.incorrectCount).toBe(1)
  })

  it('同一轮重练只更新统计，不再次升级或改写到期日', () => {
    const baseResult = answer(
      createEmptyProgressDocument(localDate(2026, 6, 1)),
      localDate(2026, 6, 1),
      false,
    )
    const retryResult = answer(
      baseResult.document,
      localDate(2026, 6, 1, 13),
      true,
      true,
    )

    expect(baseResult.item.level).toBe(1)
    expect(retryResult.item.level).toBe(1)
    expect(retryResult.item.dueAt).toBe(baseResult.item.dueAt)
    expect(retryResult.item.correctCount).toBe(1)
    expect(retryResult.item.incorrectCount).toBe(1)
  })

  it('同一轮基础题最多升级一次，随后重练答对不再连升', () => {
    let document = createEmptyProgressDocument(localDate(2026, 6, 1))

    for (let level = 1; level <= 2; level += 1) {
      document = answer(
        document,
        localDate(2026, 6, level),
        true,
      ).document
    }

    const baseResult = answer(
      document,
      localDate(2026, 6, 10),
      true,
    )
    const retryResult = answer(
      baseResult.document,
      localDate(2026, 6, 10, 13),
      true,
      true,
    )

    expect(baseResult.item.level).toBe(3)
    expect(retryResult.item.level).toBe(3)
    expect(retryResult.item.dueAt).toBe(baseResult.item.dueAt)
  })

  it('固定now产生固定结果，跨月和跨年日历计算正确', () => {
    const now = localDate(2026, 12, 31, 23)
    const first = answer(createEmptyProgressDocument(now), now, true)
    const second = answer(createEmptyProgressDocument(now), now, true)

    expect(second).toEqual(first)
    expectLocalDate(first.item.dueAt, 2027, 1, 1)
    expectLocalDate(addLocalCalendarDays(localDate(2026, 1, 30), 3), 2026, 2, 2)
  })
})

describe('本地日期和长期摘要', () => {
  it('dueAt等于当前本地日期时视为到期', () => {
    const dueAt = addLocalCalendarDays(localDate(2026, 7, 10), 1)

    expect(isDueOnLocalDate(dueAt, localDate(2026, 7, 11, 23))).toBe(true)
    expect(isDueOnLocalDate(dueAt, localDate(2026, 7, 10, 23))).toBe(false)
  })

  it('系统时间向后调整时剩余天数不会为负数', () => {
    const dueAt = addLocalCalendarDays(localDate(2026, 7, 10), 1)

    expect(daysUntilDue(dueAt, localDate(2026, 8, 1))).toBe(0)
    expect(daysUntilDue(dueAt, localDate(2026, 7, 1))).toBe(10)
  })

  it('正确统计68个学习单元和稳定掌握度', () => {
    const units = createKnowledgeUnits(regions)
    const firstItem: ProgressItem = {
      regionId: 'beijing',
      field: 'abbreviation',
      level: 5,
      dueAt: addLocalCalendarDays(localDate(2026, 1, 1), 0),
      correctCount: 5,
      incorrectCount: 0,
      firstStudiedAt: localDate(2025, 1, 1).toISOString(),
      lastStudiedAt: localDate(2026, 1, 1).toISOString(),
    }
    const secondItem: ProgressItem = {
      ...firstItem,
      regionId: 'tianjin',
      field: 'capital',
      level: 1,
      dueAt: addLocalCalendarDays(localDate(2026, 2, 1), 1),
    }
    const document: ProgressDocument = {
      schemaVersion: 1,
      updatedAt: localDate(2026, 1, 1).toISOString(),
      items: {
        'beijing:abbreviation': firstItem,
        'tianjin:capital': secondItem,
      },
    }

    const summary = getProgressSummary(
      document,
      units,
      localDate(2026, 1, 2),
    )

    expect(units).toHaveLength(68)
    expect(summary).toEqual({
      totalCount: 68,
      filteredCount: 0,
      participatingCount: 68,
      dueCount: 1,
      unlearnedCount: 66,
      studiedCount: 2,
      masteredCount: 1,
      masteryPercent: 2,
    })
  })

  it('过滤知识点后按参与学习数量计算统计和掌握度', () => {
    const units = createKnowledgeUnits(regions)
    let document = answer(
      createEmptyProgressDocument(localDate(2026, 1, 1)),
      localDate(2026, 1, 1),
      true,
    ).document

    document = setKnowledgeUnitTooEasy(
      document,
      'beijing:abbreviation',
      true,
      localDate(2026, 1, 2),
    )
    document = setKnowledgeUnitTooEasy(
      document,
      'tianjin:capital',
      true,
      localDate(2026, 1, 2),
    )

    expect(getProgressSummary(document, units, localDate(2026, 1, 2))).toEqual({
      totalCount: 68,
      filteredCount: 2,
      participatingCount: 66,
      dueCount: 0,
      unlearnedCount: 66,
      studiedCount: 0,
      masteredCount: 0,
      masteryPercent: 0,
    })
  })

  it('单项和全部恢复都保留原有Leitner记录', () => {
    const studied = answer(
      createEmptyProgressDocument(localDate(2026, 2, 1)),
      localDate(2026, 2, 1),
      true,
    ).document
    const filtered = setKnowledgeUnitTooEasy(
      studied,
      'beijing:abbreviation',
      true,
      localDate(2026, 2, 2),
    )
    const restored = setKnowledgeUnitTooEasy(
      filtered,
      'beijing:abbreviation',
      false,
      localDate(2026, 2, 3),
    )
    const restoredAll = restoreAllTooEasyKnowledgeUnits(
      filtered,
      localDate(2026, 2, 3),
    )

    expect(getTooEasyUnitIds(restored)).toEqual([])
    expect(getTooEasyUnitIds(restoredAll)).toEqual([])
    expect(restored.items).toEqual(studied.items)
    expect(restoredAll.items).toEqual(studied.items)
  })

  it('旧进度缺少过滤字段时兼容，无效知识单元ID被安全忽略', () => {
    const oldDocument = {
      schemaVersion: 1,
      updatedAt: localDate(2026, 3, 1).toISOString(),
      items: {},
    }
    const oldResult = validateProgressDocument(oldDocument, regions)
    const invalidResult = validateProgressDocument(
      {
        ...oldDocument,
        tooEasyUnitIds: [
          'beijing:capital',
          'missing:capital',
          'beijing:capital',
        ],
      },
      regions,
    )

    expect(oldResult.isValid).toBe(true)
    expect(invalidResult.isValid).toBe(true)
    if (oldResult.isValid && invalidResult.isValid) {
      expect(oldResult.document.tooEasyUnitIds).toEqual([])
      expect(invalidResult.document.tooEasyUnitIds).toEqual([
        'beijing:capital',
      ])
    }
  })
})
