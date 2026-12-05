/**
 * E5.3 Fewer Pixels: dynamic resolution.
 *
 * A frame's cost on the GPU is, to a first approximation, how many pixels it shades times how
 * much each costs. When frames run long there are two things to give up: what is drawn, or how
 * many pixels it is drawn with. Dynamic resolution gives up pixels. It is the one quality
 * setting that can be changed every second without anything popping, and the one that answers
 * heat: a phone that has warmed up runs the same scene slower than it did a minute ago.
 *
 * The rule is the resolution governor, which has run under every exhibit since Phase 1 and is
 * the page to read first: packages/core/src/governor.ts. In brief:
 *
 *   a frame more than a fifth over budget counts as slow; an on-budget frame takes one back
 *   20 slow frames              lower the pixel ratio a quarter (down to the floor)
 *   180 calm frames in a row    try a quarter higher
 *   a raise that is undone      wait twice as long before the next try
 *
 * Why it drops fast and climbs slowly: a dropped frame is seen at once, a few fewer pixels are
 * not. Why it waits longer after a failed raise: without that it would sit on the edge and
 * flip-flop, and a resize is not free (the drawing buffer is reallocated).
 *
 * This file is the exhibit's half: its settings, the fog that is its load, the autopilot that
 * pushes any device until the governor has work to do, and the history the plot draws.
 */
import type { ResolutionGovernor } from '@cutaway/core'

export interface FewerPixelsSettings {
    /** The break-it switch. Off: the resolution is locked at the device's own. */
    readonly governed: boolean
    /** The lowest pixel ratio the governor may choose. */
    readonly floorRatio: number
}

/** The floors on offer: half, three quarters, or all of the screen's CSS resolution. */
export const FLOOR_STEPS = [0.5, 0.75, 1] as const
/** The floor the exhibit opens with. Lower than the kit's usual 1, so a screen with a ratio of 1 can breathe too. */
export const DEFAULT_FLOOR = 0.5

/** Write the exhibit's settings into the governor. Called every frame; it is three assignments. */
export function applySettings(governor: ResolutionGovernor, settings: FewerPixelsSettings): void {
    // The floor can never be above what the device has.
    governor.minRatio = Math.min(settings.floorRatio, governor.maxRatio)

    // Break it: no governor. The frame is drawn at native resolution whatever it costs, which
    // is what every renderer does unless someone wrote the sixty lines.
    governor.enabled = settings.governed
    if (!settings.governed) {
        governor.ratio = governor.maxRatio
    } else if (governor.ratio < governor.minRatio) {
        governor.ratio = governor.minRatio
    }
}

/** Pixels in the drawing buffer of a canvas `widthCss` by `heightCss` at a pixel ratio. */
export function pixelsDrawn(widthCss: number, heightCss: number, ratio: number): number {
    return Math.floor(widthCss * ratio) * Math.floor(heightCss * ratio)
}

// ---------------------------------------------------------------------------------------
// The load. Each layer of fog is one sheet over the town: blended pixels across most of the
// screen. So the frame's cost rises with (layers x pixels), and pixels are the governor's to give.
// ---------------------------------------------------------------------------------------

/** The most fog the slider goes to. */
export const MAX_LAYERS = 96
/** Seconds for the fog to roll in and clear again. Long enough for the governor to climb back. */
export const CYCLE_S = 36
/** The fog the first cycle reaches. */
const FIRST_PEAK = 12
/** Never clear completely: a little fog keeps the hook alive. */
const LEAST_LAYERS = 2

/**
 * The autopilot: fog that thickens and thins in a slow cycle, and finds its own peak.
 *
 * A fast device would sail through a fixed amount of fog with the governor idle, and a slow
 * one would sit on the floor for the whole cycle. So each cycle is judged: if the governor
 * never had to act, the next peak is doubled; if it spent more than a third of the cycle on
 * its floor, the next peak is three quarters. Either way the device ends up at its own edge.
 */
export class LoadPilot {
    /** Layers of fog now. */
    layers = LEAST_LAYERS
    /** The fog at the top of this cycle. */
    peak = FIRST_PEAK

    #phaseS = 0
    #actedS = 0
    #flooredS = 0

    /**
     * One step of simulated time. `ratio` is the governor's choice now, between its floor and its cap. With
     * the governor switched off there is nothing to judge the cycle by, and the peak stays where it is.
     */
    step(dtS: number, ratio: number, minRatio: number, maxRatio: number, governed = true): void {
        this.#phaseS += dtS
        this.#actedS += ratio < maxRatio ? dtS : 0
        this.#flooredS += ratio <= minRatio && minRatio < maxRatio ? dtS : 0
        if (this.#phaseS >= CYCLE_S) {
            if (!governed) {
                // Locked at native: leave the fog as the last governed cycle found it.
            } else if (this.#actedS === 0) {
                this.peak = Math.min(MAX_LAYERS, this.peak * 2)
            } else if (this.#flooredS > CYCLE_S / 3) {
                this.peak = Math.max(LEAST_LAYERS * 2, this.peak * 0.75)
            }
            this.#phaseS -= CYCLE_S
            this.#actedS = 0
            this.#flooredS = 0
        }
        // In for the first third of the cycle, then thin: the governor needs the longer part to climb.
        const t = this.#phaseS / CYCLE_S
        const swell = t < 1 / 3 ? t * 3 : 1 - (t - 1 / 3) * 1.5
        const eased = swell * swell * (3 - 2 * swell)
        this.layers = Math.round(LEAST_LAYERS + (this.peak - LEAST_LAYERS) * eased)
    }
}

// ---------------------------------------------------------------------------------------
// What the plot shows.
// ---------------------------------------------------------------------------------------

/** Frames of history the plot keeps: twenty seconds at 60 frames a second. */
export const HISTORY_FRAMES = 1200

/** Share of the last `frames` frame times in `frameMs` (newest first by `recent`) that were over budget. */
export function overBudgetShare(recent: (age: number) => number, frames: number, budgetMs: number): number {
    let over = 0
    for (let age = 0; age < frames; age++) {
        over += recent(age) > budgetMs * 1.2 ? 1 : 0
    }
    return frames === 0 ? 0 : over / frames
}
