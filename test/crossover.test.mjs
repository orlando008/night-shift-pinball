import { returnGrid } from './return-path.mjs'
import test from 'node:test'
import { scan } from './timing.mjs'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Machine, dt } from '../src/physics.ts'
import { radius, labFor, glass } from '../src/table.ts'
import { bridge, center, crossover, brake, mouth, feed, start, end, inSpan } from '../src/crossover.ts'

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
  for (let i = 0; i < 720; i++) {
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
    // Use the ball's position on the bat even if the trip duration changes.
    if (returned && q.z > 0.3 && q.x >= -0.067) break
  }
  assert.deepEqual(events, ['Overpass', 'Ramp return'])
  // Real time at 1× from clearing the ramp to a playable strike on the outer third.
  assert.ok((m.ticks - returned) * dt >= 0.35)
  const { x, z } = m.ball.translation()
  assert.ok(x > -0.095 && x < -0.055 && z > 0.32 && z < 0.365)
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
  for (let i = 0; i < 200; i++) {
    events.push(...m.step())
    const { x, y, z } = m.ball.translation()
    highest = Math.max(highest, y - radius)
    if (z < start) {
      // Compare against the actual sides of the angled approach.
      const deck = crossover[0].vertices
      let j = 0
      while (deck[j + 2] > z && j < deck.length - 6) j += 6
      assert.ok(x > deck[j] && x < deck[j + 3])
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

// Allow the ends of a window to move, but keep a continuous run around
// the coached timing. A second, unrelated window cannot hide a regression.
for (const [label, id, from, to, coached, minimum, cradle] of [
  ['normal feed', 'left', 110, 180, 144, 80, false],
  ['ramp return', 'clean', 560, 660, 603, 60, false],
  ['cradle release', 'left', 175, 225, 199, 50, true],
]) {
  test(`left flipper ramp window from a ${label} is at least ${minimum} ms`, () => {
    const { windows } = scan(id, from, to, cradle)
    const longest = Math.max(0, ...windows.map((w) => w.ms))
    const runs = windows.map((w) => `${Math.round(w.ms)} ms (ticks ${w.first}-${w.last})`)
    const detail = `${label}: ${runs.join(', ') || 'no direct returns'}`
    assert.ok(longest >= minimum, detail)
    const hit = windows.find((w) => w.first <= coached && coached <= w.last)
    assert.ok(
      hit && hit.ms === longest,
      `${detail}, expected longest window around tick ${coached}`,
    )
  })
}

test('the ramp delivers every slope and strength combination without an outlane or near-stop', () => {
  for (const { slope, strength, outcome } of returnGrid()) {
    assert.equal(outcome, 'clean', `slope ${slope}°, strength ${strength}×: ${outcome}`)
  }
})

test('the magnet pulses for 300 ms on exit and replay retains its state', (t) => {
  const m = preset(t, 'clean')
  const damping = () => [m.ball.linearDamping(), m.ball.angularDamping()]
  const free = damping()
  let braked = false
  while (m.ticks < 600 && !m.mechanisms.loops) {
    assert.equal(m.frame().magnetActive, false)
    m.step()
    if (m.ball.linearDamping() === brake.descent) {
      assert.equal(m.ball.angularDamping(), brake.descent)
      braked = true
    }
  }
  assert.ok(braked)
  assert.equal(m.mechanisms.loops, 1)
  const recorded = m.frame()
  for (let i = 0; i < 72; i++) {
    assert.equal(m.frame().magnetActive, true)
    assert.deepEqual(damping(), [brake.magnet, brake.magnet])
    m.step()
  }
  assert.equal(m.frame().magnetActive, false)
  assert.deepEqual(damping(), free)
  assert.equal(recorded.magnetActive, true)
})

test('resetting during a pulse restores free rolling before the first step of a new shot', (t) => {
  const m = preset(t, 'clean')
  const free = [m.ball.linearDamping(), m.ball.angularDamping()]
  while (m.ticks < 600 && !m.mechanisms.loops) m.step()
  assert.equal(m.frame().magnetActive, true)
  m.place(feed, end + 0.045, 0, 0.55)
  for (let i = 0; i < 40; i++) {
    assert.equal(m.frame().magnetActive, false)
    assert.deepEqual([m.ball.linearDamping(), m.ball.angularDamping()], free)
    m.step()
  }
})
