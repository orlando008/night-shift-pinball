import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Machine } from '../src/physics.ts'
import { underTrack } from '../src/ramp.ts'
import { pivots, down, shooterX, restZ, radius, glass } from '../src/table.ts'

await R.init()

function machine(t) {
  const sim = new Machine()
  t.after(() => sim.free())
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
  for (let deg = -90; deg <= 90; deg += 1) {
    const a = (deg * Math.PI) / 180
    m.place(0, 0, 6 * Math.sin(a), -6 * Math.cos(a))
    for (let i = 0; i < 100; i++) {
      m.step()
      const p = m.ball.translation()
      assert.ok(Math.abs(p.x) < 0.26 && p.z > -0.53 && p.y > 0 && p.y < glass - radius + 0.001)
    }
  }
})

test('the gate opens on launch and deflects a return from above', (t) => {
  const m = machine(t)
  m.place(shooterX, -0.17, 0, -1.6)
  // Wait for actual contact. The old sensor opened before the ball arrived.
  advance(m, 15)
  assert.equal(m.frame().gateOpen, false)
  advance(m, 7)
  const opening = m.frame().gateAngle
  assert.ok(opening > 0.2 && opening < 1)
  advance(m, 8)
  assert.ok(m.frame().gateAngle > opening)
  advance(m, 48)
  assert.ok(!m.frame().gateOpen && m.ball.translation().z < -0.33)
  m.place(0.225, -0.356, 0, 1.3)
  for (let i = 0; i < 100; i++) {
    m.step()
    const { x, z } = m.ball.translation()
    assert.ok(z < -0.27 || x < 0.214)
    assert.ok(!m.frame().gateOpen)
  }
})

test('a pop bumper kicks radially and its lamp clears', (t) => {
  const m = machine(t)
  m.place(0.046, 0.03, 0, -1.5)
  advance(m, 35)
  const frame = m.frame()
  assert.ok(frame.lit.includes('Pop 3'))
  assert.ok(m.ball.linvel().z > 1.5)
  advance(m, 55)
  assert.ok(!m.frame().lit.includes('Pop 3'))
  assert.ok(frame.lit.includes('Pop 3'))
})

test('both active faces kick toward the center and uphill', (t) => {
  const m = machine(t)
  for (const direction of [-1, 1]) {
    m.place(-0.02, 0.19, direction * 1.5, 0)
    advance(m, 20)
    assert.equal(m.frame().recent, direction === -1 ? 'Left sling' : 'Right sling')
    const v = m.ball.linvel()
    assert.ok(v.x * direction < -1 && v.z < -1)
  }
})

test('stand-ups stay raised, drops stay down until the whole bank clears', (t) => {
  const m = machine(t)
  m.place(0, 0.004, -1.5, 0)
  advance(m, 30)
  assert.equal(m.frame().recent, 'Stand-up 1')
  assert.deepEqual(m.frame().dropped, [false, false, false])
  // Reposition the same live ball between contacts without resetting the bank.
  function aim(x, z, speed) {
    m.ball.setTranslation({ x, y: radius + 0.0001, z }, true)
    m.ball.setLinvel({ x: speed, y: 0, z: 0 }, true)
    m.ball.setAngvel({ x: 0, y: 0, z: 0 }, true)
  }
  for (let i = 0; i < 3; i++) {
    aim(0.06, -0.058 + i * 0.041, 1.6)
    advance(m, 30)
    assert.equal(m.frame().recent, 'Drop ' + (i + 1))
    assert.deepEqual(
      m.frame().dropped,
      [0, 1, 2].map((j) => j <= i),
    )
  }
  for (let i = 0; i < 250; i++) {
    aim(0.155, -0.056, 0)
    m.step()
  }
  assert.ok(m.frame().dropped.every(Boolean))
  aim(0, 0.05, 0)
  advance(m, 2)
  assert.ok(m.frame().dropped.every((d) => !d))
})

test('a strong shot climbs, rounds the bend and enters the left inlane', (t) => {
  const m = machine(t)
  m.place(-0.06, 0.12, 0, -2.3)
  let peak = 0,
    turn = false,
    inlane = false
  for (let i = 0; i < 300; i++) {
    m.step()
    const { x, y, z } = m.ball.translation()
    peak = Math.max(peak, y)
    if (z < -0.29 && x < -0.115 && y > 0.05) turn = true
    if (turn && z > 0.18 && z < 0.25 && x < -0.17 && x > -0.205) inlane = true
  }
  assert.ok(peak > 0.06 && turn && inlane)
  assert.equal(m.frame().loops, 1)
})

test('an underpowered ramp shot reverses out of the mouth', (t) => {
  const m = machine(t)
  m.place(-0.06, 0.12, 0, -0.9)
  advance(m, 110)
  assert.ok(m.ball.translation().y > radius + 0.004)
  advance(m, 130)
  assert.ok(m.ball.linvel().z > 0.45 && m.ball.translation().z > 0.1)
  assert.equal(m.frame().loops, 0)
})

test('paired inlanes feed the bats, both outlanes drain', (t) => {
  const m = machine(t)
  for (const x of [-0.19, 0.143]) {
    m.place(x, 0.16, 0, 0.7)
    advance(m, 110)
    assert.ok(Math.abs(m.ball.translation().x) < 0.11 && m.ball.translation().z > 0.31)
    assert.ok(m.ball.linvel().x * x < 0)
  }
  for (const x of [-0.236, 0.192]) {
    m.place(x, 0.19, 0, 0.5)
    advance(m, 160)
    assert.ok(m.returning)
  }
})

test('placement avoids the devices, including the space below the ramp', (t) => {
  const m = machine(t)
  for (const [x, z] of [
    [-0.06, -0.22],
    [0.046, -0.171],
    [-0.145, 0.2],
    [0.155, -0.056],
  ])
    assert.ok(!m.canPlace(x, z))
  assert.ok(m.canPlace(-0.02, 0.12))
})

test('flipper shots keep the ball on the playfield', (t) => {
  const m = machine(t)
  for (let k = 0; k < 400; k++) {
    const i = k % 2
    const x = pivots[i] + (i ? -1 : 1) * (0.02 + (0.075 * ((k * 37) % 100)) / 100)
    m.place(x, 0.29, 0, 0.3 + ((k * 13) % 10) / 10)
    m.held.fill(false)
    for (let tick = 0; tick < 200; tick++) {
      if (m.ball.translation().z > 0.3) m.held[i] = true
      m.step()
      const p = m.ball.translation()
      if (underTrack(p.x, p.z)) continue
      assert.ok(p.y < radius + 0.004, `shot ${k} left the deck at y=${p.y.toFixed(4)}`)
    }
  }
})

test('placement accepts all four lanes and rejects the shooter, apron, arch and bats', (t) => {
  const m = machine(t)
  for (const x of [-0.237, -0.19, 0.146, 0.196]) assert.ok(m.canPlace(x, 0.26), String(x))
  for (const [x, z] of [
    [shooterX, 0],
    [-0.25, -0.5],
    [0, 0.55],
    [-0.17, 0.36],
    [0.14, 0.4],
    [-0.08, 0.37],
  ]) {
    assert.ok(!m.canPlace(x, z), String([x, z]))
  }
  m.held[1] = true
  advance(m, 20)
  assert.ok(!m.canPlace(0.04, 0.318))
})

test('a slow feed rolls past either resting pivot without a flip', (t) => {
  const m = machine(t)
  for (const x of pivots) {
    m.place(x, 0.309)
    advance(m, 240)
    assert.ok(m.ball.translation().z > 0.35)
  }
})

test('a held flipper can still cradle and release an inlane feed', (t) => {
  const m = machine(t)
  for (const [i, x] of [-0.19, 0.143].entries()) {
    m.held[i] = true
    m.place(x, 0.22, 0, 0.25)
    advance(m, 560)
    assert.ok(Math.abs(m.ball.translation().x - pivots[i]) < 0.01)
    assert.ok(m.frame().speed < 0.01)
    m.release()
    advance(m, 240)
    assert.ok(m.ball.translation().z > 0.35)
  }
})

test('slow balls roll off both lane dividers', (t) => {
  const m = machine(t)
  for (const x of [-0.215, -0.213, 0.1727, 0.175]) {
    m.place(x, 0.155)
    advance(m, 360)
    assert.ok(m.ball.translation().z > 0.25, String(x))
  }
})
