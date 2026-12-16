import './style.css'
import R from '@dimforge/rapier3d-compat'
import { Machine, defaults, dt, type Frame } from './physics.ts'
import { stroke, radius, labFor, type Layout } from './table.ts'
import { workshop } from './view.ts'
import { TableGame } from './game.ts'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const button = (id: string) => el<HTMLButtonElement>(id)
const toggle = (id: string) => el<HTMLInputElement>(id).checked
const message = el('message')

async function start() {
  await R.init()
  const requested = new URLSearchParams(location.search).get('lab')
  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-layout]')) {
    const url = new URL(location.href)
    url.searchParams.set('lab', link.dataset.layout!)
    link.href = url.href
  }
  const layout: Layout =
    requested === 'devices' ||
    requested === 'returns' ||
    requested === 'workshop' ||
    requested === 'crossover'
      ? requested
      : 'table'
  const game = layout === 'table' ? new TableGame() : undefined
  const phase =
    layout === 'table'
      ? 'Table Playtest'
      : layout === 'crossover'
        ? 'Crossover · Phase 3'
        : 'Mechanisms · Phase 2'
  document.body.classList.toggle('game', Boolean(game))
  el('gamePanel').hidden = el('tableGuide').hidden = !game
  if (game) {
    el('resetLabel').textContent = 'Restart'
    button('reset').title = 'Restart game (R)'
    button('reset').setAttribute('aria-label', 'Restart game')
  }
  document.title = 'Night Shift · ' + phase
  el('phase').textContent = phase
  el('guide').hidden = layout !== 'crossover'
  document.querySelector('[data-layout="' + layout + '"]')!.setAttribute('aria-current', 'page')
  const sim = game?.machine ?? new Machine(layout)
  const gameMeter = game ? el('gameMeter') : null
  const ballNumber = game ? el('ballNumber') : null
  const gameState = game ? el('gameState') : null
  const gameCharge = game ? el('gameCharge') : null
  const canvas = el<HTMLCanvasElement>('scene')
  const view = workshop(canvas, layout)
  const graph = el<HTMLCanvasElement>('graph').getContext('2d')!
  let paused = false,
    placing = false,
    camera = 'table',
    rate = 1
  let playback: number | null = null
  let history: Frame[] = []
  let notice = '',
    expiry = 0
  let point = { x: -0.02, z: 0.12 }
  let volume: AudioContext | undefined
  const keys = new Set<string>()
  const touches = new Map<number, string>()
  const shot = { speed: 2, angle: 0 }

  function sound(frequency: number, gain: number) {
    if (!volume || volume.state !== 'running') return
    const osc = volume.createOscillator(),
      envelope = volume.createGain()
    const t = volume.currentTime
    osc.frequency.setValueAtTime(frequency, t)
    osc.frequency.exponentialRampToValueAtTime(frequency * 0.35, t + 0.055)
    envelope.gain.setValueAtTime(gain, t)
    envelope.gain.exponentialRampToValueAtTime(0.0001, t + 0.06)
    osc.connect(envelope).connect(volume.destination)
    osc.start()
    osc.stop(t + 0.065)
  }
  function notify(text: string) {
    notice = text
    expiry = performance.now() + 1500
  }
  function controls() {
    const active = new Set([...Array.from(keys, (k) => bindings[k] ?? k), ...touches.values()])
    for (const key of document.querySelectorAll<HTMLElement>('[data-key]')) {
      key.classList.toggle('active', active.has(key.dataset.key!))
    }
    if (paused || playback !== null || placing) return
    if ((active.has('KeyA') && !sim.held[0]) || (active.has('KeyL') && !sim.held[1]))
      sound(238, 0.055)
    sim.held[0] = active.has('KeyA')
    sim.held[1] = active.has('KeyL')
    sim.pulling = active.has('Space') && (!game || game.state === 'Ready to launch')
  }
  function release() {
    keys.clear()
    touches.clear()
    sim.release()
    controls()
  }
  function setPlacement(on: boolean) {
    placing = on
    view.orbit.enabled = camera === 'orbit' && !placing
    canvas.style.cursor = placing ? 'crosshair' : ''
    button('place').textContent = on ? 'Cancel placement' : '＋ Place ball'
    button('place').setAttribute('aria-pressed', String(on))
    release()
  }
  function reset() {
    playback = null
    setPlacement(false)
    if (game) game.restart()
    else sim.serve()
    history = []
    paused = false
    expiry = 0
  }
  function pause() {
    paused = !paused
    release()
  }
  button('reset').onclick = button('restartGame').onclick = reset
  button('pause').onclick = pause
  button('replay').onclick = () => {
    playback = playback === null ? 0 : null
    setPlacement(false)
    paused = false
  }
  function enableSound() {
    if (!volume && window.AudioContext) volume = new AudioContext()
    if (volume?.state === 'suspended') void volume.resume()
  }
  const bindings: Record<string, string> = {
    ShiftLeft: 'KeyA',
    ShiftRight: 'KeyL',
    ArrowLeft: 'KeyA',
    ArrowRight: 'KeyL',
  }
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return
    if (e.target instanceof HTMLInputElement && e.code.startsWith('Arrow')) return
    const code = bindings[e.code] ?? e.code
    if (!['KeyA', 'KeyL', 'Space', 'KeyP', 'KeyR', 'Escape'].includes(code)) return
    e.preventDefault()
    if (e.repeat) return
    enableSound()
    if (code === 'KeyP') pause()
    else if (code === 'KeyR') reset()
    else if (code === 'Escape') {
      playback = null
      setPlacement(false)
    } else {
      keys.add(e.code)
      controls()
    }
  })
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code)
    controls()
  })
  for (const b of document.querySelectorAll<HTMLButtonElement>('#touch button')) {
    b.onpointerdown = (e) => {
      e.preventDefault()
      enableSound()
      b.setPointerCapture(e.pointerId)
      touches.set(e.pointerId, b.dataset.key!)
      controls()
    }
    b.onlostpointercapture = (e) => {
      touches.delete(e.pointerId)
      controls()
    }
  }
  window.addEventListener('blur', () => {
    release()
    paused = true
  })
  function choose(parent: string, b: HTMLButtonElement) {
    for (const child of el(parent).children) child.setAttribute('aria-pressed', String(child === b))
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-view]')) {
    b.onclick = () => {
      camera = b.dataset.view!
      choose('views', b)
      view.fit(camera)
      el('orbitHelp').hidden = camera !== 'orbit'
      setPlacement(false)
    }
  }
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-rate]')) {
    b.onclick = () => {
      rate = Number(b.dataset.rate)
      choose('rates', b)
    }
  }

  button('place').onclick = () => {
    playback = null
    expiry = 0
    setPlacement(!placing)
  }
  function launch(test: boolean) {
    playback = null
    setPlacement(false)
    history = []
    const a = (shot.angle * Math.PI) / 180
    const speed = test ? shot.speed : 0
    sim.place(point.x, point.z, speed * Math.sin(a), -speed * Math.cos(a))
    if (test) paused = false
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!placing) return
    const p = view.pick(e)
    if (!p || !sim.canPlace(p.x, p.z)) {
      notify('Choose open playfield')
      return
    }
    point = { x: p.x, z: p.z }
    view.mark(p.x, p.z)
    button('fire').textContent = 'Fire from marked point'
    launch(false)
  })
  button('fire').onclick = () => launch(true)

  if (layout !== 'table') {
    const { title, first, second, shots } = labFor(layout)
    el('labTitle').textContent = title
    el('metric1').textContent = first
    el('metric2').textContent = second
    for (const {
      id,
      preset: [label, x, z, vx, vz],
    } of shots) {
      const b = document.createElement('button')
      b.dataset.shot = id
      b.textContent = label
      el('presets').append(b)
      b.onclick = () => {
        enableSound()
        playback = null
        paused = false
        expiry = 0
        history = []
        setPlacement(false)
        sim.place(x, z, vx, vz)
        if (matchMedia('(max-width:760px)').matches) window.scrollTo(0, 0)
      }
    }
  }

  const refresh: (() => void)[] = []
  function slider<T extends Record<string, number>>(
    parent: string,
    obj: T,
    key: keyof T & string,
    name: string,
    min: number,
    max: number,
    step: number,
    unit: string,
  ) {
    const row = document.createElement('div')
    row.className = 'slider'
    row.innerHTML =
      '<label for="' +
      parent +
      '-' +
      key +
      '">' +
      name +
      '<output></output></label><input type="range" id="' +
      parent +
      '-' +
      key +
      '">'
    const input = row.querySelector('input')!
    Object.assign(input, { min, max, step })
    el(parent).append(row)
    const update = () => {
      input.value = String(obj[key])
      row.querySelector('output')!.value = obj[key] + unit
    }
    input.oninput = () => {
      Object.assign(obj, { [key]: Number(input.value) })
      if (parent === 'tuning') sim.tune()
      update()
    }
    update()
    refresh.push(update)
  }
  slider('shotInputs', shot, 'speed', 'Speed', 0.1, 6, 0.1, ' m/s')
  slider('shotInputs', shot, 'angle', 'Angle from up', -180, 180, 1, '°')
  slider('tuning', sim.settings, 'slope', 'Table slope', 3, 12, 0.5, '°')
  slider('tuning', sim.settings, 'gravity', 'Gravity', 3, 15, 0.01, ' m/s²')
  slider('tuning', sim.settings, 'friction', 'Surface friction', 0, 0.32, 0.01, '')
  slider('tuning', sim.settings, 'bounce', 'Rubber rebound', 0.1, 1, 0.01, '')
  slider('tuning', sim.settings, 'power', 'Flipper strength', 0.5, 1.6, 0.05, '×')
  button('defaults').onclick = () => {
    Object.assign(sim.settings, defaults)
    sim.tune()
    refresh.forEach((f) => f())
  }
  function plot(end: number) {
    graph.clearRect(0, 0, 480, 112)
    graph.beginPath()
    for (let x = 0; x <= 480; x += 48) {
      graph.moveTo(x, 0)
      graph.lineTo(x, 112)
    }
    for (let y = 0; y < 112; y += 28) {
      graph.moveTo(0, y)
      graph.lineTo(480, y)
    }
    graph.strokeStyle = '#273640'
    graph.lineWidth = 1
    graph.stroke()
    graph.beginPath()
    for (let i = 0; i <= 480; i++) {
      const f = history[end - 480 + i]
      graph.lineTo(i, 109 - (f && !f.returning ? Math.min(105, f.speed * 19) : 0))
    }
    graph.lineWidth = 3
    graph.strokeStyle = '#6cf9d7'
    graph.stroke()
  }
  let last = performance.now(),
    acc = 0,
    ui = 0
  function animate(now: number) {
    const elapsed = Math.min((now - last) * 0.001, 0.1) * rate
    last = now
    if (!paused && !placing) {
      if (playback !== null) {
        playback += elapsed / (dt * 2)
        if (playback >= history.length) playback = null
      } else {
        acc += elapsed
        while (acc >= dt) {
          const events = game ? game.step() : sim.step()
          for (const event of events)
            sound(
              event.toLowerCase().endsWith('ramp return')
                ? 1550
                : event.startsWith('Pop')
                  ? 880
                  : event.endsWith('sling')
                    ? 310
                    : 1130,
              0.055,
            )
          if (!events.length && sim.impact > 0.45)
            sound(360 + sim.impact * 70, Math.min(0.08, sim.impact * 0.026))
          if (sim.ticks % 2 === 0) {
            history.push(sim.frame())
            if (history.length > 960) history.shift()
          }
          acc -= dt
        }
      }
    }
    const idx = playback === null ? history.length - 1 : Math.floor(playback)
    const frame = playback === null ? sim.frame() : history[idx]
    const tail: Frame[] = []
    if (toggle('trail') && !frame.returning) {
      for (let i = idx; i >= 0 && i > idx - 50 && !history[i].returning; i--) tail.push(history[i])
    }
    view.draw(frame, tail, toggle('debug'))
    if (now - ui > 40) {
      ui = now
      if (game && ballNumber && gameState && gameCharge && gameMeter) {
        const number = game.ballNumber + ' of 3'
        if (ballNumber.textContent !== number) ballNumber.textContent = number
        if (gameState.textContent !== game.state) gameState.textContent = game.state
        gameCharge.textContent = gameMeter.style.width =
          Math.round((frame.compression / stroke) * 100) + '%'
      } else {
        el('speed').textContent = frame.returning ? '0.00' : frame.speed.toFixed(2)
        el('rpm').textContent = (frame.returning ? 0 : Math.round(frame.rpm)) + ' rpm'
        el('contact').textContent = frame.recent
        el('drops').textContent =
          layout === 'devices'
            ? Math.round((frame.spinnerSpeed * 30) / Math.PI) + ' rpm'
            : layout === 'returns' || layout === 'crossover'
              ? Math.max(0, Math.round((frame.position.y - radius) * 1000)) + ' mm'
              : frame.dropped.filter(Boolean).length + ' / ' + frame.dropped.length
        el('loops').textContent = layout === 'devices' ? frame.scoop : String(frame.loops)
        el('drains').textContent = String(frame.drains)
        el('charge').textContent = el('meter').style.width =
          Math.round((frame.compression / stroke) * 100) + '%'
        plot(idx)
      }
      el('status').textContent = paused
        ? 'Paused'
        : placing
          ? 'Placing'
          : playback !== null
            ? 'Replay'
            : (game?.state ?? 'Live')
      button('pause').textContent = paused ? '▶' : 'Ⅱ'
      button('pause').setAttribute('aria-label', paused ? 'Resume' : 'Pause')
      button('replay').disabled = history.length < 2
      button('replay').textContent = playback === null ? '↶ Replay' : 'Exit replay'
      message.textContent =
        now < expiry
          ? notice
          : placing
            ? 'Click the playfield'
            : paused
              ? 'Paused · P to resume'
              : game?.state === 'Game over'
                ? 'Game over · R to restart'
                : frame.returning
                  ? 'Returning ball'
                  : ''
    }
    requestAnimationFrame(animate)
  }
  requestAnimationFrame(animate)
}

start().catch((error) => {
  message.textContent = 'Unable to start the workshop. Check WebGL 2 support and reload.'
  console.error(error)
})
