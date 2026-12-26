import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MUSEUM } from '../../src/museum/config/museum'
import { ZONES } from '../../src/museum/config/layout'
import { resolveCircle, segmentBlocked } from '../../src/museum/navigation/collision'
import { inSteps, MOST_S, STEP_S } from '../../src/museum/navigation/pace'
import { advance, ARRIVAL_T, doorOf, pathLength, pathPoint, pathY, PERCH_IDS, PERCH_PATHS, projectOnPath, ridePose, rideSeconds, route, type PerchPath } from '../../src/museum/navigation/perch'

const V = MUSEUM.visitor

function pace(rate: number, seconds: number) {
  let v = 0
  let way = 0
  for (let i = 0; i < Math.round(rate * seconds); i++)
    inSteps(1 / rate, (dt) => {
      v += (V.walkSpeed - v) * (1 - Math.exp(-V.acceleration * dt))
      way += v * dt
    })
  return way / seconds
}

test('one walks as fast at ten pictures a second as at sixty', () => {
  const full = pace(60, 20)
  assert.ok(Math.abs(full - V.walkSpeed) < 0.02, String(full))
  for (const rate of [5, 10, 15, 30]) assert.ok(Math.abs(pace(rate, 20) - full) < 0.01, `${rate}: ${pace(rate, 20)}`)
})

test('no step is longer than before, and the steps add up to the time that passed', () => {
  for (const passed of [0, 0.004, 1 / 60, 0.05, 0.0501, 0.1, 0.24]) {
    const steps: number[] = []
    inSteps(passed, (dt) => steps.push(dt))
    assert.ok(steps.length >= 1)
    assert.ok(steps.every((dt) => dt <= STEP_S + 1e-6), String(steps))
    assert.ok(Math.abs(steps.reduce((a, b) => a + b, 0) - passed) < 1e-9)
  }
})

test('after a long pause one goes on from where one stood', () => {
  let all = 0
  inSteps(90, (dt) => (all += dt))
  assert.ok(Math.abs(all - MOST_S) < 1e-9)
  assert.ok(all * V.briskSpeed < 0.7)
})

test('walls hold at every rate of pictures, also when walking briskly', () => {
  const at = { x: 0, z: 0 }
  for (const rate of [4, 15])
    for (const { id, spawn } of ZONES)
      for (let turn = 0; turn < 8; turn++) {
        const x = Math.sin((turn * Math.PI) / 4) * V.briskSpeed
        const z = Math.cos((turn * Math.PI) / 4) * V.briskSpeed
        resolveCircle(spawn.x, spawn.z, V.collisionRadius, at)
        if (segmentBlocked(at.x, at.z, at.x, at.z)) break
        for (let i = 0; i < rate * 4; i++)
          inSteps(1 / rate, (dt) => {
            const from = { ...at }
            resolveCircle(from.x + x * dt, from.z + z * dt, V.collisionRadius, at)
            assert.ok(!segmentBlocked(from.x, from.z, at.x, at.z), `${id}, direction ${turn}, ${rate} a second: through a wall at ${at.x.toFixed(2)}, ${at.z.toFixed(2)}`)
          })
      }
})

const RATES = [5, 10, 60]

function ride(rate: number, dir: 'up' | 'down', path: PerchPath, t: number) {
  const dur = rideSeconds(path, t) * 1000
  let elapsed = 0
  let pictures = 0
  let step = 0
  let last = ridePose(dir === 'up' ? 0 : 1, t, path)
  while (elapsed < dur) {
    pictures++
    inSteps(1 / rate, (dt) => {
      if (elapsed >= dur) return
      elapsed += dt * 1000
      const u = Math.min(1, elapsed / dur)
      const p = ridePose(dir === 'up' ? u : 1 - u, t, path)
      step = Math.max(step, Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z))
      last = p
    })
  }
  return { seconds: pictures / rate, end: last, step }
}

test('the stairs take as long at every rate of pictures, up and down, and end where they should', () => {
  for (const id of PERCH_IDS) {
    const path = PERCH_PATHS[id]
    const t = ARRIVAL_T[id]
    const door = doorOf(id)
    const top = pathPoint(path, t)
    const long = rideSeconds(path, t)
    for (const rate of RATES) {
      const up = ride(rate, 'up', path, t)
      assert.ok(up.seconds >= long - 1e-6 && up.seconds < long + 1 / rate + 1e-6, `${id} up at ${rate}: ${up.seconds} s for ${long}`)
      assert.ok(Math.hypot(up.end.x - top.x, up.end.z - top.z) < 0.1, `${id} up at ${rate} ends at ${up.end.x}, ${up.end.z}`)
      assert.ok(Math.abs(up.end.y - V.eyeHeight - pathY(path, t)) < 0.1, `${id} up at ${rate} ends at the height ${up.end.y}`)
      const down = ride(rate, 'down', path, t)
      assert.equal(down.seconds, up.seconds)
      assert.ok(Math.hypot(down.end.x - door.stand[0], down.end.z - door.stand[1]) < 1.5, `${id} down at ${rate} ends at ${down.end.x}, ${down.end.z}`)
      assert.ok(Math.abs(down.end.y - V.eyeHeight) < 0.1, `${id} down at ${rate} ends at the height ${down.end.y}`)
      const most = ((1.6 * route(path, t).length) / long) * STEP_S * 1.3
      assert.ok(Math.max(up.step, down.step) < most, `${id} at ${rate}: a step of ${Math.max(up.step, down.step)} m, most ${most}`)
    }
  }
})

test('along the balcony rail one gets as far at every rate of pictures, there and back, and never off it', () => {
  const path = PERCH_PATHS.duplex
  const walk = (rate: number, from: number, way: 1 | -1, seconds: number) => {
    let t = from
    let v = 0
    for (let i = 0; i < rate * seconds; i++)
      inSteps(1 / rate, (dt) => {
        v += (way * V.walkSpeed - v) * (1 - Math.exp(-V.acceleration * dt))
        t = advance(path, t, v * dt)
        const p = pathPoint(path, t)
        assert.ok(t >= 0 && t <= 1)
        assert.ok(projectOnPath(path, p.x, p.z).dist < 0.01)
      })
    return t
  }
  const there = walk(60, 0, 1, 10) * pathLength(path)
  assert.ok(there > 12 && there < 14, String(there))
  for (const rate of RATES) {
    const t = walk(rate, 0, 1, 10)
    assert.ok(Math.abs(t * pathLength(path) - there) < 0.1, `${rate}: ${t * pathLength(path)} m, at sixty ${there}`)
    assert.ok(walk(rate, t, -1, 11) < 1e-9, `${rate}: not back at the beginning`)
    assert.equal(walk(rate, 0.99, 1, 5), 1)
  }
})
