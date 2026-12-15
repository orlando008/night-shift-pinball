import { Machine } from '../src/physics.ts'
import { labFor } from '../src/table.ts'

const [, x, z, vx, vz] = labFor('crossover').shots.find((s) => s.id === 'clean').preset

// The exit switch alone cannot tell us if a ball clips the inlane divider.
// Follow it all the way to the left flipper, checking speed before the pivot.
export function delivery(slope, strength) {
  const m = new Machine('crossover')
  try {
    m.settings.slope = slope
    m.tune()
    m.place(x, z, vx * strength, vz * strength)
    let heading,
      slowest = Infinity
    for (let i = 0; i < 2400; i++) {
      const events = m.step()
      const p = m.ball.translation(),
        v = m.ball.linvel()
      if (events.includes('Ramp return')) heading = (Math.atan2(v.x, v.z) * 180) / Math.PI
      if (m.returning) break
      if (heading === undefined) continue
      if (p.z > 0.05 && p.z < 0.3) slowest = Math.min(slowest, Math.hypot(v.x, v.z))
      if (p.x < -0.218 && p.z > 0.2) return { heading, outcome: 'outlane' }
      if (p.z > 0.3 && p.x > -0.15 && p.x < -0.04) {
        return { heading, outcome: slowest < 0.08 ? 'near-stop' : 'clean' }
      }
    }
    return { heading, outcome: 'miss' }
  } finally {
    m.free()
  }
}

export function* returnGrid() {
  for (const slope of [5.5, 6, 6.5, 7, 7.5]) {
    for (let i = 0; i <= 10; i++) {
      const strength = (90 + 5 * i) / 100
      yield { slope, strength, ...delivery(slope, strength) }
    }
  }
}
