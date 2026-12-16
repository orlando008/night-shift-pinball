// Longer deterministic playthroughs for tuning. Run with npm run soak.
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Machine } from '../src/physics.ts'
import { shooterWallX } from '../src/table.ts'

await R.init()
const launches = 80
for (const layout of ['workshop', 'devices', 'returns', 'crossover']) {
  const m = new Machine(layout)
  const hits = new Map()
  try {
    for (let j = 0; j < launches; j++) {
      const label = layout + ' launch ' + (j + 1)
      m.serve()
      m.pulling = true
      for (let n = 0; n < 100 + j * 2; n++) m.step()
      m.pulling = false
      let slow = 0,
        cleared = false
      for (let i = 0; i < 2500; i++) {
        for (const event of m.step()) hits.set(event, (hits.get(event) ?? 0) + 1)
        if (m.returning) break
        const { x, y, z } = m.ball.translation(),
          v = m.ball.linvel()
        if (z < -0.35) cleared = true
        assert.ok(
          !(cleared && x > shooterWallX + 0.004 && z > -0.265),
          label + ' re-entered shooter',
        )
        assert.ok(
          Math.abs(x) < 0.26 && z > -0.535 && y > -0.034 && y < 0.094,
          label + ' left table',
        )
        // Vary the timing and allow catches. Release before declaring a stall.
        if (z > 0.32 + (j % 8) * 0.004 && z < 0.38 && v.z > 0 && x < 0.13 && x > -0.17)
          m.held[x < -0.02 ? 0 : 1] = true
        if (z < 0.29 || i % 120 === 119) m.held.fill(false)
        slow = Math.hypot(v.x, v.y, v.z) < 0.02 ? slow + 1 : 0
        if (slow > 250) {
          m.release()
          for (let k = 0; k < 360; k++) m.step()
          assert.ok(
            Math.abs(m.ball.translation().z - z) >= 0.01,
            label + ' stalled at ' + [x, y, z],
          )
          slow = 0
        }
      }
      assert.ok(cleared, label + ' failed to clear the gate')
    }
    const expected =
      layout === 'workshop'
        ? ['Pop 1', 'Drop 1', 'Stand-up 1', 'Ramp return']
        : layout === 'devices'
          ? ['Spinner', 'Post 1', 'Scoop', 'Eject']
          : layout === 'crossover'
            ? [
                'Overpass',
                'Underpass',
                'Rollback',
                'Ramp return',
                'Right rollback',
                'Right overpass',
                'Right ramp return',
              ]
            : ['Ramp return']
    for (const id of [...expected, 'Gate', 'Right sling', 'Left sling'])
      assert.ok(hits.has(id), layout + ' missed ' + id)
    console.log(layout, launches, 'launches', Object.fromEntries(hits))
  } finally {
    m.free()
  }
}
