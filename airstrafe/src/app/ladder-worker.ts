import type { CourseId } from '../core/play.ts'
import type { Settings } from '../core/settings.ts'
import { inputsOf, nextTry, playTry } from '../ladder/board.ts'
import type { Attempt } from '../ladder/board.ts'
import { PEOPLE } from '../ladder/people.ts'
import type { PersonId } from '../ladder/people.ts'

/** The people practice here, away from the picture: a try takes a tenth of a second or a few. */
export interface PracticeAsked {
    kind: 'practice'
    board: string
    courseId: CourseId
    settings: Settings
    seed: number
    /** Runs of practice each has had by now, and the tries the board already has. */
    people: { id: PersonId; runs: number; tries: Attempt[] }[]
}
export interface GhostAsked {
    kind: 'ghost'
    board: string
    courseId: CourseId
    settings: Settings
    seed: number
    id: PersonId
    tries: Attempt[]
    number: number
}
export type Told =
    | { kind: 'try'; board: string; id: PersonId; number: number; one: Attempt }
    | { kind: 'ghost'; board: string; id: PersonId; number: number; inputs: number[] }

const tell = (told: Told): void => {
    self.postMessage(told)
}

/** Another board asked for, or this one asked for again: the older request stops at its next try. */
let latest = 0

const practice = async ({ board, courseId, settings, seed, people }: PracticeAsked): Promise<void> => {
    latest += 1
    const mine = latest
    const waiting = people.flatMap(({ id, runs, tries }) => {
        const person = PEOPLE.find((one) => one.id === id)
        return person === undefined ? [] : [{ person, runs, tries: [...tries] }]
    })
    // One try each in turn, so that the board fills evenly.
    while (waiting.length > 0) {
        const one = waiting.shift()
        const runs = one === undefined ? null : nextTry(one.tries, one.runs)
        if (one === undefined || runs === null) {
            continue
        }
        const made = playTry({ person: one.person, seed, courseId, settings }, one.tries, runs)
        tell({ kind: 'try', board, id: one.person.id, number: one.tries.length, one: made })
        one.tries.push(made)
        waiting.push(one)
        // Let a newer message in.
        // oxlint-disable-next-line no-await-in-loop -- the point is to take turns
        await new Promise((resolve) => {
            setTimeout(resolve, 0)
        })
        if (mine !== latest) {
            return
        }
    }
}

self.addEventListener('message', ({ data }: MessageEvent<PracticeAsked | GhostAsked>) => {
    if (data.kind === 'practice') {
        void practice(data)
        return
    }
    const { board, courseId, settings, seed, id, tries, number } = data
    const person = PEOPLE.find((one) => one.id === id)
    if (person !== undefined) {
        const inputs = inputsOf({ person, seed, courseId, settings }, tries, number)
        tell({ kind: 'ghost', board, id, number, inputs })
    }
})
