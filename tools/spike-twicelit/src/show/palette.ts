/**
 * The colors of whatever the code draws itself: the plain shapes, light, dust and the signs on the screen.
 *
 * Two rules hold it together: warm is the hero and what helps, `harm` is what hurts.
 */
export const PALETTE = {
    ink: '#07060d',
    // The Sill: castle stone under a cold moon.
    sill0: '#0b0d18',
    sill1: '#141a2b',
    sill2: '#26334a',
    sill3: '#4a5a73',
    sill4: '#aeb9bd',
    // The Cisterns: a flooded crypt.
    cistern0: '#070f10',
    cistern1: '#0e1c1d',
    cistern2: '#1b322f',
    cistern3: '#33544a',
    cistern4: '#7f9a78',
    // The Kilns: iron and dull fire.
    kiln0: '#0d0709',
    kiln1: '#1c1013',
    kiln2: '#3a1a1c',
    kiln3: '#6b2426',
    kiln4: '#a8352f',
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

/**
 * What every picture of a being, a thing or the ground is reduced to, from dark to light, so that things made at
 * different times still look lit by the same moon. Taken once from the first whole set, by what stood out most in it.
 */
export const ART_COLORS: readonly string[] = [
    '#000000',
    '#030202',
    '#0c0310',
    '#0d0912',
    '#270719',
    '#171328',
    '#1a1e23',
    '#262332',
    '#3a1536',
    '#441922',
    '#173250',
    '#2d3932',
    '#5c211a',
    '#5d1e44',
    '#3a3750',
    '#573d3e',
    '#7a0f81',
    '#474c63',
    '#892827',
    '#0e5f46',
    '#b01c07',
    '#41628d',
    '#636069',
    '#bd119e',
    '#20885a',
    '#6a748b',
    '#c54448',
    '#6082ae',
    '#9e7671',
    '#878494',
    '#ca4abc',
    '#f72b6f',
    '#27ab65',
    '#ee12e2',
    '#9b9772',
    '#e97900',
    '#7aa0c7',
    '#aaa3a9',
    '#63ce79',
    '#fd9180',
    '#ff90c1',
    '#f8ab00',
    '#c7c3d4',
    '#fbd27e',
    '#cee0e8',
    '#d2f7d5',
    '#f9faf9',
]

export function rgbOf(hex: string): [number, number, number] {
    const n = Number.parseInt(hex.slice(1), 16)
    return [n >> 16, (n >> 8) & 255, n & 255]
}
