import { Mixer } from './mix.ts'
import type { Levels, Note } from './mix.ts'
import type { Cue } from './voices.ts'

// AudioWorkletGlobalScope isn't in lib.dom.
declare const sampleRate: number
declare class AudioWorkletProcessor {
    port: MessagePort
}
declare function registerProcessor(name: string, ctor: typeof Brass): void

export type Message = { note: Note; pcm: Float32Array<ArrayBuffer> | undefined } | { levels: Levels } | 'clear'
class Brass extends AudioWorkletProcessor {
    mix = new Mixer(sampleRate)
    bank: Partial<Record<Cue, Float32Array<ArrayBuffer>>> = {}
    constructor() {
        super()
        this.port.addEventListener('message', ({ data }: MessageEvent<Message>) => {
            if (data === 'clear') {
                this.mix.clear()
            } else if ('levels' in data) {
                this.mix.target = data.levels
            } else {
                const { note, pcm } = data
                if (pcm) {
                    this.bank[note.id] = pcm
                }
                const wave = this.bank[note.id]
                if (wave) {
                    this.mix.add(note, wave)
                }
            }
        })
        this.port.start()
    }

    process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
        const channel = outputs[0]?.[0]
        if (channel) {
            this.mix.render(channel)
        }
        return true
    }
}
registerProcessor('bellwick', Brass)
