import { lerp } from '../core/rng.ts'
import type { Looks } from '../looks/looks.ts'
import type { Move, MoveId } from './acting.ts'
import type { Build, FaceSizes, Figure, Frame, Life } from './frame.ts'
import { v3 } from './frame.ts'
import type { Kit } from './parts.ts'
import type { Channel } from './pose.ts'

/** What a body plan is. Each has a file in `plans/`. `docs/creatures.md` lists the other places that name a plan. */
export interface Plan {
    /** Where the bones are and how the clay sits on them, up to the neck. The head is in `head.ts`. */
    build: (made: Made) => Bones
    manner: Manner
    figure: Omit<Figure, 'face'> & { face?: Partial<FaceSizes> }
    /**
     * What only this plan has on it: a shell, a lid, a pair of socks. It sits on finished skin, so it adds no clay.
     * A part that trails hangs from the chains of bones in `Bones.skirts`.
     */
    addParts?: (kit: Kit) => void
    /** The moves it makes in its own way. Every other move is the one that all share. */
    moves?: Partial<Record<MoveId, Move>>
}

/**
 * How a plan carries itself: what the same pose and the same walk mean on a loaf, a heron, or a frog.
 * A gait reads the fields that it has a use for. `swim` has no steps, so of the walk it takes `waddle` only.
 */
export interface Manner {
    /** How it moves from place to place. `gaits.ts` has them all. */
    gait: 'step' | 'swim' | 'roll' | 'inch' | 'flit' | 'slide'
    /** It stays above the ground, so a slope does not tilt it. */
    airborne: boolean
    upright: boolean
    /** A walk, meters a second for a grown one. */
    speedM: number
    turnRadS: number
    /** Part of a cycle that a foot stays on the ground. */
    duty: number
    /** How far the body goes over a planted foot, in hip heights. */
    travel: number
    /** How high a foot goes, in leg lengths. */
    lift: number
    /** Of the walk: up and down in body heights, and radians of lean, nod, and twist. */
    bob: number
    waddle: number
    nod: number
    twist: number
    /** A wave that runs down a long back, radians a joint. */
    wave: number
    /** Both front feet, then both back feet. */
    bounds: boolean
    /** How much of a pitch is in the hips and not in the back. */
    hips: number
    /** How far the head turns before the body has to help. */
    headTurnRad: number
    /** Mouth to the ground, before it is measured on the real body. Neck and head against the horizon. */
    bow: { crouch: number; pitch: number; neck: number; head: number }
    /** Sitting: feet go forward, in leg lengths. The drop is measured. */
    sitFeet: number
    /** How far ahead its mouth comes down, as a part of how far ahead it is when it stands. */
    reach: number
    /** The neck reaches ahead with each step, in head sizes, as a hen's does. */
    headBob: number
    /** What its arms or wings do while it walks. */
    arms: 'none' | 'swing' | 'flap'
    /** How it hides. One that does not say cannot. */
    tuck?: Tuck
    /** How much of a bend each joint of the back takes, from the hips to the chest. All the same without this. */
    bends?: number[]
    /** What `arch` does to each joint of the back. The numbers add up to 0, so that the chest stays level. */
    arch?: number[]
    /** Radians the front comes up when one without legs sits. */
    rears?: number
    /** Something on it is loose, and opens and shuts with each step. */
    rattle?: number
    /** How it holds its face and itself when nothing has happened yet. */
    mien?: Partial<Record<Channel, number>>
    /** What it scratches itself with. */
    scratch: 'hand' | 'foot'
}

/** Radians that the slopes of an inching body stand at: stretched out, drawn together, and as it is built. */
export const ARCH = [0.22, 1.2] as const
export const ARCH_REST = 0.8

export interface Tuck {
    /** Part of their length that arms and legs lose. */
    limbs: number
    /** Where the head goes, in skull radii: ahead and up. */
    head: [number, number]
    /** Part of its size that the head loses. */
    small: number
    /** Part of it, from the feet to the crown, that goes into the ground. */
    sink: number
    /** Part of the way back to its middle that the chest and the neck go. */
    draw?: number
    /** Radians that each joint of the back curls down and to the side. */
    curl: [number, number]
}

/** An ordinary walk. A plan says where it differs. */
export const WALK = {
    gait: 'step',
    airborne: false,
    upright: false,
    turnRadS: 2.6,
    duty: 0.62,
    lift: 0.3,
    twist: 0.03,
    wave: 0,
    bounds: false,
    sitFeet: 0,
    reach: 0.82,
    headBob: 0,
    arms: 'none',
    scratch: 'foot',
} as const

/** What a plan builds. `plans.ts` adds the figure. */
export type Bones = Omit<Frame, 'figure'>

/** What a plan is built from. Everything is in the grown animal's meters; `body.ts` scales it for size and age. */
export interface Made {
    looks: Looks
    life: Life
    b: Build
    root: number
    /** Weight goes to the belly first when it comes and leaves the flanks first when it goes. */
    fat: number
    paunch: number
    lean: number
    bigHead: number
    stubby: number
}

export const NO_SKIRT = { skirts: [], skirtRing: { center: v3(0, 0, 0), radius: 0, fall: 0 } }

/** The usual line of a back: rays from above, from the shoulders (0) to the rump (1). */
export const over =
    (front: number, rear: number, half: number): Frame['backRay'] =>
    (t, across) => ({
        from: v3(across * half * 1.6, 3, lerp(front, rear, t)),
        dir: v3(-across * 0.35, -1, 0),
    })

export const handed = (side: 1 | -1): string => (side > 0 ? 'left' : 'right')
