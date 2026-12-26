import type { Beach } from './tide.ts'
import { FLAG, PERIOD, WIDTH, HALF } from './tide.ts'

// Only the current breaker is known. Reuse the real solver through the last tick before
// the next one. Class-private random streams never cross the worker boundary.
export function runUp(copy: Beach): Float32Array {
    const peak = new Float32Array(copy.water.length)
    for (let t = copy.tick; t < PERIOD && !copy.lost; t++) {
        copy.step()
        for (let i = 0; i < peak.length; i++) {
            peak[i] = Math.max(peak[i] ?? 0, copy.water[i] ?? 0)
        }
    }
    return peak
}

// Follow the largest incoming face at the instant water reaches the pole. Stop at a
// divide or eddy. This traces the current, without guessing which tool the player used.
export function breach(beach: Beach) {
    const path = [FLAG]
    let i = FLAG
    let wall = false
    let cut = false
    let x = 0
    let z = 0
    const { east, south, sand, bed } = beach
    while (x * x + z * z < 81) {
        const flows = [east[i - 1] ?? 0, -(east[i] ?? 0), south[i - WIDTH] ?? 0, -(south[i] ?? 0)]
        const max = Math.max(...flows)
        const neighbor = i + ([-1, 1, -WIDTH, WIDTH][flows.indexOf(max)] ?? 0)
        if (max <= 0 || path.includes(neighbor)) {
            break
        }
        i = neighbor
        path.push(i)
        x = (i % WIDTH) - HALF
        z = Math.floor(i / WIDTH) - Math.floor(FLAG / WIDTH)
        const rise = (sand[i] ?? 0) - (bed[i] ?? 0)
        wall ||= rise > 0.34
        cut ||= rise < -0.4
    }
    const side = Math.abs(x) > 3 ? (x < 0 ? 'left' : 'right') : z > 0 ? 'back' : 'front'
    const where = side === 'front' || side === 'back' ? 'at' : 'on'
    let reason = `crossed open sand ${where} the ${side}`
    if (wall) {
        reason = `overtopped the bank ${where} the ${side}`
    } else if (cut) {
        reason = `ran down the cut ${where} the ${side}`
    }
    return { path, reason: `Wave ${beach.score + 1} ${reason}.` }
}
