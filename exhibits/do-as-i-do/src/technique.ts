/**
 * E8.2 Do As I Do: learning by copying a teacher.
 *
 * The student is a small network (`packages/sim/src/brain.ts`): 90 numbers, its weights, that turn what a car senses
 * into steering. An example is one glance at the road and what the teacher did about it. For each example:
 *
 *   think      what would the student have done?
 *   blame      how much, and which way, is each weight to blame for the difference?
 *   nudge      move every weight a little against its blame
 *
 * Working out the blame is called backpropagation. PyTorch does it for you; here it is written out, and
 * `tools/referee` checks every number of it against PyTorch's.
 */
import { HIDDEN, INPUTS, OUTPUTS, OUTPUT_AT, WEIGHTS, bell, layer } from '@cutaway/sim'

/** Numbers in one example: what the car sensed, then what the teacher did. */
export const EXAMPLE = INPUTS + OUTPUTS

/** Room for one driver learning by example. Doubles: a sum of many small numbers loses the small ones in floats. */
export interface Learner {
    readonly weights: Float32Array
    /** The blame of each weight, added up over the examples of one lesson. */
    readonly blame: Float64Array
    /** Adam's two memories of each weight's blame: its average, and the average of its square. */
    readonly average: Float64Array
    readonly square: Float64Array
    lessons: number
}

export function createLearner(seed: number): Learner {
    const weights = new Float32Array(WEIGHTS)
    for (let w = 0; w < WEIGHTS; w++) {
        weights[w] = 0.4 * bell(seed, 0, 0, w)
    }
    return {
        weights,
        blame: new Float64Array(WEIGHTS),
        average: new Float64Array(WEIGHTS),
        square: new Float64Array(WEIGHTS),
        lessons: 0,
    }
}

const hidden = new Float64Array(HIDDEN)
const action = new Float64Array(OUTPUTS)
const senses = new Float64Array(INPUTS)
const hiddenBlame = new Float64Array(HIDDEN)

/**
 * One example: these senses, and what the teacher did. Returns the mistake, squared, and adds every weight's share
 * of it to `learner.blame`. The mistake is walked backwards through the thought:
 *
 *   a weight's blame = the blame of the neuron it feeds, times the number it carried
 *
 * so a weight that carried nothing is blamed for nothing. `1 - a * a` is the slope of the squash: a neuron already
 * pushed hard against -1 or 1 hardly moves, so little blame passes through it.
 */
export function blame(learner: Learner, examples: Float32Array, at: number): number {
    const { weights } = learner
    for (let i = 0; i < INPUTS; i++) {
        senses[i] = examples[at + i] ?? 0
    }
    layer(weights, 0, senses, hidden)
    layer(weights, OUTPUT_AT, hidden, action)

    let mistake = 0
    hiddenBlame.fill(0)
    for (let k = 0; k < OUTPUTS; k++) {
        const a = action[k] ?? 0
        const wrong = a - (examples[at + INPUTS + k] ?? 0)
        mistake += wrong * wrong
        const neuron = 2 * wrong * (1 - a * a)
        const row = OUTPUT_AT + k * (HIDDEN + 1)
        for (let j = 0; j < HIDDEN; j++) {
            learner.blame[row + j] = (learner.blame[row + j] ?? 0) + neuron * (hidden[j] ?? 0)
            hiddenBlame[j] = (hiddenBlame[j] ?? 0) + neuron * (weights[row + j] ?? 0)
        }
        learner.blame[row + HIDDEN] = (learner.blame[row + HIDDEN] ?? 0) + neuron
    }
    for (let j = 0; j < HIDDEN; j++) {
        const h = hidden[j] ?? 0
        const neuron = (hiddenBlame[j] ?? 0) * (1 - h * h)
        const row = j * (INPUTS + 1)
        for (let i = 0; i < INPUTS; i++) {
            learner.blame[row + i] = (learner.blame[row + i] ?? 0) + neuron * (senses[i] ?? 0)
        }
        learner.blame[row + INPUTS] = (learner.blame[row + INPUTS] ?? 0) + neuron
    }
    return mistake
}

/**
 * A small step for every weight, against its blame. This is Adam, the usual rule: it steps by the running average
 * of a weight's blame, divided by how large that blame usually is, so that every weight moves at about the same
 * pace. The two `warm` divisions make up for both averages having started at zero.
 */
export function nudge(learner: Learner, examples: number, pace: number): void {
    const { weights, average, square } = learner
    learner.lessons += 1
    const warmAverage = 1 - 0.9 ** learner.lessons
    const warmSquare = 1 - 0.999 ** learner.lessons
    for (let w = 0; w < WEIGHTS; w++) {
        const b = (learner.blame[w] ?? 0) / examples
        average[w] = 0.9 * (average[w] ?? 0) + 0.1 * b
        square[w] = 0.999 * (square[w] ?? 0) + 0.001 * b * b
        const usual = Math.sqrt((square[w] ?? 0) / warmSquare) + 1e-8
        weights[w] = (weights[w] ?? 0) - (pace * ((average[w] ?? 0) / warmAverage)) / usual
        learner.blame[w] = 0
    }
}
