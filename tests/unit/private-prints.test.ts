/**
 * Visitor prints stay private until approved: the private folder is never served by /media, a malformed
 * path escape is a 400 and not an unhandled error, and the local driver reads back what it saved.
 *
 * npm test
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable } from 'node:stream'
import { describe, it } from 'node:test'
import { serveMediaFile } from '../../src/server/handlers/media'
import { LocalDiskStorage, PRIVATE_PRINT_PREFIX } from '../../src/server/storage'
import { decodeParam, HttpError } from '../../src/server/util'

describe('private prints', () => {
  it('uses the prints-pending folder', () => {
    assert.equal(PRIVATE_PRINT_PREFIX, 'prints-pending/')
  })

  it('reads back a saved file and returns null for a missing one', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'prints-'))
    const storage = new LocalDiskStorage(root)
    await storage.save('prints-pending/a.png', Readable.from(Buffer.from([1, 2, 3])))
    assert.deepEqual([...((await storage.read('prints-pending/a.png')) ?? [])], [1, 2, 3])
    assert.equal(await storage.read('prints-pending/missing.png'), null)
    fs.rmSync(root, { recursive: true, force: true })
  })

  it('answers 404 for a pending print and for a malformed escape', async () => {
    const req = new Request('http://localhost/media/x')
    assert.equal((await serveMediaFile(req, ['prints-pending', 'a.png'])).status, 404)
    assert.equal((await serveMediaFile(req, ['artworks', '%E0'])).status, 404)
  })

  it('turns a malformed path escape into a 400', () => {
    assert.equal(decodeParam('a%20b'), 'a b')
    assert.throws(() => decodeParam('%E0'), (e) => e instanceof HttpError && e.status === 400)
  })
})
