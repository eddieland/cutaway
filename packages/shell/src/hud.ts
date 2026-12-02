import type { FrameSample, PassLedger } from '@cutaway/core'

import { el, formatCount, setText } from './dom.ts'

export interface Counter {
    set: (value: number) => void
    readonly value: number
}

export interface Headline {
    /** `of` is the total the value is out of; leave it out for a bare number. */
    set: (value: number, of?: number) => void
}

/** A short list of text rows under the counters, such as a priority queue. */
export interface HudList {
    /** Row `index` reads `text`, with a marker in the CSS colour `color`. */
    set: (index: number, text: string, color: string) => void
    /** Show the first `count` rows; `more` is how many further entries are not shown. */
    setCount: (count: number, more?: number) => void
}

export interface Hud {
    /** The number that would be absurd without the technique. One per exhibit. */
    headline: (label: string) => Headline
    /** A named counter. `unit` is appended, for example "ms". */
    counter: (id: string, label: string, unit?: string) => Counter
    /** A list of at most `rows` lines. Update it a few times a second, not every frame. */
    list: (title: string, rows: number) => HudList
    /**
     * Where the frame's milliseconds went, pass by pass (D57): tapping the frame meter opens a breakdown read from
     * `ledger`. `onToggle` hears the viewer open or close it, so the state can go in the URL.
     */
    passes: (ledger: PassLedger, open: boolean, onToggle: (open: boolean) => void) => void
    /** Feed one frame's timings. Draws the strip; never allocates. */
    sample: (frame: FrameSample) => void
    /** Every counter's current value, for reports and capture tests. */
    snapshot: () => Record<string, number>
    /** The headline's label, or '' when no headline was asked for. */
    headlineLabel: () => string
    dispose: () => void
}

const STRIP_FRAMES = 120
const STRIP_W = 120
const STRIP_H = 40
/** The strip's full height is two budgets, so a frame at budget sits on the middle line. */
const STRIP_RANGE_MS = 1000 / 30
const BUDGET_MS = 1000 / 60
/** Passes listed in the breakdown. */
const PASS_ROWS = 12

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

    const meter = el('button', 'cw-meter')
    meter.type = 'button'
    meter.title = 'Where the milliseconds go'
    meter.setAttribute('aria-expanded', 'false')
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
    const breakdown = el('div', 'cw-passes')
    breakdown.hidden = true
    const breakdownTitle = el('div', 'cw-passes-title')
    const breakdownRows = Array.from({ length: PASS_ROWS }, () => {
        const row = el('div', 'cw-passes-row')
        const name = el('span', 'cw-passes-name')
        const bar = el('span', 'cw-passes-bar')
        const fill = el('span', 'cw-passes-fill')
        bar.append(fill)
        const ms = el('span', 'cw-passes-ms')
        row.append(name, bar, ms)
        row.hidden = true
        breakdown.append(row)
        return { row, name, fill, ms }
    })
    const breakdownTotal = el('div', 'cw-passes-total')
    breakdown.prepend(breakdownTitle)
    breakdown.append(breakdownTotal)
    root.append(hud, meter, breakdown)
    let ledgerNow: PassLedger | null = null
    let breakdownOpen = false

    const drawBreakdown = (): void => {
        const ledger = ledgerNow
        if (ledger === null || !breakdownOpen) {
            return
        }
        setText(
            breakdownTitle,
            ledger.source === 'gpu' ? 'GPU time per pass' : 'CPU time to submit each pass (no GPU timer here)',
        )
        // The bars share one scale: the frame's budget, or the total if that is longer.
        const scaleMs = Math.max(BUDGET_MS, ledger.smoothedTotalMs)
        let shown = 0
        for (let i = 0; i < ledger.labels.length && shown < PASS_ROWS; i++) {
            const ms = ledger.smoothedMs[i] ?? 0
            if (ms < 0.0005) {
                continue
            }
            const node = breakdownRows[shown]
            shown += 1
            if (node === undefined) {
                break
            }
            node.row.hidden = false
            setText(node.name, ledger.labels[i] ?? '')
            setText(node.ms, ms.toFixed(2))
            node.fill.style.width = `${Math.min(100, (ms / scaleMs) * 100).toFixed(1)}%`
        }
        for (let i = shown; i < PASS_ROWS; i++) {
            const node = breakdownRows[i]
            if (node !== undefined) {
                node.row.hidden = true
            }
        }
        setText(
            breakdownTotal,
            ledger.smoothedTotalMs < 0
                ? 'waiting for the first answer'
                : `total ${ledger.smoothedTotalMs.toFixed(2)} ms ${ledger.source}`,
        )
    }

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
            // Draw the first value even when it is zero, which is also what the store starts at.
            headlineDirty = true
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
        list(title, rows) {
            const box = el('div', 'cw-list')
            const more = el('div', 'cw-list-more')
            box.append(el('div', 'cw-list-title', title))
            const nodes = Array.from({ length: rows }, () => {
                const row = el('div', 'cw-list-row')
                const mark = el('span', 'cw-list-mark')
                const text = el('span')
                row.append(mark, text)
                row.hidden = true
                box.append(row)
                return { row, mark, text }
            })
            box.append(more)
            hud.append(box)
            return {
                set(index, text, color) {
                    const node = nodes[index]
                    if (node === undefined) {
                        return
                    }
                    setText(node.text, text)
                    if (node.mark.style.background !== color) {
                        node.mark.style.background = color
                    }
                },
                setCount(count, extra = 0) {
                    nodes.forEach((node, i) => {
                        node.row.hidden = i >= count
                    })
                    setText(more, extra > 0 ? `+ ${formatCount(extra)} more` : '')
                },
            }
        },
        passes(ledger, open, onToggle) {
            ledgerNow = ledger
            const show = (next: boolean): void => {
                breakdownOpen = next
                breakdown.hidden = !next
                meter.setAttribute('aria-expanded', String(next))
                meter.classList.toggle('is-open', next)
                drawBreakdown()
            }
            show(open)
            meter.addEventListener('click', () => {
                show(!breakdownOpen)
                onToggle(breakdownOpen)
            })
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
            drawBreakdown()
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
        headlineLabel: () => headlineLabel.textContent,
        dispose() {
            hud.remove()
            meter.remove()
            breakdown.remove()
        },
    }
}
