// before anything that may start a worker
import './museum/utils/ownWorkers'
import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { useEffect, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { LIGHTING } from './museum/config/lighting'
import { MUSEUM } from './museum/config/museum'
import { autoBounds, dprFloor, QUALITY_ORDER, QUALITY_PRESETS, rememberAutoTier, withDevOverrides } from './museum/config/quality'
import { DebugOverlay } from './museum/debug/DebugOverlay'
import { MuseumScene } from './museum/MuseumScene'
import { suppressArrival, useArrival } from './museum/navigation/ArrivalFlight'
import { setOff } from './museum/navigation/focus'
import { tour, useTour } from './museum/tour/engine'
import { useMuseum } from './museum/state/store'
import { HoldPace } from './museum/effects/HoldPace'
import { isHeld } from './museum/effects/roomReady'
import { usePrecompileProgress } from './museum/effects/precompileProgress'
import { culling } from './museum/navigation/clip'
import { teleport, visitor } from './museum/state/visitor'
import { InspectModal } from './museum/ui/InspectModal'
import { travel } from './museum/ui/Minimap'
import { UIOverlay } from './museum/ui/UIOverlay'
import { hasWebGL, WebGLUnsupported } from './museum/ui/WebGLUnsupported'
import { ErrorBoundary } from './museum/utils/ErrorBoundary'
import { getLang, numberIn, tr, useT } from './museum/i18n'
import { reportError } from './museum/utils/errorReporter'
import { cameBack, forgetPlace, graphicsBack, keepPlace, LATER, levelAfterLoss, placeKept, SOON } from './museum/utils/lostGraphics'
import { webgpuGL, webgpuRequested } from './museum/utils/renderer'
import { setSpectacleOff } from './museum/spectacle/settings'

// Small automation/debug handle (used by scripts/screenshots.mjs and handy in the console).
declare global {
  interface Window {
    __museum?: { teleport: typeof teleport; travel: typeof travel; walk: typeof setOff; tour: typeof tour; touring: typeof useTour; visitor: typeof visitor; store: typeof useMuseum; culling: typeof culling; gl?: THREE.WebGLRenderer }
  }
}
window.__museum = { teleport, travel, walk: setOff, tour, touring: useTour, visitor, store: useMuseum, culling }

// The graphics were lost for good and the page was loaded again: the visitor goes on where they stood, at the level that was left
const kept = placeKept()
if (kept) {
  Object.assign(visitor, { x: kept.x, z: kept.z, yaw: kept.yaw, pitch: kept.pitch })
  useMuseum.setState({ tier: kept.tier })
  cameBack.yes = true
  suppressArrival()
}

/**
 * Adaptive quality, for "Auto" only: a level the visitor picked is pinned, whatever the frame rate.
 *  • continuous resolution scaling (no reload, every ~1 s) between the screen's own resolution (up to the tier's cap)
 *    and `dprFloor` (config/quality.ts): never below one picture pixel per page pixel from Medium up;
 *  • never a tier change during the visit: a tier change remounts the canvas and recompiles its
 *    programs ("Applying graphics settings…"), which on a laptop GPU kept the visitor waiting for
 *    minutes. A device that keeps falling short drops the spectacle's costly extras (shaft, motes,
 *    halos, mirror, smoke, grade; every geometry stays) at once, and its next visit starts a tier
 *    lower (config/quality.ts rememberAutoTier).
 *  • nothing gives way while a piece is in the 3D viewer: its frames are no measure of the museum's.
 */
const adaptive = { declined: false }

function AdaptiveQuality() {
  const quality = useMuseum((s) => s.quality)
  const phase = useMuseum((s) => s.phase)
  const tier = useMuseum((s) => s.tier)
  const inspecting = useMuseum((s) => s.inspecting !== null)
  const setDpr = useThree((s) => s.setDpr)
  const flying = useArrival((s) => s.active)
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    // The arrival flight is the heaviest view of the visit: judge the device after it.
    if (phase !== 'entered' || flying) return
    const t = setTimeout(() => setArmed(true), 5000)
    return () => clearTimeout(t)
  }, [phase, tier, flying])
  // a level picked by hand takes back whatever Auto had given up (the canvas does not remount when the tier is the same)
  useEffect(() => {
    if (quality === 'auto') return
    setDpr(withDevOverrides(QUALITY_PRESETS[tier]).dpr)
    if (adaptive.declined) {
      adaptive.declined = false
      setSpectacleOff(false)
    }
  }, [quality, tier, setDpr])
  // each time Auto starts judging (after entry, after the 3D viewer closes) it starts from the full picture
  const judging = quality === 'auto' && armed && !inspecting
  useEffect(() => {
    if (judging) setDpr(withDevOverrides(QUALITY_PRESETS[tier]).dpr)
  }, [judging, tier, setDpr])
  if (!judging) return null
  const [, hi] = QUALITY_PRESETS[tier].dpr
  const deviceMax = Math.min(hi, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1)
  const lo = dprFloor(tier, deviceMax)
  return (
    <PerformanceMonitor
      ms={400}
      iterations={6}
      bounds={autoBounds}
      flipflops={4}
      // starts at the top of the range: factor 1 → the device's DPR (≤ the tier's), factor 0 → the floor
      factor={1}
      onChange={({ factor }) => isHeld() || setDpr(Math.round((lo + (deviceMax - lo) * factor) * 20) / 20)}
      onDecline={() => {
        // held before a room that is made ready: that is no measure of the device
        if (adaptive.declined || isHeld()) return
        adaptive.declined = true
        const i = QUALITY_ORDER.indexOf(useMuseum.getState().tier)
        setSpectacleOff(true)
        rememberAutoTier(QUALITY_ORDER[Math.max(0, i - 1)])
      }}
    />
  )
}

/** A runtime error inside the 3D scene — distinct from "no WebGL" so it isn't misdiagnosed. */
function SceneError() {
  const t = useT()
  return (
    <div className="ui-nogl" role="alert">
      <div className="ui-nogl__inner">
        <div className="ui-kicker">{t('site.kicker')}</div>
        <h1 className="ui-nogl__title">{t('site.name')}</h1>
        <p>{t('stopped.scene')}</p>
        <p>
          <button type="button" className="ui-btn ui-btn--ghost" onClick={() => window.location.reload()}>
            {t('update.now')}
          </button>
        </p>
      </div>
    </div>
  )
}

const Notice = ({ words }: { words: string }) => (
  <div
    role="status"
    style={{
      position: 'fixed',
      left: '50%',
      top: '50%',
      transform: 'translate(-50%, -50%)',
      // under the menus: one may choose while it is prepared
      zIndex: 9,
      padding: '12px 20px',
      borderRadius: 6,
      background: 'rgba(245, 241, 232, 0.92)',
      color: '#2b2621',
      font: '500 13px/1.4 var(--font-ui)',
      letterSpacing: '0.04em',
      boxShadow: '0 12px 32px -12px rgba(43,38,33,.3)',
      pointerEvents: 'none',
    }}
  >
    {words}
  </div>
)

/** Only when it lasts: a visitor held on foot for less than a second is told nothing. */
function Late({ children }: { children: ReactNode }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setShow(true), 900)
    return () => window.clearTimeout(id)
  }, [])
  return show ? children : null
}

export default function App() {
  const tier = useMuseum((s) => s.tier)
  const rebuilt = useMuseum((s) => s.rebuilt)
  const compiled = useMuseum((s) => s.sceneCompiled)
  const entered = useMuseum((s) => s.phase === 'entered')
  const loading = useMuseum((s) => s.phase === 'loading')
  // entered before the first view was ready (the entry screen's safety timeout): say what is happening
  const prep = usePrecompileProgress()
  const preset = withDevOverrides(QUALITY_PRESETS[tier])
  // no: this browser has said so for a while; only the notice is shown then
  const [graphics, setGraphics] = useState<'here' | 'asking' | 'no'>(() => (hasWebGL() ? 'here' : 'asking'))
  const [lost, setLost] = useState(false)

  useEffect(() => {
    if (graphics === 'here' || lost) return
    let wanted = true
    void graphicsBack(hasWebGL, () => wanted, graphics === 'asking' ? SOON : LATER).then((back) => {
      if (wanted && (back || graphics === 'asking')) setGraphics(back ? 'here' : 'no')
    })
    return () => {
      wanted = false
    }
  }, [graphics, lost])
  // the picture is there again: the next page begins at the entrance as ever
  useEffect(() => {
    if (entered && compiled) forgetPlace()
  }, [entered, compiled])

  const preparing = `${tr('hud.preparingMuseum')}${prep.total ? ` ${numberIn(getLang(), Math.round((100 * prep.done) / prep.total))}%` : ''}`
  if (graphics === 'no' || lost) return <WebGLUnsupported inside={entered} />

  return (
    <>
      <div className="museum-canvas">
        <ErrorBoundary key={`${tier}${rebuilt ? ' again' : ''}`} fallback={<SceneError />}>
          {graphics === 'here' && <Canvas
            key={`${tier}${rebuilt ? ' again' : ''}`}
            // behind the loading screen only now and then (effects/BehindTheDoor.tsx)
            frameloop={!compiled || (prep.awaited.length && !prep.held) ? 'never' : loading ? 'demand' : 'always'}
            dpr={preset.dpr}
            // PCF ('percentage'): three r186 removed PCFSoftShadowMap (its PCF path is already filtered).
            shadows={preset.shadows ? 'percentage' : false}
            // `?renderer=webgpu` (experimental, navigator.gpu only) → WebGPURenderer with WebGL fallback.
            gl={webgpuRequested() ? (webgpuGL({ antialias: preset.antialias, toneMappingExposure: LIGHTING.exposure }) as never) : {
              antialias: preset.antialias,
              powerPreference: 'high-performance',
              stencil: false,
              toneMapping: THREE.NeutralToneMapping,
              toneMappingExposure: LIGHTING.exposure,
            }}
            // where the visitor stands, not at the start: no picture runs while a scene is made ready, so nothing else would move the camera there, and after a loss
            // or another level it would be the forecourt that is made ready and not the room they are in (effects/Precompile.tsx)
            camera={{ fov: MUSEUM.visitor.fov, near: 0.05, far: 3000, position: [visitor.x, MUSEUM.visitor.eyeHeight, visitor.z], rotation: [visitor.pitch, visitor.yaw, 0, 'YXZ'] }}
            onCreated={({ gl }) => {
              if (window.__museum) window.__museum.gl = gl
              // asking the driver whether each program is sound makes the page wait for it: the tests do that, not the visit
              gl.debug.checkShaderErrors = process.env.NODE_ENV !== 'production'
              const canvas = gl.domElement
              let answered = false
              // The live canvas lost its graphics: a new picture one level lower, or the page that says it cannot be shown
              const answer = () => {
                if (answered || !canvas.isConnected) return
                answered = true
                const { tier, rebuilt, rebuildAt } = useMuseum.getState()
                const next = levelAfterLoss(tier, rebuilt)
                if (useMuseum.getState().phase === 'entered') keepPlace({ x: visitor.x, z: visitor.z, yaw: visitor.yaw, pitch: visitor.pitch, tier: next ?? levelAfterLoss(tier, false) ?? tier })
                reportError(new Error(next ? `WebGL context lost, picture built anew (${tier} to ${next})` : 'WebGL context lost again'), { kind: 'webgl' })
                if (!next) return setLost(true)
                if (!hasWebGL()) setGraphics('asking')
                rebuildAt(next)
              }
              canvas.addEventListener('webglcontextrestored', answer)
              canvas.addEventListener('webglcontextlost', (e) => {
                e.preventDefault()
                // R3F disposes (and deliberately loses) the old context whenever the Canvas
                // remounts — e.g. on a quality change. Only a loss on the LIVE canvas is a genuine GPU
                // failure; the picture is built anew in any case, so a second for the browser to come to itself is enough.
                window.setTimeout(answer, 1000)
              })
            }}
          >
            <MuseumScene />
            <AdaptiveQuality />
            <HoldPace />
          </Canvas>}
        </ErrorBoundary>
      </div>
      {!compiled && entered && <Notice words={prep.first ? preparing : tr('hud.applyingGraphics')} />}
      {compiled && entered && prep.held && (
        <Late>
          <Notice words={preparing} />
        </Late>
      )}
      <UIOverlay />
      <ErrorBoundary fallback={null}>
        <InspectModal />
      </ErrorBoundary>
      <DebugOverlay />
    </>
  )
}
