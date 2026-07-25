import {
  regionCategories,
  type ProvinceLevelRegion,
  type RegionCategory,
} from '../domain/region'

export const EXPECTED_REGION_COUNT = 34

export type RegionValidationIssueCode =
  | 'DATASET_NOT_ARRAY'
  | 'INVALID_REGION_COUNT'
  | 'REGION_NOT_OBJECT'
  | 'MISSING_REQUIRED_FIELD'
  | 'INVALID_CATEGORY'
  | 'EMPTY_ABBREVIATIONS'
  | 'INVALID_ABBREVIATION'
  | 'DUPLICATE_ID'
  | 'DUPLICATE_NAME'
  | 'DUPLICATE_ABBREVIATION_WITHIN_REGION'
  | 'DUPLICATE_ABBREVIATION_ACROSS_REGIONS'

export interface RegionValidationIssue {
  readonly code: RegionValidationIssueCode
  readonly path: string
  readonly message: string
}

export interface DuplicateAbbreviation {
  readonly abbreviation: string
  readonly regionIds: readonly string[]
}

export interface RegionDatasetValidationResult {
  readonly isValid: boolean
  readonly issues: readonly RegionValidationIssue[]
  readonly duplicateAbbreviations: readonly DuplicateAbbreviation[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isRegionCategory(value: unknown): value is RegionCategory {
  return (
    typeof value === 'string' &&
    (regionCategories as readonly string[]).includes(value)
  )
}

function addRepeatedValueIssues(
  values: ReadonlyMap<string, readonly number[]>,
  code: 'DUPLICATE_ID' | 'DUPLICATE_NAME',
  field: 'id' | 'name',
  issues: RegionValidationIssue[],
) {
  for (const [value, indexes] of values) {
    if (indexes.length > 1) {
      issues.push({
        code,
        path: field,
        message: `${field}“${value}”在第 ${indexes.map((index) => index + 1).join('、')} 条数据中重复`,
      })
    }
  }
}

function addIndex(
  indexMap: Map<string, number[]>,
  value: string,
  index: number,
) {
  const existingIndexes = indexMap.get(value)

  if (existingIndexes) {
    existingIndexes.push(index)
  } else {
    indexMap.set(value, [index])
  }
}

export function validateRegionDataset(
  input: unknown,
): RegionDatasetValidationResult {
  const issues: RegionValidationIssue[] = []

  if (!Array.isArray(input)) {
    return {
      isValid: false,
      issues: [
        {
          code: 'DATASET_NOT_ARRAY',
          path: '$',
          message: '行政区数据必须是数组',
        },
      ],
      duplicateAbbreviations: [],
    }
  }

  if (input.length !== EXPECTED_REGION_COUNT) {
    issues.push({
      code: 'INVALID_REGION_COUNT',
      path: '$',
      message: `行政区数据必须恰好包含 ${EXPECTED_REGION_COUNT} 条，当前为 ${input.length} 条`,
    })
  }

  const idIndexes = new Map<string, number[]>()
  const nameIndexes = new Map<string, number[]>()
  const abbreviationOwners = new Map<string, Set<string>>()

  input.forEach((value, index) => {
    const path = `$[${index}]`

    if (!isRecord(value)) {
      issues.push({
        code: 'REGION_NOT_OBJECT',
        path,
        message: `第 ${index + 1} 条行政区数据必须是对象`,
      })
      return
    }

    const stringFields = ['id', 'name', 'capital'] as const

    for (const field of stringFields) {
      if (!isNonEmptyString(value[field])) {
        issues.push({
          code: 'MISSING_REQUIRED_FIELD',
          path: `${path}.${field}`,
          message: `第 ${index + 1} 条数据的 ${field} 必须是非空字符串`,
        })
      }
    }

    if (isNonEmptyString(value.id)) {
      addIndex(idIndexes, value.id, index)
    }

    if (isNonEmptyString(value.name)) {
      addIndex(nameIndexes, value.name, index)
    }

    if (!isRegionCategory(value.category)) {
      issues.push({
        code: 'INVALID_CATEGORY',
        path: `${path}.category`,
        message: `第 ${index + 1} 条数据的 category 不受支持`,
      })
    }

    if (!Array.isArray(value.abbreviations) || value.abbreviations.length === 0) {
      issues.push({
        code: 'EMPTY_ABBREVIATIONS',
        path: `${path}.abbreviations`,
        message: `第 ${index + 1} 条数据必须至少包含一个简称`,
      })
      return
    }

    const localAbbreviations = new Set<string>()
    const regionId = isNonEmptyString(value.id) ? value.id : `#${index + 1}`

    value.abbreviations.forEach((abbreviation, abbreviationIndex) => {
      const abbreviationPath = `${path}.abbreviations[${abbreviationIndex}]`

      if (!isNonEmptyString(abbreviation)) {
        issues.push({
          code: 'INVALID_ABBREVIATION',
          path: abbreviationPath,
          message: `${abbreviationPath} 必须是非空字符串`,
        })
        return
      }

      if (localAbbreviations.has(abbreviation)) {
        issues.push({
          code: 'DUPLICATE_ABBREVIATION_WITHIN_REGION',
          path: abbreviationPath,
          message: `简称“${abbreviation}”在行政区 ${regionId} 内重复`,
        })
      } else {
        localAbbreviations.add(abbreviation)
      }

      const owners = abbreviationOwners.get(abbreviation)

      if (owners) {
        owners.add(regionId)
      } else {
        abbreviationOwners.set(abbreviation, new Set([regionId]))
      }
    })
  })

  addRepeatedValueIssues(idIndexes, 'DUPLICATE_ID', 'id', issues)
  addRepeatedValueIssues(nameIndexes, 'DUPLICATE_NAME', 'name', issues)

  const duplicateAbbreviations = [...abbreviationOwners]
    .filter(([, owners]) => owners.size > 1)
    .map(([abbreviation, owners]) => ({
      abbreviation,
      regionIds: [...owners].sort(),
    }))
    .sort((left, right) =>
      left.abbreviation.localeCompare(right.abbreviation, 'zh-CN'),
    )

  for (const duplicate of duplicateAbbreviations) {
    issues.push({
      code: 'DUPLICATE_ABBREVIATION_ACROSS_REGIONS',
      path: 'abbreviations',
      message: `简称“${duplicate.abbreviation}”同时属于 ${duplicate.regionIds.join('、')}`,
    })
  }

  return {
    isValid: issues.length === 0,
    issues,
    duplicateAbbreviations,
  }
}

export function assertValidRegionDataset(
  input: unknown,
): asserts input is ProvinceLevelRegion[] {
  const result = validateRegionDataset(input)

  if (!result.isValid) {
    const details = result.issues
      .map((issue) => `${issue.path}: ${issue.message}`)
      .join('\n')

    throw new Error(`行政区数据校验失败：\n${details}`)
  }
}
