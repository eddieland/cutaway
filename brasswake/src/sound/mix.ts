import { rate } from './forge.ts'
import type { Cue } from './voices.ts'

// The queue is part of the cap. Reserve the center of the speaker for the decision due this tick.
export const rank = { music: 0, crowd: 1, ground: 2, contact: 3, ready: 4, warning: 5 } as const
export type Lane = keyof typeof rank
export interface Note {
    id: Cue
    caption?: string
    lane: Lane
    delay: number
    level: number
    speed: number
}
export function note(id: Cue, lane: Lane = 'contact', delay = 0, level = 1, speed = 1): Note {
    return { id, lane, delay, level, speed }
}
export interface Levels {
    music: number
    effects: number
    phone: boolean
}
export const defaults: Levels = { music: 0.72, effects: 0.85, phone: false }
export const limit = 12

function freeSlot() {
    return { pcm: new Float32Array(0), pos: 0, step: 1, priority: -1, level: 0, wait: 0, last: 0 }
}

// Mono by construction. One worklet renders the game, the inspection sheet and the bot's input.
export class Mixer {
    slots = Array.from({ length: limit }, freeSlot)
    count = 0
    peak = 0
    rejected = 0
    stolen = 0
    music = defaults.music
    effects = defaults.effects
    target: Levels = defaults
    private low = 0
    private middle = 0
    private duck = 1
    private hold = 0
    private tail = 0
    private hz: number
    constructor(hz = rate) {
        this.hz = hz
    }
    clear() {
        for (const slot of this.slots) {
            this.tail += slot.last
            slot.priority = -1
            slot.last = 0
        }
        this.count = this.hold = 0
    }
    add(n: Note, pcm: Float32Array<ArrayBuffer>, lead = 0) {
        let weakest = this.slots[0]
        let others = 0
        for (const slot of this.slots) {
            if (slot.priority === rank.crowd) {
                others++
            }
            if (!weakest || slot.priority < weakest.priority) {
                weakest = slot
            }
        }
        const priority = rank[n.lane]
        if (!weakest || weakest.priority >= priority || (n.lane === 'crowd' && others >= 3)) {
            this.rejected++
            return
        }
        if (weakest.priority >= 0) {
            this.tail += weakest.last
            this.stolen++
        } else {
            this.count++
            this.peak = Math.max(this.peak, this.count)
        }
        weakest.priority = priority
        weakest.pcm = pcm
        weakest.level = n.level * (n.lane === 'crowd' ? 0.24 : 1)
        weakest.wait = Math.round((n.delay + lead) * this.hz)
        weakest.pos = weakest.last = 0
        weakest.step = (n.speed * rate) / this.hz
        if (priority >= rank.ready) {
            this.hold = Math.max(this.hold, weakest.wait + Math.round(this.hz * 0.41))
        }
    }
    // No arrays, closures or node creation in this path, even when a tail expires.
    render(out: Float32Array) {
        out.fill(0)
        for (const v of this.slots) {
            if (v.priority < 0) {
                continue
            }
            const start = v.wait
            v.wait = Math.max(0, v.wait - out.length)
            const volume = v.priority === rank.music ? this.music : this.effects
            const gain = v.level * volume * (v.priority <= rank.ground ? this.duck : 1)
            // Guard both reads. Even one out-of-bounds interpolation makes V8 box subsequent samples.
            let pos = v.pos
            let last = v.last
            for (let i = start; i < out.length; i++) {
                const k = Math.floor(pos)
                if (k + 1 >= v.pcm.length) {
                    v.priority = -1
                    last = 0
                    this.count--
                    break
                }
                const a = v.pcm[k] ?? 0
                last = gain * (a + (pos - k) * ((v.pcm[k + 1] ?? 0) - a))
                out[i] = (out[i] ?? 0) + last
                pos += v.step
            }
            v.pos = pos
            v.last = last
        }
        const seconds = out.length / this.hz
        const fade = 1 - Math.exp(-seconds / 0.009)
        this.effects += (this.target.effects - this.effects) * fade
        this.music += (this.target.music - this.music) * fade
        this.duck +=
            ((this.hold > 0 ? 0.18 : 1) - this.duck) * (1 - Math.exp(-seconds / (this.hold > 0 ? 0.011 : 0.22)))
        this.hold = Math.max(0, this.hold - out.length)
        const bass = 1 - Math.exp((-2 * Math.PI * 380) / this.hz)
        const top = 1 - Math.exp((-2 * Math.PI * 4200) / this.hz)
        let tail = this.tail
        let low = this.low
        let middle = this.middle
        for (let i = 0; i < out.length; i++) {
            let x = (out[i] ?? 0) + tail
            tail *= 0.966
            if (this.target.phone) {
                low += bass * (x - low)
                middle += top * (x - low - middle)
                x = middle
            }
            out[i] = x / (1 + Math.abs(x))
        }
        this.tail = Math.abs(tail) < 1e-9 ? 0 : tail
        this.low = low
        this.middle = middle
    }
}
