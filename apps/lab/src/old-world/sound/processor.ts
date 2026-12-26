import { Mixer } from './mix.ts'
import type { Levels, Note } from './mix.ts'
import type { Cue } from './voices.ts'

// AudioWorkletGlobalScope isn't in lib.dom.
declare const sampleRate: number
declare const currentTime: number
declare class AudioWorkletProcessor {
    port: MessagePort
}
declare function registerProcessor(name: string, ctor: typeof Brass): void

export interface Strike {
    note: Note
    pcm: Float32Array<ArrayBuffer> | undefined
}
export type Message = { at: number; strikes: Strike[] } | { levels: Levels } | 'clear'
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
                if (!this.mix.count) {
                    this.mix.music = data.levels.music
                    this.mix.effects = data.levels.effects
                }
            } else {
                // A single message keeps the warning and contacts on the same sample clock.
                const lead = Math.max(0, data.at - currentTime)
                for (const { note, pcm } of data.strikes) {
                    if (pcm) {
                        this.bank[note.id] = pcm
                    }
                    const wave = this.bank[note.id]
                    if (wave) {
                        this.mix.add(note, wave, lead)
                    }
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
