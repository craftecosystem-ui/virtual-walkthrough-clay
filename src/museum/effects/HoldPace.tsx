import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useRef } from 'react'
import { Quaternion } from 'three'
import { isHeld } from './roomReady'
import { usePrecompileProgress } from './precompileProgress'
import { median, pauseAfter, TURNING_MS } from './pace'

/** So many pictures are looked at to tell how fast this machine draws. */
const LOOKS = 9

/**
 * Somebody on foot is held a step before a room that is not ready (effects/roomReady.ts), and the machine draws slowly: then every picture of the place where they only stand takes the graphics chip from the very
 * room they wait for (measured on a Mac without a card of its own: a quarter of a second between any two portions, and one was held for a minute and a half). So it is drawn only now and then, more often while they
 * look round, and at once when they touch anything. Where pictures come fast nothing is changed. The clock of the scene runs on, so nothing in it jumps.
 */
export function HoldPace() {
  const get = useThree((s) => s.get)
  const seen = useRef({ gaps: [] as number[], at: 0, paused: false, timer: 0, turned: 0, look: new Quaternion() })
  const resume = useCallback(() => {
    const s = seen.current, { internal, invalidate } = get()
    window.clearTimeout(s.timer)
    if (!s.paused || internal.active) return
    internal.active = true
    invalidate()
  }, [get])
  useEffect(() => {
    const s = seen.current
    const touched = (e: Event) => {
      // a key that is only kept down is no news
      if ((e as KeyboardEvent).repeat) return
      s.turned = performance.now()
      if (!s.paused) return
      const due = s.at + TURNING_MS - s.turned
      // at once, not by a timer: on a busy page a stream of pointer events goes before every timer, and each would only set it anew
      if (due <= 0) return resume()
      window.clearTimeout(s.timer)
      s.timer = window.setTimeout(resume, due)
    }
    const off = usePrecompileProgress.subscribe((p) => void (p.held || resume()))
    const inputs = ['pointerdown', 'pointermove', 'keydown', 'keyup', 'wheel', 'touchmove'] as const
    for (const e of inputs) window.addEventListener(e, touched, { passive: true })
    return () => {
      off()
      for (const e of inputs) window.removeEventListener(e, touched)
      resume()
    }
  }, [resume])
  useFrame(({ camera, gl }) => {
    const s = seen.current, now = performance.now()
    // the gap behind a pause of one's own says nothing about the machine
    if (!s.paused && s.at) s.gaps = [...s.gaps, now - s.at].slice(-LOOKS)
    s.paused = false
    s.at = now
    if (s.look.angleTo(camera.quaternion) > 1e-3) s.turned = now
    s.look.copy(camera.quaternion)
    if (!isHeld() || gl.xr.isPresenting || s.gaps.length < LOOKS) return
    const pause = pauseAfter(median(s.gaps), now - s.turned < 1000)
    if (!pause) return
    s.paused = true
    get().internal.active = false
    s.timer = window.setTimeout(resume, pause)
  })
  return null
}
