/**
 * Journey simulations, as Markdown tables. The same harness the tests assert on
 * (packages/stream/src/journey.ts), run over a grid of speeds and networks.
 *
 *   node tools/journeys/src/report.ts
 *
 * The output is pasted into exhibits/12-the-conveyor/NOTES.md.
 */
import { runJourney } from '@cutaway/stream'

const NETWORKS = ['4g', '3g', 'slow3g', 'thin'] as const
const SPEEDS = [8, 16, 32] as const

/** One Markdown table row. */
function row(...cells: (string | number)[]): void {
    console.log(`| ${cells.join(' | ')} |`)
}

function megabytes(bytes: number): string {
    return `${(bytes / 2 ** 20).toFixed(1)} MB`
}

console.log('### Weave, 120 s (7,200 ticks) per cell: hole-ticks ahead of the camera\n')
row('Network', 'Speed', 'Default', 'No heading priority', 'No concurrency cap', 'Requests', 'Mean wait', 'Peak memory')
row('---', '---', '---', '---', '---', '---', '---', '---')
for (const network of NETWORKS) {
    for (const speedMPerS of SPEEDS) {
        const base = { path: 'weave', seconds: 120, speedMPerS, network } as const
        // oxlint-disable-next-line eslint/no-await-in-loop -- one cell at a time keeps the rows in order
        const [normal, round, uncapped] = await Promise.all([
            runJourney(base),
            runJourney({ ...base, policy: { headingWeight: 0 } }),
            runJourney({ ...base, policy: { maxConcurrent: Infinity } }),
        ])
        row(
            network,
            `${speedMPerS} m/s`,
            normal.holeTicks,
            round.holeTicks,
            uncapped.holeTicks,
            normal.stats.requests,
            `${normal.meanWaitS.toFixed(2)} s`,
            megabytes(normal.peakReservedBytes),
        )
    }
}

console.log('\n### Shuttle across a boundary, 120 s at 6 m/s on 4G\n')
row('Setting', 'Requests', 'Reloads', 'Evictions')
row('---', '---', '---', '---')
const shuttle = { path: 'shuttle', seconds: 120, speedMPerS: 6, network: '4g' } as const
const band = await runJourney(shuttle)
const noBand = await runJourney({ ...shuttle, policy: { keepRadiusM: 0 } })
row('Two radii (default)', band.stats.requests, band.stats.reloads, band.stats.evictions)
row('One radius (no hysteresis)', noBand.stats.requests, noBand.stats.reloads, noBand.stats.evictions)

console.log('\n### Five minutes (18,000 ticks) on 4G at default settings\n')
row(
    'Path',
    'Speed',
    'Hole-ticks',
    'Duplicate requests',
    'Reloads',
    'Requests',
    'Cancelled',
    'Over budget',
    'Peak memory',
)
row('---', '---', '---', '---', '---', '---', '---', '---', '---')
for (const [path, speedMPerS] of [
    ['weave', 8],
    ['straight', 16],
    ['wander', 12],
    ['weave', 40],
] as const) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one journey at a time keeps the rows in order
    const result = await runJourney({ path, seconds: 300, speedMPerS, network: '4g' })
    row(
        path,
        `${speedMPerS} m/s`,
        result.holeTicks,
        result.duplicateRequests,
        result.stats.reloads,
        result.stats.requests,
        result.stats.cancelled,
        result.stats.maxOverBudgetBytes,
        megabytes(result.peakReservedBytes),
    )
}

console.log('\n### Faults and limits, weave at 8 m/s on 4G, 120 s\n')
row('Condition', 'Hole-ticks', 'Failures', 'Retries', 'Memory evictions', 'Bytes over budget')
row('---', '---', '---', '---', '---', '---')
const calm = { path: 'weave', seconds: 120, speedMPerS: 8, network: '4g' } as const
const failing = await runJourney({ ...calm, failureRate: 0.2 })
const tight = await runJourney({ ...calm, policy: { memoryBudgetBytes: 8_000_000 } })
for (const [name, result] of [
    ['One request in five fails', failing],
    ['8 MB memory budget', tight],
] as const) {
    const { stats } = result
    row(name, result.holeTicks, stats.failures, stats.retries, stats.memoryEvictions, stats.maxOverBudgetBytes)
}
