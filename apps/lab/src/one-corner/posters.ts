/** What each corner is printed with: its inks, its land and what stands on it. */
export interface Poster {
    readonly skyTop: number
    readonly skyLow: number
    readonly sun: number
    readonly shade: number
    readonly road: number
    readonly roadShade: number
    readonly paper: number
    readonly curb: number
    readonly landA: number
    readonly landB: number
    readonly hills: readonly [number, number, number]
    readonly mark: number
    /** Where the sun is, degrees left of the direction the car starts in, and how high. */
    readonly sunAt: readonly [number, number]
    readonly hazeM: number
    readonly furrow: readonly [angle: number, width: number]
    /** How rough the land is, in meters, and how high the far hills stand. */
    readonly rough: number
    readonly hillsM: number
    readonly wet?: boolean
    /** Land falls to the sea on this side of the road (1 left, -1 right). */
    readonly sea?: number
    /** What stands beside the road: name and how many. */
    readonly things: readonly (readonly [Thing, number])[]
    /** The car's own two inks. */
    readonly car: readonly [number, number]
}

export type Thing = 'pine' | 'poplar' | 'tree' | 'bale' | 'house' | 'cactus' | 'rock' | 'lamp' | 'palm' | 'flag'

export const POSTERS: Readonly<Record<string, Poster>> = {
    elbow: {
        skyTop: 0x2a9d9a,
        skyLow: 0xffe3b0,
        sun: 0xff6b4a,
        shade: 0x2c4a72,
        road: 0x474a6b,
        roadShade: 0x3b3d5c,
        paper: 0xfff4de,
        curb: 0xf2483a,
        landA: 0x8cc06b,
        landB: 0x74ad5e,
        hills: [0x2c6e7f, 0x4c9a8f, 0x8fc4a0],
        mark: 0xffd23f,
        sunAt: [-28, 32],
        hazeM: 560,
        furrow: [35, 11],
        rough: 5,
        hillsM: 95,
        things: [
            ['tree', 90],
            ['poplar', 60],
            ['house', 9],
            ['flag', 10],
        ],
        car: [0xf2483a, 0xfff4de],
    },
    goat: {
        skyTop: 0x3b2e6e,
        skyLow: 0xffc9a3,
        sun: 0xffe0a0,
        shade: 0x43308a,
        road: 0x4a3f73,
        roadShade: 0x3d3462,
        paper: 0xfff0e2,
        curb: 0xff5d73,
        landA: 0xd98f8f,
        landB: 0xc97b86,
        hills: [0x3f3478, 0x6d4f94, 0xb1779e],
        mark: 0x7df0d0,
        sunAt: [38, 26],
        hazeM: 470,
        furrow: [80, 17],
        rough: 16,
        hillsM: 190,
        things: [
            ['pine', 150],
            ['rock', 46],
            ['flag', 8],
        ],
        car: [0x2ec4b6, 0xfff0e2],
    },
    wheat: {
        skyTop: 0x2f7fc1,
        skyLow: 0xfdeec2,
        sun: 0xffffff,
        shade: 0x8a4b2a,
        road: 0x5b5566,
        roadShade: 0x4c4757,
        paper: 0xfffaea,
        curb: 0x2f7fc1,
        landA: 0xf3bf3e,
        landB: 0xe3a52f,
        hills: [0x3f6f9e, 0x79a7ab, 0xd7c98a],
        mark: 0x35e0ff,
        sunAt: [-52, 44],
        hazeM: 700,
        furrow: [12, 6],
        rough: 3,
        hillsM: 55,
        things: [
            ['bale', 80],
            ['poplar', 80],
            ['house', 6],
        ],
        car: [0x1c5fa8, 0xfffaea],
    },
    shell: {
        skyTop: 0x0f8fa8,
        skyLow: 0xffe9d0,
        sun: 0xff7f6b,
        shade: 0x25638a,
        road: 0x59607a,
        roadShade: 0x4b5169,
        paper: 0xffffff,
        curb: 0x0f8fa8,
        landA: 0xf6d6a8,
        landB: 0xefc48f,
        hills: [0x1d6f8c, 0x55a9b0, 0xa9d6c5],
        mark: 0xff3d6e,
        sunAt: [52, 30],
        hazeM: 600,
        furrow: [60, 8],
        rough: 4,
        hillsM: 60,
        sea: -1,
        things: [
            ['palm', 90],
            ['house', 14],
            ['rock', 26],
            ['flag', 10],
        ],
        car: [0xffb703, 0xffffff],
    },
    sisters: {
        skyTop: 0x9b2f5b,
        skyLow: 0xffd59a,
        sun: 0xffa62b,
        shade: 0x5b2350,
        road: 0x5a3a55,
        roadShade: 0x4b2f48,
        paper: 0xfff1d6,
        curb: 0xffa62b,
        landA: 0xa8b545,
        landB: 0x8f9f3a,
        hills: [0x7a2d57, 0xb45a5c, 0xe5a06f],
        mark: 0x8ff7ff,
        sunAt: [8, 22],
        hazeM: 480,
        furrow: [48, 4.5],
        rough: 7,
        hillsM: 80,
        things: [
            ['poplar', 130],
            ['house', 10],
            ['tree', 50],
        ],
        car: [0x23254d, 0xffa62b],
    },
    leap: {
        skyTop: 0xe4572e,
        skyLow: 0xffe08a,
        sun: 0xfff6d5,
        shade: 0x8c2f39,
        road: 0x6b4a52,
        roadShade: 0x5b3d46,
        paper: 0xfff6d5,
        curb: 0x1f8a83,
        landA: 0xf0a04b,
        landB: 0xe38b3c,
        hills: [0xa33a36, 0xd2683f, 0xf2a65a],
        mark: 0x4affe0,
        sunAt: [-12, 28],
        hazeM: 520,
        furrow: [100, 21],
        rough: 9,
        hillsM: 150,
        things: [
            ['cactus', 90],
            ['rock', 60],
            ['flag', 10],
        ],
        car: [0x1f8a83, 0xfff6d5],
    },
    lantern: {
        skyTop: 0x142850,
        skyLow: 0x5a86a5,
        sun: 0xffe27a,
        shade: 0x16264f,
        road: 0x35466e,
        roadShade: 0x2c3b60,
        paper: 0xe6f7ff,
        curb: 0xffe27a,
        landA: 0x2f6f73,
        landB: 0x275f68,
        hills: [0x172b57, 0x274b78, 0x3e6d8f],
        mark: 0xff7ab8,
        sunAt: [30, 24],
        hazeM: 330,
        furrow: [20, 13],
        rough: 6,
        hillsM: 110,
        wet: true,
        things: [
            ['pine', 120],
            ['lamp', 26],
            ['house', 12],
        ],
        car: [0xffe27a, 0x142850],
    },
    bowl: {
        skyTop: 0x5f3dc4,
        skyLow: 0xffc6dd,
        sun: 0xfff27a,
        shade: 0x3d2a8c,
        road: 0x5d5690,
        roadShade: 0x4f497f,
        paper: 0xfffbe8,
        curb: 0xfff27a,
        landA: 0x53c7a8,
        landB: 0x43b397,
        hills: [0x5b3fb0, 0x8b68cf, 0xd49be0],
        mark: 0xffef5e,
        sunAt: [60, 38],
        hazeM: 520,
        furrow: [70, 14],
        rough: 5,
        hillsM: 90,
        things: [
            ['flag', 60],
            ['tree', 90],
            ['house', 6],
        ],
        car: [0xff4f9a, 0xfffbe8],
    },
}
