import { channel, footprint, overlaps, type Section } from './ramp.ts'
import { brake } from './crossover.ts'

const half = 0.021
const start = -0.063
const bend = -0.208
const end = 0.029
const rise = 0.04
const exitHeight = 0.028
const ease = (t: number) => (1 - Math.cos(t * Math.PI)) / 2

// Each turn fits between its own entrance and inlane. The center stays open.
function sideRamp(mouth: number, crest: number, feed: number, left: boolean) {
  const sign = left ? 1 : -1
  const turn = Math.abs(feed - crest) / 2
  const mid = (feed + crest) / 2
  const mouthHalf = 0.038
  const path: Section[] = []
  for (let i = 0; i <= 32; i++) {
    const t = i / 32
    const steer = 0.055 * sign
    const tangent =
      ((crest - mouth) * Math.PI * Math.sin(t * Math.PI)) / 2 - steer * (1 - t) * (1 - 3 * t)
    const tilt = tangent / (start - bend)
    const norm = Math.hypot(1, tilt)
    path.push({
      x: mouth + (crest - mouth) * ease(t) - steer * t * (1 - t) ** 2,
      y: rise * ease(t),
      z: start + (bend - start) * t,
      nx: 1 / norm,
      nz: tilt / norm,
      half: half + (mouthHalf - half) * (1 - t) ** 2,
    })
  }
  for (let i = 1; i <= 48; i++) {
    const t = i / 48
    const angle = Math.PI * t
    const nx = Math.cos(angle)
    const nz = -Math.sin(angle)
    path.push({
      x: mid + sign * turn * nx,
      y: rise - (rise - exitHeight) * Math.sin(angle / 2),
      z: bend + turn * nz,
      nx,
      nz: sign * nz,
      half,
      bank: sign * Math.sin(angle) ** 2 * 0.11,
    })
  }
  for (let i = 1; i <= 40; i++) {
    const t = i / 40
    path.push({
      x: feed,
      z: bend + (end - bend) * t,
      y: exitHeight * (1 - ease(t)),
      nx: -1,
      nz: 0,
      half,
    })
  }
  return {
    mouth,
    mouthHalf,
    start,
    end,
    feed,
    crestZ: bend,
    surfaces: channel(path, false, 0.036),
    footprint: footprint(path),
    descentMarkers: [108, 112, 116],
    over: left ? 'Left ramp crest' : 'Right ramp crest',
    rollback: left ? 'Rollback' : 'Right rollback',
    returned: left ? 'Ramp return' : 'Right ramp return',
    brake: { ...brake, top: bend + 0.025 },
  }
}

export const sideRamps = [
  sideRamp(-0.12, -0.107, -0.188, true),
  sideRamp(0.09, 0.083, 0.15, false),
] as const

export function nearSideRamp(x: number, z: number, margin = 0) {
  return sideRamps.some((route) => overlaps(route.footprint, x, z, margin))
}
