// Cross sections in table space. Render and collide with the same deck, walls and guard.
export const entry = -0.06
export const exit = -0.176
export const startZ = -0.04
export const bendZ = -0.245
export const endZ = 0.072
export const rise = 0.05
export const lip = 0.033
const sections: { x: number; y: number; z: number; nx: number; nz: number; half: number }[] = []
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

function ribbon(side: number, cover = false) {
  const vertices: number[] = [],
    indices: number[] = []
  for (const { x, y, z, nx, nz, half } of sections) {
    const j = vertices.length / 3
    for (const edge of [-1, 1]) {
      const d = half * (side || edge)
      vertices.push(x + nx * d, side ? (edge < 0 ? 0 : y + lip) : y + (cover ? lip : 0), z + nz * d)
    }
    if (j) indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
  }
  return { vertices: new Float32Array(vertices), indices: new Uint32Array(indices) }
}
export const ramp = [ribbon(0), ribbon(-1), ribbon(1), ribbon(0, true)]

// Point-in-strip test for placement below elevated parts of the track.
export function underTrack(x: number, z: number) {
  return sections.some((s) => {
    const dx = x - s.x,
      dz = z - s.z
    return Math.abs(dx * s.nx + dz * s.nz) <= s.half && Math.abs(dx * s.nz - dz * s.nx) < 0.005
  })
}

// Allow full vertical motion around the ramp, including a ball entering or exiting.
// Compute the footprint once from the same vertices used by the colliders.
const deck = ramp[0].vertices
const xs = deck.filter((_, i) => i % 3 === 0)
const zs = deck.filter((_, i) => i % 3 === 2)
const left = Math.min(...xs),
  right = Math.max(...xs)
const top = Math.min(...zs),
  bottom = Math.max(...zs)
export function nearRamp(x: number, z: number, margin: number) {
  return x > left - margin && x < right + margin && z > top - margin && z < bottom + margin
}
