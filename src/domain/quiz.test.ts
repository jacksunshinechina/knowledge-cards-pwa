import { describe, expect, it } from 'vitest'
import { regions } from '../data/regions'
import type { ProvinceLevelRegion } from './region'
import {
  DEFAULT_ROUND_SIZE,
  formatAbbreviations,
  generateQuestion,
  generateQuizRound,
  getSemanticallyCorrectOptions,
  questionTypes,
  type QuestionType,
  type RandomSource,
} from './quiz'

function createSeededRandom(seed: number): RandomSource {
  let state = seed >>> 0

  return () => {
    state = (state * 1_664_525 + 1_013_904_223) >>> 0
    return state / 4_294_967_296
  }
}

function expectValidQuestion(type: QuestionType) {
  const question = generateQuestion(
    type,
    'sichuan',
    regions,
    createSeededRandom(42),
  )

  expect(question.type).toBe(type)
  expect(question.options).toHaveLength(4)
  expect(new Set(question.options)).toHaveLength(4)
  expect(question.options).toContain(question.correctAnswer)
  expect(getSemanticallyCorrectOptions(question, regions)).toEqual([
    question.correctAnswer,
  ])
}

describe('四选一出题', () => {
  it.each(questionTypes)('正确生成题型 %s', (type) => {
    expectValidQuestion(type)
  })

  it('所有生成题均有四个不同选项且只有一个语义正确答案', () => {
    for (const type of questionTypes) {
      for (const region of regions) {
        const question = generateQuestion(
          type,
          region.id,
          regions,
          createSeededRandom(region.id.length * 97),
        )

        expect(question.options).toHaveLength(4)
        expect(new Set(question.options)).toHaveLength(4)
        expect(question.options).toContain(question.correctAnswer)
        expect(getSemanticallyCorrectOptions(question, regions)).toEqual([
          question.correctAnswer,
        ])
      }
    }
  })

  it('多简称作为一个选项显示', () => {
    const question = generateQuestion(
      'name-to-abbreviation',
      'sichuan',
      regions,
      createSeededRandom(7),
    )

    expect(question.correctAnswer).toBe('川 / 蜀')
    expect(formatAbbreviations(question.region.abbreviations)).toBe('川 / 蜀')
  })

  it('每一个教材常见简称都能单独生成反向题', () => {
    for (const region of regions) {
      for (const abbreviation of region.abbreviations) {
        const question = generateQuestion(
          'abbreviation-to-name',
          region.id,
          regions,
          createSeededRandom(11),
          abbreviation,
        )

        expect(question.prompt).toBe(abbreviation)
        expect(question.correctAnswer).toBe(region.name)
        expect(getSemanticallyCorrectOptions(question, regions)).toEqual([
          region.name,
        ])
      }
    }
  })

  it('拒绝省级行政中心存在歧义的反向题', () => {
    const ambiguousRegions: ProvinceLevelRegion[] = regions.map((region) => ({
      ...region,
      abbreviations: [...region.abbreviations],
      capital: region.id === 'tianjin' ? '北京' : region.capital,
    }))

    expect(() =>
      generateQuestion(
        'capital-to-name',
        'beijing',
        ambiguousRegions,
        createSeededRandom(3),
      ),
    ).toThrow('对应多个行政区')

    const round = generateQuizRound(
      ambiguousRegions,
      DEFAULT_ROUND_SIZE,
      createSeededRandom(19),
    )
    const reverseCapitalPrompts = round
      .filter((question) => question.type === 'capital-to-name')
      .map((question) => question.prompt)

    expect(reverseCapitalPrompts).not.toContain('北京')
  })

  it('相同固定随机源生成可重复结果', () => {
    const firstRound = generateQuizRound(
      regions,
      DEFAULT_ROUND_SIZE,
      createSeededRandom(2026),
    )
    const secondRound = generateQuizRound(
      regions,
      DEFAULT_ROUND_SIZE,
      createSeededRandom(2026),
    )

    expect(secondRound).toEqual(firstRound)
  })
})

describe('一轮练习生成', () => {
  it('默认生成10题且四种题型分布基本均衡', () => {
    const round = generateQuizRound(
      regions,
      undefined,
      createSeededRandom(88),
    )
    const counts = questionTypes.map(
      (type) => round.filter((question) => question.type === type).length,
    )

    expect(round).toHaveLength(DEFAULT_ROUND_SIZE)
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1)
    expect(counts.reduce((total, count) => total + count, 0)).toBe(
      DEFAULT_ROUND_SIZE,
    )
  })

  it('一轮内不重复同一个行政区与知识字段', () => {
    const round = generateQuizRound(
      regions,
      DEFAULT_ROUND_SIZE,
      createSeededRandom(99),
    )
    const knowledgeKeys = round.map((question) => question.knowledgeKey)

    expect(new Set(knowledgeKeys)).toHaveLength(round.length)
  })

  it('一轮内每道题都满足选项与语义唯一性约束', () => {
    const round = generateQuizRound(
      regions,
      DEFAULT_ROUND_SIZE,
      createSeededRandom(120),
    )

    for (const question of round) {
      expect(question.options).toHaveLength(4)
      expect(new Set(question.options)).toHaveLength(4)
      expect(question.options).toContain(question.correctAnswer)
      expect(getSemanticallyCorrectOptions(question, regions)).toEqual([
        question.correctAnswer,
      ])
    }
  })
})
