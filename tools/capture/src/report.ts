/**
 * What a slice of the capture leaves behind, and how the slices of one run are merged into one answer (D87).
 * Each `--shard n/m` job writes `slice-n-of-m.json` when it ends; the merge reads them all.
 */

/** One shot, lifecycle check or gallery check. */
export interface ResultEntry {
    readonly name: string
    readonly seconds: number
    /** Empty if it passed. Each begins with the check's name. */
    readonly problems: readonly string[]
}

export interface SliceReport {
    readonly slice: number
    readonly of: number
    readonly results: readonly ResultEntry[]
}

export interface Merged {
    /** Everything wrong: a shot's problems, and a slice that never reported. */
    readonly problems: readonly string[]
    /** The report, as Markdown. */
    readonly markdown: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null
}

function isEntry(value: unknown): value is ResultEntry {
    return (
        isRecord(value) &&
        typeof value['name'] === 'string' &&
        typeof value['seconds'] === 'number' &&
        Array.isArray(value['problems']) &&
        value['problems'].every((problem) => typeof problem === 'string')
    )
}

/** A slice's file, read back. `null` if it is not one. */
export function parseSlice(text: string): SliceReport | null {
    try {
        const value: unknown = JSON.parse(text)
        if (
            isRecord(value) &&
            typeof value['slice'] === 'number' &&
            typeof value['of'] === 'number' &&
            Array.isArray(value['results']) &&
            value['results'].every(isEntry)
        ) {
            return { slice: value['slice'], of: value['of'], results: value['results'] }
        }
    } catch {
        // Not JSON: not a slice.
    }
    return null
}

const minutes = (seconds: number): string => (seconds / 60).toFixed(1)

/**
 * One answer from the slices of a run that was planned as `expected` slices. A slice that crashed or was
 * cancelled wrote no file, so a missing slice is a problem, not a pass: "no failures" must mean everything ran.
 */
export function mergeSlices(slices: readonly SliceReport[], expected: number): Merged {
    const problems: string[] = []
    const rows: string[] = []
    const entries: ResultEntry[] = []
    for (let slice = 1; slice <= expected; slice++) {
        const found = slices.filter((report) => report.slice === slice && report.of === expected)
        const [report] = found
        if (report === undefined || found.length > 1) {
            problems.push(`slice ${slice} of ${expected}: ${found.length} reports, expected one`)
            rows.push(`| ${slice} | no report | | |`)
            continue
        }
        const failed = report.results.filter((entry) => entry.problems.length > 0)
        let seconds = 0
        for (const entry of report.results) {
            seconds += entry.seconds
            entries.push(entry)
            // A problem already begins with the name of its check.
            problems.push(...entry.problems)
        }
        rows.push(`| ${slice} | ${report.results.length} | ${failed.length} | ${minutes(seconds)} |`)
    }
    const stray = slices.filter((report) => report.of !== expected || report.slice < 1 || report.slice > expected)
    for (const report of stray) {
        problems.push(`slice ${report.slice} of ${report.of} does not belong to a run of ${expected}`)
    }
    const names = entries.map((entry) => entry.name)
    for (const twice of new Set(names.filter((name, at) => names.indexOf(name) !== at))) {
        problems.push(`${twice}: ran in more than one slice`)
    }

    const total = entries.reduce((sum, entry) => sum + entry.seconds, 0)
    const slowest = entries.toSorted((a, b) => b.seconds - a.seconds).slice(0, 10)
    const lines = [
        `## Capture: ${problems.length === 0 ? 'passed' : `${problems.length} problem(s)`}`,
        '',
        `${entries.length} checks in ${expected} slice(s), ${minutes(total)} minutes of capturing in all.`,
        '',
        ...(problems.length === 0 ? [] : [...problems.map((problem) => `- ${problem}`), '']),
        '| Slice | Checks | Failed | Minutes |',
        '| ----- | ------ | ------ | ------- |',
        ...rows,
        '',
        `Slowest, in seconds: ${slowest.map((entry) => `${entry.name} ${Math.round(entry.seconds)}`).join(', ')}`,
    ]
    return { problems, markdown: `${lines.join('\n')}\n` }
}
