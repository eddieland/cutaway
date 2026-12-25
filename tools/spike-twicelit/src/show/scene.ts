/**
 * The picture of a game, at its inner size. It reads the game and never changes it. The moves that make so few
 * frames feel alive are made here, in code: squash, tilt, a flame that leans, dust, light.
 */
import { BOSS_HP } from '../play/boss.ts'
import type { Foe } from '../play/foes.ts'
import { STRIKE, STUN_FRAMES } from '../play/game.ts'
import type { Game, News } from '../play/game.ts'
import { CAST_FRAMES, Cell, DASH_FRAMES, Power, TILE } from '../play/motion.ts'
import type { Gate } from '../play/rooms.ts'
import { SHADES, drawFar, drawHazard, paintBackdrop, paintGround } from './ground.ts'
import { drawLook, pictureOf, wickOf } from './looks.ts'
import { PALETTE } from './palette.ts'
import type { Color } from './palette.ts'
import { Pen, fillPoints, lightDisc, warmDisc } from './pen.ts'
import type { Paint, Pose } from './pen.ts'

interface Speck {
    x: number
    y: number
    vx: number
    vy: number
    g: number
    life: number
    color: Color
    size: number
}

interface Ring {
    x: number
    y: number
    r: number
    grow: number
    life: number
    color: Color
}

const MOST_SPECKS = 160
/** The hero rises this far before the picture rises too: a whole jump. */
const JUMP_ROOM_PX = 56

/** How dark the air is, from 0 to 1. */
const GLOOM = { sill: 0.36, cistern: 0.44, kiln: 0.42 } as const

/** The blow is drawn back, comes down while it can hit, and rests low. */
function strikeFrame(strike: number): number {
    return strike < STRIKE.from ? 0 : strike < STRIKE.from + 2 ? 1 : strike <= STRIKE.to ? 2 : strike < 13 ? 3 : 4
}

/** Where the picture begins, for a room of this size. A room smaller than the picture sits in its middle. */
function clamp(want: number, view: number, size: number): number {
    return size <= view ? (size - view) / 2 : Math.max(0, Math.min(size - view, want))
}

export class Scene {
    readonly canvas = document.createElement('canvas')
    private readonly paint: Paint
    private readonly veil = document.createElement('canvas')
    private readonly dark: Paint
    private readonly calm: boolean
    /** Pixels at the left and at the top that a notch may cover. */
    private notch: readonly [number, number] = [0, 0]
    private ground: HTMLCanvasElement | null = null
    private groundOf = ''
    private readonly backdrops = new Map<string, HTMLCanvasElement>()
    private specks: Speck[] = []
    private rings: Ring[] = []
    private camX = 0
    private camY = 0
    private lookX = 0
    /** The height the picture is held at: a jump on the spot does not move it. */
    private standY = 0
    private shake = 0
    /** Over 1 is wide and low, under 1 is tall and thin. It springs back. */
    private squash = 1
    private squashV = 0
    private lean = 0
    private leanV = 0
    private flash = 0
    private n = 0
    private s = 0

    constructor(calm: boolean) {
        this.calm = calm
        const paint = this.canvas.getContext('2d', { alpha: false })
        const dark = this.veil.getContext('2d')
        if (paint === null || dark === null) {
            throw new Error('This browser has no 2D canvas.')
        }
        this.paint = paint
        this.dark = dark
    }

    resize(w: number, h: number, notch: readonly [number, number]): void {
        this.notch = notch
        for (const canvas of [this.canvas, this.veil]) {
            canvas.width = w
            canvas.height = h
        }
        this.paint.imageSmoothingEnabled = false
    }

    private random(): number {
        this.n = Math.imul(this.n + 1, 48271) % 0x7fffffff
        return Math.abs(this.n % 1000) / 1000
    }

    private puff(count: number, at: Partial<Speck> & { x: number; y: number }, spread: number): void {
        for (let i = 0; i < count && this.specks.length < MOST_SPECKS; i++) {
            this.specks.push({
                g: 0.05,
                color: 'bone',
                size: 2,
                ...at,
                life: (at.life ?? 22) * (0.6 + this.random() * 0.8),
                x: at.x + (this.random() - 0.5) * 6,
                y: at.y + (this.random() - 0.5) * 4,
                vx: (at.vx ?? 0) + (this.random() - 0.5) * spread,
                vy: (at.vy ?? 0) + (this.random() - 0.5) * spread,
            })
        }
    }

    /** One step of the game has gone by: take note of what happened. */
    after(game: Game): void {
        for (const news of game.news) {
            this.notice(news, game)
        }
        if (game.pause === 0) {
            this.move(game)
        }
    }

    private notice({ kind, x, y, face }: News, game: Game): void {
        const { area } = game.room.data
        const dust = SHADES[area][3]
        switch (kind) {
            case 'jump': {
                this.squash = 0.74
                this.puff(4, { x, y, vy: -0.2, color: dust }, 1.4)
                break
            }
            case 'land': {
                this.squash = 1.32
                this.puff(5, { x, y: y - 1, vy: -0.3, color: dust }, 2)
                break
            }
            case 'dash': {
                this.squash = 1.36
                this.puff(7, { x, y: y - 9, vx: -face * 1.2, g: 0, color: 'light2', life: 16 }, 1)
                break
            }
            case 'leave': {
                this.puff(5, { x, y: y - 10, g: -0.02, color: 'light1', life: 14 }, 1.4)
                break
            }
            case 'hop': {
                this.squash = 0.7
                this.puff(9, { x, y: y - 6, color: 'wax' }, 2.6)
                break
            }
            case 'burst': {
                this.flash = 6
                this.shake = 5
                this.rings.push({ x, y, r: 8, grow: 4.2, life: 9, color: 'light1' })
                this.puff(18, { x, y, color: 'light2', life: 24 }, 5)
                break
            }
            case 'hit': {
                this.puff(6, { x, y, vx: face * 1.4, color: 'light1', life: 12 }, 3)
                break
            }
            case 'kill': {
                this.shake = 3
                this.puff(12, { x, y, vx: face, vy: -0.6, color: 'bone', life: 26 }, 3.4)
                this.puff(5, { x, y, g: -0.03, color: 'light2', life: 30 }, 1.6)
                break
            }
            case 'clank': {
                this.puff(5, { x, y, color: 'harm1', life: 12 }, 2.4)
                break
            }
            case 'hurt': {
                this.shake = 7
                this.puff(10, { x, y: y - 10, color: 'wax', life: 26 }, 3.4)
                break
            }
            case 'swept':
            case 'die': {
                this.puff(14, { x, y: y - 14, vy: -0.5, g: -0.02, color: 'stone', life: 46 }, 1.4)
                break
            }
            case 'slam': {
                this.shake = 9
                this.puff(14, { x, y, vy: -0.6, color: dust, life: 26 }, 5)
                break
            }
            case 'waxed': {
                this.shake = 9
                this.puff(22, { x, y: y - 4, vy: -1.4, color: 'wax', life: 34 }, 5)
                break
            }
            case 'crack': {
                this.shake = 8
                this.puff(26, { x, y, color: dust, size: 3, life: 40, g: 0.16 }, 5)
                break
            }
            case 'rest':
            case 'heal':
            case 'bead': {
                this.rings.push({ x, y: y - 14, r: 4, grow: 2.2, life: 16, color: 'light2' })
                this.puff(12, { x, y: y - 16, vy: -0.5, g: -0.02, color: 'light2', life: 40 }, 1.8)
                break
            }
            case 'lever':
            case 'power': {
                this.rings.push({ x, y: y - 8, r: 6, grow: 3, life: 18, color: 'light1' })
                this.puff(10, { x, y: y - 8, color: 'light2', life: 24 }, 3)
                break
            }
            case 'roar':
            case 'dead':
            case 'lamp': {
                this.shake = kind === 'lamp' ? 0 : 10
                this.flash = 10
                this.rings.push({ x, y: y - 20, r: 10, grow: 6, life: 40, color: kind === 'roar' ? 'harm1' : 'light1' })
                this.puff(40, { x, y: y - 20, color: kind === 'roar' ? 'stone' : 'light2', life: 60, g: 0.03 }, 6)
                break
            }
            case 'gate': {
                this.puff(4, { x, y, color: dust, life: 16 }, 1.6)
                break
            }
            case 'door': {
                this.specks = []
                this.rings = []
                this.camX = Number.NaN
                break
            }
            case 'swing':
            case 'shot':
            case 'step': {
                break
            }
        }
    }

    private move(game: Game): void {
        const { body } = game
        this.s += 1 / 60
        this.squashV += (1 - this.squash) * 0.16
        this.squashV *= 0.72
        this.squash += this.squashV
        const wants = Math.max(-1, Math.min(1, -body.vx * 0.3 - (body.dash > 0 ? body.face : 0)))
        this.leanV += (wants - this.lean) * 0.12
        this.leanV *= 0.8
        this.lean += this.leanV
        this.shake *= 0.86
        this.flash = Math.max(0, this.flash - 1)
        for (const speck of this.specks) {
            speck.vy += speck.g
            speck.x += speck.vx
            speck.y += speck.vy
            speck.vx *= 0.95
            speck.life -= 1
        }
        this.specks = this.specks.filter((speck) => speck.life > 0)
        for (const ring of this.rings) {
            ring.r += ring.grow
            ring.life -= 1
        }
        this.rings = this.rings.filter((ring) => ring.life > 0)
        if (body.dash > 0) {
            this.puff(1, { x: body.x, y: body.y - 14, g: 0, color: 'light3', life: 14 }, 0.6)
        }
        if (body.cast > 0 && body.back === 0 && this.random() > 0.8) {
            this.puff(1, { x: body.castX, y: body.castY - 2, color: 'wax', life: 14 }, 0.4)
        }
        this.follow(game)
    }

    private follow(game: Game): void {
        const { body, room } = game
        const { width: w, height: h } = this.canvas
        const high = body.ground || body.y > this.standY || Number.isNaN(this.camX)
        this.standY = high ? body.y : Math.min(this.standY, body.y + JUMP_ROOM_PX)
        this.lookX += (body.face * 26 - this.lookX) * 0.045
        const wantX = body.x + this.lookX - w / 2
        // Standing low in the picture leaves room above, where the ways go.
        const wantY = this.standY - 14 - h * 0.56
        const toX = clamp(wantX, w, room.w * TILE)
        const toY = clamp(wantY, h, room.h * TILE)
        if (Number.isNaN(this.camX)) {
            this.camX = toX
            this.camY = toY
        }
        this.camX += (toX - this.camX) * 0.16
        this.camY += (toY - this.camY) * (Math.abs(toY - this.camY) > 60 ? 0.2 : 0.1)
    }

    /** The camera goes straight to the hero: for a new game or a new size. */
    cut(game: Game): void {
        this.camX = Number.NaN
        this.follow(game)
    }

    /** Behind the title nothing moves but the light. */
    idle(game: Game): void {
        this.s += 1 / 60
        this.follow(game)
    }

    draw(game: Game): void {
        const { paint } = this
        const { width: w, height: h } = this.canvas
        const wobble = this.calm || this.shake < 0.5 ? 0 : this.shake
        const camX = Math.round(this.camX + (this.random() - 0.5) * wobble)
        const camY = Math.round(this.camY + (this.random() - 0.5) * wobble)
        const { area } = game.room.data
        paint.fillStyle = PALETTE.ink
        paint.fillRect(0, 0, w, h)
        this.drawBackdrop(game, camX, camY)
        paint.save()
        paint.translate(-camX, -camY)
        this.drawGround(game)
        this.drawThings(game)
        for (const foe of game.foes) {
            this.drawFoe(foe)
        }
        this.drawBoss(game)
        this.drawHero(game)
        for (const shot of game.shots) {
            drawLook(paint, 'drop', 'fly', this.s, { x: shot.x, y: shot.y })
        }
        for (const wave of game.waves) {
            new Pen(paint, { x: wave.x, y: 12 * TILE, face: wave.face })
                .poly('harm2', [-9, 0, -2, -14, 6, -10, 8, 0])
                .poly('harm1', [-5, 0, 0, -11, 5, -7, 6, 0])
        }
        for (const speck of this.specks) {
            const size = speck.life < 6 ? 1 : speck.size
            paint.fillStyle = PALETTE[speck.color]
            paint.fillRect(Math.round(speck.x), Math.round(speck.y), size, size)
        }
        for (const ring of this.rings) {
            this.drawRing(ring)
        }
        paint.restore()
        this.drawDark(game, camX, camY, area)
        if (this.flash > 0 && !this.calm) {
            paint.fillStyle = `rgb(255 240 205 / ${this.flash * 0.035})`
            paint.fillRect(0, 0, w, h)
        }
        this.drawStatus(game)
        this.drawFade(game)
    }

    private drawBackdrop({ room, body, mode }: Game, camX: number, camY: number): void {
        const { area } = room.data
        const { width: w, height: h } = this.canvas
        const [x0, y0] = [Math.max(0, -camX), Math.max(0, -camY)]
        const { paint } = this
        paint.save()
        paint.beginPath()
        paint.rect(x0, y0, Math.min(w, room.w * TILE - camX) - x0, Math.min(h, room.h * TILE - camY) - y0)
        paint.clip()
        const far = pictureOf(`back/${area}`)
        if (far !== undefined) {
            paint.fillStyle = PALETTE.ink
            paint.fillRect(0, 0, w, h)
            drawFar(paint, far, camX, Math.max(0, Math.min(1, camY / Math.max(1, room.h * TILE - h))))
            if (mode !== 'dead') {
                // His own light on what is behind him, so that a dark coat stands before something brighter.
                const glow = warmDisc()
                const half = glow.width / 2
                paint.drawImage(glow, Math.round(body.x - camX - half), Math.round(body.y - camY - 22 - half))
            }
            paint.restore()
            return
        }
        paint.fillStyle = PALETTE[SHADES[area][1]]
        paint.fillRect(0, 0, w, h)
        for (const [near, slow] of [
            [false, 0.25],
            [true, 0.5],
        ] as const) {
            const key = `${area} ${near}`
            let sheet = this.backdrops.get(key)
            if (sheet === undefined) {
                sheet = paintBackdrop(area, near)
                this.backdrops.set(key, sheet)
            }
            const dx = -((((camX * slow) % sheet.width) + sheet.width) % sheet.width)
            paint.globalAlpha = near ? 0.6 : 0.8
            for (let x = Math.round(dx); x < w; x += sheet.width) {
                paint.drawImage(sheet, x, Math.round(-camY * slow * 0.6 - 20))
            }
        }
        paint.restore()
    }

    private drawGround(game: Game): void {
        const { room, grid, open } = game
        const { data } = room
        const key = `${data.id} ${open.size}`
        if (this.groundOf !== key || this.ground === null) {
            this.ground = paintGround(grid, data.area)
            this.groundOf = key
        }
        const { paint } = this
        for (const [x, y, size] of data.hazards ?? []) {
            for (let i = 0; i < size; i++) {
                drawHazard(paint, data.area, (x + i) * TILE, y * TILE, this.s)
            }
        }
        paint.drawImage(this.ground, 0, 0)
        for (const crack of data.cracked ?? []) {
            if (!open.has(crack.id)) {
                this.drawCrack(crack, game)
            }
        }
        for (const gate of data.gates ?? []) {
            this.drawGate(gate, game)
        }
        for (const at of data.arena ?? []) {
            this.drawGate({ id: 'arena', at }, game)
        }
        for (const { at, gate } of data.plates ?? []) {
            const down = open.has(gate) || game.gates.some((it) => it.gate.id === gate && it.wait > 0)
            const [x, y, w] = [at[0] * TILE, at[1] * TILE, at[2] * TILE]
            paint.fillStyle = PALETTE.iron
            paint.fillRect(x, y - 1, w, 1)
            paint.fillStyle = down ? PALETTE.light2 : PALETTE.bone
            paint.fillRect(x + 2, y - (down ? 2 : 4), w - 4, down ? 1 : 3)
            paint.fillStyle = PALETTE.stone
            paint.fillRect(x + 2, y - 1, w - 4, 1)
        }
    }

    private drawCrack({ at: [col, row, w, h] }: Gate, game: Game): void {
        const { paint } = this
        const { area } = game.room.data
        const shades = SHADES[area]
        const stone = pictureOf(`tiles/${area}`)
        const ready = (game.powers & Power.burst) !== 0
        for (let y = row; y < row + h; y++) {
            for (let x = col; x < col + w; x++) {
                const [px, py] = [x * TILE, y * TILE]
                if (stone === undefined) {
                    paint.fillStyle = PALETTE[shades[2]]
                    paint.fillRect(px, py, TILE, TILE)
                    paint.fillStyle = PALETTE[shades[3]]
                    paint.fillRect(px + 1, py + 1, TILE - 2, 2)
                } else {
                    // The tile that is ground at all of its corners.
                    paint.drawImage(stone, 3 * TILE, 3 * TILE, TILE, TILE, px, py, TILE, TILE)
                }
                paint.fillStyle = PALETTE[ready ? 'light3' : shades[0]]
                const flip = (x + y) % 2 === 0 ? 1 : -1
                fillPoints(paint, [px + 8, py, px + 8 + 5 * flip, py + 6, px + 8 + 7 * flip, py + 5, px + 10, py])
                fillPoints(paint, [px + 8 + 4 * flip, py + 5, px + 6, py + 11, px + 9, py + 16, px + 7, py + 11])
                paint.fillRect(px + (flip > 0 ? 2 : 9), py + 10, 5, 1)
            }
        }
    }

    private drawGate({ at: [col, row, w, h] }: Gate, game: Game): void {
        const { paint } = this
        const shut = game.cells[row * game.grid.w + col] === Cell.shut
        const [x, y] = [col * TILE, row * TILE]
        paint.fillStyle = PALETTE.iron
        if (w > h) {
            if (shut) {
                paint.fillRect(x, y, w * TILE, 6)
                paint.fillStyle = PALETTE.stone
                paint.fillRect(x, y, w * TILE, 1)
                for (let i = 4; i < w * TILE; i += 8) {
                    paint.fillRect(x + i, y + 1, 2, 5)
                }
            }
            return
        }
        const tall = shut ? h * TILE : 5
        for (const [at, wide] of [
            [2, 3],
            [7, 3],
            [12, 3],
        ] as const) {
            paint.fillStyle = PALETTE.iron
            paint.fillRect(x + at, y, wide, tall)
            paint.fillStyle = PALETTE.stone
            paint.fillRect(x + at, y, 1, tall)
        }
        paint.fillStyle = PALETTE.stone
        paint.fillRect(x, y, TILE, 3)
        if (shut) {
            paint.fillRect(x, y + 24, TILE, 2)
            paint.fillRect(x, y + h * TILE - 6, TILE, 2)
        }
    }

    private flameAt(x: number, y: number, size: number, lean: number): void {
        const { paint, s } = this
        const flick = Math.sin(s * 23) * 0.8 + Math.sin(s * 37) * 0.6
        const tip = lean * size * 1.1 + flick * 0.5
        const tall = size * 1.5 + flick
        const [px, py] = [Math.round(x), Math.round(y)]
        const shape = (color: Color, k: number): void => {
            paint.fillStyle = PALETTE[color]
            const half = size * 0.5 * k
            fillPoints(paint, [
                px - half,
                py - size * 0.35 * k,
                px + tip * k - 0.4,
                py - tall * k,
                px + half,
                py - size * 0.35 * k,
                px + half * 0.6,
                py + 1,
                px - half * 0.6,
                py + 1,
            ])
        }
        shape('light3', 1)
        shape('light2', 0.72)
        shape('light0', 0.4)
    }

    private drawThings(game: Game): void {
        const { paint, s } = this
        const { data } = game.room
        for (const [index, at] of (data.sconces ?? []).entries()) {
            const [x, y] = [(at[0] + 0.5) * TILE, at[1] * TILE]
            drawLook(paint, 'sconce', 'stand', s, { x, y })
            if (game.sconce.room === data.id && game.sconce.index === index) {
                this.flameAt(x, y - 25, 9, Math.sin(s * 2) * 0.2)
            }
        }
        for (const bead of data.beads ?? []) {
            if (!game.beads.has(bead.id)) {
                drawLook(paint, 'bead', 'hang', s, { x: (bead.at[0] + 0.5) * TILE, y: bead.at[1] * TILE })
            }
        }
        for (const { at, gate } of data.levers ?? []) {
            const pose = { x: (at[0] + 0.5) * TILE, y: at[1] * TILE }
            drawLook(paint, 'lever', 'stand', s, pose, game.open.has(gate) ? 1 : 0)
        }
        const { power, lamp } = data
        const bit = power === undefined ? 0 : Power[power.gives]
        if (power !== undefined && (game.powers & bit) === 0) {
            drawLook(paint, 'power', 'stand', s, { x: (power.at[0] + 0.5) * TILE, y: power.at[1] * TILE })
        }
        if (lamp !== undefined) {
            const [x, y] = [(lamp[0] + 0.5) * TILE, lamp[1] * TILE]
            drawLook(paint, 'lamp', 'stand', s, { x, y })
            if (game.done) {
                const grown = game.mode === 'end' ? Math.min(1, game.modeT / 60) : 1
                this.flameAt(x, y - 36, 6 + 14 * grown, Math.sin(s * 2) * 0.15)
            }
        }
    }

    private drawFoe(foe: Foe): void {
        const { paint, s } = this
        const all: Color | undefined = foe.flinch > 8 ? 'light0' : undefined
        const base = { x: foe.x, y: foe.y, face: foe.face, all }
        const swell = foe.state === 'warn' ? Math.sin(foe.t * 0.9) * 0.04 : 0
        // What is done once is counted from its start. What goes round only has to go on.
        const since = foe.t / 60
        if (foe.kind === 'cobble') {
            const anim = foe.state === 'warn' || foe.state === 'rush' || foe.state === 'rest' ? foe.state : 'walk'
            if (anim === 'rush' && pictureOf('cobble/rush') === undefined) {
                // Rolling: turned about its middle, which is 8 above its feet, and not about its feet.
                const turn = foe.t * 0.42
                const [x, y] = [foe.x - Math.sin(turn) * 8 * foe.face, foe.y - 8 + Math.cos(turn) * 8]
                drawLook(paint, 'cobble', 'rush', s, { ...base, x, y, tilt: turn })
                return
            }
            const pose = { ...base, wide: 1 + swell, tall: 1 - swell }
            drawLook(paint, 'cobble', anim, anim === 'walk' || anim === 'rush' ? s : since, pose)
        } else if (foe.kind === 'flitch') {
            const anim = foe.state === 'warn' || foe.state === 'dive' ? foe.state : 'fly'
            const tilt = foe.state === 'dive' ? Math.atan2(foe.vy, Math.abs(foe.vx)) * 0.7 : foe.vx * 0.06
            drawLook(paint, 'flitch', anim, anim === 'fly' ? s : since, { ...base, y: foe.y - 4, tilt })
        } else {
            const anim = foe.state === 'warn' || foe.state === 'spit' ? foe.state : 'sit'
            const pose = { ...base, wide: 1 + swell, tall: 1 - swell }
            drawLook(paint, 'spoutling', anim, anim === 'sit' ? s : since, pose)
        }
    }

    private drawBoss({ boss }: Game): void {
        if (boss === null) {
            return
        }
        const { state, t } = boss
        const asleep = state === 'asleep' || state === 'wake'
        const down = state === 'stun' || state === 'dying'
        const up = state === 'leap' || state === 'hold' || state === 'fall' || state === 'lift' || state === 'rain'
        const anim =
            down || asleep
                ? 'stun'
                : up
                  ? 'air'
                  : state === 'rush' || state === 'pace' || state === 'draw'
                    ? state
                    : 'crouch'
        const fresh = down ? Math.max(0, 1 - t / 12) : 0
        const tremble = state === 'draw' || state === 'hold' || state === 'dying' ? Math.sin(t * 1.7) * 1.4 : 0
        const pose: Pose = {
            x: boss.x + tremble,
            y: boss.y,
            face: boss.face,
            wide: 1 + fresh * 0.12,
            tall: (1 - fresh * 0.12) * (state === 'fall' ? 1.06 : 1) * (state === 'dying' ? 1 - t / 170 : 1),
            tilt: state === 'rush' ? 0.24 : state === 'draw' ? -0.16 : 0,
            all: boss.flinch > 4 ? 'light0' : undefined,
        }
        // Asleep it stands bowed, and raises its head as it wakes.
        const since = state === 'asleep' ? 9 : state === 'wake' ? Math.max(0, 0.5 - t / 60) : t / 60
        drawLook(this.paint, 'douser', anim, anim === 'pace' || anim === 'rush' ? this.s : since, pose)
        if (state === 'stun' && boss.waxed) {
            const pen = new Pen(this.paint, { x: boss.x, y: boss.y })
            pen.round('bone', -16, -2, 10, 6).round('wax', 2, -3, 14, 7).round('wax', 18, -1, 8, 4)
        }
    }

    private drawHero(game: Game): void {
        const { paint, s } = this
        const { body } = game
        if (body.cast > 0) {
            const left = body.cast / CAST_FRAMES
            const heavy = (game.powers & Power.weight) !== 0
            const tall = 0.3 + 0.7 * Math.sqrt(left)
            const face = body.castX < body.x ? 1 : -1
            const all = heavy ? (body.cast < 18 && body.cast % 6 < 3 ? 'light1' : 'wax') : 'stone'
            drawLook(paint, 'hero', 'stand', 0, {
                x: body.castX,
                y: body.castY,
                face,
                tall,
                wide: 1 + (1 - left) * 0.35,
                all,
            })
            if ((game.powers & Power.back) !== 0) {
                const [wickX, wickY] = wickOf('stand', 0)
                this.flameAt(body.castX + wickX * face, body.castY + wickY * tall, 3 + 4 * left, 0)
                this.drawThread(body.x, body.y - 14, body.castX, body.castY - 14 * tall)
            }
        }
        if (game.mode === 'dead') {
            this.drawDying(game)
            return
        }
        if (body.back > 0) {
            // All flame, on the way.
            this.flameAt(body.x, body.y - 6, 13, body.castX > body.x ? -1.4 : 1.4)
            return
        }
        if (game.safe > 0 && game.stun === 0 && game.mode === 'play' && game.safe % 8 < 3) {
            return
        }
        const { strike } = game
        const anim =
            game.stun > 0 || game.mode === 'swept'
                ? 'hurt'
                : body.dash > 0
                  ? 'dash'
                  : strike > 0
                    ? 'strike'
                    : body.ground
                      ? Math.abs(body.vx) > 0.4
                          ? 'run'
                          : 'stand'
                      : body.vy < 0
                        ? 'rise'
                        : 'fall'
        // Half of the squash that a plain shape needs: these frames move by themselves.
        const drawn = pictureOf(`hero/${anim}`) !== undefined
        const squash = drawn ? 1 + (this.squash - 1) * 0.5 : this.squash
        const breath = anim === 'stand' && !drawn ? Math.sin(s * 3) * 0.025 : 0
        const tall = Math.max(0.6, Math.min(1.35, 2 - squash + breath))
        const wide = Math.max(0.7, Math.min(1.4, squash - breath))
        const lean = body.dash > 0 ? 0.5 : anim === 'run' ? 0.1 : anim === 'hurt' ? -0.3 : 0
        const tilt = drawn ? 0 : lean
        const frame = anim === 'dash' ? Math.floor((1 - body.dash / DASH_FRAMES) * 4) : strikeFrame(strike)
        const now = anim === 'hurt' ? (STUN_FRAMES - game.stun) / 60 : s
        drawLook(paint, 'hero', anim, now, { x: body.x, y: body.y, face: body.face, wide, tall, tilt }, frame)
        const [wickX, wickY] = wickOf(anim, now, frame)
        const headX = body.x + (wickX * wide - Math.sin(tilt) * wickY) * body.face
        const headY = body.y + Math.cos(tilt) * wickY * tall
        // A small flame has no dash in it.
        this.flameAt(headX, headY - 1, body.charge || body.ground ? 6.5 : 3.5, this.lean)
        if (strike >= STRIKE.from && strike <= STRIKE.to) {
            const gone = (strike - STRIKE.from) / (STRIKE.to - STRIKE.from)
            const pen = new Pen(paint, { x: body.x, y: body.y - 9, face: body.face })
            const thin = 1 - gone
            pen.poly('light3', [6, -14, 20, -13, 31, -3, 29, 8, 20, 12, 25, 1 + gone * 4, 18, -8 + gone * 6])
            pen.poly('light0', [10, -13, 21, -11, 29, -2, 27, 6, 26, 0, 20 + 3 * thin, -8 + gone * 3])
        }
    }

    /** He goes down, and his flame with him. The dark closes over both. */
    private drawDying({ body, modeT }: Game): void {
        const s = modeT / 60
        drawLook(this.paint, 'hero', 'die', s, { x: body.x, y: body.y, face: body.face })
        const left = 1 - modeT / 30
        if (left > 0) {
            const [x, y] = wickOf('die', s)
            this.flameAt(body.x + x * body.face, body.y + y - 1, 6.5 * left, 0)
        }
    }

    /** Sparks on the way from the hero to the cast, as long as the flame can leap back. */
    private drawThread(x: number, y: number, toX: number, toY: number): void {
        const { paint, s } = this
        const far = Math.hypot(toX - x, toY - y)
        paint.fillStyle = PALETTE.light3
        for (let at = 12 + ((s * 60) % 12); at < far - 6; at += 12) {
            const k = at / far
            paint.fillRect(Math.round(x + (toX - x) * k), Math.round(y + (toY - y) * k), 1, 1)
        }
    }

    private drawRing({ x, y, r, life, color }: Ring): void {
        const { paint } = this
        paint.fillStyle = PALETTE[color]
        const dots = Math.ceil(r * 1.6)
        for (let i = 0; i < dots; i++) {
            const turn = (i / dots) * Math.PI * 2
            const size = life > 6 ? 2 : 1
            paint.fillRect(Math.round(x + Math.cos(turn) * r), Math.round(y + Math.sin(turn) * r), size, size)
        }
    }

    private drawDark(game: Game, camX: number, camY: number, area: keyof typeof GLOOM): void {
        const { dark, s } = this
        const { width: w, height: h } = this.canvas
        const { body, boss, room, mode, modeT } = game
        const lit = game.done && room.data.lamp !== undefined
        const dawn = lit ? (mode === 'end' ? Math.min(1, modeT / 90) : 1) : 0
        const gloom = (GLOOM[area] + (boss?.dark ?? 0) * 0.5) * (1 - dawn)
        if (gloom < 0.02) {
            return
        }
        dark.globalCompositeOperation = 'source-over'
        dark.clearRect(0, 0, w, h)
        // One sees him fall before the dark closes.
        const closes = mode === 'dead' ? Math.max(0, modeT - 18) : 0
        dark.fillStyle = `rgb(8 7 16 / ${Math.min(1, gloom + closes / 40)})`
        dark.fillRect(0, 0, w, h)
        dark.globalCompositeOperation = 'destination-out'
        const hole = (x: number, y: number, r: number): void => {
            if (r > 4 && x > camX - r && x < camX + w + r && y > camY - r && y < camY + h + r) {
                const disc = lightDisc(r)
                const half = disc.width / 2
                dark.drawImage(disc, Math.round(x - camX - half), Math.round(y - camY - half))
            }
        }
        const flick = Math.sin(s * 9) * 2
        const shrinks = Math.max(0, 1 - closes / 36)
        hole(body.x, body.y - 14, (132 + flick) * shrinks)
        if (body.cast > 0) {
            hole(body.castX, body.castY - 12, 52)
        }
        const { data } = room
        for (const [index, at] of (data.sconces ?? []).entries()) {
            const burns = game.sconce.room === data.id && game.sconce.index === index
            hole((at[0] + 0.5) * TILE, at[1] * TILE - 25, burns ? 92 + flick : 24)
        }
        for (const bead of data.beads ?? []) {
            hole((bead.at[0] + 0.5) * TILE, bead.at[1] * TILE - 6, game.beads.has(bead.id) ? 0 : 36)
        }
        if (data.power !== undefined && (game.powers & Power[data.power.gives]) === 0) {
            hole((data.power.at[0] + 0.5) * TILE, data.power.at[1] * TILE - 14, 80 + flick)
        }
        for (const shot of game.shots) {
            hole(shot.x, shot.y, 24)
        }
        for (const foe of game.foes) {
            hole(foe.x, foe.y - 7, foe.state === 'warn' || foe.state === 'dive' || foe.state === 'rush' ? 34 : 20)
        }
        for (const ring of this.rings) {
            hole(ring.x, ring.y, ring.r * 1.4)
        }
        if (boss !== null && boss.state !== 'asleep') {
            hole(boss.x, boss.y - 22, 48)
        }
        this.paint.drawImage(this.veil, 0, 0)
    }

    private drawStatus(game: Game): void {
        const { paint } = this
        const { width: w, height: h } = this.canvas
        const [left, top] = this.notch
        const pen = new Pen(paint, { x: 0, y: 0 })
        for (let i = 0; i < game.hpMost; i++) {
            const x = left + 14 + i * 12
            pen.box('ink', x - 4, top + 13, 8, 8).box(i < game.hp ? 'wax' : 'iron', x - 3, top + 14, 6, 6)
            if (i < game.hp) {
                this.flameAt(x, top + 12, 6, 0)
            }
        }
        for (let i = 0; i < 4; i++) {
            pen.box(i < game.sparks ? 'light2' : 'iron', left + 12 + i * 5, top + 25, 3, 2)
        }
        const { boss } = game
        if (boss !== null && boss.state !== 'asleep') {
            const wide = 132
            const x = Math.round((w - wide) / 2)
            paint.fillStyle = PALETTE.ink
            paint.fillRect(x - 2, h - 16, wide + 4, 7)
            paint.fillStyle = PALETTE.harm2
            paint.fillRect(x, h - 14, wide, 3)
            paint.fillStyle = PALETTE.harm1
            paint.fillRect(x, h - 14, Math.round((wide * boss.hp) / BOSS_HP), 3)
        }
    }

    private drawFade({ mode, modeT }: Game): void {
        const alpha =
            mode === 'door'
                ? 1 - modeT / 12
                : mode === 'dead'
                  ? (modeT - 40) / 36
                  : mode === 'swept'
                    ? 1 - Math.abs(modeT - 26) / 9
                    : 0
        if (alpha > 0) {
            // In steps, like the light.
            this.paint.fillStyle = `rgb(7 6 13 / ${Math.min(1, Math.ceil(alpha * 5) / 5)})`
            this.paint.fillRect(0, 0, this.canvas.width, this.canvas.height)
        }
    }
}
