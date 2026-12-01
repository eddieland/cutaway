import { PALETTE, lodRampHex } from '@cutaway/core'
import type { DebugDraw } from '@cutaway/gfx'
import type { TextureStreamer } from '@cutaway/stream'

import { PANEL_BOTTOM_M, PANEL_M, panelCentreX } from './technique.ts'

const MB = 2 ** 20
/** The gauges lie along the foot of the wall, a little in front of it. */
const GAUGE_Z0 = 0.4
const GAUGE_Z1 = 0.9
const GAUGE_HEIGHT_M = 0.3
const FILL_STEP_M = 0.2

/**
 * The memory bar, in the world: under each photograph, a gauge as long as the bytes it holds, where the panel's
 * full width is every level (21.3 MB), coloured by its finest level and filled with upright strokes so it reads as
 * solid in a wireframe world. Bytes on their way show as a dashed blue box after it. The total against the budget is
 * the headline.
 */
export function drawGauges(draw: DebugDraw, streamer: TextureStreamer): void {
    for (let t = 0; t < streamer.count; t++) {
        const x0 = panelCentreX(t) - PANEL_M / 2
        const all = streamer.bytesFrom(t, 0)
        draw.box(x0, 0.01, GAUGE_Z0, x0 + PANEL_M, GAUGE_HEIGHT_M, GAUGE_Z1, PALETTE.ink.hex, true)
        const finest = streamer.finest[t] ?? -1
        if (finest < 0 || all === 0) {
            continue
        }
        const held = streamer.bytesFrom(t, finest)
        const x1 = x0 + (held / all) * PANEL_M
        const hex = lodRampHex(finest)
        if (held > 0) {
            draw.box(x0, 0.01, GAUGE_Z0, Math.max(x0 + 0.03, x1), GAUGE_HEIGHT_M, GAUGE_Z1, hex)
            for (let x = x0 + FILL_STEP_M / 2; x < x1; x += FILL_STEP_M) {
                draw.line(x, 0.01, GAUGE_Z1, x, GAUGE_HEIGHT_M, GAUGE_Z1, hex)
            }
        }
        const pending = streamer.pending[t] ?? -1
        if (pending >= 0 && pending < finest) {
            const x2 = x0 + (streamer.bytesFrom(t, pending) / all) * PANEL_M
            draw.box(x1, 0.01, GAUGE_Z0, x2, GAUGE_HEIGHT_M, GAUGE_Z1, PALETTE.chunkFetching.hex, true)
        }
    }
}

/** What each panel's label last said, so a label string is only built when it changes. */
export interface LabelCache {
    readonly key: Int32Array
    readonly text: string[]
}

export function createLabelCache(count: number): LabelCache {
    return { key: new Int32Array(count).fill(-1), text: Array.from({ length: count }, () => '') }
}

/**
 * Under the Lens: over each panel, the level it holds, that level's size and the panel's megabytes, and the level
 * the screen asks for when it holds less than that. The number says what the colour says.
 */
export function drawPanelLabels(draw: DebugDraw, streamer: TextureStreamer, cache: LabelCache): void {
    for (let t = 0; t < streamer.count; t++) {
        const finest = streamer.finest[t] ?? -1
        const levels = streamer.index[t]?.levels.length ?? 0
        const wanted = streamer.wanted[t] ?? 0
        const key = (finest + 1) * 64 + wanted
        if (cache.key[t] !== key) {
            cache.key[t] = key
            const width = streamer.index[t]?.levels[finest]?.width ?? 0
            const mb = streamer.bytesFrom(t, finest) / MB
            const held =
                finest < 0 || finest >= levels ? 'nothing yet' : `level ${finest} · ${width} px · ${mb.toFixed(1)} MB`
            cache.text[t] = finest > wanted && levels > 0 ? `${held} · wants ${wanted}` : held
        }
        const hex = finest < 0 || finest >= levels ? PALETTE.chunkQueued.hex : lodRampHex(finest)
        draw.label(cache.text[t] ?? '', panelCentreX(t), PANEL_BOTTOM_M + PANEL_M + 0.5, 0.1, hex)
    }
}

/** After a simulated out-of-memory: a red cross over every photograph that never arrived, and the verdict. */
export function drawOutOfMemory(draw: DebugDraw, streamer: TextureStreamer): void {
    const hex = PALETTE.chunkFailed.hex
    const half = PANEL_M / 2
    const y0 = PANEL_BOTTOM_M
    const y1 = PANEL_BOTTOM_M + PANEL_M
    for (let t = 0; t < streamer.count; t++) {
        const finest = streamer.finest[t] ?? -1
        const levels = streamer.index[t]?.levels.length ?? 0
        if (finest >= 0 && finest < levels) {
            continue
        }
        const cx = panelCentreX(t)
        draw.line(cx - half, y0, 0.05, cx + half, y1, 0.05, hex)
        draw.line(cx - half, y1, 0.05, cx + half, y0, 0.05, hex)
        draw.box(cx - half, y0, 0.04, cx + half, y1, 0.06, hex)
    }
    const middle = panelCentreX(streamer.count - 1) / 2
    draw.label('simulated out of memory: a real tab would be killed here', middle, y1 + 1.4, 0.1, hex)
}
