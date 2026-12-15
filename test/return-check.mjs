// Run with node test/return-check.mjs for the extended settings sweep.
import R from '@dimforge/rapier3d-compat'
import { returnGrid } from './return-path.mjs'
import { scan } from './timing.mjs'

await R.init()
console.log('Shot strength 0.90× to 1.40× · I clean, s near-stop, O outlane, - miss')
const codes = { clean: 'I', 'near-stop': 's', outlane: 'O', miss: '-' }
const tally = {},
  headings = [],
  rows = new Map()
for (const { slope, outcome, heading } of returnGrid()) {
  if (heading !== undefined) headings.push(heading)
  tally[outcome] = (tally[outcome] ?? 0) + 1
  rows.set(slope, (rows.get(slope) ?? '') + codes[outcome])
}
for (const [slope, row] of rows) console.log(`  slope ${slope.toFixed(1)}°  ${row}`)
console.log('  totals', tally)
if (headings.length)
  console.log(
    `Exit heading, + toward center: ${Math.min(...headings).toFixed(1)}° to ${Math.max(...headings).toFixed(1)}°`,
  )

console.log('Longest ramp-return window')
for (const [label, settings] of [
  ['default', {}],
  ['slope 6°', { slope: 6 }],
  ['slope 7°', { slope: 7 }],
  ['flipper 0.9×', { power: 0.9 }],
  ['flipper 1.1×', { power: 1.1 }],
  ['friction 0.18', { friction: 0.18 }],
]) {
  const { windows } = scan('clean', 340, 960, false, settings)
  const best = Math.max(0, ...windows.map((w) => w.ms))
  console.log(`  ${label.padEnd(13)} ${Math.round(best)} ms`)
}
