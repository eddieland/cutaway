/**
 * The list of everything that has a look: its size, where it stands, and its frames. The game asks for a name from
 * this list and nothing else (`looks.ts`). A name with a picture in `public/art/` is drawn from the picture, any other
 * as its plain shape, so the shapes can be replaced one by one. `src/art/plan.ts` says how each picture is asked for.
 *
 * People and creatures are all made at one size, `BEING`, so that their pixels and outlines agree. Only the Douser is
 * larger, on purpose.
 */

/** `strip` is how many frames there are, `fps` how fast they go; at 0 the game picks the frame itself. */
export interface Anim {
    readonly frames: number
    readonly fps: number
    /** What happens in it, for the hand or the machine that draws it. */
    readonly does: string
}

export interface SpriteSpec {
    readonly size: readonly [number, number]
    /** The pixel of the frame that stands on the ground, or hangs at the thing's place. */
    readonly anchor: readonly [number, number]
    /** How many pixels high it stands in its frame. The game's boxes are made for this. */
    readonly tall: number
    /** What it is, in words. */
    readonly what: string
    readonly anims: Readonly<Record<string, Anim>>
}

export const BEING = [32, 32] as const
const FEET = [16, 30] as const

export const SPRITES = {
    hero: {
        size: BEING,
        anchor: FEET,
        tall: 20,
        what: 'a small candle person: a plump body of cream wax, two dark dots for eyes, short legs, a black wick',
        anims: {
            stand: { frames: 1, fps: 0, does: 'standing still, facing right' },
            run: { frames: 4, fps: 11, does: 'running to the right, short quick steps' },
            rise: { frames: 1, fps: 0, does: 'leaping up, legs tucked' },
            fall: { frames: 1, fps: 0, does: 'falling, legs apart' },
            dash: { frames: 1, fps: 0, does: 'lunging far forward to the right' },
            strike: { frames: 3, fps: 0, does: 'swinging a short snuffed match forward to the right' },
            hurt: { frames: 1, fps: 0, does: 'knocked back, eyes shut' },
        },
    },
    cobble: {
        size: BEING,
        anchor: FEET,
        tall: 15,
        what: 'a round gray cobblestone creature with one pink eye and two stubby feet',
        anims: {
            walk: { frames: 4, fps: 7, does: 'waddling to the right' },
            warn: { frames: 1, fps: 0, does: 'drawn in on itself, eye wide' },
            rush: { frames: 1, fps: 0, does: 'curled into a ball' },
            rest: { frames: 1, fps: 0, does: 'dizzy, eye half shut' },
        },
    },
    flitch: {
        size: BEING,
        anchor: [16, 22],
        tall: 16,
        what: 'a pale moth-like scrap of ash with two ragged wings and one pink eye',
        anims: {
            fly: { frames: 4, fps: 12, does: 'flapping in place, facing right' },
            warn: { frames: 1, fps: 0, does: 'wings thrown up, about to drop' },
            dive: { frames: 1, fps: 0, does: 'wings folded back, diving to the right' },
        },
    },
    spoutling: {
        size: BEING,
        anchor: FEET,
        tall: 21,
        what: 'a squat clay jug creature rooted in the floor, with a round mouth on top and one pink eye',
        anims: {
            sit: { frames: 2, fps: 2, does: 'breathing slowly' },
            warn: { frames: 1, fps: 0, does: 'swollen, cheeks full' },
            spit: { frames: 1, fps: 0, does: 'mouth wide open, squeezed thin' },
        },
    },
    douser: {
        size: [64, 64],
        anchor: [32, 62],
        tall: 51,
        what: 'a huge iron candle snuffer, a tall bell with a ring on top, one pink eye in a slit, two short iron feet',
        anims: {
            pace: { frames: 2, fps: 4, does: 'stamping slowly to the right' },
            crouch: { frames: 1, fps: 0, does: 'squatting low, about to jump' },
            air: { frames: 1, fps: 0, does: 'in the air, feet hanging, mouth of the bell open' },
            stun: { frames: 1, fps: 0, does: 'sunk down, eye dull' },
            rush: { frames: 1, fps: 0, does: 'tilted far forward, charging to the right' },
        },
    },
    drop: {
        size: [16, 16],
        anchor: [8, 8],
        tall: 10,
        what: 'a round pink drop of something that burns',
        anims: { fly: { frames: 1, fps: 0, does: 'in flight' } },
    },
    sconce: {
        size: BEING,
        anchor: FEET,
        tall: 16,
        what: 'a wrought iron candle stand, knee high, with a stub of candle',
        anims: { stand: { frames: 1, fps: 0, does: 'unlit' } },
    },
    bead: {
        size: [16, 16],
        anchor: [8, 14],
        tall: 11,
        what: 'a glowing bead of amber wax',
        anims: { hang: { frames: 1, fps: 0, does: 'floating' } },
    },
    power: {
        size: BEING,
        anchor: FEET,
        tall: 26,
        what: 'a small stone altar with a tall amber flame in a glass bell',
        anims: { stand: { frames: 1, fps: 0, does: 'burning' } },
    },
    lever: {
        size: [16, 16],
        anchor: [8, 16],
        tall: 13,
        what: 'a short iron lever in a stone base, seen from the side',
        anims: { stand: { frames: 2, fps: 0, does: 'leaning left, then leaning right' } },
    },
    lamp: {
        size: [64, 64],
        anchor: [32, 64],
        tall: 62,
        what: 'a great lighthouse lamp of brass and glass, unlit',
        anims: { stand: { frames: 1, fps: 0, does: 'dark' } },
    },
} as const satisfies Readonly<Record<string, SpriteSpec>>

export type SpriteName = keyof typeof SPRITES
export type AnimName<Name extends SpriteName> = keyof (typeof SPRITES)[Name]['anims'] & string

/**
 * The ground of each area: 16 tiles of 16 by 16, one for each way the four corners of a tile can be ground or air.
 * The bits, from 1: top left, top right, bottom left, bottom right. A set bit is ground.
 */
export const TILESETS = {
    sill: { what: 'weathered blue slate blocks at dusk', edge: 'a pale worn edge with a little moss' },
    cistern: { what: 'wet green-black brick of an old cistern', edge: 'a rim of dripping pale lime' },
    kiln: { what: 'scorched red clay brick of a cold kiln', edge: 'a crust of orange ash' },
} as const
