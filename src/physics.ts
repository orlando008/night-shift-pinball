import { nearBase } from './crossover.ts'
import { nearSideRamp } from './side-ramps.ts'
import { underTrack, nearRamp, wireOffset } from './ramp.ts'
import { tiles, insideWell } from './devices.ts'
import { Mechanisms } from './mechanisms.ts'
import R from '@dimforge/rapier3d-compat'
import {
  placementBounds,
  returnGuides,
  hasRoutedRamps,
  routesFor,
  type RampRoute,
  tunnel,
  dividerTipsFor,
  tipRadius,
  railHeight,
  wallsFor,
  type Layout,
  slings,
  type Wall,
  wallPose,
  paddle,
  pivots,
  pivotZ,
  down,
  radius,
  glass,
  shooterX,
  heightOf,
  restZ,
  stroke,
} from './table.ts'

export const dt = 1 / 240
export const defaults = { slope: 6.5, gravity: 9.81, friction: 0.24, bounce: 0.65, power: 1 }
const freeDamping = { linear: 0.055, angular: 0.075 }
const zero = { x: 0, y: 0, z: 0 }
const yaw = (a: number) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) })
export type Frame = ReturnType<Machine['frame']>

export class Machine {
  world = new R.World(zero)
  private collisionEvents = new R.EventQueue(true)
  settings = { ...defaults }
  ball: R.RigidBody
  mechanisms: Mechanisms
  floors: R.Collider[]
  layout: Layout
  private angularSpeed = [0, 0]
  rubbers: R.Collider[] = []
  held = [false, false]
  pulling = false
  angles = [down, down]
  bats: R.RigidBody[] = []
  piston: R.RigidBody
  compression = 0
  springSpeed = 0
  returning = 0
  drains = 0
  private magnetUntil = 0
  private magnetRoute?: RampRoute
  ticks = 0
  impact = 0
  private previousSpeed = zero

  constructor(layout: Layout = 'workshop') {
    this.layout = layout
    const w = this.world
    w.timestep = dt
    w.lengthUnit = 0.05
    w.maxCcdSubsteps = 5
    w.numSolverIterations = 8
    this.floors = tiles(layout === 'devices').map(([x, z, u, v]) =>
      w.createCollider(
        R.ColliderDesc.cuboid((u - x) / 2, 0.01, (v - z) / 2).setTranslation(
          (u + x) / 2,
          -0.01,
          (v + z) / 2,
        ),
      ),
    )
    w.createCollider(R.ColliderDesc.cuboid(0.28, 0.005, 0.55).setTranslation(0, glass + 0.005, 0))
    // Register the nearer bridge before the cabinet. This order keeps the
    // shared solver's left-route delivery within its existing timing limits.
    if (hasRoutedRamps(layout)) {
      for (const [i, { vertices, indices }] of routesFor(layout)[1].surfaces.entries()) {
        w.createCollider(
          R.ColliderDesc.trimesh(
            vertices,
            indices,
            i === 0 ? R.TriMeshFlags.FIX_INTERNAL_EDGES : undefined,
          )
            .setFriction(i === 0 ? 0.24 : 0.01)
            .setRestitution(0.08),
        )
      }
    }
    if (layout === 'table') {
      const length = tunnel.start - tunnel.roofEnd
      w.createCollider(
        R.ColliderDesc.cuboid(tunnel.half, 0.001, length / 2)
          .setTranslation(tunnel.x, tunnel.height, (tunnel.start + tunnel.roofEnd) / 2)
          .setRestitution(0.08),
      )
    }
    const wallMap = new Map<Wall, R.Collider>()
    for (const wall of wallsFor(layout)) {
      const p = wallPose(wall)
      const c = w.createCollider(
        R.ColliderDesc.cuboid(p.length / 2 + 0.0001, heightOf(wall) / 2, wall.thickness / 2)
          .setTranslation(p.x, heightOf(wall) / 2, p.z)
          .setRotation(yaw(p.angle))
          .setFriction(0.08)
          .setRestitution(0.34),
      )
      wallMap.set(wall, c)
      // A damped guide absorbs the faster downhill feed before the bat.
      // A live rubber here bounces the ball across to the opposite flipper.
      if (hasRoutedRamps(layout) && returnGuides.includes(wall)) c.setRestitution(0.25)
      else if (wall.rubber) this.rubbers.push(c)
    }
    for (const [x, z] of dividerTipsFor(layout)) {
      w.createCollider(
        R.ColliderDesc.cylinder(railHeight / 2, tipRadius)
          .setTranslation(x, railHeight / 2, z)
          .setFriction(0.08)
          .setRestitution(0.34),
      )
    }
    this.mechanisms = new Mechanisms(w, wallMap, layout, this.rubbers)
    pivots.forEach((x, i) => {
      const side = i === 0 ? 1 : -1
      const body = w.createRigidBody(
        R.RigidBodyDesc.kinematicPositionBased()
          .setTranslation(x, 0.013, pivotZ)
          .setRotation(yaw(-side * down)),
      )
      const vertices = paddle(side).flatMap(([u, v]) => [u, -0.012, v, u, 0.012, v])
      const shape = R.ColliderDesc.convexHull(new Float32Array(vertices))!
      w.createCollider(shape.setFriction(0.52).setRestitution(0.42), body)
      this.bats.push(body)
    })
    this.piston = w.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(shooterX, 0.014, restZ),
    )
    w.createCollider(R.ColliderDesc.cuboid(0.017, 0.013, 0.006).setRestitution(0.52), this.piston)
    this.ball = w.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setCcdEnabled(true)
        .setLinearDamping(freeDamping.linear)
        .setAngularDamping(freeDamping.angular)
        .setCanSleep(false),
    )
    w.createCollider(
      R.ColliderDesc.ball(radius)
        .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS)
        .setCollisionGroups(0x0004ffff)
        .setMass(0.08)
        .setFriction(0.32)
        .setRestitution(0.08)
        .setRestitutionCombineRule(R.CoefficientCombineRule.Max),
      this.ball,
    )
    this.tune()
    this.serve()
  }

  tune() {
    const { slope, gravity, friction, bounce } = this.settings
    const a = (slope * Math.PI) / 180
    this.world.gravity = { x: 0, y: -gravity * Math.cos(a), z: gravity * Math.sin(a) }
    for (const floor of this.floors) {
      floor.setFriction(friction)
      floor.setFrictionCombineRule(R.CoefficientCombineRule.Min)
    }
    for (const c of this.rubbers) c.setRestitution(bounce)
  }

  release() {
    this.held.fill(false)
    this.pulling = false
  }

  serve() {
    this.release()
    this.compression = this.springSpeed = 0
    this.piston.setTranslation({ x: shooterX, y: 0.014, z: restZ }, true)
    this.place(shooterX, restZ - 0.006 - radius - 0.0003)
  }

  free() {
    this.collisionEvents.free()
    this.world.free()
  }

  canPlace(x: number, z: number) {
    // A ray can land outside the rails or on a decorative plate with no collider.
    if (
      Math.hypot(x, Math.min(0, z - placementBounds.archZ)) > placementBounds.radius ||
      x > placementBounds.right ||
      z > placementBounds.bottom - radius
    )
      return false
    for (const { a, b } of returnGuides) {
      const across = (x - a[0]) / (b[0] - a[0])
      if (across >= 0 && across <= 1 && z > a[1] + across * (b[1] - a[1])) return false
    }
    const shape = new R.Ball(radius)
    const point = { x, y: radius + 0.0001, z }
    let clear = true
    this.world.forEachCollider((c) => {
      if (c.handle !== this.ball.collider(0).handle && c.intersectsShape(shape, point, yaw(0)))
        clear = false
    })
    // Also reject the space underneath raised sections and inside hollow plastics.
    if (
      this.layout === 'devices'
        ? insideWell(x, z, radius)
        : hasRoutedRamps(this.layout)
          ? (this.layout === 'table' ? nearSideRamp : nearBase)(x, z)
          : underTrack(x - (this.layout === 'returns' ? wireOffset : 0), z)
    )
      return false
    if (this.mechanisms.blocked(point)) return false
    for (const { face, back } of slings) {
      if (
        x >= Math.min(back[0], face.b[0]) &&
        x <= Math.max(back[0], face.b[0]) &&
        z >= face.a[1] + ((x - face.a[0]) * (face.b[1] - face.a[1])) / (face.b[0] - face.a[0]) &&
        z <= back[1]
      )
        return false
    }
    return clear
  }

  place(x: number, z: number, vx = 0, vz = 0) {
    this.mechanisms.reset((this.settings.slope * Math.PI) / 180)
    this.magnetUntil = 0
    this.magnetRoute = undefined
    // Clear both values before Rapier takes the first step of the next shot.
    this.setDamping()
    this.returning = 0
    this.ball.setEnabled(true)
    this.ball.setTranslation({ x, y: radius + 0.0001, z }, true)
    this.ball.setRotation(yaw(0), true)
    this.previousSpeed = { x: vx, y: 0, z: vz }
    this.ball.setLinvel(this.previousSpeed, true)
    this.ball.setAngvel(zero, true)
  }

  step() {
    this.ticks++
    this.impact = 0
    if (this.returning && --this.returning === 0) this.serve()
    this.bats.forEach((body, i) => {
      // Coil acceleration against a preloaded return spring, viscous drag and end stops.
      const spring = 100 + 270 * (down - this.angles[i])
      const drive = this.held[i] ? 2450 * this.settings.power : 0
      this.angularSpeed[i] +=
        (spring - drive - (this.held[i] ? 78 : 18) * this.angularSpeed[i]) * dt
      this.angles[i] += this.angularSpeed[i] * dt
      if (this.angles[i] <= -0.51 || this.angles[i] >= down) {
        this.angles[i] = Math.max(-0.51, Math.min(down, this.angles[i]))
        this.angularSpeed[i] = 0
      }
      body.setNextKinematicRotation(yaw((i === 0 ? -1 : 1) * this.angles[i]))
    })
    // Integrate the spring until it reaches the stop. Only contact launches the ball.
    if (this.pulling && !this.returning && !this.springSpeed) {
      this.compression = Math.min(stroke, this.compression + dt * 0.084)
    } else if (this.compression > 0) {
      this.springSpeed += this.compression * 3700 * dt
      this.compression = Math.max(0, this.compression - this.springSpeed * dt)
      if (!this.compression) this.springSpeed = 0
    }
    this.piston.setNextKinematicTranslation({ x: shooterX, y: 0.014, z: restZ + this.compression })
    const events = this.mechanisms.step(this.ball, dt, () => {
      this.world.step(this.collisionEvents)
      return this.collisionEvents
    })
    if (this.returning) return events
    const p = this.ball.translation()
    if (hasRoutedRamps(this.layout)) this.updateBrake(p, events)
    const v = this.ball.linvel()
    this.settle(p, v)
    this.impact = Math.hypot(v.x - this.previousSpeed.x, v.z - this.previousSpeed.z)
    this.previousSpeed = v
    if (p.z > 0.505 || p.y < -0.05 || Math.abs(p.x) > 0.29 || p.z < -0.56) {
      this.drains++
      this.returning = 180
      this.ball.setEnabled(false)
    }
    return events
  }

  // Slow a ramp return evenly, without changing its direction, so it reaches the
  // left bat at about the speed of an inlane feed.
  private updateBrake(b: R.Vector, events: string[]) {
    let damping: number | undefined
    for (const route of routesFor(this.layout)) {
      const { brake, feed, end } = route
      if (events.includes(route.returned)) {
        this.magnetUntil = this.ticks + brake.pulse
        this.magnetRoute = route
      }
      if (Math.abs(b.x - feed) >= brake.lane) continue
      if (b.z > brake.top && b.z < end && b.y > radius + 0.001) damping = brake.descent
      else if (b.z >= end && this.magnetRoute === route && this.ticks < this.magnetUntil)
        damping = brake.magnet
    }
    this.setDamping(damping)
  }

  private setDamping(damping?: number) {
    this.ball.setLinearDamping(damping ?? freeDamping.linear)
    this.ball.setAngularDamping(damping ?? freeDamping.angular)
  }

  // Correct short vertical kicks from floor penetration after a flipper or rubber hit.
  // Keep the full 3D response on the ramp and leave out-of-bounds recovery intact.
  private settle(p: R.Vector, v: R.Vector) {
    if (p.y < 0 || p.y > radius + 0.012) return
    if (Math.abs(p.y - radius) < 0.0002 && Math.abs(v.y) < 0.001) return
    if (
      this.layout === 'devices'
        ? insideWell(p.x, p.z, radius)
        : hasRoutedRamps(this.layout)
          ? (this.layout === 'table' ? nearSideRamp : nearBase)(p.x, p.z, radius)
          : nearRamp(this.layout, p.x, p.z, radius)
    )
      return
    this.ball.setTranslation({ x: p.x, y: radius, z: p.z }, true)
    this.ball.setLinvel({ x: v.x, y: 0, z: v.z }, true)
  }

  frame() {
    const v = this.ball.linvel(),
      spin = this.ball.angvel()
    return {
      ...this.mechanisms.frame(),
      tick: this.ticks,
      magnetActive: this.ticks < this.magnetUntil,
      magnetFeed: this.magnetRoute?.feed,
      position: this.ball.translation(),
      rotation: this.ball.rotation(),
      speed: Math.hypot(v.x, v.y, v.z),
      rpm: (Math.hypot(spin.x, spin.y, spin.z) * 30) / Math.PI,
      angles: [...this.angles],
      compression: this.compression,
      returning: this.returning,
      drains: this.drains,
    }
  }
}
