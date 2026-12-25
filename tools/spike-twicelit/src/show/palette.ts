/**
 * Every color of the game. The plain shapes use nothing else, and `src/art/make.ts` reduces every picture to it, so
 * that things made at different times still look lit by the same lamp.
 *
 * Two rules hold it together: warm is the hero and what helps, `harm` is what hurts.
 */
export const PALETTE = {
    ink: '#0b0a14',
    // The Sill: dusk.
    sill0: '#151729',
    sill1: '#222845',
    sill2: '#37426f',
    sill3: '#5668a4',
    sill4: '#93a8dc',
    // The Cisterns: still water.
    cistern0: '#0c1e24',
    cistern1: '#13343a',
    cistern2: '#1f5557',
    cistern3: '#3a8781',
    cistern4: '#82cbb8',
    // The Kilns: old heat.
    kiln0: '#211016',
    kiln1: '#401a1f',
    kiln2: '#6c2a26',
    kiln3: '#a34a30',
    kiln4: '#db8449',
    // The flame, from its heart outward.
    light0: '#fff6df',
    light1: '#ffe19c',
    light2: '#ffb94f',
    light3: '#ef7a2f',
    light4: '#b43f2b',
    // Wax, bone, stone, iron.
    wax: '#efe4d2',
    bone: '#bcb1b6',
    stone: '#7b738c',
    iron: '#474160',
    pitch: '#292540',
    // What hurts.
    harm0: '#ffc2d4',
    harm1: '#e4568c',
    harm2: '#7d2c62',
} as const

export type Color = keyof typeof PALETTE

export function rgbOf(hex: string): [number, number, number] {
    const n = Number.parseInt(hex.slice(1), 16)
    return [n >> 16, (n >> 8) & 255, n & 255]
}
