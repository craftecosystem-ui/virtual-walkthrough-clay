/** Where the light file of a sourced model will not do, on Low (models/sourcedModel.tsx): the full one is drawn instead. */
import { lod0Radius, type QualityTier } from '../config/quality'
import type { SourcedEntry } from '../config/sourcedRegistry.generated'

/** Thin wickerwork and wire do not outlive the reduction: the light file has lost the weave of the basket and part of the lantern's bail. */
const TORN: ReadonlySet<string> = new Set(['ph-wicker-basket-01', 'ph-lantern-01'])
const slugOf = (url: string) => url.split('/').at(-2) ?? ''

/** The file the copies of one model are drawn from: the light one on Low, the full one from Medium up and wherever the light one is torn. */
export const copiesFile = (entry: Pick<SourcedEntry, 'url' | 'lod1'>, tier: QualityTier) => (tier === 'low' && !TORN.has(slugOf(entry.url)) ? entry.lod1 : entry.url)

/** From how near a single work of `height` metres shows its full file. On Low only the labelled works do, from as near as on Medium. */
export const fullWithin = (tier: QualityTier, height: number, labelled: boolean) => lod0Radius(tier === 'low' && labelled ? 'medium' : tier, height)

/** So many triangles more than their light files the full ones may add on Low, all round the visitor. */
export const MORE_ON_LOW = 250_000
/** What a full file adds at the most: every light one keeps at least 7 % of its triangles. */
export const more = (entry: Pick<SourcedEntry, 'tris'>) => entry.tris * 0.93

/** One work that would show its full file: how far off the visitor stands, from how near it does so, and what it adds. */
export interface Wanting { id: string; d: number; within: number; more: number }
/** Which of them do on Low: the nearest first, up to the limit; one too heavy for what is left is passed over. One that does already keeps its place for a metre more. */
export function nearestWhole(works: readonly Wanting[], had: ReadonlySet<string>, limit = MORE_ON_LOW): Set<string> {
  const out = new Set<string>()
  let sum = 0
  for (const w of works.map((w) => (had.has(w.id) ? { ...w, d: w.d - 1 } : w)).sort((a, b) => a.d - b.d)) {
    if (w.d >= w.within || sum + w.more > limit) continue
    sum += w.more
    out.add(w.id)
  }
  return out
}
