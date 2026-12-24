/**
 * The day dial's second line: use the visitor's own location for the sun, or forget it. The browser
 * asks its question only after the press; lighting/place.ts keeps the answer on this device.
 */
import { useState } from 'react'
import { useT } from '../i18n'
import type { DictKey } from '../i18n/en'
import { canLocate, forgetPlace, locate } from '../lighting/place'
import { usePlace } from './usePlace'

export function PlaceRow() {
  const t = useT()
  const { exact } = usePlace()
  const [said, setSaid] = useState<DictKey | null>(null)
  if (!exact && !canLocate()) return null
  const asking = said === 'place.asking'
  const press = async () => {
    if (exact) {
      forgetPlace()
      return setSaid('place.forgotten')
    }
    setSaid('place.asking')
    setSaid((await locate()) ? 'place.done' : 'place.none')
  }
  return (
    <div className="ui-atmos__place">
      <button type="button" className="ui-atmos__chip" aria-describedby="ui-place-note" title={t('place.note')} disabled={asking} onClick={() => void press()}>
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
          <path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" />
          <circle cx="12" cy="10" r="2.2" />
        </svg>
        {t(exact ? 'place.forget' : 'place.use')}
      </button>
      <p role="status">{said ? t(said) : ''}</p>
      <p id="ui-place-note" className="ui-sr-only">
        {t('place.note')}
      </p>
    </div>
  )
}
