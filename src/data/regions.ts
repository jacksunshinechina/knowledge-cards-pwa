import rawRegions from './regions.json'
import type { ProvinceLevelRegion } from '../domain/region'
import { assertValidRegionDataset } from './validateRegions'

assertValidRegionDataset(rawRegions)

const validatedRegions = rawRegions as ProvinceLevelRegion[]

export const regions: readonly ProvinceLevelRegion[] = Object.freeze(
  validatedRegions.map((region) =>
    Object.freeze({
      ...region,
      abbreviations: Object.freeze([...region.abbreviations]),
    }),
  ),
)
