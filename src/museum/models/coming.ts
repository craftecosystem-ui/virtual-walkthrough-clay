/**
 * The works that have not come yet. Nothing stands in for them: the stand is empty, the work fades in when it is here
 * (GLTFModel.tsx `fade`), and one quiet line says how many of the room one is in are still on their way (ui/StillComing.tsx).
 */
import { useEffect } from 'react'
import { create } from 'zustand'
import type { ZoneId } from '../config/layout'
import type { SceneObjectConfig } from '../config/objects'

export const useComingWorks = create<{ works: ReadonlyMap<string, ZoneId> }>(() => ({ works: new Map() }))

export function setComing(id: string, zone: ZoneId | null) {
  const { works } = useComingWorks.getState()
  if ((works.get(id) ?? null) === zone) return
  const next = new Map(works)
  if (zone) next.set(id, zone)
  else next.delete(id)
  useComingWorks.setState({ works: next })
}

/** How many works of a room are still on their way. */
export const comingIn = (works: ReadonlyMap<string, ZoneId>, zone: ZoneId | undefined) => (zone ? [...works.values()].filter((z) => z === zone).length : 0)

/** Counts a labelled work of the museum as on its way for as long as `waiting` holds; scenery is not counted, nor what has failed. */
export function useComing(config: SceneObjectConfig, waiting: boolean) {
  const { id, zone } = config, counted = waiting && !!config.interactive
  useEffect(() => {
    if (!counted) return
    setComing(id, zone as ZoneId)
    return () => setComing(id, null)
  }, [id, zone, counted])
}
