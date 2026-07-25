import type { ProvinceLevelRegion } from './region'

export const questionTypes = [
  'name-to-abbreviation',
  'name-to-capital',
  'abbreviation-to-name',
  'capital-to-name',
] as const

export type QuestionType = (typeof questionTypes)[number]
export type KnowledgeField = 'abbreviations' | 'capital'
export type RandomSource = () => number

export interface QuizQuestion {
  readonly id: string
  readonly type: QuestionType
  readonly knowledgeField: KnowledgeField
  readonly knowledgeKey: string
  readonly prompt: string
  readonly instruction: string
  readonly options: readonly string[]
  readonly correctAnswer: string
  readonly region: ProvinceLevelRegion
}

interface QuestionCandidate {
  readonly type: QuestionType
  readonly region: ProvinceLevelRegion
  readonly promptVariant?: string
}

const questionInstructions: Record<QuestionType, string> = {
  'name-to-abbreviation': '请选择这个行政区的简称',
  'name-to-capital': '请选择这个行政区的省级行政中心',
  'abbreviation-to-name': '请选择这个简称对应的行政区',
  'capital-to-name': '请选择以这里为省级行政中心的行政区',
}

export const DEFAULT_ROUND_SIZE = 10

export function formatAbbreviations(
  abbreviations: readonly string[],
): string {
  return abbreviations.join(' / ')
}

export function getKnowledgeField(type: QuestionType): KnowledgeField {
  return type === 'name-to-abbreviation' ||
    type === 'abbreviation-to-name'
    ? 'abbreviations'
    : 'capital'
}

export function getKnowledgePointLabel(question: QuizQuestion): string {
  return question.knowledgeField === 'abbreviations'
    ? `${question.region.name}的简称`
    : `${question.region.name}的省级行政中心`
}

export function getKnowledgePointAnswer(question: QuizQuestion): string {
  return question.knowledgeField === 'abbreviations'
    ? formatAbbreviations(question.region.abbreviations)
    : question.region.capital
}

export function getReinforcementMessage(question: QuizQuestion): string {
  if (question.knowledgeField === 'abbreviations') {
    return `记住：${question.region.name}简称${formatAbbreviations(question.region.abbreviations)}。`
  }

  return `记住：${question.region.name}的省级行政中心是${question.region.capital}。`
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

function shuffle<T>(values: readonly T[], random: RandomSource): T[] {
  const result = [...values]

  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = nextRandomIndex(index + 1, random)
    const current = result[index]
    result[index] = result[swapIndex] as T
    result[swapIndex] = current as T
  }

  return result
}

function buildOwners(
  regions: readonly ProvinceLevelRegion[],
  getValues: (region: ProvinceLevelRegion) => readonly string[],
): Map<string, ProvinceLevelRegion[]> {
  const owners = new Map<string, ProvinceLevelRegion[]>()

  for (const region of regions) {
    for (const value of getValues(region)) {
      const existingOwners = owners.get(value)

      if (existingOwners) {
        existingOwners.push(region)
      } else {
        owners.set(value, [region])
      }
    }
  }

  return owners
}

function getCandidates(
  type: QuestionType,
  regions: readonly ProvinceLevelRegion[],
): QuestionCandidate[] {
  if (type === 'abbreviation-to-name') {
    const owners = buildOwners(regions, (region) => region.abbreviations)

    return regions.flatMap((region) =>
      region.abbreviations
        .filter((abbreviation) => owners.get(abbreviation)?.length === 1)
        .map((abbreviation) => ({
          type,
          region,
          promptVariant: abbreviation,
        })),
    )
  }

  if (type === 'capital-to-name') {
    const owners = buildOwners(regions, (region) => [region.capital])

    return regions
      .filter((region) => owners.get(region.capital)?.length === 1)
      .map((region) => ({ type, region }))
  }

  return regions.map((region) => ({ type, region }))
}

function getPrompt(candidate: QuestionCandidate): string {
  if (
    candidate.type === 'name-to-abbreviation' ||
    candidate.type === 'name-to-capital'
  ) {
    return candidate.region.name
  }

  if (candidate.type === 'abbreviation-to-name') {
    if (!candidate.promptVariant) {
      throw new Error('简称反向题缺少题干简称')
    }

    return candidate.promptVariant
  }

  return candidate.region.capital
}

function getAnswer(
  type: QuestionType,
  region: ProvinceLevelRegion,
): string {
  if (type === 'name-to-abbreviation') {
    return formatAbbreviations(region.abbreviations)
  }

  if (type === 'name-to-capital') {
    return region.capital
  }

  return region.name
}

function getAnswerPool(
  type: QuestionType,
  regions: readonly ProvinceLevelRegion[],
): string[] {
  const answers = regions.map((region) => getAnswer(type, region))
  return [...new Set(answers)]
}

function buildQuestion(
  candidate: QuestionCandidate,
  regions: readonly ProvinceLevelRegion[],
  random: RandomSource,
): QuizQuestion {
  const correctAnswer = getAnswer(candidate.type, candidate.region)
  const distractors = shuffle(
    getAnswerPool(candidate.type, regions).filter(
      (answer) => answer !== correctAnswer,
    ),
    random,
  ).slice(0, 3)

  if (distractors.length !== 3) {
    throw new Error(`题型 ${candidate.type} 没有足够的不同干扰项`)
  }

  const prompt = getPrompt(candidate)
  const knowledgeField = getKnowledgeField(candidate.type)

  return {
    id: `${candidate.type}:${candidate.region.id}:${prompt}`,
    type: candidate.type,
    knowledgeField,
    knowledgeKey: `${candidate.region.id}:${knowledgeField}`,
    prompt,
    instruction: questionInstructions[candidate.type],
    options: shuffle([correctAnswer, ...distractors], random),
    correctAnswer,
    region: candidate.region,
  }
}

export function generateQuestion(
  type: QuestionType,
  regionId: string,
  regions: readonly ProvinceLevelRegion[],
  random: RandomSource = Math.random,
  promptAbbreviation?: string,
): QuizQuestion {
  const matchingCandidates = getCandidates(type, regions).filter(
    (candidate) =>
      candidate.region.id === regionId &&
      (promptAbbreviation === undefined ||
        candidate.promptVariant === promptAbbreviation),
  )

  if (matchingCandidates.length === 0) {
    const region = regions.find((item) => item.id === regionId)

    if (!region) {
      throw new Error(`找不到行政区：${regionId}`)
    }

    if (type === 'capital-to-name') {
      throw new Error(`省级行政中心“${region.capital}”对应多个行政区，不能生成反向题`)
    }

    if (type === 'abbreviation-to-name') {
      throw new Error('指定简称不存在或对应多个行政区，不能生成反向题')
    }

    throw new Error(`无法为行政区 ${regionId} 生成题型 ${type}`)
  }

  const candidate =
    matchingCandidates[nextRandomIndex(matchingCandidates.length, random)]

  return buildQuestion(candidate as QuestionCandidate, regions, random)
}

function buildBalancedQuestionTypes(
  roundSize: number,
  random: RandomSource,
): QuestionType[] {
  const baseCount = Math.floor(roundSize / questionTypes.length)
  const extraCount = roundSize % questionTypes.length
  const extraOrder = shuffle(questionTypes, random)

  const plannedTypes = questionTypes.flatMap((type) => {
    const count = baseCount + (extraOrder.indexOf(type) < extraCount ? 1 : 0)
    return Array.from({ length: count }, () => type)
  })

  return shuffle(plannedTypes, random)
}

export function generateQuizRound(
  regions: readonly ProvinceLevelRegion[],
  roundSize = DEFAULT_ROUND_SIZE,
  random: RandomSource = Math.random,
): QuizQuestion[] {
  if (!Number.isInteger(roundSize) || roundSize <= 0) {
    throw new Error('一轮题数必须是正整数')
  }

  const usedKnowledgeKeys = new Set<string>()

  return buildBalancedQuestionTypes(roundSize, random).map((type) => {
    const availableCandidates = getCandidates(type, regions).filter(
      (candidate) => {
        const knowledgeField = getKnowledgeField(candidate.type)
        return !usedKnowledgeKeys.has(`${candidate.region.id}:${knowledgeField}`)
      },
    )

    if (availableCandidates.length === 0) {
      throw new Error(`题型 ${type} 没有可用且未重复的知识点`)
    }

    const candidate =
      availableCandidates[nextRandomIndex(availableCandidates.length, random)]
    const question = buildQuestion(
      candidate as QuestionCandidate,
      regions,
      random,
    )
    usedKnowledgeKeys.add(question.knowledgeKey)
    return question
  })
}

export function getSemanticallyCorrectOptions(
  question: QuizQuestion,
  regions: readonly ProvinceLevelRegion[],
): string[] {
  let correctAnswers: string[]

  if (question.type === 'name-to-abbreviation') {
    correctAnswers = regions
      .filter((region) => region.name === question.prompt)
      .map((region) => formatAbbreviations(region.abbreviations))
  } else if (question.type === 'name-to-capital') {
    correctAnswers = regions
      .filter((region) => region.name === question.prompt)
      .map((region) => region.capital)
  } else if (question.type === 'abbreviation-to-name') {
    correctAnswers = regions
      .filter((region) => region.abbreviations.includes(question.prompt))
      .map((region) => region.name)
  } else {
    correctAnswers = regions
      .filter((region) => region.capital === question.prompt)
      .map((region) => region.name)
  }

  const distinctCorrectAnswers = new Set(correctAnswers)
  return question.options.filter((option) => distinctCorrectAnswers.has(option))
}
