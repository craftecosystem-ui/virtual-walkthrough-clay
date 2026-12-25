import { useLayoutEffect, type RefObject } from 'react'

/**
 * The loading screen never scrolls. Its stylesheet drops what matters least as the window gets shorter; whatever is still too tall, in any
 * language and at any text size, is drawn smaller until it fits between the box's paddings.
 */
export function useFit(box: RefObject<HTMLElement | null>, inner: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const b = box.current, i = inner.current
    if (!b || !i) return
    const tall = () => i.getBoundingClientRect().height
    let fitted = NaN
    let given = NaN
    const space = () => {
      const s = getComputedStyle(b)
      return b.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom)
    }
    const fit = () => {
      const room = space()
      if (room <= 0 || (Math.abs(room - given) < 0.5 && Math.abs(tall() - fitted) < 0.5)) return
      b.dataset.fitting = ''
      let k = 1
      i.style.zoom = ''
      // lines break anew at each size, so it is measured again after every step
      for (let n = 0; n < 8; n++) {
        const h = tall()
        if (h <= room + 0.5) break
        k = Math.max(0.3, k * Math.min(0.98, room / h))
        i.style.zoom = String(k)
      }
      fitted = tall()
      given = room
      delete b.dataset.fitting
      b.scrollTop = 0
    }
    const o = new ResizeObserver(fit)
    o.observe(b)
    o.observe(i)
    fit()
    return () => o.disconnect()
  }, [box, inner])
}
