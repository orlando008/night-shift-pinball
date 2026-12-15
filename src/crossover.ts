import { channel, footprint, overlaps, type Section } from './ramp.ts'

// The flared entrance follows shots from the middle and outer third of the
// left bat. Keep its position independent of the elevated turn and lower lane.
export const mouth = 0.012,
  crest = 0.058,
  mouthHalf = 0.054,
  feed = -0.188,
  start = 0.025,
  end = 0.026
const turn = 0.076,
  bend = -0.179,
  half = 0.024
export const bridge = { left: feed + turn, right: crest - turn, z: bend - turn, half }
export const center = (bridge.left + bridge.right) / 2
const path: Section[] = []
const ease = (t: number) => (1 - Math.cos(t * Math.PI)) / 2
for (let i = 0; i <= 32; i++) {
  const t = i / 32
  path.push({
    x: mouth + (crest - mouth) * t,
    z: start + (bend - start) * t,
    y: 0.058 * ease(t),
    nx: 1,
    nz: 0,
    half: half + (mouthHalf - half) * (1 - t) ** 1.2,
  })
}
function elbow(cx: number, second: boolean) {
  for (let i = 1; i <= 24; i++) {
    const t = i / 24,
      angle = ((Number(second) + t) * Math.PI) / 2
    const nx = Math.cos(angle),
      nz = -Math.sin(angle)
    // Lose enough height on the first turn to counter the cabinet pitch.
    const y = second ? 0.039 - 0.006 * t : 0.058 - 0.015 * Math.sin((t * Math.PI) / 2)
    path.push({
      x: cx + turn * nx,
      z: bend + turn * nz,
      y,
      nx,
      nz,
      half,
      bank: Math.sin(t * Math.PI) ** 2 * Math.tan(Math.PI / 32),
    })
  }
}
elbow(bridge.right, false)
// Each quad uses six indices. The renderer tints just this quad for visibility.
const first = path.length - 1
export const spanOffset = first * 6
path.push({ x: bridge.left, z: bridge.z, y: 0.039, nx: 0, nz: -1, half })
elbow(bridge.left, true)
for (let i = 1; i <= 40; i++) {
  const t = i / 40
  path.push({ x: feed, z: bend + (end - bend) * t, y: 0.033 * (1 - ease(t)), nx: -1, nz: 0, half })
}

// Ball brake for the return. Rapier's linear damping alone leaves the spin
// untouched, and the ball then skids into the bat, so spin is damped as well.
// The descent brake is always on. The magnet below the lane pulses for a moment
// after the exit switch, so only a ramp return is slowed on the playfield.
export const brake = { descent: 4, magnet: 6, pulse: 72, lane: 0.03, top: -0.17 }

// Close the space below each approach, including the vertical end facing
// the lower lane. The central span has no skirt or deck-level collider.
function support(sections: Section[], atStart: boolean) {
  const vertices: number[] = [],
    indices: number[] = []
  const edge = (s: Section, side: number) => {
    const d = side * s.half,
      x = s.x + s.nx * d,
      z = s.z + s.nz * d
    const j = vertices.length / 3
    // Sink the base to avoid degenerate triangles at the flush entry and exit.
    vertices.push(x, -0.002, z, x, s.y + (s.bank ?? 0) * d, z)
    if (j) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
  }
  const order = atStart ? [...sections].reverse() : [...sections]
  order.forEach((s) => edge(s, -1))
  order.reverse().forEach((s) => edge(s, 1))
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) }
}
const approach = path.slice(0, first + 1),
  descent = path.slice(first + 1)
export const crossover = [...channel(path, true), support(approach, false), support(descent, true)]
const bases = [...footprint(approach), ...footprint(descent)]
export function nearBase(x: number, z: number, margin = 0) {
  return overlaps(bases, x, z, margin)
}
export function inSpan(x: number, z: number) {
  return x >= bridge.left && x <= bridge.right && Math.abs(z - bridge.z) <= half
}

// A ball on the lower playfield is below the lowest point on the bridge.
export const lowerLimit = 0.035
