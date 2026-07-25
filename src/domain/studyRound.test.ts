import { describe, expect, it } from 'vitest'
import { regions } from '../data/regions'
import {
  createKnowledgeUnits,
  type KnowledgeField,
} from './knowledge'
import {
  addLocalCalendarDays,
  createEmptyProgressDocument,
  type ProgressDocument,
  type ProgressItem,
} from './progress'
import type { RandomSource } from './quiz'
import {
  appendRetryAtRoundEnd,
  createRetryQuestion,
  generatePrioritizedQuizRound,
  getRoundStatistics,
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
