/**
 * How every picture is asked for: gothic and dark, the hero's flame the only warm thing in it. One style text for all,
 * one palette afterwards, and one picture of each being, which all of its animations start from. That last point is
 * what keeps a being itself from frame to frame.
 *
 * Every number here comes from looking at what came back. Another try at a thing may want other frames.
 */
import type { Area } from '../play/rooms.ts'
import { BACKS, SPRITES, TILESETS } from '../show/sprites.ts'
import type { SpriteName } from '../show/sprites.ts'

/** Said with every being and every thing, word for word. */
export const STYLE =
    'gothic horror, dark muted colors, cold moonlight rim light, 16-bit platform game sprite, full body, side view ' +
    'facing right, plain empty background'

const FAR =
    'pixel art parallax background for a gothic horror platform game, side view, very dark, low contrast, ' +
    'desaturated, empty of characters, no text'

/** What the API has fields of its own for. */
export const LOOK = {
    outline: 'selective outline',
    shading: 'detailed shading',
    detail: 'medium detail',
    view: 'side',
} as const

/**
 * How strongly a picture that something starts from holds it, of 999. The hero starts from a larger try of himself,
 * made smaller (`art-raw/hero-init.png`): asked for at 30 pixels at once, he came back as somebody else each time.
 */
export const INIT_STRENGTH = 150

/** One clip that is paid for, and which of the list's animations are cut from it. */
export interface Take {
    readonly id: string
    readonly action: string
    /** Ends where it began, so that it can go round. */
    readonly loop: boolean
    /** The frames of the clip each animation is made of. Frame 0 is the picture that it started from. */
    readonly gives: Readonly<Record<string, readonly number[]>>
    /** Starts from this frame of another take, and not from the being's one picture. */
    readonly start?: readonly [take: string, frame: number]
    /** Each frame is put on its lowest pixel, for what leaves the ground in the clip. The game does the leaving. */
    readonly feet?: true
}

const ALL = [0, 1, 2, 3, 4, 5, 6, 7]

export const TAKES: Partial<Record<SpriteName, readonly Take[]>> = {
    hero: [
        {
            id: 'idle',
            action: 'stands still breathing slowly, coat and head flame sway gently',
            loop: true,
            gives: { stand: ALL },
        },
        {
            id: 'run',
            action: 'runs fast in place facing right, legs striding, long coat streaming behind, sword held back',
            loop: true,
            gives: { run: [2, 3, 4, 5, 6, 7] },
        },
        {
            id: 'leap',
            action: 'crouches and leaps straight up, coat flaring, then falls down with coat billowing upward',
            loop: false,
            gives: {},
        },
        {
            id: 'rise',
            action: 'rises upward through the air, coat tails fluttering down below him',
            loop: true,
            gives: { rise: [1, 2, 3, 4, 5, 6] },
            start: ['leap', 4],
            feet: true,
        },
        {
            id: 'fall',
            action: 'falls through the air, coat tails billowing up behind him',
            loop: true,
            gives: { fall: [1, 2, 3, 4, 5, 6] },
            start: ['leap', 5],
            feet: true,
        },
        {
            id: 'dash',
            action: 'lunges forward low to the right in a fast dash, body leaning far forward, coat streaming behind',
            loop: false,
            gives: { dash: [3, 4, 5, 6] },
        },
        {
            id: 'slash',
            action:
                'raises the sword behind his head, then slashes down hard in front of him to the right, sword ends ' +
                'low and forward',
            loop: false,
            gives: { strike: [3, 5, 6, 7, 8] },
        },
        {
            id: 'hurt',
            action: 'is struck and thrown backward, bent over in pain, head snapped back',
            loop: false,
            gives: { hurt: [3, 4, 5] },
        },
        {
            id: 'die',
            action: 'collapses to his knees and melts into a puddle of white wax, flame goes out',
            loop: false,
            gives: { die: [2, 3, 4, 5, 6, 7, 8] },
        },
    ],
    cobble: [
        {
            id: 'walk',
            action: 'prowls forward in place, each of its four legs steps high and far, shoulders rolling',
            loop: true,
            gives: { walk: ALL },
        },
        {
            id: 'charge',
            action:
                'gallops in place at full speed like a bull, all four legs stretching out and gathering, ' +
                'horns lowered',
            loop: true,
            gives: { rush: [2, 3, 4, 5, 6, 7] },
        },
        {
            id: 'rear',
            action: 'rises up on its hind legs with both wings spread wide open and roars',
            loop: false,
            gives: { warn: [1, 2, 3, 4, 5, 6] },
        },
        {
            id: 'rest',
            action: 'crashes down, collapses flat on its belly with wings limp and tongue out, dazed',
            loop: false,
            gives: { rest: [2, 3, 4, 5, 6, 7, 8] },
        },
    ],
    flitch: [
        {
            id: 'fly',
            action: 'flaps its ragged wings fast, hovering in place facing right',
            loop: true,
            gives: { fly: ALL },
        },
        {
            id: 'dive',
            action: 'throws its wings up high, opens its jaw, then folds the wings back and dives to the right',
            loop: false,
            gives: { warn: [1, 2, 3, 4], dive: [6, 7, 8] },
        },
    ],
    spoutling: [
        {
            id: 'sit',
            action: 'breathes slowly, eye glow pulses, jaw moves a little',
            loop: true,
            gives: { sit: ALL },
        },
        {
            id: 'spit',
            action: 'rears back swelling, then thrusts forward with jaws wide open and spits pink glowing fire',
            loop: false,
            gives: { warn: [1, 2, 3, 4], spit: [5, 6, 7] },
        },
    ],
    douser: [
        {
            id: 'pace',
            action:
                'marches in place, lifts one knee high and stamps the boot down, then lifts the other knee high and ' +
                'stamps, shoulders swaying, side to side',
            loop: true,
            gives: { pace: ALL },
        },
        {
            id: 'leap',
            action: 'crouches deep, then leaps straight up into the air with arms raised and robe flying',
            loop: false,
            gives: { crouch: [2, 3, 4], air: [6, 7, 8] },
            feet: true,
        },
        {
            id: 'rush',
            action:
                'turns to the right, bends forward until the bell head points right, ' +
                'and runs right with huge strides',
            loop: false,
            gives: { rush: [6, 7, 8] },
        },
        {
            id: 'stun',
            action: 'falls to one knee, arms hanging, bell head bowed, the pink light in the slit fading out',
            loop: false,
            gives: { stun: [3, 4, 5, 6, 7, 8] },
        },
        {
            id: 'draw',
            action: 'leans back and raises both arms high as if pulling in all the air, robe streaming',
            loop: false,
            gives: { draw: [3, 4, 5, 6, 7, 8] },
        },
    ],
    power: [
        {
            id: 'burn',
            action: 'the flame on the altar flickers, the altar does not move',
            loop: true,
            gives: { stand: ALL },
        },
    ],
}

export type Job =
    | { readonly kind: 'base'; readonly id: string; readonly name: SpriteName }
    | { readonly kind: 'take'; readonly id: string; readonly name: SpriteName; readonly take: Take }
    | { readonly kind: 'tiles'; readonly id: string; readonly area: Area }
    | { readonly kind: 'back'; readonly id: string; readonly area: Area }

const NAMES = Object.keys(SPRITES).filter((name): name is SpriteName => name in SPRITES)
const AREAS: readonly Area[] = ['sill', 'cistern', 'kiln']

/** In the order in which they answer most: who they are, then the ground, then how they move. */
export const JOBS: readonly Job[] = [
    ...NAMES.map((name): Job => ({ kind: 'base', id: name, name })),
    ...AREAS.map((it): Job => ({ kind: 'tiles', id: `tiles/${it}`, area: it })),
    ...AREAS.map((it): Job => ({ kind: 'back', id: `back/${it}`, area: it })),
    ...NAMES.flatMap((name) =>
        (TAKES[name] ?? []).map((take): Job => ({ kind: 'take', id: `${name}/${take.id}`, name, take })),
    ),
]

export const CLIP_FRAMES = 8

/** Generations a job costs, as measured: a clip 3, anything else 1. In dollars about 0.014 to 0.02, and 0.006. */
export function priceOf(job: Job): number {
    return job.kind === 'take' ? 3 : 1
}

export function wordsFor(name: SpriteName): string {
    return `${SPRITES[name].what}, ${STYLE}`
}

export function backWords(area: Area): string {
    return `${BACKS[area].what}, ${FAR}`
}

export function tilesRequest(name: Area): Readonly<Record<string, unknown>> {
    const { what, edge } = TILESETS[name]
    return {
        lower_description: what,
        transition_description: edge,
        transition_size: 0.25,
        tile_size: { width: 16, height: 16 },
        mode: 'standard',
        outline: LOOK.outline,
        shading: LOOK.shading,
        detail: LOOK.detail,
    }
}
