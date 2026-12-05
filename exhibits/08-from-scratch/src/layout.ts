/**
 * The hall's floor plan, as numbers. Five bays in a row, each with a screen on its back wall and a stand in front
 * of it. Everything the rooms place is measured from a bay's middle.
 */

export interface RoomInfo {
    /** The value of the `room` parameter. */
    readonly id: string
    readonly title: string
    /** One line for the card: what this room's machine is doing. */
    readonly line: string
    /** What the Technique switch takes away in this room. */
    readonly technique: string
    /** The exhibit that goes further. */
    readonly deeper: string
}

/** The rooms, in the order a visitor walks them. 'hall' is the view of all five from the door, and not in this list. */
export const ROOMS: readonly RoomInfo[] = [
    {
        id: 'pixels',
        title: 'Pixels',
        line: 'A picture is a grid of numbers. 2D drawing copies small pictures into it, back to front.',
        technique: 'back-to-front order',
        deeper: '32-fewer-pixels',
    },
    {
        id: 'triangles',
        title: 'Triangles',
        line: '3D adds two steps: land each corner on the picture, then fill between, nearest thing wins.',
        technique: 'the depth test',
        deeper: '02-frozen-frustum',
    },
    {
        id: 'hardware',
        title: 'Hardware',
        line: 'Script colors pixels one after another. A graphics card colors them all at once, from its own memory.',
        technique: 'keeping the model in the card',
        deeper: '60-no-engine',
    },
    {
        id: 'shaders',
        title: 'Shaders',
        line: 'A shader is a small function. One runs for each corner, another for each pixel between them.',
        technique: 'blending between corners',
        deeper: '30-where-the-milliseconds-go',
    },
    {
        id: 'eras',
        title: 'Eras',
        line: 'Fifty years in one model: what changed is where the light is worked out.',
        technique: 'perspective-correct textures',
        deeper: '70-one-ray',
    },
]

/** Meters from one bay's middle to the next. */
export const BAY_PITCH_M = 9.5

/** The x of bay `index`'s middle. The hall is centered on the origin. */
export function bayX(index: number): number {
    return (index - (ROOMS.length - 1) / 2) * BAY_PITCH_M
}

/** The screen on a bay's back wall: 4 by 3, as the pictures are. */
export const SCREEN = { widthM: 4.4, heightM: 3.3, centerY: 3.35, z: -2.2 } as const
/** The stand in front of it, and how much larger than the kit the model on it is drawn. */
export const STAND = { z: 1.5, halfM: 1.6, heightM: 0.75, modelScale: 1.25 } as const
/** The wall the screens hang on: where its face is, and its size. */
export const WALL = { z: -2.6, heightM: 8, thickM: 0.4 } as const
/** The hall's floor: from the wall to its front edge, this far past the end bays, and where the benches stand. */
export const FLOOR = { frontZ: 10.5, marginM: 6, thickM: 0.4, benchZ: 7.2 } as const
/** The rail the lamps hang from, above each bay. */
export const LAMPS = { y: 6.9, z: 3.6 } as const

/**
 * The eye every 3D screen is drawn from, in the model's own space: the model turns on its stand and the eye stays
 * where it is.
 */
export const EYE = { x: 0, y: 1.55, z: 4.3, targetY: 0.62, fovRad: 0.6, nearM: 0.5, farM: 12 } as const
/** Width over height of every screen's picture. */
export const PICTURE_ASPECT = 4 / 3
