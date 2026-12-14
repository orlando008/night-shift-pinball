import R from '@dimforge/rapier3d-compat'
import { gate, wallPose, shooterWallX, type Point } from './table.ts'

const zero = { x: 0, y: 0, z: 0 }
const axis = { x: 1, y: 0, z: 0 }
export const bar = { ...wallPose(gate), y: 0.04, height: 0.034 }
export const spinner = {
  x: -0.102,
  y: 0.034,
  z: -0.155,
  width: 0.063,
  height: 0.045,
  offset: 0.0025,
  thickness: 0.002,
}
export const posts: Point[] = [
  [-0.187, -0.28],
  [-0.02, -0.312],
  [0.153, -0.055],
  [-0.155, 0.012],
  [0.005, -0.012],
]
export const postRadius = 0.012
export const bearings: Point[] = [-1, 1].map((side) => [spinner.x + side * 0.039, spinner.z])
export const scoop = { x: 0.083, back: -0.236, front: -0.156, half: 0.028, depth: 0.032 }
const { x, back, front, half, depth } = scoop
export const deflector: Point[] = [
  [x - half - 0.008, back - 0.004],
  [x - 0.007, back - 0.036],
  [x + half + 0.008, back - 0.004],
]
export const wellZ = (front + back) / 2
export const wellLength = front - back
export const insideWell = (u: number, z: number, pad = 0) =>
  Math.abs(u - x) < half + pad && z > back - pad && z < front + pad
// Rectangular deck tiles leave a real opening down to the lift.
export type Tile = [number, number, number, number]
export function tiles(hole: boolean): Tile[] {
  return hole
    ? [
        [-0.28, -0.55, 0.28, back],
        [-0.28, front, 0.28, 0.55],
        [-0.28, back, x - half, front],
        [x + half, back, 0.28, front],
      ]
    : [[-0.28, -0.55, 0.28, 0.55]]
}

// Only the ball collides with suspended hardware. The frame carries the axle.
export class Rotor {
  body: R.RigidBody
  collider: R.Collider
  private origin: R.Vector
  private base: R.Rotation
  constructor(world: R.World, isGate: boolean) {
    const { x, y, z } = isGate ? bar : spinner
    const yaw = isGate ? bar.angle : 0
    this.origin = { x, y, z }
    this.base = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }
    const support = world.createRigidBody(
      R.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation(this.base),
    )
    this.body = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(x, y, z)
        .setRotation(this.base)
        .setAngularDamping(isGate ? 9 : 1.45)
        .setCcdEnabled(true)
        .setAdditionalSolverIterations(8),
    )
    this.collider = world.createCollider(
      R.ColliderDesc.cuboid(
        (isGate ? bar.length : spinner.width) / 2,
        (isGate ? bar.height : spinner.height) / 2,
        (isGate ? gate.thickness : spinner.thickness) / 2,
      )
        .setTranslation(0, isGate ? -bar.height / 2 : -spinner.offset, 0)
        .setMass(isGate ? 0.0018 : 0.006)
        .setRestitution(0.16)
        .setFriction(0.08)
        .setCollisionGroups(0x00020004),
      this.body,
    )
    const hinge = world.createImpulseJoint(
      R.JointData.revolute(zero, zero, axis),
      support,
      this.body,
      true,
    ) as R.RevoluteImpulseJoint
    if (isGate) {
      hinge.setLimits(0, 1.55)
      hinge.configureMotorPosition(-0.12, 1100, 17)
    }
  }
  latch(ball: R.RigidBody) {
    // A latched gate must withstand a reverse hit even from a much heavier ball.
    const p = ball.translation()
    const incoming =
      p.x > shooterWallX + 0.004 && p.z > gate.a[1] && p.z < gate.a[1] + 0.08 && ball.linvel().z < 0
    if (incoming && this.body.isFixed()) this.body.setBodyType(R.RigidBodyType.Dynamic, true)
    const clear = p.x < shooterWallX - 0.011 || p.z < gate.b[1] - 0.024 || p.z > gate.a[1] + 0.09
    if (clear && this.body.isDynamic() && Math.abs(this.angle()) < 0.13) {
      this.reset()
      this.body.setBodyType(R.RigidBodyType.Fixed, true)
    }
  }
  reset(tilt = 0) {
    this.body.setTranslation(this.origin, true)
    this.body.setRotation(
      tilt ? { x: -Math.sin(tilt / 2), y: 0, z: 0, w: Math.cos(tilt / 2) } : this.base,
      true,
    )
    this.body.setLinvel(zero, true)
    this.body.setAngvel(zero, true)
  }
  angle() {
    const q = this.body.rotation()
    return (
      2 * Math.atan2(this.base.w * q.x - this.base.y * q.z, this.base.w * q.w + this.base.y * q.y)
    )
  }
}

export const cheeks = [x - half - 0.004, x + half + 0.004]
export const bladeHeight = 0.061
export const restBlade = back - 0.003
export class Scoop {
  lift: R.RigidBody
  blade: R.RigidBody
  phase = 'Ready'
  private elapsed = 0
  constructor(world: R.World) {
    // Sloped back prevents a downhill ball from parking behind the scoop.
    const points = deflector.flatMap(([x, z]) => [x, 0, z, x, 0.034, z])
    world.createCollider(R.ColliderDesc.convexHull(new Float32Array(points))!.setRestitution(0.32))
    for (const side of cheeks)
      world.createCollider(
        R.ColliderDesc.cuboid(0.004, 0.035, wellLength / 2 + 0.003)
          .setTranslation(side, 0, wellZ - 0.003)
          .setRestitution(0.27),
      )
    this.lift = world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, -depth, wellZ),
    )
    world.createCollider(
      R.ColliderDesc.cuboid(half, 0.003, wellLength / 2).setTranslation(0, -0.003, 0),
      this.lift,
    )
    this.blade = world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(x, 0, restBlade),
    )
    world.createCollider(
      R.ColliderDesc.cuboid(half, bladeHeight / 2, 0.003).setFriction(0.12),
      this.blade,
    )
  }
  reset() {
    this.elapsed = 0
    this.phase = 'Ready'
    this.lift.setTranslation({ x, y: -depth, z: wellZ }, true)
    this.blade.setTranslation({ x, y: 0, z: restBlade }, true)
  }
  step(ball: R.RigidBody, dt: number) {
    const p = ball.translation()
    if (!this.elapsed) {
      if (ball.isEnabled() && insideWell(p.x, p.z) && p.y < -0.002) {
        this.phase = 'Captured'
        this.elapsed = dt
        return 'Scoop'
      }
      return
    }
    this.elapsed += dt
    const t = this.elapsed
    const smooth = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, t)))
    // Raise the cradle flush with the deck, then sweep a separate kicker through it.
    const lift = smooth((t - 0.48) / 0.18) - smooth((t - 0.87) / 0.17)
    const throwDistance = wellLength + 0.004
    const blade = Math.max(0, Math.min(1, (t - 0.68) / 0.045, 1 - (t - 0.74) / 0.12))
    this.lift.setNextKinematicTranslation({ x, y: depth * (lift - 1), z: wellZ })
    this.blade.setNextKinematicTranslation({ x, y: 0, z: restBlade + throwDistance * blade })
    if (t >= 1.04) {
      this.elapsed = 0
      this.phase = 'Ready'
    } else if (t >= 0.74) this.phase = 'Resetting'
    else if (t >= 0.68) {
      if (this.phase !== 'Ejecting') {
        this.phase = 'Ejecting'
        return 'Eject'
      }
    } else if (t >= 0.48) this.phase = 'Lifting'
  }
}
