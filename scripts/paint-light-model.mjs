/**
 * A light file for a scan that is textured in islands too small for the simplifier (every vertex on a seam): clustered by
 * position it tears. Here the skin is closed first, the picture's colour goes into the vertices, and the closed skin is simplified.
 *
 *   node scripts/paint-light-model.mjs <slug> <triangles>      reads <slug>.glb, writes <slug>.lod1.glb and says what it weighs
 */
import fs from 'node:fs'
import path from 'node:path'
import { Document, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dequantize, meshopt } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'

const [slug, count] = process.argv.slice(2), want = Number(count)
if (!slug || !(want > 0)) throw new Error('node scripts/paint-light-model.mjs <slug> <triangles>')
const dir = path.resolve(import.meta.dirname, '../public/models/sourced', slug), out = path.join(dir, `${slug}.lod1.glb`)
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const doc = await io.read(path.join(dir, `${slug}.glb`))
await doc.transform(dequantize())
const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)

// every corner as [x, y, z, r, g, b], in the scene's own metres
const corners = []
let base = null
for (const node of doc.getRoot().listNodes()) {
  const m = node.getWorldMatrix()
  for (const p of node.getMesh()?.listPrimitives() ?? []) {
    const mat = p.getMaterial(), pos = p.getAttribute('POSITION'), uv = p.getAttribute('TEXCOORD_0'), idx = p.getIndices(), f = mat.getBaseColorFactor()
    base ??= mat
    const { data, info } = await sharp(mat.getBaseColorTexture().getImage()).removeAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width, H = info.height
    // the colour of the picture at the point
    const at = (u, v) => {
      const s = [0, 0, 0], cx = Math.floor((((u % 1) + 1) % 1) * W), cy = Math.floor((((v % 1) + 1) % 1) * H)
      const i = (Math.min(cy, H - 1) * W + Math.min(cx, W - 1)) * 3
      for (let c = 0; c < 3; c++) s[c] = linear(data[i + c] / 255) * f[c]
      return s
    }
    for (let k = 0; k < idx.getCount(); k++) {
      const i = idx.getScalar(k), [x, y, z] = pos.getElement(i, []), [u, v] = uv.getElement(i, [])
      corners.push([m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14], ...at(u, v)])
    }
  }
}
// one vertex for each place; its colour is the mean of all that meet there
const GRID = 2e4, places = new Map(), xyz = [], sums = [], index = []
for (const [x, y, z, r, g, b] of corners) {
  const k = `${Math.round(x * GRID)},${Math.round(y * GRID)},${Math.round(z * GRID)}`
  let i = places.get(k)
  if (i === undefined) { places.set(k, (i = places.size)); xyz.push(x, y, z); sums.push([0, 0, 0, 0]) }
  const s = sums[i]; s[0] += r; s[1] += g; s[2] += b; s[3]++
  index.push(i)
}
const full = []
for (let t = 0; t < index.length; t += 3) if (index[t] !== index[t + 1] && index[t + 1] !== index[t + 2] && index[t] !== index[t + 2]) full.push(index[t], index[t + 1], index[t + 2])
const edges = (list) => { const n = new Map(); for (let t = 0; t < list.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const i = list[t + a], j = list[t + b], k = i < j ? i * 4194304 + j : j * 4194304 + i; n.set(k, (n.get(k) ?? 0) + 1) } return [...n.values()].filter((x) => x === 1).length }
const colours = new Float32Array(sums.flatMap(([r, g, b, n]) => [r / n, g / n, b / n]))
const [light, error] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(full), new Float32Array(xyz), 3, colours, 3, [0.35, 0.35, 0.35], null, want * 3, 0.05, [])
console.log(`${full.length / 3} triangles, open edges ${edges(full)} → ${light.length / 3}, open edges ${edges(light)}, error ${error.toFixed(4)}`)

// what is left, numbered anew; each vertex takes the mean colour of the places it stands for
const used = new Map(), P = [], near = new Map(), cell = 0.012, key = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`
const newIndex = Array.from(light, (i) => { let n = used.get(i); if (n === undefined) { used.set(i, (n = used.size)); P.push(xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2]); const k = key(P.at(-3), P.at(-2), P.at(-1)); near.set(k, [...(near.get(k) ?? []), n]) } return n })
const C = Array.from({ length: used.size }, () => [0, 0, 0, 0])
for (let i = 0; i < sums.length; i++) {
  const x = xyz[i * 3], y = xyz[i * 3 + 1], z = xyz[i * 3 + 2], a = Math.floor(x / cell), b = Math.floor(y / cell), c = Math.floor(z / cell)
  let best = -1, bd = Infinity
  for (let da = -1; da < 2; da++) for (let db = -1; db < 2; db++) for (let dc = -1; dc < 2; dc++) for (const n of near.get(`${a + da},${b + db},${c + dc}`) ?? []) { const d = (P[n * 3] - x) ** 2 + (P[n * 3 + 1] - y) ** 2 + (P[n * 3 + 2] - z) ** 2; if (d < bd) { bd = d; best = n } }
  if (best >= 0) for (let q = 0; q < 3; q++) { C[best][q] += colours[i * 3 + q]; if (!q) C[best][3]++ }
}
const back = [...used.keys()], rgb = C.flatMap(([r, g, b, n], i) => (n ? [r / n, g / n, b / n] : [0, 1, 2].map((q) => colours[back[i] * 3 + q])))
const N = new Float32Array(P.length)
for (let t = 0; t < newIndex.length; t += 3) {
  const [a, b, c] = [newIndex[t] * 3, newIndex[t + 1] * 3, newIndex[t + 2] * 3], u = [0, 1, 2].map((q) => P[b + q] - P[a + q]), v = [0, 1, 2].map((q) => P[c + q] - P[a + q]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
  for (const i of [a, b, c]) for (let q = 0; q < 3; q++) N[i + q] += n[q]
}
for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l }

const d2 = new Document(), buf = d2.createBuffer(), acc = (type, array) => d2.createAccessor().setType(type).setArray(array).setBuffer(buf)
const mat = d2.createMaterial(base.getName()).setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(base.getRoughnessFactor()).setMetallicFactor(base.getMetallicRoughnessTexture() ? 0 : base.getMetallicFactor()).setDoubleSided(base.getDoubleSided())
const prim = d2.createPrimitive().setIndices(acc('SCALAR', new Uint32Array(newIndex))).setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', N)).setAttribute('COLOR_0', acc('VEC3', new Float32Array(rgb))).setMaterial(mat)
d2.createScene().addChild(d2.createNode(slug).setMesh(d2.createMesh(slug).addPrimitive(prim)))
await d2.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeColor: 12 }))
await io.write(out, d2)
console.log(`${path.relative(process.cwd(), out)}: ${fs.statSync(out).size} bytes, ${used.size} vertices; roughness ${base.getRoughnessFactor()}${base.getMetallicRoughnessTexture() ? ' and a picture for it' : ''}`)
