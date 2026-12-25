/**
 * TrackRail + TrackSpot: visible warm-white track fixtures with a real SpotLight.
 * The fixture head is oriented at its target; the light has no shadow map
 * (cones are tight and aimed at walls, so leakage is negligible and cheap).
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { zoneAt } from '../config/layout'
import type { Vec3 } from '../config/museum'
import { batchTag } from '../models/staticBatch'
import { kelvinToHex, LIGHTING } from '../config/lighting'
import { useMaterials } from '../materials/materials'
import type { Rail } from './tracks'
import { isSconceMount, railAbove, railPoints } from './tracks'
import { registerSpot } from './SpotPool'
import type { Work } from '../sutradhar/lamps'

const headGeo = new THREE.CylinderGeometry(0.032, 0.036, 0.13, 20, 1, false)
headGeo.rotateX(Math.PI / 2) // axis along z
const lensGeo = new THREE.CircleGeometry(0.027, 20)
const stemGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.09, 8)
const adapterGeo = new THREE.BoxGeometry(0.05, 0.03, 0.05)

/**
 * The pavilion's accent colour: 3300 K warm white, partly adapted (PDF "warm white to neutral");
 * it sits between the 3000 K of the config's track default and the 3500 K cove and keeps the
 * red clays from going orange.
 */
export const TRACK_COLOR = kelvinToHex(Math.max(LIGHTING.track.colorK, 3300), LIGHTING.track.chromaticAdaptation * 0.9)

const lensMat = new THREE.MeshStandardMaterial({
  color: '#fff6e8',
  emissive: new THREE.Color(TRACK_COLOR),
  emissiveIntensity: 3.2,
  roughness: 0.4,
  toneMapped: true,
})

/** The rail itself: a straight run, or an arc drawn as short straight segments. */
export function TrackRail({ rail }: { rail: Rail }) {
  const m = useMaterials()
  const segments = useMemo(() => {
    const pts = railPoints(rail, 0.6)
    return pts.slice(1).map((b, i) => {
      const a = new THREE.Vector3(...pts[i])
      const d = new THREE.Vector3(...b).sub(a)
      const mid = a.clone().addScaledVector(d, 0.5)
      return { position: mid.toArray() as Vec3, length: d.length(), rotY: Math.atan2(d.x, d.z) }
    })
  }, [rail])
  return (
    <group>
      {segments.map((sg, i) => (
        <mesh key={i} position={sg.position} rotation={[0, sg.rotY, 0]} material={m.trackBlack}>
          <boxGeometry args={[0.035, 0.022, sg.length + 0.01]} />
        </mesh>
      ))}
    </group>
  )
}

interface TrackSpotProps {
  position: Vec3
  target: Vec3
  intensity: number
  /** Full cone half-angle (rad). */
  angle: number
  penumbra?: number
  color?: string
  /** Render the light itself (false = fixture only, e.g. on low quality). */
  lit?: boolean
  /** The works it lights. */
  works?: readonly Work[]
}

export function TrackSpot({ position, target, intensity, angle, penumbra = LIGHTING.track.penumbra, color = TRACK_COLOR, lit = true, works }: TrackSpotProps) {
  const m = useMaterials()
  const head = useRef<THREE.Group>(null)
  const [px, py, pz] = position
  const [tx, ty, tz] = target
  const lights = JSON.stringify(works ?? [])

  useLayoutEffect(() => {
    head.current?.lookAt(new THREE.Vector3(tx, ty, tz))
  }, [tx, ty, tz])

  // The actual light comes from the shared SpotPool (see SpotPool.tsx).
  useEffect(() => {
    if (!lit) return
    return registerSpot({ position: [px, py, pz], target: [tx, ty, tz], intensity, angle, penumbra, color, works: JSON.parse(lights) as Work[] })
  }, [lights, lit, px, py, pz, tx, ty, tz, intensity, angle, penumbra, color])

  // Heads hang from the rail above them (the balcony soffit, the slab), else on a short monopoint stem.
  const railTop = railAbove(px, pz, py)
  const stemLen = Math.max(0.02, railTop - 0.011 - py)
  // a podium's light comes from its brass wall sconce, which lighting/Fixtures.tsx draws
  if (isSconceMount(position)) return null

  // still once aimed: drawn in its zone's batches (models/staticBatch.tsx)
  return (
    <group name="track-spot" userData={batchTag(zoneAt(px, pz)?.id, px, pz)}>
      {/* stem from rail adapter to head pivot */}
      <mesh position={[px, railTop - 0.026, pz]} geometry={adapterGeo} material={m.trackBlack} />
      <mesh position={[px, py + stemLen / 2, pz]} scale={[1, stemLen / 0.09, 1]} geometry={stemGeo} material={m.trackBlack} />
      <group ref={head} position={position}>
        <mesh geometry={headGeo} material={m.trackBlack} position={[0, 0, 0.02]} castShadow={false} />
        <mesh geometry={lensGeo} material={lensMat} position={[0, 0, 0.0855]} />
      </group>
    </group>
  )
}

/** Cone half-angle that covers a rectangle of size w×h at a given distance, with soft margin. */
export function coverAngle(w: number, h: number, distance: number, spread = 1) {
  const radius = Math.hypot(w / 2, h / 2)
  return Math.min(Math.PI / 3, Math.atan(radius / Math.max(0.3, distance)) * 1.6 * spread)
}
