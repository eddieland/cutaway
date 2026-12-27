import type { Casting } from './forge.ts'

export const grounds = ['paving', 'planks', 'earth', 'grass', 'gravel', 'shallows'] as const
export type Ground = (typeof grounds)[number]

export function boot(s: Casting, ground: Ground, full: boolean) {
    const toe = full ? 0.104 : 0.079
    s.ring(0, full ? 132 : 186, full ? 0.15 : 0.086, 0.19, 55)
    s.rub(0, 400, 320, full ? 0.16 : 0.1, 0.145)
    s.rub(toe, 670, 310, 0.073, 0.14)
    switch (ground) {
        case 'paving': {
            s.knock(0, true, 0.074)
            s.knock(toe, true, 0.037)
            break
        }
        case 'planks': {
            s.knock(0, false, 0.12)
            s.ring(toe, 371, 0.069, 0.26, 338)
            break
        }
        case 'earth': {
            s.rub(0.013, 940, 650, 0.095, 0.15)
            s.rub(toe, 1200, 720, 0.039, 0.22)
            break
        }
        case 'grass': {
            s.rub(0, 3800, 2300, 0.1, 0.21, 0.22)
            s.rub(toe, 2090, 1370, 0.092, 0.23, 0.36)
            break
        }
        case 'gravel': {
            for (let i = 0; i < 18; i++) {
                s.rub(s.random() * 0.19, 1300 + s.random() * 2500, 710, 0.14, 0.044)
            }
            break
        }
        case 'shallows': {
            s.rub(0, 1900, 1600, 0.22, 0.32, 0.21)
            for (let i = 0; i < 9; i++) {
                const hz = 490 + 820 * s.random()
                s.ring(s.random() * 0.19, hz, 0.041, 0.088, hz * 2, 0.014)
            }
            break
        }
    }
    if (full) {
        s.buckle(0.147)
        s.ring(0.14, 265, 0.081, 0.18, 142)
        s.rub(0.087, 700, 440, 0.13, 0.24, 0.26)
    }
}
