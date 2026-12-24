/** Everything on the canvas, seen from above. The river of raiders and the trails are what the light is for. */
import { createRng } from '@cutaway/core'

import { WALL_LENGTH, woods } from './land.ts'
import type { Spot } from './land.ts'
import { NIGHT_S, RULES } from './raid.ts'
import type { Goal, Happening, Kind, Piece, Raid, Raider, Trail } from './raid.ts'

type Pen = CanvasRenderingContext2D

/** Red leads to the vault, green to the shed, and blue does not know. The same three colors everywhere. */
const RED = '255, 92, 56'
const GREEN = '52, 232, 172'
const BLUE = '120, 146, 214'
const GOLD = '255, 214, 120'
const FULL = Math.PI * 2
/** The layer of light behind the raiders is drawn this much coarser, which also softens it. */
const WAKE_COARSE = 2.5
const FADE_EVERY_S = 0.07

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const colorOf = (goal: Goal): string => (goal === 'vault' ? RED : GREEN)

function layer(width: number, height: number): Pen {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width))
    canvas.height = Math.max(1, Math.round(height))
    const pen = canvas.getContext('2d')
    if (!pen) {
        throw new Error('no 2D canvas')
    }
    return pen
}

/** A soft round light, made once and stamped hundreds of times a frame. */
function light(color: string, core: number): HTMLCanvasElement {
    const pen = layer(64, 64)
    const fade = pen.createRadialGradient(32, 32, 0, 32, 32, 32)
    fade.addColorStop(0, `rgba(${color}, 1)`)
    fade.addColorStop(core, `rgba(${color}, 0.42)`)
    fade.addColorStop(1, `rgba(${color}, 0)`)
    pen.fillStyle = fade
    pen.fillRect(0, 0, 64, 64)
    return pen.canvas
}

const circle = (pen: Pen, x: number, y: number, radius: number): void => {
    pen.beginPath()
    pen.arc(x, y, radius, 0, FULL)
}

function crate(pen: Pen, x: number, y: number, size: number, cheap: boolean): void {
    pen.fillStyle = cheap ? '#2b8f72' : '#d99a3c'
    pen.fillRect(x - size / 2, y - size / 2, size, size)
    pen.strokeStyle = cheap ? '#a5f3d6' : '#ffe2a4'
    pen.lineWidth = size * 0.13
    pen.strokeRect(x - size * 0.4, y - size * 0.4, size * 0.8, size * 0.8)
}

/** One piece, at the origin of the pen. The buttons draw themselves with this too. */
export function drawPiece(pen: Pen, kind: Kind, angle: number, shells: number, cheapCrates: number): void {
    pen.save()
    if (kind === 'gun') {
        pen.fillStyle = 'rgba(0, 0, 0, 0.35)'
        circle(pen, 1.5, 2, 9.5)
        pen.fill()
        pen.fillStyle = '#39465e'
        circle(pen, 0, 0, 9)
        pen.fill()
        // The ring is what is left in the gun tonight.
        pen.strokeStyle = shells > 0 ? '#ffd678' : '#59617a'
        pen.lineWidth = 2
        pen.beginPath()
        pen.arc(0, 0, 8, -Math.PI / 2, -Math.PI / 2 + FULL * Math.max(0.001, shells / RULES.gunShells))
        pen.stroke()
        pen.rotate(angle)
        pen.fillStyle = '#dfe7f5'
        pen.fillRect(-3, -2, 15, 4)
        circle(pen, 0, 0, 4.2)
        pen.fill()
    } else if (kind === 'wall') {
        pen.rotate(angle)
        pen.fillStyle = 'rgba(0, 0, 0, 0.35)'
        pen.fillRect(-WALL_LENGTH / 2 + 1, -2, WALL_LENGTH, 8)
        for (let i = 0; i < 6; i++) {
            const wide = WALL_LENGTH / 6
            pen.fillStyle = i % 2 ? '#8b93a8' : '#a4acc0'
            pen.fillRect(-WALL_LENGTH / 2 + i * wide + 0.5, -4, wide - 1, 8)
        }
    } else {
        pen.fillStyle = 'rgba(0, 0, 0, 0.35)'
        pen.fillRect(-10, -8, 23, 21)
        pen.fillStyle = '#6d4c3c'
        pen.fillRect(-12, -10, 24, 20)
        pen.fillStyle = '#8a6250'
        pen.fillRect(-12, -10, 24, 8)
        for (let i = 0; i < cheapCrates; i++) {
            crate(pen, -7 + i * 7, 4, 5.6, true)
        }
    }
    pen.restore()
}

interface Words extends Spot {
    readonly text: string
    readonly color: string
    ageS: number
}

interface Flash extends Spot {
    readonly from: Spot
    ageS: number
}

export interface Look {
    /** The piece under a finger, drawn with its ring. */
    readonly held: Piece | null
    /** 0 to 1 while a finger holds still on a piece: at 1 it is taken away. */
    readonly holding: number
    readonly tool: Kind
}

export class Picture {
    readonly #pen: Pen
    #raid: Raid
    #scale = 1
    #left = 0
    #top = 0
    #ratio = 1
    #ground: Pen = layer(1, 1)
    #trails: Pen = layer(1, 1)
    #wake: Pen = layer(1, 1)
    #dark = 0
    #clockS = 0
    #shake = 0
    #fadeS = 0
    #lit = 0
    readonly #lights = {
        red: light('255, 104, 44', 0.25),
        green: light('16, 216, 140', 0.22),
        blue: light(BLUE, 0.22),
        gold: light(GOLD, 0.3),
    }
    #words: Words[] = []
    #flashes: Flash[] = []
    #fallen: Flash[] = []
    /** How long each of tonight's trails has been alight. */
    readonly #alight = new Map<Trail, number>()

    constructor(canvas: HTMLCanvasElement, raid: Raid) {
        const pen = canvas.getContext('2d', { alpha: false })
        if (!pen) {
            throw new Error('no 2D canvas')
        }
        this.#pen = pen
        this.#raid = raid
    }

    /** A new game, or a new size of window. `above` and `below` are what the buttons cover. */
    fit(raid: Raid, width: number, height: number, above: number, below: number): void {
        this.#raid = raid
        this.#ratio = Math.min(2, devicePixelRatio || 1)
        const { canvas } = this.#pen
        canvas.width = Math.round(width * this.#ratio)
        canvas.height = Math.round(height * this.#ratio)
        this.#scale = Math.min((width - 8) / raid.width, (height - above - below) / raid.height)
        this.#left = (width - raid.width * this.#scale) / 2
        this.#top = above + (height - above - below - raid.height * this.#scale) / 2
        this.#ground = layer(canvas.width, canvas.height)
        this.#trails = layer(canvas.width, canvas.height)
        this.#wake = layer(canvas.width / WAKE_COARSE, canvas.height / WAKE_COARSE)
        this.#paintGround()
        this.morning()
    }

    /** From a place on the screen to a place on the field. */
    toField(x: number, y: number): Spot {
        return { x: (x - this.#left) / this.#scale, y: (y - this.#top) / this.#scale }
    }

    get scale(): number {
        return this.#scale
    }

    #view(pen: Pen, coarse = 1): void {
        const s = (this.#scale * this.#ratio) / coarse
        pen.setTransform(s, 0, 0, s, (this.#left * this.#ratio) / coarse, (this.#top * this.#ratio) / coarse)
    }

    #paintGround(): void {
        const pen = this.#ground
        const { width, height } = pen.canvas
        pen.setTransform(1, 0, 0, 1, 0, 0)
        pen.fillStyle = '#29384a'
        pen.fillRect(0, 0, width, height)
        this.#view(pen)
        const near = this.toField(0, 0)
        const far = this.toField(width / this.#ratio, height / this.#ratio)
        const { seed, vault } = this.#raid
        const rng = createRng(seed).fork('ground')
        // Patches of lighter and darker grass, then the woods.
        for (let y = near.y; y < far.y + 20; y += 20) {
            for (let x = near.x; x < far.x + 20; x += 20) {
                pen.fillStyle = rng.chance(0.5) ? 'rgba(92, 122, 128, 0.11)' : 'rgba(14, 24, 42, 0.13)'
                circle(pen, x + rng.range(-9, 9), y + rng.range(-9, 9), rng.range(8, 26))
                pen.fill()
            }
        }
        for (let y = near.y; y < far.y + 9; y += 9) {
            for (let x = near.x; x < far.x + 9; x += 9) {
                const tx = x + rng.range(-4, 4)
                const ty = y + rng.range(-4, 4)
                const clear = Math.hypot(tx - vault.x, ty - vault.y) > 44
                if (rng.next() < woods(seed, tx, ty) * 0.95 && clear) {
                    const size = rng.range(3.4, 6.6)
                    pen.fillStyle = 'rgba(8, 14, 26, 0.5)'
                    circle(pen, tx + 1.6, ty + 2.2, size)
                    pen.fill()
                    pen.fillStyle = rng.chance(0.5) ? '#26474a' : '#2c5050'
                    circle(pen, tx, ty, size)
                    pen.fill()
                    pen.fillStyle = 'rgba(130, 180, 164, 0.16)'
                    circle(pen, tx - size * 0.25, ty - size * 0.3, size * 0.5)
                    pen.fill()
                }
            }
        }
        // The field goes dark at its edge. That is where they come from.
        const { width: w, height: h } = this.#raid
        const edge = pen.createRadialGradient(0, 0, 0.8, 0, 0, 1.55)
        edge.addColorStop(0, 'rgba(7, 11, 22, 0)')
        edge.addColorStop(1, 'rgba(7, 11, 22, 0.88)')
        pen.translate(vault.x, vault.y)
        pen.scale(w / 2, h / 2)
        pen.fillStyle = edge
        pen.fillRect(-20, -20, 40, 40)
    }

    #line(pen: Pen, points: readonly Spot[], from = 0): void {
        pen.beginPath()
        for (let i = Math.max(1, Math.floor(from * points.length)); i < points.length; i++) {
            const a = points[i - 1]
            const b = points[i]
            if (a && b) {
                pen.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2)
            }
        }
    }

    #glow(pen: Pen, trail: Trail, strength: number, from = 0): void {
        const color = colorOf(trail.goal)
        const bright = Math.min(1, strength)
        pen.lineCap = 'round'
        pen.lineJoin = 'round'
        this.#line(pen, trail.points, from)
        for (const [width, alpha] of [
            [20, 0.07],
            [9, 0.14],
            [3.6, 0.34],
            [1.2, 0.62],
        ] as const) {
            pen.lineWidth = width
            pen.strokeStyle = `rgba(${color}, ${alpha * bright})`
            pen.stroke()
        }
    }

    /** The trails that tomorrow's raiders know, painted once. */
    morning(): void {
        const pen = this.#trails
        pen.setTransform(1, 0, 0, 1, 0, 0)
        pen.globalCompositeOperation = 'source-over'
        pen.clearRect(0, 0, pen.canvas.width, pen.canvas.height)
        this.#view(pen)
        pen.globalCompositeOperation = 'lighter'
        for (const trail of this.#raid.trails) {
            this.#glow(pen, trail, trail.strength)
        }
        this.#lit = 0
        this.#alight.clear()
    }

    nightfall(): void {
        const pen = this.#wake
        pen.setTransform(1, 0, 0, 1, 0, 0)
        pen.clearRect(0, 0, pen.canvas.width, pen.canvas.height)
        this.#words = []
        this.#flashes = []
        this.#fallen = []
        this.#lit = 1
    }

    say(at: Spot, text: string, color: string): void {
        this.#words.push({ x: at.x, y: at.y, text, color, ageS: 0 })
    }

    /** Called after each step of the night. */
    happened(list: readonly Happening[]): void {
        for (const it of list) {
            if (it.what === 'shot') {
                this.#flashes.push({ x: it.x, y: it.y, from: { x: it.from.x, y: it.from.y }, ageS: 0 })
                this.#fallen.push({ x: it.x, y: it.y, from: it.from, ageS: 0 })
            } else if (it.what === 'grab') {
                this.#shake = 1
            }
        }
    }

    draw(dtS: number, aheadS: number, look: Look): void {
        const pen = this.#pen
        const raid = this.#raid
        const night = raid.phase === 'night'
        this.#clockS += dtS
        // The sky pales in the last seconds, which is also when they give up.
        const target = night ? 1 - Math.max(0, raid.timeS - NIGHT_S + 2.5) * 0.3 : 0
        this.#dark += (target - this.#dark) * Math.min(1, dtS * 3)
        this.#lit += ((night ? 1 : 0) - this.#lit) * Math.min(1, dtS * 3)
        const { canvas } = pen

        pen.setTransform(1, 0, 0, 1, 0, 0)
        pen.globalCompositeOperation = 'source-over'
        pen.drawImage(this.#ground.canvas, 0, 0)
        pen.fillStyle = `rgba(5, 8, 22, ${0.2 + this.#dark * 0.5})`
        pen.fillRect(0, 0, canvas.width, canvas.height)

        pen.globalCompositeOperation = 'lighter'
        const breath = 0.9 + Math.sin(this.#clockS * 1.8) * 0.1
        pen.globalAlpha = lerp(breath, 0.5, this.#lit)
        pen.drawImage(this.#trails.canvas, 0, 0)
        pen.globalAlpha = 1
        this.#view(pen)
        this.#rings(pen, look)
        if (night) {
            this.#tonight(pen, dtS)
        } else if (raid.phase === 'day') {
            this.#sparks(pen)
        }
        this.#river(pen, dtS, aheadS, night)

        this.#view(pen)
        pen.globalCompositeOperation = 'source-over'
        this.#vault(pen, dtS)
        for (const piece of raid.pieces) {
            this.#piece(pen, piece, look, night)
        }
        this.#tallies(pen, night)
        if (night) {
            this.#raiders(pen, aheadS)
        }
        this.#shots(pen, dtS)
        this.#talk(pen, dtS)
    }

    #rings(pen: Pen, look: Look): void {
        const raid = this.#raid
        for (const piece of raid.pieces) {
            if (piece.kind === 'gun') {
                const held = piece === look.held
                const alpha = held ? 0.16 : lerp(0.075, 0.035, this.#dark)
                circle(pen, piece.x, piece.y, RULES.gunRange)
                pen.fillStyle = `rgba(${GOLD}, ${alpha})`
                pen.fill()
                pen.strokeStyle = `rgba(${GOLD}, ${alpha * 2.4})`
                pen.lineWidth = 1
                pen.stroke()
            }
        }
        // Whoever finds the shed empty inside this ring sees the vault and goes there.
        const placing = raid.phase === 'day' && raid.night > 0
        const showSight = look.held ? look.held.kind === 'shed' : look.tool === 'shed' && !raid.shed
        if (placing && showSight) {
            circle(pen, raid.vault.x, raid.vault.y, RULES.vaultSight)
            pen.setLineDash([4, 6])
            pen.strokeStyle = `rgba(${GOLD}, 0.6)`
            pen.lineWidth = 1.2
            pen.stroke()
            pen.setLineDash([])
            pen.fillStyle = `rgba(${GOLD}, 0.8)`
            pen.font = '600 9px system-ui, sans-serif'
            pen.textAlign = 'center'
            pen.fillText('too close: they see the vault', raid.vault.x, raid.vault.y - RULES.vaultSight - 5)
        }
    }

    /** Trails that are being made tonight run back from the edge to where the crate was. */
    #tonight(pen: Pen, dtS: number): void {
        for (const trail of this.#raid.fresh) {
            const ageS = (this.#alight.get(trail) ?? 0) + dtS
            this.#alight.set(trail, ageS)
            const shown = Math.min(1, ageS / 1.1)
            this.#glow(pen, { ...trail, points: trail.points.slice(0, Math.ceil(trail.points.length * shown)) }, 0.85)
            if (shown < 1) {
                const head = trail.points[Math.floor((trail.points.length - 1) * shown)]
                if (head) {
                    const image = trail.goal === 'vault' ? this.#lights.red : this.#lights.green
                    pen.drawImage(image, head.x - 22, head.y - 22, 44, 44)
                }
            }
        }
    }

    /** By day, lights run along each trail the way tomorrow's raiders will walk it: more for a stronger trail. */
    #sparks(pen: Pen): void {
        for (const [index, trail] of this.#raid.trails.entries()) {
            const image = trail.goal === 'vault' ? this.#lights.red : this.#lights.green
            const count = Math.max(1, Math.round(trail.strength * 6))
            const size = 5 + trail.strength * 5
            for (let i = 0; i < count; i++) {
                const along = (this.#clockS * (30 / (trail.points.length * 7)) + i / count + index * 0.37) % 1
                const at = along * (trail.points.length - 1)
                const a = trail.points[Math.floor(at)]
                const b = trail.points[Math.ceil(at)]
                if (a && b) {
                    pen.globalAlpha = Math.min(1, along * 6) * (0.45 + trail.strength * 0.5)
                    const x = lerp(a.x, b.x, at % 1)
                    const y = lerp(a.y, b.y, at % 1)
                    pen.drawImage(image, x - size, y - size, size * 2, size * 2)
                }
            }
        }
        pen.globalAlpha = 1
    }

    #lightOf(raider: Raider): HTMLCanvasElement {
        const { doing, loot } = raider
        if (loot) {
            return loot === 'vault' ? this.#lights.gold : this.#lights.green
        }
        if (doing === 'lost' || (doing === 'back' && !raider.looked)) {
            return this.#lights.blue
        }
        if (doing === 'vault') {
            return this.#lights.red
        }
        return this.#lights.green
    }

    /** What every raider's lantern leaves on the ground behind them, fading. Hundreds of them make the river. */
    #river(pen: Pen, dtS: number, aheadS: number, night: boolean): void {
        const wake = this.#wake
        // Fading a little every frame would round to nothing and leave gray footprints, so it fades in larger steps.
        this.#fadeS += dtS
        if (this.#fadeS > FADE_EVERY_S) {
            wake.setTransform(1, 0, 0, 1, 0, 0)
            wake.globalCompositeOperation = 'destination-out'
            wake.fillStyle = `rgba(0, 0, 0, ${Math.min(1, this.#fadeS * (night ? 2 : 5))})`
            wake.fillRect(0, 0, wake.canvas.width, wake.canvas.height)
            this.#fadeS = 0
        }
        if (night) {
            this.#view(wake, WAKE_COARSE)
            // Laid over one another and not added up, so the thickest of the stream is deep green and not white.
            wake.globalCompositeOperation = 'source-over'
            for (const raider of this.#raid.raiders) {
                if (this.#isOut(raider)) {
                    const dim = raider.doing === 'lost' || raider.doing === 'back'
                    const size = raider.loot ? 12 : dim ? 6 : 8.5
                    wake.globalAlpha = Math.min(1, dtS * (raider.loot ? 10 : dim ? 3.5 : 7))
                    const x = raider.x + raider.headX * raider.pace * aheadS
                    const y = raider.y + raider.headY * raider.pace * aheadS
                    wake.drawImage(this.#lightOf(raider), x - size, y - size, size * 2, size * 2)
                }
            }
            wake.globalAlpha = 1
        }
        pen.setTransform(WAKE_COARSE, 0, 0, WAKE_COARSE, 0, 0)
        pen.globalCompositeOperation = 'lighter'
        pen.drawImage(wake.canvas, 0, 0)
    }

    #isOut(raider: Raider): boolean {
        return raider.startS <= this.#raid.timeS && raider.doing !== 'dead' && raider.doing !== 'gone'
    }

    #raiders(pen: Pen, aheadS: number): void {
        for (const raider of this.#raid.raiders) {
            if (!this.#isOut(raider)) {
                continue
            }
            const x = raider.x + raider.headX * raider.pace * aheadS
            const y = raider.y + raider.headY * raider.pace * aheadS
            const { doing, loot } = raider
            const dim = !loot && (doing === 'lost' || doing === 'back')
            pen.globalAlpha = dim ? 0.7 : 1
            // A dark cloak, longer the way they walk, and a lantern held out in front.
            pen.fillStyle = '#080c18'
            pen.beginPath()
            pen.ellipse(x, y, loot ? 3.6 : 2.7, loot ? 2.8 : 1.9, Math.atan2(raider.headY, raider.headX), 0, FULL)
            pen.fill()
            pen.fillStyle = loot ? '#fff3cf' : dim ? '#b4c4f4' : doing === 'vault' ? '#ffb27a' : '#b4ffe2'
            circle(pen, x + raider.headX * 2.6, y + raider.headY * 2.6, loot ? 1.8 : 1.25)
            pen.fill()
            if (loot) {
                crate(pen, x - raider.headX * 5, y - raider.headY * 5, 5.5, loot === 'shed')
                pen.strokeStyle = `rgba(${loot === 'vault' ? GOLD : GREEN}, 0.75)`
                pen.lineWidth = 0.9
                circle(pen, x, y, 8 + Math.sin(this.#clockS * 7 + raider.phase) * 1.4)
                pen.stroke()
            }
        }
        pen.globalAlpha = 1
    }

    #vault(pen: Pen, dtS: number): void {
        const { vault, crates } = this.#raid
        this.#shake = Math.max(0, this.#shake - dtS * 3)
        pen.globalCompositeOperation = 'lighter'
        pen.globalAlpha = 0.16 + this.#dark * 0.2 + this.#shake * 0.2
        pen.drawImage(this.#shake > 0 ? this.#lights.red : this.#lights.gold, vault.x - 70, vault.y - 70, 140, 140)
        pen.globalAlpha = 1
        pen.globalCompositeOperation = 'source-over'
        pen.save()
        pen.translate(vault.x + Math.sin(this.#clockS * 60) * this.#shake * 1.5, vault.y)
        pen.fillStyle = '#1b2438'
        pen.beginPath()
        pen.roundRect(-22, -18, 44, 36, 5)
        pen.fill()
        pen.strokeStyle = '#e8c272'
        pen.lineWidth = 1.6
        pen.stroke()
        for (let i = 0; i < RULES.crates; i++) {
            const x = ((i % 5) - 2) * 7.8
            const y = (Math.floor(i / 5) - 1.5) * 7.8
            if (i < crates) {
                crate(pen, x, y, 6.4, false)
            } else {
                pen.strokeStyle = 'rgba(232, 194, 114, 0.22)'
                pen.lineWidth = 0.6
                pen.strokeRect(x - 2.8, y - 2.8, 5.6, 5.6)
            }
        }
        pen.restore()
    }

    #piece(pen: Pen, piece: Piece, look: Look, night: boolean): void {
        const { kind } = piece
        const held = piece === look.held
        pen.save()
        pen.translate(piece.x, piece.y)
        if (held) {
            const size = 1.12 - look.holding * 0.5
            pen.scale(size, size)
        }
        if (kind === 'shed') {
            pen.globalCompositeOperation = 'lighter'
            pen.globalAlpha = night && this.#raid.bait === 0 ? 0.12 : 0.5
            pen.drawImage(this.#lights.green, -34, -34, 68, 68)
            pen.globalAlpha = 1
            pen.globalCompositeOperation = 'source-over'
        }
        drawPiece(pen, kind, piece.angle, piece.shells, night ? this.#raid.bait : RULES.baitCrates)
        pen.restore()
    }

    /** Under each gun, what it shot, on top of any wall. A gun that has run out says so. */
    #tallies(pen: Pen, night: boolean): void {
        pen.font = '700 9px system-ui, sans-serif'
        pen.textAlign = 'center'
        pen.lineWidth = 2.5
        pen.strokeStyle = 'rgba(6, 9, 20, 0.85)'
        for (const piece of this.#raid.pieces) {
            if (piece.kind === 'gun' && piece.kills > 0) {
                const out = night && piece.shells === 0
                const text = out ? 'empty' : String(piece.kills)
                pen.strokeText(text, piece.x, piece.y + 20)
                pen.fillStyle = out ? '#ff8a70' : '#dfe7f5'
                pen.fillText(text, piece.x, piece.y + 20)
            }
        }
    }

    #shots(pen: Pen, dtS: number): void {
        pen.globalCompositeOperation = 'lighter'
        for (const flash of this.#flashes) {
            flash.ageS += dtS
            const left = Math.max(0, 1 - flash.ageS / 0.16)
            pen.strokeStyle = `rgba(255, 236, 190, ${left * 0.9})`
            pen.lineWidth = 0.6 + left * 1.4
            pen.beginPath()
            pen.moveTo(flash.from.x, flash.from.y)
            pen.lineTo(flash.x, flash.y)
            pen.stroke()
        }
        // The dead leave nothing: a puff, and then the ground is as it was.
        for (const fall of this.#fallen) {
            fall.ageS += dtS
            const gone = Math.min(1, fall.ageS / 0.7)
            pen.strokeStyle = `rgba(255, 190, 150, ${(1 - gone) * 0.6})`
            pen.lineWidth = 1.4 * (1 - gone) + 0.1
            circle(pen, fall.x, fall.y, 2 + gone * 8)
            pen.stroke()
        }
        this.#flashes = this.#flashes.filter((flash) => flash.ageS < 0.16)
        this.#fallen = this.#fallen.filter((fall) => fall.ageS < 0.7)
        pen.globalCompositeOperation = 'source-over'
    }

    #talk(pen: Pen, dtS: number): void {
        const { width } = this.#raid
        pen.font = `700 ${Math.max(11, 13 / this.#scale)}px system-ui, sans-serif`
        pen.textAlign = 'center'
        for (const words of this.#words) {
            words.ageS += dtS
            const left = Math.min(1, (3.2 - words.ageS) * 2, words.ageS * 6)
            const half = pen.measureText(words.text).width / 2 + 4
            const x = Math.max(half, Math.min(width - half, words.x))
            const y = Math.max(20, words.y - 14 - words.ageS * 5)
            pen.globalAlpha = Math.max(0, left)
            pen.lineWidth = 3.5
            pen.lineJoin = 'round'
            pen.strokeStyle = 'rgba(6, 9, 20, 0.85)'
            pen.strokeText(words.text, x, y)
            pen.fillStyle = words.color
            pen.fillText(words.text, x, y)
        }
        pen.globalAlpha = 1
        this.#words = this.#words.filter((words) => words.ageS < 3.2)
    }
}
