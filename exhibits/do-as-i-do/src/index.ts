import { BrainView, DriverCars, DriverLand, InkLayer, LandCamera, RoadPencil } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'
import {
    OPENING_CORNERS,
    SCHOOLED_DRIVER,
    decodeCorners,
    encodeCorners,
    layTrack,
    sense,
    steadyHand,
    think,
} from '@cutaway/sim'

import { COPIES, Classroom, MOST_EXAMPLES } from './classroom.ts'
import { createLesson } from './lesson.ts'

/** Lessons a step: a few thousand in the time of a lap. */
const LESSONS_A_STEP = 4
/** The demonstrator, who drives until you do, is shown at this many times its speed. */
const DEMO_FAST = 3
/** Below this much push the stick is at rest, and time waits for you. */
const PUSHED = 0.15
const LINE_HEX = 0xffe14d
const SLIP_HEX = 0x7cf29c
/** The copies' coat, and yours: families of the crowd's palette (`DriverCars`). */
const COPY_FAMILY = 3
const YOUR_FAMILY = 1
const GUEST_FAMILY = 0

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud, params } = ctx

    // ----- Controls: the break-it switch, who drives, the pencil -----
    const slips = panel.toggle({ id: 'slips', label: 'Show it slips', value: false, primary: true, breakIt: true })
    const wheel = panel.choice({
        id: 'wheel',
        label: 'At the wheel',
        value: 'you',
        primary: true,
        options: [
            { value: 'you', label: 'you' },
            { value: 'copies', label: 'copies' },
        ],
    })
    const pencil = panel.toggle({ id: 'draw', label: 'Draw a road', value: false, primary: true })
    panel.section('Copies')
    const knock = panel.slider({
        id: 'knock',
        label: 'Knocked off your line',
        min: 0,
        max: 4,
        step: 0.5,
        value: 3,
        unit: 'm',
    })
    const crowd = panel.choice({
        id: 'crowd',
        label: 'The crowd is',
        value: 'copies',
        options: [
            { value: 'copies', label: 'copies of you' },
            { value: 'torch', label: 'trained in PyTorch' },
        ],
    })
    const fast = panel.slider({ id: 'fast', label: 'Time runs', min: 1, max: 6, step: 1, value: 2, unit: '×' })
    params.register({ kind: 'text', id: 'road', value: '', maxLength: 120 })
    // Lessons already taken from the demonstrator's lap before the first frame: what a capture opens on.
    params.register({ kind: 'number', id: 'taught', value: 0, min: 0, max: 6000, step: 100 })
    // And steps the copies have already driven.
    params.register({ kind: 'number', id: 'run', value: 0, min: 0, max: 700, step: 10 })

    // ----- World -----
    const room = new Classroom(layTrack(decodeCorners(params.text('road')) ?? OPENING_CORNERS), ctx.seed, ctx.rng)
    const land = new DriverLand(gfx.stage)
    const cars = new DriverCars(gfx.stage, COPIES)
    const view = new BrainView('do-as-i-do')
    const marks = new InkLayer('do-as-i-do-your-line', MOST_EXAMPLES / 4 + 100, 'ground', 0.12)
    const camera = new LandCamera(gfx.cameras.cull)
    const road = new RoadPencil('do-as-i-do', camera)
    gfx.scene.add(land.object, marks.object, cars.object, view.rays.object, view.panel.object, road.ink.object)

    /** Trained beforehand on 200 roads (`tools/referee`). Only its 90 weights came to the page. */
    const seat = (who: string): void => {
        room.guest = who === 'torch' ? SCHOOLED_DRIVER : null
        if (wheel.value === 'copies') {
            room.newRound(knock.value)
        }
    }
    seat(crowd.value)
    crowd.onChange(seat)

    // A link remembers who drives, but not what they learned. With nobody taught, start with the teaching.
    if (wheel.value === 'copies' && room.guest === null && params.number('taught') === 0) {
        wheel.value = 'you'
    }

    // ----- Who is driving -----
    const hands = new Float32Array(2)
    /** Nobody has touched the wheel yet: a steady hand shows the way, until you push. */
    let demo = wheel.value === 'you'
    /** The examples so far are the demonstrator's: your first push starts a page of your own. */
    let borrowed = true
    let steering = false

    /** The stick is only in the way when there is nothing to steer. */
    const showStick = (): void => {
        ctx.useStick(wheel.value === 'you' && !pencil.value)
    }
    const showLand = (): void => {
        showStick()
        if (pencil.value) {
            land.clear()
        } else {
            land.setTrack(room.track)
        }
    }
    showLand()
    pencil.onChange(showLand)
    const handOver = (): void => {
        demo = false
        wheel.value = 'copies'
        room.newRound(knock.value)
    }
    const forget = (): void => {
        room.forget()
        borrowed = false
        demo = false
        wheel.value = 'you'
    }
    wheel.onChange((who) => {
        demo = false
        showStick()
        if (who === 'copies') {
            room.newRound(knock.value)
        } else {
            room.sitDown()
        }
    })
    panel.button('Forget everything', forget)

    const demonstrate = (): boolean => {
        steadyHand(room.track, room.you, hands)
        return room.driveYou(hands[0] ?? 0, hands[1] ?? 0)
    }
    const drive = (): void => {
        const { intents } = ctx
        const push = Math.hypot(intents.moveX, intents.moveY)
        steering = push > PUSHED
        if (steering) {
            if (borrowed) {
                forget()
            }
            // Push where you want to go, and as hard as you want to go there.
            const turn = camera.headingOf(intents.moveX, intents.moveY) - room.you.heading
            const steer = Math.max(-1, Math.min(1, Math.atan2(Math.sin(turn), Math.cos(turn)) * 1.8))
            // No help: a car that eased off in bends by itself taught the copies to recover, and hid the lesson.
            const pedal = 0.5 * Math.min(1, push) - 0.75
            if (room.driveYou(steer, pedal)) {
                handOver()
            }
        } else if (demo) {
            for (let i = 0; i < DEMO_FAST; i++) {
                if (demonstrate()) {
                    handOver()
                    break
                }
            }
        }
    }

    const taught = params.number('taught')
    if (taught > 0) {
        while (!demonstrate()) {
            // The demonstrator's whole lap, written down.
        }
        room.teach(taught, slips.value)
        handOver()
        for (let i = 0; i < params.number('run'); i++) {
            room.stepCopies(knock.value)
        }
    }

    // ----- HUD -----
    const headline = hud.headline('copies on the road')
    const lastedHud = hud.counter('lasted', 'lasted last round')
    const missHud = hud.counter('miss', 'misses you by', '%')
    const examplesHud = hud.counter('examples', 'examples seen')
    const lessonsHud = hud.counter('lessons', 'lessons taken')

    ctx.lesson.setSteps(
        createLesson({
            examples: () => room.examples,
            copiesDrive: () => wheel.value === 'copies',
            slips: () => slips.value,
            rounds: () => room.rounds,
        }),
    )

    /** 0: the whole land. 1: above your car. */
    let close = 0
    let updates = 0
    const holdAfter = ctx.mode === 'shot' ? 4 : Infinity

    const drawLine = (): void => {
        marks.begin()
        if (room.track === room.taughtOn && !pencil.value) {
            const { line } = room
            for (let i = 0; i + 4 < room.examples; i += 4) {
                const ax = line[i * 4] ?? 0
                const az = line[i * 4 + 1] ?? 0
                const bx = line[i * 4 + 16] ?? 0
                const bz = line[i * 4 + 17] ?? 0
                // A longer gap is a crash, or the start of another lap.
                if (Math.hypot(bx - ax, bz - az) < 8) {
                    marks.line(ax, az, bx, bz, 0.45, LINE_HEX, 0.8)
                }
            }
            if (slips.value) {
                for (let s = 0; s < Math.min(room.slipsMade, room.slips.length / 4); s++) {
                    const x = room.slips[s * 4] ?? 0
                    const z = room.slips[s * 4 + 1] ?? 0
                    marks.line(x, z, room.slips[s * 4 + 2] ?? 0, room.slips[s * 4 + 3] ?? 0, 0.3, SLIP_HEX, 0.75)
                    marks.dot(x, z, 0.8, SLIP_HEX)
                }
            }
        }
        marks.end()
    }

    return {
        update() {
            updates += 1
            if (updates > holdAfter || pencil.value) {
                return
            }
            if (wheel.value === 'you') {
                drive()
            } else {
                for (let i = 0; i < fast.value; i++) {
                    room.stepCopies(knock.value)
                }
            }
            room.teach(LESSONS_A_STEP, slips.value)
        },

        frame(dtS) {
            const { you } = room
            camera.resize(gfx.heightPx * gfx.aspect, gfx.heightPx, ctx.mode === 'hero')
            const driving = wheel.value === 'you' && !demo && !pencil.value
            const goal = driving ? 1 : 0
            close += (goal - close) * (1 - Math.exp(-dtS * 5))
            camera.show(you.x, you.z, ctx.mode === 'shot' ? goal : close)

            if (pencil.value) {
                const drawn = road.draw(ctx.intents, dtS)
                if (drawn !== null) {
                    room.changeRoad(drawn, knock.value)
                    params.set('road', encodeCorners(drawn.corners))
                    pencil.value = false
                    // With nothing learned yet there is nobody to test on it: drive it yourself.
                    if (wheel.value === 'you') {
                        forget()
                    }
                }
            } else {
                road.putAway()
            }

            // You, or the crowd of copies. The watched car is number 0 either way.
            const upright = gfx.aspect < 1
            const size = (upright ? 1.25 : 1) * (1 - 0.1 * close)
            cars.uniforms.size.value = size
            cars.uniforms.watchedSize.value = size * (wheel.value === 'you' ? 1 + 0.5 * (1 - close) : 1.6)
            const watched = wheel.value === 'you' ? you : room.watched
            // While a road is drawn there is no telling yet where anybody is.
            if (wheel.value === 'you') {
                cars.set(0, you.x, you.z, you.heading, YOUR_FAMILY, false)
                cars.count = pencil.value ? 0 : 1
            } else {
                for (let i = 0; i < COPIES; i++) {
                    const copy = room.copies[i]
                    if (copy !== undefined) {
                        cars.set(
                            i,
                            copy.x,
                            copy.z,
                            copy.heading,
                            room.guest === null ? COPY_FAMILY : GUEST_FAMILY,
                            copy.crashed,
                        )
                    }
                }
                cars.count = pencil.value ? 0 : COPIES
            }
            cars.commit()

            sense(room.track, watched, room.thought.senses)
            const shown = wheel.value === 'you' ? room.learner.weights : room.crowdWeights
            think(shown, 0, room.thought)
            if (watched.crashed || pencil.value) {
                view.hideRays()
            } else {
                view.drawRays(watched, room.thought, 0.5 * size, 4.4 * size)
            }
            if (ctx.mode === 'hero') {
                view.hidePanel()
            } else {
                view.drawPanel(shown, room.thought, camera, gfx.cameras.cull, gfx.debug)
            }
            drawLine()
            if (driving && !steering && !pencil.value) {
                // Under the car on the screen, not over it. A road nobody has driven is also a blank page.
                const text = room.examples > 0 || borrowed ? 'push where you want to go' : 'blank page: push to drive'
                gfx.debug.label(text, you.x - (upright ? 6 : 3), 0, you.z + (upright ? -5 : 5), LINE_HEX)
            }
            // Left of the middle of the land, whichever way the screen is held.
            const noteX = upright ? 0 : -28
            const noteZ = upright ? -22 : 0
            if (pencil.value) {
                gfx.debug.label(road.hint, noteX, 0, noteZ, LINE_HEX)
            } else if (demo) {
                gfx.debug.label('a demonstrator. Push to drive', noteX, 0, noteZ, LINE_HEX)
            } else if (borrowed && wheel.value === 'copies' && room.guest === null) {
                gfx.debug.label('copies of the demonstrator', noteX, 0, noteZ, LINE_HEX)
            }

            headline.set(wheel.value === 'you' ? 0 : room.onRoad, COPIES)
            lastedHud.set(room.lasted)
            missHud.set(Math.sqrt(room.mistake / 2) * 50)
            examplesHud.set(room.examples)
            lessonsHud.set(room.learner.lessons)
        },

        dispose() {
            gfx.scene.remove(land.object, marks.object, cars.object)
            gfx.scene.remove(view.rays.object, view.panel.object, road.ink.object)
            land.dispose()
            cars.dispose()
            marks.dispose()
            view.dispose()
            road.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('do-as-i-do'),
    shots: {
        // The hook: copies of a perfect lap, ten seconds after they were let go.
        hook: { query: 'taught=2400&run=600&step=2', frames: 12 },
        // The same lap and the same number of lessons, half of them slips.
        slips: { query: 'taught=2400&run=600&slips=1&step=3', frames: 12 },
        // At the wheel: the camera rides with you.
        wheel: { query: 'wheel=you&taught=0', frames: 12 },
    },
    clip: {
        query: 'lens=off&taught=2400&run=200',
        beats: [{ atS: 3.5, query: 'slips=1', label: 'Show it slips' }],
        seconds: 7,
    },
    mount,
})
