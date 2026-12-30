/** How opaque a see-through part of a model is drawn: plain alpha, see mergeScene (GLTFModel.tsx). */
export const GLASS = 0.35

/**
 * Which part of a file is its glass. The lantern's file has it the wrong way round: its metal is marked as
 * letting all light through and its glass as opaque, so the metal stood there like a ghost with the wall showing through.
 */
export function isGlass(name: string, transmission: number): boolean {
  if (name === 'Lantern_01_brass') return false
  return name === 'Lantern_01_glass' || transmission > 0
}
