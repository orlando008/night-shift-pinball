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
  m.place(tunnel.x + 0.008, 0.12, -0.16, -1.9)
  const events = []
  for (let i = 0; i < 130; i++) {
    events.push(...m.step())
    const { x, y, z } = m.ball.translation()
    if (Math.abs(x - tunnel.x) < tunnel.half && z < tunnel.start && z > tunnel.end)
      assert.ok(Math.abs(y - radius) < 0.002)
  }
  assert.deepEqual(events.slice(0, 2), ['Tunnel entry', 'Tunnel clear'])
  assert.ok(events.some((event) => /^(Pop|Drop) /.test(event)))
  assert.equal(m.mechanisms.loops, 0)
})

const feed = ['left', 'rightFeed']

function startFromInlane(side, delay) {
  const m = new Machine('table')
  const [, x, z, vx, vz] = labFor('crossover').shots.find((shot) => shot.id === feed[side]).preset
  m.place(x, z, vx, vz)
  for (let i = 0; i < delay; i++) m.step()
  return m
}

for (const side of [0, 1]) {
  const hand = side === 0 ? 'left' : 'right'
  test('the open tunnel has a continuous direct-shot window from the ' + hand + ' flipper', () => {
    for (let delay = 136; delay <= 151; delay++) {
      const m = startFromInlane(side, delay)
      try {
        const events = []
        for (let i = 0; i < 240 && !m.returning; i++) {
          m.held[side] = i < 36
          events.push(...m.step())
          if (events.includes('Tunnel clear')) break
        }
        assert.deepEqual(events, ['Tunnel entry', 'Tunnel clear'], 'press at tick ' + delay)
      } finally {
        m.free()
      }
    }
  })
}

for (const [side, delay, ramp, crest, returned, feedX] of [
  [0, 157, 'right', 'Right ramp crest', 'Right ramp return', 0.15],
  [1, 159, 'left', 'Left ramp crest', 'Ramp return', -0.188],
]) {
  test('the compact ' + ramp + ' ramp returns a direct shot to its inlane', (t) => {
    const m = startFromInlane(side, delay)
    t.after(() => m.free())
    const events = []
    let exit = 0
    let flipper = 0
    for (let i = 0; i < 850 && !m.returning; i++) {
      m.held[side] = i < 36
      const hits = m.step()
      events.push(...hits)
      const { x, y, z } = m.ball.translation()
      if (hits.includes(returned)) {
        assert.ok(Math.abs(x - feedX) <= 0.024)
        assert.ok(Math.abs(y - radius) < 0.002)
        exit = m.ticks
      }
      if (exit && z > 0.31 && Math.abs(x - (ramp === 'right' ? 0.075 : -0.11)) < 0.024) {
        flipper = m.ticks
        break
      }
    }
    assert.deepEqual(events, [crest, returned])
    assert.ok(exit > 0 && flipper - exit >= 150)
    assert.equal(m.drains, 0)
  })
}
