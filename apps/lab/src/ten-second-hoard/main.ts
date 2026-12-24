/**
 * Ten Second Hoard, a prototype. A boss bursts into loot, you have ten seconds to grab six pieces, then the hero
 * fights alone. rules.ts and field.ts decide everything and know nothing of the screen. This file is the screen, the
 * finger and the order of things.
 */
import { createRng } from '@cutaway/core'
import type { Rng } from '@cutaway/core'

import { BONE, INK, PAINT, bossRadius, bossSkin, createStamps, half as halfOf, paintBoss, paintFloor } from './art.ts'
import type { Mood, Stamps } from './art.ts'
import {
    LIFT,
    POPS_S,
    STEP_S,
    burst,
    pieceAcross,
    pieceAt,
    radiusOf,
    scaleFor,
    stepField,
    stir,
    throwBack,
} from './field.ts'
import type { Field, Loot } from './field.ts'
import { BLADE, BOSSES, GRAB_S, SLOTS, fight, isDoubled, leftABigOne, power } from './rules.ts'
import type { Fight } from './rules.ts'
import { createSound } from './sound.ts'
import { createSparks } from './sparks.ts'

import './style.css'

/** `ready`: a boss waits for the tap that bursts it. `over`: the run has ended, won or lost. */
type Phase = 'ready' | 'swell' | 'grab' | 'fight' | 'over'

const SWELL_S = 0.34
const FIGHT_FROM_S = 1.5

const canvas = document.querySelector<HTMLCanvasElement>('#hoard')
const maybePen = canvas?.getContext('2d', { alpha: false })
if (canvas === null || maybePen === null || maybePen === undefined) {
    throw new Error('This browser cannot draw on a canvas')
}
const page = canvas
const pen = maybePen
const query = new URLSearchParams(location.search)
const sound = createSound()
const sparks = createSparks()

// Where things are, in CSS pixels. The floor has units of its own, `unit` pixels long.
let dpr = 1
let width = 0
let height = 0
let top = 0
let floorH = 0
let unit = 1
let slotSize = 0
let slotsX = 0
let slotsY = 0
let gaugeY = 0
let stamps: Stamps | null = null
let floor: HTMLCanvasElement | null = null

// The run.
const firstSeed = Math.trunc(Number(query.get('seed') ?? crypto.getRandomValues(new Uint32Array(1))[0]))
let runs = 0
let rng: Rng = createRng(firstSeed)
let phase: Phase = 'ready'
let phaseS = 0
/** The boss that lies in the middle and bursts, or stands there and waits. The next one is `at + 1`. */
let at = 0
let field: Field | null = null
let held: (Loot | null)[] = Array.from({ length: SLOTS }, () => null)
let battle: Fight | null = null
let blowsShown = 0
let isWon = false
let sets = 0
let leftBigs = 0

// What moves only for the eye.
let timeS = 0
let slowS = 0
let shake = 0
let flash = 0
let trayShake = 0
let bossWhite = 0
let bossLunge = 0
let heroLunge = 0
let heroHurt = 0
let bossLife = 1
let heroLife = 1
let bossGhost = 1
let heroGhost = 1
let gauge = 0
let lastTick = 0
let mutedNoteS = 0
let isMuted = false
const slotPop = new Float32Array(SLOTS)
const wasSet = [false, false, false]
const setGlow = new Float32Array(3)
/** Pieces on their way from the floor to a slot. */
const flying: { piece: Loot; slot: number; x: number; y: number; ageS: number }[] = []

const floorW = () => width / unit
const floorHeight = () => floorH / unit
const middleX = () => floorW() / 2
const middleY = () => floorHeight() * 0.44
const isWide = () => width > floorH * 1.2
const bossScale = () => Math.min(1, floorHeight() / 420)

function layout(): void {
    const style = getComputedStyle(page)
    const [notch, foot] = [Number.parseFloat(style.paddingTop), Number.parseFloat(style.paddingBottom)]
    width = page.clientWidth
    height = page.clientHeight
    dpr = Math.min(2, devicePixelRatio || 1)
    page.width = Math.round(width * dpr)
    page.height = Math.round(height * dpr)
    slotSize = Math.min(72, (width - 20 - (SLOTS - 1) * 6) / SLOTS)
    slotsX = (width - slotSize * SLOTS - 6 * (SLOTS - 1)) / 2
    slotsY = height - Math.max(12, foot) - slotSize
    gaugeY = slotsY - 34
    top = Math.max(8, notch) + 34
    floorH = gaugeY - 12 - top
    unit = scaleFor(width, floorH)
    stamps = createStamps(radiusOf, unit * dpr)
    floor = paintFloor(width * dpr, height * dpr, (width / 2) * dpr, (top + floorH * 0.44) * dpr, unit * dpr)
    // A phone turned while the loot is out: keep every piece on the floor.
    if (field !== null) {
        const [wide, high] = [floorW() / field.width, floorHeight() / field.height]
        for (const piece of field.loot) {
            piece.x *= wide
            piece.y *= high
        }
        field.width = floorW()
        field.height = floorHeight()
        field.originX = middleX()
        field.originY = middleY()
    }
}

const go = (next: Phase) => {
    phase = next
    phaseS = 0
}

function newRun(): void {
    runs += 1
    rng = createRng(firstSeed + runs - 1)
    at = 0
    isWon = false
    sets = 0
    leftBigs = 0
    field = null
    held.fill(null)
    flying.length = 0
}

function swell(): void {
    sound.swell()
    go('swell')
}

function startBurst(): void {
    const boss = BOSSES[at]
    if (boss === undefined) {
        return
    }
    const luck = rng.fork(`round ${at}`)
    field = burst(boss, floorW(), floorHeight(), luck.fork('burst'))
    held = Array.from({ length: SLOTS }, () => null)
    wasSet.fill(false)
    gauge = 0
    lastTick = 0
    popAt(0)
    go(isWon ? 'over' : 'grab')
}

/** The bang. The first one is the big one. */
function popAt(pop: number): void {
    const isFirst = pop === 0
    const [x, y] = [middleX(), middleY()]
    sound.burst(isFirst)
    flash = isFirst ? 1 : 0.14
    shake = Math.max(shake, isFirst ? 20 + at * 2 : 9)
    slowS = isFirst ? 0.55 : 0
    sparks.ring(x, y, isFirst ? 420 : 210, isFirst ? 0.8 : 0.5, '#fff3d0')
    sparks.ring(x, y, isFirst ? 260 : 120, 0.5, bossSkin(at))
    sparks.spray(x, y, isFirst ? 170 : 50, isFirst ? 1100 : 620, bossSkin(at), 5)
    sparks.spray(x, y, isFirst ? 110 : 30, isFirst ? 800 : 500, '#fff3d0', 3)
    if (isFirst && typeof navigator.vibrate === 'function') {
        navigator.vibrate(60)
    }
}

function startFight(): void {
    const boss = BOSSES[at + 1]
    if (field === null || boss === undefined) {
        return
    }
    let bigs = 0
    for (const piece of field.loot) {
        if (piece.where === 'field') {
            bigs += piece.size === 4 ? 1 : 0
            sparks.spray(piece.x, piece.y, piece.size, 130, PAINT[piece.color] ?? BONE, 2)
            piece.where = 'gone'
        }
    }
    leftBigs += leftABigOne(held, bigs) ? 1 : 0
    for (let color = 0; color < 3; color++) {
        sets += isDoubled(held, color) ? 1 : 0
    }
    sound.gone()
    battle = fight(held, boss, rng.fork(`round ${at}`).fork('fight'))
    blowsShown = 0
    bossLife = 1
    heroLife = 1
    bossGhost = 1
    heroGhost = 1
    go('fight')
}

function endFight(): void {
    held.fill(null)
    field = null
    if (battle?.won === true) {
        at += 1
        sound.won()
        isWon = at === BOSSES.length - 1
        go('ready')
    } else {
        sound.lost()
        go('over')
    }
}

/** A tap anywhere, or Space, when nothing is being grabbed. */
function press(): void {
    if (phase === 'ready' && phaseS > 0.35) {
        swell()
    } else if (phase === 'over' && phaseS > 0.9) {
        newRun()
        swell()
    }
}

function take(piece: Loot): void {
    const slot = held.indexOf(null)
    if (slot === -1) {
        return
    }
    held[slot] = piece
    piece.where = 'held'
    flying.push({ piece, slot, x: piece.x, y: piece.y - piece.z * LIFT, ageS: 0 })
    let ofColor = 0
    for (const each of held) {
        ofColor += each?.color === piece.color ? 1 : 0
    }
    sound.take(ofColor, piece.size)
    const paint = PAINT[piece.color] ?? BONE
    sparks.spray(piece.x, piece.y - piece.z * LIFT, 8 + piece.size * 4, 260 + piece.size * 50, paint, 2 + piece.size)
    sparks.ring(piece.x, piece.y - piece.z * LIFT, piece.r * 2.6, 0.3, paint)
    checkSets()
}

function checkSets(): void {
    for (let color = 0; color < 3; color++) {
        const isSet = isDoubled(held, color)
        if (isSet && !wasSet[color]) {
            sound.set()
            setGlow[color] = 1
            shake = Math.max(shake, 5)
        }
        wasSet[color] = isSet
    }
}

function dropFrom(slot: number): void {
    const piece = held[slot] ?? null
    if (piece === null || field === null) {
        return
    }
    held[slot] = null
    const index = flying.findIndex((each) => each.piece === piece)
    if (index !== -1) {
        flying.splice(index, 1)
    }
    throwBack(field, piece, (slotsX + (slot + 0.5) * (slotSize + 6)) / unit, rng)
    sound.drop()
    checkSets()
}

interface Finger {
    x: number
    y: number
    /** A press takes one piece. It becomes a sweep once the finger has moved. */
    movedPx: number
    onFloor: boolean
}

const fingers = new Map<number, Finger>()
const toFloorY = (y: number) => (y - top) / unit

function handsFull(): void {
    trayShake = 1
    sound.full()
}

page.addEventListener('pointerdown', (event) => {
    event.preventDefault()
    sound.unlock()
    const [x, y] = [event.offsetX, event.offsetY]
    if (x > width - 52 && y < top && phase !== 'grab') {
        toggleSound()
        return
    }
    page.setPointerCapture(event.pointerId)
    if (phase !== 'grab' || field === null) {
        press()
        return
    }
    if (canFightNow() && y < top + 34 && x > width - 104) {
        startFight()
        return
    }
    const onFloor = y < gaugeY - 6
    fingers.set(event.pointerId, { x, y, movedPx: 0, onFloor })
    if (!onFloor) {
        const slot = Math.floor((x - slotsX + 3) / (slotSize + 6))
        if (y > slotsY - 14 && slot >= 0 && slot < SLOTS) {
            dropFrom(slot)
        }
        return
    }
    const piece = pieceAt(field, x / unit, toFloorY(y), (event.pointerType === 'mouse' ? 9 : 20) / unit)
    if (piece !== null) {
        if (held.includes(null)) {
            take(piece)
        } else {
            handsFull()
        }
    }
})

function sweep(finger: Finger, x: number, y: number): void {
    const [dx, dy] = [x - finger.x, y - finger.y]
    finger.movedPx += Math.hypot(dx, dy)
    if (field !== null && phase === 'grab' && finger.onFloor && finger.movedPx > 10) {
        while (held.includes(null)) {
            const reach = 5 / unit
            const [fromX, fromY] = [finger.x / unit, toFloorY(finger.y)]
            const piece = pieceAcross(field, fromX, fromY, x / unit, toFloorY(y), reach)
            if (piece === null) {
                break
            }
            take(piece)
        }
        if (!held.includes(null)) {
            stir(field, x / unit, toFloorY(y), dx / unit, dy / unit)
        }
    }
    finger.x = x
    finger.y = y
}

page.addEventListener('pointermove', (event) => {
    const finger = fingers.get(event.pointerId)
    if (finger !== undefined) {
        sweep(finger, event.offsetX, event.offsetY)
    }
})
for (const kind of ['pointerup', 'pointercancel'] as const) {
    page.addEventListener(kind, (event) => {
        fingers.delete(event.pointerId)
        // An iPhone lets sound start when a finger lifts, not when it lands.
        sound.unlock()
    })
}
page.addEventListener('contextmenu', (event) => event.preventDefault())

function toggleSound(): void {
    isMuted = sound.toggle()
    mutedNoteS = 1.2
}

globalThis.addEventListener('keydown', (event) => {
    if (event.repeat) {
        return
    }
    if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault()
        sound.unlock()
        if (canFightNow()) {
            startFight()
        } else {
            press()
        }
    } else if (event.key === 'm') {
        toggleSound()
    }
})

/** With six in hand there is no need to wait for the clock. */
function canFightNow(): boolean {
    return phase === 'grab' && !held.includes(null)
}

function stepGrab(dt: number): void {
    if (field === null) {
        return
    }
    const wasS = field.nowS
    stepField(field, dt)
    if (field.thuds > 0) {
        sound.clink(field.thuds)
    }
    for (const piece of field.loot) {
        if (piece.size === 4 && piece.where === 'field' && piece.sinceThudS === 0) {
            sparks.ring(piece.x, piece.y, 60, 0.4, PAINT[piece.color] ?? BONE)
            shake = Math.max(shake, 4)
        }
    }
    for (let i = 1; i < POPS_S.length; i++) {
        const popS = POPS_S[i] ?? 0
        if (wasS < popS && field.nowS >= popS) {
            popAt(i)
        }
    }
    const left = Math.ceil(GRAB_S - field.nowS)
    if (phase === 'grab' && left <= 3 && left > 0 && left !== lastTick) {
        lastTick = left
        sound.tick(left)
    }
}

function stepFight(): void {
    const boss = BOSSES[at + 1]
    if (battle === null || boss === undefined) {
        return
    }
    const nowS = phaseS - FIGHT_FROM_S
    const [hero, foe] = stands()
    while (blowsShown < battle.blows.length && (battle.blows[blowsShown]?.atS ?? 0) <= nowS) {
        const blow = battle.blows[blowsShown]
        blowsShown += 1
        if (blow === undefined) {
            break
        }
        const isLast = blowsShown === battle.blows.length
        if (blow.byHero) {
            bossLife = Math.max(0, bossLife - blow.share)
            bossWhite = 0.8
            heroLunge = 1
            sound.heroHits(blow.share)
            sparks.spray(foe.x, foe.y, 14 + blow.share * 160, 420, bossSkin(at + 1), 4)
        } else {
            heroLife = Math.max(0, heroLife - blow.share)
            heroHurt = 1
            bossLunge = 1
            shake = Math.max(shake, 7)
            sound.bossHits()
            sparks.spray(hero.x, hero.y, 22, 360, BONE, 3)
        }
        if (isLast) {
            slowS = 0.8
            shake = 16
            const loser = blow.byHero ? foe : hero
            sparks.ring(loser.x, loser.y, 180, 0.7, '#fff3d0')
        }
    }
    if (nowS > battle.lengthS + 0.75) {
        endFight()
    }
}

function step(dt: number): void {
    phaseS += dt
    if (phase === 'swell' && phaseS >= SWELL_S) {
        startBurst()
    } else if (phase === 'grab' || (phase === 'over' && field !== null)) {
        stepGrab(dt)
        if (phase === 'grab' && field !== null && field.nowS >= GRAB_S - STEP_S * 1.5) {
            startFight()
        }
    } else if (phase === 'fight') {
        const [before, now] = [phaseS - dt, phaseS]
        if (before < 0.8 && now >= 0.8) {
            sound.land()
            shake = 14
            const foe = stands()[1]
            sparks.ring(foe.x, foe.y, 170, 0.5, bossSkin(at + 1))
        }
        stepFight()
    }
}

/** Where the hero and the boss stand in a fight, in floor units. */
function stands(): [{ x: number; y: number }, { x: number; y: number }] {
    const [w, h] = [floorW(), floorHeight()]
    return isWide()
        ? [
              { x: w * 0.33, y: h * 0.52 },
              { x: w * 0.66, y: h * 0.48 },
          ]
        : [
              { x: w * 0.5, y: h * 0.74 },
              { x: w * 0.5, y: h * 0.34 },
          ]
}

const smooth = (t: number) => {
    const x = Math.min(1, Math.max(0, t))
    return x * x * (3 - 2 * x)
}

function bossHere(index: number, x: number, y: number, scale: number, mood: Mood, white: number, alpha = 1): void {
    const r = bossRadius(index) * scale * bossScale()
    pen.save()
    pen.globalAlpha = alpha
    if (stamps !== null) {
        pen.drawImage(stamps.shadow, x - r * 1.5, y - r * 1.1, r * 3, r * 3)
    }
    pen.translate(x, y)
    paintBoss(pen, index, r, timeS, mood, white)
    pen.restore()
}

/** The husk of the burst boss, which swells before each of the later pops. */
function drawHusk(nowS: number): void {
    const last = POPS_S.at(-1) ?? 0
    if (nowS > last + 0.05) {
        return
    }
    const nextS = POPS_S.find((s) => s > nowS) ?? last
    const near = smooth(1 - (nextS - nowS) / 0.7)
    const wobble = near * 3 * Math.sin(timeS * 70)
    bossHere(at, middleX() + wobble, middleY(), 0.5 + 0.35 * near, 'dead', near * 0.8, 0.85)
}

function drawLoot(now: Field, art: Stamps): void {
    const leftS = GRAB_S - now.nowS
    const isBlinking = leftS < 2 && Math.sin(leftS * (leftS < 1 ? 42 : 24)) > 0.35
    // Shadows and light on the floor first, then what lies there, then what flies.
    for (const piece of now.loot) {
        if (piece.where === 'field') {
            const wide = piece.r * (1.5 + piece.z / 400)
            pen.globalAlpha = 0.75 / (1 + piece.z / 160)
            pen.drawImage(art.shadow, piece.x - wide, piece.y - wide + piece.r * 0.35, wide * 2, wide * 2)
            if (piece.size === 4) {
                const r = piece.r * (2.7 + 0.35 * Math.sin(timeS * 6 + piece.angle))
                pen.globalAlpha = 0.9
                pen.drawImage(art.glow(piece.color), piece.x - r, piece.y - r, r * 2, r * 2)
            }
        }
    }
    pen.globalAlpha = 1
    // The streaks of the pieces in the air.
    pen.globalCompositeOperation = 'lighter'
    pen.lineCap = 'round'
    for (const piece of now.loot) {
        if (piece.where === 'field' && (piece.z > 6 || Math.abs(piece.vx) + Math.abs(piece.vy) > 160)) {
            const high = piece.y - piece.z * LIFT
            pen.globalAlpha = piece.size === 4 ? 0.7 : 0.34
            pen.strokeStyle = PAINT[piece.color] ?? BONE
            pen.lineWidth = piece.r * (piece.size === 4 ? 1.3 : 0.9)
            pen.beginPath()
            pen.moveTo(piece.x, high)
            const back = piece.size === 4 ? 0.085 : 0.05
            pen.lineTo(piece.x - piece.vx * back, high - (piece.vy - piece.vz * LIFT) * back)
            pen.stroke()
        }
    }
    pen.globalCompositeOperation = 'source-over'
    for (const isUp of [false, true]) {
        for (const size of [1, 2, 4]) {
            for (const piece of now.loot) {
                if (piece.where === 'field' && piece.size === size && piece.z > 12 === isUp) {
                    const thud = Math.max(0, 1 - piece.sinceThudS / 0.14)
                    const near = 1 + piece.z / 420
                    pen.globalAlpha = isBlinking ? 0.25 : 1
                    stampAt(art, piece, piece.x, piece.y - piece.z * LIFT, near * (1 + thud * 0.3), piece.angle)
                }
            }
        }
    }
    pen.globalAlpha = 1
}

function stampAt(art: Stamps, piece: Loot, x: number, y: number, scale: number, angle: number): void {
    const half = halfOf(piece.r) * scale
    pen.translate(x, y)
    pen.rotate(angle)
    pen.drawImage(art.stamp(piece.color, piece.shape, piece.size), -half, -half, half * 2, half * 2)
    pen.rotate(-angle)
    pen.translate(-x, -y)
}

function drawHero(x: number, y: number, art: Stamps): void {
    const r = 24
    let i = 0
    for (const piece of held) {
        if (piece !== null) {
            const turn = timeS * 1.6 + (i / SLOTS) * Math.PI * 2
            const out = 50 + heroLunge * 14
            const scale = isDoubled(held, piece.color) ? 0.95 : 0.7
            if (scale > 0.9) {
                const glow = piece.r * 2
                pen.drawImage(
                    art.glow(piece.color),
                    x + Math.cos(turn) * out - glow,
                    y + Math.sin(turn) * out - glow,
                    glow * 2,
                    glow * 2,
                )
            }
            stampAt(art, piece, x + Math.cos(turn) * out, y + Math.sin(turn) * out, scale, turn + Math.PI / 2)
        }
        i += 1
    }
    pen.drawImage(art.shadow, x - r * 1.5, y - r * 1.1, r * 3, r * 3)
    pen.beginPath()
    pen.arc(x, y, r, 0, 7)
    pen.lineWidth = 4
    pen.strokeStyle = INK
    pen.stroke()
    pen.fillStyle = heroHurt > 0.4 ? '#ffffff' : BONE
    pen.fill()
    pen.fillStyle = INK
    for (const side of [-1, 1]) {
        pen.beginPath()
        pen.arc(x + side * 8, y - 4, 3.4, 0, 7)
        pen.fill()
    }
}

function drawFight(art: Stamps): void {
    const [hero, foe] = stands()
    const intro = smooth(phaseS / 0.8)
    const [towardX, towardY] = [foe.x - hero.x, foe.y - hero.y]
    const isDone = blowsShown === battle?.blows.length
    const fall = smooth((phaseS - FIGHT_FROM_S - (battle?.lengthS ?? 0)) / 0.5)
    const won = battle?.won === true
    const bossX = foe.x - towardX * 0.3 * bossLunge
    const bossY = foe.y - towardY * 0.3 * bossLunge
    const drop = (1 - intro) ** 2
    bossHere(at + 1, bossX, bossY - drop * 500, 1 + drop, won && isDone ? 'dazed' : 'awake', bossWhite)
    const push = smooth(heroLunge) * 0.42
    const heroY = hero.y + (1 - intro) * floorHeight() * 0.5
    pen.globalAlpha = isDone && !won ? 1 - fall : 1
    drawHero(hero.x + towardX * push, heroY + towardY * push, art)
    pen.globalAlpha = 1
}

function bar(x: number, y: number, w: number, h: number, share: number, ghost: number, paint: string): void {
    pen.fillStyle = INK
    pen.beginPath()
    pen.roundRect(x - 3, y - 3, w + 6, h + 6, (h + 6) / 2)
    pen.fill()
    pen.save()
    pen.beginPath()
    pen.roundRect(x, y, w, h, h / 2)
    pen.clip()
    pen.fillStyle = '#3a3153'
    pen.fillRect(x, y, w, h)
    pen.fillStyle = '#fff'
    pen.fillRect(x, y, w * ghost, h)
    pen.fillStyle = paint
    pen.fillRect(x, y, w * share, h)
    pen.restore()
}

function words(text: string, x: number, y: number, size: number, paint = BONE, weight = 700): void {
    pen.font = `${weight} ${size}px ui-rounded, system-ui, sans-serif`
    pen.textAlign = 'center'
    pen.textBaseline = 'middle'
    pen.lineJoin = 'round'
    pen.lineWidth = size * 0.28
    pen.strokeStyle = INK
    pen.strokeText(text, x, y)
    pen.fillStyle = paint
    pen.fillText(text, x, y)
}

/** Below the floor while you grab: how strong the hands are, against the boss that comes next. */
function drawGauge(): void {
    const next = BOSSES[at + 1]
    if (next === undefined) {
        return
    }
    const [x, w, h] = [slotsX + 6, width - slotsX * 2 - 12, 12]
    const most = Math.max(30, next.need * 1.45)
    const markX = x + (w * next.need) / most
    const isEnough = gauge >= next.need
    bar(x, gaugeY + 6, w, h, Math.min(1, gauge / most), 0, isEnough ? '#8dffb0' : BONE)
    // Between these two marks the fight can go either way.
    const wide = (w * 3) / most
    pen.fillStyle = 'rgba(255,255,255,0.28)'
    pen.fillRect(markX - wide, gaugeY + 6, wide * 2, h)
    pen.save()
    pen.translate(markX, gaugeY + 12)
    paintBoss(pen, at + 1, 14, timeS, isEnough ? 'dazed' : 'awake', 0)
    pen.restore()
}

function drawTray(art: Stamps): void {
    const jolt = trayShake * Math.sin(timeS * 60) * 6
    for (let i = 0; i < SLOTS; i++) {
        const piece = held[i] ?? null
        const x = slotsX + i * (slotSize + 6) + jolt
        const pop = slotPop[i] ?? 0
        const isSet = piece !== null && isDoubled(held, piece.color)
        const isHere = piece !== null && !flying.some((each) => each.piece === piece)
        const paint = piece === null ? '' : (PAINT[piece.color] ?? BONE)
        pen.beginPath()
        pen.roundRect(x, slotsY, slotSize, slotSize, 14)
        pen.fillStyle = '#241d3b'
        pen.fill()
        if (piece !== null && isHere) {
            pen.globalAlpha = isSet ? 0.42 + 0.35 * (setGlow[piece.color] ?? 0) : 0.14
            pen.fillStyle = paint
            pen.fill()
            pen.globalAlpha = 1
        }
        pen.lineWidth = isSet ? 3.5 : 2
        pen.strokeStyle = isSet ? paint : 'rgba(255,255,255,0.16)'
        pen.stroke()
        if (piece === null || !isHere) {
            continue
        }
        const [cx, cy] = [x + slotSize / 2, slotsY + slotSize * 0.43]
        const r = (piece.size === 4 ? 0.3 : piece.size === 2 ? 0.22 : 0.165) * slotSize
        pen.save()
        pen.translate(cx, cy)
        const fit = piece.shape === BLADE ? 0.82 : 1
        const scale = (r / piece.r) * fit * (1 + pop * 0.7) * (isSet ? 1.08 : 1)
        stampAt(art, piece, 0, 0, scale, 0)
        pen.restore()
        // Its worth, in pips: a set shows twice as many.
        const pips = piece.size * (isSet ? 2 : 1)
        const gap = Math.min(7, (slotSize - 10) / 8)
        for (let pip = 0; pip < pips; pip++) {
            pen.beginPath()
            pen.arc(cx + (pip - (pips - 1) / 2) * gap, slotsY + slotSize - 8, gap * 0.36, 0, 7)
            pen.fillStyle = pip >= piece.size ? '#ffffff' : paint
            pen.fill()
        }
    }
    for (const { piece, slot, x, y, ageS } of flying) {
        const along = smooth(ageS / 0.2)
        const toX = slotsX + slot * (slotSize + 6) + slotSize / 2
        const toY = slotsY + slotSize * 0.43
        const fromX = x * unit
        const fromY = top + y * unit
        const [px, py] = [fromX + (toX - fromX) * along, fromY + (toY - fromY) * along - Math.sin(along * Math.PI) * 30]
        pen.globalAlpha = 0.5
        const glow = piece.r * unit * 2.4
        pen.drawImage(art.glow(piece.color), px - glow, py - glow, glow * 2, glow * 2)
        pen.globalAlpha = 1
        stampAt(art, piece, px, py, unit * (1.5 - 0.5 * along), along * 5)
    }
}

/** The six bosses in a row: beaten, next, and to come. */
function drawBossRow(x: number, y: number, r: number, stopped: number): void {
    for (let i = 1; i < BOSSES.length; i++) {
        const isBeaten = i <= at
        pen.save()
        pen.translate(x + (i - 3) * r * 2.7, y)
        pen.globalAlpha = isBeaten ? 0.4 : i === at + 1 ? 1 : 0.75
        paintBoss(pen, i, r * (i === stopped ? 1.35 : 1), timeS, isBeaten ? 'dead' : 'awake', 0)
        pen.restore()
    }
}

function drawTopBar(): void {
    const y = top - 20
    if (phase === 'grab' && field !== null) {
        const left = Math.max(0, 1 - field.nowS / GRAB_S)
        const isLate = left < 0.3
        const paint = isLate && Math.sin(timeS * 20) > 0 ? '#ffffff' : isLate ? '#ff8a6b' : BONE
        const isFull = canFightNow()
        bar(16, y - 6, width - 32 - (isFull ? 84 : 0), 12, left, 0, paint)
        if (isFull) {
            pen.fillStyle = '#8dffb0'
            pen.beginPath()
            pen.roundRect(width - 88, y - 14, 76, 28, 14)
            pen.fill()
            pen.fillStyle = INK
            pen.font = '800 15px ui-rounded, system-ui, sans-serif'
            pen.textAlign = 'center'
            pen.textBaseline = 'middle'
            pen.fillText('Fight', width - 50, y + 1)
        }
        return
    }
    if (phase !== 'over') {
        drawBossRow(width / 2, y, 11, 0)
    }
    // A loudspeaker, with a stroke through it when the sound is off.
    pen.fillStyle = 'rgba(255,255,255,0.55)'
    pen.beginPath()
    pen.moveTo(width - 34, y - 3)
    pen.lineTo(width - 29, y - 3)
    pen.lineTo(width - 23, y - 8)
    pen.lineTo(width - 23, y + 8)
    pen.lineTo(width - 29, y + 3)
    pen.lineTo(width - 34, y + 3)
    pen.fill()
    pen.strokeStyle = 'rgba(255,255,255,0.55)'
    pen.lineWidth = 2
    pen.beginPath()
    if (isMuted) {
        pen.moveTo(width - 36, y + 9)
        pen.lineTo(width - 18, y - 9)
    } else {
        pen.arc(width - 23, y, 6, -0.9, 0.9)
    }
    pen.stroke()
}

/** The boss that waits in the middle for the tap that bursts it. */
function drawWaiting(): void {
    const swelling = phase === 'swell' ? phaseS / SWELL_S : 0
    // It draws itself in, then blows up.
    const scale = swelling > 0 ? 1 - 0.22 * Math.sin(swelling * Math.PI * 0.9) + 0.75 * swelling ** 3 : 1
    const beat = phase === 'ready' ? 0.03 * Math.sin(timeS * 6) : 0
    const jitter = swelling * 6
    const [foe, away] = [stands()[1], phase === 'ready' && at > 0 ? 1 - smooth(phaseS / 0.35) : 0]
    const x = middleX() + (foe.x - middleX()) * away + Math.sin(timeS * 90) * jitter
    const y = middleY() + (foe.y - middleY()) * away + Math.cos(timeS * 77) * jitter
    bossHere(at, x, y, scale + beat, at === 0 ? 'awake' : 'dazed', swelling ** 2 * 0.95)
    if (phase === 'ready') {
        const beatS = (timeS * 0.9) % 1
        const r = bossRadius(at) * bossScale()
        pen.strokeStyle = BONE
        pen.globalAlpha = (1 - beatS) * 0.8
        pen.lineWidth = 3
        pen.beginPath()
        pen.arc(x, y, r * (1.15 + beatS * 0.7), 0, 7)
        pen.stroke()
        pen.globalAlpha = 1
    }
}

const isTouch = matchMedia('(pointer: coarse)').matches

function drawWords(): void {
    const x = width / 2
    const mid = top + floorH * 0.44
    const r = bossRadius(at) * bossScale() * unit
    const small = Math.min(18, width / 21)
    if (phase === 'ready' && at === 0) {
        const title = Math.min(44, width / 10.5)
        words('Ten Second Hoard', x, Math.max(top + title, mid - r - floorH * 0.2), title, '#ffd640', 800)
        words('Grab six. Three of one color count double.', x, mid + r + 40, small)
        const how = isTouch
            ? ['Tap or sweep to take.', 'Tap a slot to throw a piece back.']
            : ['Hold the button and sweep to take.', 'Click a slot to throw back. Space: next fight.']
        for (const [i, text] of how.entries()) {
            words(text, x, mid + r + 40 + (i + 1) * small * 1.6, small * 0.9, '#b8afd0', 600)
        }
        words(isTouch ? 'Tap The Lump' : 'Click The Lump', x, mid + r + 40 + small * 5.4, small * 1.15, '#8dffb0')
    } else if (phase === 'ready') {
        const how = isTouch ? 'Tap' : 'Click, or Space'
        words(`${BOSSES[at]?.name ?? ''} is beaten`, x, mid - r - 40, small * 1.3)
        words(isWon ? 'The last burst!' : `${how}: a bigger burst`, x, mid + r + 42, small, '#8dffb0')
    } else if (phase === 'fight' && phaseS < FIGHT_FROM_S) {
        const foe = stands()[1]
        const above = bossRadius(at + 1) * bossScale() * unit + 44
        const y = isWide() ? top + floorH * 0.12 : Math.max(top + 60, top + foe.y * unit - above)
        words(BOSSES[at + 1]?.name ?? '', isWide() ? x : foe.x * unit, y, small * 1.7)
    }
    if (phase === 'grab' && field !== null && GRAB_S - field.nowS <= 3) {
        const left = GRAB_S - field.nowS
        pen.globalAlpha = 0.16 + 0.3 * (left % 1)
        words(String(Math.ceil(left)), x, mid, Math.min(260, floorH * 0.5), '#ffffff', 800)
        pen.globalAlpha = 1
    }
    if (mutedNoteS > 0) {
        words(isMuted ? 'Sound off' : 'Sound on', width - 60, top + 14, 14)
    }
}

function drawOver(): void {
    const x = width / 2
    const small = Math.min(18, width / 21)
    pen.fillStyle = `rgba(18,15,31,${(isWon ? 0.35 : 0.6) * smooth(phaseS)})`
    pen.fillRect(0, 0, width, height)
    const stopper = isWon ? -1 : at + 1
    const y = top + floorH * 0.36
    const r = Math.min(floorH * 0.17, bossRadius(at + 1) * unit * bossScale() * 1.2)
    if (isWon) {
        words('All five beaten!', x, y, Math.min(40, width / 10), '#ffd640', 800)
    } else {
        pen.save()
        pen.translate(x, y)
        paintBoss(pen, at + 1, r, timeS, 'awake', 0)
        pen.restore()
        words(`${BOSSES[at + 1]?.name ?? ''} stopped you`, x, y - r - 38, Math.min(30, width / 14), BONE, 800)
    }
    const rowY = y + r * 1.35 + 44
    drawBossRow(x, rowY, Math.min(20, width / 22), stopper)
    const [setWord, leftWord] = [sets === 1 ? 'set' : 'sets', leftBigs === 1 ? 'time' : 'times']
    words(
        `Run ${runs}: ${sets} ${setWord}. A big piece left for a set: ${leftBigs} ${leftWord}.`,
        x,
        rowY + 48,
        small * 0.9,
    )
    if (phaseS > 0.9) {
        const lift = Math.abs(Math.sin(timeS * 4)) * 8
        words(isTouch ? 'Tap: again' : 'Click, or Space: again', x, rowY + 92 - lift, small * 1.3, '#8dffb0', 800)
    }
}

function drawFightBars(): void {
    const w = Math.min(width * 0.76, 460)
    const isSide = isWide()
    const boss = { x: isSide ? width * 0.52 : (width - w) / 2, y: top + 14 }
    const hero = { x: isSide ? width * 0.48 - w : (width - w) / 2, y: isSide ? top + 14 : gaugeY - 14 }
    const appear = smooth((phaseS - 0.7) / 0.4)
    pen.globalAlpha = appear
    bar(boss.x, boss.y, w, 16, bossLife, bossGhost, bossSkin(at + 1))
    bar(hero.x, hero.y, w, 16, heroLife, heroGhost, '#8dffb0')
    pen.globalAlpha = 1
}

function draw(): void {
    if (stamps === null || floor === null) {
        return
    }
    pen.setTransform(1, 0, 0, 1, 0, 0)
    pen.drawImage(floor, 0, 0)
    const shakeX = Math.sin(timeS * 91) * shake
    const shakeY = Math.cos(timeS * 83) * shake
    pen.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * shakeX, dpr * (top + shakeY))
    if (phase === 'ready' || phase === 'swell') {
        drawWaiting()
    } else if (phase === 'fight') {
        drawFight(stamps)
    } else if (field !== null) {
        drawHusk(field.nowS)
        drawLoot(field, stamps)
    }
    sparks.draw(pen)
    pen.setTransform(dpr, 0, 0, dpr, 0, 0)
    if (flash > 0.01) {
        pen.fillStyle = `rgba(255,244,214,${flash * 0.85})`
        pen.fillRect(0, 0, width, height)
    }
    if (phase === 'over') {
        drawOver()
    } else if (phase !== 'ready' || at > 0) {
        drawTray(stamps)
    }
    if (phase === 'grab') {
        drawGauge()
    } else if (phase === 'fight') {
        drawFightBars()
    }
    drawTopBar()
    drawWords()
}

/** Everything that only fades, once a frame. */
function settle(dt: number): void {
    timeS += dt
    const soon = (rate: number) => Math.exp(-rate * dt)
    shake *= soon(9)
    flash *= soon(9)
    trayShake *= soon(8)
    bossWhite *= soon(12)
    bossLunge *= soon(7)
    heroLunge *= soon(8)
    heroHurt *= soon(9)
    mutedNoteS -= dt
    bossGhost += (bossLife - bossGhost) * (1 - soon(4))
    heroGhost += (heroLife - heroGhost) * (1 - soon(4))
    gauge += (power(held) - gauge) * (1 - soon(14))
    for (let i = 0; i < SLOTS; i++) {
        slotPop[i] = (slotPop[i] ?? 0) * soon(11)
    }
    for (let color = 0; color < 3; color++) {
        setGlow[color] = (setGlow[color] ?? 0) * soon(3)
    }
    for (let i = flying.length - 1; i >= 0; i--) {
        const each = flying[i]
        if (each !== undefined) {
            each.ageS += dt
            if (each.ageS > 0.2) {
                slotPop[each.slot] = 1
                flying.splice(i, 1)
            }
        }
    }
}

let lastMs = 0
let owedS = 0

function frame(nowMs: number): void {
    const dt = Math.min(0.05, (nowMs - lastMs) / 1000)
    lastMs = nowMs
    // Slow for a moment after the bang and at the last blow, then back to full speed.
    const speed = slowS > 0 ? 0.22 + 0.78 * (1 - Math.min(1, slowS / 0.35)) : 1
    slowS -= dt
    owedS += dt * speed
    while (owedS >= STEP_S) {
        step(STEP_S)
        owedS -= STEP_S
    }
    settle(dt)
    sparks.step(dt * speed)
    draw()
    requestAnimationFrame(frame)
}

new ResizeObserver(layout).observe(page)
layout()
newRun()
requestAnimationFrame(frame)

// For the script that plays the page in a headless browser: `?watch` shows it where the pieces are.
if (query.has('watch')) {
    Object.assign(globalThis, {
        hoard: () => ({ phase, phaseS, at, held, loot: field?.loot ?? [], unit, top, slotsX, slotsY, slotSize, runs }),
    })
}
