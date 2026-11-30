/**
 * Journeys through E15's generated world, as a Markdown table. The same harness the exhibit's
 * tests assert on (exhibits/15-infinite/src/journey.ts).
 *
 *   node tools/journeys/src/infinite.ts
 *
 * The output is pasted into exhibits/15-infinite/NOTES.md.
 */
import { runInfiniteJourney } from '@cutaway/exhibit-15-infinite/journey'
import type { InfiniteJourneyOptions } from '@cutaway/exhibit-15-infinite/journey'

/** One Markdown table row. */
function row(...cells: (string | number)[]): void {
    console.log(`| ${cells.join(' | ')} |`)
}

const JOURNEYS: readonly (readonly [string, InfiniteJourneyOptions])[] = [
    ['Weave, 8 m/s, 5 min', { path: 'weave', seconds: 300, speedMPerS: 8, real: true }],
    ['Straight, 40 m/s, 5 min', { path: 'straight', seconds: 300, speedMPerS: 40, real: true }],
    ['Wander, 20 m/s, 5 min', { path: 'wander', seconds: 300, speedMPerS: 20, real: true }],
    [
        'There and back 400 m, 20 m/s, 4 min',
        { path: 'shuttle', seconds: 240, speedMPerS: 20, shuttleM: 400, real: true },
    ],
    ['Pacing 12 m, 8 m/s, 2 min', { path: 'shuttle', seconds: 120, speedMPerS: 8, shuttleM: 12, real: true }],
    ['Weave, 8 m/s, 2 MB of memory', { path: 'weave', seconds: 300, speedMPerS: 8, memoryBudgetMb: 2, real: true }],
    [
        'Straight, 40 m/s, one worker at 80 ms a chunk',
        { path: 'straight', seconds: 120, speedMPerS: 40, workers: 1, generateS: 0.08 },
    ],
    [
        'Straight, 40 m/s, one worker at 200 ms a chunk',
        { path: 'straight', seconds: 120, speedMPerS: 40, workers: 1, generateS: 0.2 },
    ],
]

row(
    'Journey',
    'Distance',
    'Hole-ticks',
    'Generated',
    'Made again',
    'Mismatches',
    'Twice at once',
    'Peak in memory',
    'Mean wait',
    'Bytes downloaded',
)
row('---', '---', '---', '---', '---', '---', '---', '---', '---', '---')
for (const [name, options] of JOURNEYS) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- one journey at a time keeps the rows in order
    const result = await runInfiniteJourney(options)
    const { stats } = result
    row(
        name,
        `${(result.distanceM / 1000).toFixed(1)} km`,
        result.holeTicks,
        result.generated,
        result.regenerated,
        options.real === true ? result.mismatches : 'n/a',
        result.duplicateRequests + result.generatedWhileHeld,
        `${result.peakLive} chunks`,
        `${Math.round((stats.waitSumS / Math.max(1, stats.arrivals)) * 1000)} ms`,
        stats.downloadedBytes,
    )
}
