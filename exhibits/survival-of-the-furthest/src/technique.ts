/**
 * E8.1 Survival of the Furthest: learning with nobody to copy.
 *
 * A driver is a small network (`packages/sim/src/brain.ts`): 90 numbers, its weights, that turn what it senses into
 * steering. A crowd of drivers is one long array with 90 numbers a driver. This page is all the learning there is:
 *
 *   let every driver drive until it leaves the road
 *   the next crowd is copies of the drivers who got furthest, with every weight changed a little
 *   again
 *
 * Nothing here looks inside a driver, knows what steering is, or says what a good driver would have done. It only
 * asks how far each one got. `breed-gpu.tsl.ts` is this same page as a compute shader, for a crowd of thousands.
 */
import { hashCell } from '@cutaway/core'
import { WEIGHTS, bell } from '@cutaway/sim'

/** Everything there is to know about a crowd of drivers, one row a driver. */
export interface Crowd {
    readonly drivers: number
    /** 90 numbers a driver. */
    readonly weights: Float32Array
    /** How far each driver got, in tenths of a meter, as whole numbers so that every device compares them alike. */
    readonly scores: Uint32Array
    /** Which driver of the first generation each is descended from. Only for coloring: breeding never reads it. */
    readonly families: Uint32Array
}

export function createCrowd(drivers: number): Crowd {
    return {
        drivers,
        weights: new Float32Array(drivers * WEIGHTS),
        scores: new Uint32Array(drivers),
        families: new Uint32Array(drivers),
    }
}

/** The first generation knows nothing: every weight is a random number. Each driver founds a family. */
export function firstGeneration(seed: number, crowd: Crowd): void {
    for (let driver = 0; driver < crowd.drivers; driver++) {
        crowd.families[driver] = driver
        for (let w = 0; w < WEIGHTS; w++) {
            crowd.weights[driver * WEIGHTS + w] = bell(seed, 0, driver, w)
        }
    }
}

/** How many drivers are drawn for each child; the best of them is the parent. */
export const CONTEST = 12

/**
 * Who is this child's parent? Draw a few drivers at random and take the one that got furthest. Nobody has to sort
 * the crowd, so every child can choose at the same time, which is why this suits a GPU. With `choosy` off the
 * first one drawn is the parent, good or bad: children still differ from parents, and nothing is ever learned.
 */
export function pickParent(seed: number, generation: number, child: number, crowd: Crowd, choosy: boolean): number {
    const { scores, drivers } = crowd
    const draw = (n: number): number => hashCell(hashCell(seed, generation, child), n, 1) % drivers
    const contest = choosy ? CONTEST : 1
    let parent = draw(0)
    for (let n = 1; n < contest; n++) {
        const rival = draw(n)
        if ((scores[rival] ?? 0) > (scores[parent] ?? 0)) {
            parent = rival
        }
    }
    return parent
}

/** The driver with the best score; the first of them if several tie. */
export function champion(crowd: Crowd): number {
    const { scores, drivers } = crowd
    let best = 0
    for (let driver = 1; driver < drivers; driver++) {
        if ((scores[driver] ?? 0) > (scores[best] ?? 0)) {
            best = driver
        }
    }
    return best
}

/**
 * The next generation. Driver 0 is the champion, unchanged, so the best can never be lost. Every other driver is
 * a copy of its parent with each weight moved a little at random. `change` is how much: at 0 every child is a
 * copy and nothing new is ever tried; too high and nothing good survives being copied.
 */
export function breed(
    seed: number,
    generation: number,
    parents: Crowd,
    change: number,
    choosy: boolean,
    children: Crowd,
): void {
    for (let child = 0; child < parents.drivers; child++) {
        const crowned = child === 0 && choosy
        const parent = crowned ? champion(parents) : pickParent(seed, generation, child, parents, choosy)
        children.families[child] = parents.families[parent] ?? 0
        for (let w = 0; w < WEIGHTS; w++) {
            const moved = crowned ? 0 : change * bell(seed, generation, child, w)
            children.weights[child * WEIGHTS + w] = (parents.weights[parent * WEIGHTS + w] ?? 0) + moved
        }
    }
}
