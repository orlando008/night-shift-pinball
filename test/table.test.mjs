import assert from 'node:assert/strict'
import test from 'node:test'
import R from '@dimforge/rapier3d-compat'
import { TableGame } from '../src/game.ts'
import { Machine } from '../src/physics.ts'
import { labFor, radius, tunnel } from '../src/table.ts'

await R.init()

test('the game serves three launches, stops after the third drain, and restarts', (t) => {
  const game = new TableGame()
  const m = game.machine
  t.after(() => m.free())
  for (const [ball, charge] of [
    [1, 110],
    [2, 170],
    [3, 245],
  ]) {
    assert.equal(game.ballNumber, ball)
    assert.equal(game.state, 'Ready to launch')
    m.pulling = true
    for (let i = 0; i < charge; i++) game.step()
    m.pulling = false
    let gate = false
    let playable = false
    for (let i = 0; i < 3700 && m.drains < ball; i++) {
      const events = game.step()
      gate ||= events.includes('Gate')
      if (gate && game.state === 'In play') playable = true
    }
    assert.ok(gate && playable, 'the launch must reach the playfield')
    assert.equal(m.drains, ball)
    if (ball < 3) {
      assert.equal(game.state, 'Ball drained')
      for (let i = 0; i < 180; i++) game.step()
    }
  }
  assert.equal(game.state, 'Game over')
  const tick = m.ticks
  for (let i = 0; i < 240; i++) game.step()
  assert.equal(m.ticks, tick)
  assert.equal(m.ball.isEnabled(), false)
  game.restart()
  assert.equal(game.state, 'Ready to launch')
  assert.equal(game.ballNumber, 1)
  assert.equal(m.drains, 0)
  assert.equal(m.ball.isEnabled(), true)
})

test('the center tunnel clears at deck height and opens onto live upper hardware', (t) => {
  const m = new Machine('table')
  t.after(() => m.free())
  m.place(tunnel.x, 0.12, 0, -1.8)
  const events = []
  for (let i = 0; i < 130; i++) {
    events.push(...m.step())
    const { x, y, z } = m.ball.translation()
    if (Math.abs(x - tunnel.x) < tunnel.half && z < tunnel.start && z > tunnel.end)
      assert.ok(Math.abs(y - radius) < 0.002)
  }
  assert.deepEqual(events.slice(0, 2), ['Tunnel entry', 'Tunnel clear'])
  assert.ok(events.some((event) => event.startsWith('Pop ')))
  assert.equal(m.mechanisms.loops, 0)
})

for (const [id, returnEvent, side, delay] of [
  ['clean', 'Ramp return', 0, 603],
  ['rightClean', 'Right ramp return', 1, 456],
]) {
  test(`the whole table keeps a deliberate follow-up on the ${side ? 'right' : 'left'} return`, (t) => {
    const m = new Machine('table')
    t.after(() => m.free())
    const [, x, z, vx, vz] = labFor('crossover').shots.find((s) => s.id === id).preset
    m.place(x, z, vx, vz)
    let exit = 0
    for (let i = 0; i < delay; i++) if (m.step().includes(returnEvent)) exit = m.ticks
    assert.ok(exit && delay - exit >= 180)
    for (let i = 0; i < 680 && m.mechanisms.loops < 2 && !m.returning; i++) {
      m.held[side] = i < 36
      m.step()
    }
    assert.equal(m.mechanisms.loops, 2)
    assert.equal(m.drains, 0)
  })
}
