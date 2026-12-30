/** The Haat's glowing cloth is seen in the room, never over its walls (architecture/haatCloth.ts). */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { HAAT_OPENING, seenThroughOpening } from '../../src/museum/architecture/haatCloth'
import { DEG } from '../../src/museum/config/museum'
import { SAT_WALL, satellite } from '../../src/museum/config/satellites'

const shop = satellite('shop')
const at = (r: number, deg: number, y: number) => [r * Math.cos(deg * DEG), y, r * Math.sin(deg * DEG)] as const
const range = (a: number, b: number, step: number) => Array.from({ length: Math.floor((b - a) / step + 1e-9) + 1 }, (_, i) => a + i * step)
// the cloth as Satellites.tsx lays it, out over the walls
const cloth = range(22.8, SAT_WALL.outerOuter + 0.12, 0.3).flatMap((r) => range(shop.fromDeg - 0.8, shop.toDeg + 2.5, 0.6).map((d) => at(r, d, shop.height + 0.4)))
const inRoom = (x: number, z: number, m: number) => {
  const r = Math.hypot(x, z)
  const across = (deg: number) => z * Math.cos(deg * DEG) - x * Math.sin(deg * DEG)
  return r > SAT_WALL.innerFace + m && r < SAT_WALL.outerFace - m && across(shop.fromDeg) > SAT_WALL.t / 2 + m && across(shop.toDeg) < -SAT_WALL.t / 2 - m
}

it('in the room, all of the cloth that the walls leave free is drawn', () => {
  for (const r of range(24, 32.6, 1.2))
    for (const d of range(shop.fromDeg + 2, shop.toDeg - 2, 3))
      for (const p of cloth) {
        const eye = at(r, d, 1.6)
        const t = (HAAT_OPENING.y - eye[1]) / (p[1] - eye[1])
        // where the line of sight leaves the room's air at the walls' tops
        if (inRoom(eye[0] + (p[0] - eye[0]) * t, eye[2] + (p[2] - eye[2]) * t, 0)) assert.ok(seenThroughOpening(eye, p))
      }
})

it('outside, what is drawn of the cloth lies behind a wall: no strip over it, from the forecourt, the garden or the walk', () => {
  let looked = 0
  for (const x of range(-40, 60, 2.5))
    for (const z of range(-40, 60, 2.5))
      for (const y of [0.9, 1.6, 2.2]) {
        const r = Math.hypot(x, z)
        const a = Math.atan2(z, x) / DEG
        if (r > SAT_WALL.innerC - SAT_WALL.t / 2 && r < SAT_WALL.outerOuter && a > shop.fromDeg - 1 && a < shop.toDeg + 1) continue
        for (const p of cloth) {
          if (!seenThroughOpening([x, y, z], p)) continue
          looked++
          // the line reaches the walls' tops only over the opening, so it came through a wall (or a door) below them
          const t = (HAAT_OPENING.y - y) / (p[1] - y)
          const cx = x + (p[0] - x) * t
          const cz = z + (p[2] - z) * t
          assert.ok(Math.hypot(cx, cz) < SAT_WALL.outerC && Math.hypot(cx, cz) > SAT_WALL.innerC, `from ${x}, ${y}, ${z}`)
        }
      }
  assert.ok(looked > 0)
})
