import { PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'

import { FixedClock, ResolutionGovernor } from '@cutaway/core'

import { createCastle } from './castle.ts'
import { createLife, createSpray } from './life.ts'
import { createShore } from './shore.ts'
import { sky } from './sky.ts'
import { createSound } from './sound.ts'
import { Beach, BUDGET, HZ, PERIOD, SPACING, sample } from './tide.ts'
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
let acted = false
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
const refill = get('refill')
const hint = get('hint')
const count = get('count')
const ending = get('ending')
const result = ending.querySelector('strong')
const dock = get('dock')

function choose(next: Tool) {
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
    count.textContent = String(beach.score)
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
    acted = true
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

function frame(ms: number) {
    const dt = previousMs ? (ms - previousMs) / 1000 : 0
    previousMs = ms
    if (resolution.update(dt * 1000)) {
        resizeSurface()
    }
    const steps = clock.beginFrame(dt)
    for (let i = 0; i < steps; i++) {
        clock.step()
        if (clock.tick % 2 !== 0) {
            continue
        }
        dirty ||= farewell < 1
        if (beach.lost) {
            farewell = Math.min(1, farewell + 1 / (HZ * 5))
            if (farewell >= 0.76 && ending.hidden === true) {
                if (result) {
                    result.textContent = `${beach.score} ${beach.score === 1 ? 'wave' : 'waves'}`
                }
                ending.hidden = false
            }
        } else {
            beach.step()
            if (beach.tick === 0) {
                updateHud()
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
    if (steps > 0 && !beach.lost) {
        refill.style.transform = `scaleX(${beach.tick / PERIOD})`
    }
    const showHint = !acted && timeS < 3.8
    if (hint.hidden === showHint) {
        hint.hidden = !showHint
    }
    if (showHint) {
        const t = (timeS % 1.92) / 1.92
        const x = -12 + 8 * t
        const z = -11 + 2 * t
        locationOfHint.set(x, sand(x, z), z).project(camera)
        hint.style.transform = `translate(${((locationOfHint.x + 1) * innerWidth) / 2 - 17}px,
            ${((1 - locationOfHint.y) * innerHeight) / 2 - 3}px) rotate(-15deg)`
        hint.style.opacity = String(Math.min(1, Math.sin(t * Math.PI) * 3))
        shore.brush.set(x, z, 1 + Math.sin(t * Math.PI))
    } else {
        const ready = tool === 'gift' || beach.budget > 0
        shore.brush.set(pointer.x, pointer.z, !beach.lost && ready ? 0.8 : 0)
    }
    shore.draw(beach, timeS, farewell, dirty)
    dirty = false
    castle(timeS, 0.29, farewell)
    life(timeS, sand, water, pointer.x, pointer.z, farewell, beach.gifts)
    spray.draw(timeS)
    sound.update(timeS, beach.surf, beach.hiss, farewell)
    renderer.render(scene, camera)
    requestAnimationFrame(frame)
}

addEventListener('resize', fit)
fit()
updateHud()
requestAnimationFrame(frame)
