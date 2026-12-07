import assert from 'node:assert/strict'
import { test } from 'node:test'

import { lessonProblems } from '@cutaway/core'

import { AIR, BlockWorld, CHUNK, WORLD, createBlocks } from './blocks.ts'
import { BOX_STRIDE, FATE_DRAWN, FATE_HIDDEN, FATE_OFF_SCREEN, FATE_TOO_FAR, PICTURE_PX } from './game.ts'
import type { Game } from './game.ts'
import { MAP_TILES, createIsometric } from './isometric.ts'
import { GAMES } from './layout.ts'
import { createHallLesson, gameLesson } from './lesson.ts'
import { TILE_PX, createPlatformer } from './platformer.ts'
import { createShooter } from './shooter.ts'
import { createSideOn } from './side-on.ts'
import { createPicture, createTally } from './technique.ts'

const STEP_S = 1 / 60

function play(game: Game, seconds: number): void {
    for (let s = 0; s < seconds / STEP_S; s++) {
        game.step(STEP_S)
    }
}

/** The draw list as an array, for asserting on. */
function listOf(game: Game): number[] {
    return [...game.list.subarray(0, game.listLength)]
}

test('every game: the report adds up, and only drawn things are on the draw list', () => {
    for (const make of [createPlatformer, createIsometric, createSideOn, createBlocks, createShooter]) {
        const game = make(3)
        play(game, 2)
        game.plan()
        const { report } = game
        assert.equal(report.drawn + report.offScreen + report.hidden + report.tooFar, game.thingCount, game.id)
        assert.ok(report.drawn > 0 && report.offScreen > 0, `${game.id} both draws and skips`)
        for (const thing of listOf(game)) {
            assert.ok(
                thing < 0 || game.fate[thing] === FATE_DRAWN,
                `${game.id}: thing ${thing} is listed but not drawn`,
            )
        }
        const picture = createPicture(PICTURE_PX.width, PICTURE_PX.height)
        const tally = createTally()
        game.draw(picture, game.listLength, tally)
        assert.ok(tally.colored >= PICTURE_PX.width * PICTURE_PX.height * 0.5, `${game.id} covers its picture`)
    }
})

test('the platformer: backdrop, hills, tiles, sprites, and nothing outside the window', () => {
    const game = createPlatformer(3)
    play(game, 3)
    game.plan()
    const list = listOf(game)
    // Backdrop then hills, then every tile, then every sprite: the order is the only thing that decides what covers.
    assert.deepEqual(list.slice(0, 2), [0, 1])
    // Tiles are numbered column by column and sprites after them, so that order is ascending numbers.
    const rest = list.slice(2)
    assert.deepEqual(
        rest,
        rest.toSorted((a, b) => a - b),
    )
    // Every drawn tile is within one column of the sixteen on screen.
    const drawnColumns = new Set<number>()
    for (let box = 0; box < game.boxes.count; box++) {
        const thing = game.boxes.owner[box] ?? 0
        const z = game.boxes.data[box * BOX_STRIDE + 2] ?? 0
        if (z === 0 && game.fate[thing] === FATE_DRAWN) {
            drawnColumns.add(Math.floor(game.boxes.data[box * BOX_STRIDE] ?? 0))
        }
    }
    assert.ok(drawnColumns.size <= PICTURE_PX.width / TILE_PX + 1, `${drawnColumns.size} columns drawn`)
    assert.equal(game.report.drawCalls, 4)
    // The sheet of art crosses once, on the first frame only.
    assert.ok(game.report.uploadBytes > 0)
    game.plan()
    assert.equal(game.report.uploadBytes, 0)
})

test('isometric: ground before standing things, each farthest first by column plus row', () => {
    const game = createIsometric(3)
    play(game, 5)
    game.plan()
    const sums: number[] = []
    let ground = true
    for (const thing of listOf(game)) {
        const box = thing * BOX_STRIDE
        const col = Math.floor(game.boxes.data[box] ?? 0)
        const row = Math.floor(game.boxes.data[box + 2] ?? 0)
        if (thing >= MAP_TILES * MAP_TILES && ground) {
            ground = false
            sums.length = 0
        }
        sums.push(col + row)
    }
    // Standing things, the walker among them, never go back to a smaller sum (the walker may sit between two).
    for (let i = 1; i < sums.length; i++) {
        assert.ok((sums[i] ?? 0) >= (sums[i - 1] ?? 0) - 1, `standing things out of order at ${i}`)
    }
    assert.equal(game.report.drawCalls, 1)
})

test('side-on: nothing is sorted, and the depth buffer makes the order not matter', () => {
    const game = createSideOn(3)
    play(game, 4)
    game.plan()
    const list = listOf(game)
    assert.deepEqual(
        list,
        list.toSorted((a, b) => a - b),
    )
    const forwards = createPicture(PICTURE_PX.width, PICTURE_PX.height)
    game.draw(forwards, game.listLength, createTally())
    game.list.subarray(0, game.listLength).reverse()
    const backwards = createPicture(PICTURE_PX.width, PICTURE_PX.height)
    game.draw(backwards, game.listLength, createTally())
    let differ = 0
    for (let i = 0; i < forwards.color.length; i++) {
        if (Math.abs((forwards.color[i] ?? 0) - (backwards.color[i] ?? 0)) > 1e-4) {
            differ += 1
        }
    }
    // Edges shared by two boxes may go either way; everything else is the same picture.
    assert.ok(differ < forwards.color.length * 0.01, `${differ} channels differ`)
})

test('blocks: only faces that touch air are made', () => {
    const world = new BlockWorld(3)
    world.blocks.fill(AIR)
    world.set(2, 2, 2, 1)
    assert.equal(world.mesh(0), 6)
    world.set(3, 2, 2, 1)
    // Two blocks side by side: the two faces between them are buried.
    assert.equal(world.mesh(0), 10)
    // A solid 2 x 2 x 2 cube: 8 blocks, 48 faces, 24 of them outside.
    for (let k = 0; k < 8; k++) {
        world.set(2 + (k & 1), 2 + ((k >> 1) & 1), 2 + ((k >> 2) & 1), 1)
    }
    assert.equal(world.mesh(0), 24)
})

test('blocks: a change remakes its own chunk, and a neighbor only from the edge', () => {
    const world = new BlockWorld(3)
    const out = new Int32Array(5)
    assert.equal(world.touchedBy(CHUNK + 3, CHUNK + 3, out), 1)
    assert.equal(world.touchedBy(CHUNK, CHUNK + 3, out), 2)
    assert.equal(world.touchedBy(CHUNK, CHUNK, out), 3)
    assert.equal(world.touchedBy(0, 0, out), 1)
    assert.ok(WORLD.across % CHUNK === 0)

    const game = createBlocks(3)
    game.plan()
    // The first frame sends every chunk; afterwards, only the ones a dig or a fill touched.
    assert.equal(game.report.uploads, game.thingCount)
    let resent = 0
    let frames = 0
    for (let s = 0; s < 600; s++) {
        game.step(STEP_S)
        if (s % 6 === 0) {
            game.plan()
            frames += 1
            resent += game.report.uploads
        }
    }
    assert.ok(resent > 0 && resent < frames, `${resent} chunks resent over ${frames} frames`)
})

test('shooter: every reason to skip something happens, and the frame is drawn in passes', () => {
    const game = createShooter(3)
    const seen = new Set<number>()
    for (let frame = 0; frame < 40; frame++) {
        play(game, 0.5)
        game.plan()
        for (let thing = 0; thing < game.thingCount; thing++) {
            seen.add(game.fate[thing] ?? FATE_DRAWN)
        }
    }
    assert.equal(seen.size, 4)
    for (const fate of [FATE_DRAWN, FATE_OFF_SCREEN, FATE_HIDDEN, FATE_TOO_FAR]) {
        assert.ok(seen.has(fate), `fate ${fate} never happened`)
    }
    const list = listOf(game)
    // Depth pass, color pass: the same things twice. Then the sky, then the pass over the whole picture.
    assert.deepEqual(list.slice(-2), [-2, -1])
    const passes = list.slice(0, -2)
    assert.equal(passes.length, game.report.drawn * 2)
    const depth = passes.slice(0, game.report.drawn)
    const color = passes.slice(game.report.drawn)
    assert.deepEqual(
        depth.toSorted((a, b) => a - b),
        color.toSorted((a, b) => a - b),
    )
})

test('captions fit the lesson rules', () => {
    assert.deepEqual(lessonProblems(createHallLesson({ inBay: () => false })), [])
    for (const info of GAMES) {
        const steps = gameLesson(info.id, () => false)
        assert.equal(steps.length, 5, info.id)
        assert.deepEqual(lessonProblems(steps), [], info.id)
    }
})
