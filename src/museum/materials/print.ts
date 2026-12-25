import * as THREE from 'three'

export const PRINT = {
  card: { own: 0.8, room: 0.04 },
  sign: { own: 0.9, room: 0.25 },
} as const

export function printedMaterial(map: THREE.Texture, kind: keyof typeof PRINT): THREE.MeshLambertMaterial {
  const { own, room } = PRINT[kind]
  return new THREE.MeshLambertMaterial({ name: `print-${kind}`, map, emissiveMap: map, color: new THREE.Color().setScalar(room), emissive: '#ffffff', emissiveIntensity: own })
}
