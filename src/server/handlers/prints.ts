/**
 * Visitor prints — "Print it yourself" studio → moderated Visitors' Wall.
 *
 *   POST   /api/prints               public (anonymous allowed, needs the museum session id); PNG ≤ 2 MB → pending
 *   GET    /api/prints?status=approved  public; latest approved (max 24)
 *   GET    /api/admin/prints?status=  curator+; moderation queue
 *   PATCH  /api/admin/prints/:id      curator+; { status: 'approved' | 'rejected' | 'pending' }
 *   DELETE /api/admin/prints/:id      curator+; removes the file and the row
 *   POST   /api/admin/prints/bulk     curator+; { ids, action: 'approve' | 'reject' | 'pending' | 'delete' }
 *
 *   GET    /api/admin/prints/:id/image curator+; the file of a print that is not on the wall
 *
 * Images are stored through the storage driver (local disk or S3). A print waiting for review or rejected sits
 * under `prints-pending/<uuid>.png`, which is never served publicly; approving copies it to `prints/<new uuid>.png`
 * and moving it off the wall moves it back. Prints belong
 * to the site they were made in (visitor_prints.site): each museum's wall and queue show only its own.
 */
import { tell } from '../tell'
import 'server-only'
import { randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import { audit } from '../audit'
import { nowIso, type Param, parseJson } from '../db'
import { route } from '../http'
import { siteId } from '../site'
import { settingIn } from '../../museum/sutradhar/settings'
import { settled } from '../sutradhar'
import { PRIVATE_PRINT_PREFIX, type StorageDriver } from '../storage'
import { createRateLimiter, fail, inList, isRecord, readBulkIds } from '../util'

export const PRINT_MAX_BYTES = 2 * 1024 * 1024
const PRINT_MAX_SIDE = 2400
const PUBLIC_LIMIT = 24
/** Safety valve against storage flooding: new submissions wait while this many are unreviewed. */
const MAX_PENDING = 400
const MAX_PENDING_PER_SESSION = 6

const perSession = createRateLimiter(3, 10 * 60_000) // 3 prints / 10 min / museum session
const perIp = createRateLimiter(10, 10 * 60_000) // 10 prints / 10 min / IP

const SESSION_RE = /^[A-Za-z0-9_.:-]{8,80}$/
const STATUSES = ['pending', 'approved', 'rejected'] as const
type Status = (typeof STATUSES)[number]
const isStatus = (v: unknown): v is Status => typeof v === 'string' && (STATUSES as readonly string[]).includes(v)

interface Row {
  id: string
  session_id: string
  user_id: string | null
  display_name: string
  motif: string
  meta: unknown
  storage_key: string
  url: string
  width: number
  height: number
  size: number
  status: Status
  created_at: string
  reviewed_at: string | null
  reviewed_by: string | null
}

export interface PublicPrint {
  id: string
  url: string
  displayName: string
  motif: string
  meta: Record<string, unknown>
  width: number
  height: number
  createdAt: string
}

function safeMeta(v: unknown): Record<string, unknown> {
  try {
    const m = parseJson<unknown>(v)
    return isRecord(m) ? m : {}
  } catch {
    return {}
  }
}

const toPublic = (r: Row): PublicPrint => ({
  id: r.id,
  url: r.url,
  displayName: r.display_name,
  motif: r.motif,
  meta: safeMeta(r.meta),
  width: Number(r.width),
  height: Number(r.height),
  createdAt: r.created_at,
})

const toAdmin = (r: Row) => ({
  ...toPublic(r),
  url: r.status === 'approved' ? r.url : `/api/admin/prints/${encodeURIComponent(r.id)}/image`,
  status: r.status,
  size: Number(r.size),
  sessionId: r.session_id,
  userId: r.user_id,
  reviewedAt: r.reviewed_at,
  reviewedBy: r.reviewed_by,
})

/** Control, zero-width and bidi-override code points. */
const isInvisible = (c: number) => c < 0x20 || (c >= 0x7f && c <= 0x9f) || (c >= 0x200b && c <= 0x200f) || (c >= 0x202a && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069)
const stripInvisible = (v: string) => Array.from(v).filter((ch) => !isInvisible(ch.codePointAt(0) ?? 0)).join('')

/** Printable text only, collapsed whitespace, ≤ max chars. */
function cleanText(v: unknown, max: number): string {
  if (typeof v !== 'string') return ''
  return stripInvisible(v)
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

/** Keep only the small, known design summary fields (never trust client JSON wholesale). */
function cleanMeta(v: unknown) {
  if (!isRecord(v)) return {}
  const list = (x: unknown, n: number) => (Array.isArray(x) ? x.slice(0, n).map((s) => cleanText(s, 40)).filter(Boolean) : [])
  const stamps = typeof v.stamps === 'number' && Number.isFinite(v.stamps) ? Math.max(0, Math.min(100_000, Math.round(v.stamps))) : 0
  return { blocks: list(v.blocks, 8), dyes: list(v.dyes, 8), ground: cleanText(v.ground, 40), stamps }
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** Validates a PNG (signature + IHDR) and returns its pixel size. */
function pngSize(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 33) return null
  for (let i = 0; i < 8; i++) if (buf[i] !== PNG_SIG[i]) return null
  if (buf.toString('latin1', 12, 16) !== 'IHDR') return null
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

/** POST /api/prints — body JSON `{ image: 'data:image/png;base64,…', sessionId, displayName?, motif?, meta? }` */
export const submitPrint = route(async (c) => {
  const b = await c.json({ maxBytes: Math.ceil((PRINT_MAX_BYTES * 4) / 3) + 64 * 1024 })
  if (!isRecord(b)) return fail(400, 'Body must be an object')
  const sessionId = typeof b.sessionId === 'string' ? b.sessionId.trim() : ''
  if (!SESSION_RE.test(sessionId)) return fail(400, 'A museum session id is required')
  const image = typeof b.image === 'string' ? b.image : ''
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=\s]+)$/.exec(image)
  if (!m) return fail(415, 'image must be a PNG data URL')
  const buf = Buffer.from(m[1], 'base64')
  if (buf.length > PRINT_MAX_BYTES) return fail(413, 'Image too large (max 2 MB)')
  const dim = pngSize(buf)
  if (!dim) return fail(415, 'Not a valid PNG image')
  if (dim.width < 64 || dim.height < 64 || dim.width > PRINT_MAX_SIDE || dim.height > PRINT_MAX_SIDE) {
    return fail(400, `Image must be 64–${PRINT_MAX_SIDE} px on each side`)
  }

  if (!settingIn(await settled(), 'visitors', 'prints', {})) return tell(403, 'said.printsClosed')
  if (!perIp(c.ip) || !perSession(sessionId)) return tell(429, 'said.prints')
  const pending = await c.db.one<{ n: number }>("SELECT COUNT(*) AS n FROM visitor_prints WHERE site = $1 AND status = 'pending'", [siteId()])
  if (Number(pending?.n ?? 0) >= MAX_PENDING) return tell(503, 'said.queue')
  const mine = await c.db.one<{ n: number }>("SELECT COUNT(*) AS n FROM visitor_prints WHERE site = $1 AND status = 'pending' AND session_id = $2", [siteId(), sessionId])
  if (Number(mine?.n ?? 0) >= MAX_PENDING_PER_SESSION) return tell(429, 'said.waiting')

  const user = await c.user()
  const displayName = cleanText(b.displayName, 40)
  const motif = cleanText(b.motif, 40)
  const meta = cleanMeta(b.meta)

  const id = randomUUID()
  const key = `${PRIVATE_PRINT_PREFIX}${randomUUID()}.png`
  const stored = await c.storage.save(key, Readable.from(buf), 'image/png')
  const url = ''
  const createdAt = nowIso()
  try {
    await c.db.run(
      `INSERT INTO visitor_prints (id, session_id, user_id, display_name, motif, meta, storage_key, url, width, height, size, status, created_at, site)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'pending', $12, $13)`,
      [id, sessionId, user?.id ?? null, displayName, motif, JSON.stringify(meta), key, url, dim.width, dim.height, stored.size || buf.length, createdAt, siteId()],
    )
  } catch (err) {
    await c.storage.remove(key).catch(() => undefined)
    throw err
  }
  c.status = 201
  return { id, status: 'pending' as const, createdAt }
})

/** GET /api/prints?status=approved&limit=24 — the Visitors' Wall. */
export const listPrints = route(async (c) => {
  const status = c.url.searchParams.get('status') ?? 'approved'
  if (status !== 'approved') return fail(403, 'Only approved prints are public')
  const most = Math.min(PUBLIC_LIMIT, settingIn(await settled(), 'visitors', 'printsShown', {}))
  const limit = Math.max(1, Math.min(most, Number(c.url.searchParams.get('limit')) || most))
  const rows = await c.db.query<Row>(
    "SELECT * FROM visitor_prints WHERE site = $2 AND status = 'approved' ORDER BY reviewed_at DESC, created_at DESC LIMIT $1",
    [limit, siteId()],
  )
  c.headers.set('cache-control', 'public, max-age=30, stale-while-revalidate=120')
  return rows.map(toPublic)
})

/** GET /api/admin/prints?status=pending|approved|rejected|all */
export const adminListPrints = route(async (c) => {
  await c.requireCurator()
  const status = c.url.searchParams.get('status') ?? 'all'
  if (status !== 'all' && !isStatus(status)) return fail(400, 'Invalid status')
  const rows =
    status === 'all'
      ? await c.db.query<Row>('SELECT * FROM visitor_prints WHERE site = $1 ORDER BY created_at DESC LIMIT 1000', [siteId()])
      : await c.db.query<Row>('SELECT * FROM visitor_prints WHERE site = $2 AND status = $1 ORDER BY created_at DESC LIMIT 1000', [status, siteId()])
  return rows.map(toAdmin)
})

interface Placement {
  key: string
  url: string
  previous: string
}

/**
 * Puts a print's file where its new status belongs (public folder when approved, private otherwise) by
 * copying it first. Returns null when it is already there; the caller removes `previous` once the row is saved.
 */
async function relocate(storage: StorageDriver, row: Pick<Row, 'storage_key'>, status: Status): Promise<Placement | null> {
  const wantPublic = status === 'approved'
  if (wantPublic !== row.storage_key.startsWith(PRIVATE_PRINT_PREFIX)) return null
  const data = await storage.read(row.storage_key)
  if (!data) return fail(409, 'The print file is missing; delete this print')
  const key = wantPublic ? `prints/${randomUUID()}.png` : `${PRIVATE_PRINT_PREFIX}${randomUUID()}.png`
  await storage.save(key, Readable.from(data), 'image/png')
  return { key, url: wantPublic ? storage.urlFor(key) : '', previous: row.storage_key }
}

const dropFile = (storage: StorageDriver, key: string) =>
  storage.remove(key).catch((err: unknown) => console.warn('[museum] print file removal failed:', (err as Error).message))

const STATUS_LABEL: Record<Status, string> = { approved: 'Approved', rejected: 'Rejected', pending: 'Moved back to review' }
const printName = (r: Pick<Row, 'display_name' | 'motif'>) => (r.display_name ? `the print by ${r.display_name}` : r.motif ? `a “${r.motif}” print` : 'an anonymous print')

/** PATCH /api/admin/prints/:id — `{ status }` */
export const adminPatchPrint = route<{ id: string }>(async (c) => {
  const user = await c.requireCurator()
  const b = await c.json()
  if (!isRecord(b) || !isStatus(b.status)) return fail(400, "Body must be { status: 'pending' | 'approved' | 'rejected' }")
  const status = b.status
  const reviewed = status === 'pending' ? null : nowIso()
  const current = await c.db.one<Row>('SELECT * FROM visitor_prints WHERE id = $1 AND site = $2', [c.params.id, siteId()])
  if (!current) return fail(404, 'Print not found')
  const moved = await relocate(c.storage, current, status)
  let row: Row | undefined
  try {
    row = await c.db.tx(async (q) => {
      const n = await q.run('UPDATE visitor_prints SET status = $1, reviewed_at = $2, reviewed_by = $3, storage_key = $6, url = $7 WHERE id = $4 AND site = $5 AND storage_key = $8', [
        status,
        reviewed,
        reviewed ? user.email : null,
        c.params.id,
        siteId(),
        moved?.key ?? current.storage_key,
        moved ? moved.url : current.url,
        current.storage_key,
      ])
      if (n === 0) return fail(409, 'This print changed while you were working; reload and try again')
      const r = await q.one<Row>('SELECT * FROM visitor_prints WHERE id = $1', [c.params.id])
      await audit(q, user, { action: 'prints.status', targetKind: 'print', targetId: c.params.id, summary: `${STATUS_LABEL[status]} ${r ? printName(r) : 'a print'}`, detail: { status } })
      return r
    })
  } catch (err) {
    if (moved) await dropFile(c.storage, moved.key)
    throw err
  }
  if (moved) await dropFile(c.storage, moved.previous)
  return row ? toAdmin(row) : { ok: true }
})

/** DELETE /api/admin/prints/:id */
export const adminDeletePrint = route<{ id: string }>(async (c) => {
  const user = await c.requireCurator()
  const row = await c.db.one<Row>('SELECT * FROM visitor_prints WHERE id = $1 AND site = $2', [c.params.id, siteId()])
  if (!row) return fail(404, 'Print not found')
  await dropFile(c.storage, row.storage_key)
  await c.db.tx(async (q) => {
    await q.run('DELETE FROM visitor_prints WHERE id = $1 AND site = $2', [c.params.id, siteId()])
    await audit(q, user, { action: 'prints.delete', targetKind: 'print', targetId: c.params.id, summary: `Deleted ${printName(row)}` })
  })
  return { ok: true }
})

const BULK_STATUS: Record<string, Status> = { approve: 'approved', reject: 'rejected', pending: 'pending' }
const BULK_VERB: Record<string, string> = { approve: 'Approved', reject: 'Rejected', pending: 'Moved back to review', delete: 'Deleted' }

/** POST /api/admin/prints/bulk — `{ ids: string[] (≤ 200), action: 'approve' | 'reject' | 'pending' | 'delete' }` → `{ updated }` */
export const adminBulkPrints = route(async (c) => {
  const user = await c.requireCurator()
  const b = await c.json()
  if (!isRecord(b)) return fail(400, "Body must be { ids, action: 'approve' | 'reject' | 'pending' | 'delete' }")
  const ids = readBulkIds(b.ids)
  const action = b.action
  if (typeof action !== 'string' || !Object.hasOwn(BULK_VERB, action)) return fail(400, '"action" must be approve, reject, pending or delete')
  const site = siteId()
  const rows = await c.db.query<Row>(`SELECT * FROM visitor_prints WHERE site = $1 AND id IN (${inList(ids, 1)})`, [site, ...ids])
  if (!rows.length) return { updated: 0 }
  const found = rows.map((r) => r.id)
  if (action === 'delete') {
    for (const r of rows) await dropFile(c.storage, r.storage_key)
  }
  const moves = new Map<string, Placement>()
  if (action !== 'delete') {
    try {
      for (const r of rows) {
        const moved = await relocate(c.storage, r, BULK_STATUS[action])
        if (moved) moves.set(r.id, moved)
      }
    } catch (err) {
      for (const m of moves.values()) await dropFile(c.storage, m.key)
      throw err
    }
  }
  let updated: number
  try {
    updated = await c.db.tx(async (q) => {
      let n: number
      if (action === 'delete') {
        n = await q.run(`DELETE FROM visitor_prints WHERE site = $1 AND id IN (${inList(found, 1)})`, [site, ...found])
      } else {
        const status = BULK_STATUS[action]
        const reviewed = status === 'pending' ? null : nowIso()
        const params: Param[] = [status, reviewed, reviewed ? user.email : null, site, ...found]
        n = await q.run(`UPDATE visitor_prints SET status = $1, reviewed_at = $2, reviewed_by = $3 WHERE site = $4 AND id IN (${inList(found, 4)})`, params)
        for (const [id, m] of moves) {
          const done = await q.run('UPDATE visitor_prints SET storage_key = $1, url = $2 WHERE id = $3 AND site = $4 AND storage_key = $5', [m.key, m.url, id, site, m.previous])
          if (done === 0) return fail(409, 'A print changed while you were working; reload and try again')
        }
      }
      await audit(q, user, {
        action: 'prints.bulk',
        targetKind: 'print',
        targetId: found.length === 1 ? found[0] : '',
        summary: `${BULK_VERB[action]} ${n} visitor print${n === 1 ? '' : 's'}`,
        detail: { action, ids: found },
    })
    return n
    })
  } catch (err) {
    for (const m of moves.values()) await dropFile(c.storage, m.key)
    throw err
  }
  for (const m of moves.values()) await dropFile(c.storage, m.previous)
  return { updated }
})

/** GET /api/admin/prints/:id/image — curator; the picture of a print that is not on the wall. */
export const adminPrintImage = route<{ id: string }>(async (c) => {
  await c.requireCurator()
  const row = await c.db.one<Row>('SELECT * FROM visitor_prints WHERE id = $1 AND site = $2', [c.params.id, siteId()])
  if (!row) return fail(404, 'Print not found')
  const data = await c.storage.read(row.storage_key)
  if (!data) return fail(404, 'Print file not found')
  return new Response(new Uint8Array(data), {
    headers: { 'content-type': 'image/png', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' },
  })
})
