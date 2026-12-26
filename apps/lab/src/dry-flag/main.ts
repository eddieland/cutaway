import { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'

import { FixedClock, ResolutionGovernor } from '@cutaway/core'

import { createCastle } from './castle.ts'
import { breach } from './forecast.ts'
import { createLife, createSpray } from './life.ts'
import { createShore } from './shore.ts'
import { sky } from './sky.ts'
import { createSound } from './sound.ts'
import { Beach, BUDGET, HZ, PERIOD, SPACING, FLAG, WIDTH, HALF, OFFSHORE, sample } from './tide.ts'
import type { Tool } from './tide.ts'

import './style.css'

function get(id: string): HTMLElement {
    const el = document.querySelector<HTMLElement>(`#${id}`)
    if (!el) {
        throw new Error(id)
    }
    return el
}

const game = get('game')
const panorama = get('sky')
if (!(game instanceof HTMLCanvasElement && panorama instanceof HTMLCanvasElement)) {
    throw new TypeError('Canvas missing')
}
const renderer = new WebGLRenderer({ canvas: game, antialias: true })
const camera = new PerspectiveCamera(38, 1, 0.5, 320)
camera.name = 'dry-flag-camera'
const scene = new Scene()
scene.name = 'dry-flag'
const shore = createShore(scene)
const castle = createCastle(scene)
const life = createLife(scene)
const spray = createSpray(scene)
const sound = createSound()
const clock = new FixedClock(1 / (HZ * 2))
clock.maxStepsPerFrame = 8
const query = new URLSearchParams(location.search)
let seed = Number(query.get('seed') ?? 13) >>> 0
let beach = new Beach(seed)
let tool: Tool = 'dig'
let farewell = 0
let active = -1
let muted = false
let started = false
let waiting = true
let previousMs = 0
let dirty = true
const pointer = new Vector3(-200, 0, -200)
const target = new Vector3()
const ray = new Vector3()
const locationOfHint = new Vector3()
const sand = (x: number, z: number) => sample(beach.sand, x, z)
const water = (x: number, z: number) => sample(beach.water, x, z)

const tools = document.querySelectorAll<HTMLButtonElement>('[data-tool]')
const find = document.querySelector<HTMLButtonElement>('[data-tool="gift"]')
const supply = get('supply')
const fill = supply.querySelector('i')
const audioButton = get('audio')
const amount = get('amount')
const stock = get('stock')
const bonus = get('bonus')
const refill = get('refill')
const goal = get('goal')
const note = get('forecast-note')
const palm = document.querySelector<HTMLButtonElement>('[data-tool="pat"]')
const unit = get('unit')
const best = get('best')
const focus = get('focus')
const alarm = get('alarm')
const incoming = get('incoming')
const wave = get('wave')
const timer = get('timer')
const lesson = get('lesson')
const why = get('why')
const record = get('record')
const route = get('route')
const hint = get('hint')
const count = get('count')
const ending = get('ending')
const result = ending.querySelector('strong')
const dock = get('dock')

let explain = true
let high = 0
let previousBest = 0
try {
    explain = !localStorage.getItem('dry-flag-started')
    high = Number(localStorage.getItem('dry-flag-best')) || 0
} catch {
    // Private browsing can disable storage. Keep a session best in memory.
}
const lookout = new Worker(new URL('./lookout.worker.ts', import.meta.url), { type: 'module' })
let pending = false
let changed = true
let ready = false
let danger = false
let outpost = 0
let firstBeach = true
let lastCall = -1
let lastSecond = -1
let lastMove = -1
const shown = new Set<Tool>()
const marker = new Vector3()

// Coalesce drags into a single latest snapshot. Ignore stale replies after a reset or edit.
lookout.addEventListener('message', (event: MessageEvent<Float32Array>) => {
    pending = false
    if (!changed) {
        shore.forecast(event.data)
        danger = (event.data[FLAG] ?? 0) > 0.12
        ready = true
        if (explain && waiting && firstBeach) {
            positionNote()
        }
    }
})

function place(el: HTMLElement, x: number, y: number, z: number, offset = 0) {
    marker.set(x, y, z).project(camera)
    el.style.left = `${Math.max(32, Math.min(innerWidth - 32, ((marker.x + 1) * innerWidth) / 2))}px`
    el.style.top = `${((1 - marker.y) * innerHeight) / 2 + offset}px`
}

function teach(x: number, z: number) {
    if (tool === 'gift' || shown.has(tool)) {
        return
    }
    shown.add(tool)
    lesson.hidden = false
    lesson.className = tool
    place(lesson, x, sand(x, z) + water(x, z), z, -52)
    const bank = lesson.querySelector('#bank')
    const profile = {
        dig: 'M4 54H23Q50 99 77 54H96',
        heap: 'M4 73Q50 19 96 73',
        pat: 'M4 68L25 59H75L96 68',
    }
    bank?.setAttribute('d', profile[tool])
    for (const effect of lesson.getAnimations({ subtree: true })) {
        effect.cancel()
        effect.play()
    }
}

function finish() {
    const { path, reason } = breach(beach)
    if (result) {
        result.textContent = `${beach.score} dry ${beach.score === 1 ? 'wave' : 'waves'}`
    }
    record.textContent = `${beach.score > previousBest ? 'New best' : 'Best'} · ${high}`
    why.textContent = reason
    let trace = ''
    for (const i of path.toReversed()) {
        const x = (i % WIDTH) - HALF
        const z = Math.floor(i / WIDTH) - OFFSHORE
        marker.set(x, sand(x, z) + water(x, z), z).project(camera)
        const u = ((marker.x + 1) * innerWidth) / 2
        const v = ((1 - marker.y) * innerHeight) / 2
        if (!trace) {
            const circle = route.querySelector('circle')
            circle?.setAttribute('cx', String(u))
            circle?.setAttribute('cy', String(v))
        }
        trace += `${trace ? 'L' : 'M'}${u} ${v}`
    }
    for (const line of route.querySelectorAll('path')) {
        line.setAttribute('d', trace)
    }
    route.hidden = false
    lesson.hidden = true
}

// Point to a real sample of the foam edge outside the castle silhouette. In portrait
// the text sits below the gate, while in landscape it fits beside the castle.
function positionNote() {
    const wide = innerWidth > 950 || innerHeight < 540
    const x = wide ? 13 : -8
    const z = shore.limit[x + HALF] ?? 0
    marker.set(x, sand(x, z), z).project(camera)
    const u = ((marker.x + 1) * innerWidth) / 2
    const v = ((1 - marker.y) * innerHeight) / 2
    const center = wide ? Math.min(innerWidth - 164, u + 30) : innerWidth / 2
    const y = wide ? v + 39 : Math.min(innerHeight * 0.758, innerHeight - 176)
    note.style.left = `${center}px`
    note.style.top = `${y}px`
    note.style.setProperty('--pin', `${u - center}px`)
    note.style.setProperty('--length', `${Math.max(0, y - v)}px`)
}

function choose(next: Tool) {
    if (waiting && next === 'pat') {
        return
    }
    if (next === 'gift' && !beach.gift) {
        return
    }
    tool = next
    for (const b of tools) {
        b.setAttribute('aria-pressed', String(b.dataset['tool'] === next))
    }
}

function updateHud() {
    dirty = true
    changed = true
    if (beach.score > high) {
        high = beach.score
        try {
            localStorage.setItem('dry-flag-best', String(high))
        } catch {
            // The in-memory score is still available.
        }
    }
    best.textContent = String(high)
    count.textContent = String(beach.score)
    unit.textContent = beach.score === 1 ? 'dry wave' : 'dry waves'
    amount.textContent = `${beach.budget}/${BUDGET}`
    supply.setAttribute('aria-valuenow', String(beach.budget))
    if (fill) {
        fill.style.transform = `scaleX(${beach.budget / BUDGET})`
    }
    if (find) {
        find.hidden = !beach.gift
        if (beach.gift) {
            find.setAttribute('aria-label', `Place ${beach.gift}`)
            for (const path of find.querySelectorAll('path')) {
                path.style.display = path.id === beach.gift ? '' : 'none'
            }
        }
    }
}

function enable() {
    if (!started) {
        started = true
        sound.enable(!muted)
        audioButton.setAttribute('aria-pressed', String(!muted))
    }
}
function restart() {
    enable()
    seed++
    firstBeach = false
    waiting = true
    note.hidden = true
    if (palm) {
        palm.disabled = true
    }
    previousBest = high
    outpost = 1
    route.hidden = true
    lesson.hidden = true
    lastCall = -1
    lastSecond = -1
    bonus.hidden = true
    changed = true
    lastMove = -1
    danger = false
    ready = false
    beach = new Beach(seed)
    clock.reset()
    spray.reset()
    active = -1
    pointer.set(-200, 0, -200)
    farewell = 0
    dock.hidden = false
    ending.hidden = true
    choose('dig')
    updateHud()
}

get('again').addEventListener('click', restart)
get('reset').addEventListener('click', restart)
audioButton.addEventListener('click', () => {
    muted = started && !muted
    started = true
    sound.enable(!muted)
    audioButton.setAttribute('aria-pressed', String(!muted))
})
for (const b of tools) {
    b.addEventListener('click', () => {
        enable()
        const name = b.dataset['tool']
        if (name === 'dig' || name === 'pat' || name === 'heap' || name === 'gift') {
            choose(name)
        }
    })
}

document.addEventListener('visibilitychange', () => {
    previousMs = 0
    sound.enable(!document.hidden && started && !muted)
})
document.addEventListener('keydown', (e) => {
    if (e.repeat) {
        return
    }
    if (e.key === 'r' || (beach.lost && e.code === 'Space' && e.target === document.body)) {
        restart()
    }
    if (e.key === '1') {
        choose('dig')
    }
    if (e.key === '2') {
        choose('heap')
    }
    if (e.key === '3') {
        choose('pat')
    }
    if (e.key === '4') {
        choose('gift')
    }
})

let resolution = new ResolutionGovernor(1)
function resizeSurface() {
    const { ratio } = resolution
    renderer.setSize(innerWidth, innerHeight, false)
    renderer.setPixelRatio(ratio)
    renderer.setScissorTest(true)
    renderer.setScissor(0, 0, innerWidth, Math.ceil(innerHeight * 0.796))
    shore.size.set(renderer.domElement.width, renderer.domElement.height)
}
function fit() {
    const w = innerWidth
    const h = innerHeight
    const aspect = w / h
    const portrait = Math.max(0, Math.min(1, (1.15 - aspect) / 0.7))
    const distance = 51 + portrait * 13
    const angle = 0.73 + 0.164 * portrait
    const span = Math.max(37, 26 / aspect)
    camera.position.set(0, Math.sin(angle) * distance, Math.cos(angle) * distance)
    camera.lookAt(0, 0, 0)
    camera.fov = (Math.atan((0.5 * span) / distance) * 360) / Math.PI
    camera.setViewOffset(w, h, 0, -h * (0.196 - 0.039 * portrait), w, h)
    camera.updateMatrixWorld()
    if (note.hidden === false) {
        positionNote()
    }
    if (beach.lost) {
        finish()
    }
    const dpr = Math.min(2, devicePixelRatio, Math.sqrt(1550000 / (w * h)))
    resolution = new ResolutionGovernor(dpr, 1000 / 60, Math.min(1, Math.sqrt(245000 / (w * h))))
    resizeSurface()
    if (panorama instanceof HTMLCanvasElement) {
        sky(panorama, w, h, dpr)
    }
}

// Freeze the touched surface for one continuous stroke. A rising ridge would otherwise
// push the next brush sample toward the player, making a straight stroke zigzag.
const touched = new Float32Array(beach.sand.length)
function point(e: PointerEvent) {
    ray.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2, 0.5)
        .unproject(camera)
        .sub(camera.position)
    let previousGap = 0
    for (let y = 6; y >= -6; y -= 0.25) {
        pointer.copy(camera.position).addScaledVector(ray, (y - camera.position.y) / ray.y)
        const { x, z } = pointer
        const surface = active === -1 ? sand(x, z) + water(x, z) : sample(touched, x, z)
        const gap = y - surface
        if (gap <= 0) {
            if (previousGap > 0) {
                pointer.addScaledVector(ray, (-0.25 * gap) / ((previousGap - gap) * ray.y))
            }
            break
        }
        previousGap = gap
    }
    pointer.y = 0
}
function stroke() {
    if (!beach.dab(tool, target.x, target.z)) {
        return
    }
    const { x, z } = target
    spray.toss(clock.timeS, x, sand(x, z) + water(x, z) + (tool === 'dig' ? 1 : 0), z, tool === 'pat')
    if (waiting) {
        waiting = false
        note.hidden = true
        if (palm) {
            palm.disabled = false
        }
        if (explain) {
            explain = false
            try {
                localStorage.setItem('dry-flag-started', '1')
            } catch {
                // A restart still keeps the note dismissed in the current tab.
            }
        }
    }
    lastMove = clock.timeS
    teach(x, z)
    sound.pat(tool)
    if (tool === 'gift') {
        choose('dig')
        active = -1
    } else if (beach.budget === 0) {
        active = -1
    }
    updateHud()
}
function drag(e: PointerEvent) {
    if (active !== -1 && active !== e.pointerId) {
        return
    }
    point(e)
    if (active === e.pointerId) {
        let length = target.distanceTo(pointer)
        while (length >= SPACING && active === e.pointerId) {
            target.lerp(pointer, SPACING / length)
            stroke()
            length = target.distanceTo(pointer)
        }
    }
}
game.addEventListener('pointerdown', (e) => {
    if (active !== -1 || beach.lost || (!beach.budget && tool !== 'gift')) {
        return
    }
    enable()
    beach.lift()
    active = e.pointerId
    for (let i = 0; i < touched.length; i++) {
        touched[i] = (beach.sand[i] ?? 0) + (beach.water[i] ?? 0)
    }
    game.setPointerCapture(active)
    point(e)
    target.copy(pointer)
    stroke()
})
// Some browsers grant audio activation on touch release, after the first down.
game.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'mouse' && started && !muted) {
        sound.enable(true)
    }
})
game.addEventListener('pointermove', drag)
game.addEventListener('lostpointercapture', (e) => {
    if (active === e.pointerId) {
        active = -1
    }
})
game.addEventListener('pointerleave', () => {
    pointer.set(-200, 0, -200)
})

function signals(timeS: number) {
    const age = beach.tick / HZ
    const plan = !beach.lost && age < 4.6
    if (plan && !pending && changed && timeS - lastMove > 0.09) {
        changed = false
        pending = true
        lookout.postMessage(beach, [])
    }
    const approach = beach.score === 0 ? timeS - 0.65 : age - 0.25
    const run = Math.min(1, Math.max(0, approach * 1.23))
    note.hidden = !(waiting && firstBeach && explain && ready && run === 1)
    refill.hidden = waiting
    shore.travel.value = (1 - run) ** 2
    const fade = Math.min(1, run * 4, Math.max(0, (4.6 - age) * 1.6))
    shore.warning.value = plan && ready ? fade : 0
    const fear = !beach.lost && danger && ready && age < 6.2 ? 1 : 0
    bonus.hidden = beach.lost || beach.score === 0 || age > 1.05
    if (!bonus.hidden) {
        place(bonus, 2.1, 9.3, -0.45, -34 - age * 31)
        bonus.style.opacity = String(Math.min(1, (1.05 - age) * 4))
    }
    const intro = firstBeach && waiting
    goal.hidden = !intro
    focus.hidden = !intro && !fear
    alarm.hidden = !fear
    if (intro || fear) {
        place(focus, 1.95, 9.2, -0.45)
        focus.style.width = `${(innerWidth < 650 ? 102 : 156) * (1 + Math.sin(timeS * 8) * 0.09)}px`
        if (fear) {
            place(alarm, -1, 9.3, -0.45, -13 + 4 * Math.sin(timeS * 16))
        }
    }
    if (outpost < 1 && !beach.lost) {
        castle.outpost(outpost, sand(10, -13), sand(10, -13) + water(10, -13))
    } else {
        castle.outpost(1, 0, 0)
    }
    const topUp = Math.ceil((PERIOD - beach.tick) / HZ)
    if (topUp !== lastSecond) {
        lastSecond = topUp
        refill.textContent = `↻ ${topUp}s`
    }
    const countdown = Math.max(0, Math.ceil(4 - age))
    const call = beach.score * 10 + countdown
    incoming.hidden = waiting || beach.lost || age >= 5.4
    if (call !== lastCall) {
        lastCall = call
        wave.textContent = `Wave ${beach.score + 1}${beach.score ? ' ↑' : ''}`
        timer.textContent = countdown ? `${countdown}s` : ''
        incoming.animate([{ transform: 'translateY(7px) scale(.92)' }, { transform: 'none' }], { duration: 280 })
    }
    return Math.max(fear, !beach.lost && water(0, -3) > 0.09 ? 0.55 : 0)
}

function advance() {
    beach.step()
    if (beach.lost) {
        finish()
    }
}

function frame(ms: number) {
    const dt = previousMs ? (ms - previousMs) / 1000 : 0
    previousMs = ms
    if (resolution.update(dt * 1000)) {
        resizeSurface()
    }
    const steps = clock.beginFrame(dt)
    for (let i = 0; i < steps; i++) {
        clock.step()
        // Wind and surf keep moving while the player looks around. Only an accepted
        // shovel or bucket mark starts the tide and the ten-second sand budget.
        if (waiting || clock.tick % 2 !== 0) {
            continue
        }
        dirty ||= farewell < 1
        if (beach.lost) {
            farewell = Math.min(1, farewell + 1 / (HZ * 5))
            if (farewell >= 0.29) {
                ending.hidden = false
            }
            if (farewell >= 0.74) {
                route.hidden = true
            }
        } else {
            advance()
            if (outpost < 1 && (outpost > 0 || water(10, -13) > 0.12)) {
                outpost = Math.min(1, outpost + 1 / (HZ * 2.3))
            }
            if (beach.tick === 0) {
                ready = false
                danger = false
                updateHud()
                stock.animate([{ transform: 'scale(.88)' }, { transform: 'scale(1)' }], { duration: 400 })
                fill?.animate([{ filter: 'brightness(2)' }, { filter: 'none' }], { duration: 600 })
                count.animate([{ transform: 'scale(1.6)' }, { transform: 'scale(1)' }], {
                    duration: 460,
                    easing: 'ease-out',
                })
            }
            if (dock.hidden !== beach.lost) {
                dock.hidden = beach.lost
            }
        }
    }
    const timeS = clock.timeS
    const fear = signals(timeS)
    const showHint = firstBeach && waiting && tool === 'dig' && timeS > 1 && timeS < 2.94
    if (hint.hidden === showHint) {
        hint.hidden = !showHint
    }
    if (showHint) {
        const t = (timeS - 1) / 1.94
        const x = -12 + 8 * t
        const z = -11 + 2 * t
        locationOfHint.set(x, sand(x, z), z).project(camera)
        hint.style.transform = `translate(${((locationOfHint.x + 1) * innerWidth) / 2 - 17}px,
            ${((1 - locationOfHint.y) * innerHeight) / 2 - 3}px) rotate(-15deg)`
        hint.style.opacity = String(Math.min(1, Math.sin(t * Math.PI) * 3))
        shore.brush.set(x, z, 1 + Math.sin(t * Math.PI))
    } else {
        const canAct = tool === 'gift' || beach.budget > 0
        shore.brush.set(pointer.x, pointer.z, !beach.lost && canAct ? 0.8 : 0)
    }
    shore.draw(beach, timeS, farewell, dirty)
    dirty = false
    castle.draw(timeS, 0.29, farewell, fear)
    life(timeS, sand, water, pointer.x, pointer.z, farewell, beach.gifts)
    spray.draw(timeS)
    sound.update(timeS, beach.surf, beach.hiss, farewell)
    renderer.render(scene, camera)
    requestAnimationFrame(frame)
}

addEventListener('resize', fit)
fit()
previousBest = high
updateHud()
requestAnimationFrame(frame)
