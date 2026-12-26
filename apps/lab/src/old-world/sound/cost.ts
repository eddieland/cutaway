import { Mixer, note } from './mix.ts'
import { signal } from './voices.ts'
import { crowd } from './walk.ts'

// Approximate an expensive beat, including a decision through twelve neighboring swings.
// Reuse the event list and the output quantum so the hot loop can be measured independently.
export function stress() {
    const mix = new Mixer(48000)
    const out = new Float32Array(128)
    const events = [
        note('cast', 'music'),
        note('wind', 'music'),
        note('water', 'music'),
        ...crowd(),
        note('answer', 'ready'),
        note('hurt'),
        note('heavy'),
        note('hit'),
        note('charge', 'ready', 0.21),
        note('bread', 'ready', 0.237),
        note('ready', 'ready', 0.306),
        note('crush', 'warning', 0.113),
    ]
    const list = events.map((n) => ({ n, wave: signal(n.id) }))
    function run(beats: number) {
        for (let i = 0; i < beats; i++) {
            for (const pair of list) {
                mix.add(pair.n, pair.wave)
            }
            for (let j = 0; j < 225; j++) {
                mix.render(out)
            }
        }
    }
    return { run, mix }
}
