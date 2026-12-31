/**
 * Puts the parts of the scene up one after the other: each is made ready in short pieces between which the browser takes in files
 * and moves the bar, and only then does the next begin. All at once they held the page for many seconds. Nothing of it is seen: the
 * programs are begun, and the door opened, only when the last part is up (`mounted`, effects/Precompile.tsx).
 * The parts have to be the same elements at every call, or those that are up are gone through again with each new one.
 */
import { startTransition, Suspense, useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import { usePrecompileProgress } from '../effects/precompileProgress'
import { puttingUp } from './breath'

/** `ready`: what has to be made after the first part and before the second. */
export function InTurn({ parts, ready }: { parts: readonly ReactNode[]; ready: () => Promise<unknown> }) {
  const [up, setUp] = useState(1)
  // before the effect that begins the programs, also when another level has the scene built anew
  useLayoutEffect(() => {
    puttingUp(true)
    usePrecompileProgress.setState({ mounted: false, parts: 0 })
    return () => puttingUp(false)
  }, [])
  useEffect(() => {
    if (up >= parts.length) puttingUp(false)
    usePrecompileProgress.setState({ parts: up, mounted: up >= parts.length })
    if (up >= parts.length) return
    let live = true
    const next = () => live && startTransition(() => setUp(up + 1))
    if (up > 1) next()
    else void ready().then(next, next)
    return () => {
      live = false
    }
  }, [up, parts.length, ready])
  return parts.slice(0, up).map((part, i) => (
    <Suspense key={i} fallback={null}>
      {part}
    </Suspense>
  ))
}
