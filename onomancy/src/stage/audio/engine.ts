import { Rng, clamp, clamp01 } from '../core/rng.ts'
import { RATE } from './dsp.ts'
import type { Stereo, Wave } from './dsp.ts'

export type Channel = 'voice' | 'music' | 'ambience' | 'effects'
export const CHANNELS: readonly Channel[] = ['voice', 'music', 'ambience', 'effects']

/** How much of each channel goes into the room. */
const WET: Record<Channel, number> = { voice: 0.16, music: 0.3, ambience: 0.12, effects: 0.12 }

/** Where a sound is. */
export interface Place {
    /** -1 left to 1 right. */
    pan?: number
    /** 0 beside you, 1 across the field: quieter, and more of it is echo. */
    far?: number
}

export interface PlayOptions extends Place {
    /** Its bus, or a node of the caller's own that leads to one. */
    to: Channel | AudioNode
    /** On the engine's clock. Now, if left out. */
    at?: number
    gain?: number
    rate?: number
    /** Cut the sound here, seconds after it starts, with a short fade. */
    holdS?: number
    loop?: boolean
    /** A loop starts here, seconds in. */
    offsetS?: number
}

export interface Playing {
    gain: AudioParam
    rate: AudioParam
    stop: (at: number) => void
}

interface Entry {
    start: number
    end: number
    nodes: number
}

/**
 * The one place that makes nodes. A sound is a source and a gain, and a panner only if it is off to one side. All of
 * them are let go when it ends.
 */
export class Engine {
    readonly ctx: BaseAudioContext
    /** True when rendering to a file, where nothing has to keep up with a clock. */
    readonly offline: boolean
    readonly rng = new Rng('engine')
    /** Moves "now", so that a whole scene can be laid out before an offline render starts. Always 0 in play. */
    offsetS = 0
    /** Nodes of sounds that have not ended. The dozen fixed ones of the mixer are not counted. */
    live = 0
    /** Everything ever played, kept only when a test asks. */
    log: Entry[] | null = null
    readonly master: GainNode
    readonly buses: Record<Channel, GainNode>
    private readonly room: ConvolverNode

    constructor(ctx: BaseAudioContext) {
        this.ctx = ctx
        this.offline = 'startRendering' in ctx
        this.master = ctx.createGain()
        const squeeze = ctx.createDynamicsCompressor()
        squeeze.threshold.value = -10
        squeeze.knee.value = 8
        squeeze.ratio.value = 6
        squeeze.attack.value = 0.004
        squeeze.release.value = 0.16
        // A compressor node lifts the whole mix by a share of what it would take off the loudest sound. This takes the
        // lift back.
        const trim = ctx.createGain()
        trim.gain.value = 0.62
        // Nothing gets past this, however many things happen at once.
        const wall = ctx.createWaveShaper()
        const shape = new Float32Array(1025)
        for (let i = 0; i < shape.length; i++) {
            const x = i / 512 - 1
            const over = Math.max(0, Math.abs(x) - 0.75)
            shape[i] = Math.sign(x) * (Math.min(0.75, Math.abs(x)) + 0.2 * Math.tanh(over / 0.2))
        }
        wall.curve = shape
        this.master.connect(squeeze).connect(trim).connect(wall).connect(ctx.destination)

        this.room = ctx.createConvolver()
        this.room.buffer = outdoors(ctx)
        this.room.connect(this.master)
        const bus = (channel: Channel): GainNode => {
            const node = ctx.createGain()
            const send = ctx.createGain()
            send.gain.value = WET[channel]
            node.connect(this.master)
            node.connect(send).connect(this.room)
            return node
        }
        this.buses = { voice: bus('voice'), music: bus('music'), ambience: bus('ambience'), effects: bus('effects') }
    }

    get now(): number {
        return this.ctx.currentTime + this.offsetS
    }

    mono(data: Wave): AudioBuffer {
        const buffer = this.ctx.createBuffer(1, data.length, RATE)
        buffer.copyToChannel(data, 0)
        return buffer
    }

    stereo(data: Stereo): AudioBuffer {
        const buffer = this.ctx.createBuffer(2, data.left.length, data.rate ?? RATE)
        buffer.copyToChannel(data.left, 0)
        buffer.copyToChannel(data.right, 1)
        return buffer
    }

    play(buffer: AudioBuffer, o: PlayOptions): Playing {
        const { ctx } = this
        const at = Math.max(o.at ?? this.now, this.now)
        const rate = o.rate ?? 1
        const far = clamp01(o.far ?? 0)
        const source = ctx.createBufferSource()
        const gain = ctx.createGain()
        source.buffer = buffer
        source.playbackRate.value = rate
        gain.gain.value = (o.gain ?? 1) * (1 - 0.72 * far)
        source.connect(gain)
        let end: AudioNode = gain
        let nodes = 2
        if (o.pan !== undefined && o.pan !== 0 && buffer.numberOfChannels === 1) {
            const pan = ctx.createStereoPanner()
            pan.pan.value = clamp(o.pan, -1, 1)
            end = gain.connect(pan)
            nodes = 3
        }
        end.connect(typeof o.to === 'string' ? this.buses[o.to] : o.to)
        if (far > 0) {
            end.connect(this.room)
        }
        let lengthS = buffer.duration / rate
        if (o.loop) {
            source.loop = true
            lengthS = Infinity
        }
        source.start(at, o.offsetS ?? 0)
        if (o.holdS !== undefined && o.holdS < lengthS) {
            gain.gain.setTargetAtTime(0, at + o.holdS, 0.035)
            lengthS = o.holdS + 0.2
            source.stop(at + lengthS)
        }
        this.live += nodes
        const entry: Entry = { start: at, end: at + lengthS, nodes }
        this.log?.push(entry)
        source.addEventListener('ended', () => {
            this.live -= nodes
            source.disconnect()
            gain.disconnect()
            end.disconnect()
        })
        return {
            gain: gain.gain,
            rate: source.playbackRate,
            stop: (when) => {
                entry.end = when
                source.stop(when)
            },
        }
    }
}

/** A small open place: a wall or two, some trees, and then nothing. A convolver only takes the context's own rate. */
function outdoors(ctx: BaseAudioContext): AudioBuffer {
    const rng = new Rng('outdoors')
    const durS = 1.3
    const buffer = ctx.createBuffer(2, Math.ceil(durS * ctx.sampleRate), ctx.sampleRate)
    for (const side of [0, 1]) {
        const out = buffer.getChannelData(side)
        for (let i = 0; i < 9; i++) {
            out[Math.floor(ctx.sampleRate * rng.range(0.011, 0.085))] =
                rng.range(0.25, 0.6) * (rng.chance(0.5) ? 1 : -1)
        }
        let soft = 0
        for (let i = Math.floor(0.018 * ctx.sampleRate); i < out.length; i++) {
            const t = i / ctx.sampleRate
            // The far echoes are the dull ones.
            const k = 0.5 * Math.exp(-t * 2.6) + 0.04
            soft += (rng.next() * 2 - 1 - soft) * k
            out[i] += soft * 0.34 * Math.exp(-t / 0.2) * Math.min(1, (durS - t) * 8)
        }
    }
    return buffer
}
