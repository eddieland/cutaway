import { figure, fragments, pose, tools } from '../actors.ts'
import { icon, text } from '../art.ts'
import { feathers } from '../combat/quarry.ts'
import { workshop } from '../knock.ts'
import { Lights } from '../lights.ts'
import { clamp } from '../mesh.ts'
import { impact, Rig, period } from '../motion.ts'
import { renderer, View } from '../renderer.ts'
import type { Batch } from '../renderer.ts'
import { Splats } from '../splats.ts'
import { isolate, poseName } from '../studies/scene.ts'
import { tree } from '../wild.ts'
import { thing } from '../world.ts'
import { beat, capacity, Flask, stemTime } from './cut.ts'
import { bank, bead, cap, pole, sleeper, span, stem } from './wharf.ts'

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
const bottle = find('#bottle', HTMLCanvasElement)
const glass = brush(bottle)
const total = find('#total', HTMLElement)
const footer = find('footer', HTMLElement)
const high = find('#high', HTMLButtonElement)
const low = find('#low', HTMLButtonElement)
const crown = find('#crown', HTMLButtonElement)
const near = find('#near', HTMLButtonElement)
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
const stump = gpu.upload(stem(), 1)
const asleep = gpu.upload(sleeper(0), 1)
const stirring = gpu.upload(sleeper(1), 1)
const awake = gpu.upload(sleeper(2), 1)
const wings = gpu.upload(feathers(), 2)
const deck = gpu.upload(span(), 1)
const beadMesh = gpu.upload(bead(), 14)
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
const flask = new Flask()
const cup = thing(-0.9, 0.24, 2.6, 1, 1, 'Stem', '', '')
const sap = thing(-1.35, 0.69, 1, 1, 1, 'Cap', '', '')
const wood = thing(0.98, 0.27, 1.94, 1, 1, 'Pole', '', '')
const half = Math.PI * 0.5
const ease = (v: number) => clamp(v) ** 2 * (3 - 2 * clamp(v))
type Stage = 'ready' | 'flow' | 'cut' | 'sap' | 'bind' | 'pole' | 'raise' | 'lodge' | 'bank'
let stage: Stage = 'ready'
let time = 0
let start = 0
let before = -1
let hits = 0
let flying = -10
let surprised = -10
let echo = -10
let ripe = false
let nearTurn = 0
let focus = 1
let growth = 0
let onStem = false
let lastBlow = 0
let reveal = -10
let sold = false
let lift = 0
let lean = 0
let carry = 0
let splash = 0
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
let beadReady = false
let swish = -1
let passed = 0
const sides = [-1, 1]
let lastLabel = ''
let lastX = 0
let lastY = 0
function resize() {
    canvas.width = ink.width = view.width = innerWidth
    canvas.height = ink.height = view.height = innerHeight
    lastLabel = ''
    view.f = Math.min(innerWidth * 1.16, innerHeight * 0.95)
}
resize()
globalThis.addEventListener('resize', resize)
function prompt(title = '', action = '', alt = '', note = '') {
    heading.textContent = title
    detail.textContent = note
    footer.hidden = !action
    act.textContent = action
    other.hidden = !alt
    other.textContent = alt
}
// Ten rows inside the shoulders, one pixel of honey for each drop.
function fill() {
    glass.clearRect(0, 0, 13, 19)
    glass.fillStyle = '#c68b43'
    glass.fillRect(4, 0, 5, 3)
    glass.fillStyle = '#ceefea'
    glass.fillRect(3, 2, 7, 2)
    glass.fillRect(4, 4, 5, 2)
    glass.fillRect(2, 6, 9, 12)
    glass.fillRect(1, 8, 11, 8)
    glass.fillStyle = '#244454'
    glass.fillRect(3, 7, 7, 10)
    glass.fillRect(2, 9, 9, 6)
    glass.fillStyle = '#fbaa18'
    glass.fillRect(3, 17 - flask.sap, 7, flask.sap)
    if (flask.sap) {
        glass.fillStyle = '#ffe769'
        glass.fillRect(3, 17 - flask.sap, 7, 1)
    }
    glass.fillStyle = '#fffde5'
    glass.fillRect(3, 8, 1, 3)
    glass.fillRect(4, 7, 2, 1)
    bottle.hidden = stage === 'pole' || stage === 'raise' || stage === 'bank' || stage === 'lodge'
}
function show() {
    fill()
    total.textContent = `Drawn ${flask.drawn}`
    bag.textContent = `Sap ${flask.sap}/${capacity}`
    switch (stage) {
        case 'ready':
        case 'cut':
        case 'flow':
        case 'bind': {
            prompt()
            break
        }
        case 'sap': {
            prompt('A full flask', 'Wax the pole')
            break
        }
        case 'pole': {
            bag.textContent = 'Waxed pole'
            prompt('The sunken walk', 'Use pole', 'Sell · 18 coins')
            break
        }
        case 'raise':
        case 'lodge':
        case 'bank': {
            bag.textContent = sold ? '18 coins' : 'Pole set'
            if (stage === 'raise') {
                prompt()
            } else if (stage === 'bank') {
                prompt(sold ? 'Nell set your pole' : 'The crossing stands', 'See the lodge', 'Replay')
            } else {
                prompt('Lantern lodge', 'Look back', 'Replay', 'Three rungs left.')
            }
        }
    }
}
function enter(next: Stage) {
    start = time
    stage = next
    hits = 0
    swish = -1
    ripe = false
    beadReady = false
    show()
}
function choose(second: boolean) {
    audio.unlock()
    switch (stage) {
        case 'cut': {
            if (beadReady) {
                flask.catchDrop(ripe)
                beadReady = false
                audio.sound(1140, 0.11, 0.19)
                if (ripe) {
                    audio.sound(1790, 0.055, 0.34, false, 0.05)
                }
                stir()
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
                opened = sold = false
                splash = passed = lift = follow = nearTurn = flask.eyes = 0
                focus = 1
                flying = -10
                enter('ready')
            } else {
                enter(stage === 'lodge' ? 'bank' : 'lodge')
            }
            break
        }
        case 'bind':
        case 'flow':
        case 'ready':
        case 'raise': {
            break
        }
    }
}
function cut(atTop: boolean) {
    if ((stage === 'ready' || stage === 'flow') && time - flying >= 3.6) {
        audio.unlock()
        flask.high = atTop
        enter('cut')
    }
}
act.addEventListener('click', () => choose(false))
other.addEventListener('click', () => choose(true))
spot.addEventListener('click', () => choose(stage === 'pole'))
near.addEventListener('click', () => {
    if (stage === 'ready') {
        audio.unlock()
        enter('flow')
    }
})
crown.addEventListener('click', () => cut(true))
high.addEventListener('click', () => cut(true))
low.addEventListener('click', () => cut(false))
show()

function stir() {
    surprised = time
    if (flask.eyes === 3 && flying < start) {
        flying = time
        for (let i = 0; i < 3; i++) {
            audio.sound(494 - i * 50, 0.13, 0.23, false, i * 0.085)
            audio.sound(1560, 0.27, 0.26, true, i * 0.085)
        }
    } else if (flask.eyes) {
        audio.sound(306, 0.08, 0.16)
    }
}
function chime() {
    echo = time
    const hz = flask.soft ? 1160 : 580
    audio.sound(hz, 0.063, 0.39)
    audio.sound(hz * 1.48, 0.049, 0.48, false, 0.23)
}
function collect(active: boolean) {
    const learned = flask.drawn >= 10
    const n = flask.pour(active)
    marks.add(active ? sap : cup, n, time, n === 2)
    audio.sound(724, 0.09, 0.19)
    audio.sound(1084, 0.067, 0.28, false, 0.05)
    if (!learned && flask.drawn >= 10) {
        reveal = time
    }
    if (active || flask.drawn >= 10) {
        chime()
    }
    enter(flask.full ? 'sap' : active ? 'ready' : 'flow')
}
function height() {
    return flask.high ? 1.49 : 0.65
}
function strike(elapsed: number, cutting: boolean, active = false) {
    const duration = active ? beat : period
    const count = active ? 2 : cutting ? stemTime / period : 4
    const turn = elapsed / duration
    const index = Math.floor(turn)
    if (index >= count) {
        if (!cutting) {
            flask.sap = 0
            enter('pole')
        } else if (!active) {
            collect(false)
        }
        return
    }
    phase = turn - index
    tool = cutting ? 1 : 5
    if (swish !== index && phase >= 0.19) {
        swish = index
        audio.sound(770, 0.13, 0.24, true)
    }
    if (hits === index && phase >= impact) {
        phase = impact
        hits++
        lastHit = time
        lastTool = tool
        onStem = cutting && !active
        lastBlow = active ? height() : 0.94
        audio.knock(cutting, hits, hits === count)
        if (active && hits === 1) {
            if (flask.high === flask.soft) {
                chime()
            } else {
                flask.strike()
                stir()
                audio.sound(91, 0.26, 0.33)
            }
        }
        if (!cutting && hits === count) {
            marks.add(wood, 1, time)
        }
    }
}
// Rotate both hands, the haft and the arm chains around the player's shoulder.
const chain = [3, 4, 9, 10, 11, 12, 13]
function aim(angle: number) {
    const co = Math.cos(angle)
    const si = Math.sin(angle)
    const d = rig.data
    for (const bone of chain) {
        for (let j = 0; j < 4; j++) {
            const i = 12 * bone + j + 4
            const y0 = j === 3 ? 1.36 : 0
            const y = (d[i] ?? 0) - y0
            const z = d[i + 4] ?? 0
            d[i] = y0 + co * y + si * z
            d[i + 4] = co * z - si * y
        }
    }
}
function workCap(age: number) {
    if (age >= flask.end) {
        collect(true)
    } else {
        strike(age, true, true)
        beadReady = age >= (1 + impact) * beat && !flask.caught
        if (beadReady) {
            growth = ease((age - (1 + impact) * beat) / (flask.ripe - (1 + impact) * beat))
            if (!ripe && age >= flask.ripe) {
                ripe = true
                audio.sound(1470, 0.095, 0.38)
                if (flask.drawn >= 10) {
                    audio.sound(2200, 0.055, 0.31, false, 0.14)
                }
            }
        }
    }
}
function update(dt: number) {
    const age = time - start
    tool = 0
    if (time - flying >= 3.6 && flask.eyes === 3 && stage !== 'cut') {
        flask.eyes = 0
    }
    const moving = stage === 'bind' || stage === 'raise'
    travel = moving ? ease(age / 1.18) : 0
    nearTurn += clamp((stage === 'flow' ? 1 : 0) - nearTurn, -dt * 5, dt * 5)
    if (stage === 'flow') {
        strike(age, true)
    } else if (stage === 'ready' && time - echo > beat * 4) {
        chime()
    } else if (stage === 'cut') {
        workCap(age)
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
        if (lift > 0.5 && !splash) {
            splash = time
            audio.sound(630, 0.3, 0.48, true)
        }
        if (lift === 1 && !passed) {
            passed = time
            audio.knock(true, 1, true)
        }
        if (age > 6.15) {
            enter('lodge')
        }
    }
    const cross = passed ? ease((time - passed) / 2.82) : 0
    const close = stage === 'bank' ? 0 : passed ? ease((time - passed + 0.2) / 3) : 0
    follow += clamp(close - follow, -dt * 0.6, dt * 0.6)
    const binding = stage === 'bind' ? travel : stage === 'pole' || opened || stage === 'raise' ? 1 : 0
    const walk = stage === 'raise' ? travel : opened ? 1 : 0
    const landing = ease((cross - 0.78) / 0.22)
    const push = Math.sin(Math.PI * lift)
    lean = push * 0.26
    carry = walk
    heroX = -0.54 + 0.44 * binding + (sold ? 0.06 : 0.43) * walk
    heroZ = 0.94 + 0.99 * binding - 1.97 * walk
    heroAngle = binding < 1 ? (-1.83 + 1.55 * nearTurn) * (1 - binding) + half * binding : half + walk * half
    if (!sold) {
        heroX -= 0.48 * landing
        heroZ -= 4.87 * cross - 0.18 * push
        heroAngle -= landing * 1.14
    }
    const converge = ease(cross / 0.28)
    nellX = 2.08 - (sold ? 0.32 : 0.99) * walk - (sold ? 0.67 : 0) * converge + 0.48 * landing
    nellZ = 0.26 - 0.3 * walk - 4.87 * cross + (sold ? 0.18 : 0) * push
    nellAngle = -1.22 - 1.92 * walk + 1.14 * landing
    const stride = moving ? Math.sin(Math.PI * 6 * travel) * Math.sin(travel * Math.PI) * 0.58 : 0
    const steps = Math.sin(Math.PI * 10 * cross) * Math.sin(Math.PI * cross) * 0.63
    rig.count = 0
    const step = stride + (sold ? 0 : steps)
    // The existing fishing grip leaves one hand at the pole while the boards lift.
    const grip = walk > 0.72 && !passed
    playerRow = rig.pose(step, -step, step, grip && !sold ? 3 : tool, phase, time, 0, Math.abs(step))
    if (tool === 1 && stage === 'cut') {
        aim((flask.high ? 0.57 : -0.13) * ease((phase - 0.2) / 0.23) * ease((0.81 - phase) / 0.26))
    }
    const gait = steps + stride * walk
    nellRow = rig.pose(gait, -gait, gait, grip && sold ? 3 : 0, 0, time + 1, 0, Math.abs(gait))
    gpu.uploadRig(rig)
    tilt = Math.sin((time - lastHit) * 30) * clamp(1 - (time - lastHit) * 3.9) * 0.042
    // Look along the hinge while the far end clears the water. Both figures
    // otherwise hide the entire span on a narrow screen.
    const looking = passed && stage !== 'raise' ? 1 - follow : 0
    const side = stage === 'raise' ? walk * (1 - follow) : looking * 0.85
    const space = clamp((view.width / view.height - 0.65) * 1.7) * 0.26
    const cutting = stage === 'cut' || stage === 'flow' || stage === 'ready'
    focus += clamp((cutting ? 1 : 0) - focus, -dt * 1.1, dt * 1.1)
    const framing = ease(focus)
    view.orbit(
        -0.15 - framing * 0.27 + follow * 0.85 + side * 0.84,
        1.36 - space + framing * (0.76 + space) + follow * 0.38 - side * 0.82 + looking * 0.53,
        0.8 - follow * 5.59 - side * 2.14,
        -0.06 + follow * 0.06 - side * 0.57,
        0.47 - framing * 0.17 - follow * 0.08 + side * 0.21,
        7.15 + framing * (space * 4.5 - 0.9) - follow * 2.42,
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
function bird() {
    const t = time - flying
    const airborne = t < 3.6
    const flight = airborne ? Math.sin((Math.PI * t) / 3.6) : 0
    const breath = Math.sin(time * 2.36)
    const scale = 0.85 + breath * 0.024 + 0.07 * Math.min(2, flask.eyes)
    const x = -2.04 + flight * 5.2
    const y = 3.31 + flight * 2.7 + flask.eyes * 0.07 + breath * 0.032
    const z = 0.75 - flight * 2
    const yaw = half + 0.29 - Math.cos(time * 1.3) * 0.07 + flight * Math.cos(t * 0.88) * 2.2
    const b = flask.eyes === 0 ? asleep : flask.eyes === 1 ? stirring : awake
    item(b, x, y, z, yaw, scale, 0.032 * breath)
    gpu.draw(b, 2)
    for (const side of sides) {
        const flap = airborne
            ? 0.8 * Math.sin(18 * t)
            : 1.14 + 0.046 * breath - 0.59 * clamp(1 - (time - surprised) * 3)
        item(
            wings,
            x + side * 0.32 * scale * Math.sin(yaw),
            y + 0.91 * scale,
            z + side * 0.32 * scale * Math.cos(yaw),
            yaw - side * half,
            scale,
            flap,
        )
    }
    gpu.draw(wings, 2)
}
function draw(depth: boolean) {
    const day = 0.83
    gpu.begin(time, day, -0.46, 7, depth, 1)
    if (!depth) {
        lights.count = 0
        lights.add(view, -1.34, 1.08, 1.22, beadReady ? 1.92 : 0.61)
        lights.add(view, -1.5, 4.72, 1.61, 0.73)
        lights.add(view, 2.93, 1.84, 2.91, 0.68)
        lights.add(view, -1.25, 3.64, -5.44, 0.9)
        gpu.illuminate(lights, 0, 1)
    }
    for (const side of sides) {
        for (let i = 0; i < 5; i++) {
            item(willows, side * (4.72 + i * 2.1), -0.63, -8.97 + Math.sin(i * 5) * 1.78, i * 3.25, 1 + (i % 3) * 0.24)
        }
        item(willows, side * 7.62, -0.32, 0.14, side * 2.1, 1.2)
    }
    gpu.draw(willows, 2)
    item(capMesh, -2.31, 0, 0.54, 0, 1 + 0.008 * Math.sin(time * 2), lastTool === 1 && !onStem ? tilt : 0)
    gpu.draw(capMesh, 2)
    bird()
    item(stump, -0.99, 0, 2.5, 0, 1, onStem ? tilt : 0)
    gpu.draw(stump, 2)
    item(deck, 0.7, -0.01, -0.54, half, 1, (1 - lift) * 0.29)
    gpu.draw(deck, 2)
    const wax = stage === 'pole' || stage === 'raise' || opened
    const upright = carry
    const post = wax ? staff : stick
    item(
        post,
        1 + (sold ? 0.5 : -0.97) * upright,
        0.99 - 1.5 * upright,
        0.66 - 1.3 * upright,
        // Twist the flag broadside as the foot seats in the riverbed.
        -half + half * ease((upright - 0.79) / 0.21),
        1,
        half * (1 - upright) + lean,
    )
    gpu.draw(post, 2)
    if (beadReady) {
        const fall = ease((time - start - flask.end + 0.26) / 0.26)
        item(beadMesh, -1.94, height() - fall * 0.33, 1.02, 0, (0.78 + growth * 1.31) * (1 - fall))
    }
    if (stage === 'flow' || stage === 'ready') {
        const drip = stage === 'flow' ? ease((time - lastHit) / 0.67) : 0
        item(beadMesh, -0.83, 0.72 - drip * 0.36, 3.05, 0, 0.63 + 0.28 * drip)
    }
    for (let i = 0; i < flask.sap; i++) {
        item(beadMesh, 0.72 + (i % 3) * 0.194, 1.05 + Math.floor(i / 3) * 0.149, 2.24, 0, 0.83)
    }
    gpu.draw(beadMesh, 2)
    pose(hero, heroX, 0, heroZ, heroAngle, 0x475c70, 0x313548, 0xf1bc89, 0x573f2d, playerRow, 0, 0, 3 + 4 * tool)
    pose(nell, nellX, 0, nellZ, nellAngle, 0x116578, 0x354157, 0xc88a5a, 0x733b1c, nellRow, 0, 0, 1, 3)
    if (tool) {
        hands.data.set(hero.data)
        hands.size = 1
        gpu.draw(hands, 1)
    }
    gpu.draw(hero, 1)
    gpu.draw(nell, 1)
    gpu.draw(ground)
    if (!depth && splash && time - splash < 0.39) {
        const spray = time - splash
        for (const side of sides) {
            item(
                beadMesh,
                0.7 + side * (0.52 + spray),
                -0.48 + spray * 3.3 - spray * spray * 8,
                -3.95 + side * 0.26,
                0,
                0.63 - spray,
            )
        }
        gpu.draw(beadMesh, 2)
    }
    const age = time - lastHit
    if (age < 0.35 && !depth) {
        const b = lastTool === 1 ? flakes : sparks
        item(
            b,
            lastTool === 1 ? (onStem ? -0.91 : -1.66) : 0.9,
            lastTool === 1 ? lastBlow : 1.11,
            lastTool === 1 ? (onStem ? 2.21 : 0.8) : 1.93,
            0,
            1 - age * 2,
            0,
            age,
        )
        gpu.draw(b, 2)
    }
}
function target(x: number, y: number, z: number, label: string, above: boolean) {
    view.project(x, y, z)
    const sx = Math.round(view.sx)
    const sy = Math.round(view.sy)
    const w = above ? 128 : 102
    const left = clamp(sx - w / 2, 4, view.width - w - 4)
    if (lastLabel !== label || lastX !== sx || lastY !== sy) {
        lastX = sx
        lastY = sy
        spot.style.cssText = `width:${w}px;height:134px;left:${left}px;top:${sy - 65}px`
        spot.setAttribute('aria-label', label)
        lastLabel = label
    }
    const bob = Math.round(Math.sin(time * 4) * 3)
    const py = sy + (above ? -48 : 54) + bob
    text(c, label, left + w / 2, py, '#ffe277', 18)
    const sign = above ? 1 : -1
    const v = above ? py + 13 : py - 25
    for (let j = 0; j < 7; j++) {
        c.fillStyle = '#28180f'
        c.fillRect(sx - 9 + j, v + sign * j * 2 - 1, 19 - 2 * j, 4)
        c.fillStyle = '#ffcc38'
        c.fillRect(sx - 7 + j, v + sign * j * 2, 15 - 2 * j, 2)
    }
}
function button(el: HTMLButtonElement, x: number, y: number, w: number, h: number, label: string) {
    const left = Math.round(clamp(x - w / 2, 2, view.width - w - 2))
    const top = Math.round(y - h / 2)
    if (el.offsetLeft !== left || el.offsetTop !== top || el.offsetWidth !== w || el.offsetHeight !== h) {
        el.style.cssText = `width:${w}px;height:${h}px;left:${left}px;top:${top}px`
    }
    if (el.getAttribute('aria-label') !== label) {
        el.setAttribute('aria-label', label)
    }
}
function ring(x: number, y: number, r: number, color: string) {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.lineWidth = 5
    c.strokeStyle = '#291706b3'
    c.stroke()
    c.lineWidth = 2
    c.strokeStyle = color
    c.stroke()
}
function point(top: boolean) {
    const soft = top === flask.soft
    const color = soft ? '#ffda5a' : '#ffefc6'
    view.project(top ? -1.99 : -2.07, top ? 1.49 : 0.65, 1.01)
    const x = Math.round(view.sx)
    const y = Math.round(view.sy)
    const label = top ? (soft ? 'High cut, soft' : 'High cut') : soft ? 'Low cut, soft' : 'Low cut'
    button(top ? high : low, x, y, 64, 48, label)
    ring(x, y, soft ? 14 : 10, color)
    c.fillStyle = color
    c.fillRect(x - 6, y - 1, 12, 3)
    if (soft) {
        for (let i = 0; i < 2; i++) {
            const age = time - echo - i * 0.23
            if (age >= 0 && age < 0.65) {
                c.globalAlpha = 1 - age / 0.65
                ring(x, y, 15 + age * 23, i ? '#aefaff' : color)
                c.globalAlpha = 1
            }
        }
    }
}
function paint() {
    c.clearRect(0, 0, view.width, view.height)
    const choosing = stage === 'ready' || stage === 'flow'
    const departed = time - flying < 3.6

    const work = choosing || stage === 'cut'
    spot.hidden = !(stage === 'sap' || stage === 'pole' || beadReady)
    high.hidden = low.hidden = !choosing || departed
    near.hidden = stage !== 'ready'
    crown.hidden = near.hidden || departed || flask.cuts > 0
    if (work || stage === 'sap') {
        view.project(nellX, 2.15, nellZ)
        text(c, 'Nell', Math.min(view.width - 30, view.sx), view.sy, '#fff3bb', 17)
    }
    if (choosing && !departed) {
        point(true)
        point(false)
        if (!flask.cuts && stage === 'ready') {
            view.project(-2.04, 2.87, 1.92)
            button(crown, Math.max(72, view.sx), view.sy, 140, 66, 'Cut under sleeping cap')
            text(c, 'Sleeping cap', Math.max(72, view.sx), view.sy + 17, '#ffe277', 16)
        }
    }
    if (stage === 'ready') {
        view.project(-0.86, 0, 3.05)
        button(near, view.sx, view.sy - 43, 116, 144, 'Cut near stem')
        text(c, 'Near stem', view.sx, view.sy + 23, '#ffe277', 17)
    }
    if (work && time - flying < 1.8) {
        view.project(-1.38, 4.31, 1)
        text(c, 'Thief!', view.sx, view.sy, '#ffe277', 20)
    } else if (work && flask.eyes === 2) {
        view.project(-1.21, 4.61, 1)
        text(c, '!', view.sx, view.sy, '#ffb431', 25)
    }
    if (beadReady) {
        view.project(-1.94, height(), 1.02)
        const x = Math.round(view.sx)
        const y = Math.round(view.sy)
        button(spot, x, y, 90, 84, ripe ? 'Catch two' : 'Catch one')
        lastLabel = ''
        ring(x, y, 16 + growth * 8, ripe ? '#ffdd5c' : '#ffeac1')
        text(c, ripe ? '2' : '1', x, y + 5, '#fff3ba', 19)
    }
    if (time - reveal < 2.8 && stage !== 'bind') {
        view.project(heroX, 2.67, heroZ)
        text(c, 'Second echo', view.sx, view.sy, '#bdefff', 16)
        ring(view.sx, view.sy + 24, 15 + ((time - reveal) % beat) * 25, '#adeef7')
    }
    if (stage === 'sap') {
        target(1, 0.95, 2.1, 'Wax pole', true)
    }
    if (stage === 'pole') {
        target(nellX, 1.62, nellZ, 'Sell to Nell', true)
    }
    if (stage === 'lodge') {
        view.project(0.7, 2.65, -5.1)
        text(c, 'Broken ladder', view.sx, view.sy, '#ffe277', 18)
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
if (poseName === 'skill' || poseName === 'sale') {
    isolate(canvas)
    flask.drawn = 10
    flask.sap = poseName === 'skill' ? 10 : 0
    focus = 0
    enter(poseName === 'skill' ? 'sap' : 'pole')
}

requestAnimationFrame(frame)
