/**
 * HTML overlay of light and weather (SPECTACLE F9, F15). Owned by WP2; mounted by
 * spectacle/SpectacleOverlays.tsx inside its own error boundary.
 *
 *   - Live sun, once on a device: a quiet offer to let the sun stand as it does where the visitor is
 *     (lighting/place.ts). The browser's own question comes only after the press.
 *   - Live sun at night: once a visit, a quiet offer — "It's night where you are. See it by day?"
 *     After the first offer, never beside it, and not where the sun stays down all day.
 *   - After a monsoon passes, if the curator has confirmed it (`atmosphere {petrichorCaption}`),
 *     one line about petrichor and mitti attar. Silent otherwise: it is a factual claim.
 */
import { useCallback, useEffect, useState } from 'react'
import { useT } from '../../i18n'
import { bucketOf, hoursNow, noonElevation, today } from '../../lighting/atmosphere/dayCurve'
import { canLocate, locate } from '../../lighting/place'
import { useWeather } from '../../lighting/weather/weatherState'
import { useArrival } from '../../navigation/ArrivalFlight'
import { useMuseum } from '../../state/store'
import { useAtmosText } from '../../ui/atmosphereText'
import { usePlace } from '../../ui/usePlace'
import { kindProps } from '../settings'
import '../../ui/atmosphere.css'

const TOAST_KEY = 'clay.nightToast.v1'
const TOAST_MS = 14000
const NOTE_MS = 11000
const PLACE_KEY = 'clay.placeOffer.v1'
const ANSWER_MS = 5000

type Offer = 'wait' | 'offer' | 'asking' | 'done' | 'none' | 'over'

/** `onOver`: answered, passed by, or nothing to offer. */
function PlaceOffer({ onOver }: { onOver: () => void }) {
  const t = useT()
  const phase = useMuseum((s) => s.phase)
  const mode = useMuseum((s) => s.timeMode)
  const { exact } = usePlace()
  // not over the arrival film and its title
  const flying = useArrival((s) => s.active)
  const [offer, setOffer] = useState<Offer>('wait')

  useEffect(() => {
    if (phase !== 'entered' || mode !== 'live' || offer !== 'wait' || flying) return
    let seen = false
    try {
      seen = localStorage.getItem(PLACE_KEY) === '1'
    } catch {
      /* storage blocked: offer once per page */
    }
    if (seen || exact || !canLocate()) return setOffer('over')
    const id = window.setTimeout(() => {
      setOffer('offer')
      try {
        localStorage.setItem(PLACE_KEY, '1')
      } catch {
        /* ignore */
      }
    }, 2500)
    return () => window.clearTimeout(id)
  }, [phase, mode, exact, offer, flying])
  useEffect(() => {
    if (offer === 'over') return onOver()
    if (offer === 'wait' || offer === 'asking') return
    const id = window.setTimeout(() => setOffer('over'), offer === 'offer' ? TOAST_MS : ANSWER_MS)
    return () => window.clearTimeout(id)
  }, [offer, onOver])
  // answered in the day dial meanwhile
  useEffect(() => {
    if (exact && offer === 'offer') setOffer('over')
  }, [exact, offer])

  if (offer === 'wait' || offer === 'over') return null
  return (
    <div className="ui-atmos-toast ui-panel" role="status" aria-live="polite">
      <span>{t(`place.${offer}`)}</span>
      {offer === 'offer' && (
        <span className="ui-atmos-toast__actions">
          <button
            type="button"
            className="ui-btn"
            onClick={() => {
              setOffer('asking')
              void locate().then((ok) => setOffer(ok ? 'done' : 'none'))
            }}
          >
            {t('place.use')}
          </button>
          <button type="button" className="ui-btn ui-btn--ghost" onClick={() => setOffer('over')}>
            {t('place.notNow')}
          </button>
        </span>
      )}
    </div>
  )
}

function NightToast({ ready }: { ready: boolean }) {
  const t = useT()
  const tx = useAtmosText()
  const phase = useMuseum((s) => s.phase)
  const mode = useMuseum((s) => s.timeMode)
  const [show, setShow] = useState(false)

  useEffect(() => {
    if (!ready || phase !== 'entered' || mode !== 'live') return
    let seen = false
    try {
      seen = sessionStorage.getItem(TOAST_KEY) === '1'
    } catch {
      /* storage blocked: offer once per page */
    }
    if (seen) return
    const night = bucketOf(today(), hoursNow()) === 'night' && noonElevation(today()) > 1.5
    if (!night) return
    const show = window.setTimeout(() => {
      setShow(true)
      try {
        sessionStorage.setItem(TOAST_KEY, '1')
      } catch {
        /* ignore */
      }
    }, 2500)
    return () => window.clearTimeout(show)
  }, [ready, phase, mode])

  useEffect(() => {
    if (!show) return
    const id = window.setTimeout(() => setShow(false), TOAST_MS)
    return () => window.clearTimeout(id)
  }, [show])
  // a change of time from anywhere answers the question
  useEffect(() => {
    if (show && mode !== 'live') setShow(false)
  }, [show, mode])

  if (!show) return null
  return (
    <div className="ui-atmos-toast ui-panel" role="status" aria-live="polite">
      <span>{t('place.nightOffer')}</span>
      <span className="ui-atmos-toast__actions">
        <button
          type="button"
          className="ui-btn"
          onClick={() => {
            useMuseum.getState().setTimeOfDay('midday')
            setShow(false)
          }}
        >
          {tx('byDay')}
        </button>
        <button type="button" className="ui-btn ui-btn--ghost" onClick={() => setShow(false)}>
          {tx('stayNight')}
        </button>
      </span>
    </div>
  )
}

function PetrichorNote() {
  const tx = useAtmosText()
  const allowed = kindProps('atmosphere').petrichorCaption === true
  const weather = useWeather((s) => s.weather)
  const rain = useWeather((s) => s.rain)
  const [rained, setRained] = useState(false)
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (rain > 0.5) setRained(true)
  }, [rain])
  useEffect(() => {
    if (allowed && rained && weather === 'clear' && rain === 0) {
      setRained(false)
      setShow(true)
    }
  }, [allowed, rained, weather, rain])
  useEffect(() => {
    if (!show) return
    const id = window.setTimeout(() => setShow(false), NOTE_MS)
    return () => window.clearTimeout(id)
  }, [show])
  if (!show) return null
  return (
    <p className="ui-atmos-note ui-panel" role="status" aria-live="polite">
      {tx('petrichor')}
    </p>
  )
}

export function AtmosphereOverlay() {
  const [placed, setPlaced] = useState(false)
  const onOver = useCallback(() => setPlaced(true), [])
  return (
    <>
      <PlaceOffer onOver={onOver} />
      <NightToast ready={placed} />
      <PetrichorNote />
    </>
  )
}
