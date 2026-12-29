/** Where the light file of a sourced model will not do, on Low (models/sourcedModel.tsx): the full one is drawn instead. */
import { lod0Radius, type QualityTier } from '../config/quality'
import type { SourcedEntry } from '../config/sourcedRegistry.generated'

/** Thin wickerwork and wire do not outlive the reduction: the light file has lost the weave of the basket and part of the lantern's bail. */
const TORN: ReadonlySet<string> = new Set(['ph-wicker-basket-01', 'ph-lantern-01'])
/** Works on show whose light file has holes, a lost corner or a dented face: seen from near, they too are shown whole. */
const WORN: ReadonlySet<string> = new Set([
  'sf-ypm-apkallu-plaque', 'sf-cosa-campana-plaque', 'sf-cosa-scroll-plaque', 'sf-sanni-mask',
  'hm-incised-groove-food-vessel', 'hm-syro-hittite-horse-rider', 'hm-si-satchanalai-lidded-jar', 'hm-tripartite-bowl-food-vessel',
])
const slugOf = (url: string) => url.split('/').at(-2) ?? ''

/** The file the copies of one model are drawn from: the light one on Low, the full one from Medium up and wherever the light one is torn. */
export const copiesFile = (entry: Pick<SourcedEntry, 'url' | 'lod1'>, tier: QualityTier) => (tier === 'low' && !TORN.has(slugOf(entry.url)) ? entry.lod1 : entry.url)

/** From how near a single work of `height` metres shows its full file: never on Low, but for those that need it, as on Medium. */
export const fullWithin = (entry: Pick<SourcedEntry, 'url'>, tier: QualityTier, height: number) => lod0Radius(tier === 'low' && WORN.has(slugOf(entry.url)) ? 'medium' : tier, height)
