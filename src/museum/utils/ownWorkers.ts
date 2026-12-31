/**
 * Every worker of the page is started by one and the same small file of the build; which worker it is to be stands behind the `#` of its address.
 * Asked for a second kind after the first, Chrome gives it the first one's address: it became a copy of the first, understood nothing it was told
 * and never answered. After a film in the theatre the ray-traced view stood still for 25 s; the other way round the light of the screen did not follow
 * the film. So each kind gets an address of its own. To be imported before any worker is made.
 */
export function ownAddress(address: string | URL): string | URL {
  const [file, what] = String(address).split('#params=')
  if (!what) return address
  let sum = 0
  for (let k = 0; k < what.length; k++) sum = (Math.imul(sum, 31) + what.charCodeAt(k)) >>> 0
  return `${file}${file.includes('?') ? '&' : '?'}w=${sum.toString(36)}#params=${what}`
}

if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
  const Plain = window.Worker
  window.Worker = class extends Plain {
    constructor(address: string | URL, options?: WorkerOptions) {
      super(ownAddress(address), options)
    }
  }
}
