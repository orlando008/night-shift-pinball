import assert from 'node:assert/strict'
import test from 'node:test'
import R from '@dimforge/rapier3d-compat'
import { center, crossesSpan, routes } from '../src/crossover.ts'
import { Machine, dt } from '../src/physics.ts'
import { glass, labFor, radius } from '../src/table.ts'
import { scan } from './timing.mjs'

await R.init()
const right = routes[1]

function preset(t, id) {
  const m = new Machine('crossover')
  t.after(() => m.free())
  const [, x, z, vx, vz] = labFor('crossover').shots.find((shot) => shot.id === id).preset
  assert.ok(m.canPlace(x, z))
  m.place(x, z, vx, vz)
  return m
}

test('right clean shot clears the visible lip and delivers to the right inlane', (t) => {
  const m = preset(t, 'rightClean')
  const events = []
  let entered = false
  let aboveLeft = false
  let exit = 0
  let ready = 0
  for (let i = 0; i < 900; i++) {
    const p = m.ball.translation()
    const hits = m.step()
    const q = m.ball.translation()
    events.push(...hits)
    assert.ok(q.y + radius < glass)
    if (p.z >= right.start && q.z < right.start) {
      assert.ok(Math.abs(q.x - right.mouth) < right.mouthHalf - radius)
      assert.ok(Math.abs(q.y - radius) < 0.002)
      entered = true
    }
    if (crossesSpan(right.bridge, q.x, q.z) && hits.includes(right.over)) {
      assert.ok(entered && q.y > radius + 0.036)
    }
    if (q.x > routes[0].mouth && q.x < routes[0].mouth + 0.02 && q.y > 0.045) aboveLeft = true
    if (hits.includes(right.returned)) {
      assert.ok(p.z < right.end && q.z >= right.end)
      assert.ok(Math.abs(q.x - right.feed) < 0.014 && Math.abs(q.y - radius) < 0.002)
      assert.equal(m.frame().magnetActive, true)
      assert.equal(m.frame().magnetFeed, right.feed)
      exit = m.ticks
    }
    if (exit && q.z > 0.32 && q.x < 0.07 && q.x > 0) {
      ready = m.ticks
      break
    }
  }
  assert.ok(aboveLeft)
  assert.deepEqual(events, [right.over, right.returned])
  assert.ok((ready - exit) * dt >= 0.45)
  assert.equal(m.drains, 0)
})

test('right weak shot climbs and rolls back through its original mouth', (t) => {
  const m = preset(t, 'rightWeak')
  const events = []
  let highest = 0
  let downhill = false
  for (let i = 0; i < 340; i++) {
    const hits = m.step()
    const { x, y, z } = m.ball.translation()
    events.push(...hits)
    highest = Math.max(highest, y - radius)
    if (y > radius + 0.01 && m.ball.linvel().z > 0.1) downhill = true
    if (hits.includes(right.rollback)) {
      assert.ok(z >= right.start && Math.abs(x - right.mouth) < right.mouthHalf)
      assert.ok(m.ball.linvel().z > 0.25)
      break
    }
  }
  assert.ok(highest > 0.016 && highest < 0.05 && downhill)
  assert.deepEqual(events, [right.rollback])
  assert.equal(m.frame().magnetActive, false)
  assert.equal(m.mechanisms.loops, 0)
})

test('the deck corridor reserved for the center tunnel has no new obstructions', (t) => {
  const m = new Machine('crossover')
  t.after(() => m.free())
  for (const x of [center - 0.01, center, center + 0.01])
    for (let z = -0.35; z < -0.1; z += 0.005) assert.ok(m.canPlace(x, z), `blocked at ${x}, ${z}`)
})

for (const [id, from, to, coached, minimum] of [
  ['rightFeed', 145, 195, 171, 40],
  ['rightClean', 425, 490, 456, 30],
]) {
  test(`${id} has at least ${minimum} ms for a direct right-flipper shot`, () => {
    const { windows } = scan(id, from, to)
    const coachedWindow = windows.find(({ first, last }) => first <= coached && coached <= last)
    assert.ok(coachedWindow?.ms >= minimum, JSON.stringify(windows))
  })
}
