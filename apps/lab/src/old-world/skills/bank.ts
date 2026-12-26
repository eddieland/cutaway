import { figure, fragments, pose, tools } from '../actors.ts'
import { icon, text } from '../art.ts'
import { Lights } from '../lights.ts'
import { clamp } from '../mesh.ts'
import { impact, Rig, period } from '../motion.ts'
import { renderer, View } from '../renderer.ts'
import type { Batch } from '../renderer.ts'
import { Splats } from '../splats.ts'
import { tree } from '../wild.ts'
import { thing } from '../world.ts'
import { workshop } from './knock.ts'
import { bank, bead, cap, pole, span } from './wharf.ts'

function find<T extends HTMLElement>(selector: string, kind: new () => T) {
    const el = document.querySelector<T>(selector)
    if (!(el instanceof kind)) {
        throw new TypeError(selector)
    }
    return el
}
const canvas = find('#land', HTMLCanvasElement)
const ink = find('#ink', HTMLCanvasElement)
function brush(surface: HTMLCanvasElement) {
    const pen = surface.getContext('2d')
    if (!pen) {
        throw new Error('No ink')
    }
    return pen
}
const c = brush(ink)
const heading = find('h1', HTMLElement)
const detail = find('p', HTMLElement)
const bag = find('#bag', HTMLElement)
const act = find('#act', HTMLButtonElement)
const other = find('#other', HTMLButtonElement)
const spot = find('#spot', HTMLButtonElement)
const sound = find('#sound', HTMLButtonElement)
const speaker = document.createElement('canvas')
speaker.width = speaker.height = 30
sound.append(speaker)
const audio = workshop()
function volume(muted: boolean) {
    const pen = brush(speaker)
    pen.clearRect(0, 0, 30, 30)
    icon(pen, 3, 14, 14)
    if (muted) {
        for (let i = 0; i < 24; i++) {
            pen.fillStyle = '#f4421e'
            pen.fillRect(24 - i, i + 2, 4, 4)
        }
    }
    sound.setAttribute('aria-label', muted ? 'Enable sound' : 'Mute sound')
}
volume(false)
sound.addEventListener('click', () => volume(audio.toggle()))

const view = new View()
const gpu = renderer(canvas, view)
const ground = gpu.upload(bank())
const capMesh = gpu.upload(cap(), 1)
const deck = gpu.upload(span(), 1)
const beadMesh = gpu.upload(bead(), 5)
const staff = gpu.upload(pole(true), 1)
const stick = gpu.upload(pole(false), 1)
const willows = gpu.upload(tree(3, false), 12)
const hero = gpu.upload(figure(3, true), 1)
const nell = gpu.upload(figure(1, true), 1)
const hands = gpu.upload(tools(), 1)
const flakes = gpu.upload(fragments(1), 2)
const sparks = gpu.upload(fragments(4), 2)
const rig = new Rig()
const lights = new Lights()
const marks = new Splats()
const sap = thing(-1.6, 0.15, 1, 1, 1, 'Cap', '', '')
const wood = thing(0.98, 0.27, 1.94, 1, 1, 'Pole', '', '')
const half = Math.PI * 0.5
const ease = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v))
const beats = 6
const swing = period * 1.18
type Stage = 'ready' | 'cut' | 'sap' | 'bind' | 'pole' | 'raise' | 'lodge' | 'bank'
let stage: Stage = 'ready'
let time = 0
let start = 0
let before = -1
let hits = 0
let caught = false
let sold = false
let lift = 0
let follow = 0
let tilt = 0
let phase = 0
let travel = 0
let playerRow = 0
let nellRow = 0
let heroX = 0
let heroZ = 0
let heroAngle = 0
let nellX = 0
let nellZ = 0
let nellAngle = 0
let tool = 0
let opened = false
let lastHit = -10
let lastTool = 0
let beatWindow = false
let swish = -1
let passed = 0
const sides = [-1, 1]
let lastLabel = ''
function resize() {
    canvas.width = ink.width = view.width = innerWidth
    canvas.height = ink.height = view.height = innerHeight
    lastLabel = ''
    view.f = Math.min(innerWidth * 1.16, innerHeight * 0.95)
}
resize()
globalThis.addEventListener('resize', resize)
function prompt(title: string, note: string, action: string, alt = '') {
    heading.textContent = title
    detail.textContent = note
    act.disabled = !action
    act.textContent = action || (stage === 'bind' ? 'Binding…' : stage === 'cut' ? 'Cutting…' : 'Lifting…')
    other.hidden = !alt
    other.textContent = alt
}
function show() {
    const extra = caught ? '2' : '1'
    bag.textContent =
        stage === 'ready' || stage === 'cut'
            ? 'Sap 0'
            : stage === 'sap' || stage === 'bind'
              ? `Sap ${extra}`
              : stage === 'pole'
                ? 'Waxed pole 1'
                : (caught ? 'Sap 1 · ' : '') + (sold ? '18 coins' : 'Pole set')
    switch (stage) {
        case 'ready': {
            prompt('The sleeping cap', 'Sap from the stem will seal a pole for the crossing.', 'Cut for sap')
            break
        }
        case 'cut': {
            if (caught) {
                prompt('A second drop', 'Caught it. The last cut will free the first.', '')
            } else if (beatWindow) {
                prompt('A bead of gold', 'Catch it for extra sap. One drop is already yours.', 'Catch the bead')
            } else {
                prompt('Under the cap', 'Two echoes. Watch the sap beneath the cap.', '')
            }
            break
        }
        case 'sap': {
            prompt(
                caught ? 'Two drops of sap' : 'One drop of sap',
                'Rub one drop into the ash pole on the bench.',
                'Wax the pole',
            )
            break
        }
        case 'bind': {
            prompt('Binding the pole', 'Set the cord while the wax is warm.', '')
            break
        }
        case 'pole': {
            prompt('One waxed pole', 'Prop up the sunken walk or sell the pole to Nell.', 'Use pole', 'Sell · 18 coins')
            break
        }
        case 'raise': {
            prompt(sold ? 'Nell buys the pole' : 'Your pole bites', 'The boards are coming up out of the river.', '')
            break
        }
        case 'lodge': {
            prompt('Lantern lodge', 'The low walk holds. Only three rungs left up there.', 'Look back', 'Cut again')
            break
        }
        case 'bank': {
            prompt(
                'The crossing stands',
                sold
                    ? 'Nell set your pole. The old walk is dry again.'
                    : 'Nell can cross now. Your pole is still holding.',
                'See the lodge',
                'Cut again',
            )
            break
        }
    }
}
function enter(next: Stage) {
    start = time
    stage = next
    hits = 0
    swish = -1
    beatWindow = false
    show()
}
function choose(second: boolean) {
    audio.unlock()
    switch (stage) {
        case 'ready': {
            enter('cut')
            break
        }
        case 'cut': {
            if (beatWindow && !caught) {
                caught = true
                audio.sound(1140, 0.11, 0.19)
                audio.sound(1790, 0.055, 0.34, false, 0.05)
                show()
            }
            break
        }
        case 'sap': {
            enter('bind')
            break
        }
        case 'pole': {
            sold = second
            if (sold) {
                audio.sound(2400, 0.08, 0.32)
                audio.sound(2010, 0.066, 0.29, false, 0.08)
            }
            enter('raise')
            break
        }
        case 'lodge':
        case 'bank': {
            if (second) {
                location.reload()
            } else {
                enter(stage === 'lodge' ? 'bank' : 'lodge')
            }
            break
        }
        case 'bind':
        case 'raise': {
            break
        }
    }
}
act.addEventListener('click', () => choose(false))
other.addEventListener('click', () => choose(true))
spot.addEventListener('click', () => choose(stage === 'pole' && lastLabel === 'Sell to Nell'))
show()

function strike(elapsed: number, cutting: boolean) {
    const duration = cutting ? swing : period
    const count = cutting ? beats : 4
    const turn = elapsed / duration
    const index = Math.floor(turn)
    if (index >= count) {
        enter(cutting ? 'sap' : 'pole')
        return
    }
    phase = turn - index
    tool = cutting ? 1 : 5
    if (swish !== index && phase >= 0.19) {
        swish = index
        audio.sound(770, 0.13, 0.24, true)
    }
    if (hits === index && phase >= impact) {
        hits++
        lastHit = time
        lastTool = tool
        audio.knock(cutting, hits, hits === count)
        if (cutting && hits === 2) {
            audio.sound(980, 0.09, 0.3, false, 0.11)
            audio.sound(1680, 0.08, 0.46, false, 0.34)
        }
        if (cutting && (hits === 2 || hits === 5)) {
            beatWindow = hits === 2
            show()
        }
        if (hits === count) {
            marks.add(cutting ? sap : wood, cutting && caught ? 2 : 1, time, cutting && caught)
        }
    }
}
function update(dt: number) {
    const age = time - start
    tool = 0
    const moving = stage === 'bind' || stage === 'raise'
    travel = moving ? ease(age / 1.18) : 0
    if (stage === 'cut') {
        strike(age, true)
    }
    if (stage === 'bind' && age >= 1.18) {
        strike(age - 1.18, false)
    }
    if (stage === 'raise') {
        lift = ease((age - 1.18) / 1.9)
        if (!opened && lift > 0) {
            opened = true
            audio.sound(260, 0.4, 0.48, true)
            audio.sound(112, 0.09, 0.6)
        }
        if (lift === 1 && !passed) {
            passed = time
            audio.knock(true, 1, true)
        }
        if (age > 6.15) {
            enter('lodge')
        }
    }
    const cross = passed ? ease((time - passed) / 2.72) : 0
    const close = stage === 'bank' ? 0 : passed ? ease((time - passed + 0.4) / 3) : 0
    follow += clamp(close - follow, -dt * 0.66, dt * 0.66)
    const binding = stage === 'bind' ? travel : stage === 'pole' || opened || stage === 'raise' ? 1 : 0
    const walk = stage === 'raise' ? travel : opened ? 1 : 0
    heroX = -0.54 + 0.44 * binding + 0.45 * walk
    heroZ = 0.94 + 0.99 * binding - 1.77 * walk
    heroAngle = binding < 1 ? -1.83 + 4.1 * binding : half + walk * half
    if (!sold) {
        heroZ -= 4.27 * cross
    }
    nellX = 2.08 - 1.08 * walk
    nellZ = 0.26 - 4.72 * cross
    nellAngle = -1.22 - 1.92 * walk
    const stride = moving ? Math.sin(Math.PI * 6 * travel) * Math.sin(travel * Math.PI) * 0.58 : 0
    const steps = Math.sin(Math.PI * 10 * cross) * Math.sin(Math.PI * cross) * 0.63
    rig.count = 0
    const step = stride + (sold ? 0 : steps)
    playerRow = rig.pose(step, -step, step, tool, phase, time, 0, Math.abs(step))
    const gait = steps + stride * walk
    nellRow = rig.pose(gait, -gait, gait, 0, 0, time + 1, 0, Math.abs(gait))
    gpu.uploadRig(rig)
    tilt = Math.sin((time - lastHit) * 30) * clamp(1 - (time - lastHit) * 3.9) * 0.042
    view.orbit(
        -0.15 + follow * 0.9,
        1.36 + follow * 0.2,
        0.8 - follow * 4.97,
        -0.06 + follow * 0.24,
        0.47 - follow * 0.23,
        7.15 - follow * 1.13,
    )
}
function item(batch: Batch, x: number, y: number, z: number, yaw = 0, scale = 1, roll = 0, age = 0) {
    const i = batch.size++ * 12
    const d = batch.data
    d[i] = x
    d[i + 1] = y
    d[i + 2] = z
    d[i + 3] = yaw
    d[i + 4] = scale
    d[i + 5] = roll
    d[i + 6] = 1
    d[i + 7] = age
}
function draw(depth: boolean) {
    const day = 0.83
    gpu.begin(time, day, -0.46, 7, depth, 1)
    if (!depth) {
        lights.count = 0
        lights.add(view, -1.34, 1.08, 1.22, beatWindow && !caught ? 1.92 : 0.61)
        lights.add(view, 2.93, 1.84, 2.91, 0.68)
        lights.add(view, -1.25, 3.64, -5.44, 0.9)
        gpu.illuminate(lights, 0, 1)
    }
    gpu.draw(ground)
    for (const side of sides) {
        for (let i = 0; i < 5; i++) {
            item(willows, side * (4.72 + i * 2.1), -0.63, -8.97 + Math.sin(i * 5) * 1.78, i * 3.25, 1 + (i % 3) * 0.24)
        }
        item(willows, side * 5.35, -0.32, 0.14, side * 2.1, 1.2)
    }
    gpu.draw(willows, 2)
    item(capMesh, -2.31, 0, 0.54, 0, 1 + 0.008 * Math.sin(time * 2), lastTool === 1 ? tilt : 0)
    gpu.draw(capMesh, 2)
    item(deck, 0.7, -0.01, -0.54, half, 1, (1 - lift) * 0.29)
    gpu.draw(deck, 2)
    const wax = stage === 'pole' || stage === 'raise' || opened
    const upright = stage === 'raise' ? travel : opened ? 1 : 0
    const post = wax ? staff : stick
    item(
        post,
        1 + 0.54 * upright,
        0.99 - 1.5 * upright,
        0.66 - 1.48 * upright,
        -half,
        1,
        half * (1 - upright) - Math.sin(lift * Math.PI) * 0.5,
    )
    gpu.draw(post, 2)
    if (stage === 'ready' || stage === 'cut') {
        item(beadMesh, -1.71, 0.85, 0.975, 0, beatWindow && !caught ? 1.85 : 0.76)
    }
    if (stage === 'sap' || stage === 'bind') {
        item(beadMesh, 0.85, 1.08, 2.07, 0, 1)
        if (caught) {
            item(beadMesh, 1.1, 1.08, 2.21, 0, 1)
        }
    }
    gpu.draw(beadMesh, 2)
    pose(hero, heroX, 0, heroZ, heroAngle, 0x475c70, 0x313548, 0xf1bc89, 0x573f2d, playerRow, 0, 0, 3 + 4 * tool)
    pose(nell, nellX, 0, nellZ, nellAngle, 0x116578, 0x354157, 0xc88a5a, 0x482d18, nellRow, 0, 0, 1, 5)
    if (tool) {
        hands.data.set(hero.data)
        hands.size = 1
        gpu.draw(hands, 1)
    }
    gpu.draw(hero, 1)
    gpu.draw(nell, 1)
    const age = time - lastHit
    if (age < 0.35 && !depth) {
        const b = lastTool === 1 ? flakes : sparks
        item(
            b,
            lastTool === 1 ? -1.52 : 0.9,
            lastTool === 1 ? 0.83 : 1.11,
            lastTool === 1 ? 0.8 : 1.93,
            0,
            1 - age * 2,
            0,
            age,
        )
        gpu.draw(b, 2)
    }
}
function target(x: number, y: number, z: number, label: string, high: boolean) {
    view.project(x, y, z)
    const sx = Math.round(view.sx)
    const sy = Math.round(view.sy)
    const w = high ? 110 : 94
    if (lastLabel !== label || stage === 'lodge') {
        spot.style.cssText = `width:${w}px;height:92px;left:${sx - w / 2}px;top:${sy - 64}px`
    }
    if (lastLabel !== label) {
        spot.setAttribute('aria-label', label)
        lastLabel = label
    }
    const bob = Math.round(Math.sin(time * 4) * 3)
    const py = sy + (high ? -48 : 54) + bob
    text(c, label, sx, py, '#ffe277', 18)
    const sign = high ? 1 : -1
    const v = high ? py + 13 : py - 25
    for (let j = 0; j < 7; j++) {
        c.fillStyle = '#28180f'
        c.fillRect(sx - 9 + j, v + sign * j * 2 - 1, 19 - 2 * j, 4)
        c.fillStyle = '#ffcc38'
        c.fillRect(sx - 7 + j, v + sign * j * 2, 15 - 2 * j, 2)
    }
}
function paint() {
    c.clearRect(0, 0, view.width, view.height)
    spot.hidden = !(
        stage === 'ready' ||
        stage === 'sap' ||
        stage === 'pole' ||
        stage === 'lodge' ||
        (stage === 'cut' && beatWindow && !caught)
    )
    if (stage === 'ready' || stage === 'sap' || stage === 'cut') {
        view.project(nellX, 2.15, nellZ)
        text(c, 'Nell', Math.min(view.width - 30, view.sx), view.sy, '#fff3bb', 17)
    }
    if (stage === 'ready') {
        target(-1.85, 0.82, 1, 'Cut sap', false)
    }
    if (stage === 'cut' && beatWindow && !caught) {
        target(-1.68, 0.88, 1, 'Catch!', false)
    }
    if (stage === 'sap') {
        target(1, 0.95, 2.1, 'Wax pole', false)
    }
    if (stage === 'pole') {
        target(nellX, 1.62, nellZ, 'Sell to Nell', true)
    }
    if (stage === 'lodge') {
        target(0.7, 1.52, -5.18, 'Broken ladder', false)
    }
    marks.draw(c, view, time)
}
function frame(ms: number) {
    const dt = before < 0 ? 0 : Math.min(0.12, (ms - before) / 1000)
    before = ms
    if (!document.hidden) {
        time += dt
        update(dt)
        draw(true)
        draw(false)
        paint()
    }
    requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
