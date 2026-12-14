// Metres in the playfield frame. +Z points downhill, +Y points toward the glass.
export const radius = 0.0135
export const archZ = -0.27
export const glass = 0.094
export const shooterWallX = 0.214
export const shooterX = 0.239
export const restZ = 0.352
export const stroke = 0.075
export const railHeight = 0.046
export const pivots = [-0.133, 0.093]
export const pivotZ = 0.347
export const length = 0.094
export const down = 0.435
export type Point = [number, number]
export type Wall = { a: Point; b: Point; thickness: number; rubber: boolean }
export const walls: Wall[] = []

function rail(a: Point, b: Point, thickness = 0.008, rubber = false) {
  walls.push({ a, b, thickness, rubber })
}
export const arch: Point[] = []
for (let i = 0; i <= 64; i++) {
  const angle = (i * Math.PI) / 64
  const p: Point = [0.264 * Math.cos(angle), archZ - 0.264 * Math.sin(angle)]
  if (i > 0) rail(arch[i - 1], p)
  arch.push(p)
}
rail([-0.264, archZ], [-0.264, 0.51])
rail([0.264, archZ], [0.264, 0.49])
rail([shooterWallX, archZ], [shooterWallX, 0.49])
rail([shooterWallX, 0.485], [0.264, 0.485])
// The outside channels bypass the flippers. Each inlane turns toward a pivot.
export const dividerTips: Point[] = []
export const tipRadius = 0.0055
export const returnGuides: Wall[] = []
export const slings: { face: Wall; back: Point }[] = []
for (const [i, pivot] of pivots.entries()) {
  const side = i === 0 ? -1 : 1
  const at = (offset: number, z: number): Point => [pivot + side * offset, z]
  // Round off the flat ends so a slow ball can roll into either lane.
  dividerTips.push(at(0.0825, 0.18))
  rail(at(0.082, 0.18), at(0.082, 0.51))
  // Carry slow feeds just beyond the crown of the flipper pivot.
  const guide = { a: at(0.082, 0.268), b: at(0.008, 0.34), thickness: 0.012, rubber: true }
  returnGuides.push(guide)
  walls.push(guide)
  const face = { a: at(0.027, 0.125), b: at(-0.041, 0.236), thickness: 0.011, rubber: true }
  const back = at(0.027, 0.253)
  slings.push({ face, back })
  walls.push(face)
  rail(face.a, back, 0.01, true)
  rail(back, face.b, 0.01, true)
}
// Steer the long left orbit away from a direct outlane drain.
rail([-0.264, 0.045], [-0.219, 0.132], 0.01, true)
rail([-0.09, 0.454], [-0.055, 0.502])
rail([0.05, 0.454], [0.015, 0.502])

export function wallPose({ a, b }: Wall) {
  return {
    x: (a[0] + b[0]) / 2,
    z: (a[1] + b[1]) / 2,
    length: Math.hypot(b[0] - a[0], b[1] - a[1]),
    angle: Math.atan2(a[1] - b[1], b[0] - a[0]),
  }
}

// A tapered rubber outline shared by the convex hull and flipper mesh.
export function paddle(side: number): Point[] {
  const points: Point[] = []
  for (const tip of [false, true]) {
    for (let i = 0; i <= 16; i++) {
      const a = (tip ? -0.5 : 0.5) * Math.PI + (Math.PI * i) / 16
      const r = tip ? 0.007 : 0.012
      points.push([side * ((tip ? length : 0) + r * Math.cos(a)), r * Math.sin(a)])
    }
  }
  return points
}

export function heightOf(wall: Wall) {
  return wall.rubber || wall.a[1] > 0.45 ? 0.024 : railHeight
}

export const gate: Wall = {
  a: [shooterWallX, archZ],
  b: [0.255, -0.324],
  thickness: 0.005,
  rubber: false,
}
export const pops: Point[] = [
  [0.035, -0.321],
  [0.141, -0.265],
  [0.046, -0.171],
]
export const popRadius = 0.031
export const targets = [
  ...[0, 1, 2].map((i) => ({
    x: 0.155 + i * 0.014,
    z: -0.056 + i * 0.041,
    angle: -1.24,
    drop: true,
  })),
  ...[0, 1].map((i) => ({ x: -0.138 - i * 0.008, z: 0.004 + i * 0.044, angle: 1.39, drop: false })),
]
export function targetName(i: number) {
  return targets[i].drop
    ? 'Drop ' + (i + 1)
    : 'Stand-up ' + (i + 1 - targets.filter((t) => t.drop).length)
}
export const targetWidth = 0.036
export const targetDepth = 0.01
export const targetHeight = 0.033
export type Layout = 'workshop' | 'devices' | 'returns'
const commonWalls = walls.slice()
export const wallsFor = (layout: Layout) => (layout === 'workshop' ? walls : commonWalls)
// Close off the gap behind the target bank with a sloping rubber guide.
rail([shooterWallX, -0.112], [0.167, -0.075], 0.01, true)
rail([0.167, -0.075], [0.205, 0.067], 0.01)
rail([-0.15, -0.033], [-0.158, 0.07], 0.01)
