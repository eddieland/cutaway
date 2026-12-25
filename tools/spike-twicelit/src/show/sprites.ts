/**
 * The list of everything that has a look: its size, where it stands, and its frames. The game asks for a name from
 * this list and nothing else (`looks.ts`). A name with a picture in `public/art/` is drawn from the picture, any other
 * as its plain shape, so the shapes can be replaced one by one. `src/art/plan.ts` says how each picture is asked for.
 *
 * Creatures are all made at one size, `BEING`, so that their pixels agree. The hero has the same pixels on a wider
 * canvas, for the sword. Only the Douser is larger, on purpose.
 */

/**
 * `fps` is how fast the frames go round. With `once` they go by a single time and the last one stays. At 0 the game
 * picks the frame itself.
 */
export interface Anim {
    readonly frames: number
    readonly fps: number
    readonly once?: true
}

export interface SpriteSpec {
    readonly size: readonly [number, number]
    /** The pixel of the frame that stands on the ground, or hangs at the thing's place. */
    readonly anchor: readonly [number, number]
    /** How many pixels high its plain shape stands. The game's boxes are made for this. */
    readonly tall: number
    /** What it is, in words, for whoever draws it. */
    readonly what: string
    readonly anims: Readonly<Record<string, Anim>>
}

export const BEING = [32, 32] as const

export const SPRITES = {
    hero: {
        size: [48, 48],
        anchor: [25, 46],
        tall: 20,
        what:
            'pale swordsman made of white candle wax, long black coat with dark crimson lining, hair of melted white ' +
            'wax, small orange candle flame on top of the head, thin silver sword held low, black boots',
        anims: {
            stand: { frames: 8, fps: 7 },
            run: { frames: 6, fps: 12 },
            rise: { frames: 6, fps: 12 },
            fall: { frames: 6, fps: 12 },
            dash: { frames: 4, fps: 0 },
            strike: { frames: 5, fps: 0 },
            hurt: { frames: 3, fps: 10, once: true },
            die: { frames: 7, fps: 12, once: true },
        },
    },
    cobble: {
        size: BEING,
        anchor: [16, 30],
        tall: 15,
        what:
            'hunched stone gargoyle crawling on four limbs, cracked gray stone, horns, folded wings, ' +
            'one glowing pink eye',
        anims: {
            walk: { frames: 8, fps: 9 },
            warn: { frames: 6, fps: 14, once: true },
            rush: { frames: 6, fps: 16 },
            rest: { frames: 7, fps: 14, once: true },
        },
    },
    flitch: {
        size: BEING,
        anchor: [17, 18],
        tall: 16,
        what: 'bone-white skull with ragged dark ash moth wings flying to the right, glowing pink eye',
        anims: {
            fly: { frames: 8, fps: 14 },
            warn: { frames: 4, fps: 9, once: true },
            dive: { frames: 3, fps: 12, once: true },
        },
    },
    spoutling: {
        size: BEING,
        anchor: [15, 31],
        tall: 21,
        what:
            'stone font carved as a screaming demon head looking up, squat pedestal, glowing pink light in its wide ' +
            'open mouth',
        anims: {
            sit: { frames: 8, fps: 5 },
            warn: { frames: 4, fps: 9, once: true },
            spit: { frames: 3, fps: 10, once: true },
        },
    },
    douser: {
        size: [80, 80],
        anchor: [40, 78],
        tall: 51,
        what:
            'towering executioner giant with a black iron church bell for a head and shoulders, one glowing ' +
            'pink slit in the bell, long heavy iron arms, torn black robe, hanging chains, heavy iron boots',
        anims: {
            pace: { frames: 8, fps: 8 },
            draw: { frames: 6, fps: 10, once: true },
            crouch: { frames: 3, fps: 10, once: true },
            air: { frames: 3, fps: 8, once: true },
            stun: { frames: 6, fps: 12, once: true },
            rush: { frames: 3, fps: 10 },
        },
    },
    drop: {
        size: [16, 16],
        anchor: [8, 8],
        tall: 10,
        what: 'round ball of glowing pink fire',
        anims: { fly: { frames: 1, fps: 0 } },
    },
    sconce: {
        size: BEING,
        anchor: [16, 30],
        tall: 16,
        what: 'tall wrought iron candelabra stand with three unlit melted white candles, black iron',
        anims: { stand: { frames: 1, fps: 0 } },
    },
    bead: {
        size: [16, 16],
        anchor: [8, 14],
        tall: 11,
        what: 'small glass vial of glowing amber wax',
        anims: { hang: { frames: 1, fps: 0 } },
    },
    power: {
        size: [32, 48],
        anchor: [16, 47],
        tall: 26,
        what: 'small gothic stone altar with a glowing amber flame inside a black iron reliquary',
        anims: { stand: { frames: 8, fps: 10 } },
    },
    lever: {
        size: [16, 16],
        anchor: [8, 15],
        tall: 13,
        what: 'iron lever in a stone base, leaning to the left',
        anims: { stand: { frames: 2, fps: 0 } },
    },
    lamp: {
        size: [64, 80],
        anchor: [32, 76],
        tall: 62,
        what: 'huge gothic cathedral lantern of black iron and dark glass on a stone pedestal, unlit',
        anims: { stand: { frames: 1, fps: 0 } },
    },
} as const satisfies Readonly<Record<string, SpriteSpec>>

export type SpriteName = keyof typeof SPRITES
export type AnimName<Name extends SpriteName> = keyof (typeof SPRITES)[Name]['anims'] & string

/**
 * The ground of each area: 16 tiles of 16 by 16, one for each way the four corners of a tile can be ground or air.
 * The bits, from 1: top left, top right, bottom left, bottom right. A set bit is ground.
 */
export const TILESETS = {
    sill: {
        what: 'ancient castle masonry of dark blue-gray gothic stone blocks, cracked, very dark',
        edge: 'pale worn stone cornice lit by moonlight',
    },
    cistern: {
        what: 'slimy dark green-black crypt bricks, skulls set in the wall, very dark',
        edge: 'wet mossy stone ledge with dripping slime',
    },
    kiln: {
        what: 'scorched black-red iron and brick of an infernal foundry, very dark',
        edge: 'rusted iron plate edge with rivets, dull red glow',
    },
} as const

/** What is far behind each area: one picture that repeats sideways. */
export const BACKS = {
    sill: {
        size: [400, 280],
        what:
            'inside a ruined gothic castle hall at night, five tall pointed arch windows side by side, full moon in ' +
            'the middle window, black towers and clouds outside, cold blue moonlight',
    },
    cistern: {
        size: [384, 256],
        what:
            'flooded crypt under a castle, rows of gothic vaults and pillars fading into green darkness, stone ' +
            'coffins, hanging chains, still black water',
    },
    kiln: {
        size: [384, 256],
        what:
            'infernal foundry inside a cathedral, giant black furnaces, chimneys, hanging chains and cages, dull red ' +
            'glow from below',
    },
} as const
