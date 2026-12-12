/**
 * The BVH worker handed to the path tracer: three-mesh-bvh's GenerateMeshBVHWorker logic running
 * our own worker script (bvh.worker.ts), which loads under Turbopack where the library's does not.
 *
 * Since three-mesh-bvh 0.10 the base class creates its worker itself (`getWorker`) and waits for
 * the script's `ready` message before sending a job; when that fails it loads a pre-bundled copy
 * (`getFallbackWorker`). Ours has no fallback: a failed load rejects the build at once and the
 * path tracer retries on the main thread.
 */
import { GenerateMeshBVHWorker } from 'three-mesh-bvh/src/workers/GenerateMeshBVHWorker.js'

class MuseumBVHWorker extends GenerateMeshBVHWorker {
  getWorker(): Worker {
    return new Worker(new URL('./bvh.worker.ts', import.meta.url), { type: 'module' })
  }

  getFallbackWorker(): Promise<Worker> {
    return Promise.reject(new Error('the BVH worker script failed to load'))
  }
}

export function createBVHWorker(): GenerateMeshBVHWorker {
  return new MuseumBVHWorker()
}
