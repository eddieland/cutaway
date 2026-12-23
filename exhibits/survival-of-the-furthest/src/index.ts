import { BrainView, DriverLand, InkLayer, LandCamera, RoadPencil } from '@cutaway/gfx'
import { catalogEntry, defineExhibit } from '@cutaway/kit'
import type { ExhibitContext, ExhibitInstance } from '@cutaway/kit'
import {
    LINE_POINTS,
    OPENING_CORNERS,
    STEP_S,
    createThought,
    decodeCorners,
    encodeCorners,
    layTrack,
    sense,
    think,
} from '@cutaway/sim'
import type { Track } from '@cutaway/sim'

import { createLesson } from './lesson.ts'
import { GpuRunner, ScriptRunner } from './runner.ts'
import type { CrowdRunner } from './runner.ts'

/**
 * A generation's time on the road, in seconds: short while they crash at once, then long enough for a lap. It grows
 * only with a generation bred from the best. More time alone gets a crowd further, which would look like learning.
 */
const FIRST_S = 7
const MORE_S = 1.5
const LONGEST_S = 36

/** The typical car's new record is worth a flag on the road when it is this much further. */
const FLAG_EVERY_M = 4
const FLAGS_SHOWN = 7
const FLAG_HEX = 0xffe14d

interface Flag {
    readonly label: string
    readonly atM: number
}

function mount(ctx: ExhibitContext): ExhibitInstance {
    const { gfx, panel, hud } = ctx
    const onGpu = gfx.tier === 'full'

    // ----- Controls: the break-it switch, the pencil, and what to play with -----
    const choosy = panel.toggle({
        id: 'choosy',
        label: 'Best have children',
        value: true,
        primary: true,
        breakIt: true,
    })
    const pencil = panel.toggle({ id: 'draw', label: 'Draw a road', value: false, primary: true })
    panel.section('Learning')
    const change = panel.slider({ id: 'change', label: 'Change in each child', min: 0, max: 1, step: 0.05, value: 0.2 })
    const count = panel.slider({
        id: 'n',
        label: 'Drivers',
        min: onGpu ? 1024 : 64,
        max: onGpu ? 16_384 : 512,
        step: onGpu ? 1024 : 64,
        value: onGpu ? 4096 : 192,
    })
    const fast = panel.slider({
        id: 'fast',
        label: 'Time runs',
        min: 1,
        max: onGpu ? 30 : 12,
        step: 1,
        value: 6,
        unit: '×',
    })
    // The road in the link, and how many generations to breed before the first frame: what a capture opens on.
    ctx.params.register({ kind: 'text', id: 'road', value: '', maxLength: 120 })
    ctx.params.register({ kind: 'number', id: 'gen', value: 0, min: 0, max: 40, step: 1 })
    // And how many seconds that generation has been on the road.
    ctx.params.register({ kind: 'number', id: 'at', value: 0, min: 0, max: 30, step: 0.5 })

    // ----- World -----
    let track: Track = layTrack(decodeCorners(ctx.params.text('road')) ?? OPENING_CORNERS)
    const land = new DriverLand(gfx.stage)
    const view = new BrainView('survival-of-the-furthest')
    const marks = new InkLayer('survival-of-the-furthest-marks', 600, 'ground', 0.15)
    gfx.scene.add(land.object, marks.object, view.rays.object, view.panel.object)
    const camera = new LandCamera(gfx.cameras.cull)
    const road = new RoadPencil('survival-of-the-furthest', camera)
    gfx.scene.add(road.ink.object)
    const makeRunner = (): CrowdRunner => {
        const made = onGpu
            ? new GpuRunner(gfx.renderer, gfx.stage, count.value)
            : new ScriptRunner(gfx.stage, count.value)
        gfx.scene.add(made.cars.object)
        return made
    }
    let runner = makeRunner()
    const thought = createThought()

    // ----- The loop: drive until the time is up, breed, line up, again -----
    let generation = 0
    let roundS = FIRST_S
    /** Steps this generation has taken, and steps still owed to this frame. */
    let taken = 0
    let owed = 0
    let recordM = 0
    const flags: Flag[] = []
    let countedFor = -1

    const startOver = (): void => {
        generation = 0
        roundS = FIRST_S
        taken = 0
        recordM = 0
        flags.length = 0
        runner.startOver(ctx.seed)
        runner.lineUp(track, 0)
    }
    const nextGeneration = (): void => {
        generation += 1
        taken = 0
        if (choosy.value) {
            roundS = Math.min(LONGEST_S, roundS + MORE_S)
        }
        runner.breed(generation, change.value, choosy.value)
        runner.lineUp(track, generation)
    }
    const advance = (steps: number): void => {
        let left = steps
        while (left > 0) {
            const full = Math.round(roundS / STEP_S)
            const now = Math.min(left, full - taken)
            runner.run(now)
            taken += now
            left -= now
            // Once everybody has crashed, waiting out the clock would change nobody's score.
            const over = runner.news.generation === generation && runner.news.onRoad === 0 && taken > 60
            if (taken >= full || over) {
                nextGeneration()
            }
        }
    }
    startOver()
    while (generation < ctx.params.number('gen')) {
        advance(Math.round(roundS / STEP_S) - taken)
    }
    advance(Math.round(ctx.params.number('at') / STEP_S))
    count.onChange(() => {
        gfx.scene.remove(runner.cars.object)
        runner.dispose()
        runner = makeRunner()
        startOver()
    })
    panel.button('Start over with strangers', startOver)

    const showLand = (): void => {
        if (pencil.value) {
            land.clear()
        } else {
            land.setTrack(track)
        }
    }
    showLand()
    pencil.onChange(showLand)
    /** The drivers stay: a road they never saw tests what they learned, and then it teaches them. */
    const changeRoad = (next: Track): void => {
        track = next
        ctx.params.set('road', encodeCorners(track.corners))
        pencil.value = false
        recordM = 0
        flags.length = 0
        taken = 0
        runner.lineUp(track, generation)
    }

    // ----- HUD -----
    const headline = hud.headline('still on the road')
    const generationHud = hud.counter('generation', 'generation')
    const typicalHud = hud.counter('typical', 'typical car, % lap')
    const bestHud = hud.counter('bestLap', 'best car, % lap')
    const familiesHud = hud.counter('families', 'families (colors)')
    const stepsHud = hud.counter('thoughts', 'decisions / s')

    ctx.lesson.setSteps(createLesson({ generation: () => generation, choosy: () => choosy.value }))

    let updates = 0
    /**
     * A shot holds the crowd still after this many steps until the news of them is on screen, so that a capture's
     * counters are the same on every machine. Half a second later, when a capture is done, it drives on: the device
     * pass measures a shot in real time.
     */
    const holdAfter = ctx.mode === 'shot' ? 10 : Infinity
    let settledAt = Infinity

    return {
        update() {
            if ((updates < holdAfter || updates > settledAt + 30) && !pencil.value) {
                owed += fast.value
            }
            updates += 1
        },

        frame(dtS) {
            camera.resize(gfx.heightPx * gfx.aspect, gfx.heightPx, ctx.mode === 'hero')
            camera.show(0, 0, 0)
            if (pencil.value) {
                const drawn = road.draw(ctx.intents, dtS)
                if (drawn !== null) {
                    changeRoad(drawn)
                }
            } else {
                road.putAway()
                if (owed > 0) {
                    gfx.passes.begin('drive')
                    advance(owed)
                    gfx.passes.end()
                }
            }
            owed = 0
            runner.show()
            runner.cars.object.visible = !pencil.value
            const { news } = runner

            // A flag where the middle of the crowd gave out, when it got further than ever. Not the best car: one
            // lucky driver moves that without anybody having learned. The news is of the generation before this.
            if (news.typicalM > recordM + FLAG_EVERY_M && news.generation === generation) {
                recordM = news.typicalM
                flags.push({ label: `gen ${generation - 1}`, atM: news.typicalM })
            }

            marks.begin()
            if (!pencil.value) {
                for (let f = Math.max(0, flags.length - FLAGS_SHOWN); f < flags.length; f++) {
                    const flag = flags[f]
                    if (flag !== undefined) {
                        const p = Math.floor(((flag.atM / track.lengthM) % 1) * LINE_POINTS) * 2
                        const x = track.line[p] ?? 0
                        const z = track.line[p + 1] ?? 0
                        marks.dot(x, z, 1.5, FLAG_HEX)
                        gfx.debug.label(flag.label, x, 0.5, z, FLAG_HEX)
                    }
                }
            }
            marks.end()
            if (pencil.value) {
                gfx.debug.label(road.hint, 0, 0, -10, FLAG_HEX)
            }

            // Driver 0, the last champion: what it senses and thinks, worked out again from where it is.
            const { watched } = news
            sense(track, watched, thought.senses)
            think(news.watchedWeights, 0, thought)
            const upright = gfx.aspect < 1
            const size = upright ? 1.25 : 1
            runner.cars.uniforms.size.value = size
            runner.cars.uniforms.watchedSize.value = size * 1.7
            if (watched.crashed || pencil.value) {
                view.hideRays()
            } else {
                view.drawRays(watched, thought, 0.55 * size, 4.6 * size)
            }
            if (ctx.mode === 'hero') {
                view.hidePanel()
            } else {
                view.drawPanel(news.watchedWeights, thought, camera, gfx.cameras.cull, gfx.debug)
            }

            headline.set(news.onRoad, runner.drivers)
            generationHud.set(generation)
            typicalHud.set(Math.round((news.typicalM / track.lengthM) * 100))
            bestHud.set(Math.round((news.bestM / track.lengthM) * 100))
            familiesHud.set(news.families)
            if (countedFor !== fast.value * runner.drivers) {
                countedFor = fast.value * runner.drivers
                stepsHud.set(countedFor / STEP_S)
            }
        },

        shotReady() {
            if (settledAt === Infinity && updates >= holdAfter && runner.settled()) {
                settledAt = updates
            }
            // A film has nothing to wait for: it never holds still.
            return ctx.mode !== 'shot' || settledAt !== Infinity
        },

        dispose() {
            gfx.scene.remove(land.object, marks.object, view.rays.object, view.panel.object, runner.cars.object)
            gfx.scene.remove(road.ink.object)
            road.dispose()
            land.dispose()
            marks.dispose()
            view.dispose()
            runner.dispose()
        },
    }
}

export const exhibit = defineExhibit({
    meta: catalogEntry('survival-of-the-furthest'),
    shots: {
        // The hook: bred for a few generations, and part of the way round.
        hook: { query: 'gen=9&at=9&fast=2', frames: 12 },
        // The very first crowd, a second after the start: nobody knows anything.
        strangers: { query: 'at=2&fast=1', frames: 12 },
        // Break it: as many generations, with parents picked blindly. Nobody gets anywhere.
        broken: { query: 'gen=9&at=5&fast=2&choosy=0', frames: 12 },
        // The same thing by the thousand, on the GPU.
        gpu: { query: 'gen=2&at=5&fast=6', frames: 12 },
        // The Lens: the distances the drivers steer by.
        lens: { query: 'gen=9&at=9&fast=2&lens=full', frames: 12 },
    },
    clip: {
        query: 'lens=off&gen=3&fast=8',
        beats: [{ atS: 5, query: 'lens=full', label: 'Lens: what they feel' }],
        seconds: 7,
    },
    mount,
})
