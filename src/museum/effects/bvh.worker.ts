/**
 * BVH builder for the ray-traced view. It speaks the same messages as three-mesh-bvh's
 * generateMeshBVH.worker.js, so createBVHWorker() can reuse GenerateMeshBVHWorker's runTask.
 *
 * The library's own worker cannot be used: it crashes on load under Turbopack (see
 * bvhWorkerGlobals.ts), and the build then waited 25 s for it before retrying on the main thread.
 */
import './bvhWorkerGlobals'
import { BufferAttribute, BufferGeometry } from 'three'
import { MeshBVH, type BVHOptions } from 'three-mesh-bvh'

type TypedIndex = Uint16Array | Uint32Array
interface Job {
  index: TypedIndex | null
  position: Float32Array
  normalized?: boolean
  options: BVHOptions & {
    includedProgressCallback?: boolean
    groups?: { start: number; count: number; materialIndex?: number }[]
  }
}

const post = (message: unknown, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(message, transfer)

self.onmessage = ({ data }: MessageEvent<Job>) => {
  const { index, position, normalized = false, options } = data
  // a new worker's clock starts near 0: -Infinity posts the first update
  let prevTime = -Infinity
  try {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(position, 3, normalized))
    if (index) geometry.setIndex(new BufferAttribute(index, 1, false))
    if (options.includedProgressCallback) {
      options.onProgress = (p: number) => {
        const progress = Math.min(p, 1)
        const now = performance.now()
        if (now - prevTime >= 10 && progress !== 1) {
          post({ error: null, serialized: null, position: null, progress })
          prevTime = now
        }
      }
    }
    for (const g of options.groups ?? []) geometry.addGroup(g.start, g.count, g.materialIndex)

    const bvh = new MeshBVH(geometry, options)
    const serialized = MeshBVH.serialize(bvh, { cloneBuffers: false })
    const shared = (b: ArrayBufferLike) => typeof SharedArrayBuffer !== 'undefined' && b instanceof SharedArrayBuffer
    const transfer: ArrayBufferLike[] = [position.buffer, ...serialized.roots]
    if (serialized.index) transfer.push(serialized.index.buffer)
    if (serialized.indirectBuffer) transfer.push(serialized.indirectBuffer.buffer)
    post({ error: null, serialized, position, progress: 1 }, transfer.filter((b) => !shared(b)) as Transferable[])
  } catch (error) {
    post({ error, serialized: null, position: null, progress: 1 })
  }
}

// three-mesh-bvh 0.10's WorkerBase sends no job until the script says it has loaded.
post({ type: 'ready' })
