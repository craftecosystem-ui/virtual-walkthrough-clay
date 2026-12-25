/**
 * Values this museum reads from Sutradhar (`sd_values`), put in place before the scene is imported (content/content.ts).
 * What there is to set, and what of it can be used, is in settings.ts. The server sends them only when SUTRADHAR_VALUES=1
 * (server/sutradhar.ts). What walks and looks reads MUSEUM.visitor at every step; the rest asks `setting` itself.
 */
import { ARTWORKS } from '../config/artworks'
import { EXHIBITS } from '../config/exhibits'
import { INFOGRAPHICS } from '../config/infographics'
import { PODIUM, PODIUM_HOODS, PODIUM_SLOTS } from '../config/layout'
import { MUSEUM } from '../config/museum'
import { SCENE_OBJECTS } from '../config/objects'
import { VIDEOS } from '../config/videos'
import { cleanRows, held, hold, setting, stand } from './settings'
import { hideWorks } from './works'
import { dress } from './look'
import { startLang } from '../i18n'

const BUILT_LOOK = MUSEUM.visitor.lookSensitivity

/** Resolves when the language they ask for has its words. */
export function applyValues(values: unknown, exhibition?: string): Promise<unknown> {
  hold(cleanRows(values))
  stand({ exhibition })
  const spoken = startLang()
  dress()
  const v = MUSEUM.visitor as { walkSpeed: number; briskSpeed: number; eyeHeight: number; fov: number; lookSensitivity: number }
  v.walkSpeed = setting('walking', 'speed')
  v.briskSpeed = Math.max(setting('walking', 'run'), v.walkSpeed)
  v.eyeHeight = setting('walking', 'eyes')
  v.fov = setting('walking', 'wide')
  v.lookSensitivity = BUILT_LOOK * setting('walking', 'look')
  hideWorks(held(), { artworks: ARTWORKS, exhibits: EXHIBITS, infographics: INFOGRAPHICS, videos: VIDEOS, objects: SCENE_OBJECTS })
  refit()
  return spoken
}

/** The surface of sourced models, and the glass over works on podiums. */
function refit() {
  if (!held().some((r) => r.key === 'works.finish' || r.key === 'works.hood')) return
  for (const o of SCENE_OBJECTS) {
    const at = { work: { type: 'objects', id: o.id } }
    const finish = setting('works', 'finish', at)
    if (finish !== 'own') o.props = { ...o.props, finish }
    const hood = setting('works', 'hood', at)
    const slot = hood === 'own' ? undefined : PODIUM_SLOTS.find((p) => Math.hypot(o.position[0] - p.x, o.position[2] - p.z) < PODIUM.size / 2)
    if (!slot) continue
    const has = PODIUM_HOODS.ids.includes(slot.id)
    const wants = hood === 'glass' && (o.height ?? 1) < PODIUM_HOODS.height - 0.04
    if (has === wants) continue
    // the glass stands on a brass band as thick as `base`: what it covers stands on that too
    const hoods = PODIUM_HOODS as { ids: readonly string[] }
    hoods.ids = wants ? [...hoods.ids, slot.id] : hoods.ids.filter((id) => id !== slot.id)
    o.position = [o.position[0], o.position[1] + (wants ? PODIUM_HOODS.base : -PODIUM_HOODS.base), o.position[2]]
  }
}
