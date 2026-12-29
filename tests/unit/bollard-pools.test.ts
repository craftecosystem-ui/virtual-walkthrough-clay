/** Each bollard of the forecourt has its own pool of light at its foot (architecture/exteriorNight.tsx). */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { it } from 'node:test'

it('the pools of light are drawn at the bollards, not all on one another in the middle of the court', () => {
  const code = readFileSync(new URL('../../src/museum/architecture/exteriorNight.tsx', import.meta.url), 'utf8')
  const pool = code.slice(code.indexOf("name: 'bollardPool'"))
  assert.match(pool.slice(0, pool.indexOf('fragmentShader')), /modelViewMatrix \* instanceMatrix \* vec4\(position/)
})
