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
