import { cosSteps, dot, flatLength, sinSteps, stepsFromRadians, vec } from './math.ts'
import type { Vec3 } from './math.ts'
import type { Difficulty } from './settings.ts'
import type { Brush, Plane } from './world.ts'

/**
 * A course is written as the line a good run takes, and the ramps are built under that line. So a wider or steeper
 * ramp never moves the route: it only changes how much room there is around it.
 */
export type Piece =
    | {
          kind: 'ramp'
          name: string
          length: number
          /** The side of the ridge you ride. On the right face you hold A, on the left face D. */
          side: 'left' | 'right'
          /** How far the ramp dips along its length. */
          pitchDeg: number
          /** Total change of heading, to the left when positive. */
          turnDeg: number
          width: number
          faceDeg: number
          /** Said to a new player as they come up to this ramp. */
          hint?: string
      }
    | {
          kind: 'gap'
          length: number
          /** The speed this gap was laid out for. */
          speed: number
      }

export interface CourseSpec {
    id: string
    title: string
    about: string
    startHint: string
    /** Fall from the lip of the start platform to the first ramp. */
    startDrop: number
    pieces: Piece[]
}

export interface LinePoint {
    at: Vec3
    /** Distance along the line, over the ground. */
    s: number
    heading: number
    /** -1 on a left face, 1 on a right face, 0 in the air. */
    side: -1 | 0 | 1
    /** Which section of the course this is in: one ramp and the gap after it. */
    section: number
    /** Below this height here, the run is lost. */
    floor: number
}

export interface Section {
    name: string
    hint: string
    s: number
    spawn: Vec3
    heading: number
    speed: number
}

/** What the scene needs to draw one straight piece of a ramp. */
export interface RampShape {
    name: string
    ridge: [Vec3, Vec3]
    left: [Vec3, Vec3]
    right: [Vec3, Vec3]
    /** The side the line rides. */
    side: -1 | 1
}

/** Open ground: a height for every place. */
export interface Terrain {
    height: (x: number, z: number) => number
    /** The upward normal of the ground at a place. */
    normal: (x: number, z: number, out: Vec3) => void
}

export interface Course {
    spec: Pick<CourseSpec, 'id' | 'title' | 'about' | 'startHint'>
    /** Hills to ski on. Null on a surf course. */
    terrain: Terrain | null
    /** Straying further than this from the line, to the side, counts as a fall. */
    corridor: number
    brushes: Brush[]
    ramps: RampShape[]
    line: LinePoint[]
    sections: Section[]
    spawn: Vec3
    spawnHeading: number
    /** The start platform's lip, from the spawn. The clock starts past it. */
    startZone: number
    length: number
}

const HULL_RADIUS = 16
/** How far down the face the line runs, from ridge (0) to lower edge (1). */
const LINE_AT = 0.42
const SKIRT = 24
const STEP_LENGTH = 160
const LAYOUT_GRAVITY = 800
const PLATFORM = { half: 160, depth: 240, thick: 48 }
const FALL_ALLOWED = 420
const START_GAP = 30
/** Every ramp starts this far under the arc its gap was laid out for: arrive low and you would meet its blunt nose. */
const LANDING_ROOM = 70

const forwardOf = (heading: number): Vec3 => {
    const steps = stepsFromRadians(heading)
    return vec(-sinSteps(steps), 0, -cosSteps(steps))
}
const rightOf = (heading: number): Vec3 => {
    const steps = stepsFromRadians(heading)
    return vec(cosSteps(steps), 0, -sinSteps(steps))
}
const moved = (p: Vec3, along: Vec3, distance: number, rise = 0): Vec3 =>
    vec(p.x + along.x * distance, p.y + rise, p.z + along.z * distance)
const minus = (a: Vec3, b: Vec3): Vec3 => vec(a.x - b.x, a.y - b.y, a.z - b.z)
const cross = (a: Vec3, b: Vec3): Vec3 => vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x)
const tan = (degrees: number): number => {
    const steps = stepsFromRadians((degrees * Math.PI) / 180)
    return sinSteps(steps) / cosSteps(steps)
}

const planeThrough = (point: Vec3, normal: Vec3, kind: Plane['kind'] = 'face'): Plane => {
    const length = Math.sqrt(dot(normal, normal))
    const n = vec(normal.x / length, normal.y / length, normal.z / length)
    return { n, d: n.x * point.x + n.y * point.y + n.z * point.z, kind }
}

const low = (p: Vec3): Vec3 => vec(p.x, p.y - SKIRT, p.z)

const boundsOf = (points: readonly Vec3[]): { min: Vec3; max: Vec3 } => {
    const min = vec(Infinity, Infinity, Infinity)
    const max = vec(-Infinity, -Infinity, -Infinity)
    for (const p of points) {
        min.x = Math.min(min.x, p.x)
        min.y = Math.min(min.y, p.y)
        min.z = Math.min(min.z, p.z)
        max.x = Math.max(max.x, p.x)
        max.y = Math.max(max.y, p.y)
        max.z = Math.max(max.z, p.z)
    }
    return { min, max }
}

export const boxBrush = (name: string, min: Vec3, max: Vec3): Brush => ({
    name,
    kind: 'platform',
    min,
    max,
    planes: [
        planeThrough(max, vec(0, 1, 0)),
        planeThrough(min, vec(0, -1, 0)),
        planeThrough(max, vec(1, 0, 0)),
        planeThrough(min, vec(-1, 0, 0)),
        planeThrough(max, vec(0, 0, 1)),
        planeThrough(min, vec(0, 0, -1)),
    ],
})

interface Joint {
    ridge: Vec3
    /** The heading halfway between the pieces that meet here: the cut faces this way. */
    heading: number
    /** Half the turn at this joint, which stretches the cut. */
    halfTurn: number
}

const rampPiece = (
    name: string,
    from: Joint,
    to: Joint,
    half: number,
    faceDeg: number,
    ends: { first: boolean; last: boolean },
): { brush: Brush; shape: Omit<RampShape, 'side'> } => {
    const drop = half * tan(faceDeg)
    const edge = (joint: Joint, side: -1 | 1): Vec3 => {
        const stretch = 1 / cosSteps(stepsFromRadians(joint.halfTurn))
        return moved(joint.ridge, rightOf(joint.heading), side * half * stretch, -drop)
    }
    const left: [Vec3, Vec3] = [edge(from, -1), edge(to, -1)]
    const right: [Vec3, Vec3] = [edge(from, 1), edge(to, 1)]
    const along = minus(to.ridge, from.ridge)
    const flat = vec(along.x, 0, along.z)
    const outward = cross(flat, vec(0, 1, 0))
    const under = cross(outward, along)
    const { min, max } = boundsOf([from.ridge, to.ridge, ...left, ...right, ...[...left, ...right].map((p) => low(p))])
    const back = forwardOf(from.heading)
    return {
        brush: {
            name,
            kind: 'ramp',
            min,
            max,
            planes: [
                planeThrough(from.ridge, cross(minus(right[0], from.ridge), along)),
                planeThrough(from.ridge, cross(along, minus(left[0], from.ridge))),
                planeThrough(right[0], outward),
                planeThrough(left[0], vec(-outward.x, 0, -outward.z)),
                planeThrough(from.ridge, under),
                planeThrough(low(right[0]), vec(-under.x, -under.y, -under.z)),
                planeThrough(from.ridge, vec(-back.x, 0, -back.z), ends.first ? 'face' : 'seam'),
                planeThrough(to.ridge, forwardOf(to.heading), ends.last ? 'face' : 'seam'),
            ],
        },
        shape: { name, ridge: [from.ridge, to.ridge], left, right },
    }
}

/** How far a run falls across a gap, leaving at a slope and a speed. */
const fallOver = (length: number, speed: number, slope: number): number => {
    const seconds = length / speed
    return length * slope + 0.5 * LAYOUT_GRAVITY * seconds * seconds
}

export const buildCourse = (
    spec: CourseSpec,
    difficulty: Pick<Difficulty, 'rampWidth' | 'rampSteepnessDeg'>,
): Course => {
    const lip = -PLATFORM.depth
    const brushes: Brush[] = [
        boxBrush('start-platform', vec(-PLATFORM.half, -PLATFORM.thick, lip), vec(PLATFORM.half, 0, PLATFORM.half)),
    ]
    const ramps: RampShape[] = []
    const line: LinePoint[] = []
    const sections: Section[] = []
    let cursor = vec(0, 0, lip)
    let heading = 0
    let s = 0
    let slope = 0
    let speed = 420
    let section = 0

    const mark = (at: Vec3, side: LinePoint['side'], drop: number): void => {
        const previous = line.at(-1)
        if (previous !== undefined) {
            const step = minus(at, previous.at)
            s += flatLength(step.x, step.z)
        }
        line.push({ at, s, heading, side, section, floor: at.y - drop - FALL_ALLOWED })
    }

    mark(vec(0, 0, 0), 0, 0)
    mark(cursor, 0, 0)
    cursor = moved(cursor, forwardOf(heading), START_GAP, -spec.startDrop)

    for (const [index, piece] of spec.pieces.entries()) {
        if (piece.kind === 'gap') {
            const fall = fallOver(piece.length, piece.speed, slope)
            const start = cursor
            const parts = Math.max(2, Math.round(piece.length / STEP_LENGTH))
            const next = spec.pieces[index + 1]
            const drop = next?.kind === 'ramp' ? next.width * difficulty.rampWidth * tan(next.faceDeg) : 0
            for (let i = 1; i < parts; i += 1) {
                const t = i / parts
                const y = -fallOver(piece.length * t, piece.speed, slope) - LANDING_ROOM * t
                mark(moved(start, forwardOf(heading), piece.length * t, y), 0, drop)
            }
            cursor = moved(start, forwardOf(heading), piece.length, -fall - LANDING_ROOM)
            ;({ speed } = piece)
            continue
        }
        const side = piece.side === 'right' ? 1 : -1
        const half = piece.width * difficulty.rampWidth
        const faceDeg = Math.max(47, piece.faceDeg + difficulty.rampSteepnessDeg)
        const slant = tan(faceDeg)
        const inset = half * LINE_AT
        const drop = half * slant
        slope = tan(piece.pitchDeg)
        section = sections.length
        sections.push({
            name: piece.name,
            hint: piece.hint ?? '',
            s: s + (index === 0 ? START_GAP : 1),
            spawn: moved(cursor, forwardOf(heading), 40, 50),
            heading,
            speed,
        })
        const count = piece.turnDeg === 0 ? 1 : Math.max(2, Math.ceil(piece.length / STEP_LENGTH))
        const turn = ((piece.turnDeg / count) * Math.PI) / 180
        const joints: Joint[] = []
        // The hull's foot is round, so its middle rides this far above the face.
        const lift = HULL_RADIUS * slant
        let ridge = moved(cursor, rightOf(heading), -side * inset, inset * slant - lift)
        for (let i = 0; i <= count; i += 1) {
            const before = i === 0 ? heading : heading + turn * (i - 1)
            const after = i === count ? before : heading + turn * i
            const at = i === 0 ? heading : (before + after) / 2
            joints.push({ ridge, heading: at, halfTurn: i === 0 ? 0 : (after - before) / 2 })
            ridge = moved(ridge, forwardOf(after), piece.length / count, (-piece.length / count) * slope)
        }
        for (let i = 0; i < count; i += 1) {
            const from = joints[i]
            const to = joints[i + 1]
            if (from === undefined || to === undefined) {
                continue
            }
            const made = rampPiece(piece.name, from, to, half, faceDeg, { first: i === 0, last: i === count - 1 })
            brushes.push(made.brush)
            ramps.push({ ...made.shape, side })
            const steps = count === 1 ? Math.ceil(piece.length / STEP_LENGTH) : 1
            for (let j = i === 0 ? 0 : 1; j <= steps; j += 1) {
                const t = j / steps
                const a = moved(from.ridge, rightOf(from.heading), side * inset, lift - inset * slant)
                const b = moved(to.ridge, rightOf(to.heading), side * inset, lift - inset * slant)
                heading = from.heading + (to.heading - from.heading) * t
                mark(vec(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t), side, drop)
            }
        }
        cursor = line.at(-1)?.at ?? cursor
    }
    return {
        spec,
        terrain: null,
        corridor: Infinity,
        brushes,
        ramps,
        line,
        sections,
        spawn: vec(0, 1, 60),
        spawnHeading: 0,
        startZone: -lip,
        length: s,
    }
}

/** Follow a run along the line: the index of the line's piece the player is beside, never going back. */
export const advanceAlong = (line: readonly LinePoint[], at: Vec3, from: number): number => {
    let index = from
    while (index + 2 < line.length) {
        const next = line[index + 1]
        if (next === undefined) {
            break
        }
        const f = forwardOf(next.heading)
        if ((at.x - next.at.x) * f.x + (at.z - next.at.z) * f.z < 0) {
            break
        }
        index += 1
    }
    return index
}
