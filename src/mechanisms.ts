import { lowerLimit, crossesSpan } from './crossover.ts'
import R from '@dimforge/rapier3d-compat'
import {
  type Layout,
  tracks,
  popsFor,
  popRadiusFor,
  targetsFor,
  hasRoutedRamps,
  routesFor,
  type RampRoute,
  tunnel,
  targetName,
  targetWidth,
  targetHeight,
  targetDepth,
  radius,
  slings,
  type Wall,
} from './table.ts'
import {
  wireOffset,
  wireSegments,
  wireRadius,
  fences,
  fenceLength,
  fenceZ,
  entry,
  exit,
  startZ,
  endZ,
  bendZ,
} from './ramp.ts'

import { Rotor, Scoop, posts, bearings, postRadius } from './devices.ts'

const yaw = (a: number) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) })
type Switch = {
  name: string
  fire: (ball: R.RigidBody, before: R.Vector, incoming: R.Vector) => boolean | void
}
export class Mechanisms {
  private switches = new Map<number, Switch>()
  private gate: Rotor
  private spinner?: Rotor
  private scoop?: Scoop
  private layout: Layout
  private turns = 0
  private dropping: boolean[] = []
  private travel: number[] = []
  private bank: R.Collider[] = []
  private resetBank = 0
  private stage = 0
  private tunnelEntered = false
  private readonly targets: ReturnType<typeof targetsFor>
  private route?: RampRoute
  private readonly rampRoutes: ReturnType<typeof routesFor>
  private tick = 0
  private last = new Map<string, number>()
  recent = '—'
  loops = 0

  constructor(
    world: R.World,
    wallMap: Map<Wall, R.Collider>,
    layout: Layout,
    rubbers: R.Collider[],
  ) {
    this.layout = layout
    this.targets = targetsFor(layout)
    this.rampRoutes = routesFor(layout)
    this.gate = new Rotor(world, true)
    if (layout === 'returns') {
      for (const { x, y, z, angle, length } of wireSegments()) {
        world.createCollider(
          R.ColliderDesc.capsule(length / 2, wireRadius)
            .setTranslation(x, y, z)
            .setRotation({ x: Math.sin(angle / 2), y: 0, z: 0, w: Math.cos(angle / 2) })
            .setFriction(0.06)
            .setRestitution(0.08),
        )
      }
      for (const x of fences)
        world.createCollider(
          R.ColliderDesc.cuboid(0.002, 0.012, fenceLength / 2).setTranslation(x, 0.012, fenceZ),
        )
    }
    // Smooth the deck seams only. The side walls and cover need double-sided
    // contacts for both shots on the track and shots approaching from outside.
    const surfaces = tracks[layout]
    for (const [i, s] of surfaces.entries()) {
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
    pair(this.gate.collider, 'Gate', () => {})
    if (layout === 'devices') {
      this.spinner = new Rotor(world, false)
      this.scoop = new Scoop(world)
      pair(this.spinner.collider, 'Spinner', () => {})
      for (const [x, z] of bearings)
        world.createCollider(R.ColliderDesc.cylinder(0.02, 0.004).setTranslation(x, 0.02, z))
      posts.forEach(([x, z], i) => {
        const post = world.createCollider(
          R.ColliderDesc.cylinder(0.017, postRadius).setTranslation(x, 0.017, z).setFriction(0.42),
        )
        rubbers.push(post)
        pair(post, 'Post ' + (i + 1), () => {})
      })
    }
    popsFor(layout).forEach(([x, z], i) => {
      const c = world.createCollider(
        R.ColliderDesc.cylinder(0.018, popRadiusFor(layout))
          .setTranslation(x, 0.018, z)
          .setRestitution(0.46),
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
    this.targets.forEach(({ x, z, angle, drop }, i) => {
      const pose = R.RigidBodyDesc.kinematicPositionBased()
        .setTranslation(x, targetHeight / 2, z)
        .setRotation(yaw(angle))
      const shape = R.ColliderDesc.cuboid(
        targetWidth / 2,
        targetHeight / 2,
        targetDepth / 2,
      ).setRestitution(0.54)
      const c = drop
        ? world.createCollider(shape, world.createRigidBody(pose))
        : world.createCollider(shape.setTranslation(x, targetHeight / 2, z).setRotation(yaw(angle)))
      if (drop) {
        this.bank.push(c)
        this.dropping.push(false)
        this.travel.push(0)
      }
      pair(c, targetName(i, this.targets), (_ball, _before, incoming) => {
        if (drop) {
          // A resting ball touching the plate should not count as a strike.
          const normalSpeed = Math.abs(incoming.x * Math.sin(angle) + incoming.z * Math.cos(angle))
          if (normalSpeed < 0.12 || this.dropping[i] || this.travel[i] > 0) return false
          this.dropping[i] = true
          if (this.dropping.every(Boolean)) this.resetBank = this.tick + 240
        }
      })
    })
  }

  // Coil impulse is applied along the face normal, leaving tangential speed and spin intact.
  private kick(ball: R.RigidBody, x: number, z: number, speed: number) {
    const scale = (speed * ball.mass()) / Math.max(0.001, Math.hypot(x, z))
    ball.applyImpulse({ x: x * scale, y: 0, z: z * scale }, true)
  }

  reset(tilt: number) {
    this.gate.reset()
    this.gate.body.setBodyType(R.RigidBodyType.Fixed, true)
    this.spinner?.reset(tilt)
    this.scoop?.reset()
    this.turns = 0
    this.dropping.fill(false)
    this.travel.fill(0)
    this.bank.forEach((c, i) =>
      c
        .parent()!
        .setTranslation({ x: this.targets[i].x, y: targetHeight / 2, z: this.targets[i].z }, true),
    )
    this.resetBank = this.stage = 0
    this.route = undefined
    this.tunnelEntered = false
    this.last.clear()
    this.recent = '—'
  }

  step(ball: R.RigidBody, dt: number, simulate: () => R.EventQueue): string[] {
    this.tick++
    const events: string[] = []
    const p = ball.translation()
    const incoming = ball.linvel()
    this.gate.latch(ball)
    const event = this.scoop?.step(ball, dt)
    if (event) this.record(event, events)
    // Check the entire swept volume before raising the bank, including a moving ball.
    const safe = !this.blocked(p)
    if (this.resetBank && this.tick >= this.resetBank && safe) {
      this.dropping.fill(false)
      this.resetBank = 0
    }
    this.bank.forEach((c, i) => {
      const old = this.travel[i]
      const next = this.dropping[i]
        ? Math.min(1, old + 1 / 14)
        : safe
          ? Math.max(0, old - 1 / 22)
          : old
      this.travel[i] = next
      c.parent()!.setNextKinematicTranslation({
        x: this.targets[i].x,
        y: targetHeight / 2 - next * (targetHeight + 0.003),
        z: this.targets[i].z,
      })
    })
    simulate().drainCollisionEvents((a, b, started) => {
      if (!started || !ball.isEnabled()) return
      const sw = this.switches.get(a) ?? this.switches.get(b)
      if (!sw || this.tick - (this.last.get(sw.name) ?? -100) < 30) return
      if (sw.fire(ball, p, incoming) === false) return

      this.record(sw.name, events)
    })
    if (this.spinner) this.turns += (this.spinner.body.angvel().x * dt) / (2 * Math.PI)
    if (!ball.isEnabled() || this.layout === 'devices') return events
    const q = ball.translation()
    if (this.layout === 'table') {
      const inside = Math.abs(q.x - tunnel.x) < tunnel.half && q.y < 0.021
      if (p.z >= tunnel.start && q.z < tunnel.start && inside) {
        this.tunnelEntered = true
        this.record('Tunnel entry', events)
      }
      if (
        this.tunnelEntered &&
        p.z > tunnel.end &&
        q.z <= tunnel.end &&
        Math.abs(q.x - tunnel.x) < tunnel.flare &&
        q.y < 0.021
      ) {
        this.record('Tunnel clear', events)
        this.tunnelEntered = false
      }
      if (q.z >= tunnel.start) this.tunnelEntered = false
    }
    if (hasRoutedRamps(this.layout)) {
      for (const route of this.rampRoutes) {
        if (
          !this.route &&
          p.z >= route.start &&
          q.z < route.start &&
          Math.abs(q.x - route.mouth) < route.mouthHalf
        ) {
          this.route = route
          this.stage = 1
        }
        if ('crestZ' in route) {
          if (
            this.route === route &&
            this.stage === 1 &&
            p.z >= route.crestZ &&
            q.z < route.crestZ &&
            q.y > lowerLimit
          ) {
            this.stage = 2
            this.record(route.over, events)
          }
        } else if (crossesSpan(route.bridge, q.x, q.z) && !crossesSpan(route.bridge, p.x, p.z)) {
          if (this.layout === 'crossover' && !this.route && q.y < lowerLimit)
            this.record(route.under, events)
          else if (this.route === route && this.stage === 1 && q.y >= lowerLimit) {
            this.stage = 2
            this.record(route.over, events)
          }
        }
      }
      const route = this.route
      if (
        route &&
        p.z < route.start &&
        q.z >= route.start &&
        Math.abs(q.x - route.mouth) < route.mouthHalf
      ) {
        this.record(route.rollback, events)
        this.route = undefined
        this.stage = 0
      } else if (
        route &&
        this.stage === 2 &&
        p.z < route.end &&
        q.z >= route.end &&
        Math.abs(q.x - route.feed) < 0.024
      ) {
        this.loops++
        this.record(route.returned, events)
        this.route = undefined
        this.stage = 0
      }
      const pastRamp =
        route &&
        q.z > ('crestZ' in route && this.stage === 2 ? route.end + 0.03 : route.start + 0.05)
      if (pastRamp) {
        this.route = undefined
        this.stage = 0
      }
      return events
    }
    const localX = q.x - (this.layout === 'returns' ? wireOffset : 0)
    if (p.z >= startZ && q.z < startZ && Math.abs(localX - entry) < 0.035) this.stage = 1
    if (this.stage === 1 && q.z < bendZ && q.y > 0.05) this.stage = 2
    if (this.stage === 2 && p.z < endZ && q.z >= endZ && Math.abs(localX - exit) < 0.024) {
      this.loops++
      this.record('Ramp return', events)
      this.stage = 0
    }
    if (q.z > startZ && Math.abs(localX - entry) < 0.04) this.stage = 0
    return events
  }

  blocked(p: R.Vector) {
    return this.bank.some((_, i) => {
      const { x, z, angle } = this.targets[i]
      const dx = p.x - x,
        dz = p.z - z
      return (
        Math.abs(dx * Math.cos(angle) - dz * Math.sin(angle)) < targetWidth / 2 + radius + 0.003 &&
        Math.abs(dx * Math.sin(angle) + dz * Math.cos(angle)) < targetDepth / 2 + radius + 0.003
      )
    })
  }
  private record(name: string, events: string[]) {
    this.last.set(name, this.tick)
    events.push(name)
    this.recent = name
  }

  frame() {
    return {
      gateOpen: this.gate.angle() > 0.2,
      gateAngle: this.gate.angle(),
      spinnerAngle: this.spinner?.angle() ?? 0,
      spinnerSpeed: this.spinner?.body.angvel().x ?? 0,
      turns: this.turns,
      scoop: this.scoop?.phase ?? 'Ready',
      lift: this.scoop?.lift.translation().y ?? 0,
      blade: this.scoop?.blade.translation().z ?? 0,
      dropped: [...this.dropping],
      travel: [...this.travel],
      lit: [...this.last].filter(([, tick]) => this.tick - tick < 45).map(([name]) => name),
      recent: this.recent,
      rightRamp: this.route !== undefined && this.route === this.rampRoutes[1],
      loops: this.loops,
    }
  }
}
