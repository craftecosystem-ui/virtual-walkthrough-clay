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

/** Small shadow maps for first draws, one for each light; the real ones keep what is in them. */
const spares = new Map<THREE.LightShadow, THREE.LightShadow['map']>()
export function dropSpares() {
  for (const m of spares.values()) {
    m?.depthTexture?.dispose()
    m?.dispose()
  }
  spares.clear()
}
function intoSpares(scene: THREE.Scene, draw: () => void) {
  const kept: (() => void)[] = []
  scene.traverse((o) => {
    const s = (o as THREE.DirectionalLight).isLight && o.castShadow ? ((o as THREE.DirectionalLight).shadow as THREE.LightShadow | undefined) : undefined
    if (!s) return
    const { map } = s, { x, y } = s.mapSize
    s.mapSize.set(64, 64)
    s.map = spares.get(s) ?? null
    kept.push(() => {
      spares.set(s, s.map)
      s.map = map
      s.mapSize.set(x, y)
    })
  })
  try {
    draw()
  } finally {
    for (const back of kept) back()
  }
}

/** Draws these things alone, wherever they stand and whatever zone is shown; their ancestors stay as they are. `shadows`: also into every shadow map, a small one. */
export function drawAlone(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, things: ReadonlySet<THREE.Object3D>, target: THREE.WebGLRenderTarget | null, shadows = false) {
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
    // the real shadow maps wait for a picture with everything in it
    const before = gl.getRenderTarget(), asked = gl.shadowMap.needsUpdate
    gl.shadowMap.needsUpdate = shadows
    try {
      gl.setRenderTarget(target)
      if (shadows) intoSpares(scene, () => gl.render(scene, camera))
      else gl.render(scene, camera)
    } finally {
      gl.setRenderTarget(before)
      gl.shadowMap.needsUpdate = asked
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
