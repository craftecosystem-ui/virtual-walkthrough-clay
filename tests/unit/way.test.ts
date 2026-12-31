/**
 * A click on the floor finds its way (navigation/way.ts), leaves a mark (navigation/goalMark.ts), and every other
 * room's models are downloaded ahead (models/modelDownload.ts); "Auto" never blurs the picture (config/quality.ts).
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { PODIUM_SLOTS, ZONES } from '../../src/museum/config/layout'
import { MODEL_SIZES } from '../../src/museum/config/modelSizes.generated'
import { MUSEUM } from '../../src/museum/config/museum'
import { dprFloor, lod0Radius } from '../../src/museum/config/quality'
import { awaitedOf, doorWait, isLarge, mayBegin, modelFiles, nextFile, orderFor, Pace, skipDownloads, useModelDownload } from '../../src/museum/models/modelDownload'
import { comingIn, setComing, useComingWorks } from '../../src/museum/models/coming'
import { AT_FIRST, AT_ONCE, far } from '../../src/museum/utils/far'
import { TEAM_MODEL_DIR } from '../../src/museum/config/objects'
import { seenFrom } from '../../src/museum/navigation/sight'
import { drawnFrom } from '../../src/museum/navigation/zoneSets'
import { soonest } from '../../src/museum/navigation/soonest'
import { COLLIDERS, pointDistance } from '../../src/museum/navigation/collision'
import { ripple, RING, RIPPLE_S } from '../../src/museum/navigation/goalMark'
import { findWay } from '../../src/museum/navigation/way'
import type { P2 } from '../../src/museum/tour/pathing'

const R = MUSEUM.visitor.collisionRadius
const start = MUSEUM.visitor.start

/** Walks a way in 5 cm steps and returns the least room left to anything on it. */
function room(from: P2, way: P2[]) {
  let least = Infinity
  let a = from
  for (const b of way) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.05)
    for (let i = 1; i <= n; i++) for (const c of COLLIDERS) least = Math.min(least, pointDistance(c, a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n))
    a = b
  }
  return least
}

describe('finding the way', () => {
  it('goes straight where nothing stands between', () => {
    const w = findWay(start, { x: start.x + 1, z: start.z - 2 })!
    assert.ok(w.whole)
    assert.equal(w.path.length, 1)
  })

  it('goes round a podium instead of into it', () => {
    let tried = 0
    for (const p of PODIUM_SLOTS) {
      const n = [Math.cos(p.rotationY), -Math.sin(p.rotationY)] // from one side of it to the other
      const a = { x: p.x + n[0] * 1.2, z: p.z + n[1] * 1.2 }
      const b = { x: p.x - n[0] * 1.2, z: p.z - n[1] * 1.2 }
      if (COLLIDERS.some((c) => pointDistance(c, a.x, a.z) < R || pointDistance(c, b.x, b.z) < R)) continue
      tried++
      const w = findWay(a, b)!
      assert.ok(w.whole, p.id)
      assert.ok(w.path.length > 1, p.id)
      assert.ok(room(a, w.path) > R - 0.05, p.id)
    }
    assert.ok(tried > 5, `${tried}`)
  })

  it('leads from the entrance to every space on the ground, through its doors', () => {
    for (const z of ZONES) {
      if (z.level) continue
      const w = findWay(start, z.spawn)!
      assert.ok(w.whole, z.id)
      assert.ok(room(start, w.path) > R - 0.05, z.id)
    }
  })

  it('ends as near as it can when the place itself cannot be reached', () => {
    const slot = PODIUM_SLOTS[0]
    const w = findWay(start, slot)!
    const end = w.path[w.path.length - 1]
    assert.ok(Math.hypot(end.x - slot.x, end.z - slot.z) < 1)
  })
})

describe('the mark of a click', () => {
  it('runs outward, fades, and is gone', () => {
    for (const second of [false, true]) {
      let radius = 0
      for (let t = 0; t < RIPPLE_S; t += 0.05) {
        const [r] = ripple(t, second)
        assert.ok(r >= radius)
        radius = r
      }
      assert.deepEqual(ripple(RIPPLE_S, second), [RING.outer, 0])
    }
  })
})

describe('the picture and its models', () => {
  it('Auto keeps a picture pixel for every page pixel from Medium up', () => {
    for (const tier of ['medium', 'high', 'ultra'] as const) for (const dpr of [1, 1.25, 1.5, 2]) assert.ok(dprFloor(tier, dpr) >= 1)
    assert.ok(dprFloor('low', 1) < 1)
  })

  it('a large piece shows its full model from farther off, never from nearer', () => {
    assert.equal(lod0Radius('low', 3), 0)
    for (const tier of ['medium', 'high', 'ultra'] as const) assert.ok(lod0Radius(tier, 1.4) > lod0Radius(tier, 0.2) || tier === 'ultra')
  })

  it('knows the size of every model file (scripts/model-sizes.mjs)', () => {
    const dir = path.join(import.meta.dirname, '../../public')
    for (const f of modelFiles('medium', start)) assert.ok(MODEL_SIZES[f.url], f.url)
    for (const [f, n] of Object.entries(MODEL_SIZES)) assert.equal(fs.statSync(path.join(dir, f)).size, n, f)
  })

  it('downloads every model ahead, what is seen first at the head, and on Low the workshop pieces alone', () => {
    const files = modelFiles('medium', start), low = modelFiles('low', start)
    assert.equal(low.length, 16)
    assert.ok(low.every((f) => f.url.startsWith(`${TEAM_MODEL_DIR}low/`)))
    // where data is to be saved: the pieces alone, but those of the level
    const saved = modelFiles('high', start, undefined, false)
    assert.equal(saved.length, 16)
    assert.ok(saved.every((f) => /^\/models\/team\/[\w-]+\.glb$/.test(f.url)))
    assert.equal(new Set(files.map((f) => f.url)).size, files.length)
    // the first room's come first, and the two figures of 20 MB and more before the small ones that are due with them
    assert.equal(files[0].due, 0)
    const place = (n: string) => files.findIndex((f) => f.url.endsWith(n))
    for (const big of ['harvest-guardian.glb', 'black-ganesha-statue.glb']) assert.ok(place(big) < saved.map((f) => files.findIndex((g) => g.url === f.url)).filter((k) => files[k].size < 2e6).reduce((n, k) => Math.min(n, k), Infinity), big)
    assert.ok(files.reduce((n, f) => n + f.size, 0) < 150e6)
    // the door is held for little on a quick line: what can be seen in the first seconds
    assert.ok(files.filter((f) => f.due < 5).reduce((n, f) => n + f.size, 0) < 12e6)
  })

  it('nobody is quicker at a room than it is reckoned, along any way through the museum', () => {
    const seen = soonest(start)
    assert.equal(seen('entrance-court'), 0)
    // to every spot of the floor in a straight line, at the briskest pace
    for (let x = -30; x <= 30; x += 1.3)
      for (let z = -30; z <= 63; z += 1.3) {
        const s = Math.hypot(x - start.x, z - start.z) / MUSEUM.visitor.briskSpeed
        if (seenFrom(x, z).length) for (const q of drawnFrom(x, z)) assert.ok(seen(q) <= s + 1e-6, `${q} from ${x}, ${z}`)
      }
  })

  it('the door waits just as long as the slowest file needs, on a line that all share', () => {
    assert.equal(doorWait([], 1e6), 0)
    // one after the other: 1 MB at once, 20 MB for 12 s from now
    const left = [{ bytes: 1e6, due: 0 }, { bytes: 20e6, due: 12 }]
    assert.equal(doorWait(left, 1e6, 1), 9)
    assert.ok(doorWait([{ bytes: 0, due: 0 }, { bytes: 20e6, due: 12 }], 2e6) <= 0)
    // a file of 20 MB beside hundreds of small ones has a sixth of the line: 60 s at 2 MB a second, not 10
    const many = [{ bytes: 20e6, due: 0 }, ...Array.from({ length: 200 }, () => ({ bytes: 1e6, due: 1000 }))]
    assert.ok(Math.abs(doorWait(many, 2e6) - 60) < 3)
  })

  it('a quick line is not taken for a slow one because the page was busy, nor what piled up meanwhile for its speed', () => {
    const p = new Pace(0), looks: [number, number][] = []
    // 20 s in which the page is held 5 s at a time and takes in 1 MB after each, then it is free on a line of 8 MB a second
    let at = 0, bytes = 0
    for (let k = 0; k < 4; k++) { at += 5000; bytes += 1e6; looks.push([at, bytes]) }
    for (const [t, n] of looks) assert.ok(p.look(t, n) < 1e6)
    let rate = 0
    for (let k = 0; k < 24; k++) { at += 250; bytes += 2e6; rate = p.look(at, bytes) }
    assert.ok(Math.abs(rate - 8e6) < 1e5, `${rate}`)
    // held again for 5 s: 10 MB lay ready, and then the line brings 2 MB a second
    at += 5000; bytes += 10e6; p.look(at, bytes)
    for (let k = 0; k < 20; k++) { at += 250; bytes += 0.5e6; rate = p.look(at, bytes) }
    assert.ok(rate < 3e6, `${rate}`)
  })

  it('what a page finds when it first looks after standing still is no measure of the line', () => {
    const p = new Pace(0)
    // 17 s on a line of 3 Mbit/s before the first look, then a look every quarter of a second
    let bytes = 17 * 375e3
    for (let k = 0; k < 40; k++) { const rate = p.look(17000 + 250 * k, bytes); assert.ok(rate < 4e5, `${rate} at look ${k}`); bytes += 0.25 * 375e3 }
  })
})

describe('who will not wait', () => {
  it('has asked once, and from then on few files are under way', () => {
    far.limit = AT_FIRST
    skipDownloads()
    const s = useModelDownload.getState()
    assert.ok(s.settled && s.skipped)
    assert.equal(far.limit, AT_ONCE)
    assert.ok(AT_ONCE <= 8)
  })

  it('goes in without a second press, and no graphics set-up afterwards raises the number of files again', () => {
    assert.match(fs.readFileSync('src/museum/ui/EntryScreen.tsx', 'utf8'), /phase !== 'ready'\) return\n[^\n]*\n\s*if \(useModelDownload\.getState\(\)\.skipped\) return enter\(\)/)
    assert.match(fs.readFileSync('src/museum/effects/BehindTheDoor.tsx', 'utf8'), /far\.limit = loading && !skipped \? AT_FIRST : AT_ONCE/)
  })

  it('on a slow line no crowd of large files stands before the room one walks to', () => {
    // twenty files of 4 MB, 3 Mbit/s: six, not twenty; on 70 Mbit/s all twenty
    const begun = (rate: number) => { let n = 0; while (n < 40 && mayBegin(n, n * 4e6, rate, AT_FIRST)) n++; return n }
    assert.equal(begun(375e3), AT_ONCE)
    assert.equal(begun(0), AT_ONCE)
    assert.equal(begun(8.75e6), AT_FIRST)
    // small files may be many: the line would lie idle while the page stands still
    assert.ok(mayBegin(10, 2e6, 375e3, AT_FIRST))
    assert.ok(!mayBegin(6, 0, 1e9, AT_ONCE))
    // and once inside only what the line brings in a few seconds, but two
    const inside = (rate: number, bytes: number) => { let n = 0; while (n < 40 && mayBegin(n, n * bytes, rate, AT_ONCE)) n++; return n }
    assert.equal(inside(375e3, 2e6), 2)
    assert.equal(inside(375e3, 1e5), AT_ONCE)
    assert.equal(inside(8.75e6, 2e6), AT_ONCE)
  })

  it('gets the works of the room they are in first, and a very large one of another room last', () => {
    const slow = 300e3, ringA = ZONES.find((z) => z.id === 'ring-a')!.spawn
    /** What is begun one after the other, by somebody in a place or (null) before the door. */
    const inTurn = (at: { x: number; z: number } | null, rate: number) => {
      let q = modelFiles('medium', start)
      if (at) q = orderFor(q, at)
      const out: typeof q = []
      for (let f; (f = nextFile(q, rate, at ? 'ring-a' : undefined)); q = q.filter((g) => g !== f)) out.push(f)
      return out
    }
    const place = (l: { url: string }[], n: string) => l.findIndex((f) => f.url.endsWith(n)), all = modelFiles('medium', start).length
    const outside = inTurn(null, slow)
    assert.equal(outside.length, all)
    assert.deepEqual(outside.slice(-2).map((f) => f.size > 5e6), [true, true])
    // in Gallery A: the files of its six small works, then its large one, and the other room's large one at the very end
    const there = inTurn(ringA, slow), own = there.filter((f) => f.zones.has('ring-a')).length
    assert.equal(there.length, all)
    assert.ok(own >= 6)
    assert.ok(there.slice(0, own).every((f) => f.zones.has('ring-a')))
    assert.equal(place(there, 'harvest-guardian.glb'), own - 1)
    assert.equal(place(there, 'black-ganesha-statue.glb'), all - 1)
    // while one of the small ones is still under way the large one waits
    const last = there[own - 1], small = there[0]
    assert.notEqual(nextFile([last], slow, 'ring-a', []), undefined)
    assert.notEqual(nextFile([last, there[own]], slow, 'ring-a', [small]), last)
    // and once it is under way nothing of another room is begun beside it, but what comes for this room still is
    assert.equal(nextFile([there[own]], slow, 'ring-a', [last]), undefined)
    assert.equal(nextFile([there[own], small], slow, 'ring-a', [last]), small)
    assert.notEqual(nextFile([there[own]], slow, 'ring-b', [last]), undefined)
    // a jump into this room waits for its own works, without the large one, and not for the many seen from there
    const jump = awaitedOf(modelFiles('medium', start), ringA.x, ringA.z, slow)
    assert.deepEqual(new Set(jump.map((f) => f.url)), new Set(there.slice(0, own - 1).map((f) => f.url)))
    assert.equal(awaitedOf(modelFiles('medium', start), ringA.x, ringA.z, 8e6).length, own)
    // a quick line changes nothing
    assert.ok(!isLarge(23e6, 8e6))
    assert.deepEqual(inTurn(null, 8e6).map((f) => f.url), modelFiles('medium', start).map((f) => f.url))
  })
})

describe('works still on their way', () => {
  it('are counted by room, once each, until they are there', () => {
    const of = () => useComingWorks.getState().works
    setComing('a', 'inner'); setComing('b', 'inner'); setComing('b', 'inner'); setComing('c', 'library')
    assert.equal(comingIn(of(), 'inner'), 2)
    assert.equal(comingIn(of(), 'library'), 1)
    assert.equal(comingIn(of(), undefined), 0)
    setComing('a', null); setComing('b', null)
    assert.equal(comingIn(of(), 'inner'), 0)
    setComing('c', null)
    assert.equal(of().size, 0)
  })

  it('have nothing standing in for them', () => {
    assert.match(fs.readFileSync('src/museum/models/teamPiece.tsx', 'utf8'), /export const TeamPiece = \(\) => null/)
    for (const f of ['models/sourcedModel.tsx', 'models/SceneObjects.tsx', 'models/curvedShelf.tsx', 'exhibits/Artifact3D.tsx']) {
      const s = fs.readFileSync(`src/museum/${f}`, 'utf8')
      assert.doesNotMatch(s, /Silhouette|<Suspense fallback=\{(?!null)|fallback=\{<VesselInstances/, f)
    }
  })
})
