/**
 * The answer to a click on the floor: the ring stays where one is going until one is there, and two ripples run out
 * from it. In the style of the ring under the pointer (architecture/Floor.tsx); for a finger too, which has no pointer
 * to hover with. With reduced motion only the ring. Mounted from the start, so its shader is compiled with the rest.
 */
import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import { useMuseum } from '../state/store'
import { floorMark, goingToMark, RING, ripple } from './goalMark'
import { setting } from '../sutradhar/settings'

const LIFT = 0.005

export function FloorMark() {
  const root = useRef<THREE.Group>(null)
  const meshes = useRef<(THREE.Mesh | null)[]>([])
  useFrame((_, dt) => {
    const g = root.current
    const [ring, first, second] = meshes.current
    if (!g || !ring || !first || !second) return
    // a slow first frame does not swallow the ripple
    floorMark.since += Math.min(dt, 0.05)
    const show = (m: THREE.Mesh, opacity: number) => {
      ;(m.material as THREE.MeshBasicMaterial).opacity = opacity
      m.visible = opacity > 0.01
    }
    const mat = ring.material as THREE.MeshBasicMaterial
    show(ring, mat.opacity + ((goingToMark() ? 0.75 : 0) - mat.opacity) * (1 - Math.exp(-10 * dt)))
    const still = useMuseum.getState().reducedMotion || !setting('walking', 'ripple')
    ;[first, second].forEach((m, i) => {
      const [r, o] = still ? [RING.outer, 0] : ripple(floorMark.since, i === 1)
      m.scale.setScalar(r / RING.outer)
      show(m, o)
    })
    if (ring.visible || first.visible) g.position.set(floorMark.x, floorMark.y + LIFT, floorMark.z)
  })
  return (
    <group ref={root} name="floor-mark">
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(m) => {
            meshes.current[i] = m
          }}
          rotation={[-Math.PI / 2, 0, 0]}
          visible={false}
          raycast={() => null}
          renderOrder={2}
        >
          <ringGeometry args={[i ? RING.outer - 0.022 : RING.inner, RING.outer, 64]} />
          <meshBasicMaterial color={RING.color} transparent opacity={0} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  )
}
