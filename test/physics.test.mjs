import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Machine } from '../src/physics.ts'
import { down, shooterX, restZ, radius } from '../src/table.ts'

await R.init()

function machine(t) {
  const sim = new Machine()
  t.after(() => sim.world.free())
  return sim
}

function advance(sim, ticks) {
  for (let i = 0; i < ticks; i++) sim.step()
}

test('a weak pull rolls back to the plunger', (t) => {
  const m = machine(t)
  m.pulling = true
  advance(m, 60)
  m.pulling = false
  advance(m, 140)
  assert.ok(m.ball.translation().z < 0.12)
  advance(m, 650)
  assert.ok(Math.abs(m.ball.translation().z - (restZ - 0.006 - radius)) < 0.002)
  assert.equal(m.drains, 0)
})

test('a full pull clears the arch and reaches the opposite guide', (t) => {
  const m = machine(t)
  m.pulling = true
  advance(m, 260)
  m.pulling = false
  let top = false,
    left = false
  for (let i = 0; i < 480; i++) {
    m.step()
    const p = m.ball.translation()
    if (p.z < -0.45) top = true
    if (top && p.x < -0.16 && p.z > 0) left = true
  }
  assert.ok(left)
})

test('flippers operate independently through overlapping inputs', (t) => {
  const m = machine(t)
  m.held[1] = true
  advance(m, 18)
  assert.equal(m.angles[0], down)
  m.held[0] = true
  advance(m, 18)
  assert.ok(m.angles.every((a) => a < -0.49))
  m.held[1] = false
  advance(m, 30)
  assert.equal(m.angles[1], down)
  assert.ok(m.angles[0] < -0.49)
})

test('both flippers transfer motion to a descending ball', (t) => {
  const m = machine(t)
  for (const i of [0, 1]) {
    m.place(i === 0 ? -0.064 : 0.024, 0.327, 0, 0.6)
    m.held[i] = true
    advance(m, 35)
    assert.ok(m.ball.linvel().z < -1.4)
    assert.ok(m.ball.translation().z < 0.16)
    m.release()
    advance(m, 30)
  }
})

test('a center drain returns one ball to the shooter', (t) => {
  const m = machine(t)
  m.place(-0.02, 0.3, 0, 1)
  advance(m, 65)
  assert.ok(m.returning)
  advance(m, 220)
  assert.equal(m.drains, 1)
  assert.equal(m.returning, 0)
  assert.ok(Math.abs(m.ball.translation().x - shooterX) < 0.001)
})

test('fast shots stay inside the upper cabinet', (t) => {
  const m = machine(t)
  for (let deg = -90; deg <= 90; deg += 5) {
    const a = (deg * Math.PI) / 180
    m.place(0, 0, 6 * Math.sin(a), -6 * Math.cos(a))
    for (let i = 0; i < 100; i++) {
      m.step()
      const p = m.ball.translation()
      assert.ok(Math.abs(p.x) < 0.26 && p.z > -0.53 && p.y > 0 && p.y < 0.061)
    }
  }
})
