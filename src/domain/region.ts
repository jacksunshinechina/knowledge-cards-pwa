export const regionCategories = [
  'province',
  'autonomous-region',
  'municipality',
  'special-administrative-region',
] as const

export type RegionCategory = (typeof regionCategories)[number]

export const regionCategoryLabels: Record<RegionCategory, string> = {
  province: '省',
  'autonomous-region': '自治区',
  municipality: '直辖市',
  'special-administrative-region': '特别行政区',
}

export interface ProvinceLevelRegion {
  readonly id: string
  readonly name: string
  readonly abbreviations: readonly string[]
  readonly capital: string
  readonly category: RegionCategory
}
