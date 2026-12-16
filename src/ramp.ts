// Cross sections in table space. Render and collide with the same deck, walls and guard.
export const entry = -0.06
export const exit = -0.176
// Align the open wire return with the middle of the inlane.
export const wireOffset = -0.012
export const startZ = -0.04
export const bendZ = -0.245
export const endZ = 0.072
export const rise = 0.05
export const lip = 0.033
export type Section = {
  x: number
  y: number
  z: number
  nx: number
  nz: number
  half: number
  bank?: number
}
const sections: Section[] = []
const ease = (t: number) => (1 - Math.cos(Math.PI * t)) / 2
for (let i = 0; i <= 32; i++) {
  const t = i / 32
  sections.push({
    x: entry,
    y: rise * ease(t),
    z: startZ + (bendZ - startZ) * t,
    nx: 1,
    nz: 0,
    half: 0.024 + 0.014 * (1 - t) ** 4,
  })
}
for (let i = 1; i <= 48; i++) {
  const t = i / 48,
    angle = Math.PI * t,
    r = (entry - exit) / 2
  const nx = Math.cos(angle),
    nz = -Math.sin(angle)
  sections.push({
    x: entry - r + nx * r,
    y: rise - 0.008 * ease(t),
    z: bendZ + nz * r,
    nx,
    nz,
    half: 0.024,
  })
}
for (let i = 1; i <= 40; i++) {
  const t = i / 40
  sections.push({
    x: exit,
    y: (rise - 0.008) * (1 - ease(t)),
    z: bendZ + (endZ - bendZ) * t,
    nx: -1,
    nz: 0,
    half: 0.024,
  })
}

// The wireform variant drops an extra 10 mm through the bend to avoid
// trapping slow shots against the inside of the bank.
function returnY(i: number) {
  if (i <= 32) return sections[i].y
  // Start descending at the crest. With a slow start to the drop, the
  // cabinet tilt and inside bank can hold a ball that rebounds off the turn.
  if (i <= 80) return rise - 0.018 * Math.sin((Math.PI * (i - 32)) / 96)
  return (rise - 0.018) * (1 - ease((i - 80) / 40))
}
// Two points at each station describe a deck, guard or vertical wall.
function strip(path: Section[], side: number, cover = false, raised = false, clearance = lip) {
  const vertices: number[] = [],
    indices: number[] = []
  for (const { x, y, z, nx, nz, half, bank = 0 } of path) {
    const j = vertices.length / 3
    for (const edge of [-1, 1]) {
      const d = half * (side || edge)
      const deckY = y + bank * d
      vertices.push(
        x + nx * d,
        side
          ? edge < 0
            ? raised
              ? deckY
              : 0
            : deckY + clearance
          : deckY + (cover ? clearance : 0),
        z + nz * d,
      )
    }
    if (j) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
  }
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) }
}
export function channel(path: Section[], raised = false, clearance = lip) {
  return [
    strip(path, 0),
    strip(path, -1, false, raised, clearance),
    strip(path, 1, false, raised, clearance),
    strip(path, 0, true, raised, clearance),
  ]
}
export const ramp = channel(sections)

// Point-in-strip test for placement below elevated parts of the track.
export function underTrack(x: number, z: number) {
  return sections.some((s) => {
    const dx = x - s.x,
      dz = z - s.z
    return Math.abs(dx * s.nx + dz * s.nz) <= s.half && Math.abs(dx * s.nz - dz * s.nx) < 0.005
  })
}

// The correction is bypassed only over the projected deck or wire return,
// plus enough clearance for the edge of the ball to touch the track.
type EdgePoint = [number, number]
export function footprint(sections: Section[], offset = 0, wire = false) {
  const edge = (i: number, sign: number): EdgePoint => {
    const { x, z, nx, nz, half } = sections[i]
    const width = wire && i > 84 ? 0.021 + wireRadius : half
    return [x + offset + sign * nx * width, z + sign * nz * width]
  }
  return sections.slice(1).map((_, i) => {
    const corners = [edge(i, -1), edge(i, 1), edge(i + 1, 1), edge(i + 1, -1)]
    return {
      corners,
      left: Math.min(...corners.map(([x]) => x)),
      right: Math.max(...corners.map(([x]) => x)),
      top: Math.min(...corners.map(([, z]) => z)),
      bottom: Math.max(...corners.map(([, z]) => z)),
    }
  })
}

export const bankedRamp = channel(
  sections.slice(0, 85).map((s, index) => ({
    ...s,
    x: s.x + wireOffset,
    y: returnY(index),
    bank:
      index >= 32 && index <= 80
        ? Math.sin((Math.PI * (index - 32)) / 48) ** 2 * Math.tan(Math.PI / 20)
        : 0,
  })),
)
export type WirePoint = [number, number, number]
export const wireRadius = 0.0025
// Two running rails support the ball. Two side rails and one keeper contain it.
// Start slightly below the transfer lip and sink the ends into the playfield.
export const wires = [-0.01, 0.01, -0.021, 0.021, 0].map((dx, i) => {
  const pts: WirePoint[] = []
  for (let k = 81; k <= 120; k++) {
    const { x, z } = sections[k],
      y = returnY(k)
    const offset = i < 2 ? 0.001 : i < 4 ? 0.014 : 0.034
    const taper = i < 2 ? Math.max(0, (86 - k) / 5, (k - 114) / 6) * 0.005 : 0
    pts.push([x + wireOffset + dx, y + offset - taper, z])
  }
  return pts
})
export function wireSegments() {
  return wires.flatMap((points) =>
    points.slice(1).map(([x, y, z], i) => {
      const [a, b, c] = points[i]
      return {
        x: (x + a) / 2,
        y: (y + b) / 2,
        z: (z + c) / 2,
        angle: Math.atan2(z - c, y - b),
        length: Math.hypot(y - b, z - c),
      }
    }),
  )
}
export const fences = [exit + wireOffset - 0.024, exit + wireOffset + 0.024]
export const fenceZ = (sections[84].z + endZ) / 2
export const fenceLength = endZ - sections[84].z

const footprints = { workshop: footprint(sections), returns: footprint(sections, wireOffset, true) }
export function nearRamp(layout: keyof typeof footprints, x: number, z: number, margin: number) {
  return overlaps(footprints[layout], x, z, margin)
}
export function overlaps(area: ReturnType<typeof footprint>, x: number, z: number, margin: number) {
  return area.some(({ corners, left, right, top, bottom }) => {
    if (x < left - margin || x > right + margin || z < top - margin || z > bottom + margin)
      return false
    let positive = false,
      negative = false
    for (let i = 0; i < corners.length; i++) {
      const [ax, az] = corners[i]
      const [bx, bz] = corners[(i + 1) % corners.length]
      const dx = bx - ax,
        dz = bz - az
      const px = x - ax,
        pz = z - az
      const cross = dx * pz - dz * px
      positive ||= cross > 0
      negative ||= cross < 0
      const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / (dx * dx + dz * dz)))
      if ((px - t * dx) ** 2 + (pz - t * dz) ** 2 <= margin ** 2) return true
    }
    return !(positive && negative)
  })
}
