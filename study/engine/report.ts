import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

interface Heap {
    usedSize: number
    backingStorageSize: number
    nodes: number
    jsEventListeners: number
}
interface Sample {
    id: string
    bytes: number
    firstMs: number
    submit: number[]
    complete: number[]
    memory: { before: Heap; after: Heap }
}

function percentile(items: number[], fraction = 0.5) {
    const sorted = items.toSorted((a, b) => a - b)
    const index = (sorted.length - 1) * fraction
    const a = sorted[Math.floor(index)]
    const b = sorted[Math.ceil(index)]
    if (a === undefined || b === undefined) {
        throw new Error('No samples')
    }
    return a + (b - a) * (index - Math.floor(index))
}
const row = (fields: (number | string)[]) => process.stdout.write(`${fields.join('\t')}\n`)
async function summarize(path: string) {
    const report: unknown = JSON.parse(await readFile(path, 'utf8'))
    assert.ok(report !== null && typeof report === 'object' && 'samples' in report && Array.isArray(report.samples))
    const samples = report.samples.filter(
        (r: unknown): r is Sample =>
            r !== null && typeof r === 'object' && 'memory' in r && 'id' in r && 'complete' in r,
    )
    assert.equal(report.samples.length, samples.length)
    row([path, 'bytes', 'first', 'submit', 'frame', 'p95', 'heap', 'delta', 'backing', 'listeners before/after'])
    for (const id of [...new Set(samples.map((s) => s.id))].toSorted()) {
        const runs = samples.filter((s) => s.id === id)
        const frames = runs.flatMap((s) => s.complete)
        const memory = runs.map((s) => s.memory)
        row([
            id,
            percentile(runs.map((r) => r.bytes)),
            percentile(runs.map((r) => r.firstMs)),
            percentile(runs.flatMap((r) => r.submit)).toFixed(1),
            percentile(frames).toFixed(1),
            percentile(frames, 0.95).toFixed(1),
            percentile(memory.map((h) => h.after.usedSize)),
            percentile(memory.map((h) => h.after.usedSize - h.before.usedSize)),
            percentile(memory.map((h) => h.after.backingStorageSize)),
            memory.map((h) => `${h.before.jsEventListeners}/${h.after.jsEventListeners}`).join(','),
        ])
    }
}

async function lines(...files: string[]) {
    const counts = await Promise.all(files.map(async (file) => (await readFile(file, 'utf8')).split('\n').length - 1))
    return counts.reduce((sum, n) => sum + n, 0)
}

const shared = await lines(
    ...[
        'app/dom',
        'app/moods',
        'core/lean',
        'core/wave',
        'core/rng',
        'core/rider',
        'eye',
        'hud',
        'noise',
        'room',
        'surface',
    ].map((name) => `breaker/${name}.ts`),
    'breaker/style.css',
)
const three = await lines(
    ...['app/gfx', 'app/scene', 'app/glow.tsl', 'app/sea.tsl', 'app/textures', 'three'].map(
        (name) => `breaker/${name}.ts`,
    ),
)
const governor = await lines('breaker/core/governor.ts')
const kit = await lines(...['loop', 'audio', 'input', 'score', 'quality'].map((name) => `kit/${name}.ts`))
const clock = await lines('../../packages/core/src/clock.ts')
row(['common', shared, 'Three view', three, 'governor', governor, 'kit', kit, 'clock', clock])
row(['id', 'unique', 'game', 'incl. kit'])
for (const id of 'abcd') {
    const page = [`${id}/main.ts`]
    if (id === 'c') {
        page.push('c/water.ts', 'c/surface.vert', 'c/ocean.frag')
    }
    // oxlint-disable-next-line no-await-in-loop -- print rows in order.
    const unique = await lines(...page)
    const borrows = id === 'b' || id === 'd'
    const game = shared + unique + (id === 'c' ? 0 : three) + (borrows ? 0 : governor)
    row([id, unique, game, game + (borrows ? kit + clock : 0)])
}
const paths = process.argv.slice(2)
for (const name of paths.length > 0 ? paths : ['baseline.json', 'results.json', 'controls.json']) {
    // oxlint-disable-next-line no-await-in-loop -- print reports in order.
    await summarize(name)
}
