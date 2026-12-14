// Metres in the playfield frame. +Z points downhill, +Y points toward the glass.
export const radius = 0.0135
export const archZ = -0.27
export const glass = 0.061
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
rail([-0.264, archZ], [-0.264, 0.27])
rail([0.264, archZ], [0.264, 0.49])
rail([0.214, archZ], [0.214, 0.49])
rail([0.214, 0.485], [0.264, 0.485])
rail([-0.264, 0.266], [pivots[0] - 0.011, pivotZ - 0.007], 0.016, true)
rail([0.214, 0.266], [pivots[1] + 0.011, pivotZ - 0.007], 0.016, true)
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
