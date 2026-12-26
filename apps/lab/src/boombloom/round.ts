import { start, resolve } from './battle.ts'
import type { Battle } from './battle.ts'
import { answerLead, at, Drums, section, patterns } from './clock.ts'
import type { Call } from './clock.ts'
import type { createMusic } from './music.ts'
import { queue } from './transport.ts'

export interface Phrase {
    before: Battle
    after: Battle
    startX: number
    call: Call
}

function pickup(before: Battle, startX: number): Phrase {
    return { before, after: before, startX, call: { order: 'Miss', quality: 0 } }
}

// The scheduler can see a decision before the listener. Keep both sides of the
// decision until the picture has passed the final beat of the answer.
export class Round {
    readonly drums = new Drums()
    readonly phrases: Phrase[]
    readonly epoch: number
    readonly stop: () => void
    end = Infinity
    constructor(ctx: AudioContext, music: ReturnType<typeof createMusic>, seed: number, offsetSec: number) {
        const first = pickup(start(seed), 0)
        this.phrases = [first]
        this.epoch = ctx.currentTime + 0.28 - at(-4)
        let phrase = first
        this.stop = queue(
            ctx,
            (beat) => this.epoch + at(beat),
            (beat, time) => {
                const step = beat % 8
                if (step === 0 && beat > 0) {
                    phrase = pickup(phrase.after, phrase.startX + phrase.after.steps * 96)
                    this.phrases.push(phrase)
                }
                const { before } = phrase
                if (step === 4) {
                    phrase.call = this.drums.call(beat - 4)
                    phrase.after = resolve(before, phrase.call)
                    if (phrase.after.done) {
                        this.end = beat + 4
                    }
                }
                const { after } = phrase
                const demo = beat < 0
                const finish = beat === this.end - 1
                music.play(time, {
                    stage: before.stage,
                    beat: beat % section,
                    seconds: at(beat + 1) - at(beat),
                    frenzy: after.frenzy,
                    order: step >= 4 ? phrase.call.order : '',
                    warn: step === 5 && after.danger,
                    impact: step === 6 && (before.danger || after.damage > 0),
                    boss: before.boss,
                    demo,
                    wind: before.wind,
                    finish,
                })
                if (demo) {
                    music.drum(time, Number(patterns.March[beat + 4]))
                }
                return !finish
            },
            -4,
            (beat) =>
                beat % 8 === 4 ? answerLead(beat, offsetSec + (ctx.outputLatency || 0) + (ctx.baseLatency || 0)) : 0.65,
        )
    }
}
