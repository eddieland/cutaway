/** Draws the game: the ground from one big picture that is mended tile by tile, then what moves, the dark, the glow. */
import { canvasOf, drawSprite } from './art.ts'
import type { Art } from './art.ts'
import { Dark } from './dark.ts'
import { wordWidth, writeWord } from './letters.ts'
import { INK } from './palette.ts'
import type { Ink } from './palette.ts'
import { BOMB_FUSE_S, GAS_FUSE_S, glints, isHot, lampReach, loadOf, pieceLayer, spreadLight, toughness } from './sim.ts'
import type { Game, Helper } from './sim.ts'
import { SPRITES } from './sprites.ts'
import type { SpriteName } from './sprites.ts'
import {
    BOULDER,
    CAMP_X,
    FULL_WATER,
    GAS,
    GREAT_LAMP,
    HALLS_TOP,
    HEIGHT,
    OPEN,
    RICH,
    SAND,
    SEAL,
    WALL,
    WIDTH,
    cell,
    kindAt,
    layerAt,
    oreAt,
    waterAt,
} from './world.ts'

export const TILE = 16
const SKY_ROWS = 15
/** How long the light gasps, and the ring runs, when the mark is passed or safe again. */
const GASP_S = 0.55
const GROUND_ART = ['ground-1', 'ground-2', 'ground-3', 'ground-4', 'ground-5'] as const
const DUG_ART = ['dug-1', 'dug-2', 'dug-3', 'dug-4', 'dug-5'] as const
const RIM_ART = ['rim-1', 'rim-2', 'rim-3', 'rim-4', 'rim-5'] as const
const ORE_ART = ['ore-1', 'ore-2', 'ore-3', 'ore-4', 'ore-5'] as const
const ORE_SHINE: readonly Ink[] = ['y', 'J', 'w', 'q', 'w']
const SOIL_BITS: readonly (readonly Ink[])[] = [
    ['b', 's', 'd'],
    ['u', 'U', 'h'],
    ['l', 'L', 'e'],
    ['M', 'r', 'm'],
    ['I', 'i', 'p'],
]

interface Bit {
    x: number
    y: number
    vx: number
    vy: number
    left: number
    ink: Ink
    size: number
    /** Pixels a second squared. Below zero it rises. */
    weight: number
}

interface Word {
    text: string
    x: number
    y: number
    left: number
    ink: Ink
}

/** A number that belongs to a tile and never changes, 0 to 1. */
function spot(x: number, y: number, salt = 0): number {
    let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 1, 668265263) ^ Math.imul(salt + 1, 1274126177)
    h = Math.imul(h ^ (h >>> 15), 2246822519)
    h = Math.imul(h ^ (h >>> 13), 3266489917)
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

export class View {
    readonly canvas: HTMLCanvasElement
    /** Device pixels to one pixel of the game: always a whole number. */
    scale = 3
    width = 0
    height = 0
    shake = 0
    flash = 0
    /** The lamp no longer reaches home: its light draws in. */
    over = false
    /** How far up the page the shop reaches, in pixels of the game: the camera makes room for it. */
    coveredPx = 0
    /** And how far in from the right, on a wide screen. */
    coveredRightPx = 0
    readonly #ctx: CanvasRenderingContext2D
    readonly #art: Art
    readonly #ground: HTMLCanvasElement
    readonly #groundPen: CanvasRenderingContext2D
    readonly #sky: HTMLCanvasElement
    #dark = new Dark(1, 1)
    readonly #lit = new Float32Array(WIDTH * HEIGHT)
    readonly #other = new Float32Array(WIDTH * HEIGHT)
    #otherAge = 9
    #camX = 0
    #camY = 0
    #camSet = false
    #bits: Bit[] = []
    #words: Word[] = []
    #balloons: { x: number; y: number; age: number }[] = []
    #time = 0
    #calm: boolean
    /** The ring around the figure: inward and red over the mark, outward and gold once safe. */
    #ring: { age: number; inward: boolean } | null = null

    constructor(canvas: HTMLCanvasElement, art: Art) {
        this.canvas = canvas
        const ctx = canvas.getContext('2d', { alpha: false })
        if (ctx === null) {
            throw new Error('this browser gives no 2D canvas')
        }
        this.#ctx = ctx
        this.#art = art
        ;[this.#ground, this.#groundPen] = canvasOf(WIDTH * TILE, HEIGHT * TILE)
        this.#sky = paintSky()
        this.#calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    }

    /** Fits whole pixels to the page: about twelve tiles across a phone held upright, about eighteen down a screen. */
    resize(): void {
        const ratio = Math.min(globalThis.devicePixelRatio, 4)
        const w = Math.round(innerWidth * ratio)
        const h = Math.round(innerHeight * ratio)
        const upright = h > w
        this.scale = Math.max(1, Math.round(upright ? Math.min(w / 196, h / 330) : Math.min(h / 290, w / 330)))
        this.width = Math.ceil(w / this.scale)
        this.height = Math.ceil(h / this.scale)
        this.canvas.width = this.width
        this.canvas.height = this.height
        this.canvas.style.width = `${(this.width * this.scale) / ratio}px`
        this.canvas.style.height = `${(this.height * this.scale) / ratio}px`
        this.#ctx.imageSmoothingEnabled = false
        this.#dark = new Dark(this.width, this.height)
    }

    // ---- the big picture of the ground ------------------------------------------------------------------------------

    paintAll(game: Game): void {
        for (let y = 0; y < HEIGHT; y++) {
            for (let x = 0; x < WIDTH; x++) {
                this.#paintTile(game, x, y)
            }
        }
        this.#otherAge = 9
    }

    mend(game: Game): void {
        if (game.changed.length === 0) {
            return
        }
        const done = new Set<number>()
        for (const i of game.changed) {
            const x = i % WIDTH
            const y = (i - x) / WIDTH
            for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                    const n = cell(x + dx, y + dy)
                    if (x + dx >= 0 && x + dx < WIDTH && y + dy >= 0 && y + dy < HEIGHT && !done.has(n)) {
                        done.add(n)
                        this.#paintTile(game, x + dx, y + dy)
                    }
                }
            }
        }
        game.changed.length = 0
        this.#otherAge = 9
    }

    #paintTile(game: Game, x: number, y: number): void {
        const { world } = game
        const pen = this.#groundPen
        const art = this.#art
        const px = x * TILE
        const py = y * TILE
        const kind = kindAt(world, x, y)
        const layer = layerAt(world, x, y)
        pen.clearRect(px, py, TILE, TILE)
        if (y === 0) {
            return
        }
        const variant = Math.floor(spot(x, y) * 4)
        if (kind === OPEN) {
            const pillar = layer === 4 && y >= HALLS_TOP + 4 && (x * 7 + (y >= HEIGHT - 12 ? 0 : 3)) % 5 === 0
            drawSprite(pen, art, DUG_ART[layer] ?? 'dug-1', layer === 4 ? Number(pillar) : variant, px, py)
            const narrow = kindAt(world, x - 1, y) !== OPEN && kindAt(world, x + 1, y) !== OPEN
            const above = kindAt(world, x, y - 1) === OPEN
            if (game.levels.way >= 1 && above && narrow && layer < 4) {
                drawSprite(pen, art, 'rope', 0, px, py)
            }
        } else if (kind === SEAL) {
            drawSprite(pen, art, 'seal', 0, px, py)
        } else {
            if (kind === SAND) {
                drawSprite(pen, art, 'sand', variant, px, py)
            } else {
                drawSprite(pen, art, GROUND_ART[layer] ?? 'ground-1', variant, px, py)
            }
            if (kind === BOULDER) {
                drawSprite(pen, art, 'boulder', 0, px, py)
            }
            if (kind === GAS) {
                drawSprite(pen, art, 'gas', 0, px, py)
            }
            if (y === 1) {
                drawSprite(pen, art, 'grass', variant, px, py)
            }
            const rim = RIM_ART[layer] ?? 'rim-1'
            for (const [side, [dx, dy]] of (
                [
                    [0, -1],
                    [1, 0],
                    [0, 1],
                    [-1, 0],
                ] as const
            ).entries()) {
                if (y + dy > 0 && kindAt(world, x + dx, y + dy) === OPEN) {
                    drawSprite(pen, art, rim, side, px, py)
                }
            }
        }
        const ore = oreAt(world, x, y)
        if (ore !== 0) {
            const frame = kind === OPEN ? 2 : ore === RICH ? 1 : 0
            drawSprite(pen, art, ORE_ART[layer] ?? 'ore-1', frame, px, py)
        }
    }

    // ---- what happens -----------------------------------------------------------------------------------------------

    /** Dust, sparks and numbers for everything the game told of. */
    react(game: Game): void {
        for (const { type, x, y, n } of game.happenings) {
            const px = x * TILE + 8
            const py = y * TILE + 8
            const inks = SOIL_BITS[layerAt(game.world, x, y)] ?? ['b']
            switch (type) {
                case 'blow': {
                    this.#burst(px, py, 3, inks, 40, 0.3)
                    if (n === 1) {
                        this.shake = Math.max(this.shake, 0.6)
                    }
                    break
                }
                case 'break': {
                    this.#burst(px, py, 9, n === SAND ? ['s', 't'] : inks, 62, 0.5)
                    break
                }
                case 'pocket': {
                    this.#words.push({ text: `+${n}`, x: px, y: py - 6, left: 0.9, ink: 'y' })
                    this.#burst(px, py, 5, [ORE_SHINE[layerAt(game.world, x, y)] ?? 'w'], 50, 0.5, -30)
                    break
                }
                case 'sold':
                case 'helper-sold': {
                    this.#words.push({ text: `+${n}`, x: px, y: py - 14, left: 1.6, ink: type === 'sold' ? 'y' : 'o' })
                    this.#burst(px, py - 6, type === 'sold' ? 16 : 4, ['y', 'o'], 70, 0.8)
                    break
                }
                case 'balloon': {
                    this.#balloons.push({ x: px - 8, y: py - 24, age: 0 })
                    this.#words.push({ text: `+${n}`, x: px, y: py - 20, left: 1.6, ink: 'y' })
                    break
                }
                case 'blast': {
                    this.#burst(px, py, 60, ['y', 'o', 'm', 'w'], 60 * n, 0.55)
                    this.#burst(px, py, 40, inks, 45 * n, 0.9)
                    this.shake = 7
                    this.flash = 1
                    break
                }
                case 'hurt': {
                    this.#words.push({ text: '-9', x: px, y: py - 10, left: 1.2, ink: 'm' })
                    break
                }
                case 'lamp-lit':
                case 'found': {
                    this.#burst(px, py - 14, 40, ['y', 'w', 'o'], 60, 1.4, -25)
                    this.flash = 0.6
                    break
                }
                case 'seal': {
                    this.shake = 9
                    this.#burst(GREAT_LAMP.x * TILE, (HEIGHT - 12) * TILE, 60, ['c', 'o', 'i'], 80, 1.2)
                    break
                }
                case 'over': {
                    this.#ring = { age: 0, inward: true }
                    this.shake = Math.max(this.shake, 4)
                    break
                }
                case 'safe': {
                    this.#ring = { age: 0, inward: false }
                    break
                }
                case 'shed': {
                    this.#words.push({ text: `-${n}`, x: px, y: py - 6, left: 0.8, ink: 'L' })
                    this.#burst(px, py, 4, inks, 34, 0.3)
                    break
                }
                case 'out': {
                    // What falls out of the bag in the last of the light.
                    if (n > 0) {
                        this.#words.push({ text: `-${n}`, x: px, y: py - 10, left: 2.2, ink: 'm' })
                        this.#burst(px, py, 26, [ORE_SHINE[layerAt(game.world, x, y)] ?? 'w', 'L'], 70, 1.1)
                    }
                    break
                }
                case 'bought': {
                    this.#burst(px, py, 24, ['w', 'y', 'J'], 60, 0.9, -40)
                    break
                }
                case 'full':
                case 'blocked':
                case 'fuse':
                case 'woke':
                case 'layer':
                case 'fetched': {
                    break
                }
            }
        }
    }

    #burst(x: number, y: number, count: number, inks: readonly Ink[], push: number, last: number, weight = 190): void {
        for (let n = 0; n < count && this.#bits.length < 400; n++) {
            const turn = spot(n, this.#bits.length, Math.floor(this.#time * 60)) * Math.PI * 2
            const speed = push * (0.3 + 0.7 * spot(n, 7, Math.floor(this.#time * 61)))
            this.#bits.push({
                x,
                y,
                vx: Math.cos(turn) * speed,
                vy: Math.sin(turn) * speed - push * 0.4,
                left: last * (0.5 + 0.5 * spot(n, 3)),
                ink: inks[n % inks.length] ?? 'w',
                size: n % 3 === 0 ? 2 : 1,
                weight,
            })
        }
    }

    // ---- a frame ----------------------------------------------------------------------------------------------------

    draw(game: Game, dt: number): void {
        this.#time += dt
        const ctx = this.#ctx
        const time = this.#time
        const climbs = game.mode === 'free' && game.p < 1 && game.y < game.fromY
        // With a heavy bag every tile up is one heave: a slow start, a pull, a slow end.
        const p = climbs ? game.p - ((loadOf(game) * 0.85) / (Math.PI * 2)) * Math.sin(game.p * Math.PI * 2) : game.p
        const heroX = (game.fromX + (game.x - game.fromX) * p) * TILE
        const heroY = (game.fromY + (game.y - game.fromY) * p) * TILE
        this.#follow(heroX, heroY, game, dt)
        this.shake = Math.max(0, this.shake - dt * 22)
        this.flash = Math.max(0, this.flash - dt * 3)
        const jolt = this.#calm ? 0 : Math.round(this.shake)
        const camX = Math.round(this.#camX) + (jolt === 0 ? 0 : Math.round(Math.sin(time * 90) * jolt * 0.5))
        const camY = Math.round(this.#camY) + (jolt === 0 ? 0 : Math.round(Math.cos(time * 73) * jolt * 0.5))

        ctx.fillStyle = INK.k
        ctx.fillRect(0, 0, this.width, this.height)
        if (camY < TILE) {
            for (const side of [-1, 0, 1]) {
                ctx.drawImage(this.#sky, side * WIDTH * TILE - camX, -SKY_ROWS * TILE - camY)
            }
        }
        ctx.save()
        ctx.translate(-camX, -camY)
        this.#camp(ctx, game, camY)
        ctx.drawImage(this.#ground, 0, 0)
        this.#things(ctx, game, camX, camY)
        for (const helper of game.helpers) {
            this.#helper(ctx, helper)
        }
        this.#hero(ctx, game, heroX, heroY)
        ctx.restore()

        this.#shine(game, dt)
        const reach = lampReach(game)
        const low = game.y === 0 ? 1 : Math.min(1, game.lampS / 7)
        if (this.#ring !== null) {
            this.#ring.age += dt / GASP_S
            this.#ring = this.#ring.age < 1 ? this.#ring : null
        }
        const gasp = this.#ring?.inward === true ? 1 - this.#ring.age : 0
        const drawnIn = this.over ? 0.8 + Math.sin(time * 5) * 0.04 - gasp * 0.35 : 1
        const flicker = Math.sin(time * 9) * 0.03 + (low < 1 ? Math.sin(time * 31) * 0.07 : 0)
        this.#dark.draw(ctx, this.#lit, this.#other, camX, camY, TILE, {
            x: heroX + 8 - camX,
            y: heroY + 6 - camY,
            reachPx: reach * TILE * (0.45 + 0.55 * low) * (1 + flicker) * drawnIn,
            power: game.y === 0 ? 0 : game.mode === 'out' ? Math.max(0, 1 - game.modeS * 1.5) : 0.72 + 0.28 * low,
        })

        ctx.save()
        ctx.translate(-camX, -camY)
        this.#glow(ctx, game, camX, camY, heroX, heroY)
        this.#fly(ctx, dt)
        ctx.restore()
        if (this.flash > 0) {
            ctx.globalAlpha = Math.min(0.5, this.flash * 0.5)
            ctx.fillStyle = INK.w
            ctx.fillRect(0, 0, this.width, this.height)
            ctx.globalAlpha = 1
        }
    }

    #follow(heroX: number, heroY: number, game: Game, dt: number): void {
        const upright = this.height > this.width
        const free = this.height - this.coveredPx
        const share = this.coveredPx > 0 ? 0.62 : upright ? 0.44 : 0.46
        const wide = this.width - this.coveredRightPx
        const wantX = Math.max(0, Math.min(WIDTH * TILE - wide, heroX + 8 - wide / 2))
        const look = game.y > 0 ? game.aimY * (game.aimX === 0 ? 14 : 0) : 0
        const wantY = Math.min(HEIGHT * TILE - free, heroY + 8 + look - free * share)
        if (!this.#camSet || Math.abs(wantY - this.#camY) > this.height * 2) {
            this.#camSet = true
            this.#camX = wantX
            this.#camY = wantY
        }
        const pull = 1 - Math.exp(-dt * (game.mode === 'ride' ? 14 : 7))
        this.#camX += (wantX - this.#camX) * pull
        this.#camY += (wantY - this.#camY) * pull
    }

    #camp(ctx: CanvasRenderingContext2D, game: Game, camY: number): void {
        if (camY > TILE) {
            return
        }
        const art = this.#art
        const y = TILE
        for (const [x, frame] of [
            [3, 0],
            [9, 1],
            [15, 0],
            [40, 1],
            [46, 0],
            [54, 1],
        ] as const) {
            drawSprite(ctx, art, 'tree', frame, x * TILE, y - 64)
        }
        drawSprite(ctx, art, 'tent', 0, (CAMP_X - 7) * TILE, y - 48)
        drawSprite(ctx, art, 'fire', this.#time * 7, (CAMP_X - 2) * TILE, y - 16)
        if (game.levels.way >= 2) {
            const turning = game.mode === 'ride' ? this.#time * 16 : 0
            drawSprite(ctx, art, 'winch', turning, (CAMP_X + 2) * TILE, y - 32)
        }
    }

    #things(ctx: CanvasRenderingContext2D, game: Game, camX: number, camY: number): void {
        const { world } = game
        const art = this.#art
        const time = this.#time
        const x0 = Math.max(0, Math.floor(camX / TILE))
        const x1 = Math.min(WIDTH - 1, Math.ceil((camX + this.width) / TILE))
        const y0 = Math.max(1, Math.floor(camY / TILE))
        const y1 = Math.min(HEIGHT - 1, Math.ceil((camY + this.height) / TILE))
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
                const kind = kindAt(world, x, y)
                const water = waterAt(world, x, y)
                if (water > 0) {
                    const under = waterAt(world, x, y - 1) > 0
                    const deep = under ? TILE : Math.max(2, Math.round((water / FULL_WATER) * TILE))
                    const from = under ? 4 : 0
                    ctx.globalAlpha = 0.72
                    ctx.drawImage(
                        art.water,
                        (Math.floor(time * 3 + x) % 2) * TILE,
                        from,
                        TILE,
                        Math.min(TILE - from, deep),
                        x * TILE,
                        (y + 1) * TILE - deep,
                        TILE,
                        deep,
                    )
                    ctx.globalAlpha = 1
                }
                if (kind === GAS && Math.sin(time * 3 + x * 2 + y) > 0) {
                    drawSprite(ctx, art, 'gas', 1, x * TILE, y * TILE)
                }
                const worn = world.worn[cell(x, y)] ?? 0
                if (worn > 0 && kind !== OPEN) {
                    const share = worn / toughness(world, x, y)
                    drawSprite(ctx, art, 'cracks', Math.min(2, Math.floor(share * 3)), x * TILE, y * TILE)
                }
            }
        }
        for (const lamp of world.lamps) {
            const frame = lamp.lit ? 1 + (Math.floor(time * 6 + lamp.x) % 2) : 0
            drawSprite(ctx, art, 'old-lamp', frame, lamp.x * TILE, (lamp.y - 1) * TILE)
        }
        const burning = game.foundS > 0 ? 1 + (Math.floor(time * 6) % 2) : 0
        const great = SPRITES['great-lamp']
        drawSprite(
            ctx,
            art,
            'great-lamp',
            burning,
            GREAT_LAMP.x * TILE + 8 - great.w / 2,
            (GREAT_LAMP.y + 1) * TILE - great.h,
        )
        if (game.lost !== null) {
            drawSprite(ctx, art, 'lost-bag', 0, game.lost.x * TILE, game.lost.y * TILE)
        }
        for (const { x, y, piece } of game.shed) {
            if (kindAt(world, x, y) === OPEN) {
                drawSprite(ctx, art, ORE_ART[pieceLayer(piece)] ?? 'ore-1', 2, x * TILE, y * TILE)
            }
        }
        for (const fuse of game.fuses) {
            if (!fuse.gas) {
                drawSprite(ctx, art, 'bomb', time * 12, fuse.x * TILE, fuse.y * TILE)
            }
        }
    }

    #helper(ctx: CanvasRenderingContext2D, helper: Helper): void {
        const x = Math.round((helper.fromX + (helper.x - helper.fromX) * helper.p) * TILE)
        const y = Math.round((helper.fromY + (helper.y - helper.fromY) * helper.p) * TILE)
        const next = helper.path.at(-1)
        const flip = next === undefined ? helper.x < helper.fromX : next % WIDTH < helper.x
        drawSprite(ctx, this.#art, helper.digging ? 'helper-dig' : 'helper-walk', this.#time * 6, x, y, flip)
    }

    #hero(ctx: CanvasRenderingContext2D, game: Game, x: number, y: number): void {
        const art = this.#art
        const time = this.#time
        const flip = game.face < 0
        const px = Math.round(x)
        const py = Math.round(y)
        if (game.mode === 'out') {
            drawSprite(ctx, art, 'hero-out', 0, px, py, flip)
            return
        }
        if (game.digging) {
            const beat = game.blowS < 0.1 ? 1 : 0
            if (game.levels.pick >= 3) {
                const push = Math.round(Math.sin(time * 60))
                const drill: SpriteName =
                    game.aimX === 0 ? (game.aimY > 0 ? 'hero-drill-down' : 'hero-drill-up') : 'hero-drill-side'
                drawSprite(ctx, art, drill, time * 20, px + game.aimX * 2 + push, py + game.aimY * 2, flip)
                return
            }
            const name: SpriteName =
                game.aimX === 0 ? (game.aimY > 0 ? 'hero-dig-down' : 'hero-dig-up') : 'hero-dig-side'
            drawSprite(ctx, art, name, beat, px, py, flip)
            return
        }
        const moving = game.p < 1 || game.mode === 'ride'
        const upright = game.x === game.fromX && game.y !== game.fromY
        const hanging = game.y > 0 && kindAt(game.world, game.x, game.y + 1) === OPEN
        if (game.y > 0 && ((moving && upright) || hanging)) {
            // The hands keep step with the tiles, so that a heavy climb looks like one.
            const reach = game.mode === 'ride' ? time * 9 : (y / TILE) * 2
            drawSprite(ctx, art, 'hero-climb', moving ? reach : 0, px, py)
        } else if (moving) {
            drawSprite(ctx, art, 'hero-walk', time * 11, px, py, flip)
        } else {
            drawSprite(ctx, art, 'hero-idle', time * 1.6, px, py, flip)
        }
    }

    /** Lights that are not the lamp: the evening above, old lamps, helpers' candles, fuses. */
    #shine(game: Game, dt: number): void {
        const lit = this.#lit
        const follow = 1 - Math.exp(-dt * 16)
        for (let i = 0; i < lit.length; i++) {
            lit[i] = (lit[i] ?? 0) + ((game.light[i] ?? 0) - (lit[i] ?? 0)) * follow
        }
        this.#otherAge += 1
        if (this.#otherAge < 5) {
            return
        }
        this.#otherAge = 0
        const { world } = game
        const other = this.#other
        for (let i = 0; i < other.length; i++) {
            const known = (world.seen[i] ?? 0) === 1
            other[i] = known ? ((world.kind[i] ?? WALL) === OPEN ? 0.25 : 0.125) : 0
        }
        for (let x = 0; x < WIDTH; x++) {
            other[cell(x, 0)] = 0
            spreadLight(world, other, x, 0, 9, 3.2, 0.875)
        }
        for (const lamp of world.lamps) {
            if (lamp.lit) {
                spreadLight(world, other, lamp.x, lamp.y - 1, 11, 2.4, 1)
            }
        }
        if (game.foundS > 0) {
            spreadLight(world, other, GREAT_LAMP.x, GREAT_LAMP.y - 4, 34, 2, 1.2)
        } else if (world.lamps.every((lamp) => lamp.lit)) {
            spreadLight(world, other, GREAT_LAMP.x, GREAT_LAMP.y - 4, 9, 2, 0.4)
        }
        for (const helper of game.helpers) {
            spreadLight(world, other, helper.x, helper.y, 3.4, 2.4, 0.75)
        }
        for (const fuse of game.fuses) {
            spreadLight(world, other, fuse.x, fuse.y, 4.5, 2, 0.8)
        }
    }

    /** What shines by itself goes over the dark. */
    #glow(ctx: CanvasRenderingContext2D, game: Game, camX: number, camY: number, heroX: number, heroY: number): void {
        const { world } = game
        const time = this.#time
        const x0 = Math.max(0, Math.floor(camX / TILE))
        const x1 = Math.min(WIDTH - 1, Math.ceil((camX + this.width) / TILE))
        const y0 = Math.max(1, Math.floor(camY / TILE))
        const y1 = Math.min(HEIGHT - 1, Math.ceil((camY + this.height) / TILE))
        const answers = glints(game) && game.mode !== 'out' && game.y > 0
        for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
                const ore = oreAt(world, x, y)
                if (ore === 0) {
                    continue
                }
                const layer = layerAt(world, x, y)
                const light = this.#lit[cell(x, y)] ?? 0
                const beat = (time * 0.55 + spot(x, y, 5)) % 1
                const px = x * TILE + 3 + Math.floor(spot(x, y, 6) * 9)
                const py = y * TILE + 3 + Math.floor(spot(x, y, 7) * 9)
                const ink = ORE_SHINE[layer] ?? 'w'
                if (layer === 3 && kindAt(world, x, y) !== OPEN && (world.seen[cell(x, y)] ?? 0) === 1) {
                    ctx.fillStyle = beat < 0.5 ? INK.m : INK.q
                    ctx.fillRect(x * TILE + 4, y * TILE + 5, 1, 1)
                    ctx.fillRect(x * TILE + 11, y * TILE + 8, 1, 1)
                    ctx.fillRect(x * TILE + 6, y * TILE + 13, 1, 1)
                }
                if (light > 0.22 && beat < 0.16) {
                    sparkle(ctx, px, py, beat < 0.05 || beat > 0.11 ? 1 : 2, 'w')
                } else if (answers && light <= 0.1) {
                    const far = Math.hypot(x * TILE - heroX, y * TILE - heroY) / TILE
                    if (far < 15 && beat < 0.3) {
                        sparkle(ctx, px, py, beat < 0.08 || beat > 0.2 ? 0 : 1, ink)
                    }
                }
            }
        }
        for (const fuse of game.fuses) {
            const whole = fuse.gas ? GAS_FUSE_S : BOMB_FUSE_S
            const urge = 1 - Math.max(0, fuse.left) / whole
            if (Math.sin(time * (14 + urge * 50)) > 0) {
                ring(ctx, fuse.x * TILE + 8, fuse.y * TILE + 8, Math.round(4 + urge * 34), fuse.gas ? 'G' : 'o')
            }
        }
        for (const helper of game.helpers) {
            const x = Math.round((helper.fromX + (helper.x - helper.fromX) * helper.p) * TILE)
            const y = Math.round((helper.fromY + (helper.y - helper.fromY) * helper.p) * TILE)
            ctx.fillStyle = INK.y
            ctx.fillRect(x + 7, y + 4, 1, 2)
        }
        if (game.lost !== null) {
            sparkle(ctx, game.lost.x * TILE + 8, game.lost.y * TILE + 10, Math.sin(time * 4) > 0 ? 2 : 1, 'o')
        }
        if (this.#ring !== null) {
            const { age, inward } = this.#ring
            const r = Math.round(inward ? 52 - age * 42 : 8 + age * 40)
            const at = [Math.round(heroX) + 8, Math.round(heroY) + 8] as const
            ring(ctx, ...at, r, inward ? 'm' : 'y')
            ring(ctx, ...at, r + 1, inward ? 'q' : 'w')
        }
        if (isHot(game) && Math.sin(time * 26) > 0) {
            ctx.globalAlpha = 0.6
            ctx.fillStyle = INK.m
            ctx.fillRect(Math.round(heroX), Math.round(heroY) + 13, TILE, 3)
            ctx.globalAlpha = 1
        }
        if (game.y >= HALLS_TOP && game.foundS === 0 && game.mode === 'free') {
            this.#pointer(ctx, game, heroX + 8, heroY + 8)
        }
    }

    /** In the halls, three sparks point to the nearest old lamp that still sleeps, or to what they were guarding. */
    #pointer(ctx: CanvasRenderingContext2D, game: Game, x: number, y: number): void {
        let goal: { x: number; y: number } = GREAT_LAMP
        let near = Infinity
        for (const lamp of game.world.lamps) {
            const far = Math.hypot(lamp.x - game.x, lamp.y - game.y)
            if (!lamp.lit && far < near) {
                near = far
                goal = lamp
            }
        }
        const turn = Math.atan2(goal.y * TILE + 8 - y, goal.x * TILE + 8 - x)
        for (let n = 0; n < 3; n++) {
            const beat = (this.#time * 1.2 - n * 0.16) % 1
            const far = 24 + n * 7
            if (beat < 0.5) {
                sparkle(ctx, Math.round(x + Math.cos(turn) * far), Math.round(y + Math.sin(turn) * far), 1, 'y')
            }
        }
    }

    #fly(ctx: CanvasRenderingContext2D, dt: number): void {
        for (const bit of this.#bits) {
            bit.left -= dt
            bit.vy += bit.weight * dt
            bit.x += bit.vx * dt
            bit.y += bit.vy * dt
            ctx.fillStyle = INK[bit.ink]
            ctx.fillRect(Math.round(bit.x), Math.round(bit.y), bit.size, bit.size)
        }
        this.#bits = this.#bits.filter((bit) => bit.left > 0)
        for (const balloon of this.#balloons) {
            balloon.age += dt
            const y = balloon.y - balloon.age * balloon.age * 70
            const x = balloon.x + Math.sin(balloon.age * 3) * 3
            drawSprite(ctx, this.#art, 'balloon', balloon.age * 8, Math.round(x), Math.round(y))
        }
        this.#balloons = this.#balloons.filter((balloon) => balloon.age < 3)
        for (const word of this.#words) {
            word.left -= dt
            word.y -= dt * 15
            writeWord(ctx, word.text, Math.round(word.x - wordWidth(word.text) / 2), Math.round(word.y), word.ink)
        }
        this.#words = this.#words.filter((word) => word.left > 0)
    }

    // ---- for the picture of the whole shaft -------------------------------------------------------------------------

    /** Sky, camp, ground and all that stands in it, in one picture of `TILE` pixels to a tile. */
    whole(game: Game): HTMLCanvasElement {
        const [canvas, ctx] = canvasOf(WIDTH * TILE, (HEIGHT + SKY_ROWS - 1) * TILE)
        const top = (SKY_ROWS - 1) * TILE
        ctx.drawImage(this.#sky, 0, -TILE)
        ctx.translate(0, top)
        this.#camp(ctx, game, 0)
        ctx.drawImage(this.#ground, 0, 0)
        const { width, height } = this
        this.width = WIDTH * TILE
        this.height = HEIGHT * TILE
        this.#things(ctx, game, 0, 0)
        this.width = width
        this.height = height
        for (const helper of game.helpers) {
            this.#helper(ctx, helper)
        }
        this.#hero(ctx, game, game.x * TILE, game.y * TILE)
        return canvas
    }

    get corner(): { x: number; y: number } {
        return { x: this.#camX, y: this.#camY }
    }
}

export const WHOLE_SKY_ROWS = SKY_ROWS - 1

function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, ink: Ink): void {
    ctx.fillStyle = INK[ink]
    ctx.fillRect(x - size, y, size * 2 + 1, 1)
    ctx.fillRect(x, y - size, 1, size * 2 + 1)
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, ink: Ink): void {
    ctx.fillStyle = INK[ink]
    const count = Math.ceil(r * 1.6)
    for (let n = 0; n < count; n++) {
        const turn = (n / count) * Math.PI * 2
        ctx.fillRect(Math.round(x + Math.cos(turn) * r), Math.round(y + Math.sin(turn) * r), 1, 1)
    }
}

/** Evening over the camp, in bands. */
function paintSky(): HTMLCanvasElement {
    const w = WIDTH * TILE
    const h = (SKY_ROWS + 1) * TILE
    const [canvas, ctx] = canvasOf(w, h)
    const bands: readonly Ink[] = ['k', 'n', 'n', 'v', 'v', 'p', 'r', 'c']
    const tall = h / bands.length
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            // Bands that meet in a checkered seam.
            const at = y / tall + ((x + y) % 2 === 0 ? 0.16 : -0.16)
            ctx.fillStyle = INK[bands[Math.max(0, Math.min(bands.length - 1, Math.floor(at)))] ?? 'k']
            ctx.fillRect(x, y, 1, 1)
        }
    }
    for (let n = 0; n < 170; n++) {
        const y = Math.floor(spot(n, 2) ** 1.6 * h * 0.62)
        ctx.fillStyle = INK[n % 5 === 0 ? 'w' : n % 3 === 0 ? 'L' : 'p']
        ctx.fillRect(Math.floor(spot(n, 1) * w), y, 1, 1)
    }
    ctx.fillStyle = INK.n
    for (let x = 0; x < w; x++) {
        const hill = Math.sin(x * 0.011) * 14 + Math.sin(x * 0.031 + 2) * 7 + Math.sin(x * 0.09) * 2
        ctx.fillRect(x, Math.round(h - TILE - 20 - hill), 1, h)
    }
    return canvas
}
