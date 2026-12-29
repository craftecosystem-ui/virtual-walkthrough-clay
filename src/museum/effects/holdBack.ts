/**
 * Keeps objects off the picture for a while: they wait on a spare layer, which no camera draws, and go back to the layers
 * they came from. Precompile.tsx holds what arrives late until its programs are compiled.
 */
import type * as THREE from 'three'

export const HOLD_LAYER = 31

/** Whether an object is being held back. */
export const heldBack = (o: THREE.Object3D) => o.layers.isEnabled(HOLD_LAYER)

/** Holds these objects back until the function it returns is called; one that is held already is left to who holds it. */
export function holdBack(objects: readonly THREE.Object3D[]): () => void {
  const held = objects.filter((o) => !heldBack(o)).map((o) => [o, o.layers.mask] as const)
  for (const [o] of held) o.layers.set(HOLD_LAYER)
  return () => {
    // asked of the layers themselves: the mask of layer 31 is not the number 1 << 31, which is negative
    for (const [o, mask] of held) if (heldBack(o)) o.layers.mask = mask
  }
}
