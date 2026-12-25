/**
 * Several players of each skill, each on a worker of its own: how long they take, and where they die.
 *
 *     node src/check/people.ts [how many of each]
 */
import { availableParallelism } from 'node:os'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'

import { SKILLS, play } from './bot.ts'

interface Answer {
    readonly name: string
    readonly done: boolean
    readonly s: number
    readonly deaths: readonly { room: string; by: string }[]
    readonly beads: number
}

const minutes = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

function tally(names: readonly string[]): string {
    const counts = new Map<string, number>()
    for (const name of names) {
        counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    return [...counts]
        .toSorted(([, a], [, b]) => b - a)
        .map(([name, count]) => `${name} ${count}`)
        .join(', ')
}

function ask(name: string, person: number): Promise<Answer> {
    return new Promise((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: `${name}:${person}` })
        worker.once('message', resolve)
        worker.once('error', reject)
    })
}

if (!isMainThread) {
    const [name = '', person = ''] = String(workerData).split(':')
    const skill = SKILLS[name]
    if (skill !== undefined) {
        const { done, frames, deaths, game } = play(skill, Number(person))
        const answer: Answer = { name, done, s: frames / 60, deaths, beads: game.beads.size }
        // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a worker, not a window
        parentPort?.postMessage(answer)
    }
} else if (import.meta.filename === process.argv[1]) {
    const many = Number(process.argv[2] ?? 4)
    const jobs = Object.keys(SKILLS).flatMap((name) =>
        Array.from({ length: many }, (_, person) => ({ name, person: person + 1 })),
    )
    const answers: Answer[] = []
    const work = async (): Promise<void> => {
        for (let job = jobs.shift(); job !== undefined; job = jobs.shift()) {
            // oxlint-disable-next-line no-await-in-loop -- one at a time on each core
            answers.push(await ask(job.name, job.person))
        }
    }
    await Promise.all(Array.from({ length: availableParallelism() }, () => work()))
    for (const name of Object.keys(SKILLS)) {
        const mine = answers.filter((it) => it.name === name)
        const times = mine.map(({ s }) => s).toSorted((a, b) => a - b)
        const deaths = mine.flatMap((it) => it.deaths)
        console.log(
            `${name}: ${mine.filter((it) => it.done).length} of ${mine.length} reach the end, in`,
            `${minutes(times[0] ?? 0)} to ${minutes(times.at(-1) ?? 0)}, with`,
            `${mine.map((it) => it.beads).join(' ')} beads and ${deaths.length} deaths`,
        )
        if (deaths.length > 0) {
            console.log(`    where: ${tally(deaths.map((it) => it.room))}`)
            console.log(`    by: ${tally(deaths.map((it) => it.by))}`)
        }
    }
}
