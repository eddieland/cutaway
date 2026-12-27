import { beatSec } from '../clock.ts'
import { rate } from './forge.ts'
import { Mixer } from './mix.ts'
import type { Note, Levels } from './mix.ts'
import { signal } from './voices.ts'

export function playBlock(mixer: Mixer, events: Note[], out: Float32Array) {
    for (const n of events) {
        mixer.add(n, signal(n.id))
    }
    for (let i = 0; i < out.length; i += 128) {
        mixer.render(out.subarray(i, i + 128))
    }
}
export function render(beats: Note[][], settings?: Levels) {
    const mix = new Mixer()
    if (settings) {
        mix.target = settings
        mix.effects = settings.effects
        mix.music = settings.music
    }
    const size = rate * beatSec
    const pcm = new Float32Array(beats.length * size)
    for (const [i, events] of beats.entries()) {
        playBlock(mix, events, pcm.subarray(i * size, (i + 1) * size))
    }
    return pcm
}
