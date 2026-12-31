/**
 * The two figures of the workshop team that came with pictures of 4096 px and 20 MB each, packed closer: the colour and the roughness picture as JPEG of quality 97 and 95 with full colour resolution, the normal map without any
 * loss (the same pixels, wound better). Shape and picture sizes stay. Compared on 31 December 2026 from eight places, as near as 5 cm, with the files as they came: no pixel differs visibly (pixelmatch 0.05: none; 46.8 dB at the least, a colour step of 12 of 255 at the most).
 * At quality 95 and 92 the first pixels showed: not lower than this. Run once after scripts/import-team-models.mjs, on the files as they come, never on packed ones; then scripts/model-sizes.mjs and `node scripts/deploy/files.mjs list`.
 *   npm i --no-save sharp; node scripts/pack-large-pieces.mjs        (wants jpegtran)
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import sharp from 'sharp'

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pack-')), [a, b] = ['a.jpg', 'b.jpg'].map((f) => path.join(dir, f))
const lossless = (p) => { fs.writeFileSync(a, p); execFileSync('jpegtran', ['-copy', 'icc', '-optimize', '-progressive', '-outfile', b, a]); return fs.readFileSync(b) }
const jpeg = (quality) => (p) => sharp(p).jpeg({ quality, chromaSubsampling: '4:4:4', mozjpeg: true }).toBuffer()
for (const slug of ['harvest-guardian', 'black-ganesha-statue']) {
  const file = `public/models/team/${slug}.glb`, was = fs.statSync(file).size
  if (was < 18e6) { console.log(`${slug}: packed already`); continue }
  const doc = await io.read(file), m = doc.getRoot().listMaterials()[0]
  for (const [t, how] of [[m.getBaseColorTexture(), jpeg(97)], [m.getNormalTexture(), lossless], [m.getMetallicRoughnessTexture(), jpeg(95)]]) t.setImage(await how(Buffer.from(t.getImage())))
  await io.write(file, doc)
  console.log(`${slug}: ${(was / 1e6).toFixed(1)} > ${(fs.statSync(file).size / 1e6).toFixed(1)} MB`)
}
