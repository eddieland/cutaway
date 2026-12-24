/**
 * Let One Go, a prototype: by day you place guns, walls and a shed of cheap crates. By night you watch. A raider who
 * gets home with a crate shows the others the way, so whom you let go decides where they all come tomorrow.
 *
 * `?seed=7` plays a given land.
 */
import { el } from '@cutaway/shell'

import { wallDistance } from './land.ts'
import type { Spot } from './land.ts'
import { Picture, drawPiece } from './picture.ts'
import { NIGHTS, RULES, Raid, STEP_S } from './raid.ts'
import type { Happening, Kind, Piece } from './raid.ts'

import './style.css'

const HOLD_MS = 480
/** Screen pixels a finger may slip and still be a tap. */
const SLIP_PX = 9
/** A dragged piece stays this far above a finger, which would hide it. */
const LIFT_PX = 44
const KINDS: readonly Kind[] = ['gun', 'wall', 'shed']
const NAMES: Readonly<Record<Kind, string>> = { gun: 'Gun', wall: 'Wall', shed: 'Bait' }

const root = document.querySelector('#let-one-go')
if (!(root instanceof HTMLElement)) {
    throw new TypeError('no #let-one-go')
}

const app = root

const button = (className: string, text: string, label: string): HTMLButtonElement => {
    const made = el('button', className, text)
    made.type = 'button'
    made.ariaLabel = label
    return made
}

const canvas = el('canvas', 'field')
const top = el('header', 'top')
const count = el('div', 'count')
const nightName = el('div', 'night-name')
const again = button('again', '↻', 'Start over')
const sun = el('i', 'sun')
const bar = el('div', 'bar')
bar.append(sun)
top.append(count, nightName, again)
const foot = el('footer', 'foot')
const forecast = el('div', 'forecast')
const hint = el('p', 'hint')
hint.ariaLive = 'polite'
const tray = el('div', 'tray')
const go = button('go', 'Night', 'Start the night')
const tools = new Map<Kind, { readonly box: HTMLButtonElement; readonly left: HTMLElement }>()
for (const [i, kind] of KINDS.entries()) {
    const box = button('tool', '', NAMES[kind])
    const icon = el('canvas', 'icon')
    icon.width = 96
    icon.height = 72
    const pen = icon.getContext('2d')
    if (pen) {
        pen.setTransform(kind === 'wall' ? 1.6 : 2.5, 0, 0, kind === 'wall' ? 1.6 : 2.5, 48, 36)
        drawPiece(pen, kind, kind === 'gun' ? -0.7 : kind === 'wall' ? -0.25 : 0, RULES.gunShells, RULES.baitCrates)
    }
    const left = el('b', 'left')
    box.append(icon, el('span', '', NAMES[kind]), left, el('kbd', '', String(i + 1)))
    box.addEventListener('click', () => {
        pick(kind)
    })
    tools.set(kind, { box, left })
    tray.append(box)
}
tray.append(go)
foot.append(forecast, hint, tray)
const end = el('section', 'end')
end.hidden = true
root.append(canvas, bar, top, foot, end)

const asked = Number(new URLSearchParams(location.search).get('seed') ?? '')
// A new land for each game. The seed is all that is random: the same one gives the same raiders.
let seed = asked || crypto.getRandomValues(new Uint32Array(1)).reduce((_, n) => n % 100_000, 0)
let raid = newRaid()
const picture = new Picture(canvas, raid)
let tool: Kind = 'shed'
let held: Piece | null = null
let holding = 0
/** What has been said once this game. */
const told = new Set<string>()

let belowPx = 150

function newRaid(): Raid {
    // The same field, turned to lie the way the screen does.
    return innerWidth > innerHeight ? new Raid(seed, 520, 360) : new Raid(seed, 360, 520)
}

function fit(): void {
    // By night the buttons are gone, but the field stays where it was.
    if (raid.phase === 'day') {
        belowPx = foot.getBoundingClientRect().height + 6
    }
    picture.fit(raid, innerWidth, innerHeight, top.getBoundingClientRect().height + 6, belowPx)
}

function restart(): void {
    seed += asked ? 0 : 1
    raid = newRaid()
    tool = 'shed'
    held = null
    told.clear()
    end.hidden = true
    refresh()
    fit()
}

function pick(kind: Kind): void {
    tool = kind
    refresh()
}

/** Distance from a spot to the nearest trail that is still worth something. */
function trailNear(at: Spot): number {
    let least = Infinity
    for (const trail of raid.trails) {
        for (const point of trail.points) {
            least = Math.min(least, Math.hypot(point.x - at.x, point.y - at.y))
        }
    }
    return least
}

/** One line, about the next thing to do. By the third morning it only speaks when something is off. */
function advice(): string {
    const { shed, night } = raid
    if (night === 0) {
        return 'You have nothing to defend with tonight. Watch who gets home.'
    }
    if (!shed) {
        return night === 1
            ? 'Tonight they follow these trails. Put the bait on one of them.'
            : 'The bait is not out. Nobody will go anywhere but the vault.'
    }
    const { vault } = raid
    if (Math.hypot(shed.x - vault.x, shed.y - vault.y) < RULES.vaultSight) {
        return 'The bait is so close that they will see the vault from it.'
    }
    if (trailNear(shed) > RULES.shedSight) {
        return 'The bait is not on a trail, so few will pass it.'
    }
    if (raid.left('gun') > 0) {
        return night === 1
            ? 'Guns shoot everyone near them. If a bait thief gets home, more will follow.'
            : 'A gun is still in the tray.'
    }
    const watcher = raid.pieces.some(
        (piece) => piece.kind === 'gun' && Math.hypot(piece.x - shed.x, piece.y - shed.y) < RULES.gunRange,
    )
    if (watcher) {
        return 'A gun reaches the bait. The thieves there will not get home.'
    }
    if (raid.left('wall') > 0 && night === 1) {
        return 'They walk round walls or climb them slowly. Tap a wall to turn it.'
    }
    return night === 1 ? 'Drag to move, hold to remove. Ready? Press Night.' : ''
}

/** What last night did, said first thing in the morning. */
function lesson(): string {
    const last = raid.reports.at(-1)
    if (!last) {
        return ''
    }
    if (last.night === 0) {
        return `${last.vaultHome} got home with a crate. Each left a trail.`
    }
    const lost = last.cratesLost === 0 ? 'No crate lost.' : `${last.cratesLost} lost.`
    if (last.baitHome > 0) {
        return last.night === 1
            ? `${lost} ${last.baitHome} got home with bait, so more go there tonight.`
            : `${lost} ${last.fooled} fell for the bait. ${last.wise} saw through it and went on to the vault.`
    }
    return raid.shed
        ? `${lost} No bait thief got home, so nobody tells of the bait.`
        : `${lost} ${last.shot} shot, and the dead tell nobody the way.`
}

function part(color: string, number: number, text: string): HTMLElement {
    const box = el('span', color)
    box.append(el('b', '', String(number)), ` ${text}`)
    return box
}

/** How many will come along the red and the green trails, and how many know none. */
function drawForecast(): void {
    forecast.replaceChildren()
    if (raid.phase === 'over') {
        return
    }
    if (raid.phase === 'night') {
        const tally = { shot: 0, vault: 0, shed: 0 }
        for (const piece of raid.pieces) {
            tally.shot += piece.kills
        }
        for (const trail of raid.fresh) {
            tally[trail.goal] += 1
        }
        forecast.append(part('red', tally.vault, 'home from the vault'))
        if (raid.night > 0) {
            forecast.append(part('green', tally.shed, 'home with bait'), part('gold', tally.shot, 'shot'))
        }
        return
    }
    const all = RULES.raiders[raid.night] ?? 0
    const follow = all * raid.following
    const sum = raid.trails.reduce((total, trail) => total + trail.strength, 0) || 1
    const green = raid.trails.reduce((total, trail) => total + (trail.goal === 'shed' ? trail.strength : 0), 0)
    const toBait = Math.round((follow * green) / sum)
    const toVault = Math.round(follow - (follow * green) / sum)
    if (raid.night === 0) {
        forecast.append(part('blue', all, 'raiders tonight. None knows the way.'))
        return
    }
    forecast.append(part('red', toVault, 'to the vault'))
    if (toBait > 0) {
        forecast.append(part('green', toBait, 'to the bait'))
    }
    forecast.append(part('blue', all - toBait - toVault, 'with no trail'))
}

/** Bring everything around the canvas in step with the game. */
function refresh(): void {
    const { phase, night } = raid
    app.dataset['phase'] = phase
    app.toggleAttribute('data-first', night === 0)
    count.replaceChildren(el('b', '', String(raid.crates)), ` of ${RULES.crates} crates`)
    nightName.textContent = `Night ${Math.min(NIGHTS, night + 1)} of ${NIGHTS}`
    for (const [kind, { box, left }] of tools) {
        left.textContent = String(raid.left(kind))
        box.ariaPressed = String(kind === tool)
        box.toggleAttribute('data-none', raid.left(kind) === 0)
    }
    drawForecast()
    if (phase === 'day') {
        const tip = advice()
        const fresh = told.has(`lesson ${night}`) ? '' : lesson()
        hint.textContent = [fresh, tip].filter(Boolean).join(' ')
    }
}

function startNight(): void {
    if (raid.phase !== 'day') {
        return
    }
    holding = 0
    held = null
    raid.startNight()
    picture.nightfall()
    hint.textContent = raid.night === 0 ? 'They do not know where the vault is. A few will find it.' : ''
    refresh()
}

/** The first time something matters, words appear where it happens. */
function tellOnce(key: string, at: Spot, text: string, color: string): void {
    if (!told.has(key)) {
        told.add(key)
        picture.say(at, text, color)
    }
}

function heard(list: readonly Happening[]): void {
    for (const it of list) {
        if (it.what === 'grab') {
            tellOnce('grab', it, 'has a crate!', '#ffd678')
        } else if (it.what === 'bait') {
            tellOnce('bait', it, 'takes the bait', '#7df5cd')
        } else if (it.what === 'empty') {
            tellOnce('empty', it, 'finds it empty, goes home', '#b4c4f4')
        } else if (it.what === 'home') {
            const red = it.raider.loot === 'vault'
            tellOnce(`home ${it.raider.loot}`, it, 'home: others will follow', red ? '#ff9d80' : '#7df5cd')
        }
    }
    if (list.some((it) => it.what === 'home' || it.what === 'shot' || it.what === 'grab')) {
        count.replaceChildren(el('b', '', String(raid.crates)), ` of ${RULES.crates} crates`)
        drawForecast()
    }
}

function sunrise(): void {
    picture.morning()
    if (raid.phase === 'over') {
        finish()
    } else if (raid.night > 1) {
        tool = 'gun'
    }
    refresh()
}

function finish(): void {
    const sum = (of: (report: (typeof raid.reports)[number]) => number): number =>
        raid.reports.reduce((total, report) => total + of(report), 0)
    const spared = sum((report) => report.baitHome)
    const fooled = sum((report) => report.fooled)
    const title = raid.crates > 0 ? `${raid.crates} crates left` : 'The vault is empty'
    const why =
        spared > 0
            ? `You let ${spared} go with bait. ${fooled} raiders went home with nothing.`
            : `You let nobody go with bait. So ${sum((r) => r.vaultHome)} took theirs from the vault.`
    const once = button('go', 'Again', 'Play again')
    once.addEventListener('click', restart)
    const nights = el('p', 'nights')
    for (const report of raid.reports) {
        nights.append(el('span', report.cratesLost > 0 ? 'bad' : '', report.cratesLost ? `−${report.cratesLost}` : '0'))
    }
    end.replaceChildren(el('h1', '', title), nights, el('p', '', why), once)
    end.hidden = false
}

// ---------------------------------------------------------------------------------------------- placing by hand

function pieceAt(at: Spot, reach: number): Piece | null {
    let best: Piece | null = null
    let least = reach
    for (const piece of raid.pieces) {
        const far =
            piece.kind === 'wall'
                ? wallDistance(piece, at.x, at.y)
                : Math.max(0, Math.hypot(piece.x - at.x, piece.y - at.y) - 8)
        if (far < least) {
            least = far
            best = piece
        }
    }
    return best
}

/** A new wall stands across the way to the vault. */
const across = (at: Spot): number => Math.atan2(at.y - raid.vault.y, at.x - raid.vault.x) + Math.PI / 2

function put(at: Spot): Piece | null {
    const piece = raid.place(tool, at.x, at.y, across(at))
    if (piece) {
        // After the bait come the guns, and after the guns the walls.
        const next = KINDS.find((kind) => raid.left(kind) > 0)
        if (raid.left(tool) === 0 && next) {
            tool = next
        }
        told.add(`lesson ${raid.night}`)
    }
    refresh()
    if (!piece) {
        hint.textContent = `Every ${NAMES[tool].toLowerCase()} is out. Drag one to move it, or hold it to take it back.`
    }
    return piece
}

interface Press {
    readonly id: number
    readonly startX: number
    readonly startY: number
    readonly startMs: number
    readonly touch: boolean
    /** From the finger to the middle of the piece, in field units. */
    grip: Spot
    piece: Piece | null
    dragging: boolean
}
let press: Press | null = null

canvas.addEventListener('pointerdown', (event) => {
    if (raid.phase !== 'day' || raid.night === 0 || press) {
        return
    }
    event.preventDefault()
    const at = picture.toField(event.clientX, event.clientY)
    const touch = event.pointerType !== 'mouse'
    // With something left to place, only a press right on a piece takes hold of it.
    const reach = touch ? (raid.left(tool) > 0 ? 8 : 22) : 4
    const piece = pieceAt(at, reach / picture.scale)
    if (event.button === 2) {
        if (piece) {
            raid.remove(piece)
            refresh()
        }
        return
    }
    canvas.setPointerCapture(event.pointerId)
    held = piece
    press = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startMs: event.timeStamp,
        touch,
        grip: piece ? { x: piece.x - at.x, y: piece.y - at.y } : { x: 0, y: 0 },
        piece,
        dragging: false,
    }
})

canvas.addEventListener('pointermove', (event) => {
    if (press?.id !== event.pointerId) {
        return
    }
    const at = picture.toField(event.clientX, event.clientY)
    if (!press.dragging) {
        if (Math.hypot(event.clientX - press.startX, event.clientY - press.startY) < SLIP_PX) {
            return
        }
        press.dragging = true
        holding = 0
        press.piece ??= put(at)
        held = press.piece
    }
    if (press.piece) {
        const lift = press.touch ? LIFT_PX / picture.scale : 0
        raid.move(press.piece, at.x + press.grip.x, at.y + press.grip.y - lift)
    }
})

function letGo(event: PointerEvent): void {
    if (press?.id !== event.pointerId) {
        return
    }
    const { piece, dragging } = press
    press = null
    held = null
    holding = 0
    if (event.type === 'pointerup' && !dragging) {
        if (!piece) {
            put(picture.toField(event.clientX, event.clientY))
        } else if (piece.kind === 'wall') {
            piece.angle += Math.PI / 4
        }
    }
    refresh()
}
canvas.addEventListener('pointerup', letGo)
canvas.addEventListener('pointercancel', letGo)
canvas.addEventListener('contextmenu', (event) => {
    event.preventDefault()
})

/** A finger that stays on a piece takes it away. */
function hold(nowMs: number): void {
    if (press?.piece && !press.dragging) {
        const share = (nowMs - press.startMs) / HOLD_MS
        holding = Math.max(0, Math.min(1, (share - 0.3) / 0.7))
        if (share >= 1) {
            raid.remove(press.piece)
            press = null
            held = null
            holding = 0
            refresh()
        }
    }
}

go.addEventListener('click', () => {
    startNight()
    // So that the space bar does not press it a second time.
    go.blur()
})
again.addEventListener('click', () => {
    restart()
    again.blur()
})
addEventListener('keydown', (event) => {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return
    }
    const kind = KINDS[Number(event.key) - 1]
    if (kind) {
        pick(kind)
    } else if (event.key === ' ') {
        event.preventDefault()
        if (raid.phase === 'over') {
            restart()
        } else {
            startNight()
        }
    } else if (event.key.toLowerCase() === 'r') {
        restart()
    }
})
addEventListener('resize', fit)

const atNight = (): boolean => raid.phase === 'night'

let beforeMs = 0
let owedS = 0
function frame(nowMs: number): void {
    const dtS = Math.min(0.1, Math.max(0, (nowMs - beforeMs) / 1000))
    beforeMs = nowMs
    hold(nowMs)
    if (atNight()) {
        owedS += dtS
        while (owedS >= STEP_S && atNight()) {
            owedS -= STEP_S
            raid.step()
            picture.happened(raid.happenings)
            heard(raid.happenings)
        }
        sun.style.transform = `scaleX(${raid.timeS / 30})`
        if (!atNight()) {
            sunrise()
        }
    } else {
        owedS = 0
    }
    picture.draw(dtS, owedS, { held, holding, tool })
    requestAnimationFrame(frame)
}

refresh()
fit()
requestAnimationFrame(frame)
