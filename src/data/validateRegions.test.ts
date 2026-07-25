import { describe, expect, it } from 'vitest'
import rawRegions from './regions.json'
import { regionCategories, type RegionCategory } from '../domain/region'
import {
  EXPECTED_REGION_COUNT,
  validateRegionDataset,
  type RegionValidationIssueCode,
} from './validateRegions'

function cloneDataset(): unknown[] {
  return structuredClone(rawRegions)
}

function issueCodes(input: unknown): RegionValidationIssueCode[] {
  return validateRegionDataset(input).issues.map((issue) => issue.code)
}

describe('省级行政区数据基线', () => {
  it('恰好包含34条有效数据，且不存在简称歧义', () => {
    const result = validateRegionDataset(rawRegions)

    expect(rawRegions).toHaveLength(EXPECTED_REGION_COUNT)
    expect(result.isValid).toBe(true)
    expect(result.issues).toEqual([])
    expect(result.duplicateAbbreviations).toEqual([])
  })

  it('符合23省、5自治区、4直辖市、2特别行政区的口径', () => {
    const counts = Object.fromEntries(
      regionCategories.map((category) => [
        category,
        rawRegions.filter((region) => region.category === category).length,
      ]),
    ) as Record<RegionCategory, number>

    expect(counts).toEqual({
      province: 23,
      'autonomous-region': 5,
      municipality: 4,
      'special-administrative-region': 2,
    })
  })

  it('保留教材常见的多简称，并以单个数组表示', () => {
    const expectedMultipleAbbreviations = {
      sichuan: ['川', '蜀'],
      guizhou: ['贵', '黔'],
      yunnan: ['云', '滇'],
      shaanxi: ['陕', '秦'],
      gansu: ['甘', '陇'],
    }

    for (const [id, abbreviations] of Object.entries(
      expectedMultipleAbbreviations,
    )) {
      expect(rawRegions.find((region) => region.id === id)?.abbreviations).toEqual(
        abbreviations,
      )
    }
  })
})

describe('省级行政区数据校验器', () => {
  it('拒绝非数组和错误的数据条数', () => {
    expect(issueCodes({})).toContain('DATASET_NOT_ARRAY')
    expect(issueCodes([])).toContain('INVALID_REGION_COUNT')
  })

  it.each([
    ['id'],
    ['name'],
    ['capital'],
  ] as const)('拒绝缺失的必填字段 %s', (field) => {
    const dataset = cloneDataset()
    const firstRegion = dataset[0] as Record<string, unknown>
    firstRegion[field] = '   '

    expect(issueCodes(dataset)).toContain('MISSING_REQUIRED_FIELD')
  })

  it('拒绝不支持的行政区类别', () => {
    const dataset = cloneDataset()
    const firstRegion = dataset[0] as Record<string, unknown>
    firstRegion.category = 'county'

    expect(issueCodes(dataset)).toContain('INVALID_CATEGORY')
  })

  it('拒绝重复ID和重复名称', () => {
    const dataset = cloneDataset()
    const firstRegion = dataset[0] as Record<string, unknown>
    const secondRegion = dataset[1] as Record<string, unknown>
    secondRegion.id = firstRegion.id
    secondRegion.name = firstRegion.name

    expect(issueCodes(dataset)).toEqual(
      expect.arrayContaining(['DUPLICATE_ID', 'DUPLICATE_NAME']),
    )
  })

  it('拒绝空简称数组、无效简称和行政区内部的重复简称', () => {
    const emptyDataset = cloneDataset()
    ;(emptyDataset[0] as Record<string, unknown>).abbreviations = []

    const invalidDataset = cloneDataset()
    ;(invalidDataset[0] as Record<string, unknown>).abbreviations = ['京', '']

    const repeatedDataset = cloneDataset()
    ;(repeatedDataset[0] as Record<string, unknown>).abbreviations = ['京', '京']

    expect(issueCodes(emptyDataset)).toContain('EMPTY_ABBREVIATIONS')
    expect(issueCodes(invalidDataset)).toContain('INVALID_ABBREVIATION')
    expect(issueCodes(repeatedDataset)).toContain(
      'DUPLICATE_ABBREVIATION_WITHIN_REGION',
    )
  })

  it('明确报告跨行政区的简称冲突及其所属行政区', () => {
    const dataset = cloneDataset()
    ;(dataset[1] as Record<string, unknown>).abbreviations = ['京']

    const result = validateRegionDataset(dataset)

    expect(result.isValid).toBe(false)
    expect(result.duplicateAbbreviations).toEqual([
      {
        abbreviation: '京',
        regionIds: ['beijing', 'tianjin'],
      },
    ])
    expect(issueCodes(dataset)).toContain(
      'DUPLICATE_ABBREVIATION_ACROSS_REGIONS',
    )
  })
})
