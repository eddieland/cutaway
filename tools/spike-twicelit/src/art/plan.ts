import type { Area } from '../play/rooms.ts'
/**
 * How every picture is asked for. One style text for all, one palette, and one hero: every other being is made with
 * the hero as its picture of the style, and every animation starts from the one picture of its being.
 *
 * Few frames on purpose. What squash, tilt, dust and light can say is left to `scene.ts`, and an animation nobody
 * made is drawn from the being's one picture.
 */
import type { Color } from '../show/palette.ts'
import { SPRITES, TILESETS } from '../show/sprites.ts'
import type { SpriteName, SpriteSpec } from '../show/sprites.ts'

/** Said with every picture, word for word. */
export const STYLE =
    'side view sprite for a small dark platform game, plump simple shapes, thick outline, flat colors, few details, ' +
    'soft light from above'

/** What the API has fields of its own for. */
export const LOOK = {
    outline: 'single color black outline',
    shading: 'basic shading',
    detail: 'low detail',
    view: 'side',
} as const

/** How strongly the hero's picture pulls the others toward it, of 100. */
export const STYLE_STRENGTH = 40

/** One animation that is paid for, and which of the list's animations are cut from it. */
export interface Take {
    readonly id: string
    readonly action: string
    /** Ends where it began, so that it can go round. */
    readonly loop: boolean
    /** Frames of the list, each given as how far through the clip it is, from 0 to 1. */
    readonly gives: Readonly<Record<string, readonly number[]>>
    /** Keep the first picture above this row, and take only what is under it from the clip. */
    readonly hold?: number
}

/** A whole cycle in four frames. */
const ROUND = [0.05, 0.3, 0.55, 0.8]

export const TAKES: Partial<Record<SpriteName, readonly Take[]>> = {
    hero: [
        {
            id: 'run',
            action: 'runs in place facing right, short quick steps, the body stays upright and does not change',
            loop: true,
            gives: { run: ROUND },
            hold: 25,
        },
        {
            id: 'leap',
            action: 'leaps straight up with legs tucked, then falls with legs apart, facing right, stays in the middle',
            loop: false,
            gives: { rise: [0.4], fall: [0.8] },
        },
        {
            id: 'strike',
            action: 'swings a short burnt match forward to the right in one fast blow, feet stay in place',
            loop: false,
            gives: { strike: [0.2, 0.5, 0.8], dash: [0.5] },
        },
        {
            id: 'hurt',
            action: 'is struck and thrown back, eyes shut, still facing right',
            loop: false,
            gives: { hurt: [0.5] },
        },
    ],
    cobble: [
        { id: 'walk', action: 'waddles in place facing right', loop: true, gives: { walk: ROUND } },
        {
            id: 'curl',
            action: 'opens its eye wide, draws itself in and curls into a round ball',
            loop: false,
            gives: { warn: [0.3], rush: [0.95] },
        },
    ],
    flitch: [
        { id: 'fly', action: 'flaps its two wings in place, facing right', loop: true, gives: { fly: ROUND } },
        {
            id: 'dive',
            action: 'throws its wings up, then folds them back and dives to the right',
            loop: false,
            gives: { warn: [0.3], dive: [0.9] },
        },
    ],
    spoutling: [
        {
            id: 'spit',
            action: 'swells with full cheeks, then opens its round mouth wide and spits upward',
            loop: false,
            gives: { warn: [0.45], spit: [0.9] },
        },
    ],
    douser: [
        { id: 'pace', action: 'stamps in place slowly, facing right', loop: true, gives: { pace: [0.2, 0.7] } },
        {
            id: 'leap',
            action: 'squats low, then jumps straight up with its feet hanging',
            loop: false,
            gives: { crouch: [0.3], air: [0.9] },
        },
    ],
}

const area = (name: Area): Color[] => [`${name}0`, `${name}1`, `${name}2`, `${name}3`, `${name}4`]
const PLAIN: readonly Color[] = ['ink', 'pitch', 'iron', 'stone', 'bone']

/**
 * The colors each picture is reduced to. The two rules of the palette hold here too: only what hurts has pink in it,
 * and only the hero and what helps is warm.
 */
export const COLORS: Readonly<Record<SpriteName | Area, readonly Color[]>> = {
    hero: [...PLAIN, 'wax', 'kiln3', 'kiln2'],
    cobble: [...PLAIN, 'harm1', 'harm2'],
    flitch: [...PLAIN, 'harm1', 'harm2'],
    spoutling: ['ink', 'pitch', ...area('kiln'), 'harm1', 'harm2'],
    douser: [...PLAIN, 'harm0', 'harm1', 'harm2'],
    drop: ['ink', 'harm0', 'harm1', 'harm2'],
    sconce: [...PLAIN, 'wax'],
    bead: ['ink', 'light0', 'light1', 'light2', 'light3', 'light4'],
    power: [...PLAIN, 'wax', 'light0', 'light1', 'light2', 'light3', 'light4'],
    lever: PLAIN,
    lamp: [...PLAIN, ...area('sill')],
    sill: ['ink', ...area('sill')],
    cistern: ['ink', ...area('cistern')],
    kiln: ['ink', ...area('kiln')],
}

export type Job =
    | { readonly kind: 'base'; readonly id: string; readonly name: SpriteName }
    | { readonly kind: 'take'; readonly id: string; readonly name: SpriteName; readonly take: Take }
    | { readonly kind: 'tiles'; readonly id: string; readonly area: Area }

const NAMES = Object.keys(SPRITES).filter((name): name is SpriteName => name in SPRITES)
const AREAS: readonly Area[] = ['sill', 'cistern', 'kiln']

/** In the order in which they answer most: who they are, then the ground, then how they move. */
export const JOBS: readonly Job[] = [
    ...NAMES.map((name): Job => ({ kind: 'base', id: name, name })),
    ...AREAS.map((it): Job => ({ kind: 'tiles', id: `tiles/${it}`, area: it })),
    ...NAMES.flatMap((name) =>
        (TAKES[name] ?? []).map((take): Job => ({ kind: 'take', id: `${name}/${take.id}`, name, take })),
    ),
]

/** Do a hero, two creatures and one set of tiles look like one game? */
export const TRIAL: readonly string[] = [
    'hero',
    'cobble',
    'flitch',
    'tiles/sill',
    'hero/run',
    'cobble/walk',
    'flitch/fly',
]

export const CLIP_FRAMES = 8

/**
 * Generations a job should cost, from the least to the most, by PixelLab's own pages: a picture 1, a set of standard
 * side-view tiles 1, a clip of 8 frames 1 to 3 by its size. What it did cost is kept in the ledger.
 */
export function priceOf(job: Job): readonly [number, number] {
    const size = job.kind === 'take' ? SPRITES[job.name].size[0] : 0
    return size > 32 ? [1, 3] : [1, 1]
}

export function wordsFor(name: SpriteName): string {
    return `${SPRITES[name].what}. ${STYLE}`
}

/** How much of the canvas it should fill, in percent, so that it comes back as tall as the list says. */
export function coverageOf(name: SpriteName): number {
    const { size, tall }: SpriteSpec = SPRITES[name]
    return Math.round((80 * tall * tall) / (size[0] * size[1]))
}

export function tilesRequest(name: Area): Readonly<Record<string, unknown>> {
    const { what, edge } = TILESETS[name]
    return {
        lower_description: `${what}, dark, flat colors, few details, for a small dark platform game`,
        transition_description: edge,
        transition_size: 0.25,
        tile_size: { width: 16, height: 16 },
        mode: 'standard',
        shading: LOOK.shading,
        detail: LOOK.detail,
    }
}
