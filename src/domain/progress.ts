import {
  createKnowledgeUnitId,
  createKnowledgeUnits,
  knowledgeFields,
  type KnowledgeField,
  type KnowledgeUnit,
} from './knowledge'
import type { ProvinceLevelRegion } from './region'

export const PROGRESS_SCHEMA_VERSION = 1
export const LEITNER_INTERVAL_DAYS = [1, 3, 7, 14, 30] as const

export type LeitnerLevel = 1 | 2 | 3 | 4 | 5

export interface ProgressItem {
  readonly regionId: string
  readonly field: KnowledgeField
  readonly level: LeitnerLevel
  readonly dueAt: string
  readonly correctCount: number
  readonly incorrectCount: number
  readonly lastStudiedAt: string
  readonly firstStudiedAt: string
}

export interface ProgressDocument {
  readonly schemaVersion: 1
  readonly updatedAt: string
  readonly items: Readonly<Record<string, ProgressItem>>
  readonly tooEasyUnitIds?: readonly string[]
}

export interface ProgressSummary {
  readonly totalCount: number
  readonly filteredCount: number
  readonly participatingCount: number
  readonly dueCount: number
  readonly unlearnedCount: number
  readonly studiedCount: number
  readonly masteredCount: number
  readonly masteryPercent: number
}

export interface StudyResultInput {
  readonly regionId: string
  readonly field: KnowledgeField
  readonly isCorrect: boolean
  readonly isRetry: boolean
  readonly now: Date
}

export interface StudyResult {
  readonly document: ProgressDocument
  readonly item: ProgressItem
}

export type ProgressValidationResult =
  | {
      readonly isValid: true
      readonly document: ProgressDocument
      readonly issues: readonly []
    }
  | {
      readonly isValid: false
      readonly issues: readonly string[]
    }

function assertValidDate(now: Date) {
  if (!Number.isFinite(now.getTime())) {
    throw new Error('now必须是有效日期')
  }
}

export function toIsoString(now: Date): string {
  assertValidDate(now)
  return now.toISOString()
}

export function addLocalCalendarDays(now: Date, days: number): string {
  assertValidDate(now)

  if (!Number.isInteger(days) || days < 0) {
    throw new Error('日历日增量必须是非负整数')
  }

  const result = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + days,
    0,
    0,
    0,
    0,
  )

  return result.toISOString()
}

function getLocalDayNumber(value: Date): number {
  assertValidDate(value)
  return Date.UTC(
    value.getFullYear(),
    value.getMonth(),
    value.getDate(),
  ) / 86_400_000
}

export function isDueOnLocalDate(dueAt: string, now: Date): boolean {
  const dueDate = new Date(dueAt)
  assertValidDate(dueDate)
  return getLocalDayNumber(dueDate) <= getLocalDayNumber(now)
}

export function daysUntilDue(dueAt: string, now: Date): number {
  const dueDate = new Date(dueAt)
  assertValidDate(dueDate)
  return Math.max(0, getLocalDayNumber(dueDate) - getLocalDayNumber(now))
}

function isLeitnerLevel(value: unknown): value is LeitnerLevel {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 5
  )
}

function getNextLevel(
  current: ProgressItem | undefined,
  isCorrect: boolean,
): LeitnerLevel {
  if (!isCorrect || !current) {
    return 1
  }

  return Math.min(current.level + 1, 5) as LeitnerLevel
}

function getDueAt(level: LeitnerLevel, now: Date): string {
  return addLocalCalendarDays(now, LEITNER_INTERVAL_DAYS[level - 1])
}

export function createEmptyProgressDocument(now = new Date()): ProgressDocument {
  return {
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    updatedAt: toIsoString(now),
    items: {},
    tooEasyUnitIds: [],
  }
}

export function getTooEasyUnitIds(
  document: ProgressDocument,
): readonly string[] {
  return document.tooEasyUnitIds ?? []
}

export function isKnowledgeUnitTooEasy(
  document: ProgressDocument,
  unitId: string,
): boolean {
  return getTooEasyUnitIds(document).includes(unitId)
}

export function setKnowledgeUnitTooEasy(
  document: ProgressDocument,
  unitId: string,
  isTooEasy: boolean,
  now = new Date(),
): ProgressDocument {
  const ids = new Set(getTooEasyUnitIds(document))

  if (isTooEasy) {
    ids.add(unitId)
  } else {
    ids.delete(unitId)
  }

  return {
    ...document,
    updatedAt: toIsoString(now),
    tooEasyUnitIds: [...ids].sort(),
  }
}

export function restoreAllTooEasyKnowledgeUnits(
  document: ProgressDocument,
  now = new Date(),
): ProgressDocument {
  return {
    ...document,
    updatedAt: toIsoString(now),
    tooEasyUnitIds: [],
  }
}

export function recordStudyResult(
  document: ProgressDocument,
  input: StudyResultInput,
): StudyResult {
  const studiedAt = toIsoString(input.now)
  const itemId = createKnowledgeUnitId(input.regionId, input.field)
  const current = document.items[itemId]

  let level: LeitnerLevel
  let dueAt: string

  if (input.isRetry && current) {
    // 同轮重练只强化记忆和更新统计，不再次改变等级或到期日。
    level = current.level
    dueAt = current.dueAt
  } else {
    level = getNextLevel(current, input.isCorrect)
    dueAt = getDueAt(level, input.now)
  }

  const item: ProgressItem = {
    regionId: input.regionId,
    field: input.field,
    level,
    dueAt,
    correctCount: (current?.correctCount ?? 0) + (input.isCorrect ? 1 : 0),
    incorrectCount:
      (current?.incorrectCount ?? 0) + (input.isCorrect ? 0 : 1),
    lastStudiedAt: studiedAt,
    firstStudiedAt: current?.firstStudiedAt ?? studiedAt,
  }

  return {
    item,
    document: {
      schemaVersion: PROGRESS_SCHEMA_VERSION,
      updatedAt: studiedAt,
      items: {
        ...document.items,
        [itemId]: item,
      },
      tooEasyUnitIds: getTooEasyUnitIds(document),
    },
  }
}

export function getProgressSummary(
  document: ProgressDocument,
  units: readonly KnowledgeUnit[],
  now: Date,
): ProgressSummary {
  let dueCount = 0
  let studiedCount = 0
  let masteredCount = 0
  let levelTotal = 0
  const filteredIds = new Set(getTooEasyUnitIds(document))

  for (const unit of units) {
    if (filteredIds.has(unit.id)) {
      continue
    }

    const item = document.items[unit.id]

    if (!item) {
      continue
    }

    studiedCount += 1
    levelTotal += item.level

    if (item.level === 5) {
      masteredCount += 1
    }

    if (isDueOnLocalDate(item.dueAt, now)) {
      dueCount += 1
    }
  }

  const totalCount = units.length
  const filteredCount = units.filter((unit) => filteredIds.has(unit.id)).length
  const participatingCount = totalCount - filteredCount

  return {
    totalCount,
    filteredCount,
    participatingCount,
    dueCount,
    unlearnedCount: participatingCount - studiedCount,
    studiedCount,
    masteredCount,
    masteryPercent:
      participatingCount === 0
        ? 0
        : Math.round((levelTotal / (participatingCount * 5)) * 100),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isCanonicalIsoString(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false
  }

  const date = new Date(value)
  return Number.isFinite(date.getTime()) && date.toISOString() === value
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

function isKnowledgeField(value: unknown): value is KnowledgeField {
  return (
    typeof value === 'string' &&
    (knowledgeFields as readonly string[]).includes(value)
  )
}

export function validateProgressDocument(
  value: unknown,
  regions: readonly ProvinceLevelRegion[],
): ProgressValidationResult {
  const issues: string[] = []

  if (!isRecord(value)) {
    return { isValid: false, issues: ['进度文档必须是对象'] }
  }

  if (value.schemaVersion !== PROGRESS_SCHEMA_VERSION) {
    issues.push('不支持的schemaVersion')
  }

  if (!isCanonicalIsoString(value.updatedAt)) {
    issues.push('updatedAt必须是有效的ISO日期')
  }

  if (!isRecord(value.items)) {
    issues.push('items必须是对象')
    return { isValid: false, issues }
  }

  const validRegionIds = new Set(regions.map((region) => region.id))
  const validUnitIds = new Set(
    createKnowledgeUnits(regions).map((unit) => unit.id),
  )
  const validatedItems: Record<string, ProgressItem> = {}
  const dangerousKeys = new Set(['__proto__', 'prototype', 'constructor'])

  for (const [itemId, itemValue] of Object.entries(value.items)) {
    if (dangerousKeys.has(itemId)) {
      issues.push(`${itemId}不是允许的学习单元ID`)
      continue
    }

    if (!isRecord(itemValue)) {
      issues.push(`${itemId}必须是对象`)
      continue
    }

    const { regionId, field } = itemValue

    if (typeof regionId !== 'string' || !validRegionIds.has(regionId)) {
      issues.push(`${itemId}.regionId无效`)
    }

    if (!isKnowledgeField(field)) {
      issues.push(`${itemId}.field无效`)
    }

    if (
      typeof regionId === 'string' &&
      isKnowledgeField(field) &&
      itemId !== createKnowledgeUnitId(regionId, field)
    ) {
      issues.push(`${itemId}与regionId、field不匹配`)
    }

    if (!isLeitnerLevel(itemValue.level)) {
      issues.push(`${itemId}.level无效`)
    }

    for (const dateField of [
      'dueAt',
      'lastStudiedAt',
      'firstStudiedAt',
    ] as const) {
      if (!isCanonicalIsoString(itemValue[dateField])) {
        issues.push(`${itemId}.${dateField}必须是有效的ISO日期`)
      }
    }

    if (!isNonNegativeInteger(itemValue.correctCount)) {
      issues.push(`${itemId}.correctCount无效`)
    }

    if (!isNonNegativeInteger(itemValue.incorrectCount)) {
      issues.push(`${itemId}.incorrectCount无效`)
    }

    const issueCountAfterItem = issues.length

    if (
      typeof regionId === 'string' &&
      validRegionIds.has(regionId) &&
      isKnowledgeField(field) &&
      itemId === createKnowledgeUnitId(regionId, field) &&
      isLeitnerLevel(itemValue.level) &&
      isCanonicalIsoString(itemValue.dueAt) &&
      isNonNegativeInteger(itemValue.correctCount) &&
      isNonNegativeInteger(itemValue.incorrectCount) &&
      isCanonicalIsoString(itemValue.lastStudiedAt) &&
      isCanonicalIsoString(itemValue.firstStudiedAt)
    ) {
      validatedItems[itemId] = {
        regionId,
        field,
        level: itemValue.level,
        dueAt: itemValue.dueAt,
        correctCount: itemValue.correctCount,
        incorrectCount: itemValue.incorrectCount,
        lastStudiedAt: itemValue.lastStudiedAt,
        firstStudiedAt: itemValue.firstStudiedAt,
      }
    } else if (issues.length === issueCountAfterItem) {
      issues.push(`${itemId}包含无效字段`)
    }
  }

  if (issues.length > 0 || !isCanonicalIsoString(value.updatedAt)) {
    return { isValid: false, issues }
  }

  const tooEasyUnitIds = Array.isArray(value.tooEasyUnitIds)
    ? [
        ...new Set(
          value.tooEasyUnitIds.filter(
            (unitId): unitId is string =>
              typeof unitId === 'string' && validUnitIds.has(unitId),
          ),
        ),
      ].sort()
    : []

  if (
    value.tooEasyUnitIds !== undefined &&
    !Array.isArray(value.tooEasyUnitIds)
  ) {
    return { isValid: false, issues: ['tooEasyUnitIds必须是数组'] }
  }

  return {
    isValid: true,
    issues: [],
    document: {
      schemaVersion: PROGRESS_SCHEMA_VERSION,
      updatedAt: value.updatedAt,
      items: validatedItems,
      tooEasyUnitIds,
    },
  }
}

export function getAllKnowledgeUnits(
  regions: readonly ProvinceLevelRegion[],
): KnowledgeUnit[] {
  return createKnowledgeUnits(regions)
}
