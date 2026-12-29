/** What sight.test.ts looks for: every work, sign and object with points on it, and the zones it is drawn with. */
import { SIGNS, TRAIL } from '../../src/museum/config/amenities'
import { ARTWORKS } from '../../src/museum/config/artworks'
import { DECOR } from '../../src/museum/config/decor'
import { INFOGRAPHICS } from '../../src/museum/config/infographics'
import { SURFACES, surfacePoint, type SurfaceId, type ZoneId } from '../../src/museum/config/layout'
import { ARCH, KEY, MUSEUM, polar } from '../../src/museum/config/museum'
import { SCENE_OBJECTS } from '../../src/museum/config/objects'
import { NOTCH_DOOR, SAT_WALL, SATELLITES } from '../../src/museum/config/satellites'

export type P3 = readonly [number, number, number]
export interface Thing {
  id: string
  zones: readonly ZoneId[]
  points: P3[]
}

/** What stands in a niche of the ring wall is looked for just before the niche. */
function before([x, y, z]: P3): P3 {
  const r = Math.hypot(x, z)
  const k = r > KEY.ringR - 0.1 && r < KEY.ringOuterR ? (KEY.ringR - 0.3) / r : 1
  return [x * k, y, z * k]
}
const hung = (id: string, surface: SurfaceId, at: number, height = 1.6): Thing => ({
  id,
  zones: [SURFACES[surface].zone],
  points: [-0.4, 0, 0.4].map((d) => surfacePoint(surface, at + d, height, 0.15).position),
})

export const THINGS: Thing[] = [
  // the few objects set out from the drum's centre are drawn along whole walls by their own files
  ...SCENE_OBJECTS.filter((o) => o.position[0] !== 0 || o.position[2] !== 0).map((o) => {
    const [x, y, z] = o.position
    return { id: `object ${o.id}`, zones: [o.zone], points: [0.15, 0.9].map((k) => before([x, y + k * (o.height ?? 1), z])) }
  }),
  ...ARTWORKS.map((a) => hung(`artwork ${a.id}`, a.placement.surface, a.placement.at)),
  ...INFOGRAPHICS.map((a) => hung(`panel ${a.id}`, a.placement.surface, a.placement.at)),
  ...DECOR.flatMap((g) => g.treatments.flatMap((t) => (t.type === 'medallion' ? [{ ...hung(`decor ${g.id}`, t.surface, t.at, t.centerHeight), zones: g.zones }] : []))),
  ...SIGNS.map((s) => ({ id: `sign ${s.id}`, zones: s.zones, points: [0.6, 1.6].map((y): P3 => [s.position[0], y, s.position[2]]) })),
  ...TRAIL.map((m) => ({ id: `medallion ${m.id}`, zones: [m.zone], points: [[m.position[0], m.position[1], m.position[2]] as P3] })),
]

/** Every way from room to room: its middle and the direction through it. */
export const WAYS: { id: string; x: number; z: number; nx: number; nz: number }[] = [
  ...Object.entries(ARCH).map(([id, a]) => {
    const [x, z] = polar(KEY.ringC, a.midDeg)
    return { id: `arch ${id}`, x, z, nx: x / KEY.ringC, nz: z / KEY.ringC }
  }),
  ...([['notch d', MUSEUM.drum.dNotchDeg], ['notch ne', MUSEUM.drum.neNotchDeg]] as const).map(([id, deg]) => {
    const [x, z] = polar(NOTCH_DOOR.rC, deg)
    return { id, x, z, nx: -z / NOTCH_DOOR.rC, nz: x / NOTCH_DOOR.rC }
  }),
  ...SATELLITES.map((s) => {
    const [x, z] = polar(SAT_WALL.innerC, s.doorDeg)
    return { id: `door ${s.id}`, x, z, nx: x / SAT_WALL.innerC, nz: z / SAT_WALL.innerC }
  }),
  { id: 'portal', x: 0, z: KEY.annexEndZ + 0.3, nx: 0, nz: 1 },
  { id: 'annex mouth', x: 0, z: KEY.annexMouthZ, nx: 0, nz: 1 },
]
