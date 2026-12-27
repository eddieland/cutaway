import type { Order } from '../combat/bout.ts'
import { rate } from './forge.ts'
import { signal } from './voices.ts'
import type { Cue } from './voices.ts'

// A listener trained on the isolated instruments. Project onto a short patch of each attack.
// The only live input is a mono PCM block synchronized to the public 600 ms clock.
function ear(id: Cue, at: number, duration: number) {
    const wave = signal(id)
    const start = Math.round(at * rate)
    const length = Math.round(duration * rate)
    let norm = 0
    for (let i = 0; i < length; i++) {
        norm += (wave[i] ?? 0) ** 2
    }
    return (pcm: Float32Array) => {
        let cross = 0
        for (let i = 0; i < length; i++) {
            cross += (wave[i] ?? 0) * (pcm[i + start] ?? 0)
        }
        return cross / norm
    }
}
const tests = {
    rook: ear('rook', 0.113, 0.175),
    second: ear('second', 0.113, 0.112),
    nip: ear('nip', 0.113, 0.139),
    hoof: ear('hoof', 0.113, 0.169),
    crush: ear('crush', 0.113, 0.194),
    ready: ear('ready', 0.306, 0.092),
    edge: ear('edge', 0.26, 0.108),
    charge: ear('charge', 0.205, 0.125),
    bread: ear('bread', 0.237, 0.147),
}
export function listen(pcm: Float32Array) {
    const danger =
        tests.hoof(pcm) > 0.18
            ? 'hoof'
            : tests.crush(pcm) > 0.19
              ? 'crush'
              : tests.nip(pcm) > 0.19
                ? 'nip'
                : tests.rook(pcm) > 0.44
                  ? 'rook'
                  : tests.second(pcm) > 0.4
                    ? 'second'
                    : ''
    const order: Order =
        (danger === 'hoof' || danger === 'crush') && tests.edge(pcm) < 0.23
            ? 'back'
            : danger && tests.ready(pcm) > 0.22
              ? 'answer'
              : tests.charge(pcm) > 0.24
                ? 'flare'
                : tests.bread(pcm) > 0.18
                  ? 'eat'
                  : 'wait'
    return { danger, order }
}
