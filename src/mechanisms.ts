import R from '@dimforge/rapier3d-compat'
import {
  gate,
  wallPose,
  pops,
  popRadius,
  targets,
  targetName,
  targetWidth,
  targetHeight,
  targetDepth,
  radius,
  slings,
  type Wall,
} from './table.ts'
import { ramp, entry, exit, startZ, endZ, bendZ } from './ramp.ts'

const bar = wallPose(gate)
const up = { x: 0, y: 0, z: 0, w: 1 }
const yaw = (a: number) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) })
type Switch = { name: string; fire: (ball: R.RigidBody, before: R.Vector) => boolean | void }
export class Mechanisms {
  private events = new R.EventQueue(true)
  private switches = new Map<number, Switch>()
  private gateCollider: R.Collider
  private bank: R.Collider[] = []
  private resetBank = 0
  private stage = 0
  private tick = 0
  private last = new Map<string, number>()
  event = ''
  recent = '—'
  loops = 0

  constructor(world: R.World, wallMap: Map<Wall, R.Collider>) {
    this.gateCollider = world.createCollider(
      R.ColliderDesc.cuboid(bar.length / 2, 0.018, gate.thickness / 2)
        .setTranslation(bar.x, 0.018, bar.z)
        .setRotation(yaw(bar.angle))
        .setRestitution(0.28),
    )
    // Smooth the deck seams only. The side walls and cover need double-sided
    // contacts for both shots on the track and shots approaching from outside.
    for (const [i, s] of ramp.entries()) {
      world.createCollider(
        R.ColliderDesc.trimesh(
          s.vertices,
          s.indices,
          i === 0 ? R.TriMeshFlags.FIX_INTERNAL_EDGES : undefined,
        )
          .setFriction(i ? 0.01 : 0.24)
          .setRestitution(0.08),
      )
    }
    const pair = (collider: R.Collider, name: string, fire: Switch['fire']) => {
      this.switches.set(collider.handle, { name, fire })
    }
    pops.forEach(([x, z], i) => {
      const c = world.createCollider(
        R.ColliderDesc.cylinder(0.018, popRadius).setTranslation(x, 0.018, z).setRestitution(0.46),
      )
      pair(c, 'Pop ' + (i + 1), (ball) => {
        const p = ball.translation()
        this.kick(ball, p.x - x, p.z - z, 1.32)
      })
    })
    slings.forEach(({ face }, i) => {
      const nx = face.b[1] - face.a[1],
        nz = face.a[0] - face.b[0]
      const side = i ? -1 : 1
      pair(wallMap.get(face)!, i ? 'Right sling' : 'Left sling', (ball, before) => {
        // The returns share the top post. Only the front of the rubber fires.
        if (
          side * (nx * (before.x - face.a[0]) + nz * (before.z - face.a[1])) <
          0.005 * Math.hypot(nx, nz)
        )
          return false
        this.kick(ball, side * nx, side * nz, 1.16)
      })
    })
    targets.forEach(({ x, z, angle, drop }, i) => {
      const c = world.createCollider(
        R.ColliderDesc.cuboid(targetWidth / 2, targetHeight / 2, targetDepth / 2)
          .setTranslation(x, targetHeight / 2, z)
          .setRotation(yaw(angle))
          .setRestitution(0.54),
      )
      if (drop) this.bank.push(c)
      pair(c, targetName(i), () => {
        if (drop) {
          c.setEnabled(false)
          if (this.bank.every((t) => !t.isEnabled())) this.resetBank = this.tick + 240
        }
      })
    })
  }

  // Coil impulse is applied along the face normal, leaving tangential speed and spin intact.
  private kick(ball: R.RigidBody, x: number, z: number, speed: number) {
    const scale = (speed * ball.mass()) / Math.max(0.001, Math.hypot(x, z))
    ball.applyImpulse({ x: x * scale, y: 0, z: z * scale }, true)
  }

  reset() {
    this.gateCollider.setEnabled(true)
    this.bank.forEach((c) => c.setEnabled(true))
    this.resetBank = this.stage = 0
    this.last.clear()
    this.recent = '—'
  }

  step(world: R.World, ball: R.RigidBody) {
    this.tick++
    this.event = ''
    const p = ball.translation()
    const gateDistance = (p.x - bar.x) * Math.sin(bar.angle) + (p.z - bar.z) * Math.cos(bar.angle)
    // Lift for an approach from inside the lane, then latch only after full clearance.
    if (p.x > 0.216 && p.z > -0.273 && p.z < -0.216 && ball.linvel().z < 0)
      this.gateCollider.setEnabled(false)
    else if (gateDistance < -radius - 0.004 || p.z > -0.21 || p.x < 0.195)
      this.gateCollider.setEnabled(true)
    if (
      this.resetBank &&
      this.tick >= this.resetBank &&
      this.bank.every((c) => !c.intersectsShape(new R.Ball(radius + 0.002), p, up))
    ) {
      this.bank.forEach((c) => c.setEnabled(true))
      this.resetBank = 0
    }
    world.step(this.events)
    this.events.drainCollisionEvents((a, b, started) => {
      if (!started || !ball.isEnabled()) return
      const sw = this.switches.get(a) ?? this.switches.get(b)
      if (!sw || this.tick - (this.last.get(sw.name) ?? -100) < 30) return
      if (sw.fire(ball, p) === false) return

      this.record(sw.name)
    })
    if (!ball.isEnabled()) return
    const q = ball.translation()
    if (p.z >= startZ && q.z < startZ && Math.abs(q.x - entry) < 0.035) this.stage = 1
    if (this.stage === 1 && q.z < bendZ && q.y > 0.05) this.stage = 2
    if (this.stage === 2 && p.z < endZ && q.z >= endZ && Math.abs(q.x - exit) < 0.024) {
      this.loops++
      this.record('Ramp return')
      this.stage = 0
    }
    if (q.z > startZ && Math.abs(q.x - entry) < 0.04) this.stage = 0
  }

  private record(name: string) {
    this.last.set(name, this.tick)
    this.recent = this.event = name
  }

  frame() {
    return {
      gateOpen: !this.gateCollider.isEnabled(),
      dropped: this.bank.map((c) => !c.isEnabled()),
      lit: [...this.last].filter(([, tick]) => this.tick - tick < 45).map(([name]) => name),
      recent: this.recent,
      loops: this.loops,
    }
  }
  free() {
    this.events.free()
  }
}
