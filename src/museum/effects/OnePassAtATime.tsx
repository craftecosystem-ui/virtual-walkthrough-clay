/**
 * The first pictures with a new room in them carry its shapes, its pictures and the last work on its programs to the graphics chip, and everything in one picture (shadows, mirror, scene, shading of corners,
 * glow) was handed over at once. A Mac without a card of its own then lost its graphics on High, half a minute after going in. So the first few pictures since a room came into sight are given pass by pass,
 * each waited for; all the others as ever. Into sight, not entered: through the entrance door the court is in the picture before anybody is in it. Waiting for longer (as long as pictures were slow) kept the
 * graphics too, but held up the files that were still coming. Nothing in the picture changes.
 */
import { addAfterEffect, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type * as THREE from 'three'
import { cameIntoSight } from '../navigation/zoneCulling'
import { useMuseum } from '../state/store'
import { isWebGPU } from '../utils/renderer'

/** So many pictures since a room came into sight are waited for pass by pass. */
const FIRST = 4

export function OnePassAtATime() {
  const gl = useThree((s) => s.gl)
  const drawing = useRef(false)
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
    let times = -1, left = 0
    const cut: THREE.WebGLRenderer['render'] = (scene, cam) => {
      if (!drawing.current || inside || gl.xr.isPresenting) return draw.call(gl, scene, cam)
      if (times !== cameIntoSight.times) {
        times = cameIntoSight.times
        left = FIRST
      }
      if (!left) return draw.call(gl, scene, cam)
      inside = true
      try {
        draw.call(gl, scene, cam)
        caughtUp()
      } finally {
        inside = false
      }
    }
    gl.render = cut
    const after = addAfterEffect(() => {
      if (drawing.current && left) left--
      drawing.current = false
    })
    return () => {
      after()
      if (gl.render === cut) gl.render = draw
    }
  }, [gl])
  useFrame(() => {
    drawing.current = useMuseum.getState().sceneCompiled
  })
  return null
}
