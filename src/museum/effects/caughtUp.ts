import type * as THREE from 'three'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** A chip that gives no sign for so long is not asked any more: what waits for it goes on without. */
const MUTE_MS = 120000
/** The oldest piece the chip has not finished, and how long nothing at all has been. */
let late: { c: WebGL2RenderingContext; sync: WebGLSync } | null = null
let mute = 0
/** Waits until the graphics chip has done all it was given, without holding the page: given more and more, it is the next call that stands still for all of it. */
export async function caughtUp(gl: THREE.WebGLRenderer, atMost = 8000): Promise<void> {
  const c = gl.getContext() as WebGL2RenderingContext, sync = c.fenceSync?.(c.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!sync) return
  const isDone = (s: WebGLSync) => c.getSyncParameter(s, c.SYNC_STATUS) === c.SIGNALED
  // other graphics, after a loss or on another level: nothing is known of them
  if (late && late.c !== c) { late = null; mute = 0 }
  /** An older piece was finished meanwhile: slow, not mute. */
  const alive = () => {
    if (!late || !isDone(late.sync)) return
    c.deleteSync(late.sync)
    late = null
    mute = 0
  }
  c.flush()
  alive()
  const t0 = performance.now()
  let done = false
  while (!done && mute < MUTE_MS && performance.now() - t0 < atMost && !c.isContextLost()) {
    await sleep(4)
    alive()
    done = isDone(sync)
  }
  if (done) mute = 0
  else mute += performance.now() - t0
  if (done || late) c.deleteSync(sync)
  else late = { c, sync }
}
