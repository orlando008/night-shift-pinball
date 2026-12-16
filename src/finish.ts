import { routes, center, bridge } from './crossover.ts'
import * as T from 'three'
import { wallsFor, type Layout, arch, laneArrows, type Point } from './table.ts'

function texture(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function studio() {
  const env = texture(1024, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512)
    const stops = ['#253647', '#879eb4', '#242933', '#05070e', '#577283', '#1b242a', '#080d13']
    stops.forEach((col, i) => g.addColorStop(i / (stops.length - 1), col))
    c.fillStyle = g
    c.fillRect(0, 0, 1024, 512)
    for (let x = 0; x < 1024; x += 256) {
      c.fillStyle = '#ffffff'
      c.fillRect(x + 10, 60, 165, 70)
      c.fillRect(x + 10, 140, 165, 5)
      c.fillStyle = '#d2f8ff'
      c.fillRect(x + 35, 170, 18, 100)
      c.fillStyle = '#7bdacb'
      c.fillRect(x + 16, 286, 162, 8)
    }
  })
  env.mapping = T.EquirectangularReflectionMapping
  return env
}

export function deck(layout: Layout) {
  return texture(1120, 2200, (c) => {
    c.translate(560, 1100)
    const wash = c.createRadialGradient(-40, -200, 0, -40, -200, 1180)
    wash.addColorStop(0, '#263844')
    wash.addColorStop(0.7, '#1b2a36')
    wash.addColorStop(1, '#0c141c')
    c.fillStyle = wash
    c.fillRect(-560, -1100, 1120, 2200)
    c.fillStyle = '#0b141a'
    c.fillRect(424, -540, 100, 1540)
    function line(points: Point[], color: string, width = 2) {
      c.beginPath()
      for (const [x, z] of points) c.lineTo(x, z)
      c.strokeStyle = color
      c.lineWidth = width
      c.stroke()
    }
    c.save()
    c.translate(-40, 262)
    for (let i = -65; i <= 40; i++) {
      const col = i % 5 === 0 ? '#91caf129' : '#91caf10f'
      line(
        [
          [-482, i * 20],
          [458, i * 20],
        ],
        col,
        1.5,
      )
      if (i >= -24 && i <= 22)
        line(
          [
            [i * 20, -1360],
            [i * 20, 1100],
          ],
          col,
          1.5,
        )
    }
    for (let x = -400; x <= 400; x += 100) {
      for (let z = -900; z <= 800; z += 100) {
        line(
          [
            [x - 4, z],
            [x + 4, z],
          ],
          '#a4cadd52',
        )
        line(
          [
            [x, z - 4],
            [x, z + 4],
          ],
          '#a4cadd52',
        )
      }
    }
    for (const r of [153, 144, 88]) {
      c.beginPath()
      c.arc(0, 0, r, 0, Math.PI * 2)
      c.strokeStyle = '#7897a84a'
      c.lineWidth = 2
      c.stroke()
    }
    c.save()
    c.scale(0.7, 0.7)
    for (let i = 0; i < 120; i++) {
      c.rotate(Math.PI / 60)
      line(
        [
          [0, 206],
          [0, i % 10 === 0 ? 181 : 199],
        ],
        i % 10 === 0 ? '#7f9caa99' : '#7f9caa55',
        3,
      )
    }
    for (let i = -1; i <= 1; i++) {
      const y = i * 49
      line(
        [
          [-66, y + 19],
          [0, y - 16],
          [66, y + 19],
        ],
        '#9ab7c246',
        22,
      )
    }
    c.restore()
    c.restore()
    for (let side of [-1, 1]) {
      const edge = side === -1 ? -483 : 386
      for (let i = -26; i <= 25; i++) {
        const z = i * 20
        line(
          [
            [edge, z],
            [edge - side * (i % 5 === 0 ? 26 : 9), z],
          ],
          '#a5cad589',
          2,
        )
      }
    }
    for (let i = 0; i < 4; i++) {
      const z = 136 - i * 50
      line(
        [
          [455, z],
          [478, z - 20],
          [501, z],
        ],
        '#ff7b42',
        7,
      )
    }
    for (let i = 0; i < 3; i++) {
      const z = 778 + i * 39
      line(
        [
          [-71, z],
          [-40, z + 17],
          [-9, z],
        ],
        '#ff7d4799',
        7,
      )
    }
    // Soft contact shade and a fine reference line around the inner perimeter.
    for (const w of wallsFor(layout)) {
      c.shadowBlur = 26
      c.shadowColor = '#000'
      line(
        [
          [w.a[0] * 2000, w.a[1] * 2000],
          [w.b[0] * 2000, w.b[1] * 2000],
        ],
        '#000b',
        w.thickness * 2000 + 7,
      )
    }
    c.shadowBlur = 0
    line(
      arch.map(([x, z]) => [x * 1810, (z + 0.27) * 1810 - 540]),
      '#81eed887',
      3,
    )
    c.fillStyle = '#adc2ceaa'
    c.font = 'bold 23px monospace'
    c.textAlign = 'center'
    c.fillText('N I G H T   S H I F T', 0, -840)
    c.fillStyle = '#688694'
    c.font = '18px monospace'
    c.fillText(
      layout === 'crossover' ? 'C R O S S O V E R S' : 'M E C H A N I S M S   /   0 2',
      0,
      -800,
    )
    if (layout === 'crossover') {
      const x = center * 2000
      c.font = 'bold 29px monospace'
      c.fillStyle = '#ffb35f'
      c.fillText('UNDER', x, -178)
      for (const side of [-1, 1]) {
        const edge = x + side * 59
        c.setLineDash([16, 14])
        line(
          [
            [edge, -185],
            [edge, bridge.z * 2000 - 210],
          ],
          '#ffb35faa',
          4,
        )
        c.setLineDash([])
      }
      for (const z of [-202, -247, -292, -686]) {
        line(
          [
            [x - 30, z + 12],
            [x, z - 5],
            [x + 30, z + 12],
          ],
          '#ffb35f',
          8,
        )
      }
      for (const [{ mouth, mouthHalf, start }, i] of routes.map(
        (route, i) => [route, i] as const,
      )) {
        const color = i === 0 ? '#71ffdf' : '#83b6ff'
        c.fillStyle = color
        c.fillText(
          i === 0 ? 'A  RAMP' : 'L  RAMP',
          (mouth + (i === 1 ? 0.026 : 0)) * 2000,
          start * 2000 + 48,
        )
        line(
          [
            [(mouth - mouthHalf) * 2000, start * 2000],
            [(mouth + mouthHalf) * 2000, start * 2000],
          ],
          color,
          6,
        )
      }
    }
    for (const { x, outer } of laneArrows) {
      for (let i = 0; i < 3; i++) {
        const z = 408 + i * 35
        line(
          [
            [x - 18, z],
            [x, z + 12],
            [x + 18, z],
          ],
          outer ? '#ff794699' : '#6cf9d797',
          6,
        )
      }
      if (outer) {
        c.save()
        c.translate(x, 695)
        c.rotate(Math.PI / 2)
        c.fillStyle = '#ff7946cc'
        c.font = 'bold 23px monospace'
        c.fillText('O U T', 0, 8)
        c.restore()
      }
    }
    if (layout === 'devices') {
      for (const [x, z, title] of [
        [-204, -208, 'SPINNER'],
        [166, -208, 'SCOOP'],
      ] as const) {
        c.font = 'bold 23px monospace'
        c.fillStyle = '#b2e3ed'
        c.fillText(title, x, z)
        for (let j = 0; j < 3; j++) {
          const y = z + 46 + j * 37
          line(
            [
              [x - 26, y],
              [x, y - 14],
              [x + 26, y],
            ],
            '#6cf9d7ad',
            7,
          )
        }
      }
    }
    c.fillStyle = '#080e13'
    c.fillRect(-240, 927, 400, 150)
  })
}

export function softShadow() {
  return texture(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 2, 64, 64, 63)
    g.addColorStop(0, '#000e')
    g.addColorStop(0.4, '#0009')
    g.addColorStop(1, '#0000')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}
