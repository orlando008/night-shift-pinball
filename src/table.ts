import { center, crossover } from './crossover.ts'
import { entry, exit, wireOffset, ramp, bankedRamp } from './ramp.ts'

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
export type Wall = { a: Point; b: Point; thickness: number; rubber: boolean; height?: number }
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
const dividers: Wall[] = []
export const slings: { face: Wall; back: Point }[] = []
for (const [i, pivot] of pivots.entries()) {
  const side = i === 0 ? -1 : 1
  const at = (offset: number, z: number): Point => [pivot + side * offset, z]
  // Round off the flat ends so a slow ball can roll into either lane.
  dividerTips.push(at(0.0825, 0.18))
  rail(at(0.082, 0.18), at(0.082, 0.51))
  dividers.push(walls[walls.length - 1])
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
  return wall.height ?? (wall.rubber || wall.a[1] > 0.45 ? 0.024 : railHeight)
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
const tablePops: Point[] = [
  [-0.174, -0.345],
  [-0.095, -0.445],
  [-0.088, -0.364],
]
const tableTargets = [0.076, 0.124, 0.172].map((x, i) => ({
  x,
  z: -0.337 + 0.015 * i,
  angle: -0.24,
  drop: true,
}))
export const popsFor = (layout: Layout) =>
  layout === 'table' ? tablePops : layout === 'workshop' ? pops : []
export const popRadiusFor = (layout: Layout) => (layout === 'table' ? 0.025 : popRadius)
export const targetsFor = (layout: Layout) =>
  layout === 'table' ? tableTargets : layout === 'workshop' ? targets : []
export function targetName(i: number, bank = targets) {
  return bank[i].drop
    ? 'Drop ' + (i + 1)
    : 'Stand-up ' + (i + 1 - bank.filter((t) => t.drop).length)
}
export const targetWidth = 0.036
export const targetDepth = 0.01
export const targetHeight = 0.033
export type Layout = 'table' | 'crossover' | 'workshop' | 'devices' | 'returns'
export const hasCrossovers = (layout: Layout) => layout === 'table' || layout === 'crossover'
// Rendering, inspection and collision registration share the same surfaces.
export const tracks = {
  table: crossover,
  crossover,
  workshop: ramp,
  returns: bankedRamp,
  devices: [],
}
const commonWalls = walls.slice()
// The deck entrance flares out toward the bats. The roof fits below the far span.
export const tunnel = {
  x: center,
  mouth: -0.084,
  start: -0.135,
  roofEnd: -0.199,
  end: -0.238,
  half: 0.026,
  flare: 0.037,
  height: 0.033,
}
const tunnelWalls: Wall[] = [-1, 1].flatMap((side) => {
  const at = (z: number, half: number): Point => [tunnel.x + side * half, z]
  const wall = (a: Point, b: Point, height = tunnel.height): Wall => ({
    a,
    b,
    thickness: 0.005,
    rubber: false,
    height,
  })
  const lip = at(tunnel.start, tunnel.half)
  const roofEdge = at(tunnel.roofEnd, tunnel.half)
  const edge = at(-0.217, 0.031)
  return [
    wall(at(tunnel.mouth, tunnel.flare), lip),
    wall(lip, roofEdge),
    wall(roofEdge, edge, 0.022),
    wall(edge, at(tunnel.end, 0.04), 0.011),
  ]
})
// Redirect a soft orbit return before it can bypass the right flipper.
const rightOrbitGuide: Wall = {
  a: [shooterWallX, -0.109],
  b: [0.176, -0.053],
  thickness: 0.008,
  rubber: false,
  height: 0.023,
}
// Catch the right orbit below the ramp outlet. A lateral miss can still
// reach the outlane around this guide, once it has reached the flippers.
const rightInlaneDeflector: Wall = {
  a: [shooterWallX, 0.172],
  b: [0.178, 0.225],
  thickness: 0.009,
  rubber: false,
  height: 0.022,
}
const rightDivider = dividers[1]
const gameRightDivider: Wall = { ...rightDivider, a: [rightDivider.a[0], 0.245] }
const gameWalls = [
  ...commonWalls.map((wall) => (wall === rightDivider ? gameRightDivider : wall)),
  ...tunnelWalls,
  rightOrbitGuide,
  rightInlaneDeflector,
]
export const isTunnelWall = (wall: Wall) => tunnelWalls.includes(wall)
const gameDividerTips: Point[] = [dividerTips[0], [dividerTips[1][0], gameRightDivider.a[1]]]
export const dividerTipsFor = (layout: Layout) =>
  layout === 'table' ? gameDividerTips : dividerTips
export const wallsFor = (layout: Layout) =>
  layout === 'table' ? gameWalls : layout === 'workshop' ? walls : commonWalls
// Close off the gap behind the target bank with a sloping rubber guide.
rail([shooterWallX, -0.112], [0.167, -0.075], 0.01, true)
rail([0.167, -0.075], [0.205, 0.067], 0.01)
rail([-0.15, -0.033], [-0.158, 0.07], 0.01)

// Keep placement, lane artwork and test shots aligned across layouts.
export const placementBounds = { archZ, radius: 0.244, right: shooterWallX, bottom: 0.48 }
export const laneArrows = [
  { x: -475, outer: true },
  { x: -375, outer: false },
  { x: 292, outer: false },
  { x: 385, outer: true },
]
export function lowerCover(side: number): Point[] {
  const pivot = pivots[side === 1 ? 1 : 0]
  const edge = pivot + side * 0.078
  return [
    [edge, 0.287],
    [pivot, 0.363],
    [pivot - side * 0.07, 0.507],
    [edge, 0.507],
  ]
}

export const spinner = {
  x: -0.102,
  y: 0.034,
  z: -0.155,
  width: 0.063,
  height: 0.045,
  offset: 0.0025,
  thickness: 0.002,
}
export const scoop = { x: 0.083, back: -0.236, front: -0.156, half: 0.028, depth: 0.032 }

export function labFor(layout: Exclude<Layout, 'table'>) {
  const mouth = layout === 'returns' ? entry + wireOffset : entry
  const presets: Record<string, [string, number, number, number, number]> = {
    rightClean: ['Right clean', -0.055, 0.28, -0.84, -3],
    rightFeed: ['Right feed', 0.147, 0.232, 0, 0.4],
    rightWeak: ['Right weak', -0.034, 0.236, -0.735, -1.5],
    clean: ['Left clean', -0.04, 0.255, 0.38, -2],
    weak: ['Left weak', -0.04, 0.255, 0.249, -1.31],
    under: ['Underpass', center, 0.12, 0, -1.3],
    ramp: ['Ramp', mouth, 0.12, 0, -2.3],
    rollback: ['Rollback', mouth, 0.12, 0, -0.9],
    pops: ['Bumpers', 0.046, 0.03, 0, -1.5],
    sling: ['Slingshot', -0.02, 0.19, -1.5, 0],
    stand: ['Stand-up', 0, 0.004, -1.5, 0],
    drop: ['Drop bank', 0.01, -0.017, 1.5, 0],
    spin: ['Spinner', spinner.x, 0.03, 0, -2.2],
    reverse: ['Reverse spin', spinner.x, -0.281, 0, 1.8],
    scoop: ['Scoop', scoop.x, 0.03, 0, -1.7],
    post: ['Rubber post', 0.005, 0.11, 0, -1.15],
    gate: ['Gate', shooterX, -0.09, 0, -1.8],
    block: ['Gate return', 0.225, -0.356, 0, 1.3],
    left: ['Left feed', -0.19, 0.165, 0, 0.65],
    right: ['Right feed', 0.143, 0.165, 0, 0.65],
    fast: ['Fast ramp', mouth, 0.12, 0, -3.25],
    offset: ['Off-center', mouth + 0.016, 0.075, 0, -2.5],
    wire: ['Up wires', exit + wireOffset, 0.105, 0, -1.55],
    feed: ['Inlane', -0.19, 0.165, 0, 0.72],
  }
  const labs = {
    crossover: [
      'Crossovers',
      'Ball elevation',
      'Ramp returns',
      'clean',
      'weak',
      'left',
      'rightClean',
      'rightWeak',
      'rightFeed',
      'under',
    ],
    workshop: [
      'Mechanisms',
      'Drop targets',
      'Ramp returns',
      'ramp',
      'rollback',
      'pops',
      'sling',
      'stand',
      'drop',
      'left',
      'right',
    ],
    devices: ['Devices', 'Spinner', 'Scoop', 'spin', 'reverse', 'scoop', 'post', 'gate', 'block'],
    returns: [
      'Bank & wireform',
      'Ball elevation',
      'Ramp returns',
      'ramp',
      'rollback',
      'fast',
      'offset',
      'wire',
      'feed',
    ],
  }
  const [title, first, second, ...shots] = labs[layout]
  return { title, first, second, shots: shots.map((id) => ({ id, preset: presets[id] })) }
}
