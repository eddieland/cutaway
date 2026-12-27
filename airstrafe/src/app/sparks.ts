import type { Camera, Scene } from 'three'

import type { Course } from '../core/course.ts'
import { clamp } from '../core/math.ts'
import type { Vec3 } from '../core/math.ts'
import type { Input } from '../core/move.ts'
import type { Run } from '../core/run.ts'
import type { Settings } from '../core/settings.ts'
import { chase, throughSparks } from '../core/spark-bot.ts'
import { collect, createHaul, laySparks } from '../core/sparks.ts'
import type { Haul, Spark, SparkUse } from '../core/sparks.ts'
import { NOT_KEPT } from './arrival.ts'
import type { Line } from './arrival.ts'
import type { Sound } from './sound.ts'
import { beats, loadSparkBest, recordOf, saveSparkBest } from './spark-store.ts'
import type { SparkRecord } from './spark-store.ts'
import { createSparkView } from './spark-view.ts'

const USES: SparkUse[] = ['guide', 'dare', 'flow']
/** From the address. Guide is not in the menu any more, and is still there for a film of the plain trail. */
export const sparkUse = (asked: string | null): SparkUse | null => USES.find((use) => use === asked) ?? null

/** A chain this long is as bright as it gets. */
const FULL_HEAT = 18
const BREAK_SHOWN_MS = 1400
/** Five notes that sound right in any order, over three octaves. */
const SCALE = [0, 2, 4, 7, 9]
const LOWEST_HZ = 392
const NOTES = SCALE.length * 3

const noteHz = (step: number): number => {
    // Past the top it keeps moving among the highest five.
    const at = step < NOTES ? step : NOTES - SCALE.length + (step % SCALE.length)
    const semitones = (SCALE[at % SCALE.length] ?? 0) + 12 * Math.floor(at / SCALE.length)
    return LOWEST_HZ * 2 ** (semitones / 12)
}

export interface Sparks {
    /** What the run being played is for. Null is the timed game, in which nothing here does anything. */
    use: () => SparkUse | null
    begin: (use: SparkUse | null, course: Course, run: Run) => void
    /** With `kept` the run goes on from the middle, and what was fetched until there stays fetched. */
    restart: (run: Run, kept?: Haul | null) => void
    haul: () => Haul
    /** After every step of the run. */
    after: (run: Run) => void
    /** After a finish: whether it is the best with these sparks. Kept when `counts`. */
    finish: (run: Run, inputs: readonly number[], counts: boolean) => boolean
    /** What was fetched, in words. */
    said: (isBest: boolean, counts: boolean) => Line[]
    best: (settings: Settings) => { inputs: number[]; splitsMs: number[] } | null
    /** Have a bot go for the sparks of the course it plays. */
    steer: (bot: (run: Run) => Input) => (run: Run) => Input
    /**
     * The run as the help for thumbs should see it. The help makes the view heavy around a line, and around the safe
     * line that holds a thumb back from every dare: so in Dare it is the line through them.
     */
    helped: (run: Run) => Run
    /** Draw them. Returns degrees to widen the picture by: the kick of a pickup. */
    draw: (camera: Camera, velocity: Vec3, elapsedMs: number) => number
}

export const createSparks = (scene: Scene, hud: HTMLElement, sound: Sound): Sparks => {
    const view = createSparkView(scene)
    const still = matchMedia('(prefers-reduced-motion: reduce)')
    const count = document.createElement('div')
    count.className = 'sparks'
    const flash = document.createElement('div')
    flash.className = 'spark-flash'
    hud.append(count, flash)
    let use: SparkUse | null = null
    let sparks: Spark[] = []
    /** The best there was before the run that has just finished. */
    let before: SparkRecord | null = null
    let haul: Haul = {
        taken: [],
        count: 0,
        chain: 0,
        longest: 0,
        took: -1,
        missed: false,
        next: 0,
        from: { x: 0, y: 0, z: 0 },
    }
    let id = ''
    let helped = (run: Run): Run => run
    /** Taken since the last picture. */
    let fresh: Spark[] = []
    let heat = 0
    let kick = 0
    let glow = 0
    let done = false
    /** The last chain that broke, how long ago, and whether the picture has shown it yet. */
    let broke = 0
    let sinceBreakMs = Infinity
    let snapped = false

    const strike = (index: number): void => {
        const spark = sparks[index]
        if (spark === undefined) {
            return
        }
        fresh.push(spark)
        if (use === 'dare') {
            sound.strike(523, 1)
            sound.strike(784, 0.8)
        } else if (use === 'flow') {
            sound.strike(noteHz(haul.chain - 1), 0.75)
        } else {
            // Every ramp is the same short tune, up and down again: a lamp missed is a note missed.
            const first = sparks.findIndex((one) => one.section === spark.section)
            const step = (index - first) % 14
            sound.strike(noteHz(step < 8 ? step : 14 - step), 0.6)
        }
    }

    const restart = (run: Run, kept: Haul | null = null): void => {
        haul = kept === null ? createHaul(sparks, run) : structuredClone(kept)
        fresh = []
        heat = 0
        kick = 0
        glow = 0
        done = false
        count.classList.remove('hit')
        view.clear()
        sinceBreakMs = Infinity
        snapped = false
    }

    return {
        use: () => use,
        begin(next, course, run) {
            // There is no line to hang them on in the hills.
            use = course.terrain === null ? next : null
            id = course.spec.id
            sparks = use === null ? [] : laySparks(course, use)
            view.show(sparks, use === 'flow')
            helped = use === 'dare' ? throughSparks(sparks) : (same) => same
            count.hidden = sparks.length === 0
            flash.hidden = count.hidden
            hud.dataset['sparks'] = use ?? ''
            restart(run)
        },
        restart,
        haul: () => structuredClone(haul),
        after(run) {
            if (use === null) {
                return
            }
            const was = haul.chain
            collect(sparks, haul, run)
            if (haul.took !== -1) {
                strike(haul.took)
            }
            if (use === 'flow' && haul.chain < was && was >= 3) {
                broke = was
                sinceBreakMs = 0
                if (run.news !== 'fall') {
                    snapped = true
                    sound.strike(110, 0.7)
                }
            }
            done = run.phase === 'finished'
        },
        finish(run, inputs, counts) {
            if (use === null || !counts) {
                return false
            }
            const record = recordOf(haul, run.timeMs, [...run.splitsMs], [...inputs])
            before = loadSparkBest(use, id, run.settings)
            const isBest = beats(use, record, before)
            if (isBest) {
                saveSparkBest(use, id, run.settings, record)
            }
            return isBest
        },
        said(isBest, counts) {
            const text = use === 'flow' ? `${haul.longest} in a row` : `${haul.count} of ${sparks.length} lights`
            if (!counts) {
                return [{ text, good: true }, NOT_KEPT]
            }
            const most = before === null ? 0 : use === 'flow' ? before.longest : before.taken
            const second = isBest ? 'Your best yet' : `Your best is ${most}`
            // Without one before there is nothing to stand against.
            return [{ text, good: true }, ...(most === 0 ? [] : [{ text: second, good: isBest }])]
        },
        best: (settings) => (use === null ? null : loadSparkBest(use, id, settings)),
        steer(bot) {
            // The sparks are laid after the bot is made, so it looks for them at its first step.
            let chaser: ((run: Run) => Input) | null = null
            return (run) => {
                chaser ??= sparks.length === 0 ? bot : chase(bot, sparks)
                return chaser(run)
            }
        },
        helped: (run) => helped(run),
        draw(camera, velocity, elapsedMs) {
            if (use === null) {
                return 0
            }
            const hot = use === 'flow' ? clamp(haul.chain / FULL_HEAT, 0, 1) : 0
            heat += (hot - heat) * (1 - Math.exp(-elapsedMs / (hot < heat ? 60 : 160)))
            for (const spark of fresh) {
                view.burst(spark, camera.position, velocity, heat)
                kick = spark.dare === null ? 1.6 + heat * 1.4 : 4.5
                glow = spark.dare === null ? 0.35 + heat * 0.4 : 1
                flash.dataset['kind'] = spark.dare === null ? '' : 'dare'
            }
            if (fresh.length > 0) {
                count.classList.remove('hit')
                // Reading a size makes the browser start the animation again.
                void count.offsetWidth
                count.classList.add('hit')
            }
            fresh = []
            if (snapped) {
                view.snap(haul.next, velocity)
                snapped = false
                glow = 1
                flash.dataset['kind'] = 'broke'
            }
            sinceBreakMs += elapsedMs
            view.draw(camera, haul, heat, elapsedMs)
            // The whole number of them is a chore to be told while you surf. Of a few dares, it is the point.
            const all = done || use === 'dare'
            const now = use === 'flow' && !done ? haul.chain : haul.count
            const text = all ? `${now} / ${sparks.length}` : String(now)
            if (count.textContent !== text) {
                count.textContent = text
            }
            const chain = sinceBreakMs < BREAK_SHOWN_MS ? `broke at ${broke}` : 'in a row'
            count.dataset['note'] = use === 'flow' ? (done ? `longest ${haul.longest}` : chain) : ''
            count.style.setProperty('--heat', heat.toFixed(2))
            flash.style.opacity = glow.toFixed(3)
            count.classList.toggle('broke', use === 'flow' && !done && sinceBreakMs < BREAK_SHOWN_MS)
            // A break is slower to go than a pickup: it comes when nobody looks for it.
            glow *= Math.exp(-elapsedMs / (flash.dataset['kind'] === 'broke' ? 260 : 110))
            const kicked = kick
            kick *= Math.exp(-elapsedMs / 90)
            return still.matches ? 0 : kicked
        },
    }
}
