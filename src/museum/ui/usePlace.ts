import { useSyncExternalStore } from 'react'
import { getPlace, onPlace } from '../lighting/place'

/** The place the sun is seen from; re-renders when the visitor gives or takes back their own. */
export const usePlace = () => useSyncExternalStore(onPlace, getPlace, getPlace)
