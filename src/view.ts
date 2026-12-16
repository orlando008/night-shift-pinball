import { routes, nearBase, lowerLimit } from './crossover.ts'
import { nearSideRamp } from './side-ramps.ts'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { deck, studio, softShadow } from './finish.ts'
import {
  gate,
  popsFor,
  popRadiusFor,
  slings,
  lowerCover,
  targetsFor,
  hasRoutedRamps,
  routesFor,
  tunnel,
  targetName,
  targetWidth,
  targetHeight,
  targetDepth,
  paddle,
  pivots,
  pivotZ,
  dividerTipsFor,
  tipRadius,
  railHeight,
  wallsFor,
  type Layout,
  tracks,
  wallPose,
  arch,
  shooterX,
  restZ,
  radius,
  glass,
  heightOf,
  type Point,
} from './table.ts'
import {
  deflector,
  scoop,
  spinner,
  bar,
  tiles,
  cheeks,
  bearings,
  bladeHeight,
  wellZ,
  wellLength,
  postRadius,
  posts,
} from './devices.ts'
import { wireSegments, wireRadius, fences, fenceLength, fenceZ } from './ramp.ts'
import type { Frame } from './physics.ts'

const metal = (color: number, metalness = 0.65, roughness = 0.28) =>
  new T.MeshStandardMaterial({ color, metalness, roughness })
const ink = (color: number) => new T.MeshBasicMaterial({ color })
const chrome = metal(0xc6d4e2, 0.94, 0.19)
const alloy = metal(0x637582)
const casing = metal(0x263441)
const rubber = metal(0x0e1821, 0.1, 0.66)
const ivory = metal(0xf1f4f6, 0.18, 0.3)
const orange = metal(0xff5418, 0.12, 0.34)
const light = ink(0x71ffdf)
const amber = ink(0xff7a39)
const edge = new T.LineBasicMaterial({
  color: 0x88ff55,
  depthTest: false,
  transparent: true,
  opacity: 0.72,
})
const up = new T.Vector3(0, 1, 0)
function mesh(parent: T.Object3D, shape: T.BufferGeometry, mat: T.Material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(shape, mat)
  m.position.set(x, y, z)
  parent.add(m)
  return m
}
function box(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
) {
  return mesh(
    parent,
    r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
    mat,
    x,
    y,
    z,
  )
}
function screw(parent: T.Object3D, x: number, y: number, z: number, r = 0.004) {
  mesh(parent, new T.CylinderGeometry(r, r, 0.002, 20), chrome, x, y, z)
  mesh(parent, new T.CylinderGeometry(r * 0.5, r * 0.5, 0.0022, 6), rubber, x, y, z)
}
function solid(points: Point[], h: number) {
  const s = new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z)))
  return new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2)
}
function wire(parent: T.Object3D, g: T.BufferGeometry, x = 0, y = 0, z = 0) {
  const l = new T.LineSegments(new T.EdgesGeometry(g, 10), edge)
  l.position.set(x, y, z)
  l.renderOrder = 10
  parent.add(l)
}
// Batch the static hardware by material, including the many short arc sections.
function batch(source: T.Group, dest: T.Group) {
  const byMaterial = new Map<T.Material, T.BufferGeometry[]>()
  for (const child of source.children) {
    if (!(child instanceof T.Mesh)) continue
    child.updateMatrix()
    const g: T.BufferGeometry = child.geometry.index
      ? child.geometry.toNonIndexed()
      : child.geometry
    if (!byMaterial.has(child.material)) byMaterial.set(child.material, [])
    byMaterial.get(child.material)!.push(g.applyMatrix4(child.matrix))
  }
  for (const [mat, list] of byMaterial) mesh(dest, mergeGeometries(list), mat)
}

// Static hardware is batched with the cabinet. Only moving parts and lamps update on replay.
function hardware(table: T.Group, body: T.Group, overlay: T.Group, layout: Layout) {
  const teal = metal(0x168b88, 0.45, 0.27)
  const yellow = ink(0xffd584)
  const flash = ink(0xfff9c0)
  const lamps: { name: string; lamp: T.Mesh; off: T.Material }[] = []
  function lamp(name: string, m: T.Mesh) {
    lamps.push({ name, lamp: m, off: m.material as T.Material })
  }
  function disk(mat: T.Material, x: number, z: number, r: number, y: number, h: number) {
    return mesh(table, new T.CylinderGeometry(r, r, h, 48), mat, x, y, z)
  }
  const arm = new T.Group(),
    gateWire = new T.Group()
  body.add(arm)
  overlay.add(gateWire)
  for (const g of [arm, gateWire]) {
    g.position.set(bar.x, bar.y, bar.z)
    g.rotation.order = 'YXZ'
    g.rotation.y = bar.angle
  }
  box(arm, chrome, 0, -bar.height / 2, 0, bar.length, bar.height, gate.thickness, 0.001)
  for (let i = -2; i <= 2; i++)
    box(arm, amber, i * 0.013, -bar.height / 2, 0, 0.007, bar.height, gate.thickness + 0.001)
  wire(gateWire, new T.BoxGeometry(bar.length, bar.height, gate.thickness), 0, -bar.height / 2)
  box(table, alloy, bar.x, bar.y, bar.z, bar.length + 0.006, 0.005, 0.005).rotation.y = bar.angle
  screw(table, gate.a[0], 0.048, gate.a[1])
  const vane = new T.Group(),
    vaneWire = new T.Group()
  const platform = new T.Group(),
    blade = new T.Group(),
    liftWire = new T.Group(),
    bladeWire = new T.Group()
  if (layout === 'devices') {
    body.add(vane, platform, blade)
    overlay.add(vaneWire, liftWire, bladeWire)
    for (const group of [vane, vaneWire]) group.position.set(spinner.x, spinner.y, spinner.z)
    box(
      vane,
      orange,
      0,
      -spinner.offset,
      0,
      spinner.width,
      spinner.height,
      spinner.thickness,
      0.001,
    )
    box(vane, teal, 0, -spinner.offset, -0.001, spinner.width, spinner.height, 0.0005)
    for (const side of [-1, 1]) {
      box(vane, ivory, 0, 0.012 * side, side * 0.0014, 0.053, 0.004, 0.0007)
      for (let i = -1; i < 2; i++)
        box(vane, ivory, 0.011 * i, -0.002, side * 0.0014, 0.005, 0.014, 0.0007).rotation.z = -0.4
    }
    wire(
      vaneWire,
      new T.BoxGeometry(spinner.width, spinner.height, spinner.thickness),
      0,
      -spinner.offset,
    )
    box(table, chrome, spinner.x, spinner.y, spinner.z, 0.083, 0.003, 0.003)
    for (const [x, z] of bearings) {
      disk(chrome, x, z, 0.004, 0.02, 0.04)
      screw(table, x, 0.041, z)
      wire(overlay, new T.CylinderGeometry(0.004, 0.004, 0.04), x, 0.02, z)
    }
    posts.forEach(([x, z], i) => {
      disk(chrome, x, z, 0.009, 0.017, 0.034)
      disk(rubber, x, z, postRadius, 0.015, 0.025)
      disk(ivory, x, z, 0.011, 0.029, 0.004)
      lamp(
        'Post ' + (i + 1),
        mesh(body, new T.CylinderGeometry(0.009, 0.009, 0.003, 24), teal, x, 0.032, z),
      )
      screw(table, x, 0.034, z)
      wire(overlay, new T.CylinderGeometry(postRadius, postRadius, 0.034, 24), x, 0.017, z)
    })
    mesh(table, solid(deflector, 0.034), alloy)
    wire(overlay, solid(deflector, 0.034))
    screw(table, scoop.x - 0.005, 0.035, scoop.back - 0.018)
    for (const x of cheeks) {
      box(table, alloy, x, 0, wellZ - 0.003, 0.008, 0.07, wellLength + 0.006, 0.002)
      box(table, light, x, 0.035, wellZ - 0.003, 0.003, 0.001, wellLength - 0.006)
      wire(overlay, new T.BoxGeometry(0.008, 0.07, wellLength + 0.006), x, 0, wellZ - 0.003)
    }
    box(platform, casing, scoop.x, -0.003, wellZ, 2 * scoop.half, 0.006, wellLength)
    for (let j = -2; j <= 2; j++)
      box(platform, alloy, scoop.x, 0.0005, wellZ + j * 0.012, 0.043, 0.001, 0.004)
    box(blade, orange, scoop.x, 0, 0, 2 * scoop.half, bladeHeight, 0.006, 0.001)
    wire(liftWire, new T.BoxGeometry(2 * scoop.half, 0.006, wellLength), scoop.x, -0.003, wellZ)
    wire(bladeWire, new T.BoxGeometry(2 * scoop.half, bladeHeight, 0.006), scoop.x, 0, 0)
    box(table, alloy, scoop.x, 0.036, scoop.back - 0.004, 0.074, 0.006, 0.015, 0.002)
    lamp('Scoop', box(body, amber, scoop.x, 0.04, scoop.back - 0.004, 0.046, 0.002, 0.006))
  }
  if (layout === 'returns') {
    for (const { x, y, z, length, angle } of wireSegments()) {
      const shape = new T.CapsuleGeometry(wireRadius, length, 3, 10).rotateX(angle)
      mesh(table, shape, chrome, x, y, z)
      wire(overlay, shape, x, y, z)
    }
    for (const x of fences) {
      box(table, alloy, x, 0.012, fenceZ, 0.004, 0.024, fenceLength)
      wire(overlay, new T.BoxGeometry(0.004, 0.024, fenceLength), x, 0.012, fenceZ)
    }
  }
  const track = metal(0x357a82, 0.5, 0.32)
  const skirt = metal(0x455869, 0.6, 0.31)
  track.side = skirt.side = T.DoubleSide
  const guard = new T.MeshStandardMaterial({
    color: 0xa7e1f7,
    metalness: 0.35,
    roughness: 0.19,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
  })
  const rampRoutes = routesFor(layout)
  const trackGroups = rampRoutes.length
    ? rampRoutes.map((route) => route.surfaces)
    : [tracks[layout]]
  const rightLight = ink(0x83b6ff)
  const rightDeck = metal(0x38618d, 0.5, 0.32)
  rightDeck.side = T.DoubleSide
  trackGroups.forEach((surfaces, routeIndex) =>
    surfaces.forEach(({ vertices, indices }, i) => {
      const route = rampRoutes[routeIndex]
      const marker = routeIndex === 1 ? rightLight : light
      const deck = routeIndex === 1 ? rightDeck : track
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.BufferAttribute(vertices, 3))
      g.setIndex(new T.BufferAttribute(indices, 1))
      g.computeVertexNormals()
      wire(overlay, g)
      if (i === 3) {
        mesh(body, g, guard)
        return
      }
      if (i > 3) {
        mesh(body, g, skirt)
        return
      }
      if (route && 'bridge' in route && i === 0) {
        // See the lower lane through just the suspended part of the deck.
        const span = deck.clone()
        Object.assign(span, {
          transparent: true,
          opacity: routeIndex === 1 ? 0.43 : 0.6,
          depthWrite: false,
        })
        const offset = route.spanOffset
        g.addGroup(0, offset, 0)
        g.addGroup(offset, 6, 1)
        g.addGroup(offset + 6, indices.length - offset - 6, 0)
        body.add(new T.Mesh(g, [deck, span]))
        // Outline the edges at the actual deck height, below the keeper rails.
        for (const j of [offset, offset + 3]) {
          const a = new T.Vector3().fromArray(vertices, j)
          const b = new T.Vector3().fromArray(vertices, j + 6)
          mesh(table, new T.TubeGeometry(new T.LineCurve3(a, b), 1, 0.0014, 6), marker)
        }
      } else mesh(body, g, i ? (route ? guard : skirt) : deck)
      if (i) {
        const path: T.Vector3[] = []
        for (let j = 3; j < vertices.length; j += 6)
          path.push(new T.Vector3().fromArray(vertices, j))
        const curve = new T.CatmullRomCurve3(path)
        mesh(table, new T.TubeGeometry(curve, 128, 0.0025, 8), chrome)
        path.forEach((p) => (p.y += 0.0023))
        mesh(table, new T.TubeGeometry(new T.CatmullRomCurve3(path), 128, 0.00125, 6), marker)
      } else {
        // Direction markers follow the actual slope of the deck.
        for (const j of route
          ? [3, 7, 11, ...route.descentMarkers]
          : layout === 'returns'
            ? [3, 7, 11]
            : [3, 7, 11, 93, 97, 101]) {
          const at = (n: number) =>
            new T.Vector3()
              .fromArray(vertices, n * 6)
              .lerp(new T.Vector3().fromArray(vertices, n * 6 + 3), 0.5)
          const center = at(j)
          const direction = at(j + 1).sub(at(j - 1))
          const pitch = Math.atan2(direction.y, Math.abs(direction.z))
          const root = new T.Group()
          root.position.copy(center)
          root.rotation.order = 'YXZ'
          root.rotation.y = direction.z < 0 ? 0 : Math.PI
          root.rotation.x = pitch
          // Turn the arrows in the plane of the incline to follow the approach.
          if (direction.x)
            root.rotateY(-Math.atan2(direction.x, Math.hypot(direction.y, direction.z)))
          body.add(root)
          for (const side of [-1, 1])
            box(root, marker, 0.007 * side, 0.001, 0, 0.018, 0.001, 0.004).rotation.y = -side * 0.51
        }
      }
    }),
  )
  const popRadius = popRadiusFor(layout)
  popsFor(layout).forEach(([x, z], i) => {
    wire(overlay, new T.CylinderGeometry(popRadius, popRadius, 0.036, 32), x, 0.018, z)
    disk(rubber, x, z, popRadius, 0.012, 0.023)
    disk(chrome, x, z, popRadius, 0.025, 0.006)
    disk(orange, x, z, popRadius - 0.002, 0.031, 0.009)
    disk(ivory, x, z, popRadius - 0.004, 0.037, 0.005)
    disk(casing, x, z, popRadius - 0.008, 0.04, 0.002)
    lamp(
      'Pop ' + (i + 1),
      mesh(body, new T.CylinderGeometry(0.02, 0.02, 0.003, 48), amber, x, 0.042, z),
    )
    disk(casing, x, z, 0.015, 0.043, 0.002)
    disk(chrome, x, z, 0.011, 0.044, 0.002)
    screw(table, x, 0.046, z, 0.006)
  })
  slings.forEach(({ face, back }, i) => {
    const outline = [face.a, back, face.b]
    mesh(table, solid(outline, 0.025), casing)
    const center: Point = [
      (face.a[0] + face.b[0] + back[0]) / 3,
      (face.a[1] + face.b[1] + back[1]) / 3,
    ]
    const inset = (s: number) =>
      outline.map(
        ([x, z]): Point => [center[0] + (x - center[0]) * s, center[1] + (z - center[1]) * s],
      )
    mesh(table, solid(inset(0.83), 0.003), alloy, 0, 0.025)
    lamp(i ? 'Right sling' : 'Left sling', mesh(body, solid(inset(0.64), 0.002), amber, 0, 0.028))
    mesh(table, solid(inset(0.43), 0.002), casing, 0, 0.03)
    for (const [x, z] of outline) {
      disk(chrome, x, z, 0.007, 0.014, 0.028)
      screw(table, x, 0.029, z)
    }
  })
  const bank = targetsFor(layout)
  const plates = bank.map(({ x, z, angle, drop }, i) => {
    const plate = new T.Group(),
      debug = new T.Group()
    body.add(plate)
    overlay.add(debug)
    plate.position.set(x, 0, z)
    plate.rotation.y = angle
    debug.position.copy(plate.position)
    debug.rotation.copy(plate.rotation)
    wire(debug, new T.BoxGeometry(targetWidth, targetHeight, targetDepth), 0, targetHeight / 2, 0)
    box(table, rubber, x, 0.001, z, 0.04, 0.002, 0.016, 0.001).rotation.y = angle
    box(
      plate,
      drop ? orange : teal,
      0,
      targetHeight / 2,
      0,
      targetWidth,
      targetHeight,
      targetDepth,
      0.002,
    )
    box(plate, ivory, 0, 0.019, 0.005, 0.03, 0.021, 0.001)
    box(plate, drop ? orange : teal, 0, 0.019, 0.006, 0.009, 0.009, 0.001).rotation.z = 0.785
    const name = targetName(i, bank)
    lamp(name, box(plate, drop ? yellow : light, 0, 0.033, 0, 0.03, 0.002, 0.007))
    const indicator = box(
      body,
      alloy,
      x + 0.03 * Math.sin(angle),
      0.0008,
      z + 0.03 * Math.cos(angle),
      0.022,
      0.001,
      0.006,
    )
    indicator.rotation.y = angle
    return { plate, debug, indicator, name }
  })
  // Replay uses the recorded return lane and pulse state.
  const brakeLamps = rampRoutes.map(({ feed, end }) => {
    const lamp = ink(0x354b5c)
    if (hasRoutedRamps(layout))
      for (const side of [-1, 1])
        for (let i = 0; i < 3; i++)
          box(
            table,
            lamp,
            feed + side * 0.022,
            0.0003,
            end + 0.027 + i * 0.022,
            0.005,
            0.0004,
            0.016,
          )
    return { lamp, feed }
  })
  return (f: Frame) => {
    for (const { lamp, feed } of brakeLamps)
      lamp.color.setHex(f.magnetActive && f.magnetFeed === feed ? 0xfff9c0 : 0x354b5c)
    arm.rotation.x = gateWire.rotation.x = f.gateAngle
    vane.rotation.x = vaneWire.rotation.x = f.spinnerAngle
    platform.position.y = liftWire.position.y = f.lift
    blade.position.z = bladeWire.position.z = f.blade
    for (const { lamp, off, name } of lamps) lamp.material = f.lit.includes(name) ? flash : off
    plates.forEach(({ plate, debug, indicator, name }, i) => {
      plate.position.y = debug.position.y = -(f.travel[i] ?? 0) * (targetHeight + 0.003)
      plate.visible = debug.visible = plate.position.y > -targetHeight
      indicator.material = f.dropped[i] ? amber : f.lit.includes(name) ? light : alloy
    })
  }
}

export function workshop(canvas: HTMLCanvasElement, layout: Layout) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  const scene = new T.Scene()
  scene.environment = studio()
  scene.environmentIntensity = 0.85
  scene.add(new T.HemisphereLight(0xe3efff, 0x415573, 1.05))
  const key = new T.DirectionalLight(0xf4fbff, 2)
  key.position.set(-0.5, 1, -0.4)
  scene.add(key)
  const body = new T.Group(),
    table = new T.Group(),
    overlay = new T.Group()
  scene.add(body, overlay)
  const hole = layout === 'devices'
  box(table, casing, 0, hole ? -0.06 : -0.039, 0, 0.578, hole ? 0.031 : 0.073, 1.115, 0.015)
  if (hole) box(table, casing, 0, -0.026, 0.539, 0.575, 0.053, 0.022, 0.005)
  if (!hole) box(table, rubber, 0, -0.014, 0, 0.566, 0.027, 1.102, 0.01)
  const surface =
    layout === 'table'
      ? metal(0x25343e, 0.05, 0.86)
      : new T.MeshBasicMaterial({ map: deck(layout) })
  if (layout === 'table') {
    const z = (tunnel.start + tunnel.roofEnd) / 2
    const length = tunnel.start - tunnel.roofEnd
    const cover = new T.MeshBasicMaterial({
      color: 0xffbd57,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    })
    box(body, cover, tunnel.x, tunnel.height, z, tunnel.half * 2, 0.002, length)
    const marker = ink(0xffc578)
    for (const side of [-1, 1]) {
      box(
        body,
        marker,
        tunnel.x + side * tunnel.half,
        tunnel.height + 0.001,
        z,
        0.003,
        0.001,
        length,
      )
      box(
        table,
        marker,
        tunnel.x + side * tunnel.flare,
        0.0008,
        (tunnel.mouth + tunnel.end) / 2,
        0.0025,
        0.001,
        tunnel.mouth - tunnel.end,
      )
    }
    box(body, marker, tunnel.x, tunnel.height + 0.001, tunnel.start, tunnel.half * 2, 0.001, 0.003)
    for (const z of [0.095, 0.058, tunnel.mouth + 0.017]) {
      for (const side of [-1, 1]) {
        box(table, marker, tunnel.x + side * 0.009, 0.0008, z, 0.022, 0.001, 0.004).rotation.y =
          -side * 0.53
      }
    }
    for (const [side, route] of routesFor(layout).entries()) {
      const cue = side === 0 ? light : ink(0x83b6ff)
      box(table, cue, route.mouth, 0.001, route.start, route.mouthHalf * 2, 0.0015, 0.003)
    }
  }
  for (const [x, z, u, v] of tiles(hole)) {
    const panel = new T.PlaneGeometry(u - x, v - z)
      .rotateX(-Math.PI / 2)
      .translate((x + u) / 2, 0, (z + v) / 2)
    const { position, uv } = panel.attributes
    for (let j = 0; j < position.count; j++)
      uv.setXY(j, 0.5 + position.getX(j) / 0.56, 0.5 - position.getZ(j) / 1.1)
    mesh(body, panel, surface)
    wire(overlay, new T.BoxGeometry(u - x, 0.02, v - z), (x + u) / 2, -0.01, (z + v) / 2)
  }
  wire(overlay, new T.BoxGeometry(0.56, 0.01, 1.1), 0, glass + 0.005, 0)

  for (const side of [-1, 1]) {
    const x = side * 0.276
    box(table, casing, x, 0.023, 0, 0.023, 0.06, 1.105, 0.004)
    box(table, alloy, x, 0.051, 0, 0.019, 0.006, 1.088, 0.002)
    box(table, chrome, x + side * 0.009, 0.051, 0, 0.002, 0.003, 1.09)
    box(table, rubber, x, 0.054, 0, 0.012, 0.001, 1.04)
    for (let i = -2; i <= 2; i++) screw(table, x, 0.055, i * 0.248)
    for (const z of [-0.37, -0.124, 0.124, 0.37]) {
      box(table, light, x, 0.055, z, 0.002, 0.001, 0.17)
    }
    box(table, orange, side * 0.289, 0.013, 0.334, 0.009, 0.026, 0.048, 0.004)
  }
  for (const z of [-0.543, 0.54]) box(table, casing, 0, 0.023, z, 0.57, 0.06, 0.024, 0.004)
  for (const wall of wallsFor(layout)) {
    const p = wallPose(wall)
    const { x, z, angle, length } = p
    const w = wall.thickness,
      h = heightOf(wall)
    box(table, wall.rubber ? rubber : alloy, x, h / 2, z, length + 0.0002, h, w).rotation.y = angle
    box(table, wall.rubber ? ivory : chrome, x, h, z, length + 0.0002, 0.002, w * 0.94).rotation.y =
      angle
    box(
      table,
      wall.rubber ? orange : rubber,
      x,
      h + 0.0012,
      z,
      length + 0.0002,
      0.001,
      w * 0.64,
    ).rotation.y = angle
    if (!wall.rubber && z < 0.25)
      box(table, light, x, h + 0.002, z, length + 0.0002, 0.001, w * 0.29).rotation.y = angle
    wire(overlay, new T.BoxGeometry(length + 0.0002, h, w).rotateY(angle), x, h / 2, z)
  }
  for (const [x, z] of dividerTipsFor(layout)) {
    mesh(
      table,
      new T.CylinderGeometry(tipRadius, tipRadius, railHeight, 24),
      alloy,
      x,
      railHeight / 2,
      z,
    )
    screw(table, x, railHeight + 0.001, z, tipRadius)
    wire(
      overlay,
      new T.CylinderGeometry(tipRadius, tipRadius, railHeight, 24),
      x,
      railHeight / 2,
      z,
    )
  }
  // Flush cover plates behind the orbit and under the return guides.
  for (const side of [-1, 1]) {
    const curve = side === 1 ? arch.slice(0, 33) : arch.slice(32).reverse()
    mesh(
      table,
      solid([...curve, [0, -0.535], [side * 0.267, -0.535], [side * 0.267, -0.27]], 0.038),
      casing,
    )
    for (let i = 0; i < 4; i++) {
      box(
        table,
        rubber,
        side * (0.215 + i * 0.009),
        0.038,
        -0.482,
        0.004,
        0.002,
        0.063,
      ).rotation.y = -side * 0.42
    }
    screw(table, side * 0.244, 0.039, -0.513)
    const pivot = pivots[side === 1 ? 1 : 0]
    const cover = lowerCover(side)
    mesh(table, solid(cover, 0.021), casing)
    for (let i = 0; i < 4; i++) {
      box(
        table,
        rubber,
        pivot + side * (-0.012 + i * 0.012),
        0.021,
        0.418,
        0.006,
        0.001,
        0.074,
        0.0004,
      ).rotation.y = side * 0.35
    }
    screw(table, cover[0][0] - side * 0.026, 0.022, 0.354)
  }
  box(table, casing, 0, 0.019, 0.507, 0.548, 0.048, 0.049, 0.005)
  box(table, alloy, 0, 0.043, 0.503, 0.531, 0.002, 0.026)
  box(table, rubber, 0, 0.045, 0.503, 0.52, 0.002, 0.022)
  for (const x of [-0.248, 0.248]) screw(table, x, 0.047, 0.503)
  for (let i = -2; i <= 2; i++)
    box(table, light, i * 0.012, 0.047, 0.503, 0.006, 0.001, 0.014).rotation.y = 0.4
  const updateHardware = hardware(table, body, overlay, layout)
  batch(table, body)

  const bats = pivots.map((x, i) => {
    const f = new T.Group(),
      side = i === 0 ? 1 : -1
    f.position.set(x, 0, pivotZ)
    const points = paddle(side)
    mesh(f, solid(points, 0.024), orange, 0, 0.001)
    const cap = mesh(f, solid(points, 0.003), ivory, side * 0.002, 0.025)
    cap.scale.set(0.95, 1, 0.76)
    screw(f, 0, 0.029, 0, 0.0058)
    box(f, rubber, side * 0.043, 0.028, 0.0, 0.047, 0.0006, 0.002)
    const debug = new T.Group()
    wire(debug, solid(points, 0.024), 0, 0.001)
    debug.position.copy(f.position)
    overlay.add(debug)
    scene.add(f)
    return { f, debug }
  })
  const ram = box(scene, orange, shooterX, 0.014, restZ, 0.034, 0.026, 0.012, 0.003)
  const ramWire = new T.Group()
  wire(ramWire, new T.BoxGeometry(0.034, 0.026, 0.012))
  overlay.add(ramWire)
  box(scene, chrome, shooterX, 0.014, 0.419, 0.009, 0.009, 0.132)
  const coils = Array.from(
    { length: 241 },
    (_, i) =>
      new T.Vector3(
        0.012 * Math.cos((i * Math.PI) / 10),
        0.012 * Math.sin((i * Math.PI) / 10),
        i / 240,
      ),
  )
  const spring = mesh(
    scene,
    new T.TubeGeometry(new T.CatmullRomCurve3(coils), 240, 0.0025, 8, false),
    chrome,
    shooterX,
    0.014,
    restZ,
  )
  const ball = mesh(scene, new T.SphereGeometry(radius, 48, 32), metal(0xf3f6ff, 0.83, 0.09))
  const halo = mesh(scene, new T.RingGeometry(0.016, 0.019, 40).rotateX(-Math.PI / 2), light)
  const lower = ink(0xffb35f)
  const rightRamp = ink(0x83b6ff)
  const ballWire = new T.Group()
  wire(ballWire, new T.SphereGeometry(radius, 12, 8))
  overlay.add(ballWire)
  const shadow = mesh(
    scene,
    new T.PlaneGeometry(0.055, 0.055).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: softShadow(), transparent: true, depthWrite: false }),
  )
  const path = new T.BufferGeometry()
  const vertices = new T.BufferAttribute(new Float32Array(50 * 3), 3).setUsage(T.DynamicDrawUsage)
  path.setAttribute('position', vertices)
  const trail = new T.Line(path, new T.LineBasicMaterial({ color: 0x6affe1 }))
  trail.frustumCulled = false
  const marker = mesh(scene, new T.RingGeometry(0.017, 0.018, 40).rotateX(-Math.PI / 2), amber)
  marker.visible = false
  function mark(x: number, z: number) {
    marker.visible = true
    marker.position.set(x, 0.00045, z)
  }
  scene.add(trail)

  const camera = new T.PerspectiveCamera(42, 1, 0.01, 10)
  const orbit = new OrbitControls(camera, canvas)
  orbit.minDistance = 0.24
  orbit.maxDistance = 3
  orbit.maxPolarAngle = Math.PI * 0.55
  orbit.enablePan = true
  let mode = 'table'
  function fit(next: string) {
    mode = next
    orbit.enabled = mode === 'orbit'
    if (orbit.enabled) {
      camera.clearViewOffset()
      return
    }
    camera.position.set(0, 1.45, mode === 'top' ? 0.001 : 1.02)
    orbit.target.set(0, 0, 0)
    orbit.update()
    camera.updateMatrixWorld()
    camera.zoom = 1
    camera.clearViewOffset()
    const bounds = new T.Box3()
    for (const x of [-0.292, 0.292])
      for (const y of [-0.077, 0.058])
        for (const z of [-0.56, 0.56]) {
          bounds.expandByPoint(new T.Vector3(x, y, z).project(camera))
        }
    const size = bounds.getSize(new T.Vector3())
    camera.zoom = Math.min(1.94 / size.x, 1.96 / size.y)
    const offset = bounds.getCenter(new T.Vector3()).y * camera.zoom
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    camera.setViewOffset(w, h, 0, (-offset * h) / 2, w, h)
  }
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    fit(mode)
    if (orbit.enabled) orbit.update()
  }
  new ResizeObserver(resize).observe(canvas)
  resize()
  function pick(e: PointerEvent) {
    const b = canvas.getBoundingClientRect()
    const pointer = new T.Vector2(
      ((e.clientX - b.left) / b.width) * 2 - 1,
      1 - ((e.clientY - b.top) / b.height) * 2,
    )
    const ray = new T.Raycaster()
    ray.setFromCamera(pointer, camera)
    return ray.ray.intersectPlane(new T.Plane(up, -radius), new T.Vector3())
  }
  function draw(frame: Frame, history: Frame[], debug: boolean) {
    updateHardware(frame)
    overlay.visible = debug
    ball.visible = shadow.visible = ballWire.visible = !frame.returning
    ball.position.copy(frame.position)
    halo.visible = false
    if (hasRoutedRamps(layout) && ball.visible) {
      const { x, y, z } = frame.position
      // Leave the lower cue visible through the perspective overlap of both rails.
      const inTunnel =
        layout === 'table' &&
        y < 0.021 &&
        x > tunnel.x - tunnel.half &&
        x < tunnel.x + tunnel.half &&
        z >= tunnel.end &&
        z <= tunnel.mouth
      const below =
        inTunnel ||
        (layout === 'crossover' &&
          y < lowerLimit &&
          routes.some(
            ({ bridge }, i) =>
              x > bridge.left &&
              x < bridge.right &&
              Math.abs(z - bridge.z) < (i ? bridge.half : 0.13),
          ))
      halo.visible =
        below ||
        y > lowerLimit ||
        (y > radius + 0.001 && (layout === 'table' ? nearSideRamp : nearBase)(x, z))
      const cue = below ? lower : frame.rightRamp ? rightRamp : light
      halo.material = cue
      halo.position.set(x, y, z)
      trail.material.color.copy(cue.color)
    }
    shadow.visible = ball.visible && ball.position.y >= radius - 0.002
    ball.quaternion.copy(frame.rotation)
    ballWire.position.copy(ball.position)
    shadow.position.set(
      ball.position.x + 0.003,
      Math.max(0.0003, ball.position.y - radius + 0.0003),
      ball.position.z + 0.004,
    )
    ram.position.z = restZ + frame.compression
    ramWire.position.copy(ram.position)
    spring.position.z = ram.position.z + 0.006
    spring.scale.z = 0.482 - spring.position.z
    bats.forEach(
      ({ f, debug }, i) => (f.rotation.y = debug.rotation.y = (i === 0 ? -1 : 1) * frame.angles[i]),
    )
    trail.visible = history.length > 1
    if (trail.visible) {
      history.forEach(({ position: p }, i) => vertices.setXYZ(i, p.x, p.y, p.z))
      vertices.needsUpdate = true
      path.setDrawRange(0, history.length)
    }
    renderer.render(scene, camera)
  }
  return { fit, pick, draw, orbit, mark }
}
