/**
 * Long work in small pieces: whoever draws a picture for a wall takes a breath before each piece of it, and so do all the others, one
 * after the other. In between the browser takes in files and draws. In one go the walls' lettering held the page for five seconds.
 */
let last: Promise<void> = Promise.resolve()
let waiting = 0

/** Resolves in a task of its own, after everybody who asked before. */
export function breath(): Promise<void> {
  waiting++
  return (last = last.then(() => new Promise<void>((ok) => setTimeout(() => { waiting--; ok() }))))
}
/** Whether somebody still waits for their turn. */
export const breathing = () => waiting > 0

let putting = false
const later: (() => void)[] = []
/**
 * While the scene is put up part by part (utils/inTurn.tsx) a picture that arrives is only handed out when the last part is up. Many
 * materials are copies of others, made as their part is: with a picture come in between, the copies would look one way or
 * the other by the speed of the line.
 */
export function onceUp(f: () => void) {
  if (putting) later.push(f)
  else f()
}
export function puttingUp(on: boolean) {
  putting = on
  if (!on) for (const f of later.splice(0)) f()
}
