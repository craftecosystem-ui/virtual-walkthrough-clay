/** Which file the copies of one sourced model are drawn from (models/sourcedModel.tsx, `SourcedBatches`). */
import type { QualityTier } from '../config/quality'
import type { SourcedEntry } from '../config/sourcedRegistry.generated'

/** Thin wickerwork and wire do not outlive the reduction: the light file has lost the weave of the basket and part of the lantern's bail. */
const TORN: ReadonlySet<string> = new Set(['ph-wicker-basket-01', 'ph-lantern-01'])
const slugOf = (url: string) => url.split('/').at(-2) ?? ''

/** The light file on Low, the full one from Medium up and wherever the light one is torn. */
export const copiesFile = (entry: Pick<SourcedEntry, 'url' | 'lod1'>, tier: QualityTier) => (tier === 'low' && !TORN.has(slugOf(entry.url)) ? entry.lod1 : entry.url)
