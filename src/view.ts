import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { deck, studio, softShadow } from './finish.ts'
import {
  paddle,
  pivots,
  pivotZ,
  walls,
  wallPose,
  arch,
  shooterX,
  restZ,
  radius,
  glass,
  heightOf,
  type Point,
} from './table.ts'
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
    const g: T.BufferGeometry = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry
    if (!byMaterial.has(child.material)) byMaterial.set(child.material, [])
    byMaterial.get(child.material)!.push(g.applyMatrix4(child.matrix))
  }
  for (const [mat, list] of byMaterial) mesh(dest, mergeGeometries(list), mat)
}

export function workshop(canvas: HTMLCanvasElement) {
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
  box(table, casing, 0, -0.039, 0, 0.578, 0.073, 1.115, 0.015)
  box(table, rubber, 0, -0.014, 0, 0.566, 0.027, 1.102, 0.01)
  mesh(
    body,
    new T.PlaneGeometry(0.56, 1.1).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: deck() }),
  )
  wire(overlay, new T.BoxGeometry(0.56, 0.02, 1.1), 0, -0.01, 0)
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
  for (const wall of walls) {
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
  // Flush cover plates behind the orbit and under the return guides.
  for (const side of [-1, 1]) {
    const curve = side === 1 ? arch.slice(0, 33) : arch.slice(32).reverse()
    mesh(
      table,
      solid([...curve, [0, -0.535], [side * 0.267, -0.535], [side * 0.267, -0.27]], 0.038),
      casing,
    )
    for (let i = 0; i < 4; i++) {
      box(table, rubber, side * (0.215 + i * 0.009), 0.038, -0.482, 0.004, 0.002, 0.063).rotation.y =
        -side * 0.42
    }
    screw(table, side * 0.244, 0.039, -0.513)
    const x = side === 1 ? 0.214 : -0.264
    const pivot = side === 1 ? 0.093 : -0.133
    mesh(
      table,
      solid(
        [
          [x, 0.278],
          [pivot, 0.363],
          [pivot - side * 0.07, 0.507],
          [x, 0.507],
        ],
        0.021,
      ),
      casing,
    )
    for (let i = 0; i < 6; i++) {
      box(
        table,
        rubber,
        pivot + side * (0.025 + i * 0.012),
        0.021,
        0.418,
        0.006,
        0.001,
        0.074,
        0.0004,
      ).rotation.y = side * 0.35
    }
    screw(table, x - side * 0.026, 0.022, 0.354)
  }
  box(table, casing, 0, 0.019, 0.507, 0.548, 0.048, 0.049, 0.005)
  box(table, alloy, 0, 0.043, 0.503, 0.531, 0.002, 0.026)
  box(table, rubber, 0, 0.045, 0.503, 0.52, 0.002, 0.022)
  for (const x of [-0.248, 0.248]) screw(table, x, 0.047, 0.503)
  for (let i = -2; i <= 2; i++)
    box(table, light, i * 0.012, 0.047, 0.503, 0.006, 0.001, 0.014).rotation.y = 0.4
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
      new T.Vector3(0.012 * Math.cos((i * Math.PI) / 10), 0.012 * Math.sin((i * Math.PI) / 10), i / 240),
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
    overlay.visible = debug
    ball.visible = shadow.visible = ballWire.visible = !frame.returning
    ball.position.copy(frame.position)
    ball.quaternion.copy(frame.rotation)
    ballWire.position.copy(ball.position)
    shadow.position.set(ball.position.x + 0.003, 0.0003, ball.position.z + 0.004)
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
