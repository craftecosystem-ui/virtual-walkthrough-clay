/**
 * The first draw of a thing is the dear one: its shape and its pictures go to the graphics chip, and the chip finishes its
 * programs. Done here for a few things at a time, into a small buffer of the format the frames have, before anybody sees them.
 */
import * as THREE from 'three'
import { withZonesVisible } from '../navigation/zoneCulling'

export type Drawable = THREE.Mesh | THREE.Points | THREE.Line | THREE.Sprite
export const isDrawable = (o: THREE.Object3D): o is Drawable =>
  (o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite

/** The composer's half-float buffer in small, or null: straight onto the page, where the next frame covers it. */
export const smallTarget = (composer: boolean, samples = 0) => (composer ? new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, samples }) : null)

/** Draws these things alone, wherever they stand and whatever zone is shown; their ancestors stay as they are. */
export function drawAlone(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, things: ReadonlySet<THREE.Object3D>, target: THREE.WebGLRenderTarget | null) {
  withZonesVisible(null, () => {
    const hidden: THREE.Object3D[] = [], culled: THREE.Object3D[] = []
    scene.traverse((o) => {
      if (isDrawable(o) && o.visible && !things.has(o)) {
        o.visible = false
        hidden.push(o)
      }
      if (things.has(o) && o.frustumCulled) {
        o.frustumCulled = false
        culled.push(o)
      }
    })
    // the shadows wait for a picture with everything in it
    const before = gl.getRenderTarget(), shadows = gl.shadowMap.needsUpdate
    gl.shadowMap.needsUpdate = false
    try {
      gl.setRenderTarget(target)
      gl.render(scene, camera)
    } finally {
      gl.setRenderTarget(before)
      gl.shadowMap.needsUpdate = shadows
      for (const o of hidden) o.visible = true
      for (const o of culled) o.frustumCulled = true
    }
  })
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
/** Waits until the graphics chip has done all it was given, without holding the page: given more and more, it is the next call that stands still for all of it. */
export async function caughtUp(gl: THREE.WebGLRenderer, atMost = 8000): Promise<void> {
  const c = gl.getContext() as WebGL2RenderingContext, sync = c.fenceSync?.(c.SYNC_GPU_COMMANDS_COMPLETE, 0)
  if (!sync) return
  c.flush()
  for (const t0 = performance.now(); performance.now() - t0 < atMost && !c.isContextLost(); ) {
    await sleep(4)
    if (c.getSyncParameter(sync, c.SYNC_STATUS) === c.SIGNALED) break
  }
  c.deleteSync(sync)
}
