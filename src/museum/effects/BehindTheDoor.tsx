import { useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { useMuseum } from '../state/store'
import { useModelDownload } from '../models/modelDownload'
import { AT_FIRST, AT_ONCE, far } from '../utils/far'

/** A frame behind the loading screen is followed by a pause this many times as long as it took. */
const PAUSE = 4

/**
 * While the loading screen covers the museum: nobody sees its picture, so it is drawn only now and then (App.tsx sets the frame
 * loop to "demand"), enough for what goes on from frame to frame. Drawn all the time it kept a computer without a good graphics
 * chip so busy that a slow line lay idle for minutes. And because the page is still busy at times, more files are under way
 * until the door opens, unless the visitor would not wait.
 */
export function BehindTheDoor() {
  const loading = useMuseum((s) => s.phase === 'loading')
  const drawn = useMuseum((s) => s.phase === 'loading' && s.sceneCompiled)
  const skipped = useModelDownload((s) => s.skipped)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    far.limit = loading && !skipped ? AT_FIRST : AT_ONCE
  }, [loading, skipped])
  useEffect(() => {
    if (!drawn) return
    let over = false, timer = 0
    const beat = () => {
      const t0 = performance.now()
      invalidate()
      // the second one comes only when the frame is done with
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!over) timer = window.setTimeout(beat, PAUSE * (performance.now() - t0))
      }))
    }
    beat()
    return () => {
      over = true
      window.clearTimeout(timer)
    }
  }, [drawn, invalidate])
  return null
}
