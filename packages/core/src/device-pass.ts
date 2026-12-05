import type { PassSummaryRow } from './pass-ledger.ts'

/**
 * The device pass: what `/?pass` measures on a phone, as plain data, and the Markdown it hands back. Nothing
 * here reads a clock or touches a browser; the page feeds it numbers.
 */

/** A frame this long missed a refresh of a 60 Hz screen outright. */
export const LONG_FRAME_MS = 25

export interface FrameSummary {
    readonly frames: number
    readonly p50Ms: number
    readonly p95Ms: number
    readonly maxMs: number
    /** Frames longer than `LONG_FRAME_MS`. */
    readonly longFrames: number
}

/**
 * Frame times, kept so that percentiles can be taken afterwards. Storage is allocated once; when it fills,
 * further frames are still counted in `dropped` and otherwise ignored.
 */
export class FrameSeries {
    readonly #ms: Float32Array
    readonly #sorted: Float32Array
    #length = 0
    dropped = 0

    constructor(capacity: number) {
        this.#ms = new Float32Array(capacity)
        this.#sorted = new Float32Array(capacity)
    }

    get length(): number {
        return this.#length
    }

    push(frameMs: number): void {
        if (this.#length === this.#ms.length) {
            this.dropped += 1
            return
        }
        this.#ms[this.#length] = frameMs
        this.#length += 1
    }

    clear(): void {
        this.#length = 0
        this.dropped = 0
    }

    /** Summarize frames `from` up to `to`, by index. The whole series when called with no arguments. */
    summary(from = 0, to = this.#length): FrameSummary {
        const first = Math.max(0, Math.min(from, this.#length))
        const end = Math.max(first, Math.min(to, this.#length))
        const n = end - first
        if (n === 0) {
            return { frames: 0, p50Ms: 0, p95Ms: 0, maxMs: 0, longFrames: 0 }
        }
        const sorted = this.#sorted.subarray(0, n)
        sorted.set(this.#ms.subarray(first, end))
        sorted.sort()
        let longFrames = 0
        for (let i = n - 1; i >= 0 && (sorted[i] ?? 0) > LONG_FRAME_MS; i--) {
            longFrames += 1
        }
        // Nearest rank: the smallest value that at least p of the frames do not exceed.
        const rank = (p: number): number => sorted[Math.min(n - 1, Math.max(0, Math.ceil(p * n) - 1))] ?? 0
        return { frames: n, p50Ms: rank(0.5), p95Ms: rank(0.95), maxMs: sorted[n - 1] ?? 0, longFrames }
    }
}

export type ProbeStatus = 'pass' | 'fail' | 'error' | 'skipped'

/** One automated spike: what was tried and what came back. */
export interface ProbeResult {
    readonly id: string
    readonly name: string
    readonly status: ProbeStatus
    readonly detail: string
}

export interface PassFacts {
    /** What the human calls this device. Goes in the first column of every Measurements row. */
    readonly label: string
    readonly userAgent: string
    readonly backend: string
    readonly tier: string
    /** Vendor, architecture and so on, as far as the browser tells. */
    readonly adapter: string
    readonly features: readonly string[]
    readonly limits: Readonly<Record<string, number>>
    readonly gpuTiming: boolean
    readonly devicePixelRatio: number
    /** The pixel ratio the renderer started at, after the cap. */
    readonly pixelRatio: number
    readonly screenCss: readonly [number, number]
    readonly canvasCss: readonly [number, number]
    readonly cores: number
    /** Gigabytes as the browser reports them (rounded down, capped at 8), or 0 when it does not. */
    readonly memoryGb: number
    /** The display's refresh rate, estimated from idle animation frames. */
    readonly refreshHz: number
}

export interface PassExhibit {
    readonly id: string
    readonly number: string
    readonly title: string
    /** The capture shot whose state was measured. */
    readonly shot: string
    readonly status: 'ok' | 'error' | 'skipped'
    readonly detail: string
    readonly frame: FrameSummary
    /** Main-thread time inside the frame callback. */
    readonly cpu: FrameSummary
    /** Latest GPU time from timestamp queries, or -1 when the device has none. */
    readonly gpuMs: number
    /**
     * The frame by pass over the measurement (D57): 'gpu' from timestamp queries, 'cpu' for the main thread's time to
     * submit each pass where the device has no timer. Optional so that reports stored before it existed still load.
     */
    readonly passSource?: string
    readonly passes?: readonly PassSummaryRow[]
    /** The pixel ratio the governor had settled on by the end. */
    readonly pixelRatio: number
    readonly headlineLabel: string
    readonly counters: Readonly<Record<string, number>>
}

export interface PassSoak {
    readonly id: string
    readonly number: string
    readonly title: string
    readonly status: 'ok' | 'error'
    readonly detail: string
    readonly seconds: number
    /** The first and the last half minute. */
    readonly start: FrameSummary
    readonly end: FrameSummary
    /** Median frame time of each whole minute, in order. */
    readonly minuteP50Ms: readonly number[]
    readonly pixelRatioStart: number
    readonly pixelRatioEnd: number
    /** JavaScript heap in megabytes where the browser reports it, else -1. */
    readonly heapStartMb: number
    readonly heapEndMb: number
}

/** A question the pass put to the human, answered by a tap (spike SW3). */
export interface PassAnswer {
    /** The spike it belongs to, such as 'SW3'. */
    readonly spike: string
    readonly question: string
    readonly answer: string
}

/** A guided step: something the human tries by hand before the phone is put down, and what they said of it. */
export interface PassGuided {
    readonly spike: string
    /** What was open while they tried: an exhibit's id and its query. */
    readonly state: string
    readonly seconds: number
    /** From the exhibit's mount until all of its content had arrived, in milliseconds. */
    readonly readyMs: number
    readonly answers: readonly PassAnswer[]
    /** The exhibit's counters when they finished: what the taps did, beside what was said. */
    readonly counters: Readonly<Record<string, number>>
}

export interface PassReport {
    readonly facts: PassFacts
    /** ISO date of the run. */
    readonly date: string
    readonly warmS: number
    readonly measureS: number
    readonly probes: readonly ProbeResult[]
    readonly exhibits: readonly PassExhibit[]
    readonly soak: PassSoak | null
    /** Optional, as everything added after the first stored reports is. */
    readonly guided?: readonly PassGuided[]
}

/**
 * Whether `&only=` lets an exhibit through. The value is a list separated by commas, and an exhibit passes when its
 * id contains any item: `only=meshlets,lights,engine` is three exhibits, `only=the` every one with "the" in its id,
 * '' all of them.
 */
export function matchesOnly(id: string, only: string): boolean {
    const items = only
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item !== '')
    return items.length === 0 || items.some((item) => id.includes(item))
}

/** The spikes the roadmap still lists unticked, by id: "- [ ] **Spike SW3, ..." gives 'SW3'. */
export function pendingSpikes(roadmapMarkdown: string): string[] {
    return [...roadmapMarkdown.matchAll(/^- \[ \] \*\*Spike (S\w+)/gmu)].map((match) => match[1] ?? '')
}

/**
 * Whether an exhibit's NOTES.md already has a phone's numbers: a row of its Measurements table that the device pass
 * wrote. Such a row's notes begin "Device pass" and a date (`measurementRow` below). An agent's rows, from Node or
 * headless Chromium, do not count.
 */
export function hasPhoneMeasurement(notesMarkdown: string): boolean {
    const start = notesMarkdown.search(/^## Measurements/mu)
    if (start === -1) {
        return false
    }
    const rest = notesMarkdown.slice(start + 3)
    const end = rest.search(/^## /mu)
    const section = end === -1 ? rest : rest.slice(0, end)
    return /^\|.*Device pass \d{4}-\d{2}-\d{2}/mu.test(section)
}

const fixed = (value: number, digits = 1): string => value.toFixed(digits)
const count = (value: number): string => Math.round(value).toLocaleString('en-US')

function frameLine(s: FrameSummary): string {
    return `p50 ${fixed(s.p50Ms)}, p95 ${fixed(s.p95Ms)}, max ${fixed(s.maxMs)} ms; ${s.longFrames} long of ${s.frames}`
}

/** A counter as the HUD would show it: whole numbers with separators, anything else to two places. */
function counterText(value: number): string {
    return Number.isInteger(value) ? count(value) : fixed(value, 2)
}

/** The row for an exhibit's Measurements table: Device, Headline number, CPU ms, GPU ms, Notes. */
export function measurementRow(facts: PassFacts, date: string, run: PassExhibit): string {
    if (run.status !== 'ok') {
        return `| ${facts.label} | not measured | | | ${run.status}: ${run.detail} (${date}) |`
    }
    const of = run.counters['headlineOf']
    const total = of === undefined ? '' : ` of ${counterText(of)}`
    const label = run.headlineLabel === '' ? '' : ` ${run.headlineLabel}`
    const headline = `${counterText(run.counters['headline'] ?? 0)}${total}${label}`
    const others = Object.entries(run.counters)
        .filter(([id]) => id !== 'headline' && id !== 'headlineOf')
        .map(([id, value]) => `${id} ${counterText(value)}`)
        .join(', ')
    const notes =
        `Device pass ${date}, ${facts.backend}, shot \`${run.shot}\`. Frame ${frameLine(run.frame)}. ` +
        `Pixel ratio ${fixed(run.pixelRatio, 2)}. ${others}`
    const gpu = run.gpuMs < 0 ? 'n/a' : fixed(run.gpuMs)
    return `| ${facts.label} | ${headline} | ${fixed(run.cpu.p50Ms)} | ${gpu} | ${notes} |`
}

function passSourceText(report: PassReport): string {
    const source = report.exhibits.find((run) => run.passSource !== undefined)?.passSource
    if (source === 'gpu') {
        return 'GPU timestamp queries'
    }
    return source === 'cpu' ? 'CPU time to submit each pass (this device has no GPU timer)' : 'not measured'
}

/** "scene 2.10 / 2.40, shadow 0.31 / 0.35", largest first. */
export function passCells(rows: readonly PassSummaryRow[]): string {
    return rows
        .toSorted((a, b) => b.p50Ms - a.p50Ms)
        .map((row) => `${row.label} ${fixed(row.p50Ms, 2)} / ${fixed(row.p95Ms, 2)}`)
        .join(', ')
}

function probeLine(probes: readonly ProbeResult[], id: string): string {
    const probe = probes.find((item) => item.id === id)
    return probe === undefined ? 'not run' : `**${probe.status}** (${probe.detail})`
}

function soakLine(soak: PassSoak | null): string {
    if (soak === null) {
        return 'not run.'
    }
    if (soak.status !== 'ok') {
        return `error: ${soak.detail}`
    }
    const byMinute =
        soak.minuteP50Ms.length === 0
            ? ''
            : `Median by minute: ${soak.minuteP50Ms.map((ms) => fixed(ms)).join(', ')} ms. `
    const heap =
        soak.heapStartMb < 0 ? '' : ` JS heap ${fixed(soak.heapStartMb, 0)} MB to ${fixed(soak.heapEndMb, 0)} MB.`
    return (
        `${fixed(soak.seconds / 60)} min of ${soak.number} ${soak.title}, playing itself; the tab survived. ` +
        `First 30 s: ${frameLine(soak.start)}. Last 30 s: ${frameLine(soak.end)}. ${byMinute}` +
        `Pixel ratio ${fixed(soak.pixelRatioStart, 2)} to ${fixed(soak.pixelRatioEnd, 2)}.${heap}`
    )
}

/**
 * The whole report as Markdown, laid out by where each part is pasted: the device table into the README, the
 * spike lines into the roadmap, one row into each exhibit's Measurements table.
 */
export function passMarkdown(report: PassReport): string {
    const { facts, probes } = report
    const limits = Object.entries(facts.limits)
        .map(([name, value]) => `${name} ${count(value)}`)
        .join(', ')
    const lines = [
        `# Device pass: ${facts.label}`,
        '',
        `${report.date}. Each exhibit: ${report.warmS} s warm-up, then ${report.measureS} s measured, untouched.`,
        '',
        '## Device (README, reference devices)',
        '',
        '| Fact | Value |',
        '| ---- | ----- |',
        `| Device | ${facts.label} |`,
        `| Browser | ${facts.userAgent} |`,
        `| Backend, tier | ${facts.backend}, ${facts.tier} |`,
        `| Adapter | ${facts.adapter || 'not reported'} |`,
        `| Screen | ${facts.screenCss[0]} x ${facts.screenCss[1]} CSS px at ${facts.devicePixelRatio}x |`,
        `| Canvas | ${facts.canvasCss[0]} x ${facts.canvasCss[1]} CSS px, drawn at ${facts.pixelRatio}x |`,
        `| Refresh | ${fixed(facts.refreshHz, 0)} Hz |`,
        `| Cores, memory | ${facts.cores}, ${facts.memoryGb === 0 ? 'not reported' : `${facts.memoryGb} GB`} |`,
        `| GPU timing | ${facts.gpuTiming ? 'timestamp queries' : 'none'} |`,
        `| Features | ${facts.features.join(', ') || 'none reported'} |`,
        `| Limits | ${limits || 'none reported'} |`,
        '',
        '## Spikes (ROADMAP, Phase 0 and Phase 4)',
        '',
        `- **S0, soak.** ${facts.label}: ${soakLine(report.soak)}`,
        `- **S1, feature check.** ${facts.label}: compute with a buffer read back, ` +
            `${probeLine(probes, 'compute-readback')}; indirect drawing, ${probeLine(probes, 'indirect-draw')}.`,
        `- **S4, indirect on device.** ${facts.label}: compute writes the instance count, one indirect draw, ` +
            `result read back: ${probeLine(probes, 'indirect-draw')}. The GPU culler against the CPU's test: ` +
            `${probeLine(probes, 'gpu-cull')}.`,
        `- **S5, depth pyramid.** ${facts.label}: compute builds a depth pyramid from a drawn depth texture, read ` +
            `back: ${probeLine(probes, 'depth-pyramid')}.`,
    ]
    for (const probe of probes) {
        const spike = probe.id.startsWith('sr1-')
            ? 'SR1, the walk'
            : probe.id.startsWith('sr2-')
              ? 'SR2, rays a millisecond'
              : ''
        if (spike !== '') {
            lines.push(
                `- **${spike} (ROADMAP, Track R).** ${facts.label}, ${report.date}. ${probe.name}: ` +
                    `**${probe.status}** (${probe.detail}).`,
            )
        }
    }
    for (const step of report.guided ?? []) {
        const said = step.answers.map((item) => `${item.question} **${item.answer}**.`).join(' ')
        const counted = Object.entries(step.counters)
            .map(([id, value]) => `${id} ${counterText(value)}`)
            .join(', ')
        lines.push(
            `- **${step.spike} (ROADMAP, Track W and W2).** ${facts.label}, ${report.date}: tried for ` +
                `${fixed(step.seconds, 0)} s in \`${step.state}\`, which took ${count(step.readyMs)} ms to arrive. ` +
                `${said}${counted === '' ? '' : ` Counted: ${counted}.`}`,
        )
    }
    lines.push(
        '',
        "## Measurements (one row for each exhibit's NOTES.md)",
        '',
        'Columns: Device, Headline number, CPU ms (median), GPU ms, Notes. A long frame is over ' +
            `${LONG_FRAME_MS} ms.`,
    )
    for (const run of report.exhibits) {
        lines.push(
            '',
            `### ${run.number} ${run.title} (exhibits/${run.id}/NOTES.md)`,
            '',
            measurementRow(facts, report.date, run),
        )
    }
    lines.push(
        '',
        '## Passes (ARCHITECTURE, performance budgets; E5.1)',
        '',
        `Milliseconds per pass, median and 95th percentile over the measurement. Source: ${passSourceText(report)}.`,
        '',
        '| Exhibit | Passes, p50 / p95 ms |',
        '| ------- | -------------------- |',
    )
    for (const run of report.exhibits) {
        if (run.status === 'ok' && run.passes !== undefined && run.passes.length > 0) {
            lines.push(`| ${run.number} | ${passCells(run.passes)} |`)
        }
    }
    lines.push(
        '',
        '## Budgets (ARCHITECTURE, performance budgets)',
        '',
        '| Exhibit | Frame p50 | Frame p95 | Max | Long frames | CPU p50 | CPU p95 | Draw calls | Pixel ratio |',
        '| ------- | --------- | --------- | --- | ----------- | ------- | ------- | ---------- | ----------- |',
    )
    for (const run of report.exhibits) {
        if (run.status !== 'ok') {
            lines.push(`| ${run.number} | ${run.status} | | | | | | | |`)
            continue
        }
        const { frame, cpu } = run
        lines.push(
            `| ${run.number} | ${fixed(frame.p50Ms)} | ${fixed(frame.p95Ms)} | ${fixed(frame.maxMs)} | ` +
                `${frame.longFrames} of ${frame.frames} | ${fixed(cpu.p50Ms)} | ${fixed(cpu.p95Ms)} | ` +
                `${count(run.counters['drawCalls'] ?? 0)} | ${fixed(run.pixelRatio, 2)} |`,
        )
    }
    return `${lines.join('\n')}\n`
}
