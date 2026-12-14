import R from '@dimforge/rapier3d-compat'
import {
  walls,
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
const zero = { x: 0, y: 0, z: 0 }
const yaw = (a: number) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) })
export type Frame = ReturnType<Machine['frame']>

export class Machine {
  world = new R.World(zero)
  settings = { ...defaults }
  ball: R.RigidBody
  floor: R.Collider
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
  ticks = 0
  impact = 0
  private previousSpeed = zero

  constructor() {
    const w = this.world
    w.timestep = dt
    w.lengthUnit = 0.05
    w.maxCcdSubsteps = 5
    w.numSolverIterations = 8
    this.floor = w.createCollider(R.ColliderDesc.cuboid(0.28, 0.01, 0.55).setTranslation(0, -0.01, 0))
    w.createCollider(R.ColliderDesc.cuboid(0.28, 0.005, 0.55).setTranslation(0, glass + 0.005, 0))
    for (const wall of walls) {
      const p = wallPose(wall)
      const c = w.createCollider(
        R.ColliderDesc.cuboid(p.length / 2 + 0.0001, heightOf(wall) / 2, wall.thickness / 2)
          .setTranslation(p.x, heightOf(wall) / 2, p.z)
          .setRotation(yaw(p.angle))
          .setFriction(0.08)
          .setRestitution(0.34),
      )
      if (wall.rubber) this.rubbers.push(c)
    }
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
        .setLinearDamping(0.055)
        .setAngularDamping(0.075)
        .setCanSleep(false),
    )
    w.createCollider(
      R.ColliderDesc.ball(radius)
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
    this.floor.setFriction(friction)
    this.floor.setFrictionCombineRule(R.CoefficientCombineRule.Min)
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

  place(x: number, z: number, vx = 0, vz = 0) {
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
      const goal = this.held[i] ? -0.51 : down
      const delta = goal - this.angles[i]
      const limit = (this.held[i] ? 23 * this.settings.power : 10) * dt
      this.angles[i] += Math.sign(delta) * Math.min(Math.abs(delta), limit)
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
    this.world.step()
    if (this.returning) return
    const p = this.ball.translation()
    const v = this.ball.linvel()
    this.impact = Math.hypot(v.x - this.previousSpeed.x, v.z - this.previousSpeed.z)
    this.previousSpeed = v
    if (p.z > 0.505 || p.y < -0.05 || Math.abs(p.x) > 0.29 || p.z < -0.56) {
      this.drains++
      this.returning = 180
      this.ball.setEnabled(false)
    }
  }

  frame() {
    const v = this.ball.linvel(),
      spin = this.ball.angvel()
    return {
      tick: this.ticks,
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
