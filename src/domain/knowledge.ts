import type { ProvinceLevelRegion } from './region'

export const knowledgeFields = ['abbreviation', 'capital'] as const

export type KnowledgeField = (typeof knowledgeFields)[number]

export interface KnowledgeUnit {
  readonly id: string
  readonly regionId: string
  readonly field: KnowledgeField
}

export function createKnowledgeUnitId(
  regionId: string,
  field: KnowledgeField,
): string {
  return `${regionId}:${field}`
}

export function createKnowledgeUnits(
  regions: readonly ProvinceLevelRegion[],
): KnowledgeUnit[] {
  return regions.flatMap((region) =>
    knowledgeFields.map((field) => ({
      id: createKnowledgeUnitId(region.id, field),
      regionId: region.id,
      field,
    })),
  )
}

export function getKnowledgeUnitDisplayName(
  unitId: string,
  regions: readonly ProvinceLevelRegion[],
): string | null {
  const unit = createKnowledgeUnits(regions).find(({ id }) => id === unitId)

  if (!unit) {
    return null
  }

  const region = regions.find(({ id }) => id === unit.regionId)

  if (!region) {
    return null
  }

  return `${region.name}的${
    unit.field === 'abbreviation' ? '简称' : '省级行政中心'
  }`
}
