/** What the pointer over the view shows (pointers.css): written only when it changes, never per frame. */
export type Sign = 'walk' | 'open' | 'act'
let now: Sign | null = null
/** What a click where the pointer is would do; null: nothing. */
export function pointAt(sign: Sign | null) {
  if (sign === now) return
  now = sign
  if (sign) document.body.dataset.sign = sign
  else delete document.body.dataset.sign
}
let player: object | null = null
/** Over a piece that is played by hand, whatever stands round it: `who` is that piece, and only it takes its own word back. */
export function playHere(who: object, on: boolean) {
  if (on === (player === who)) return
  player = on ? who : null
  if (on) document.body.dataset.play = ''
  else delete document.body.dataset.play
}
let turning = false
/** While the view is turned by hand. */
export function turnView(on: boolean) {
  if (on === turning) return
  turning = on
  if (on) document.body.dataset.turning = ''
  else delete document.body.dataset.turning
}
