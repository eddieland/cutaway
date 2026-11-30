/**
 * Spike S3 in a browser: open /spike-s3.html on a phone, wait, and copy the numbers into
 * the phone column of decision D17. In development the result is also sent through the
 * device bridge to .lab/device.ndjson.
 */
import { report } from '@cutaway/shell'
import { pickSamples } from '@cutaway/spike-s3'
import type { SpikeRow } from '@cutaway/spike-s3'

interface WorldManifest {
    dir: string
    sizeChunks: number
    chunkSizeM: number
    liveBytes: number[]
}

function isManifest(value: unknown): value is WorldManifest {
    return typeof value === 'object' && value !== null && 'dir' in value && 'liveBytes' in value
}

function isResult(value: unknown): value is { rows?: SpikeRow[]; error?: string } {
    return typeof value === 'object' && value !== null && ('rows' in value || 'error' in value)
}

const status = document.querySelector('#status')
const out = document.querySelector('#out')
const base = `${import.meta.env.BASE_URL}baked/`

function show(rows: readonly SpikeRow[]): void {
    if (out === null) {
        return
    }
    const table = document.createElement('table')
    const head = ['chunk', 'vertices', 'recipe ms', 'geometry ms', 'glb ms', 'recipe + AO ms']
    const header = table.insertRow()
    for (const text of head) {
        header.append(Object.assign(document.createElement('th'), { textContent: text }))
    }
    for (const row of rows) {
        const cells = [
            row.sample,
            String(row.vertices),
            row.recipeMs.toFixed(2),
            row.geometryMs.toFixed(3),
            row.glbMs.toFixed(2),
            row.recipeBakedMs.toFixed(1),
        ]
        const line = table.insertRow()
        for (const text of cells) {
            line.insertCell().textContent = text
        }
    }
    const copy = document.createElement('textarea')
    copy.readOnly = true
    copy.value = JSON.stringify({ ua: navigator.userAgent, rows })
    out.replaceChildren(table, copy)
}

async function main(): Promise<void> {
    const manifest: unknown = await (await fetch(`${base}world.json`)).json()
    if (!isManifest(manifest)) {
        throw new Error('world.json is malformed')
    }
    const kit = await (await fetch(`${base}kit.bin`)).arrayBuffer()
    const names = ['lightest', 'median', 'heaviest']
    const samples = await Promise.all(
        pickSamples(manifest.liveBytes).map(async (index, i) => {
            const n = manifest.sizeChunks
            const url = `${base}${manifest.dir}${index % n}_${Math.floor(index / n)}.bin`
            return { name: names[i] ?? '', recipe: await (await fetch(url)).arrayBuffer() }
        }),
    )
    const worker = new Worker(new URL('./spike-s3.worker.ts', import.meta.url), { type: 'module' })
    worker.addEventListener('message', (event: MessageEvent<unknown>) => {
        const result = event.data
        if (!isResult(result)) {
            return
        }
        if (result.rows !== undefined) {
            show(result.rows)
            if (status !== null) {
                status.textContent = 'Done. Medians of 30 rounds, decoded in a worker.'
            }
            if (import.meta.env.DEV) {
                report('spike-s3', result.rows)
            }
            document.body.dataset['done'] = '1'
        } else if (status !== null) {
            status.textContent = `Failed: ${result.error ?? ''}`
        }
        worker.terminate()
    })
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- a Worker, not a window: there is no origin argument
    worker.postMessage({ kit, samples, chunkSizeM: manifest.chunkSizeM, rounds: 30 })
}

try {
    await main()
} catch (error) {
    if (status !== null) {
        status.textContent = `Failed: ${String(error)}`
    }
}
