import type { FrameSample } from '@cutaway/core'

import { el, formatCount, setText } from './dom.ts'

export interface Counter {
    set: (value: number) => void
    readonly value: number
}

export interface Headline {
    /** `of` is the total the value is out of; leave it out for a bare number. */
    set: (value: number, of?: number) => void
}

export interface Hud {
    /** The number that would be absurd without the technique. One per exhibit. */
    headline: (label: string) => Headline
    /** A named counter. `unit` is appended, for example "ms". */
    counter: (id: string, label: string, unit?: string) => Counter
    /** Feed one frame's timings. Draws the strip; never allocates. */
    sample: (frame: FrameSample) => void
    /** Every counter's current value, for reports and capture tests. */
    snapshot: () => Record<string, number>
    dispose: () => void
}

const STRIP_FRAMES = 120
const STRIP_W = 120
const STRIP_H = 40
/** The strip's full height is two budgets, so a frame at budget sits on the middle line. */
const STRIP_RANGE_MS = 1000 / 30
const BUDGET_MS = 1000 / 60

/**
 * The HUD: a headline number, named counters and the frame-time strip. Text updates are
 * throttled to a few times a second so numbers are readable and the DOM stays quiet.
 */
export function createHud(root: HTMLElement): Hud {
    const hud = el('div', 'cw-hud')
    const headlineBox = el('div', 'cw-headline')
    const headlineLabel = el('div', 'cw-headline-label')
    const headlineValue = el('div', 'cw-headline-value')
    const headlineOf = el('div', 'cw-headline-of')
    headlineBox.append(headlineLabel, headlineValue, headlineOf)
    headlineBox.hidden = true
    const counters = el('dl', 'cw-counters')
    hud.append(headlineBox, counters)

    const meter = el('div', 'cw-meter')
    const canvas = el('canvas', 'cw-strip')
    const scale = Math.min(2, globalThis.devicePixelRatio || 1)
    canvas.width = STRIP_W * scale
    canvas.height = STRIP_H * scale
    const readout = el('div', 'cw-meter-readout')
    const frameText = el('span', 'cw-meter-frame', '–')
    const cpuText = el('span', 'cw-meter-cpu', 'cpu –')
    const gpuText = el('span', 'cw-meter-gpu', 'gpu –')
    readout.append(frameText, cpuText, gpuText)
    meter.append(canvas, readout)
    root.append(hud, meter)

    const context = canvas.getContext('2d')
    const frameMs = new Float32Array(STRIP_FRAMES)
    const cpuMs = new Float32Array(STRIP_FRAMES)
    let head = 0
    let frames = 0
    let smoothedFrame = 0
    let smoothedCpu = 0
    let smoothedGpu = -1

    const values = new Map<string, { value: number; shown: number; node: HTMLElement; unit: string }>()
    let headlineValueNow = 0
    let headlineOfNow = -1
    let headlineDirty = false

    const drawStrip = (): void => {
        if (context === null) {
            return
        }
        const w = canvas.width
        const h = canvas.height
        const bar = w / STRIP_FRAMES
        context.clearRect(0, 0, w, h)
        for (let i = 0; i < STRIP_FRAMES; i++) {
            const at = (head + i) % STRIP_FRAMES
            const total = frameMs[at] ?? 0
            const cpu = cpuMs[at] ?? 0
            const totalH = Math.min(1, total / STRIP_RANGE_MS) * h
            const cpuH = Math.min(1, cpu / STRIP_RANGE_MS) * h
            // Over budget is drawn red and hatched by height: colour is never the only signal.
            context.fillStyle = total > BUDGET_MS * 1.2 ? '#ff4d5e' : '#3a4660'
            context.fillRect(i * bar, h - totalH, Math.ceil(bar), totalH)
            context.fillStyle = '#8fd3ff'
            context.fillRect(i * bar, h - cpuH, Math.ceil(bar), cpuH)
        }
        context.fillStyle = 'rgba(255,255,255,0.55)'
        const budgetY = h - (BUDGET_MS / STRIP_RANGE_MS) * h
        for (let x = 0; x < w; x += 6 * scale) {
            context.fillRect(x, budgetY, 3 * scale, scale)
        }
    }

    return {
        headline(label) {
            headlineBox.hidden = false
            headlineLabel.textContent = label
            return {
                set(value, of = -1) {
                    if (value !== headlineValueNow || of !== headlineOfNow) {
                        headlineDirty = true
                    }
                    headlineValueNow = value
                    headlineOfNow = of
                },
            }
        },
        counter(id, label, unit = '') {
            const term = el('dt', '', label)
            const node = el('dd', '', '0')
            counters.append(term, node)
            const entry = { value: 0, shown: Number.NaN, node, unit }
            values.set(id, entry)
            return {
                set(value) {
                    entry.value = value
                },
                get value() {
                    return entry.value
                },
            }
        },
        sample(frame) {
            frameMs[head] = frame.frameMs
            cpuMs[head] = frame.cpuMs
            head = (head + 1) % STRIP_FRAMES
            frames += 1
            smoothedFrame = frames === 1 ? frame.frameMs : smoothedFrame * 0.9 + frame.frameMs * 0.1
            smoothedCpu = frames === 1 ? frame.cpuMs : smoothedCpu * 0.9 + frame.cpuMs * 0.1
            if (frame.gpuMs >= 0) {
                smoothedGpu = smoothedGpu < 0 ? frame.gpuMs : smoothedGpu * 0.9 + frame.gpuMs * 0.1
            }
            drawStrip()
            // Text at 6 Hz: fast enough to follow a finger, slow enough to read.
            if (frames % 10 !== 0) {
                return
            }
            setText(frameText, `${smoothedFrame.toFixed(1)} ms`)
            setText(cpuText, `cpu ${smoothedCpu.toFixed(1)}`)
            setText(gpuText, smoothedGpu < 0 ? 'gpu n/a' : `gpu ${smoothedGpu.toFixed(1)}`)
            meter.classList.toggle('is-over', smoothedFrame > BUDGET_MS * 1.2)
            for (const entry of values.values()) {
                if (entry.value === entry.shown) {
                    continue
                }
                entry.shown = entry.value
                const text = entry.unit === '' ? formatCount(entry.value) : `${entry.value.toFixed(2)} ${entry.unit}`
                setText(entry.node, text)
            }
            if (headlineDirty) {
                headlineDirty = false
                setText(headlineValue, formatCount(headlineValueNow))
                setText(headlineOf, headlineOfNow < 0 ? '' : `of ${formatCount(headlineOfNow)}`)
            }
        },
        snapshot() {
            const out: Record<string, number> = { headline: headlineValueNow }
            if (headlineOfNow >= 0) {
                out['headlineOf'] = headlineOfNow
            }
            for (const [id, entry] of values) {
                out[id] = entry.value
            }
            return out
        },
        dispose() {
            hud.remove()
            meter.remove()
        },
    }
}
