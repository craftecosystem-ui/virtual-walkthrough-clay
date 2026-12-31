/**
 * Compiles ahead for where the frames will go. A program depends on what is drawn into: on the levels with post-processing the
 * museum is drawn into the composer's buffer, where tone and colour are not yet applied, elsewhere straight onto the page.
 * Compiled for the other one, a work was compiled a second time in its first frame, and the picture stood still for it.
 */
import * as THREE from 'three'
import { QUALITY_PRESETS, withDevOverrides } from '../config/quality'
import { useMuseum } from '../state/store'

/** Whether the frames go through the composer on the level chosen now. */
export const throughComposer = () => withDevOverrides(QUALITY_PRESETS[useMuseum.getState().tier]).postprocessing

/** Whether the pool's mirror is drawn with four samples a pixel (models/waterRing.tsx): graphics chips finish their programs for that anew. */
export const smoothMirror = () => withDevOverrides(QUALITY_PRESETS[useMuseum.getState().tier]).spectacle.waterMirrorPx >= 1024

/** Like renderer.compileAsync, for the frames of the museum. What is hidden at the moment of the call may be hidden or shown again at once. */
export function compileForFrames(gl: THREE.WebGLRenderer, root: THREE.Object3D, camera: THREE.Camera, scene?: THREE.Scene): Promise<unknown> {
  const standIn = throughComposer() ? new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }) : null
  const before = gl.getRenderTarget()
  gl.setRenderTarget(standIn)
  try {
    return gl.compileAsync(root, camera, scene).finally(() => standIn?.dispose())
  } finally {
    gl.setRenderTarget(before)
  }
}
