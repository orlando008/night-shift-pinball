// Run with node test/timing-scan.mjs. Each character represents one A press.
// R direct ramp return, b rollback, u underpass, d drain, . other
import R from '@dimforge/rapier3d-compat'
import { scan } from './timing.mjs'

await R.init()
for (const [label, id, from, to, cradle] of [
  ['left feed', 'left', 90, 200, false],
  ['ramp return', 'clean', 420, 610, false],
  ['cradle release', 'left', 150, 260, true],
]) {
  const { line, windows } = scan(id, from, to, cradle)
  const runs = windows.map(({ first, last, ms }) => `${first}-${last} (${Math.round(ms)} ms)`)
  console.log(`${label} [${from}-${to}]\n  ${line}\n  ramp windows: ${runs.join(', ') || 'none'}`)
}
