/**
 * The Haat's glowing cloth hangs over its open lattice and reaches out over the walls, so that nobody in the room finds the
 * sky beside it. It is for the room only: from the forecourt or the walk its rim would stand over the wall as a pale strip.
 * So a point of it is drawn only where the line of sight to it goes up through the opening the lattice lies in.
 */
import type * as THREE from 'three'
import { DEG } from '../config/museum'
import { SAT_WALL, satellite } from '../config/satellites'

const shop = satellite('shop')
/** The walls' tops, where the opening begins, and the opening itself up to the walls' middles (radius in m, plan angle in radians). */
export const HAAT_OPENING = {
  y: shop.height,
  r0: SAT_WALL.innerFace - 0.05,
  r1: SAT_WALL.outerFace + 0.05,
  a0: shop.fromDeg * DEG,
  a1: shop.toDeg * DEG,
}

type P = readonly [number, number, number]

/** Whether an eye sees this point of the cloth through the opening. The shader below asks the same. */
export function seenThroughOpening(eye: P, point: P): boolean {
  if (eye[1] >= HAAT_OPENING.y) return false
  const t = (HAAT_OPENING.y - eye[1]) / (point[1] - eye[1])
  const x = eye[0] + (point[0] - eye[0]) * t
  const z = eye[2] + (point[2] - eye[2]) * t
  const r = Math.hypot(x, z)
  const a = Math.atan2(z, x)
  return r >= HAAT_OPENING.r0 && r <= HAAT_OPENING.r1 && a >= HAAT_OPENING.a0 && a <= HAAT_OPENING.a1
}

const n = (v: number) => v.toFixed(5)

/** Props for the cloth's material. */
export const forTheRoomOnly = {
  onBeforeCompile: (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCloth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = (modelMatrix * vec4(position, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCloth;').replace(
      '#include <clipping_planes_fragment>',
      /* glsl */ `#include <clipping_planes_fragment>
  if (cameraPosition.y >= ${n(HAAT_OPENING.y)}) discard;
  vec2 through = mix(cameraPosition.xz, vCloth.xz, (${n(HAAT_OPENING.y)} - cameraPosition.y) / (vCloth.y - cameraPosition.y));
  float throughR = length(through);
  float throughA = atan(through.y, through.x);
  if (throughR < ${n(HAAT_OPENING.r0)} || throughR > ${n(HAAT_OPENING.r1)} || throughA < ${n(HAAT_OPENING.a0)} || throughA > ${n(HAAT_OPENING.a1)}) discard;`,
    )
  },
  customProgramCacheKey: () => 'haat-cloth',
}
