export const regionCategories = [
  'province',
  'autonomous-region',
  'municipality',
  'special-administrative-region',
] as const

export type RegionCategory = (typeof regionCategories)[number]

export interface ProvinceLevelRegion {
  readonly id: string
  readonly name: string
  readonly abbreviations: readonly string[]
  readonly capital: string
  readonly category: RegionCategory
}
