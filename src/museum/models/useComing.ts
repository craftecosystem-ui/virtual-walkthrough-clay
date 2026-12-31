import { useEffect } from 'react'
import type { ZoneId } from '../config/layout'
import type { SceneObjectConfig } from '../config/objects'
import { setComing } from './coming'

/** Counts a labelled work of the museum as on its way for as long as `waiting` holds; scenery is not counted, nor what has failed. */
export function useComing(config: SceneObjectConfig, waiting: boolean) {
  const { id, zone } = config, counted = waiting && !!config.interactive
  useEffect(() => {
    if (!counted) return
    setComing(id, zone as ZoneId)
    return () => setComing(id, null)
  }, [id, zone, counted])
}
