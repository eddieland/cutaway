/**
 * The tour: a scripted flight in chapters, each stopping on one system of the world with a line of commentary, an
 * instrument that shows it, and the exhibit that taught it. Positions are metres from the square the crowd walks
 * to, y up. Each chapter starts exactly where the one before it ended, so the flight never jumps except when it
 * loops back to the beginning.
 */

export type Instrument = 'none' | 'circle' | 'wipe' | 'full' | 'observer' | 'explode'

type Vec3 = readonly [number, number, number]

export interface Chapter {
    readonly title: string
    readonly line: string
    /** The exhibit that taught this, by catalogue id. */
    readonly exhibit: string
    readonly durationS: number
    readonly instrument: Instrument
    readonly eyeFrom: Vec3
    readonly eyeTo: Vec3
    readonly lookFrom: Vec3
    readonly lookTo: Vec3
}

// Streets run along every 24 m chunk edge; the square is a crossing of two of them, so z = 0 is a street.
export const CHAPTERS: readonly Chapter[] = [
    {
        title: 'Streaming',
        line: 'The city streams in ahead of you, nearest first. There is no loading screen.',
        exhibit: '12-the-conveyor',
        durationS: 13,
        instrument: 'none',
        eyeFrom: [-170, 4.5, 0],
        eyeTo: [-60, 3.5, 0],
        lookFrom: [-110, 2, 0],
        lookTo: [0, 1.5, 0],
    },
    {
        title: 'The tile tree',
        line: 'Toward the horizon, one tile stands in for many, and splits as you near.',
        exhibit: '14-horizon',
        durationS: 12,
        instrument: 'wipe',
        eyeFrom: [-60, 3.5, 0],
        eyeTo: [-130, 150, 90],
        lookFrom: [0, 1.5, 0],
        lookTo: [900, 0, -500],
    },
    {
        title: 'One field for everyone',
        line: 'Eight thousand walkers share one flow field, solved once and read by all.',
        exhibit: '21-flow',
        durationS: 12,
        instrument: 'none',
        eyeFrom: [-130, 150, 90],
        eyeTo: [-24, 30, 40],
        lookFrom: [900, 0, -500],
        lookTo: [0, 0, 0],
    },
    {
        title: 'Poses from a table',
        line: 'Every walker is posed from a table baked into a texture, in one draw.',
        exhibit: '22-crowd',
        durationS: 11,
        instrument: 'circle',
        eyeFrom: [-24, 30, 40],
        eyeTo: [9, 3, 11],
        lookFrom: [0, 0, 0],
        lookTo: [0, 0.3, 0],
    },
    {
        title: 'Culled on the GPU',
        line: 'The GPU tests every walker against the view and draws only the survivors.',
        exhibit: '04-the-sieve',
        durationS: 12,
        instrument: 'observer',
        eyeFrom: [9, 3, 11],
        eyeTo: [30, 9, -20],
        lookFrom: [0, 0.3, 0],
        lookTo: [-14, 0.5, -6],
    },
    {
        title: 'Hidden by the city',
        line: "The city's own depth hides the walkers behind it. Orange were skipped.",
        exhibit: '05-hide-and-seek',
        durationS: 12,
        instrument: 'full',
        eyeFrom: [30, 9, -20],
        eyeTo: [26, 2.5, -40],
        lookFrom: [-14, 0.5, -6],
        lookTo: [-24, 1, 12],
    },
    {
        title: 'Detail by distance',
        line: 'Far walkers become boxes, then nothing at all. From here, nobody can tell.',
        exhibit: '06-far-enough',
        durationS: 12,
        instrument: 'full',
        eyeFrom: [26, 2.5, -40],
        eyeTo: [260, 120, -240],
        lookFrom: [-24, 1, 12],
        lookTo: [0, 0, 0],
    },
    {
        title: 'Where the milliseconds went',
        line: "And this is where this frame's milliseconds went, pass by pass.",
        exhibit: '30-where-the-milliseconds-go',
        durationS: 14,
        instrument: 'explode',
        eyeFrom: [260, 120, -240],
        eyeTo: [250, 130, -210],
        lookFrom: [0, 0, 0],
        lookTo: [0, 0, 0],
    },
]

export const TOUR_S = CHAPTERS.reduce((sum, chapter) => sum + chapter.durationS, 0)

export interface TourPose {
    chapter: number
    /** 0 to 1 through the chapter. */
    t: number
    readonly eye: [number, number, number]
    readonly look: [number, number, number]
}

export function createTourPose(): TourPose {
    return { chapter: 0, t: 0, eye: [0, 0, 0], look: [0, 0, 0] }
}

/** The chapter that starts at or before `timeS`, looping. */
export function chapterAt(timeS: number): { index: number; startS: number } {
    let at = ((timeS % TOUR_S) + TOUR_S) % TOUR_S
    let startS = timeS - at
    for (const [index, chapter] of CHAPTERS.entries()) {
        if (at < chapter.durationS) {
            return { index, startS }
        }
        at -= chapter.durationS
        startS += chapter.durationS
    }
    return { index: 0, startS }
}

/** When chapter `index` starts, in the loop that contains `timeS`. */
export function chapterStartS(index: number, timeS: number): number {
    const loop = Math.floor(timeS / TOUR_S) * TOUR_S
    let startS = loop
    for (let i = 0; i < index; i++) {
        startS += CHAPTERS[i]?.durationS ?? 0
    }
    return startS
}

/** Where the camera is and looks at `timeS` seconds into the tour. Eased in and out of every chapter. */
export function tourAt(timeS: number, out: TourPose): TourPose {
    const { index, startS } = chapterAt(timeS)
    const chapter = CHAPTERS[index] ?? CHAPTERS[0]
    if (chapter === undefined) {
        return out
    }
    const t = Math.min(1, Math.max(0, (timeS - startS) / chapter.durationS))
    const ease = t * t * (3 - 2 * t)
    out.chapter = index
    out.t = t
    for (let k = 0; k < 3; k++) {
        out.eye[k] = (chapter.eyeFrom[k] ?? 0) + ((chapter.eyeTo[k] ?? 0) - (chapter.eyeFrom[k] ?? 0)) * ease
        out.look[k] = (chapter.lookFrom[k] ?? 0) + ((chapter.lookTo[k] ?? 0) - (chapter.lookFrom[k] ?? 0)) * ease
    }
    return out
}
