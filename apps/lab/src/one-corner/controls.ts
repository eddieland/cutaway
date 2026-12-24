/**
 * From pixels of thumb to steering and pedal, as plain arithmetic, so that a bot with a shaking thumb can be measured
 * on exactly what a person gets.
 *
 * The long pedal is a fixed slider: where the thumb stands is how much. The short pad and the steering begin wherever
 * the thumb lands.
 */

/** The short pad: from nothing to all in about a centimeter of glass. */
export const SHORT_PEDAL_PX = 66
/** The way to full lock, in CSS pixels; less when the thumb landed nearer than that to the edge. */
export const STEER_PX = 112
const LEAST_STEER_PX = 74

/** Shares of the long pedal, from its foot: the brake, a band where nothing happens, the gas, and all of it. */
export const BRAKE_END = 0.34
export const GAS_START = 0.4
const GAS_FULL = 0.97
const BRAKE_FULL = 0.03

/** The long pedal at a height from 0 (its foot) to 1 (its top). */
export function longPedal(height: number): number {
    if (height >= GAS_START) {
        return Math.min(1, (height - GAS_START) / (GAS_FULL - GAS_START))
    }
    return height > BRAKE_END ? 0 : -Math.min(1, (BRAKE_END - height) / (BRAKE_END - BRAKE_FULL))
}

/** The other way round: where the thumb has to stand for this much. */
export function longPedalHeight(pedal: number): number {
    if (pedal > 0) {
        return GAS_START + pedal * (GAS_FULL - GAS_START)
    }
    return pedal < 0 ? BRAKE_END + pedal * (BRAKE_END - BRAKE_FULL) : (GAS_START + BRAKE_END) / 2
}

/** How far the thumb may go to one side when it landed `roomPx` from that edge of the glass. */
export function steerWay(roomPx: number): number {
    return Math.max(LEAST_STEER_PX, Math.min(STEER_PX, roomPx - 10))
}

/** Calm around the middle, everything at the end. `part` is the share of the way, -1 to 1. */
export function steerCurve(part: number): number {
    return part * (0.35 + 0.65 * Math.abs(part))
}
