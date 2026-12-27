import { clamp01, hashText } from '../core/rng.ts'
import type { VoiceKind } from '../creature/types.ts'
import type { Voice } from '../looks/looks.ts'
import { Ambience, buffered } from './ambience.ts'
import type { Scene } from './ambience.ts'
import { CROWDS, renderCrowd } from './crowd.ts'
import type { CrowdId } from './crowd.ts'
import { EFFECTS, renderEffect, renderRumble } from './effects.ts'
import type { EffectId, EffectOptions } from './effects.ts'
import { CHANNELS, Engine } from './engine.ts'
import type { Channel, Place, Playing } from './engine.ts'
import { Music } from './music.ts'
import type { Mood } from './music.ts'
import { Shelf } from './shelf.ts'
import { VOICE_KINDS, renderBabble, renderVoice } from './voice.ts'
import type { VoiceOptions } from './voice.ts'

export type VolumeKind = 'all' | Channel

export interface Audio {
    /** Call from any tap. The first one starts the sound, and later ones wake it if the phone put it to sleep. */
    unlock: () => void
    /** 0 to 1. 1 is the mix as it was made. */
    setVolume: (kind: VolumeKind, volume: number) => void
    muted: boolean
    /** Seconds it will take, or 0 when there is no sound to hear. One voice says one thing at a time. */
    speak: (voice: Voice, kind: VoiceKind, options?: VoiceOptions & Place) => number
    /** A murmur in its own voice with the shape of the text, and none of the words. */
    babble: (voice: Voice, text: string, options?: VoiceOptions & Place) => number
    play: (effect: EffectId, options?: EffectOptions & Place) => number
    crowd: (what: CrowdId, options?: Place & { strength?: number }) => number
    /** The jar, from 0 (still) to 1 (about to go). Call as it changes. 0 stops it. */
    rumble: (amount: number) => void
    setScene: (scene: Scene) => void
    setMood: (mood: Mood) => void
    /** Semitones from its own note: a `Voice`'s motif. The band plays it now and then. */
    setMotif: (motif: readonly number[]) => void
    /** Makes a voice's sounds ahead of time, a little every frame, so that the first word is not late. */
    warm: (voice: Voice, options?: VoiceOptions) => void
    /** Nodes in use, for a debug readout. */
    liveNodes: () => number
    dispose: () => void
}

/** Everything that needs a context. The offline renderer in the lab uses it with no page around it. */
export class Desk {
    readonly engine: Engine
    readonly shelf: Shelf
    readonly ambience: Ambience
    readonly music: Music
    private readonly takes = new Map<string, number>()
    private readonly speaking = new Map<number, { playing: Playing; endS: number }>()
    private readonly jar: Playing[] = []

    constructor(ctx: BaseAudioContext) {
        this.engine = new Engine(ctx)
        this.shelf = new Shelf(this.engine)
        this.ambience = new Ambience(this.engine, this.shelf)
        this.music = new Music(this.engine, this.shelf)
    }

    /** Lays out music and wildlife a little ahead of the clock. */
    tick(aheadS: number): void {
        this.ambience.tick(this.engine.now + aheadS)
        this.music.tick(this.engine.now + aheadS)
    }

    speak(voice: Voice, kind: VoiceKind, options: VoiceOptions & Place): number {
        const key = voiceKey(voice, options)
        const take = this.nextTake(`${key}/${kind}`, 3)
        const buffer = this.shelf.get(`${key}/${kind}/${take}`, (engine) =>
            engine.mono(renderVoice(voice, kind, rounded(options), take)),
        )
        return this.say(voice, buffer, options)
    }

    babble(voice: Voice, text: string, options: VoiceOptions & Place): number {
        const buffer = this.shelf.get(`${voiceKey(voice, options)}/${text}`, (engine) =>
            engine.mono(renderBabble(voice, text, rounded(options))),
        )
        return this.say(voice, buffer, options)
    }

    play(id: EffectId, options: EffectOptions & Place): number {
        const weight = Math.round(clamp01(options.weight ?? 0.5) * 4) / 4
        const kind = effectKey(id, { ...options, weight })
        const take = this.nextTake(kind, EFFECTS[id].takes)
        const buffer = this.shelf.get(`${kind}/${take}`, (engine) =>
            engine.mono(renderEffect(id, { ...options, weight }, take)),
        )
        // A tune stays in tune. Anything else comes out a little different every time.
        const rate = EFFECTS[id].takes > 1 ? this.engine.rng.range(0.95, 1.06) : 1
        this.engine.play(buffer, { ...options, to: 'effects', rate })
        return buffer.duration / rate
    }

    crowd(id: CrowdId, options: Place & { strength?: number }): number {
        const take = this.nextTake(id, 2)
        const buffer = this.shelf.get(`crowd/${id}/${take}`, (engine) => buffered(engine, renderCrowd(id, take)))
        const gain = 0.35 + 0.75 * clamp01(options.strength ?? 0.7)
        this.engine.play(buffer, { ...options, to: 'effects', gain, rate: this.engine.rng.range(0.97, 1.03) })
        return buffer.duration
    }

    setScene(scene: Scene): void {
        this.ambience.setScene(scene)
        if (scene.place === 'ring' && !this.engine.offline) {
            for (const id of CROWDS) {
                this.shelf.soon(`crowd/${id}/0`, (engine) => buffered(engine, renderCrowd(id, 0)))
            }
        }
    }

    rumble(amount: number): void {
        const { engine, jar, shelf } = this
        const a = clamp01(amount)
        if (jar.length === 0 && a > 0) {
            for (const layer of ['low', 'rattle'] as const) {
                const buffer = shelf.get(`rumble/${layer}`, (e) => e.mono(renderRumble(layer)))
                jar.push(engine.play(buffer, { to: 'effects', gain: 0, loop: true }))
            }
        }
        for (const [i, layer] of jar.entries()) {
            // First you feel it, then you hear it knocking.
            layer.gain.setTargetAtTime(i ? 0.9 * a ** 2.4 : 0.8 * a ** 0.8, engine.now, 0.06)
            layer.rate.setTargetAtTime(0.8 + 0.7 * a, engine.now, 0.1)
            if (a === 0) {
                layer.stop(engine.now + 0.4)
            }
        }
        if (a === 0) {
            jar.length = 0
        }
    }

    warm(voice: Voice, options: VoiceOptions): void {
        const key = voiceKey(voice, options)
        for (const kind of VOICE_KINDS) {
            this.shelf.soon(`${key}/${kind}/0`, (engine) => engine.mono(renderVoice(voice, kind, rounded(options), 0)))
        }
    }

    /** Makes the interface's own sounds, and the long tunes, before anybody asks for them. */
    stock(): void {
        for (const id of ['tap', 'open', 'close', 'confirm', 'cannot', 'reward', 'sad', 'fanfare'] as const) {
            const key = `${effectKey(id, { weight: 0.5 })}/0`
            this.shelf.soon(key, (engine) => engine.mono(renderEffect(id, { weight: 0.5 })))
        }
    }

    private say(voice: Voice, buffer: AudioBuffer, place: Place): number {
        const { engine, speaking } = this
        const who = voiceId(voice)
        const before = speaking.get(who)
        if (before && before.endS > engine.now) {
            before.playing.gain.setTargetAtTime(0, engine.now, 0.02)
        }
        const rate = engine.rng.range(0.985, 1.015)
        const playing = engine.play(buffer, { ...place, to: 'voice', rate })
        speaking.delete(who)
        speaking.set(who, { playing, endS: engine.now + buffer.duration / rate })
        for (const [other, { endS }] of speaking) {
            if (endS < engine.now) {
                speaking.delete(other)
            }
        }
        return buffer.duration / rate
    }

    private nextTake(key: string, of: number): number {
        const take = this.takes.get(key) ?? 0
        this.takes.set(key, (take + 1) % of)
        return take
    }
}

const half = (x: number): number => Math.round(x * 2) / 2

/** Ages, strengths and feelings in steps, so that a sound can be used more than once. */
function rounded(o: VoiceOptions): VoiceOptions {
    const out: VoiceOptions = {
        age: Math.round((o.age ?? 0.6) * 12) / 12,
        strength: Math.round((o.strength ?? 0.7) * 4) / 4,
    }
    if (o.feeling) {
        const { joy = 0, fear = 0, anger = 0, sad = 0, tired = 0 } = o.feeling
        out.feeling = { joy: half(joy), fear: half(fear), anger: half(anger), sad: half(sad), tired: half(tired) }
    }
    return out
}

const voiceId = (v: Voice): number =>
    hashText(`${v.pitchHz}/${v.rasp}/${v.wobble}/${v.bright}/${v.clip}/${v.motif.join('.')}`)

const voiceKey = (voice: Voice, options: VoiceOptions): string =>
    `${voiceId(voice)}/${JSON.stringify(rounded(options))}`

const effectKey = (id: EffectId, o: EffectOptions): string => `${id}/${o.weight}/${o.ground ?? ''}/${o.texture ?? ''}`

/** Lookahead and how often to look. A dropped frame or two must not make the band stumble. */
const AHEAD_S = 0.45
const EVERY_MS = 110

export function createAudio(): Audio {
    // Nothing is made until a tap: a context made earlier starts suspended and leaves a warning on the console.
    let desk: Desk | null = null
    let ctx: AudioContext | null = null
    let timer: ReturnType<typeof setInterval> | null = null
    let muted = false
    let scene: Scene | null = null
    let mood: Mood = 'off'
    let motif: readonly number[] | null = null
    const volumes: Record<VolumeKind, number> = { all: 1, voice: 1, music: 1, ambience: 1, effects: 1 }

    const apply = (): void => {
        if (!desk) {
            return
        }
        const { engine } = desk
        // Squared, so that halfway along a slider sounds about halfway down.
        engine.master.gain.setTargetAtTime(muted ? 0 : volumes.all ** 2, engine.now, 0.03)
        for (const channel of CHANNELS) {
            engine.buses[channel].gain.setTargetAtTime(volumes[channel] ** 2, engine.now, 0.03)
        }
    }
    const wake = (): void => {
        if (!ctx || ctx.state === 'closed') {
            return
        }
        // A phone may refuse, for a call or for its own reasons. The next tap asks again.
        if (document.hidden) {
            ctx.suspend().catch(() => null)
        } else if (ctx.state !== 'running') {
            ctx.resume().catch(() => null)
        }
    }
    const heard = (): Desk | null => (muted || document.hidden ? null : desk)

    return {
        unlock: () => {
            if (!ctx) {
                ctx = new AudioContext({ latencyHint: 'interactive' })
                desk = new Desk(ctx)
                const made = desk
                apply()
                if (motif) {
                    made.music.setMotif(motif)
                }
                if (scene) {
                    made.setScene(scene)
                }
                made.music.setMood(mood)
                made.stock()
                timer = setInterval(() => {
                    if (ctx?.state === 'running') {
                        made.tick(AHEAD_S)
                    }
                }, EVERY_MS)
                document.addEventListener('visibilitychange', wake)
            }
            wake()
        },
        setVolume: (kind, volume) => {
            volumes[kind] = clamp01(volume)
            apply()
        },
        get muted() {
            return muted
        },
        set muted(value) {
            muted = value
            apply()
        },
        speak: (voice, kind, options = {}) => heard()?.speak(voice, kind, options) ?? 0,
        babble: (voice, text, options = {}) => heard()?.babble(voice, text, options) ?? 0,
        play: (effect, options = {}) => heard()?.play(effect, options) ?? 0,
        crowd: (what, options = {}) => heard()?.crowd(what, options) ?? 0,
        rumble: (amount) => desk?.rumble(amount),
        setScene: (next) => {
            scene = { ...next }
            desk?.setScene(scene)
        },
        setMood: (next) => {
            mood = next
            desk?.music.setMood(next)
        },
        setMotif: (next) => {
            motif = [...next]
            desk?.music.setMotif(motif)
        },
        warm: (voice, options = {}) => desk?.warm(voice, options),
        liveNodes: () => desk?.engine.live ?? 0,
        dispose: () => {
            if (timer !== null) {
                clearInterval(timer)
            }
            document.removeEventListener('visibilitychange', wake)
            desk?.shelf.clear()
            ctx?.close().catch(() => null)
            ctx = null
            desk = null
        },
    }
}
