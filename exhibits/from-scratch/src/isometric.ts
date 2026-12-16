/**
 * Bay two: an isometric game. The world is the same kind of grid as a platformer's, seen corner-on, so each square
 * tile is drawn as a diamond and the picture looks 3D without anything being 3D. There is still no depth: the
 * engine has to work out what covers what. Here that is one sum, column plus row, which grows towards the viewer.
 * Everything is drawn farthest first, by that sum, which is why every isometric game is built on a grid.
 */
import { hashCell, hashToFloat } from '@cutaway/core'

import { Boxes, FATE_DRAWN, FATE_OFF_SCREEN, PICTURE_PX, createReport, resetReport, tallyFate } from './game.ts'
import type { Game } from './game.ts'
import { QUAD_BYTES, rgb, sheetBytes, spriteFromFunction, spriteFromText } from './sprites.ts'
import type { Rgb } from './sprites.ts'
import { copySprite } from './technique.ts'
import type { Sprite } from './technique.ts'

export const MAP_TILES = 24
/** A tile's diamond is 16 pixels across and 8 down, with a 4-pixel side below it. */
const HALF_W_PX = 8
const HALF_H_PX = 4
const SIDE_PX = 4

const GRASS = 0
const MEADOW = 1
const SAND = 2
const WATER = 3
const PATH = 4
const TREE = 1
const HOUSE = 2

const WALK_TILES_PER_S = 1.6
const SEA = rgb(0x1d3f73)

/** Where a point of the map lands on the picture, before the camera's shift: for a tile, its diamond's top corner. */
function screenX(col: number, row: number): number {
    return (col - row) * HALF_W_PX
}

function screenY(col: number, row: number): number {
    return (col + row) * HALF_H_PX
}

/** A tile's slab: the diamond on top, and its two sides in shade. */
function slab(top: Rgb, seed: number, flat: boolean): Sprite {
    return spriteFromFunction(HALF_W_PX * 2, HALF_H_PX * 2 + SIDE_PX, (x, y) => {
        const dx = Math.abs(x + 0.5 - HALF_W_PX) / HALF_W_PX
        const onTop = dx + Math.abs(y + 0.5 - HALF_H_PX) / HALF_H_PX <= 1
        if (onTop) {
            const speck = 0.85 + 0.3 * hashToFloat(hashCell(seed, x, y))
            return [top[0] * speck, top[1] * speck, top[2] * speck]
        }
        if (flat) {
            return
        }
        const below = dx + Math.abs(y + 0.5 - SIDE_PX - HALF_H_PX) / HALF_H_PX <= 1
        if (!below || y < HALF_H_PX) {
            return
        }
        const shade = x < HALF_W_PX ? 0.55 : 0.35
        return [top[0] * shade, top[1] * shade, top[2] * shade]
    })
}

const KEY: Readonly<Record<string, Rgb>> = {
    L: rgb(0x4f9b3c),
    l: rgb(0x2f6a2a),
    t: rgb(0x6b4224),
    W: rgb(0xe8d7b0),
    w: rgb(0xb7a37c),
    R: rgb(0xc2452f),
    r: rgb(0x8c2f22),
    d: rgb(0x3a2a1c),
    S: rgb(0xf2c69b),
    U: rgb(0x3a6fd8),
    k: rgb(0x1a1410),
}
const TREE_ART = [
    '     LLLL     ',
    '   LLLLLLLL   ',
    '  LLLLlLLLLL  ',
    ' LLlLLLLLlLLL ',
    ' LLLLLLLLLLLl ',
    'LLLLLlLLLLLLLl',
    'LLlLLLLLLlLLll',
    ' LLLLLLLLLLll ',
    ' lLLLlLLLLlll ',
    '  llLLLLllll  ',
    '   lllllll    ',
    '      tt      ',
    '      tt      ',
    '      tt      ',
    '     tttt     ',
]
const HOUSE_ART = [
    '       rR       ',
    '     rrRRRR     ',
    '   rrrrRRRRRR   ',
    ' rrrrrrRRRRRRRR ',
    'rrrrrrrRRRRRRRRR',
    ' wwwwwwWWWWWWWW ',
    ' wwwwwwWWdWWWWW ',
    ' wwwwwwWWdWWWWW ',
    ' wkkwwwWWWWkkWW ',
    ' wkkwwwWWWWkkWW ',
    ' wwwwwwWWWWWWWW ',
    '  wwwwwWWWWWWW  ',
    '    wwwWWWWW    ',
]
const WALKER_ART = [' kk ', ' SS ', 'UUUU', 'SUUS', ' UU ', ' kk ', ' kk ']

export function createIsometric(seed: number): Game {
    // ----- The map: ground kinds and, on some tiles, something standing -----
    const ground = new Uint8Array(MAP_TILES * MAP_TILES)
    const standing = new Uint8Array(MAP_TILES * MAP_TILES)
    const loop = { from: 5, to: MAP_TILES - 6 }
    for (let row = 0; row < MAP_TILES; row++) {
        for (let col = 0; col < MAP_TILES; col++) {
            const at = row * MAP_TILES + col
            const wet = Math.hypot(col - 16.5, row - 7) < 3.2 || Math.hypot(col - 6, row - 17) < 2.4
            const onLoop =
                (row === loop.from || row === loop.to) && col >= loop.from && col <= loop.to
                    ? true
                    : (col === loop.from || col === loop.to) && row >= loop.from && row <= loop.to
            const roll = hashToFloat(hashCell(seed, col, row))
            ground[at] = onLoop ? PATH : wet ? WATER : roll < 0.3 ? MEADOW : GRASS
            if (!onLoop && !wet) {
                const shore = Math.hypot(col - 16.5, row - 7) < 4.2 || Math.hypot(col - 6, row - 17) < 3.4
                if (shore) {
                    ground[at] = SAND
                } else if (roll > 0.84) {
                    standing[at] = TREE
                } else if (roll > 0.8 && col % 2 === 0) {
                    standing[at] = HOUSE
                }
            }
        }
    }

    // ----- The sheet of art -----
    const groundSprites = [
        slab(rgb(0x5aa83f), seed, false),
        slab(rgb(0x7fc24a), seed + 1, false),
        slab(rgb(0xe2c88a), seed + 2, false),
        slab(rgb(0x3f7fd0), seed + 3, true),
        slab(rgb(0xb79a6a), seed + 4, false),
    ]
    const treeSprite = spriteFromText(TREE_ART, KEY)
    const houseSprite = spriteFromText(HOUSE_ART, KEY)
    const walkerSprite = spriteFromText(WALKER_ART, KEY)
    const sheet = sheetBytes([...groundSprites, treeSprite, houseSprite, walkerSprite])

    // ----- Things: every tile, then everything standing, then the walker -----
    const boxes = new Boxes(MAP_TILES * MAP_TILES * 2 + 4)
    const paints: readonly Rgb[] = [rgb(0x5aa83f), rgb(0x7fc24a), rgb(0xe2c88a), rgb(0x3f7fd0), rgb(0xb79a6a)]
    for (let at = 0; at < MAP_TILES * MAP_TILES; at++) {
        const col = at % MAP_TILES
        const row = Math.floor(at / MAP_TILES)
        const kind = ground[at] ?? GRASS
        const tall = kind === WATER ? 0.06 : 0.14
        boxes.add(at, col + 0.5, tall, row + 0.5, 0.5, tall, 0.5, paints[kind] ?? paints[0] ?? [0, 0, 0])
    }
    let things = MAP_TILES * MAP_TILES
    // Standing things, already in the order they are drawn: by column plus row.
    const standingTile: number[] = []
    for (let sum = 0; sum < MAP_TILES * 2 - 1; sum++) {
        for (let col = Math.max(0, sum - MAP_TILES + 1); col <= Math.min(sum, MAP_TILES - 1); col++) {
            const at = (sum - col) * MAP_TILES + col
            const kind = standing[at] ?? 0
            if (kind === 0) {
                continue
            }
            const row = sum - col
            if (kind === TREE) {
                boxes.add(things, col + 0.5, 0.75, row + 0.5, 0.35, 0.6, 0.35, KEY['L'] ?? [0, 0, 0])
            } else {
                boxes.add(things, col + 0.5, 0.55, row + 0.5, 0.45, 0.4, 0.45, KEY['W'] ?? [0, 0, 0])
            }
            standingTile.push(at)
            things += 1
        }
    }
    const firstStanding = MAP_TILES * MAP_TILES
    const walkerThing = things
    const walkerBox = boxes.add(walkerThing, 0, 0.45, 0, 0.18, 0.3, 0.18, KEY['U'] ?? [0, 0, 0])
    things += 1

    const fate = new Uint8Array(things)
    const list = new Int32Array(things)
    const report = createReport()
    // The walker goes round the path, a square loop.
    const side = loop.to - loop.from
    let along = 0
    let walkerX = 0
    let walkerZ = 0
    let cameraX = 0
    let cameraY = 0
    let sentSheet = false

    const place = (): void => {
        const lap = along % (side * 4)
        const leg = Math.floor(lap / side)
        const t = lap - leg * side
        const a = loop.from + 0.5
        const b = loop.to + 0.5
        walkerX = leg === 0 ? a + t : leg === 1 ? b : leg === 2 ? b - t : a
        walkerZ = leg === 0 ? a : leg === 1 ? a + t : leg === 2 ? b : b - t
        boxes.moveTo(walkerBox, walkerX, 0.45, walkerZ)
    }
    place()

    const game: Game = {
        id: 'isometric',
        boxes,
        thingCount: things,
        fate,
        uploaded: new Uint8Array(things),
        list,
        listLength: 0,
        report,
        fit: { scale: 3 / MAP_TILES, x: MAP_TILES / 2, y: 0, z: MAP_TILES / 2 },
        view: new Float32Array(8 * 6),
        viewLength: 0,

        step(dtS) {
            along += WALK_TILES_PER_S * dtS
            place()
        },

        plan() {
            resetReport(report, things)
            // The camera keeps the walker in the middle of the picture.
            cameraX = Math.round(screenX(walkerX, walkerZ) - PICTURE_PX.width / 2)
            cameraY = Math.round(screenY(walkerX, walkerZ) - PICTURE_PX.height / 2)
            fate.fill(FATE_OFF_SCREEN)
            let length = 0
            // Ground first, farthest first: walk the diagonals where column plus row is the same.
            for (let sum = 0; sum < MAP_TILES * 2 - 1; sum++) {
                for (let col = Math.max(0, sum - MAP_TILES + 1); col <= Math.min(sum, MAP_TILES - 1); col++) {
                    const row = sum - col
                    const left = screenX(col, row) - HALF_W_PX - cameraX
                    const top = screenY(col, row) - cameraY
                    // On screen if its rectangle and the picture's overlap.
                    const inside =
                        left < PICTURE_PX.width && left + HALF_W_PX * 2 > 0 && top < PICTURE_PX.height && top + 12 > 0
                    if (inside) {
                        const thing = row * MAP_TILES + col
                        fate[thing] = FATE_DRAWN
                        list[length++] = thing
                    }
                }
            }
            // Then everything standing, by the same sum, with the walker slotted in where its own sum falls.
            const walkerSum = walkerX + walkerZ - 1
            let walkerPlaced = false
            for (const [i, at] of standingTile.entries()) {
                const col = at % MAP_TILES
                const row = Math.floor(at / MAP_TILES)
                if (!walkerPlaced && col + row > walkerSum) {
                    walkerPlaced = true
                    fate[walkerThing] = FATE_DRAWN
                    list[length++] = walkerThing
                }
                const left = screenX(col, row) - HALF_W_PX - cameraX
                const top = screenY(col, row) - cameraY - 14
                if (left < PICTURE_PX.width && left + 16 > 0 && top < PICTURE_PX.height && top + 22 > 0) {
                    fate[firstStanding + i] = FATE_DRAWN
                    list[length++] = firstStanding + i
                }
            }
            if (!walkerPlaced) {
                fate[walkerThing] = FATE_DRAWN
                list[length++] = walkerThing
            }
            game.listLength = length
            for (let thing = 0; thing < things; thing++) {
                tallyFate(report, fate[thing] ?? FATE_OFF_SCREEN)
            }
            // All of it is one request: the order is inside the list of rectangles.
            report.drawCalls = 1
            report.bytes = length * QUAD_BYTES
            if (!sentSheet) {
                sentSheet = true
                report.uploads = 1
                report.uploadBytes = sheet
                report.bytes += sheet
            }
            // The picture's four corners, traced back onto the ground: a window turned 45 degrees.
            let at = 0
            for (let corner = 0; corner < 4; corner++) {
                for (let end = 0; end < 2; end++) {
                    const which = (corner + end) % 4
                    const px = (which === 1 || which === 2 ? PICTURE_PX.width : 0) + cameraX
                    const py = (which >= 2 ? PICTURE_PX.height : 0) + cameraY
                    const across = px / HALF_W_PX
                    const down = py / HALF_H_PX
                    game.view[at++] = (across + down) / 2
                    game.view[at++] = 0.3
                    game.view[at++] = (down - across) / 2
                }
            }
            game.viewLength = at
        },

        draw(picture, upTo, tally) {
            // Past the map's edge is open sea.
            for (let i = 0; i < picture.depth.length; i++) {
                picture.color[i * 3] = SEA[0]
                picture.color[i * 3 + 1] = SEA[1]
                picture.color[i * 3 + 2] = SEA[2]
            }
            for (let entry = 0; entry < Math.min(upTo, game.listLength); entry++) {
                const thing = list[entry] ?? 0
                if (thing < firstStanding) {
                    const col = thing % MAP_TILES
                    const row = Math.floor(thing / MAP_TILES)
                    const kind = ground[thing] ?? GRASS
                    const sprite = groundSprites[kind]
                    if (sprite !== undefined) {
                        const left = screenX(col, row) - HALF_W_PX - cameraX
                        copySprite(picture, sprite, left, screenY(col, row) - cameraY, tally)
                    }
                } else if (thing === walkerThing) {
                    const left = Math.round(screenX(walkerX, walkerZ) - cameraX - walkerSprite.widthPx / 2)
                    const top = Math.round(screenY(walkerX, walkerZ) - cameraY - walkerSprite.heightPx)
                    copySprite(picture, walkerSprite, left, top, tally)
                } else {
                    const at = standingTile[thing - firstStanding] ?? 0
                    const col = at % MAP_TILES
                    const row = Math.floor(at / MAP_TILES)
                    const sprite = standing[at] === TREE ? treeSprite : houseSprite
                    // Its foot stands on the middle of its tile's diamond.
                    const footX = screenX(col + 0.5, row + 0.5) - cameraX
                    const footY = screenY(col + 0.5, row + 0.5) - cameraY + 2
                    copySprite(picture, sprite, footX - sprite.widthPx / 2, footY - sprite.heightPx, tally)
                }
            }
        },
    }
    return game
}
