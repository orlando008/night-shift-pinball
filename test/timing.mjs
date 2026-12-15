import { Machine, dt } from '../src/physics.ts'
import { labFor } from '../src/table.ts'

// Both the diagnostic scan and the regression suite count only direct shots.
// Each press starts in a fresh world, with no contacts left from previous trials.
function trial(id, delay, cradle, settings) {
  const m = new Machine('crossover')
  try {
    const [, x, z, vx, vz] = labFor('crossover').shots.find((s) => s.id === id).preset
    if (settings) {
      Object.assign(m.settings, settings)
      m.tune()
    }
    m.place(x, z, vx, vz)
    if (cradle) {
      m.held[0] = true
      for (let i = 0; i < 480; i++) m.step()
      m.held[0] = false
    }
    for (let i = 0; i < delay; i++) m.step()
    const before = m.mechanisms.loops
    if (m.drains) return 'd'
    if (before !== (id === 'clean' ? 1 : 0)) return '.'

    const events = []
    for (let i = 0; i < 720 && m.mechanisms.loops === before && !m.returning; i++) {
      m.held[0] = i < 36
      events.push(...m.step())
    }
    if (m.drains) return 'd'
    if (events.join() === 'Overpass,Ramp return') return 'R'
    if (events.includes('Rollback')) return 'b'
    if (events.includes('Underpass')) return 'u'
    return '.'
  } finally {
    m.free()
  }
}

export function scan(id, from, to, cradle = false, settings) {
  let line = ''
  for (let d = from; d <= to; d++) line += trial(id, d, cradle, settings)
  const windows = [...line.matchAll(/R+/g)].map((run) => {
    const first = from + run.index
    const length = run[0].length
    return { first, last: first + length - 1, ms: length * dt * 1000 }
  })
  return { line, windows }
}
