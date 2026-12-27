// Renders sounds and measures them, for people and agents who cannot hear them. Usage:
//   npx tsx tools/listen.ts [group or sound ...] [--word marmalade] [--across 4] [--out name] [--wav]
// Groups: voices ages effects crowd calls scenes music. A sound's name is in src/stage/lab/sounds.ts, such as
// voice:thunder:roar:0.2, effect:step:mud or mood:fair:20. Each goes through the whole mixer in an offline context.
// Prints a table, and draws .shots/<name>.png: spectrograms with the pitch in blue. `--wav` also saves the sounds.
// `--kinds a,b,c` checks that the nine kinds of voice can be told apart over those words, and the words over the kinds.
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { parseArgs } from 'node:util'

import { createServer } from 'vite'

/** The part of Playwright this tool uses. */
interface Page {
    on: (event: 'console' | 'pageerror', heard: (message: { text?: () => string; message?: string }) => void) => void
    goto: (url: string) => Promise<unknown>
    waitForFunction: (code: string) => Promise<unknown>
    evaluate: (code: string) => Promise<unknown>
    screenshot: (options: { path: string; fullPage: boolean }) => Promise<unknown>
    addStyleTag: (options: { content: string }) => Promise<unknown>
}
interface Playwright {
    chromium: { launch: () => Promise<{ newPage: (options: object) => Promise<Page>; close: () => Promise<void> }> }
}
interface Heard {
    measures: Record<string, number>
    nodes: number
    pcm: string
    rate: number
}

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
        word: { type: 'string', default: 'marmalade' },
        across: { type: 'string', default: '4' },
        out: { type: 'string', default: 'listen' },
        wav: { type: 'boolean', default: false },
        kinds: { type: 'string' },
    },
})

const server = await createServer({ server: { port: 0, hmr: false, watch: null }, logLevel: 'error' })
await server.listen()
const { chromium } = createRequire(import.meta.url)(process.env['PLAYWRIGHT_PATH'] ?? 'playwright') as Playwright
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1500, height: 900 } })
page.on('console', (message) => console.log('[console]', message.text?.()))
page.on('pageerror', (error) => console.log('[pageerror]', error.message))
await page.goto(`${server.resolvedUrls?.local[0] ?? ''}lab.html?view=sounds&still`)
await page.waitForFunction('globalThis.listen')
await page.addStyleTag({ content: 'html, body { height: auto !important; overflow: visible !important }' })
mkdirSync('.shots', { recursive: true })

const listen = async (names: readonly string[], across: number): Promise<Heard[]> =>
    (await page.evaluate(`globalThis.listen(${JSON.stringify(names)}, ${across})`)) as Heard[]

if (values.kinds) {
    await tellApart(values.kinds.split(','))
} else {
    const groups = positionals.length > 0 ? positionals : ['voices']
    const names: string[] = []
    for (const group of groups) {
        // oxlint-disable-next-line no-await-in-loop -- the names are wanted in order, and each takes no time
        names.push(...((await page.evaluate(`globalThis.listenNames('${group}', '${values.word}')`)) as string[]))
    }
    const sounds = await listen(names, Number(values.across))
    table(names, sounds)
    await page.screenshot({ path: `.shots/${values.out}.png`, fullPage: true })
    console.log(`.shots/${values.out}.png`)
    if (values.wav) {
        for (const [i, s] of sounds.entries()) {
            writeFileSync(`.shots/${names[i]?.replaceAll(/[^\w.]+/gu, '-') ?? i}.wav`, wav(s))
        }
    }
}
await browser.close()
await server.close()

function table(names: readonly string[], sounds: readonly Heard[]): void {
    const columns: [title: string, read: (s: Heard) => string][] = [
        ['peak', (s) => value(s, 'peak').toFixed(2)],
        ['clip', (s) => String(value(s, 'clipped'))],
        ['dc', (s) => value(s, 'dc').toFixed(4)],
        ['loudest', (s) => value(s, 'loudest').toFixed(1)],
        ['average', (s) => value(s, 'average').toFixed(1)],
        ['length', (s) => value(s, 'lengthS').toFixed(2)],
        ['centroid', (s) => value(s, 'centroidHz').toFixed(0)],
        ['phone', (s) => value(s, 'phone').toFixed(2)],
        ['voiced', (s) => value(s, 'voiced').toFixed(2)],
        ['pitch', (s) => value(s, 'pitchHz').toFixed(0)],
        ['low', (s) => value(s, 'lowHz').toFixed(0)],
        ['high', (s) => value(s, 'highHz').toFixed(0)],
        ['rise', (s) => value(s, 'rise').toFixed(1)],
        ['onsets', (s) => value(s, 'onsets').toFixed(1)],
        ['flutter', (s) => value(s, 'flutter').toFixed(2)],
        ['nodes', (s) => String(s.nodes)],
    ]
    console.log(''.padEnd(30), ...columns.map(([title]) => title.padStart(8)))
    for (const [i, s] of sounds.entries()) {
        console.log((names[i] ?? '').padEnd(30), ...columns.map(([, read]) => read(s).padStart(8)))
    }
}

function value(s: Heard, key: string): number {
    return s.measures[key] ?? 0
}

function minus(p: readonly number[], q: readonly number[]): number[] {
    return p.map((x, k) => x - (q[k] ?? 0))
}

/**
 * Puts three takes of every voice at points made of what can be measured. Asks of each: is its nearest neighbor among
 * other animals the same kind of sound? Is its nearest neighbor among the same kind the same animal?
 */
async function tellApart(words: readonly string[]): Promise<void> {
    const kinds = (await page.evaluate(`globalThis.listenNames('voices', '')`)) as string[]
    const ids = kinds.map((k) => k.split(':')[2] ?? '')
    const names = [0, 1, 2].flatMap((take) =>
        words.flatMap((word) => ids.map((kind) => `voice:${word}:${kind}:0.6::${take}`)),
    )
    const raw = (await listen(names, ids.length)).map((s) => [
        Math.log(value(s, 'lengthS')),
        Math.log2(Math.max(60, value(s, 'pitchHz'))),
        value(s, 'rise'),
        value(s, 'voiced'),
        value(s, 'onsets'),
        value(s, 'flutter'),
        Math.log2(Math.max(1, value(s, 'highHz')) / Math.max(1, value(s, 'lowHz'))),
        Math.max(-50, value(s, 'b500')),
        Math.max(-50, value(s, 'b1000')),
        Math.max(-50, value(s, 'b2000')),
        Math.max(-50, value(s, 'b4000')),
        Math.max(-50, value(s, 'b12000')),
    ])
    // Every measure counts the same, whatever its unit.
    const spread = (raw[0] ?? []).map((_, k) => {
        const list = raw.map((p) => p[k] ?? 0)
        const mean = list.reduce((sum, x) => sum + x, 0) / list.length
        return Math.sqrt(list.reduce((sum, x) => sum + (x - mean) ** 2, 0) / list.length) || 1
    })
    const points = raw.map((p) => p.map((x, k) => x / (spread[k] ?? 1)))
    const rows = names.map((name, i) => ({
        word: name.split(':')[1] ?? '',
        kind: name.split(':')[2] ?? '',
        p: points[i] ?? [],
    }))
    type Row = (typeof rows)[number]
    const nearest = (r: Row, among: readonly Row[]): Row | undefined =>
        among.toSorted((a, b) => Math.hypot(...minus(a.p, r.p)) - Math.hypot(...minus(b.p, r.p)))[0]
    let kindsRight = 0
    let wordsRight = 0
    const wrong = new Map<string, number>()
    for (const r of rows) {
        const kindGuess = nearest(
            r,
            rows.filter((o) => o.word !== r.word),
        )?.kind
        const wordGuess = nearest(
            r,
            rows.filter((o) => o.kind === r.kind && o !== r),
        )?.word
        kindsRight += kindGuess === r.kind ? 1 : 0
        wordsRight += wordGuess === r.word ? 1 : 0
        for (const [is, guess] of [
            [r.kind, kindGuess],
            [r.word, wordGuess],
        ]) {
            if (is !== guess) {
                wrong.set(`${is} -> ${guess}`, (wrong.get(`${is} -> ${guess}`) ?? 0) + 1)
            }
        }
    }
    console.log(`kind: ${kindsRight} of ${rows.length} (chance ${(rows.length / ids.length).toFixed(0)})`)
    console.log(`animal: ${wordsRight} of ${rows.length} (chance ${(rows.length / words.length).toFixed(0)})`)
    console.log('   ', [...wrong].map(([what, times]) => `${what} x${times}`).join(', '))
    await page.screenshot({ path: `.shots/${values.out}.png`, fullPage: true })
    console.log(`.shots/${values.out}.png`)
}

function wav(s: Heard): Buffer {
    const data = Buffer.from(s.pcm, 'base64')
    const head = Buffer.alloc(44)
    head.write('RIFF', 0)
    head.writeUInt32LE(36 + data.length, 4)
    head.write('WAVEfmt ', 8)
    head.writeUInt32LE(16, 16)
    head.writeUInt16LE(1, 20)
    head.writeUInt16LE(2, 22)
    head.writeUInt32LE(s.rate, 24)
    head.writeUInt32LE(s.rate * 4, 28)
    head.writeUInt16LE(4, 32)
    head.writeUInt16LE(16, 34)
    head.write('data', 36)
    head.writeUInt32LE(data.length, 40)
    return Buffer.concat([head, data])
}
