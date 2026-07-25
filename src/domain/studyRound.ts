import {
  createKnowledgeUnits,
  type KnowledgeField,
  type KnowledgeUnit,
} from './knowledge'
import {
  generateQuestion,
  type QuestionType,
  type QuizQuestion,
  type RandomSource,
} from './quiz'
import {
  getTooEasyUnitIds,
  isDueOnLocalDate,
  type ProgressDocument,
} from './progress'
import type { ProvinceLevelRegion } from './region'

export type StudyPriority = 'due' | 'unlearned' | 'extra'
export type StudyQuestionKind = 'base' | 'retry'

export interface StudyQuestion extends QuizQuestion {
  readonly kind: StudyQuestionKind
  readonly priority: StudyPriority
}

export interface RoundAnswer {
  readonly question: StudyQuestion
  readonly selectedAnswer: string
  readonly isCorrect: boolean
}

export interface RoundStatistics {
  readonly baseQuestionCount: number
  readonly baseCorrectCount: number
  readonly baseAccuracy: number
  readonly retryQuestionCount: number
  readonly retrainedCorrectCount: number
  readonly actualAnswerCount: number
  readonly dueKnowledgeCount: number
}

function nextRandomIndex(length: number, random: RandomSource): number {
  if (length <= 0) {
    throw new Error('无法从空集合中随机选择')
  }

  const value = random()

  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new Error('随机数生成器必须返回大于等于0且小于1的有限数值')
  }

  return Math.floor(value * length)
}

function getPriority(
  unit: KnowledgeUnit,
  progress: ProgressDocument,
  now: Date,
): StudyPriority {
  const item = progress.items[unit.id]

  if (!item) {
    return 'unlearned'
  }

  return isDueOnLocalDate(item.dueAt, now) ? 'due' : 'extra'
}

function takeBalancedUnits(
  source: readonly KnowledgeUnit[],
  maximumCount: number,
  selectedFieldCounts: Record<KnowledgeField, number>,
  random: RandomSource,
): KnowledgeUnit[] {
  const remaining = [...source]
  const selected: KnowledgeUnit[] = []

  while (remaining.length > 0 && selected.length < maximumCount) {
    let preferredField: KnowledgeField

    if (selectedFieldCounts.abbreviation === selectedFieldCounts.capital) {
      preferredField =
        nextRandomIndex(2, random) === 0 ? 'abbreviation' : 'capital'
    } else {
      preferredField =
        selectedFieldCounts.abbreviation < selectedFieldCounts.capital
          ? 'abbreviation'
          : 'capital'
    }

    let candidateIndexes = remaining
      .map((unit, index) => ({ unit, index }))
      .filter(({ unit }) => unit.field === preferredField)
      .map(({ index }) => index)

    if (candidateIndexes.length === 0) {
      candidateIndexes = remaining.map((_, index) => index)
    }

    const candidateIndex =
      candidateIndexes[nextRandomIndex(candidateIndexes.length, random)] as number
    const [unit] = remaining.splice(candidateIndex, 1)

    if (!unit) {
      throw new Error('选择知识单元失败')
    }

    selected.push(unit)
    selectedFieldCounts[unit.field] += 1
  }

  return selected
}

function chooseQuestionType(
  field: KnowledgeField,
  typeCounts: Record<QuestionType, number>,
  random: RandomSource,
): QuestionType {
  const choices: readonly [QuestionType, QuestionType] =
    field === 'abbreviation'
      ? ['name-to-abbreviation', 'abbreviation-to-name']
      : ['name-to-capital', 'capital-to-name']

  if (typeCounts[choices[0]] === typeCounts[choices[1]]) {
    return choices[nextRandomIndex(2, random)] as QuestionType
  }

  return typeCounts[choices[0]] < typeCounts[choices[1]]
    ? choices[0]
    : choices[1]
}

export function generatePrioritizedQuizRound(
  regions: readonly ProvinceLevelRegion[],
  progress: ProgressDocument,
  now: Date,
  roundSize: number,
  random: RandomSource = Math.random,
  excludedUnitIds: ReadonlySet<string> = new Set(),
): StudyQuestion[] {
  if (!Number.isInteger(roundSize) || roundSize <= 0) {
    throw new Error('一轮题数必须是正整数')
  }

  const filteredIds = new Set(getTooEasyUnitIds(progress))
  const units = createKnowledgeUnits(regions).filter(
    (unit) => !filteredIds.has(unit.id) && !excludedUnitIds.has(unit.id),
  )
  const priorities: readonly StudyPriority[] = ['due', 'unlearned', 'extra']
  const selectedFieldCounts: Record<KnowledgeField, number> = {
    abbreviation: 0,
    capital: 0,
  }
  const selectedUnits: Array<{
    readonly unit: KnowledgeUnit
    readonly priority: StudyPriority
  }> = []

  for (const priority of priorities) {
    const availableSlots = roundSize - selectedUnits.length

    if (availableSlots === 0) {
      break
    }

    const matchingUnits = units.filter(
      (unit) => getPriority(unit, progress, now) === priority,
    )
    const chosenUnits = takeBalancedUnits(
      matchingUnits,
      availableSlots,
      selectedFieldCounts,
      random,
    )
    selectedUnits.push(
      ...chosenUnits.map((unit) => ({ unit, priority })),
    )
  }

  const typeCounts: Record<QuestionType, number> = {
    'name-to-abbreviation': 0,
    'name-to-capital': 0,
    'abbreviation-to-name': 0,
    'capital-to-name': 0,
  }

  return selectedUnits.map(({ unit, priority }) => {
    const type = chooseQuestionType(unit.field, typeCounts, random)
    const question = generateQuestion(type, unit.regionId, regions, random)
    typeCounts[type] += 1
    return {
      ...question,
      kind: 'base',
      priority,
    }
  })
}

export function createRetryQuestion(
  original: StudyQuestion,
  regions: readonly ProvinceLevelRegion[],
  random: RandomSource = Math.random,
): StudyQuestion {
  const retryType: QuestionType =
    original.type === 'name-to-abbreviation'
      ? 'abbreviation-to-name'
      : original.type === 'abbreviation-to-name'
        ? 'name-to-abbreviation'
        : original.type === 'name-to-capital'
          ? 'capital-to-name'
          : 'name-to-capital'
  const retry = generateQuestion(
    retryType,
    original.region.id,
    regions,
    random,
  )

  return {
    ...retry,
    id: `${retry.id}:retry`,
    kind: 'retry',
    priority: original.priority,
  }
}

export function appendRetryAtRoundEnd(
  round: readonly StudyQuestion[],
  retry: StudyQuestion,
  filteredUnitIds: readonly string[] = [],
): StudyQuestion[] {
  if (filteredUnitIds.includes(retry.knowledgeKey)) {
    return [...round]
  }

  const alreadyScheduled = round.some(
    (question) =>
      question.kind === 'retry' &&
      question.knowledgeKey === retry.knowledgeKey,
  )

  return alreadyScheduled ? [...round] : [...round, retry]
}

export function removeFilteredUnitAndRefillRound(
  round: readonly StudyQuestion[],
  currentIndex: number,
  filteredUnitId: string,
  regions: readonly ProvinceLevelRegion[],
  progress: ProgressDocument,
  now: Date,
  baseTarget: number,
  random: RandomSource = Math.random,
): StudyQuestion[] {
  const answered = round.slice(0, currentIndex)
  const remaining = round
    .slice(currentIndex + 1)
    .filter((question) => question.knowledgeKey !== filteredUnitId)
  const remainingBase = remaining.filter(({ kind }) => kind === 'base')
  const remainingRetries = remaining.filter(({ kind }) => kind === 'retry')
  const kept = [...answered, ...remainingBase, ...remainingRetries]
  const keptBaseCount = kept.filter(({ kind }) => kind === 'base').length
  const excludedUnitIds = new Set(
    kept.map((question) => question.knowledgeKey),
  )
  const replacementCount = Math.max(0, baseTarget - keptBaseCount)
  const replacements =
    replacementCount === 0
      ? []
      : generatePrioritizedQuizRound(
          regions,
          progress,
          now,
          replacementCount,
          random,
          excludedUnitIds,
        )

  return [
    ...answered,
    ...remainingBase,
    ...replacements,
    ...remainingRetries,
  ]
}

export function getRoundStatistics(
  answers: readonly RoundAnswer[],
): RoundStatistics {
  const baseAnswers = answers.filter(
    (answer) => answer.question.kind === 'base',
  )
  const retryAnswers = answers.filter(
    (answer) => answer.question.kind === 'retry',
  )
  const baseCorrectCount = baseAnswers.filter(
    (answer) => answer.isCorrect,
  ).length
  const retrainedCorrectIds = new Set(
    retryAnswers
      .filter((answer) => answer.isCorrect)
      .map((answer) => answer.question.knowledgeKey),
  )

  return {
    baseQuestionCount: baseAnswers.length,
    baseCorrectCount,
    baseAccuracy:
      baseAnswers.length === 0
        ? 0
        : Math.round((baseCorrectCount / baseAnswers.length) * 100),
    retryQuestionCount: retryAnswers.length,
    retrainedCorrectCount: retrainedCorrectIds.size,
    actualAnswerCount: answers.length,
    dueKnowledgeCount: baseAnswers.filter(
      (answer) => answer.question.priority === 'due',
    ).length,
  }
}
