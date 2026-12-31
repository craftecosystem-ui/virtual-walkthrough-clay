/**
 * The first pictures of a room carry its shapes, its pictures and the last work on its programs to the graphics chip, and everything in one picture (shadows, mirror, scene, shading of corners, glow) was
 * handed over at once. A Mac without a card of its own then lost its graphics on High, a quarter of a minute to a minute after going in. So the first few pictures of each room are given pass by pass, each
 * waited for; all the others as ever. Waiting for longer (as long as pictures were slow) kept the graphics too, but held up the files that were still coming. Nothing in the picture changes.
 */
import { addAfterEffect, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type * as THREE from 'three'
import { zoneAt } from '../config/layout'
import { useMuseum } from '../state/store'
import { isWebGPU } from '../utils/renderer'

/** So many pictures of a new room are waited for pass by pass. */
const FIRST = 4

export function OnePassAtATime() {
  const gl = useThree((s) => s.gl), camera = useThree((s) => s.camera)
  const on = useRef(false), left = useRef(0), room = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (isWebGPU()) return
    const c = gl.getContext() as WebGL2RenderingContext, draw = gl.render, pixel = new Uint8Array(4)
    // to read one pixel is to wait for everything handed over before
    const caughtUp = () => {
      const from = c.getParameter(c.READ_FRAMEBUFFER_BINDING)
      c.bindFramebuffer(c.READ_FRAMEBUFFER, null)
      c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, pixel)
      c.bindFramebuffer(c.READ_FRAMEBUFFER, from)
    }
    let inside = false
    const cut: THREE.WebGLRenderer['render'] = (scene, cam) => {
      if (!on.current || inside || gl.xr.isPresenting) return draw.call(gl, scene, cam)
      inside = true
      try {
        draw.call(gl, scene, cam)
        caughtUp()
      } finally {
        inside = false
      }
    }
    gl.render = cut
    const after = addAfterEffect(() => { on.current = false })
    return () => {
      after()
      if (gl.render === cut) gl.render = draw
    }
  }, [gl])
  useFrame(() => {
    if (!useMuseum.getState().sceneCompiled) return
    const id = zoneAt(camera.position.x, camera.position.z)?.id
    left.current = id !== room.current ? FIRST : Math.max(0, left.current - 1)
    room.current = id
    on.current = left.current > 0
  })
  return null
}
