/**
 * What the referee's training script learns from: random roads, and what a steady hand does on them, from its own
 * line and from beside it. Also the exam: a set of weights driven on roads it never saw.
 *
 *   node tools/referee/src/roads.ts write     examples into .lab/referee/ for `train.py`
 *   node tools/referee/src/roads.ts exam      drives every .lab/referee/*.weights.json on fresh roads
 *   node tools/referee/src/roads.ts keep      puts the school's weights in packages/sim/src/schooled-driver.ts
 *   node tools/referee/src/roads.ts evolve 1  breeds E8.1's crowd on an oval and on the opening road, from seed 1,
 *                                             and drives each champion on the exam's roads
 *   node tools/referee/src/roads.ts slips 1   E8.2 as it runs untouched, from seed 1: copies that last each round,
 *                                             before and after "Show it slips"
 *   node tools/referee/src/roads.ts wall      writes E8.3's four practice roads and twelve exam roads
 *   node tools/referee/src/roads.ts champion 1  E8.3 from seed 1: exam roads passed by each generation's champion, six
 *                                             generations on the oval and then eight on many roads
 *   node tools/referee/src/roads.ts fresh 1   the same two champions on roads that E8.3 was not tuned on
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { createRng } from '@cutaway/core'
import type { Rng } from '@cutaway/core'
import { Classroom } from '@cutaway/exhibit-do-as-i-do/classroom'
import {
    CAR_STEPS,
    EXAM_ROADS as WALL_ROADS,
    MOST_STEPS,
    OVAL_CORNERS,
    PRACTICE_ROADS,
    School,
    roadsFrom,
} from '@cutaway/exhibit-oval-champion/school'
import {
    INPUTS,
    OPENING_CORNERS,
    OUTPUTS,
    WEIGHTS,
    breed,
    cornersFromStroke,
    createCar,
    createCrowd,
    createThought,
    drive,
    encodeCorners,
    firstGeneration,
    layTrack,
    putOnLine,
    roomAt,
    sense,
    steadyHand,
    think,
} from '@cutaway/sim'
import type { Car, Track } from '@cutaway/sim'

const EXAMPLE = INPUTS + OUTPUTS
const root = fileURLToPath(new URL('../../../', import.meta.url))
const folder = `${root}.lab/referee/`
/** Roads to learn from and roads for the exam come from different seeds, so that no road is in both. */
const SCHOOL_SEED = 1
const EXAM_SEED = 1_000_000
/** E8.3's crowd size and marking were chosen on exam roads, so its claim is checked on roads from a third seed. */
const FRESH_SEED = 777
const FRESH_ROADS = 60
const SCHOOL_ROADS = 200
const EXAM_ROADS = 60
const EXAMPLES_A_ROAD = 400
const EXAM_S = 20

/** A wobbly loop, as a finger might draw it. Null when it comes out too short or too small to be a road. */
function drawRoad(rng: Rng): Track | null {
    const stroke: number[] = []
    const bumps = [2, 3, 4, 5].map((n) => ({ n, size: (rng.next() * 0.55) / Math.sqrt(n), at: rng.next() * 7 }))
    for (let i = 0; i < 90; i++) {
        const angle = (i / 90) * Math.PI * 2
        const r = 1 + bumps.reduce((sum, bump) => sum + bump.size * Math.sin(bump.n * angle + bump.at), 0)
        stroke.push(Math.cos(angle) * 38 * r, Math.sin(angle) * 25 * r)
    }
    const corners = cornersFromStroke(stroke)
    return corners === null ? null : layTrack(corners)
}

/** The steady hand can get round it: otherwise it is no road to learn from, or to be examined on. */
function canBeDriven(track: Track, car: Car, hands: Float32Array): boolean {
    putOnLine(car, track, 0, 0, 0, 0)
    for (let step = 0; step < 60 * 90 && car.gainedM < track.lengthM && !car.crashed; step++) {
        steadyHand(track, car, hands)
        drive(track, car, hands[0] ?? 0, hands[1] ?? 0)
    }
    return !car.crashed && car.gainedM >= track.lengthM
}

function roads(seed: number, count: number): Track[] {
    const rng = createRng(seed)
    const car = createCar()
    const hands = new Float32Array(OUTPUTS)
    const found: Track[] = []
    while (found.length < count) {
        const track = drawRoad(rng)
        if (track !== null && canBeDriven(track, car, hands)) {
            found.push(track)
        }
    }
    return found
}

function write(): void {
    const school = roads(SCHOOL_SEED, SCHOOL_ROADS)
    const rng = createRng(SCHOOL_SEED + 1)
    const examples = new Float32Array(SCHOOL_ROADS * EXAMPLES_A_ROAD * EXAMPLE)
    const car = createCar()
    const senses = new Float32Array(INPUTS)
    const hands = new Float32Array(OUTPUTS)
    let n = 0
    for (const track of school) {
        for (let e = 0; e < EXAMPLES_A_ROAD; e++) {
            // Anywhere on the road, at any speed, pointing up to 50 degrees wrong; a third of them on a clean line.
            const clean = e % 3 === 0
            do {
                const side = clean ? 0 : rng.next() * 8 - 4
                const turn = clean ? 0 : rng.next() * 1.8 - 0.9
                putOnLine(car, track, rng.next() * track.lengthM, side, turn, 4 + rng.next() * 14)
            } while (roomAt(track, car.x, car.z) < 0.4)
            sense(track, car, senses)
            steadyHand(track, car, hands)
            examples.set(senses, n * EXAMPLE)
            examples.set(hands, n * EXAMPLE + INPUTS)
            n += 1
        }
    }
    mkdirSync(folder, { recursive: true })
    writeFileSync(`${folder}examples.f32`, examples)
    console.log(`${n} examples from ${school.length} roads, ${EXAMPLES_A_ROAD} a road`)
}

/** How many of the exam's roads these weights drive for the whole time, and how many of the roads of the school. */
function survives(weights: Float32Array, asked: readonly Track[]): number {
    const car = createCar()
    const thought = createThought()
    let passed = 0
    for (const track of asked) {
        putOnLine(car, track, 0, 0, 0, 0)
        for (let step = 0; step < EXAM_S * 60 && !car.crashed; step++) {
            sense(track, car, thought.senses)
            think(weights, 0, thought)
            drive(track, car, thought.action[0] ?? 0, thought.action[1] ?? 0)
        }
        passed += car.crashed ? 0 : 1
    }
    return passed
}

function readWeights(file: string): Float32Array {
    const parsed: unknown = JSON.parse(readFileSync(`${folder}${file}`, 'utf8'))
    if (!Array.isArray(parsed) || parsed.length !== WEIGHTS) {
        throw new Error(`${file} does not hold ${WEIGHTS} weights`)
    }
    return Float32Array.from(parsed, Number)
}

function exam(): void {
    const seen = roads(SCHOOL_SEED, SCHOOL_ROADS)
    const fresh = roads(EXAM_SEED, EXAM_ROADS)
    for (const file of readdirSync(folder).filter((name) => name.endsWith('.weights.json'))) {
        const weights = readWeights(file)
        const own = Number.parseInt(file, 10)
        const known = survives(weights, seen.slice(0, own))
        console.log(
            `${file}: ${known} of its own ${own} roads, ${survives(weights, fresh)} of ${EXAM_ROADS} it never saw`,
        )
    }
}

function keep(): void {
    const weights = readWeights(`${SCHOOL_ROADS}.weights.json`)
    const words = [...weights].map((w) => w.toFixed(4))
    const lines: string[] = []
    for (let i = 0; i < words.length; i += 10) {
        lines.push(`    '${words.slice(i, i + 10).join(' ')}${i + 10 < words.length ? ' ' : ''}'`)
    }
    const text =
        `/**\n * A driver trained beforehand: PyTorch, ${SCHOOL_ROADS} random roads, ` +
        `${EXAMPLES_A_ROAD} examples a road. Its ${WEIGHTS} weights are all\n * that crosses into the page. ` +
        `Written by \`tools/referee\`; do not edit.\n */\nconst text =\n${lines.join(' +\n')}\n\n` +
        `export const SCHOOLED_DRIVER = Float32Array.from(text.split(' '), Number)\n`
    writeFileSync(`${root}packages/sim/src/schooled-driver.ts`, text)
}

/** The crowd and the generations of the overfitting check. */
const CROWD = 192
const GENERATIONS = 26

/** E8.1's evolution in script, on one road. The champion's weights. */
function evolve(seed: number, track: Track): Float32Array {
    let crowd = createCrowd(CROWD)
    let next = createCrowd(CROWD)
    firstGeneration(seed, crowd)
    const car = createCar()
    const thought = createThought()
    for (let generation = 0; generation < GENERATIONS; generation++) {
        for (let driver = 0; driver < CROWD; driver++) {
            putOnLine(car, track, 0, 0, 0, 0)
            for (let step = 0; step < 60 * Math.min(24, 8 + 1.5 * generation) && !car.crashed; step++) {
                sense(track, car, thought.senses)
                think(crowd.weights, driver * WEIGHTS, thought)
                drive(track, car, thought.action[0] ?? 0, thought.action[1] ?? 0)
            }
            crowd.scores[driver] = Math.floor(Math.max(0, car.gainedM) * 10)
        }
        breed(seed, generation + 1, crowd, 0.2, true, next)
        ;[crowd, next] = [next, crowd]
    }
    // Driver 0 of a new generation is the last one's champion, unchanged.
    return crowd.weights.slice(0, WEIGHTS)
}

function evolveExam(): void {
    const seed = Number.parseInt(process.argv[3] ?? '1', 10)
    const oval: number[] = []
    for (let i = 0; i < 90; i++) {
        oval.push(Math.cos((i / 90) * Math.PI * 2) * 45, Math.sin((i / 90) * Math.PI * 2) * 28)
    }
    const fresh = roads(EXAM_SEED, EXAM_ROADS)
    for (const [name, corners] of [
        ['an oval', cornersFromStroke(oval)],
        ['the opening road', OPENING_CORNERS],
    ] as const) {
        const passed = corners === null ? 0 : survives(evolve(seed, layTrack(corners)), fresh)
        console.log(`seed ${seed}, bred on ${name}: ${passed} of ${EXAM_ROADS} roads it never saw`)
    }
}

/** E8.2's own schedule: the demonstrator at three times speed, then copies at twice, four lessons a step throughout. */
function slipsExam(): void {
    const seed = Number.parseInt(process.argv[3] ?? '1', 10)
    const knockM = 3
    const room = new Classroom(layTrack(OPENING_CORNERS), seed, createRng(seed))
    const hands = new Float32Array(2)
    let done = false
    for (let step = 0; !done; step++) {
        steadyHand(room.track, room.you, hands)
        done = room.driveYou(hands[0] ?? 0, hands[1] ?? 0)
        if (step % 3 === 2) {
            room.teach(4, false)
        }
    }
    room.newRound(knockM)
    for (const slips of [false, true]) {
        const lasted: number[] = []
        const misses: string[] = []
        for (let round = 0; round < 4; round++) {
            for (const before = room.rounds; room.rounds === before;) {
                room.stepCopies(knockM)
                room.stepCopies(knockM)
                room.teach(4, slips)
            }
            lasted.push(room.lasted)
            misses.push((Math.sqrt(room.mistake / 2) * 50).toFixed(1))
        }
        console.log(
            `seed ${seed}, slips ${slips ? 'on ' : 'off'}: ${lasted.join(', ')} of 100; misses ${misses.join(', ')} %`,
        )
    }
}

/** The same road the other way round, so that its left bends are right bends. */
function turnedRound(track: Track): Track {
    const back: number[] = []
    for (let i = track.corners.length - 2; i >= 0; i -= 2) {
        back.push(track.corners[i] ?? 0, track.corners[i + 1] ?? 0)
    }
    return layTrack(back)
}

const WALL_PRACTICE = 4
const WALL_EXAM = 12

/** The first roads of a seed, every other one turned round, or nearly all of them would ask for the same turn first. */
function bothWays(seed: number, count: number): Track[] {
    return roads(seed, count).map((track, i) => (i % 2 === 0 ? track : turnedRound(track)))
}

/** The same as lines of a file. */
function roadLines(seed: number, count: number): string {
    return bothWays(seed, count)
        .map((track) => `    '${encodeCorners(track.corners)}',\n`)
        .join('')
}

/** E8.3's roads: the first of each kind, in the order they come, every other one turned round. None was picked. */
function writeWall(): void {
    const text =
        `/**\n * Written by \`node tools/referee/src/roads.ts wall\`; do not edit. Random roads from two seeds, ` +
        `so that no road is in\n * both lists, in the order they came: none was picked. ` +
        `Every other one runs the other way round.\n */\n` +
        `export const PRACTICE_ROADS = [\n${roadLines(SCHOOL_SEED, WALL_PRACTICE)}]\n\n` +
        `export const EXAM_ROADS = [\n${roadLines(EXAM_SEED, WALL_EXAM)}]\n`
    writeFileSync(`${root}exhibits/oval-champion/src/roads.ts`, text)
}

/** E8.3 from the oval to many roads: how many exam roads the champion of each generation passed. */
function championExam(): void {
    const seed = Number.parseInt(process.argv[3] ?? '1', 10)
    const school = new School(seed, [layTrack(OVAL_CORNERS)], roadsFrom(WALL_ROADS))
    const history: string[] = []
    let carSteps = 0
    const until = (generations: number): void => {
        while (school.generation < generations) {
            const { generation } = school
            while (school.generation === generation) {
                school.advance(CAR_STEPS, MOST_STEPS)
                carSteps += 1
            }
            history.push(`${school.passed}`)
        }
    }
    until(6)
    const oval = `practice ${Math.round(school.practiceScore * 100)}%, exam ${history.join(' ')}`
    const ovalS = Math.round(carSteps / 60)
    history.length = 0
    school.practiceOn(roadsFrom(PRACTICE_ROADS))
    until(14)
    console.log(
        `seed ${seed}: the oval, ${ovalS} s: ${oval}; many roads, ${Math.round(carSteps / 60) - ovalS} s: ` +
            `practice ${Math.round(school.practiceScore * 100)}%, exam ${history.join(' ')}`,
    )
}

/** The same two champions, on roads that nothing about the exhibit was chosen by. */
function freshExam(): void {
    const seed = Number.parseInt(process.argv[3] ?? '1', 10)
    const school = new School(seed, [layTrack(OVAL_CORNERS)], bothWays(FRESH_SEED, FRESH_ROADS))
    const passedAfter = (generations: number): number => {
        while (school.generation < generations) {
            school.advance(CAR_STEPS, MOST_STEPS)
        }
        return school.passed
    }
    const oval = passedAfter(6)
    school.practiceOn(roadsFrom(PRACTICE_ROADS))
    console.log(`seed ${seed}, ${FRESH_ROADS} fresh roads: the oval ${oval}, then many roads ${passedAfter(14)}`)
}

const jobs: Readonly<Record<string, () => void>> = {
    write,
    exam,
    keep,
    evolve: evolveExam,
    slips: slipsExam,
    wall: writeWall,
    champion: championExam,
    fresh: freshExam,
}
const job = jobs[process.argv[2] ?? '']
if (job === undefined) {
    throw new Error('Say write, exam, keep, evolve, slips, wall, champion or fresh')
}
job()
