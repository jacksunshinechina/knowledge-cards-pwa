import { describe, expect, it } from 'vitest'
import { regions } from '../data/regions'
import {
  createKnowledgeUnits,
  type KnowledgeField,
} from './knowledge'
import {
  addLocalCalendarDays,
  createEmptyProgressDocument,
  setKnowledgeUnitTooEasy,
  type ProgressDocument,
  type ProgressItem,
} from './progress'
import type { RandomSource } from './quiz'
import {
  appendRetryAtRoundEnd,
  createRetryQuestion,
  generatePrioritizedQuizRound,
  getRoundStatistics,
  removeFilteredUnitAndRefillRound,
  type RoundAnswer,
} from './studyRound'

function createSeededRandom(seed: number): RandomSource {
  let state = seed >>> 0
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0
    return state / 4_294_967_296
  }
}

const now = new Date(2026, 6, 25, 12, 0, 0, 0)

function makeItem(
  regionId: string,
  field: KnowledgeField,
  dueAt: string,
): ProgressItem {
  return {
    regionId,
    field,
    level: 1,
    dueAt,
    correctCount: 1,
    incorrectCount: 0,
    firstStudiedAt: now.toISOString(),
    lastStudiedAt: now.toISOString(),
  }
}

function createDocument(
  entries: readonly [string, ProgressItem][],
): ProgressDocument {
  return {
    schemaVersion: 1,
    updatedAt: now.toISOString(),
    items: Object.fromEntries(entries),
  }
}

describe('长期进度优先选题', () => {
  it('到期知识点优先于未学习知识点', () => {
    const units = createKnowledgeUnits(regions)
    const dueUnits = units.slice(0, 4)
    const progress = createDocument(
      dueUnits.map((unit) => [
        unit.id,
        makeItem(unit.regionId, unit.field, addLocalCalendarDays(now, 0)),
      ]),
    )
    const round = generatePrioritizedQuizRound(
      regions,
      progress,
      now,
      10,
      createSeededRandom(1),
    )

    expect(round.slice(0, 4).every((question) => question.priority === 'due')).toBe(true)
    expect(round.slice(4).every((question) => question.priority === 'unlearned')).toBe(true)
  })

  it('未学习知识点优先于未到期知识点，并能用低优先级补足10题', () => {
    const units = createKnowledgeUnits(regions)
    const unlearnedIds = new Set(units.slice(0, 3).map((unit) => unit.id))
    const progress = createDocument(
      units
        .filter((unit) => !unlearnedIds.has(unit.id))
        .map((unit) => [
          unit.id,
          makeItem(unit.regionId, unit.field, addLocalCalendarDays(now, 10)),
        ]),
    )
    const round = generatePrioritizedQuizRound(
      regions,
      progress,
      now,
      10,
      createSeededRandom(2),
    )

    expect(round.slice(0, 3).every((question) => question.priority === 'unlearned')).toBe(true)
    expect(round.slice(3).every((question) => question.priority === 'extra')).toBe(true)
  })

  it('10题内不重复知识单元且两个知识字段尽量均衡', () => {
    const round = generatePrioritizedQuizRound(
      regions,
      createEmptyProgressDocument(now),
      now,
      10,
      createSeededRandom(3),
    )
    const knowledgeKeys = round.map((question) => question.knowledgeKey)
    const fieldCounts = {
      abbreviation: round.filter(
        (question) => question.knowledgeField === 'abbreviation',
      ).length,
      capital: round.filter(
        (question) => question.knowledgeField === 'capital',
      ).length,
    }

    expect(new Set(knowledgeKeys)).toHaveLength(10)
    expect(Math.abs(fieldCounts.abbreviation - fieldCounts.capital)).toBeLessThanOrEqual(1)
  })

  it('固定随机源生成可重复结果', () => {
    const progress = createEmptyProgressDocument(now)
    const first = generatePrioritizedQuizRound(
      regions,
      progress,
      now,
      10,
      createSeededRandom(2026),
    )
    const second = generatePrioritizedQuizRound(
      regions,
      progress,
      now,
      10,
      createSeededRandom(2026),
    )

    expect(second).toEqual(first)
  })

  it('过滤知识单元后不进入新学习、到期复习或补足候选池', () => {
    const dueItem = makeItem(
      'beijing',
      'abbreviation',
      addLocalCalendarDays(now, 0),
    )
    let progress = createDocument([
      ['beijing:abbreviation', dueItem],
    ])
    progress = {
      ...progress,
      tooEasyUnitIds: [
        'beijing:abbreviation',
        'tianjin:capital',
        'hebei:abbreviation',
      ],
    }
    const round = generatePrioritizedQuizRound(
      regions,
      progress,
      now,
      68,
      createSeededRandom(8),
    )
    const keys = new Set(round.map(({ knowledgeKey }) => knowledgeKey))

    expect(round).toHaveLength(65)
    expect(keys.has('beijing:abbreviation')).toBe(false)
    expect(keys.has('tianjin:capital')).toBe(false)
    expect(keys.has('hebei:abbreviation')).toBe(false)
    expect(round.some(({ priority }) => priority === 'due')).toBe(false)
  })

  it('同一知识单元的正向和反向题共享过滤状态，恢复后重新参与调度', () => {
    const allUnitIds = createKnowledgeUnits(regions).map(({ id }) => id)
    let progress = createEmptyProgressDocument(now)

    for (const unitId of allUnitIds) {
      if (unitId !== 'sichuan:abbreviation') {
        progress = setKnowledgeUnitTooEasy(progress, unitId, true, now)
      }
    }

    const onlyRound = generatePrioritizedQuizRound(
      regions,
      progress,
      now,
      10,
      createSeededRandom(9),
    )
    const restored = setKnowledgeUnitTooEasy(
      progress,
      'beijing:capital',
      false,
      now,
    )
    const restoredRound = generatePrioritizedQuizRound(
      regions,
      restored,
      now,
      10,
      createSeededRandom(9),
    )

    expect(onlyRound).toHaveLength(1)
    expect(onlyRound[0]?.knowledgeKey).toBe('sichuan:abbreviation')
    expect([
      'name-to-abbreviation',
      'abbreviation-to-name',
    ]).toContain(onlyRound[0]?.type)
    expect(restoredRound.map(({ knowledgeKey }) => knowledgeKey)).toContain(
      'beijing:capital',
    )
  })

  it('全部知识单元过滤时返回空轮次而不抛错或循环', () => {
    const progress = {
      ...createEmptyProgressDocument(now),
      tooEasyUnitIds: createKnowledgeUnits(regions).map(({ id }) => id),
    }

    expect(
      generatePrioritizedQuizRound(
        regions,
        progress,
        now,
        10,
        createSeededRandom(10),
      ),
    ).toEqual([])
  })
})

describe('错题重练与统计', () => {
  it('错题重练追加在轮次末尾且同一知识点只安排一次', () => {
    const baseRound = generatePrioritizedQuizRound(
      regions,
      createEmptyProgressDocument(now),
      now,
      10,
      createSeededRandom(4),
    )
    const retry = createRetryQuestion(
      baseRound[0]!,
      regions,
      createSeededRandom(5),
    )
    const withRetry = appendRetryAtRoundEnd(baseRound, retry)
    const withoutDuplicate = appendRetryAtRoundEnd(withRetry, retry)

    expect(withRetry).toHaveLength(11)
    expect(withRetry[10]).toEqual(retry)
    expect(withoutDuplicate).toHaveLength(11)
    expect(
      withRetry.findIndex((question) => question.id === retry.id) - 0,
    ).toBeGreaterThanOrEqual(3)
  })

  it('已过滤知识单元不会加入错题重练', () => {
    const baseRound = generatePrioritizedQuizRound(
      regions,
      createEmptyProgressDocument(now),
      now,
      10,
      createSeededRandom(11),
    )
    const retry = createRetryQuestion(
      baseRound[0]!,
      regions,
      createSeededRandom(12),
    )

    expect(
      appendRetryAtRoundEnd(baseRound, retry, [retry.knowledgeKey]),
    ).toEqual(baseRound)
  })

  it('学习中标记后移除同知识单元后续题，并补足其他基础题', () => {
    const progress = createEmptyProgressDocument(now)
    const baseRound = generatePrioritizedQuizRound(
      regions,
      progress,
      now,
      10,
      createSeededRandom(13),
    )
    const retry = createRetryQuestion(
      baseRound[2]!,
      regions,
      createSeededRandom(14),
    )
    const withRetry = appendRetryAtRoundEnd(baseRound, retry)
    const filteredProgress = setKnowledgeUnitTooEasy(
      progress,
      baseRound[2]!.knowledgeKey,
      true,
      now,
    )
    const rebuilt = removeFilteredUnitAndRefillRound(
      withRetry,
      2,
      baseRound[2]!.knowledgeKey,
      regions,
      filteredProgress,
      now,
      10,
      createSeededRandom(15),
    )

    expect(rebuilt).toHaveLength(10)
    expect(
      rebuilt.slice(2).some(
        ({ knowledgeKey }) => knowledgeKey === baseRound[2]!.knowledgeKey,
      ),
    ).toBe(false)
    expect(new Set(rebuilt.map(({ knowledgeKey }) => knowledgeKey))).toHaveLength(10)
  })

  it('最后一题被标记且没有补题时队列正常结束', () => {
    const onlyUnitId = 'sichuan:abbreviation'
    const filteredIds = createKnowledgeUnits(regions)
      .map(({ id }) => id)
      .filter((id) => id !== onlyUnitId)
    const progress = {
      ...createEmptyProgressDocument(now),
      tooEasyUnitIds: filteredIds,
    }
    const round = generatePrioritizedQuizRound(
      regions,
      progress,
      now,
      10,
      createSeededRandom(16),
    )
    const nextProgress = setKnowledgeUnitTooEasy(
      progress,
      onlyUnitId,
      true,
      now,
    )

    expect(
      removeFilteredUnitAndRefillRound(
        round,
        0,
        onlyUnitId,
        regions,
        nextProgress,
        now,
        10,
        createSeededRandom(17),
      ),
    ).toEqual([])
  })

  it('基础题和重练题统计完全分离', () => {
    const baseRound = generatePrioritizedQuizRound(
      regions,
      createEmptyProgressDocument(now),
      now,
      10,
      createSeededRandom(6),
    )
    const retry = createRetryQuestion(
      baseRound[0]!,
      regions,
      createSeededRandom(7),
    )
    const answers: RoundAnswer[] = baseRound.map((question, index) => ({
      question,
      selectedAnswer: index < 6 ? question.correctAnswer : '错误答案',
      isCorrect: index < 6,
    }))
    answers.push({
      question: retry,
      selectedAnswer: retry.correctAnswer,
      isCorrect: true,
    })

    expect(getRoundStatistics(answers)).toEqual({
      baseQuestionCount: 10,
      baseCorrectCount: 6,
      baseAccuracy: 60,
      retryQuestionCount: 1,
      retrainedCorrectCount: 1,
      actualAnswerCount: 11,
      dueKnowledgeCount: 0,
    })
  })
})
