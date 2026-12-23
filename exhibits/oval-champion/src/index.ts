import { PALETTE } from '@cutaway/core'
import { BrainView, DriverCars, InkLayer, LandCamera, RoadPencil } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'
import { LAND_H_M, LAND_W_M, decodeCorners, encodeCorners, layTrack, sense, think } from '@cutaway/sim'
import type { Car, Track } from '@cutaway/sim'

import { layOutBoard } from './board.ts'
import type { Tile } from './board.ts'
import { createLesson } from './lesson.ts'
import { Replay } from './replay.ts'
import {
    CAR_STEPS,
    DRIVERS,
    EXAM_ROADS,
    MOST_ROADS,
    MOST_STEPS,
    OVAL_CORNERS,
    PRACTICE_ROADS,
    School,
    roadsFrom,
} from './school.ts'
import type { Verdict } from './school.ts'
import { countBends, finished } from './technique.ts'
import { RoadWall } from './wall.ts'

/** The wall's fields: the visitor's own practice road (an oval until they draw one), the four, then the exam's. */
const OWN = 0
const FOUR = 1
const EXAM = FOUR + MOST_ROADS
const NOTE_HEX = 0xffe14d
/** A car on a small road is drawn this much larger than life, or nobody would find it. */
const EXAM_CAR = 3.4
const CROWD_CAR = 1.7
/** A failed road lights up again once a new champion has come this far round it: a wreck at the start is no news. */
const UNDER_WAY = 0.15

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud, params } = ctx

    // ----- Controls: the switch that is the lesson, the pencil, and what to play with -----
    const many = panel.toggle({ id: 'many', label: 'Many roads', value: false, primary: true, breakIt: true })
    const pencil = panel.toggle({ id: 'draw', label: 'Draw a road', value: false, primary: true })
    panel.section('Learning')
    const fast = panel.slider({
        id: 'fast',
        label: 'Time runs, at most',
        min: 1,
        max: 32,
        step: 1,
        value: MOST_STEPS,
        unit: '×',
    })
    // The practice road in the link, and which exam road the camera is over: 1 to 12, or 0 for all of them.
    params.register({ kind: 'text', id: 'road', value: '', maxLength: 120 })
    params.register({ kind: 'number', id: 'look', value: 0, min: 0, max: EXAM_ROADS.length, step: 1 })
    // Generations bred, and updates into that one, before the first frame: what a capture opens on.
    params.register({ kind: 'number', id: 'gen', value: 0, min: 0, max: 20, step: 1 })
    params.register({ kind: 'number', id: 'at', value: 0, min: 0, max: 600, step: 1 })

    // ----- The school: a crowd that practices, a champion that sits the exam -----
    let own: Track = layTrack(decodeCorners(params.text('road')) ?? OVAL_CORNERS)
    const four = roadsFrom(PRACTICE_ROADS)
    const exam = roadsFrom(EXAM_ROADS)
    const practiceRoads = (): readonly Track[] => (many.value ? four : [own])
    const school = new School(ctx.seed, practiceRoads(), exam)
    while (school.generation < params.number('gen')) {
        school.advance(CAR_STEPS, MOST_STEPS)
    }
    const replay = new Replay()
    let looked = false
    /** The road the camera is over, driven at the speed of life while the school goes on. */
    const watch = (): void => {
        const looking = params.number('look') - 1
        const track = exam[looking]
        if (track === undefined) {
            replay.stop()
        } else {
            replay.step(looking, track, school.weights)
            looked ||= replay.over
        }
    }
    for (let i = 0; i < params.number('at'); i++) {
        school.advance(CAR_STEPS, MOST_STEPS)
        watch()
    }

    // ----- World -----
    const wall = new RoadWall(gfx.stage, EXAM + EXAM_ROADS.length)
    for (const [i, track] of [own, ...four, ...exam].entries()) {
        wall.setRoad(i, i === OWN && pencil.value ? null : track)
    }
    const crowd = new DriverCars(gfx.stage, DRIVERS * MOST_ROADS)
    crowd.object.name = 'oval-champion-crowd'
    const champions = new DriverCars(gfx.stage, EXAM_ROADS.length)
    champions.object.name = 'oval-champion-champions'
    const view = new BrainView('oval-champion')
    const marks = new InkLayer('oval-champion-verdicts', EXAM_ROADS.length * 4 + 2, 'ground', 0.3)
    const camera = new LandCamera(gfx.cameras.cull, true)
    const road = new RoadPencil('oval-champion', camera)
    gfx.scene.add(wall.object, crowd.object, champions.object, marks.object)
    gfx.scene.add(view.rays.object, view.panel.object, road.ink.object)
    let board = layOutBoard(1, EXAM_ROADS.length, false)

    let bends = { left: 0, right: 0 }
    const lookAtPractice = (): void => {
        bends = { left: 0, right: 0 }
        for (const track of school.practiceRoads) {
            const { left, right } = countBends(track)
            bends.left += left
            bends.right += right
        }
    }
    lookAtPractice()
    /** A crowd that knows nothing: one that has practiced on many roads cannot show what one road leaves out. */
    const strangers = (): void => {
        school.practiceOn(practiceRoads())
        school.startOver()
        lookAtPractice()
    }
    many.onChange((on) => {
        // What changes is the whole wall.
        params.set('look', 0)
        if (on) {
            // The same drivers, champion of the oval and all.
            school.practiceOn(four)
            lookAtPractice()
        } else {
            strangers()
        }
    })
    pencil.onChange((out) => {
        wall.setRoad(OWN, out ? null : own)
        params.set('look', 0)
    })
    panel.button('Start over with strangers', strangers)
    const practiceOnDrawn = (drawn: Track): void => {
        own = drawn
        params.set('road', encodeCorners(drawn.corners))
        pencil.value = false
        if (many.value) {
            // Its own handler starts over.
            many.value = false
        } else {
            strangers()
        }
    }

    // ----- HUD -----
    const headline = hud.headline('new roads passed')
    const practiceHud = hud.counter('practice', 'practice, % driven')
    const generationHud = hud.counter('generation', 'generation')
    const leftHud = hud.counter('left', 'practice left bends')
    const rightHud = hud.counter('right', 'practice right bends')

    ctx.lesson.setSteps(
        createLesson({
            practiceScore: () => school.practiceScore,
            looked: () => looked,
            many: () => many.value,
            passed: () => school.passed,
        }),
    )

    // ----- The camera: over everything, or over one exam road that was tapped -----
    let close = 0
    /** Where it was last close to: it is still there while it pulls back. */
    let near: Tile = board.alone
    const tap = (): void => {
        const { intents } = ctx
        if (intents.tapCount === 0 || pencil.value || ctx.mode !== 'exhibit') {
            return
        }
        const at = camera.landAt(intents.tapX, intents.tapY)
        const { x, z } = at
        const hit = board.exam.findIndex(
            (tile) =>
                Math.abs(x - tile.x) < (tile.scale * LAND_W_M) / 2 &&
                Math.abs(z - tile.z) < (tile.scale * LAND_H_M) / 2,
        )
        params.set('look', params.number('look') === 0 ? hit + 1 : 0)
    }
    /** Meters across the shorter side of the free space that just fit all of a tile. */
    const spanOf = (tile: Tile): number => {
        const { width, height } = camera.room
        const perPx = Math.max((LAND_W_M * tile.scale) / width, (LAND_H_M * tile.scale) / height)
        return perPx * Math.min(width, height) * 1.04
    }

    const practiceTile = (r: number): Tile => (many.value ? board.quarters[r] : undefined) ?? board.alone
    const place = (cars: DriverCars, i: number, car: Car, tile: Tile, driver: number): void => {
        cars.set(
            i,
            tile.x + car.x * tile.scale,
            tile.z + car.z * tile.scale,
            car.heading,
            school.families[driver] ?? 0,
            car.crashed,
        )
    }

    /** The road the replay is on, or -1. While time stands still it may not have caught up with the camera yet. */
    const replayed = (): number => (replay.road === params.number('look') - 1 ? replay.road : -1)

    /** What the wall says of a road: the last verdict, but no cross on one that a new champion is well under way on. */
    const verdictOn = (i: number): Verdict | undefined => {
        const car = school.examCars[i]
        const track = exam[i]
        const verdict = school.verdicts[i]
        const isUnderWay =
            car !== undefined && track !== undefined && !car.crashed && car.gainedM > track.lengthM * UNDER_WAY
        return verdict === 'failed' && isUnderWay && i !== replayed() ? 'none' : verdict
    }

    const drawWall = (): void => {
        wall.begin()
        if (pencil.value) {
            // The land to draw on, whatever they practice on meanwhile.
            wall.show(board.alone, OWN, 0)
        } else {
            for (let r = 0; r < school.practiceRoads.length; r++) {
                wall.show(practiceTile(r), many.value ? FOUR + r : OWN, 0)
            }
        }
        marks.begin()
        for (let i = 0; i < board.exam.length; i++) {
            const tile = board.exam[i] ?? board.alone
            const verdict = verdictOn(i)
            // The one you are looking at is lit, however it went.
            wall.show(tile, EXAM + i, verdict === 'failed' ? 1 - (tile === near ? close : 0) : 0)
            const s = tile.scale * (1 - 0.6 * close)
            // Bottom right of its road, clear of the car, and large enough for a phone at arm's length.
            const x = tile.x + tile.scale * (LAND_W_M / 2 - 17 + 6 * close)
            const z = tile.z + tile.scale * (LAND_H_M / 2 - 16 + 6 * close)
            if (verdict === 'passed') {
                const hex = PALETTE.nodeAccepted.hex
                marks.dot(x, z, 15 * s, PALETTE.stage.hex)
                marks.line(x - 7 * s, z, x - 2 * s, z + 6 * s, 4.5 * s, hex)
                marks.line(x - 2 * s, z + 6 * s, x + 8 * s, z - 6 * s, 4.5 * s, hex)
            } else if (verdict === 'failed') {
                const hex = PALETTE.nodeRejected.hex
                marks.dot(x, z, 15 * s, PALETTE.stage.hex)
                marks.line(x - 6 * s, z - 6 * s, x + 6 * s, z + 6 * s, 4.5 * s, hex)
                marks.line(x - 6 * s, z + 6 * s, x + 6 * s, z - 6 * s, 4.5 * s, hex)
            }
        }
        // Up close, where it left the road.
        const spot = replay.car
        if (replayed() >= 0 && replay.over && spot.crashed && close > 0.5) {
            const x = near.x + spot.x * near.scale
            const z = near.z + spot.z * near.scale
            const arm = 3 * near.scale
            marks.line(x - arm, z - arm, x + arm, z + arm, 1.6 * near.scale, PALETTE.nodeRejected.hex)
            marks.line(x - arm, z + arm, x + arm, z - arm, 1.6 * near.scale, PALETTE.nodeRejected.hex)
        }
        marks.end()
        wall.end()
    }

    const placeCars = (): void => {
        const roads = school.practiceRoads.length
        for (let i = 0; i < school.practiceCount; i++) {
            const car = school.practiceCars[i]
            if (car !== undefined) {
                place(crowd, i, car, practiceTile(i % roads), Math.floor(i / roads))
            }
        }
        crowd.commit()
        crowd.count = pencil.value ? 0 : school.practiceCount
        const practiceSize = practiceTile(0).scale * (many.value ? CROWD_CAR : 1.1)
        crowd.uniforms.size.value = practiceSize
        crowd.uniforms.watchedSize.value = practiceSize * 1.6
        for (let i = 0; i < board.exam.length; i++) {
            const tile = board.exam[i] ?? board.alone
            const car = i === replayed() ? replay.car : school.examCars[i]
            if (car !== undefined) {
                place(champions, i, car, tile, 0)
            }
        }
        champions.commit()
        champions.count = pencil.value ? 0 : EXAM_ROADS.length
        const examSize = (board.exam[0]?.scale ?? 1) * (EXAM_CAR + (1.9 - EXAM_CAR) * close)
        champions.uniforms.size.value = examSize
        champions.uniforms.watchedSize.value = examSize
    }

    /** The first exam road a champion is still driving on, or -1. */
    const stillOut = (): number => {
        for (let i = 0; i < exam.length; i++) {
            const car = school.examCars[i]
            const track = exam[i]
            if (car !== undefined && track !== undefined && !car.crashed && !finished(track, car)) {
                return i
            }
        }
        return -1
    }

    /** The champion, on one road or another: the one you look at, else practicing, else wherever it still drives. */
    const seen = { x: 0, z: 0, heading: 0 }
    const drawThinking = (looking: number): void => {
        let car = school.practiceCars[0]
        let track = school.practiceRoads[0]
        let tile = practiceTile(0)
        let size = tile.scale
        let { weights, thought } = school
        const busy = car !== undefined && track !== undefined && !car.crashed && !finished(track, car)
        if (looking >= 0 || !busy) {
            const i = looking >= 0 ? looking : stillOut()
            if (i >= 0) {
                car = school.examCars[i]
                track = exam[i]
                tile = board.exam[i] ?? tile
                size = tile.scale * (EXAM_CAR * 0.7 * (1 - close) + close)
            }
            if (i >= 0 && i === replayed()) {
                ;({ car, weights, thought } = replay)
            }
        }
        if (car === undefined || track === undefined) {
            return
        }
        sense(track, car, thought.senses)
        think(weights, 0, thought)
        if (car.crashed || finished(track, car) || pencil.value) {
            view.hideRays()
        } else {
            seen.x = tile.x + car.x * tile.scale
            seen.z = tile.z + car.z * tile.scale
            seen.heading = car.heading
            view.drawRays(seen, thought, 0.55 * size, 4.6 * size, tile.scale)
        }
        if (ctx.mode === 'hero') {
            view.hidePanel()
        } else {
            view.drawPanel(weights, thought, camera, gfx.cameras.cull, gfx.debug)
        }
    }
    let updates = 0
    /** A shot holds still until it is taken, and half a second later drives on: the device pass measures it moving. */
    const holdAfter = ctx.mode === 'shot' ? 4 : Infinity
    let settledAt = Infinity

    return {
        update() {
            if ((updates < holdAfter || updates > settledAt + 30) && !pencil.value) {
                // Faster than it opens, it also asks for more work: that is for a computer, not for a phone.
                school.advance(CAR_STEPS * Math.max(1, fast.value / MOST_STEPS), fast.value)
                watch()
            }
            updates += 1
        },

        frame(dtS) {
            if (camera.resize(gfx.heightPx * gfx.aspect, gfx.heightPx, ctx.mode === 'hero')) {
                const { width, height } = camera.room
                board = layOutBoard(width / height, EXAM_ROADS.length, camera.meterInRoom)
                camera.showBoard(board.centerX, board.centerZ, board.widthM, board.heightM)
            }
            tap()
            const looking = params.number('look') - 1
            const goal = looking >= 0 || pencil.value ? 1 : 0
            if (goal === 1) {
                near = pencil.value ? board.alone : (board.exam[looking] ?? near)
            }
            close = ctx.mode === 'shot' ? goal : close + (goal - close) * (1 - Math.exp(-dtS * 6))
            camera.show(near.x, near.z, close, spanOf(near))

            if (pencil.value) {
                const drawn = road.draw(ctx.intents, dtS)
                if (drawn !== null) {
                    practiceOnDrawn(drawn)
                }
            } else {
                road.putAway()
            }

            drawWall()
            placeCars()
            drawThinking(looking)

            if (pencil.value) {
                gfx.debug.label(road.hint, -20, 0, 0, NOTE_HEX)
            } else if (close < 0.3 && ctx.mode !== 'hero') {
                const [first] = board.exam
                gfx.debug.label('practice', -LAND_W_M / 2, 0, -LAND_H_M / 2, NOTE_HEX)
                if (first !== undefined) {
                    const x = first.x - (first.scale * LAND_W_M) / 2
                    gfx.debug.label('exam: roads it never saw', x, 0, first.z - (first.scale * LAND_H_M) / 2, NOTE_HEX)
                }
            }

            headline.set(school.passed, EXAM_ROADS.length)
            practiceHud.set(Math.round(school.practiceScore * 100))
            generationHud.set(school.generation)
            leftHud.set(bends.left)
            rightHud.set(bends.right)
        },

        shotReady() {
            if (settledAt === Infinity && updates >= holdAfter) {
                settledAt = updates
            }
            return ctx.mode !== 'shot' || settledAt !== Infinity
        },

        dispose() {
            gfx.scene.remove(wall.object, crowd.object, champions.object, marks.object)
            gfx.scene.remove(view.rays.object, view.panel.object, road.ink.object)
            wall.dispose()
            crowd.dispose()
            champions.dispose()
            marks.dispose()
            view.dispose()
            road.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('oval-champion'),
    shots: {
        // The hook: full marks for the oval, and twelve wrecks.
        hook: { query: 'gen=6&at=10', frames: 12 },
        // The reveal: the camera over one of them, and what the champion sees there.
        look: { query: 'gen=6&at=70&look=3', frames: 12 },
        // The cure: a crowd raised on four roads.
        many: { query: 'many=1&gen=8&at=120&step=3', frames: 12 },
        // The Lens: the distances the drivers steer by.
        lens: { query: 'gen=6&at=10&lens=full', frames: 12 },
    },
    clip: {
        query: 'lens=off&gen=5&fast=32',
        beats: [{ atS: 2, query: 'many=1', label: 'Practice on many roads' }],
        seconds: 6,
    },
    mount,
})
