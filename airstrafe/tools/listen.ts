/**
 * What a run sounds like, for somebody who cannot hear: `node tools/listen.ts [folder] [--course first-light]
 * [--preset source] [--skill expert]`. It renders the game's own sound over a bot's run, writes `ride.wav`, and says how
 * loud each part of the sound is on a ramp and in the air, and what every landing was.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import { createServer } from 'vite'

const folder = process.argv[2]?.startsWith('--') === false ? process.argv[2] : 'listen'
const argument = (name: string, fallback: string): string => {
    const at = process.argv.indexOf(`--${name}`)
    return at === -1 ? fallback : (process.argv[at + 1] ?? fallback)
}
const root = fileURLToPath(new URL('..', import.meta.url))
const server = await createServer({ root, logLevel: 'error', server: { port: 5195 } })
await server.listen()
const [address = ''] = server.resolvedUrls?.local ?? []
const browser = await chromium.launch()
const page = await browser.newPage()
// Any page of this address will do: only the modules are wanted.
await page.goto(`${address}LICENSE`)
const asked = { course: argument('course', 'first-light'), preset: argument('preset', 'source'), skill: argument('skill', 'expert') }
const { landings, parts, peak, samples } = (await page.evaluate(`(async ({ course: id, preset, skill }) => {
    const [{ createSound }, { createFeet }, play, { createRun, createRunner }, { clonePreset, steppingOf }] = await Promise.all(
        ['app/sound', 'app/body', 'core/play', 'core/run', 'core/settings'].map((name) => import('/src/' + name + '.ts')),
    )
    const settings = clonePreset(preset)
    const course = play.makeCourse(id, settings)
    const { wallMs } = steppingOf(settings)
    const step = createRunner(course, settings)
    const run = createRun(course, settings)
    const bot = play.makeBot(settings, skill, 3)
    const feet = createFeet()
    const seconds = 30
    const rate = 44100
    const frame = 0.02
    const audio = new OfflineAudioContext(2, seconds * rate, rate)
    const sound = createSound(() => audio)
    sound.start()
    const landings = []
    const onRamp = []
    let owedMs = 0
    for (let at = frame; at < seconds; at += frame) {
        audio.suspend(at).then(() => {
            for (owedMs += frame * 1000; owedMs >= wallMs && run.phase !== 'finished'; owedMs -= wallMs) {
                const velocity = { ...run.mover.velocity }
                step(run, bot(run))
                const touchdown = feet.after(run, velocity, wallMs)
                if (touchdown !== null) {
                    sound.land(touchdown)
                    landings.push(at.toFixed(2) + ' s: into the face ' + touchdown.impact.toFixed(0) + ', clean ' + touchdown.clean.toFixed(2))
                }
            }
            const { velocity: v, rampNormal: n } = run.mover
            const moves = run.phase === 'running'
            onRamp.push(moves ? feet.isDown() : null)
            sound.update(moves ? Math.hypot(v.x, v.y, v.z) : 0, moves && feet.isDown(), -Math.sign(n.x))
            audio.resume()
        })
    }
    const made = await audio.startRendering()
    const [left, right] = [made.getChannelData(0), made.getChannelData(1)]
    // Each part of the sound, heard by itself, on the ramps and between them.
    const parts = []
    for (const [name, low, high] of [['below 100 Hz', 20, 100], ['100 to 250', 100, 250], ['250 to 600', 250, 600], ['600 to 1500', 600, 1500], ['1500 to 4000', 1500, 4000], ['above', 4000, 16000]]) {
        const again = new OfflineAudioContext(1, made.length, rate)
        const source = again.createBufferSource()
        source.buffer = made
        const from = new BiquadFilterNode(again, { type: 'highpass', frequency: low })
        const to = new BiquadFilterNode(again, { type: 'lowpass', frequency: high })
        source.connect(from).connect(to).connect(again.destination)
        source.start()
        const heard = (await again.startRendering()).getChannelData(0)
        const loud = (where) => {
            let sum = 0
            let count = 0
            for (const [i, on] of onRamp.entries()) {
                if (on === where) {
                    for (let k = Math.round((i + 1) * frame * rate); k < Math.round((i + 2) * frame * rate); k += 1) {
                        sum += (heard[k] ?? 0) ** 2
                        count += 1
                    }
                }
            }
            return 10 * Math.log10(sum / Math.max(1, count) + 1e-9)
        }
        parts.push(name.padEnd(14) + loud(true).toFixed(0).padStart(5) + ' dB on a ramp' + loud(false).toFixed(0).padStart(5) + ' dB in the air')
    }
    let peak = 0
    const samples = []
    const end = Math.min(left.length, Math.round((onRamp.lastIndexOf(true) * frame + 1.5) * rate))
    for (let i = 0; i < end; i += 1) {
        peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]))
        samples.push(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), Math.round(Math.max(-1, Math.min(1, right[i])) * 32767))
    }
    return { landings, parts, peak, samples }
})(${JSON.stringify(asked)})`)) as { landings: string[]; parts: string[]; peak: number; samples: number[] }
await browser.close()
await server.close()

const data = Buffer.from(Int16Array.from(samples).buffer)
const head = Buffer.alloc(44)
head.write('RIFF', 0)
head.writeUInt32LE(36 + data.length, 4)
head.write('WAVEfmt ', 8)
head.writeUInt32LE(16, 16)
head.writeUInt16LE(1, 20)
head.writeUInt16LE(2, 22)
head.writeUInt32LE(44_100, 24)
head.writeUInt32LE(44_100 * 4, 28)
head.writeUInt16LE(4, 32)
head.writeUInt16LE(16, 34)
head.write('data', 36)
head.writeUInt32LE(data.length, 40)
mkdirSync(folder, { recursive: true })
writeFileSync(`${folder}/ride.wav`, Buffer.concat([head, data]))
process.stdout.write(`${[...parts, `the loudest moment is ${peak.toFixed(2)} of 1`, ...landings].join('\n')}\n`)
