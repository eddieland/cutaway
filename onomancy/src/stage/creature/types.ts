import type { Group, Object3D, Vector3 } from 'three'

import type { Looks } from '../looks/looks.ts'
import type { Touch } from './touch.ts'

/** What changes about a body over a life. Setting these may rebuild the mesh, so do it rarely. */
export interface BodyState {
    /** 0 hatchling, about 0.35 young, 0.6 prime, 1 very old. */
    age: number
    /** -1 thin, 0 fit, 1 round. */
    girth: number
}

/** How it feels right now, 0 to 1 each. The face, ears, posture and tail show it at once. */
export interface Feeling {
    joy: number
    fear: number
    anger: number
    sad: number
    tired: number
    /** Mud on the coat. */
    dirt: number
}

/** What a person does while they talk. */
export type FolkActionId = 'talk' | 'wave' | 'point' | 'shrug' | 'nod' | 'hips' | 'write'

/** Things it can be told to do once. Every plan can do every one, and some of them look silly on some plans. */
export type ActionId =
    | FolkActionId
    // everyday
    | 'greet'
    | 'eat'
    | 'refuse'
    | 'nap'
    | 'wake'
    | 'shake'
    | 'sniff'
    | 'dig'
    | 'play'
    | 'dance'
    | 'sulk'
    | 'startle'
    | 'nuzzle'
    | 'yawn'
    | 'scratch'
    | 'proud'
    | 'cower'
    // when somebody pokes it, and what it does to itself
    | 'notice'
    | 'giggle'
    | 'miffed'
    | 'plonk'
    | 'more'
    | 'stumble'
    | 'squint'
    // work
    | 'haul'
    | 'leap'
    | 'ponder'
    | 'balance'
    | 'brace'
    // sparring
    | 'rush'
    | 'slam'
    | 'trick'
    | 'guard'
    | 'dodge'
    | 'taunt'
    | 'hit'
    | 'fall'
    | 'win'

/** A living, moving animal in the scene. +z is forward, feet on y = 0, meters. A grown one is about 1.2 to 2 tall. */
export interface Creature {
    looks: Looks
    root: Group
    /** Current size, for cameras and for keeping apart. */
    heightM: number
    radiusM: number
    /** Where the face is, world space, updated each frame. For the camera and for speech marks. */
    face: Vector3
    setBody: (body: BodyState) => void
    feel: (feeling: Partial<Feeling>) => void
    /** Look at a point in the world, or null for wherever it likes. */
    lookAt: (target: Vector3 | null) => void
    /** Walk there. `pace` 0.5 a wander, 1 a walk, 2 a run. Resolves nothing: read `moving`. */
    walkTo: (x: number, z: number, pace?: number) => void
    stop: () => void
    /** Turn on the spot to a heading in radians (0 is +z). */
    turnTo: (headingRad: number) => void
    moving: boolean
    /** Plays an action and returns its length in seconds. A new action takes over smoothly. */
    act: (action: ActionId) => number
    acting: ActionId | null
    /** Hooks for sound and dust. */
    onStep: ((foot: number, weight: number) => void) | null
    onVoice: ((kind: VoiceKind, strength: number) => void) | null
    /** Something to hold in the mouth, or null. */
    carry: (thing: Object3D | null) => void
    /** Something on its head, or null. */
    wear: (thing: Object3D | null) => void
    /** A hand on it: `touch.ts`. */
    touched: Touch
    /** How it feels at this moment, and not how it was told to feel. */
    readonly feeling: Readonly<Feeling>
    /** Lies down with its eyes shut, from a `nap` until it wakes. */
    readonly asleep: boolean
    /** A small knock. It breaks off nothing that the animal does. */
    nudge: () => void
    update: (dtS: number) => void
    dispose: () => void
}

export type VoiceKind = 'hello' | 'happy' | 'grumble' | 'yelp' | 'roar' | 'sigh' | 'ask' | 'snore' | 'munch' | 'purr'
