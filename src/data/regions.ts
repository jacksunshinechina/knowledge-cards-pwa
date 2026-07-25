import rawRegions from './regions.json'
import { assertValidRegionDataset } from './validateRegions'

assertValidRegionDataset(rawRegions)

export const regions = Object.freeze(
  rawRegions.map((region) =>
    Object.freeze({
      ...region,
      abbreviations: Object.freeze([...region.abbreviations]),
    }),
  ),
)
