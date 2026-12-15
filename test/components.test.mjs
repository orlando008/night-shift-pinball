import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Machine } from '../src/physics.ts'
import { spinner, scoop } from '../src/devices.ts'
import { entry, exit, wireOffset, bankedRamp, nearRamp } from '../src/ramp.ts'
import { down, radius, labFor } from '../src/table.ts'
await R.init()

function machine(t, layout = 'devices') {
  const m = new Machine(layout)
  t.after(() => m.free())
  return m
}
function advance(m, ticks) {
  for (let i = 0; i < ticks; i++) m.step()
}

test('spinner takes momentum in either direction and coasts down after contact', (t) => {
  const m = machine(t)
  for (const sign of [1, -1]) {
    m.place(spinner.x, spinner.z + sign * 0.14, 0, -sign * 2)
    advance(m, 30)
    const strike = m.frame()
    assert.equal(strike.recent, 'Spinner')
    assert.ok(strike.spinnerSpeed * sign > 45)
    assert.ok(m.ball.linvel().z * sign < 0)
    advance(m, 60)
    const coast = m.frame()
    assert.ok(Math.abs(coast.spinnerSpeed) < Math.abs(strike.spinnerSpeed))
    assert.ok(coast.turns * sign > 1)
  }
})

test('scoop captures below the deck, lifts, kicks and resets', (t) => {
  const m = machine(t)
  assert.equal(m.canPlace(scoop.x, scoop.back + 0.03), false)
  m.place(scoop.x, 0.03, 0, -1.7)
  advance(m, 100)
  const captured = m.frame()
  assert.equal(captured.scoop, 'Captured')
  assert.ok(captured.position.y < -0.01 && captured.speed < 0.35)
  advance(m, 90)
  assert.equal(m.frame().scoop, 'Lifting')
  assert.ok(m.frame().lift > captured.lift)
  advance(m, 20)
  assert.equal(m.frame().scoop, 'Ejecting')
  assert.ok(m.frame().position.y > radius - 0.002)
  advance(m, 12)
  assert.ok(m.ball.linvel().z > 1)
  advance(m, 80)
  assert.equal(m.frame().scoop, 'Ready')
  assert.ok(Math.abs(m.frame().lift + scoop.depth) < 0.0001)
  assert.equal(captured.scoop, 'Captured')
})
test('serving mid-capture clears the device and a shot behind the scoop rolls away', (t) => {
  const m = machine(t)
  m.place(scoop.x, 0.03, 0, -1.7)
  advance(m, 120)
  m.serve()
  advance(m, 300)
  assert.equal(m.frame().scoop, 'Ready')
  assert.equal(m.frame().recent, '—')
  m.place(scoop.x, -0.32)
  advance(m, 500)
  assert.ok(m.ball.translation().z > -0.2)
})

test('rubber posts respond to rebound tuning without a powered kick', (t) => {
  const m = machine(t)
  const hit = (bounce) => {
    m.settings.bounce = bounce
    m.tune()
    m.place(0.005, 0.11, 0, -1.15)
    advance(m, 28)
    assert.equal(m.frame().recent, 'Post 5')
    return m.ball.linvel().z
  }
  const low = hit(0.24),
    high = hit(0.9)
  assert.ok(low > 0 && high > low + 0.3 && high < 1.15)
})

test('a drop plate moves through intermediate heights and remains below the deck', (t) => {
  const m = machine(t, 'workshop')
  m.place(0.01, -0.017, 1.5, 0)
  advance(m, 31)
  const mid = m.frame()
  assert.ok(mid.travel[1] > 0 && mid.travel[1] < 1)
  advance(m, 30)
  assert.equal(m.frame().travel[1], 1)
  assert.ok(mid.travel[1] < 1)
  m.serve()
  assert.deepEqual(m.frame().travel, [0, 0, 0])
})

test('flipper accelerates on the powered stroke and returns under spring load', (t) => {
  const m = machine(t)
  m.held[0] = true
  m.step()
  const first = down - m.angles[0]
  m.step()
  assert.ok(down - m.angles[0] > first * 2)
  advance(m, 18)
  assert.equal(m.angles[0], -0.51)
  m.release()
  m.step()
  const start = m.angles[0] + 0.51
  assert.ok(start > 0 && start < first)
  advance(m, 30)
  assert.equal(m.angles[0], down)
})

test('banked turn transfers onto elevated rails, then feeds the left inlane', (t) => {
  const m = machine(t, 'returns')
  const deck = bankedRamp[0].vertices
  assert.ok(deck[56 * 6 + 4] - deck[56 * 6 + 1] > 0.007)
  m.place(entry + wireOffset, 0.12, 0, -2.3)
  let onRails = false,
    inlane = false
  for (let i = 0; i < 400; i++) {
    m.step()
    const { x, y, z } = m.ball.translation()
    if (z > -0.18 && z < -0.14 && Math.abs(x - exit - wireOffset) < 0.009 && y > 0.035)
      onRails = true
    if (z > 0.18 && z < 0.24 && x < -0.17 && x > -0.205 && y < 0.016) inlane = true
  }
  assert.ok(onRails && inlane)
  assert.equal(m.frame().loops, 1)
  m.place(entry + wireOffset, 0.12, 0, -0.9)
  advance(m, 240)
  assert.ok(m.ball.translation().z > 0.1 && m.ball.linvel().z > 0)
  assert.equal(m.frame().loops, 1)
})

test('slow and oblique shots clear the bank or roll back, including the former stall', (t) => {
  const m = machine(t, 'returns')
  for (const speed of [1.55, 1.7, 2.3, 2.8, 3.25, 6]) {
    for (const offset of [-0.016, -0.008, 0, 0.008, 0.016]) {
      m.place(entry + wireOffset + offset, 0.12, 0, -speed)
      let clear = false
      for (let step = 0; step < 1300; step++) {
        m.step()
        const p = m.ball.translation()
        if (step > 40 && p.z > 0.08 && m.ball.linvel().z > 0) {
          clear = true
          break
        }
      }
      assert.ok(clear, 'speed ' + speed + ' offset ' + offset)
    }
  }
})

test('the latched gate holds reverse shots at different speeds and angles of contact', (t) => {
  const m = machine(t)
  for (const x of [0.204, 0.214, 0.224, 0.232]) {
    for (const speed of [0.6, 1.5, 3, 4.5, 6]) {
      m.place(x, -0.352, 0, speed)
      for (let i = 0; i < 90; i++) {
        m.step()
        const p = m.ball.translation()
        assert.ok(p.x <= 0.218 || p.z <= -0.265)
      }
    }
  }
})

test('track footprint excludes the gap around the left stand-ups', () => {
  for (const [layout, offset] of [['workshop', 0], ['returns', wireOffset]]) {
    assert.equal(nearRamp(layout, entry + offset, -0.1, radius), true)
    assert.equal(nearRamp(layout, exit + offset, 0.05, radius), true)
    assert.equal(nearRamp(layout, -0.138, 0.004, radius), false)
    assert.equal(nearRamp(layout, -0.138, 0.004, radius * 2), true)
  }
})

test('two switch hits in one physics step are both delivered', (t) => {
  const m = machine(t, 'workshop')
  const switches = [...m.mechanisms.switches].filter(([, sw]) => sw.name.startsWith('Stand-up '))
  m.collisionEvents.drainCollisionEvents = (fire) => {
    for (const [handle] of switches) fire(handle, m.ball.collider(0).handle, true)
  }
  assert.deepEqual(m.step(), ['Stand-up 1', 'Stand-up 2'])
  assert.deepEqual(m.step(), [])
  assert.deepEqual(m.frame().lit, ['Stand-up 1', 'Stand-up 2'])
})

test('a slow contact does not lower a drop target', (t) => {
  const m = machine(t, 'workshop')
  m.place(0.136, -0.056, 0.03, 0)
  const before = m.ball.translation().x
  advance(m, 6)
  assert.ok(m.ball.translation().x < before)
  assert.deepEqual(m.frame().dropped, [false, false, false])
})

test('Fast ramp crosses the bank and feeds the left inlane without hanging', (t) => {
  const m = machine(t, 'returns')
  const [, x, z, vx, vz] = labFor('returns').shots.find(({ id }) => id === 'fast').preset
  m.place(x, z, vx, vz)
  let wireform = false
  let inlane = false
  for (let i = 0; i < 440; i++) {
    m.step()
    const p = m.ball.translation()
    if (p.z > -0.185 && p.z < -0.145 && Math.abs(p.x - exit - wireOffset) < 0.012 && p.y > 0.033)
      wireform = true
    if (p.z > 0.18 && p.z < 0.24 && p.x < -0.17 && p.x > -0.205 && p.y < 0.016)
      inlane = true
  }
  assert.ok(wireform, 'Fast ramp did not reach the elevated wireform in time')
  assert.ok(inlane, 'Fast ramp did not feed the left inlane in time')
  assert.equal(m.frame().loops, 1)
})
