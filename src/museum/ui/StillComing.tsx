import { useEffect, useState } from 'react'
import { zoneAt, type ZoneId } from '../config/layout'
import { useT } from '../i18n'
import { comingIn, useComingWorks } from '../models/coming'
import { useMuseum } from '../state/store'
import { visitor } from '../state/visitor'

/** One quiet line while works of the room one stands in are still on their way: their stands are empty until then. */
export function StillComing() {
  const works = useComingWorks((s) => s.works)
  const inside = useMuseum((s) => s.phase === 'entered')
  const t = useT()
  const [zone, setZone] = useState<ZoneId>()
  const any = inside && works.size > 0
  useEffect(() => {
    if (!any) return
    const look = () => setZone(zoneAt(visitor.x, visitor.z)?.id)
    look()
    const id = window.setInterval(look, 400)
    return () => window.clearInterval(id)
  }, [any])
  const n = any ? comingIn(works, zone) : 0
  // a work that only passes through the graphics card for a moment is not worth a line
  const [long, setLong] = useState(false), some = n > 0
  useEffect(() => {
    if (!some) return
    const id = window.setTimeout(() => setLong(true), 700)
    return () => {
      window.clearTimeout(id)
      setLong(false)
    }
  }, [some])
  const text = some && long ? t('hud.stillComing', { n }) : ''
  // read out once a room, not at every number
  const [said, setSaid] = useState<{ zone?: ZoneId; text: string }>({ text: '' })
  if (text && zone !== said.zone) setSaid({ zone, text })
  return (
    <>
      <p className="ui-coming" aria-hidden="true">
        {text}
      </p>
      <p className="ui-sr-only" role="status">
        {text ? said.text : ''}
      </p>
    </>
  )
}
