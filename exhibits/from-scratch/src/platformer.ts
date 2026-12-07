/**
 * Bay one: a 2D platformer. The world is a grid of tile numbers and a short list of sprites; the screen is a window
 * sixteen tiles wide that follows the runner. The engine's whole job is arithmetic on that window: which columns
 * fall inside it, and in what order to copy their pictures. There is no depth. The backdrop goes first and the
 * runner last, because whatever is copied last is on top.
 */
import { hashCell, hashToFloat } from '@cutaway/core'

import {
    Boxes,
    FATE_DRAWN,
    FATE_OFF_SCREEN,
    PICTURE_PX,
    createReport,
    resetReport,
    tallyFate,
    writeBoxLines,
} from './game.ts'
import type { Game } from './game.ts'
import { QUAD_BYTES, rgb, sheetBytes, spriteFromFunction, spriteFromText } from './sprites.ts'
import type { Rgb } from './sprites.ts'
import { copySprite } from './technique.ts'
import type { Sprite } from './technique.ts'

/** A tile is 8 pixels square, so the picture is a window 16 tiles wide and 12 high. */
export const TILE_PX = 8
const VIEW_TILES = { across: PICTURE_PX.width / TILE_PX, down: PICTURE_PX.height / TILE_PX } as const
export const LEVEL = { across: 48, down: 12 } as const

const AIR = 0
const GRASS = 1
const DIRT = 2
const BRICK = 3
const PRIZE = 4

/** Far hills scroll at half the camera's speed: what makes a flat picture look deep. */
const HILL_PARALLAX = 0.5
const HILL_WIDTH_TILES = 2
const HILLS = LEVEL.across / HILL_WIDTH_TILES
/** In the world on the plinth, the layers stand this many tiles behind the tiles you walk on. */
const SKY_Z = -7
const HILLS_Z = -3.5
const SPRITES_Z = 0.7

const RUN_TILES_PER_S = 5
const GRAVITY = -42
const JUMP_TILES_PER_S = 15.5
const SLIME_TILES_PER_S = 1.4

const KEY: Readonly<Record<string, Rgb>> = {
    G: rgb(0x5bbf3a),
    g: rgb(0x3d8f2a),
    d: rgb(0x8a5a33),
    D: rgb(0x6b4224),
    b: rgb(0xb5523b),
    B: rgb(0xd06b4c),
    k: rgb(0x2a1a14),
    Y: rgb(0xf4c542),
    y: rgb(0xc78f1e),
    w: rgb(0xfff4d6),
    R: rgb(0xd23c3c),
    S: rgb(0xf2c69b),
    U: rgb(0x3a6fd8),
    L: rgb(0x6ad84a),
    l: rgb(0x3f9a2c),
}

const TILE_ART: Record<number, readonly string[]> = {
    [GRASS]: ['GGgGGGgG', 'gGggGgGg', 'dgdddgdd', 'dddDdddd', 'ddddddDd', 'dDdddddd', 'ddddDddd', 'dddddddd'],
    [DIRT]: ['dddDdddd', 'dddddddd', 'ddDddddD', 'dddddddd', 'Dddddddd', 'ddddDddd', 'dddddddd', 'ddDddddd'],
    [BRICK]: ['BBBkBBBB', 'bbbkbbbb', 'bbbkbbbb', 'kkkkkkkk', 'BBBBBBBk', 'bbbbbbbk', 'bbbbbbbk', 'kkkkkkkk'],
    [PRIZE]: ['kkkkkkkk', 'kYYyyYYk', 'kYyYYyYk', 'kYYYyYYk', 'kYYyYYYk', 'kYYYYYYk', 'kYYyYYYk', 'kkkkkkkk'],
}
const RUNNER_ART = [
    [' RRRR   ', 'RRRRRR  ', ' SSkS   ', ' SSSS   ', ' UUUU   ', 'SUUUUS  ', ' UUUU   ', ' k  k   '],
    [' RRRR   ', 'RRRRRR  ', ' SSkS   ', ' SSSS   ', ' UUUU   ', 'SUUUUS  ', ' UUUU   ', 'k    k  '],
] as const
const SLIME_ART = ['  LLLL  ', ' LLLLLL ', 'LLwkLwkL', 'LLLLLLLL', 'lLLLLLLl', 'llllllll']
const COIN_ART = [' YYYY ', 'YyYYyY', 'YyYYyY', 'YyYYyY', 'YyYYyY', ' YYYY ']

interface Mover {
    x: number
    y: number
    vy: number
    vx: number
    readonly box: number
    readonly thing: number
}

/**
 * The level as a grid, from a seed: ground with steps and gaps, and floating rows of bricks with a prize in them.
 * Row 0 is the bottom.
 */
function buildLevel(seed: number): Uint8Array {
    const tiles = new Uint8Array(LEVEL.across * LEVEL.down)
    let ground = 2
    for (let col = 0; col < LEVEL.across; col++) {
        const roll = hashToFloat(hashCell(seed, col, 0))
        const safe = col < 4 || col > LEVEL.across - 5
        if (!safe && col % 9 === 4 && roll < 0.7) {
            // A gap two tiles wide: the runner has to jump it.
            col += 1
            continue
        }
        if (!safe && col % 5 === 0) {
            ground = 2 + Math.floor(roll * 3)
        }
        for (let row = 0; row < ground; row++) {
            tiles[row * LEVEL.across + col] = row === ground - 1 ? GRASS : DIRT
        }
        if (!safe && col % 11 === 6) {
            // Bricks floating four tiles up, with a prize block in the middle.
            for (let k = 0; k < 4 && col + k < LEVEL.across; k++) {
                tiles[(ground + 3) * LEVEL.across + col + k] = k === 1 ? PRIZE : BRICK
            }
        }
    }
    return tiles
}

export function createPlatformer(seed: number): Game {
    const tiles = buildLevel(seed)
    const solid = (col: number, row: number): boolean =>
        col >= 0 && col < LEVEL.across && row >= 0 && row < LEVEL.down && tiles[row * LEVEL.across + col] !== AIR
    const groundTop = (col: number): number => {
        for (let row = LEVEL.down - 1; row >= 0; row--) {
            if (solid(col, row)) {
                return row + 1
            }
        }
        return -1
    }

    // ----- The sheet of art, made once and sent to the card once -----
    const tileSprites = new Map<number, Sprite>()
    for (const [kind, art] of Object.entries(TILE_ART)) {
        tileSprites.set(Number(kind), spriteFromText(art, KEY))
    }
    const runnerSprites = RUNNER_ART.map((art) => spriteFromText(art, KEY))
    const slimeSprite = spriteFromText(SLIME_ART, KEY)
    const coinSprite = spriteFromText(COIN_ART, KEY)
    const skyTop = rgb(0x24305e)
    const skyLow = rgb(0xe9a27c)
    const sky = spriteFromFunction(PICTURE_PX.width, PICTURE_PX.height, (x, y) => {
        const t = Math.min(1, y / (PICTURE_PX.height * 0.85))
        // Two soft clouds: ellipses, brighter where they are thicker.
        const puff = (cx: number, cy: number): number => Math.max(0, 1 - ((x - cx) / 22) ** 2 - ((y - cy) / 6) ** 2)
        const cloud = Math.min(0.35, (puff(30, 22) + puff(92, 34)) * 0.6)
        return [
            skyTop[0] + (skyLow[0] - skyTop[0]) * t + cloud,
            skyTop[1] + (skyLow[1] - skyTop[1]) * t + cloud,
            skyTop[2] + (skyLow[2] - skyTop[2]) * t + cloud,
        ]
    })
    const hillHeights = Array.from({ length: HILLS }, (_, i) => 2 + Math.round(3 * hashToFloat(hashCell(seed, i, 7))))
    const hillDark = rgb(0x2e5a4e)
    const hillLight = rgb(0x467a62)
    const hillSprites = hillHeights.map((tall) =>
        spriteFromFunction(HILL_WIDTH_TILES * TILE_PX, tall * TILE_PX, (_x, y) => (y < 2 ? hillLight : hillDark)),
    )
    const sheet = sheetBytes([...tileSprites.values(), ...runnerSprites, slimeSprite, coinSprite, sky])

    // ----- Things, and the boxes the plinth shows them with -----
    const boxes = new Boxes(LEVEL.across * LEVEL.down + HILLS + 32)
    const SKY = 0
    const HILLS_THING = 1
    let things = 2
    boxes.add(SKY, VIEW_TILES.across / 2, LEVEL.down / 2, SKY_Z, VIEW_TILES.across / 2, LEVEL.down / 2, 0.1, skyLow)
    const hillBoxes = hillHeights.map((tall) =>
        boxes.add(HILLS_THING, 0, tall / 2, HILLS_Z, 1, tall / 2, 0.4, hillDark),
    )
    // Tiles, in column order: the order the engine walks them.
    const tileCol = new Int32Array(LEVEL.across * LEVEL.down)
    const tileRow = new Int32Array(LEVEL.across * LEVEL.down)
    const tileKind = new Uint8Array(LEVEL.across * LEVEL.down)
    const firstTile = things
    const columnStart = new Int32Array(LEVEL.across + 1)
    for (let col = 0; col < LEVEL.across; col++) {
        columnStart[col] = things
        for (let row = 0; row < LEVEL.down; row++) {
            const kind = tiles[row * LEVEL.across + col] ?? AIR
            if (kind === AIR) {
                continue
            }
            const at = things - firstTile
            tileCol[at] = col
            tileRow[at] = row
            tileKind[at] = kind
            const paint = kind === GRASS ? KEY['G'] : kind === DIRT ? KEY['d'] : kind === BRICK ? KEY['B'] : KEY['Y']
            boxes.add(things, col + 0.5, row + 0.5, 0, 0.5, 0.5, 0.5, paint ?? hillDark)
            things += 1
        }
    }
    columnStart[LEVEL.across] = things
    const firstMover = things
    const movers: Mover[] = []
    const addMover = (x: number, y: number, vx: number, half: number, paint: Rgb): Mover => {
        const mover = {
            x,
            y,
            vx,
            vy: 0,
            thing: things,
            box: boxes.add(things, x, y + half, SPRITES_Z, half, half, 0.3, paint),
        }
        things += 1
        movers.push(mover)
        return mover
    }
    const runner = addMover(1.5, groundTop(1), RUN_TILES_PER_S, 0.45, KEY['U'] ?? hillDark)
    for (let col = 14; col < LEVEL.across - 6; col += 13) {
        addMover(col + 0.5, groundTop(col), SLIME_TILES_PER_S, 0.4, KEY['L'] ?? hillDark)
    }
    const firstCoin = things
    for (let col = 8; col < LEVEL.across - 4; col += 7) {
        addMover(col + 0.5, groundTop(col) + 1.6, 0, 0.35, KEY['Y'] ?? hillDark)
    }
    const fate = new Uint8Array(things)
    const list = new Int32Array(things)
    const report = createReport()
    let cameraX = 0
    let timeS = 0
    let sentSheet = false

    /** Move a walker sideways, then up or down, and push it out of any solid tile it ends up inside. */
    const walk = (mover: Mover, dtS: number, halfWidth: number): void => {
        mover.vy += GRAVITY * dtS
        const nextX = mover.x + mover.vx * dtS
        const ahead = Math.floor(nextX + Math.sign(mover.vx) * halfWidth)
        if (solid(ahead, Math.floor(mover.y + 0.1))) {
            mover.vx = mover.thing === runner.thing ? mover.vx : -mover.vx
        } else {
            mover.x = nextX
        }
        const nextY = mover.y + mover.vy * dtS
        const under = Math.floor(nextY)
        if (mover.vy <= 0 && solid(Math.floor(mover.x), under)) {
            mover.y = under + 1
            mover.vy = 0
        } else {
            mover.y = nextY
        }
    }

    const game: Game = {
        id: 'platformer',
        boxes,
        thingCount: things,
        fate,
        uploaded: new Uint8Array(things),
        list,
        listLength: 0,
        report,
        fit: { scale: 3 / LEVEL.across, x: LEVEL.across / 2, y: 0, z: -2 },
        view: new Float32Array(12 * 6),
        viewLength: 0,

        step(dtS) {
            timeS += dtS
            // The runner: on the ground, it jumps at a wall, a gap, or a slime ahead.
            const onGround = runner.vy === 0
            const col = Math.floor(runner.x)
            const footRow = Math.floor(runner.y)
            const wallAhead = solid(col + 1, footRow) || solid(col + 1, footRow + 1)
            const gapAhead = !solid(col + 1, footRow - 1) || !solid(col + 2, footRow - 1)
            if (onGround && (wallAhead || gapAhead) && runner.x - col > 0.35) {
                runner.vy = JUMP_TILES_PER_S
            }
            walk(runner, dtS, 0.4)
            if (runner.x > LEVEL.across - 2 || runner.y < -3) {
                runner.x = 1.5
                runner.y = groundTop(1)
                runner.vy = 0
            }
            for (const mover of movers) {
                if (mover === runner) {
                    continue
                }
                if (mover.thing >= firstCoin) {
                    boxes.moveTo(mover.box, mover.x, mover.y + 0.35 + Math.sin(timeS * 3 + mover.x) * 0.15, SPRITES_Z)
                    continue
                }
                // A slime turns round at a wall or at the edge of a drop.
                const edge = !solid(Math.floor(mover.x + Math.sign(mover.vx) * 0.5), Math.floor(mover.y) - 1)
                if (edge) {
                    mover.vx = -mover.vx
                }
                walk(mover, dtS, 0.4)
                boxes.moveTo(mover.box, mover.x, mover.y + 0.4, SPRITES_Z)
            }
            boxes.moveTo(runner.box, runner.x, runner.y + 0.45, SPRITES_Z)
        },

        plan() {
            resetReport(report, things)
            // The camera keeps the runner a third of the way across, and never shows past either end.
            cameraX = Math.min(LEVEL.across - VIEW_TILES.across, Math.max(0, runner.x - VIEW_TILES.across / 3))
            fate.fill(FATE_OFF_SCREEN)
            let length = 0
            // The backdrop is pinned to the camera, so it moves with it on the plinth too.
            boxes.moveTo(0, cameraX + VIEW_TILES.across / 2, LEVEL.down / 2, SKY_Z)
            list[length++] = SKY
            list[length++] = HILLS_THING
            fate[SKY] = FATE_DRAWN
            fate[HILLS_THING] = FATE_DRAWN
            // The far hills slide by at half speed: in the world, they travel along with the camera at half its speed.
            for (const [i, box] of hillBoxes.entries()) {
                const x = (i * HILL_WIDTH_TILES + 1 + cameraX * HILL_PARALLAX) % LEVEL.across
                boxes.moveTo(box, x, (hillHeights[i] ?? 0) / 2, HILLS_Z)
            }
            // Which columns are in the window is two divisions. Nothing outside them is even looked at.
            const firstCol = Math.floor(cameraX)
            const lastCol = Math.min(LEVEL.across - 1, firstCol + VIEW_TILES.across)
            for (let thing = columnStart[firstCol] ?? 0; thing < (columnStart[lastCol + 1] ?? 0); thing++) {
                fate[thing] = FATE_DRAWN
                list[length++] = thing
            }
            // Sprites go last, so they are on top: a rectangle test each.
            for (const mover of movers) {
                if (mover.x + 0.5 > cameraX && mover.x - 0.5 < cameraX + VIEW_TILES.across) {
                    fate[mover.thing] = FATE_DRAWN
                    list[length++] = mover.thing
                }
            }
            game.listLength = length
            for (let thing = 0; thing < things; thing++) {
                tallyFate(report, fate[thing] ?? FATE_OFF_SCREEN)
            }
            // One request a layer, all its rectangles at once from the one sheet: backdrop, hills, tiles, sprites.
            report.drawCalls = 4
            report.bytes = (length - 1 + VIEW_TILES.across / HILL_WIDTH_TILES + 1) * QUAD_BYTES
            if (!sentSheet) {
                sentSheet = true
                report.uploads = 1
                report.uploadBytes = sheet
                report.bytes += sheet
            }
            // What the camera sees, through every layer: a box from the backdrop to the sprites.
            game.viewLength = writeBoxLines(game.view, cameraX, 0, SKY_Z, cameraX + VIEW_TILES.across, LEVEL.down, 1)
        },

        draw(picture, upTo, tally) {
            const shift = Math.round(cameraX * TILE_PX)
            const toY = (row: number, tallPx: number): number => PICTURE_PX.height - row * TILE_PX - tallPx
            for (let entry = 0; entry < Math.min(upTo, game.listLength); entry++) {
                const thing = list[entry] ?? 0
                if (thing === SKY) {
                    copySprite(picture, sky, 0, 0, tally)
                } else if (thing === HILLS_THING) {
                    const hillShift = Math.round(cameraX * HILL_PARALLAX * TILE_PX)
                    for (const [i, sprite] of hillSprites.entries()) {
                        let left = i * HILL_WIDTH_TILES * TILE_PX - hillShift
                        if (left < -sprite.widthPx) {
                            left += LEVEL.across * TILE_PX
                        }
                        copySprite(picture, sprite, left, toY(0, sprite.heightPx), tally)
                    }
                } else if (thing < firstMover) {
                    const at = thing - firstTile
                    const sprite = tileSprites.get(tileKind[at] ?? GRASS)
                    if (sprite !== undefined) {
                        const left = (tileCol[at] ?? 0) * TILE_PX - shift
                        copySprite(picture, sprite, left, toY(tileRow[at] ?? 0, TILE_PX), tally)
                    }
                } else {
                    const mover = movers[thing - firstMover]
                    if (mover === undefined) {
                        continue
                    }
                    const coin = thing >= firstCoin
                    const sprite =
                        mover === runner
                            ? (runnerSprites[Math.floor(timeS * 10) % 2] ?? slimeSprite)
                            : coin
                              ? coinSprite
                              : slimeSprite
                    const bob = coin ? Math.round(Math.sin(timeS * 3 + mover.x) * 1.5) + 6 : 0
                    const left = Math.round(mover.x * TILE_PX - sprite.widthPx / 2) - shift
                    const top = Math.round(PICTURE_PX.height - mover.y * TILE_PX - sprite.heightPx) - bob
                    copySprite(picture, sprite, left, top, tally)
                }
            }
        },
    }
    return game
}
