export const tau = Math.PI * 2
export function clamp(x: number, low = 0, high = 1) {
    return Math.max(low, Math.min(x, high))
}
export function ease(time: number, start: number, end: number) {
    const x = clamp((time - start) / (end - start))
    return x * x * (3 - 2 * x)
}
export function delta(a: number) {
    return Math.atan2(Math.sin(a), Math.cos(a))
}
export function sand(x: number, z: number) {
    if (x < -15 && Math.abs(z - 8) < 5) {
        const weight = ease(-x, 15, 18) * (1 - ease(Math.abs(z - 8), 2, 5))
        return sandShape(x, z) * (1 - weight) - 4.33 * weight
    }
    return sandShape(x, z)
}
function sandShape(x: number, z: number) {
    const edge = -z + Math.sin(x * 0.21) * 1.5
    return -Math.max(
        0.9,
        4.6 -
            z * 0.14 +
            0.5 * Math.sin(z * 0.5 + x * 0.24) +
            Math.sin(0.31 * x) * 0.48 +
            38 * ease(edge, 19, 32) +
            0.5 * Math.max(0, edge - 28),
    )
}
export function wave(x: number, z: number, t: number) {
    return (
        Math.sin(x * 0.82 + z * 1.15 + t * 1.84) * 0.072 +
        Math.sin(x * 1.93 - z * 1.4 + t * 2.3) * 0.039 +
        Math.sin(z * 3.3 + x * 0.3 - t * 2.6) * 0.026
    )
}
