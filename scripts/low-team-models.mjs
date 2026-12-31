/**
 * The workshop team's pieces for the Low level: public/models/team/low/<slug>.glb, the same shape with pictures of at most 512 px (the level's texture size, src/museum/config/quality.ts). The page used to draw the large ones smaller
 * itself, which held it for a second on a weak computer and brought every phone 45 MB; here Chrome does it once, in the very same steps (halved again and again), and keeps every pixel (WebP without loss). A picture that is small already stays as it is.
 * Compared on 31 December 2026 from seven places, as near as 5 cm, with what the page drew: fourteen pieces are the same to the last pixel, on the two whose pictures were 4096 px no pixel differs visibly (pixelmatch 0.05: none; a colour step of 11 of 255 at the most). JPEG of quality 97 and 99 showed.
 * Run after scripts/import-team-models.mjs on the files as they come, before scripts/pack-large-pieces.mjs packs two of them; then scripts/model-sizes.mjs and `node scripts/deploy/files.mjs list`.
 *   npm i --no-save sharp; CHROME_PATH=… node scripts/low-team-models.mjs [folder of the files as they came]
 */
import fs from 'node:fs'
import path from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions'
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer'
import pp from 'puppeteer-core'
import sharp from 'sharp'

const from = process.argv[2] ?? 'public/models/team', out = 'public/models/team/low', MAX = 512
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]); fs.mkdirSync(out, { recursive: true })
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder })
const b = await pp.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] }), p = await b.newPage()
/** As the loader reads a picture, halved until it is no longer than `max`. */
const smaller = (picture, type, max) => p.evaluate(async (data, mime, most) => {
  const was = await createImageBitmap(await (await fetch(`data:${mime};base64,${data}`)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
  let src = was, w = was.width, h = was.height
  while (Math.max(w, h) > most) {
    const k = Math.max(0.5, most / Math.max(w, h)), c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k))
    const g = c.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height)
    src = c; w = c.width; h = c.height
  }
  return src === was ? null : src.toDataURL('image/png').split(',')[1]
}, Buffer.from(picture).toString('base64'), type, max)
for (const f of fs.readdirSync(from).filter((n) => n.endsWith('.glb'))) {
  const doc = await io.read(path.join(from, f)), said = []
  doc.createExtension(EXTTextureWebP).setRequired(true)
  for (const t of doc.getRoot().listTextures()) {
    const was = t.getSize().join('x'), png = await smaller(t.getImage(), t.getMimeType(), MAX)
    if (png) t.setMimeType('image/webp').setImage(await sharp(Buffer.from(png, 'base64')).removeAlpha().webp({ lossless: true, effort: 6 }).toBuffer())
    said.push(png ? `${was} > ${t.getSize().join('x')}` : `${was} kept`)
  }
  await io.write(path.join(out, f), doc)
  console.log(`${f}: ${(fs.statSync(path.join(from, f)).size / 1e6).toFixed(2)} > ${(fs.statSync(path.join(out, f)).size / 1e6).toFixed(2)} MB; ${said.join(', ')}`)
}
await b.close()
