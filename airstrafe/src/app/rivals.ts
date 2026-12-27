import type { CourseId } from '../core/play.ts'
import { PRESETS } from '../core/settings.ts'
import type { Settings } from '../core/settings.ts'
import { bestOf, falling, justAhead, triesUpTo } from '../ladder/board.ts'
import type { Attempt } from '../ladder/board.ts'
import { PEOPLE } from '../ladder/people.ts'
import type { Person, PersonId } from '../ladder/people.ts'
import { planAfter, presetOf, unpackSteps } from '../ladder/plans.ts'
import type { PlanFile } from '../ladder/plans.ts'
import { runsThatCount } from '../ladder/practice.ts'
import type { Against } from './choices.ts'
import type { GhostAsked, PracticeAsked, Told } from './ladder-worker.ts'
import { boardKey, loadBest, loadBoard, loadWorld, saveBoard, saveWorld } from './store.ts'

export interface Row {
    /** Null for the player. */
    id: PersonId | null
    name: string
    about: string
    timeMs: number | null
    /** The clock at each checkpoint of that run. */
    splitsMs: number[]
    /** Best time after each try, oldest first. */
    curve: number[]
    /** Still practicing: this row can change in a moment. */
    busy: boolean
}

/** A run to race or to watch. */
export interface RivalRun {
    label: string
    inputs: number[]
    splitsMs: number[]
}

export interface Rivals {
    /** Fastest first; who has not finished comes last. */
    rows: (course: CourseId, settings: Settings) => Row[]
    /** The one just ahead of the player, whose time is their best, or this one if it is better or the first. */
    next: (course: CourseId, settings: Settings, justNowMs?: number) => Row | null
    /** Settles once there is a run of theirs here to look at, or it would take too long, or none will come. */
    ready: (id: Against, course: CourseId, settings: Settings) => Promise<void>
    /** Everybody catches up on practice for this course. Call it when the menu shows, and after a run. */
    practice: (course: CourseId, settings: Settings) => void
    /** The player plays now, so nobody else does: a phone has better things to do. */
    rest: () => void
    /** The player made a run: everybody practices a little too. */
    playerRan: (course: CourseId) => void
    /** Somebody's best run, or null if they have none. */
    runOf: (id: PersonId, course: CourseId, settings: Settings) => Promise<RivalRun | null>
}

const DAY_MS = 86_400_000
const PLAN_FILES = import.meta.glob<PlanFile>('../ladder/plans/*.json', { import: 'default' })

/** On a course where nobody has practiced, the first tries take a moment. */
const PATIENCE_MS = 4000

export const createRivals = (tell: () => void): Rivals => {
    const waiting = new Set<() => void>()
    const changed = (): void => {
        tell()
        for (const look of waiting) {
            look()
        }
    }
    const world = loadWorld()
    const boards = new Map<string, Map<PersonId, Attempt[]>>()
    /** Who waits for a run from the worker. Null tells them that it will not come. */
    const ghosts = new Map<string, ((run: number[] | null) => void)[]>()
    let dead = false
    const answer = (name: string, run: number[] | null): void => {
        const listeners = ghosts.get(name) ?? []
        ghosts.delete(name)
        for (const listen of listeners) {
            listen(run)
        }
    }
    const plans = new Map<string, PlanFile>()
    /** Alien's plans on their way, or here. */
    const asked = new Map<string, Promise<void>>()
    const keptBoards = new Set<string>()

    const boardOf = (course: CourseId, settings: Settings): Map<PersonId, Attempt[]> => {
        const key = boardKey(course, settings)
        let board = boards.get(key)
        if (board === undefined) {
            board = loadBoard(key, world.seed)
            boards.set(key, board)
        }
        return board
    }

    const worker = new Worker(new URL('ladder-worker.ts', import.meta.url), { type: 'module' })
    worker.addEventListener('message', ({ data }: MessageEvent<Told>) => {
        if (data.kind === 'ghost') {
            answer(`${data.board}/${data.id}/${data.number}`, data.inputs)
            return
        }
        const tries = boards.get(data.board)?.get(data.id)
        // Only the next one: a try that was asked for twice is the same try.
        if (tries !== undefined && tries.length === data.number) {
            tries.push(data.one)
            const board = boards.get(data.board)
            // Boards for settings of one's own are not kept: every notch of a slider would leave one behind.
            if (board !== undefined && keptBoards.has(data.board)) {
                saveBoard(data.board, world.seed, board)
            }
            changed()
        }
    })
    worker.addEventListener('error', () => {
        dead = true
        for (const name of ghosts.keys()) {
            answer(name, null)
        }
    })
    const runsOf = (person: Person, course: CourseId): number => {
        const days = Math.max(0, Math.floor(Date.now() / DAY_MS) - world.since)
        const all = Object.values(world.runs).reduce((sum, runs) => sum + runs, 0)
        const here = world.runs[course] ?? 0
        return Math.floor(
            runsThatCount(person, {
                here: days * person.perDay + here * person.perRun,
                elsewhere: (all - here) * person.perRun,
            }),
        )
    }

    const triesOf = (person: Person, course: CourseId, settings: Settings): Attempt[] => {
        if (person.id !== 'alien') {
            const board = boardOf(course, settings)
            const tries = board.get(person.id) ?? []
            board.set(person.id, tries)
            return tries
        }
        // Alien does not try. It has thought, and by now it has thought this far.
        const plan = plans.get(`${course}-${presetOf(settings) ?? ''}`)?.plans ?? []
        return triesUpTo(runsOf(person, course)).flatMap((runs) => {
            const { timeMs, splitsMs } = plan[planAfter(runs, plan.length)] ?? {}
            return timeMs === undefined || splitsMs === undefined ? [] : [{ runs, timeMs, splitsMs, falls: 0 }]
        })
    }

    const planName = (course: CourseId, settings: Settings): string => `${course}-${presetOf(settings) ?? ''}`
    const isComing = (course: CourseId, settings: Settings): boolean => {
        const name = planName(course, settings)
        return asked.has(name) && !plans.has(name)
    }
    const fetchPlan = (course: CourseId, settings: Settings): Promise<void> => {
        const name = planName(course, settings)
        const load = PLAN_FILES[`../ladder/plans/${name}.json`]
        if (load === undefined) {
            return Promise.resolve()
        }
        const already = asked.get(name)
        if (already !== undefined) {
            return already
        }
        const coming = load().then(
            (file) => {
                plans.set(name, file)
                changed()
            },
            () => {
                // No network: Alien stays home, and is asked again another time.
                asked.delete(name)
                changed()
            },
        )
        asked.set(name, coming)
        return coming
    }

    const rows = (course: CourseId, settings: Settings): Row[] => {
        const mine = loadBest(course, settings)
        // The best is last on the list of people and first on the board, also before anybody has a time.
        const all: Row[] = PEOPLE.toReversed().flatMap((person) => {
            const tries = triesOf(person, course, settings)
            const comes = person.id === 'alien' && tries.length === 0 && isComing(course, settings)
            if (person.id === 'alien' && tries.length === 0 && !comes) {
                return []
            }
            return [
                {
                    id: person.id,
                    name: person.name,
                    about: person.about,
                    timeMs: bestOf(tries)?.timeMs ?? null,
                    splitsMs: bestOf(tries)?.splitsMs ?? [],
                    curve: falling(tries),
                    busy: comes || (person.id !== 'alien' && tries.length < triesUpTo(runsOf(person, course)).length),
                },
            ]
        })
        all.push({ id: null, name: 'You', about: '', timeMs: mine?.timeMs ?? null, splitsMs: mine?.splitsMs ?? [], curve: [], busy: false })
        const rank = ({ id, timeMs }: Row): number => timeMs ?? (id === 'alien' ? 0 : Infinity)
        return all.toSorted((a, b) => rank(a) - rank(b) || 0)
    }

    const ask = (message: PracticeAsked | GhostAsked): void => worker.postMessage(message)

    const practice = (course: CourseId, settings: Settings): void => {
        const board = boardKey(course, settings)
        const preset = presetOf(settings)
        if (preset !== null) {
            keptBoards.add(board)
            void fetchPlan(course, settings)
        }
        const people = PEOPLE.filter(({ id }) => id !== 'alien').map((person) => ({
            id: person.id,
            runs: runsOf(person, course),
            tries: triesOf(person, course, settings),
        }))
        ask({ kind: 'practice', board, courseId: course, settings, seed: world.seed, people })
    }

    return {
        rows,
        next: (course, settings, justNowMs) => {
            const all = rows(course, settings)
            const best = Math.min(all.find(({ id }) => id === null)?.timeMs ?? Infinity, justNowMs ?? Infinity)
            return justAhead(
                all.filter(({ id }) => id !== null),
                best === Infinity ? null : best,
            )
        },
        ready: async (id, course, settings) => {
            await fetchPlan(course, settings)
            if (id === 'alien' || !PEOPLE.some((one) => one.id === id)) {
                return
            }
            practice(course, settings)
            await new Promise<void>((done) => {
                const look = (): void => {
                    const row = rows(course, settings).find((one) => one.id === id)
                    if (row === undefined || row.timeMs !== null || !row.busy) {
                        stop()
                    }
                }
                const stop = (): void => {
                    waiting.delete(look)
                    clearTimeout(timer)
                    done()
                }
                const timer = setTimeout(stop, PATIENCE_MS)
                waiting.add(look)
                look()
            })
        },
        practice,
        rest() {
            ask({ kind: 'practice', board: '', courseId: 'first-light', settings: PRESETS.easy, seed: 0, people: [] })
        },
        playerRan(course) {
            // Another tab may have counted since.
            const kept = loadWorld()
            if (kept.seed === world.seed) {
                world.runs = kept.runs
            }
            world.runs[course] = (world.runs[course] ?? 0) + 1
            saveWorld(world)
        },
        async runOf(id, course, settings) {
            const person = PEOPLE.find((one) => one.id === id)
            if (person === undefined) {
                return null
            }
            if (id === 'alien') {
                const file = plans.get(`${course}-${presetOf(settings) ?? ''}`)
                const plan = file?.plans[planAfter(runsOf(person, course), file.plans.length)]
                return plan === undefined
                    ? null
                    : { label: person.name, inputs: unpackSteps(plan.steps), splitsMs: plan.splitsMs }
            }
            const tries = [...triesOf(person, course, settings)]
            const best = bestOf(tries)
            if (best === null || dead) {
                return null
            }
            const board = boardKey(course, settings)
            const number = tries.indexOf(best)
            const inputs = await new Promise<number[] | null>((resolve) => {
                const name = `${board}/${id}/${number}`
                ghosts.set(name, [...(ghosts.get(name) ?? []), resolve])
                ask({ kind: 'ghost', board, courseId: course, settings, seed: world.seed, id, tries, number })
            })
            return inputs === null ? null : { label: person.name, inputs, splitsMs: best.splitsMs }
        },
    }
}
