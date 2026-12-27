import { clamp } from '../mesh.ts'

// The two trails meet again beyond the latch. Leave sky behind the high arch.
export const fork = -27
export const shell = -34
export const foot = -51
export const floor = 3.8
export const posts = [-28, -40]
export const westBed = (x: number, z: number) =>
    x < -23 && x > -65 && z > -12 && z < 7
export const caps = [
    [-30, 6, 1.18], [-33, 6, 1.34], [-36, 6, 1.23], [-39, 6, 1.49],
    [-39, -5, 1.18], [-31, -5, 0.97], [-49, -7, 1.73], [-54, 6, 0.78], [-58, -5, 1.21],
] as const
export function longPath(x: number, z: number) {
    const d = Math.abs(x - shell)
    return (d <= 7 && Math.abs(z + 9) <= 1) || (Math.abs(d - 7) <= 1 && z >= -9 && z < 0)
}
export const ropeHeight = (x: number) => 4.1 + (-16 - x) * 0.142

export function liftAngle(progress: number) {
    const u = clamp((progress - 0.09) / 0.72)
    return 1.15 - 1.35 * u * u * (3 - 2 * u) - 0.036 * Math.sin(u * 4 * Math.PI)
}
