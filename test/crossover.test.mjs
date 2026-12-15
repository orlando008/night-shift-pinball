import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Machine, dt } from '../src/physics.ts'
import { radius, labFor, glass } from '../src/table.ts'
import { bridge, center, crossover, mouth, feed, start, end, inSpan } from '../src/crossover.ts'

await R.init()
function preset(t, id) {
  const m = new Machine('crossover')
  t.after(() => m.free())
  const [, x, z, vx, vz] = labFor('crossover').shots.find((s) => s.id === id).preset
  assert.ok(m.canPlace(x, z))
  m.place(x, z, vx, vz)
  return m
}

test('clean shot enters the visible lip, travels over the lane and sets up another left flip', (t) => {
  const m = preset(t, 'clean')
  const deck = crossover[0].vertices
  const events = []
  let entered = false,
    high = false,
    returned = 0
  for (let i = 0; i < 416; i++) {
    const p = m.ball.translation()
    const hits = m.step()
    events.push(...hits)
    const q = m.ball.translation()
    assert.ok(Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < 0.01)
    if (p.z >= start && q.z < start) {
      assert.equal(deck[2], Math.fround(start))
      assert.ok(q.x > deck[0] + radius && q.x < deck[3] - radius)
      assert.ok(Math.abs(q.y - radius) < 0.001)
      entered = true
    }
    if (inSpan(q.x, q.z)) {
      assert.ok(entered && q.y > radius + 0.036 && q.y + radius < glass)
      if (p.x >= center && q.x < center) high = true
    }
    if (hits.includes('Ramp return')) {
      assert.ok(high && p.z < end && q.z >= end)
      assert.ok(Math.abs(q.x - feed) < 0.012 && Math.abs(q.y - radius) < 0.002)
      returned = m.ticks
    }
  }
  assert.deepEqual(events, ['Overpass', 'Ramp return'])
  // Real time at 1× from clearing the ramp to a playable strike near the tip.
  assert.ok((m.ticks - returned) * dt >= 0.35)
  const { x, z } = m.ball.translation()
  assert.ok(x > -0.095 && x < -0.055 && z > 0.33 && z < 0.365)
  for (let i = 0; i < 576 && m.mechanisms.loops < 2; i++) {
    m.held[0] = i < 36
    m.step()
  }
  assert.equal(m.mechanisms.loops, 2)
  assert.equal(m.drains, 0)
})

test('weak shot reverses on the slope and rolls back through the same mouth', (t) => {
  const m = preset(t, 'weak')
  let highest = 0,
    uphill = 0,
    downhill = 0
  const events = []
  for (let i = 0; i < 190; i++) {
    events.push(...m.step())
    const { x, y, z } = m.ball.translation()
    highest = Math.max(highest, y - radius)
    if (z < start) {
      assert.ok(Math.abs(x - mouth) < 0.025)
      if (m.ball.linvel().z < 0) uphill++
      else downhill++
    }
  }
  assert.ok(highest > 0.02 && highest < 0.04)
  assert.ok(uphill * dt > 0.16 && downhill * dt > 0.16)
  assert.ok(m.ball.translation().z > start + 0.045 && m.ball.linvel().z > 0.5)
  assert.deepEqual(events, ['Rollback'])
  assert.equal(m.mechanisms.loops, 0)
})

test('the open lane clears the bridge in both directions without a ramp return', (t) => {
  const m = preset(t, 'under')
  assert.ok(m.canPlace(center, bridge.z))
  assert.equal(m.canPlace(mouth, -0.14), false)
  assert.equal(m.canPlace(feed, -0.14), false)
  const events = []
  let far = false
  for (let i = 0; i < 510; i++) {
    events.push(...m.step())
    const { x, y, z } = m.ball.translation()
    assert.ok(Math.abs(x - center) < 0.001 && Math.abs(y - radius) < 0.0005)
    if (z < bridge.z - bridge.half - 0.08) far = true
  }
  assert.ok(far && m.ball.translation().z > bridge.z + bridge.half + 0.08)
  assert.deepEqual(events, ['Underpass', 'Underpass'])
  assert.equal(m.mechanisms.loops, 0)
})

test('a player can make the crossover from a normal left feed', (t) => {
  const m = preset(t, 'left')
  for (let i = 0; i < 690 && !m.mechanisms.loops; i++) {
    m.held[0] = i >= 155 && i < 191
    m.step()
  }
  assert.equal(m.mechanisms.loops, 1)
  assert.equal(m.drains, 0)
})
