/**
 * A light tree with a whole trunk.   node scripts/whole-trunk.mjs <full.glb> <light.glb> <out.glb> <the trunk's material>
 *
 * The quarter of its triangles left the island tree's trunk a flat slab (scripts/optimize-sourced.mjs). The full trunk has
 * only 590 triangles: it takes the slab's place, the leaves and twigs stay the light ones. The result was published as
 * ph-island-tree-02.lod1b.glb; whoever runs the pipeline for this tree again runs this after it.
 */
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { clearNodeTransform, dequantize, meshopt, prune } from '@gltf-transform/functions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'

const [fullFile, lightFile, out, name] = process.argv.slice(2)
await MeshoptDecoder.ready
await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const [full, light] = [await io.read(fullFile), await io.read(lightFile)]
for (const doc of [full, light]) {
  await doc.transform(dequantize())
  for (const n of doc.getRoot().listNodes()) if (n.getMesh()) clearNodeTransform(n)
}
const trunk = (doc) => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).find((p) => p.getMaterial().getName() === name)
const from = trunk(full)
const to = trunk(light)
const buffer = light.getRoot().listBuffers()[0]
const copy = (a) => light.createAccessor().setType(a.getType()).setArray(a.getArray().slice()).setNormalized(a.getNormalized()).setBuffer(buffer)
for (const s of from.listSemantics()) to.setAttribute(s, copy(from.getAttribute(s)))
to.setIndices(copy(from.getIndices()))
await light.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
await io.write(out, light)
