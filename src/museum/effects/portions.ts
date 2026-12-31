/** Cuts things, in their order, into portions of at most `most` (by `weight`) and at most `count` things; what is heavier by itself is a portion of its own. */
export function portions<T>(things: readonly T[], weight: (t: T) => number, most: number, count: number): T[][] {
  const out: T[][] = []
  let sum = 0
  for (const t of things) {
    const w = weight(t), last = out[out.length - 1]
    if (last && last.length < count && sum + w <= most) {
      last.push(t)
      sum += w
    } else {
      out.push([t])
      sum = w
    }
  }
  return out
}
