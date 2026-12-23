// FERROWIND audio: every sound is synthesized with WebAudio, there are no samples.
//
// The graph, source to speaker:
//
//   close | sfx | big -> world (sfx volume) -> duck -> muffle (low health) -> live (pause fade) -> mix
//   sfx and big also feed the reverb, whose return joins world
//   mix -> glue (compressor) -> trim -> clip (soft ceiling) -> master (volume) -> out
//   feedback (hit, crit and kill confirms, pain) -> trim, after the glue: a confirm is never ducked, muffled or
//   compressed
//   music bus -> live
//
// One-shots (a shot, a step, a clank) are layered from two primitives, `tone` and `noise`, the way the gun brief
// asks: a transient click, a body, a tail, a sub. Their nodes are made on the event and die with it. Everything
// that sounds continuously (wind, the slide, the wall hum, the reel, the Lance charge, the heartbeat, the drones,
// the music) is a node built once and steered from frame() by writing AudioParam values or scheduling automation:
// frame() never creates a node, an array or a closure.
//
// A decay in here is the time a layer takes to fall 60 dB, so it reads as about half that long.
// All variation comes from this file's own generator, never from world.rng: sound must not disturb the simulation.

import { clamp, saturate } from '../../sim/math.ts'
import type { Vec3 } from '../../sim/math.ts'
import {
    DT,
    GRAPPLE_ATTACHED,
    GRAPPLE_FLYING,
    WEAPON_KICKSHOT,
    WEAPON_LANCE,
    WEAPON_STITCH,
    WEAPON_THUMPER,
} from '../../sim/types.ts'
import type { SimEvent } from '../../sim/types.ts'
import { WEAPONS } from '../../sim/weapons.ts'
import type { Frame, Game, System } from '../api.ts'

export type AudioSystem = System & {
    /** Create the context if there is none and wake it. Call from a click or a key: browsers ask for a gesture. */
    resume(): void
}

type Engine = Required<Pick<System, 'onEvent' | 'onTick' | 'frame' | 'onWorld' | 'settingsChanged'>> & {
    ctx: AudioContext
}

// A burst of ticks in one frame (a capture stepping 600 at once) must not become 600 shots at the same instant.
const MAX_LAYERS_PER_FRAME = 120
const MAX_IMPACTS_PER_TICK = 2

const FOOTSTEP_EVERY_M = 2.6 // one bob cycle (docs/FEEL.md, 4.4): a footfall on each downbeat
const WALL_STEP_EVERY_M = 2.0 // a wall-run is a sprint: shorter strides
const WIND_TAU_S = 0.18 // the same time constant as the speed field of view, so ear and eye agree
const HEART_HZ = 1.4 // the low-health vignette pulses at this rate too
const LOW_HEALTH = 35
const LOW_HEALTH_FULL = 15
const MUFFLE_OPEN_HZ = 20000
const MUFFLE_LOW_HZ = 1200
const MUFFLE_DEAD_HZ = 420

const HIT_STREAK_S = 0.3
const KILL_CHAIN_S = 2
const DUCK_GAIN = 0.708 // 3 dB
const DUCK_S = 0.12
const HEAVY_HIT_DAMAGE = 40
const HEAVY_DUCK_GAIN = 0.794 // 2 dB
const HEAVY_DUCK_S = 0.04
// A confirm on the shot's own instant sits under its 12 to 16 ms crack: it waits for the crack to pass.
const HIT_CONFIRM_DELAY_S = 0.025
// Past unity on purpose: the guns lean into the clipper's knee, which is where their weight comes from.
const TRIM = 1.4
const CLIP_KNEE = 0.7
const CLIP_ROOM = 0.29 // the knee's reach: the ceiling is their sum, just under full scale

const HUM_VOICES = 4
const HUM_RANGE_M = 42
const HUM_REF_M = 5

const MUSIC_STEP_S = 60 / 126 / 4 // sixteenth notes at 126 beats a minute
const MUSIC_AHEAD_S = 0.12
// Four bars of sixteen steps. Semitones over A; the bars walk A, A, F, G.
const MUSIC_ROOTS = new Int8Array([0, 0, -4, -2])
const MUSIC_BASS = new Int8Array([0, 0, 12, 0, 0, 7, 0, 12, 0, 0, 12, 0, 3, 0, 10, 7])
const MUSIC_ARP = new Int8Array([12, 19, 24, 15, 22, 19, 27, 24, 12, 19, 24, 15, 22, 31, 27, 19])

const LATCH_HZ = [2900, 2050, 1500, 3400] // Stitch, Kickshot, Thumper, Lance: light to heavy, then the rail

const semitones = (n: number): number => Math.pow(2, n / 12)

/** A loop level this far down (-80 dB) is silence: snapping it to zero lets its writes stop. */
const settle = (level: number): number => (level < 1e-4 ? 0 : level)

/** Moves `current` toward `target` with a time constant, frame rate independent. */
function smooth(current: number, target: number, dt: number, tauS: number): number {
    return current + (target - current) * (1 - Math.exp(-dt / tauS))
}

export function createAudio(game: Game): AudioSystem {
    if (game.quiet || typeof AudioContext === 'undefined') return { resume() {} }

    let engine: Engine | null = null
    let failed = false

    function resume(): void {
        if (failed) return
        if (engine === null) {
            try {
                engine = buildEngine(game, new AudioContext({ latencyHint: 'interactive' }))
            } catch (error) {
                // No device, or a browser that will not give a context: the game plays on in silence.
                failed = true
                console.warn('FERROWIND: audio is off', error)
                return
            }
        }
        if (engine.ctx.state !== 'running') void engine.ctx.resume().catch(() => {})
    }

    // main.ts calls resume() when play starts; the first click or key on the menu gets there earlier, so the
    // buffers are built before the first frame of play instead of during it.
    function onGesture(): void {
        resume()
        if (failed || engine?.ctx.state === 'running') {
            window.removeEventListener('pointerdown', onGesture, true)
            window.removeEventListener('keydown', onGesture, true)
        }
    }
    window.addEventListener('pointerdown', onGesture, true)
    window.addEventListener('keydown', onGesture, true)

    return {
        resume,
        onEvent(e) {
            if (engine !== null) engine.onEvent(e)
        },
        onTick() {
            if (engine !== null) engine.onTick()
        },
        frame(f) {
            if (engine !== null) engine.frame(f)
        },
        onWorld() {
            if (engine !== null) engine.onWorld()
        },
        settingsChanged() {
            if (engine !== null) engine.settingsChanged()
        },
    }
}

function buildEngine(game: Game, ctx: AudioContext): Engine {
    const sampleRate = ctx.sampleRate

    // ---- this file's own generator ---------------------------------------------------------------------------

    let seed = 0x9e3779b9
    function rand(): number {
        seed ^= seed << 13
        seed ^= seed >>> 17
        seed ^= seed << 5
        return (seed >>> 0) / 4294967296
    }
    const vary = (amount: number): number => 1 + (rand() * 2 - 1) * amount

    // ---- noise, built once -----------------------------------------------------------------------------------

    function makeNoise(color: 0 | 1 | 2): AudioBuffer {
        const length = Math.floor(sampleRate * 2)
        const buffer = ctx.createBuffer(1, length, sampleRate)
        const d = buffer.getChannelData(0)
        let b0 = 0
        let b1 = 0
        let b2 = 0
        let brown = 0
        for (let i = 0; i < length; i++) {
            const white = rand() * 2 - 1
            if (color === 0) {
                d[i] = white
            } else if (color === 1) {
                // Kellett's economy pink filter: three poles, within half a decibel of -3 dB an octave.
                b0 = 0.99765 * b0 + white * 0.099046
                b1 = 0.963 * b1 + white * 0.2965164
                b2 = 0.57 * b2 + white * 1.0526913
                d[i] = (b0 + b1 + b2 + white * 0.1848) * 0.22
            } else {
                brown = (brown + white * 0.02) / 1.02
                d[i] = brown * 3.5
            }
        }
        return buffer
    }

    /** A dark metal hall: early slaps off the deck plates, then a tail that loses its top as it fades. */
    function makeImpulse(): AudioBuffer {
        const length = Math.floor(sampleRate * 1.7)
        const buffer = ctx.createBuffer(2, length, sampleRate)
        for (let ch = 0; ch < 2; ch++) {
            const d = buffer.getChannelData(ch)
            let lp = 0
            for (let i = 0; i < length; i++) {
                const t = i / length
                const fade = Math.exp(-5.2 * t) * (1 - t)
                lp += (rand() * 2 - 1 - lp) * (0.75 - 0.55 * t)
                d[i] = lp * fade
            }
            for (let k = 0; k < 5; k++) {
                const at = Math.floor(sampleRate * (0.009 + 0.011 * k + 0.004 * ch + rand() * 0.004))
                d[at] += (k & 1) === ch ? 0.7 - 0.1 * k : -0.4 + 0.05 * k
            }
        }
        return buffer
    }

    const white = makeNoise(0)
    const pink = makeNoise(1)
    const brown = makeNoise(2)

    // ---- the master chain ------------------------------------------------------------------------------------

    // Glue, then a clipper, then the volume knob (after both, so turning it down never changes the mix).
    // The compressor keeps a Kickshot, a blast and a kill from summing into mush. It adds a fixed makeup gain
    // (1.55 at these settings, measured in Chromium), which the trim takes back out before adding its own drive.
    // The shaper is the real ceiling and costs no latency: straight through below 0.7, a knee above it.
    const mix = ctx.createGain()
    const glue = ctx.createDynamicsCompressor()
    glue.threshold.value = -12
    glue.knee.value = 8
    glue.ratio.value = 4
    glue.attack.value = 0.003
    glue.release.value = 0.16
    const trim = ctx.createGain()
    trim.gain.value = TRIM / 1.55
    const clip = ctx.createWaveShaper()
    const curve = new Float32Array(1025)
    for (let i = 0; i < curve.length; i++) {
        const x = (i / (curve.length - 1)) * 2 - 1
        const over = Math.abs(x) - CLIP_KNEE
        curve[i] = over <= 0 ? x : Math.sign(x) * (CLIP_KNEE + CLIP_ROOM * Math.tanh(over / CLIP_ROOM))
    }
    clip.curve = curve
    const master = ctx.createGain()
    mix.connect(glue).connect(trim).connect(clip).connect(master).connect(ctx.destination)

    const live = ctx.createGain() // 0 while paused
    live.gain.value = 0
    live.connect(mix)
    const muffle = ctx.createBiquadFilter()
    muffle.type = 'lowpass'
    muffle.frequency.value = MUFFLE_OPEN_HZ
    muffle.Q.value = 0.5
    muffle.connect(live)
    const duck = ctx.createGain()
    duck.connect(muffle)
    const world = ctx.createGain()
    world.connect(duck)

    const reverb = ctx.createConvolver()
    reverb.buffer = makeImpulse()
    const reverbReturn = ctx.createGain()
    reverbReturn.gain.value = 0.9
    reverb.connect(reverbReturn).connect(world)

    /** A bus into the world with its own share of the hall. */
    function makeBus(send: number): GainNode {
        const bus = ctx.createGain()
        bus.connect(world)
        if (send > 0) {
            const g = ctx.createGain()
            g.gain.value = send
            bus.connect(g).connect(reverb)
        }
        return bus
    }
    const close = makeBus(0) // on the body: steps, cloth, the latch of a weapon
    const sfx = makeBus(0.14)
    const big = makeBus(0.32) // guns and blasts: the hall answers

    const feedback = ctx.createGain()
    feedback.connect(trim)
    const musicBus = ctx.createGain()
    musicBus.connect(live)

    function settingsChanged(): void {
        const s = game.settings
        master.gain.value = clamp(s.masterVolume, 0, 1)
        world.gain.value = clamp(s.sfxVolume, 0, 1)
        feedback.gain.value = clamp(s.sfxVolume, 0, 1) * 0.9
        musicBus.gain.value = clamp(s.musicVolume, 0, 1) * 0.4
    }
    settingsChanged()

    /** A loud loop steered once a frame steps at the frame rate: a 12 ms glide takes the zipper out of it. */
    function glide(p: AudioParam, v: number): void {
        p.setTargetAtTime(v, ctx.currentTime, 0.012)
    }

    // ---- the two primitives ----------------------------------------------------------------------------------

    let layers = 0

    /** Linear attack, exponential fall to -60 dB, then true silence. */
    function shape(p: AudioParam, t: number, peak: number, attackS: number, decayS: number): number {
        const end = t + attackS + decayS
        p.setValueAtTime(0, t)
        p.linearRampToValueAtTime(peak, t + attackS)
        p.exponentialRampToValueAtTime(peak * 0.001 + 1e-6, end)
        p.setValueAtTime(0, end)
        return end
    }

    /** An oscillator falling (or rising) from f0 to f1 over sweepS. */
    function tone(
        dest: AudioNode,
        t: number,
        type: OscillatorType,
        f0: number,
        f1: number,
        sweepS: number,
        peak: number,
        attackS: number,
        decayS: number,
    ): void {
        if (++layers > MAX_LAYERS_PER_FRAME) return
        const osc = ctx.createOscillator()
        osc.type = type
        osc.frequency.setValueAtTime(f0, t)
        if (f1 !== f0 && sweepS > 0) osc.frequency.exponentialRampToValueAtTime(f1, t + sweepS)
        const g = ctx.createGain()
        const end = shape(g.gain, t, peak, attackS, decayS)
        osc.connect(g).connect(dest)
        osc.start(t)
        osc.stop(end + 0.01)
    }

    /** Filtered noise; the filter slides from f0 to f1 over the first half of the layer. */
    function noise(
        dest: AudioNode,
        t: number,
        buffer: AudioBuffer,
        type: BiquadFilterType,
        f0: number,
        f1: number,
        q: number,
        peak: number,
        attackS: number,
        decayS: number,
    ): void {
        if (++layers > MAX_LAYERS_PER_FRAME) return
        const src = ctx.createBufferSource()
        src.buffer = buffer
        src.loop = true
        const filter = ctx.createBiquadFilter()
        filter.type = type
        filter.Q.value = q
        filter.frequency.setValueAtTime(f0, t)
        if (f1 !== f0) filter.frequency.exponentialRampToValueAtTime(f1, t + attackS + decayS * 0.5)
        const g = ctx.createGain()
        const end = shape(g.gain, t, peak, attackS, decayS)
        src.connect(filter).connect(g).connect(dest)
        src.start(t, rand() * 1.9)
        src.stop(end + 0.01)
    }

    /** A struck piece of metal: a narrow ring of noise over a short tap. */
    function clack(dest: AudioNode, t: number, hz: number, level: number): void {
        noise(dest, t, white, 'bandpass', hz, hz * 0.94, 7, level * 2.2, 0.0005, 0.07)
        noise(dest, t, white, 'highpass', 5000, 5000, 0.7, level * 0.5, 0.0005, 0.008)
        tone(dest, t, 'triangle', hz * 0.43, hz * 0.37, 0.03, level * 0.5, 0.0005, 0.05)
        tone(dest, t, 'sine', 190, 120, 0.03, level * 0.8, 0.001, 0.05)
    }

    // ---- where the listener is -------------------------------------------------------------------------------

    let earX = 0
    let earY = 0
    let earZ = 0
    let lastDistM = 0

    function updateEar(): void {
        const a = game.world.actors[game.localActor]
        if (a === undefined) return
        earX = a.pos.x
        earY = a.pos.y + a.eyeHeight
        earZ = a.pos.z
    }

    /**
     * A place in the world for a one-shot: level by distance, left and right by bearing, and a duller top with
     * range and for anything behind the head (the cheap half of what an ear does to tell front from back).
     */
    function at(pos: Vec3, refM: number, bus: AudioNode): AudioNode {
        const dx = pos.x - earX
        const dy = pos.y - earY
        const dz = pos.z - earZ
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
        lastDistM = dist
        const yaw = game.viewYaw
        let pan = 0
        let front = 1
        if (dist > 0.3) {
            pan = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / dist
            front = (-dx * Math.sin(yaw) - dz * Math.cos(yaw)) / dist
        }
        const g = ctx.createGain()
        g.gain.value = refM / (refM + dist)
        const air = ctx.createBiquadFilter()
        air.type = 'lowpass'
        air.Q.value = 0.5
        air.frequency.value = (18000 - 14500 * saturate(dist / 90)) * (front < 0 ? 0.55 - 0.2 * front * front : 1)
        const panner = ctx.createStereoPanner()
        panner.pan.value = clamp(pan * 0.85, -1, 1)
        g.connect(air).connect(panner).connect(bus)
        return g
    }

    // ---- weapons ---------------------------------------------------------------------------------------------

    /** Stitch: a tight snap. No two shots share a pitch, so a burst never sounds like one sample on a loop. */
    function stitchShot(dest: AudioNode, t: number, level: number): void {
        const r = vary(0.05)
        noise(dest, t, white, 'highpass', 5200, 5200, 0.7, 0.5 * level, 0.0005, 0.012)
        noise(dest, t, white, 'bandpass', 2300 * r, 950 * r, 0.9, 0.62 * level, 0.001, 0.1)
        tone(dest, t, 'square', 340 * r, 115 * r, 0.045, 0.15 * level, 0.001, 0.08)
        tone(dest, t, 'sine', 122 * r, 52, 0.07, 0.48 * level, 0.002, 0.13)
        noise(dest, t + 0.008, pink, 'lowpass', 1500, 520, 0.5, 0.1 * level, 0.004, 0.26)
    }

    /** Kickshot: the biggest sound in the game, then the pump that says it is ready again. */
    function kickshotShot(dest: AudioNode, t: number, level: number, pump: boolean): void {
        const r = vary(0.03)
        noise(dest, t, white, 'highpass', 3800, 3800, 0.7, 0.7 * level, 0.0005, 0.014)
        noise(dest, t, white, 'lowpass', 3400 * r, 240, 0.8, 1.0 * level, 0.001, 0.4)
        noise(dest, t, white, 'bandpass', 1350 * r, 700, 1.1, 0.6 * level, 0.001, 0.12)
        tone(dest, t, 'triangle', 215 * r, 68, 0.09, 0.4 * level, 0.001, 0.14)
        tone(dest, t, 'sine', 130 * r, 35, 0.2, 1.0 * level, 0.002, 0.5)
        noise(dest, t + 0.02, pink, 'lowpass', 950, 280, 0.5, 0.24 * level, 0.01, 0.95)
        if (!pump) return
        // The viewmodel pumps from 250 to 600 ms after the shot: back, then home.
        clack(close, t + 0.29, 2500, 0.13)
        noise(close, t + 0.3, pink, 'bandpass', 1500, 700, 1.2, 0.1, 0.02, 0.14)
        clack(close, t + 0.47, 1850, 0.17)
    }

    /** Thumper: a hollow tube note on launch. The blast belongs to the explosion event. */
    function thumperShot(dest: AudioNode, t: number, level: number): void {
        const r = vary(0.03)
        tone(dest, t, 'sine', 190 * r, 60, 0.11, 0.9 * level, 0.002, 0.24)
        noise(dest, t, white, 'bandpass', 430 * r, 370 * r, 7, 2.6 * level, 0.001, 0.15)
        noise(dest, t, white, 'bandpass', 880 * r, 790 * r, 9, 1.1 * level, 0.001, 0.09)
        noise(dest, t, white, 'highpass', 3000, 3000, 0.7, 0.3 * level, 0.0005, 0.01)
        noise(dest, t + 0.015, pink, 'bandpass', 1150, 300, 0.8, 0.3 * level, 0.02, 0.36)
    }

    /** Lance: a searing crack, then a ring that lasts longer the fuller the charge was. */
    function lanceShot(dest: AudioNode, t: number, level: number, charge: number): void {
        const k = (0.55 + 0.45 * charge) * level
        const r = vary(0.02)
        const ringS = 1.0 + 1.6 * charge
        noise(dest, t, white, 'highpass', 6000, 6000, 0.7, 0.8 * k, 0.0005, 0.016)
        noise(dest, t, white, 'bandpass', 3500, 1500, 1.3, 0.75 * k, 0.001, 0.16)
        tone(dest, t, 'sawtooth', 2700 * r, 150, 0.14, 0.2 * k, 0.001, 0.22)
        tone(dest, t, 'sine', 145, 38, 0.24, 0.85 * k, 0.002, 0.45)
        // Two partials a few hertz apart beat against each other: the ring shimmers instead of whistling.
        tone(dest, t, 'sine', 1244 * r, 1244 * r, 0, 0.085 * k, 0.002, ringS)
        tone(dest, t, 'sine', 1251 * r, 1251 * r, 0, 0.085 * k, 0.002, ringS)
        tone(dest, t, 'sine', 1866 * r, 1866 * r, 0, 0.05 * k, 0.002, ringS * 0.8)
        tone(dest, t, 'sine', 2793 * r, 2793 * r, 0, 0.03 * k, 0.002, ringS * 0.55)
        noise(dest, t + 0.01, white, 'bandpass', 7200, 1200, 2.5, 0.3 * k, 0.005, 0.55)
    }

    function fireSound(weapon: number, dest: AudioNode, t: number, level: number, charge: number, own: boolean): void {
        if (weapon === WEAPON_STITCH) stitchShot(dest, t, level)
        else if (weapon === WEAPON_KICKSHOT) kickshotShot(dest, t, level, own)
        else if (weapon === WEAPON_THUMPER) thumperShot(dest, t, level)
        else if (weapon === WEAPON_LANCE) lanceShot(dest, t, level, charge)
    }

    function explosionSound(pos: Vec3, radiusM: number): void {
        const dest = at(pos, 9, big)
        const s = clamp(radiusM / 3.5, 0.5, 1.4)
        // Sound takes its time over distance: a far blast lands a beat after its flash.
        const t = ctx.currentTime + Math.min(lastDistM / 343, 0.15)
        noise(dest, t, white, 'highpass', 2500, 2500, 0.7, 0.9 * s, 0.0005, 0.02)
        noise(dest, t, white, 'lowpass', 4400, 130, 0.7, 1.1 * s, 0.002, 1.0)
        tone(dest, t, 'triangle', 155, 44, 0.16, 0.55 * s, 0.002, 0.28)
        tone(dest, t, 'sine', 84, 26, 0.45, 1.1 * s, 0.003, 0.9)
        noise(dest, t + 0.03, brown, 'lowpass', 340, 90, 0.6, 0.8 * s, 0.03, 1.9)
        for (let i = 0; i < 6; i++) {
            // Debris: bits of plate ringing as they land, thinning out over a second.
            const late = 0.12 + rand() * 0.8
            const hz = 1500 + rand() * 4500
            noise(dest, t + late, white, 'bandpass', hz, hz * 0.8, 8 + rand() * 8, 0.9 * s * (1 - late), 0.001, 0.09)
        }
    }

    let impactsThisTick = 0

    function impactSound(pos: Vec3, weapon: number): void {
        if (weapon === WEAPON_THUMPER || ++impactsThisTick > MAX_IMPACTS_PER_TICK) return
        const dest = at(pos, 5, sfx)
        const t = ctx.currentTime
        const hz = 2600 + rand() * 2600
        noise(dest, t, white, 'bandpass', hz, hz * 0.8, 3, 0.6, 0.0005, 0.04)
        tone(dest, t, 'sine', 190, 90, 0.03, 0.2, 0.001, 0.06)
        if (weapon === WEAPON_LANCE) noise(dest, t, white, 'bandpass', 5200, 1400, 1.5, 0.5, 0.004, 0.4)
        else if (weapon === WEAPON_STITCH && rand() < 0.18) {
            const r = vary(0.25)
            tone(dest, t, 'sine', 3300 * r, 1500 * r, 0.22, 0.07, 0.004, 0.3) // a ricochet, now and then
        }
    }

    // ---- hit, crit and kill confirms -------------------------------------------------------------------------

    let hitDamage = 0
    let hitCrit = false
    let hitKilled = false
    let lastHitS = -10
    let hitStreak = 0
    let lastKillS = -10
    let killChain = 0
    let duckHoldEndS = -10

    /** Everything but the confirms steps back for a moment, then returns over 80 ms. */
    function duckWorld(t: number, gain: number, holdS: number): void {
        duck.gain.cancelScheduledValues(t)
        duck.gain.setTargetAtTime(gain, t, 0.004)
        duck.gain.setValueAtTime(gain, t + holdS)
        duck.gain.linearRampToValueAtTime(1, t + holdS + 0.08)
        duckHoldEndS = t + holdS
    }

    /** One confirm for everything that landed this tick: ten pellets are one thock, not ten tinks. */
    function flushHits(): void {
        if (hitDamage <= 0) return
        const t = ctx.currentTime + HIT_CONFIRM_DELAY_S
        hitStreak = t - lastHitS < HIT_STREAK_S ? Math.min(hitStreak + 1, 12) : 0
        lastHitS = t
        // Tink at 2400 Hz for 10 damage, above the band the Stitch shot sweeps (2300 down to 950 Hz); thock at
        // 600 Hz for 120. A streak climbs half a semitone a hit.
        const hz = 2400 * Math.pow(0.25, saturate((hitDamage - 10) / 110)) * semitones(hitStreak * 0.5) * vary(0.03)
        const level = 0.3 + 0.16 * saturate(hitDamage / 120)
        // A light hit is a pure ping; a heavy one keeps the triangle's edge.
        const body: OscillatorType = hitDamage < HEAVY_HIT_DAMAGE ? 'sine' : 'triangle'
        tone(feedback, t, body, hz * 1.3, hz, 0.01, level, 0.0006, 0.065)
        tone(feedback, t, 'sine', hz * 2, hz * 2, 0, level * 0.35, 0.0005, 0.03)
        noise(feedback, t, white, 'bandpass', hz * 2.4, hz * 2.4, 1.5, level * 0.9, 0.0005, 0.014)
        if (hitCrit) {
            tone(feedback, t, 'sine', hz * 2.5, hz * 2.5, 0, 0.17, 0.001, 0.17)
            tone(feedback, t, 'sine', hz * 3.75, hz * 3.75, 0, 0.06, 0.001, 0.11)
        }
        if (hitKilled) {
            killChain = t - lastKillS < KILL_CHAIN_S ? Math.min(killChain + 1, 5) : 0
            lastKillS = t
            const bell = 1760 * semitones(killChain * 2)
            tone(feedback, t, 'sine', 200, 165, 0.1, 0.55, 0.012, 0.26)
            tone(feedback, t, 'sine', bell, bell, 0, 0.15, 0.002, 0.36)
            tone(feedback, t, 'sine', bell * 2.005, bell * 2.005, 0, 0.045, 0.002, 0.22)
            // Everything else steps back 3 dB so the confirm owns the moment.
            duckWorld(t, DUCK_GAIN, DUCK_S)
            heat = Math.min(heat + 0.25, 1)
        } else if (hitDamage >= HEAVY_HIT_DAMAGE && t >= duckHoldEndS) {
            // A heavy hit gets a shorter, shallower step back; it never cuts a kill's duck short.
            duckWorld(t, HEAVY_DUCK_GAIN, HEAVY_DUCK_S)
        }
        hitDamage = 0
        hitCrit = false
        hitKilled = false
    }

    // ---- movement --------------------------------------------------------------------------------------------

    let stepM = 0
    let wallStepM = 0
    let stepSide = 1

    function footstep(level: number, wallSide: number): void {
        const t = ctx.currentTime
        const r = vary(0.09)
        stepSide = -stepSide
        const panner = ctx.createStereoPanner()
        panner.pan.value = wallSide !== 0 ? wallSide * 0.45 : stepSide * 0.14
        panner.connect(close)
        tone(panner, t, 'sine', 108 * r, 58, 0.04, 0.16 * level, 0.002, 0.08)
        noise(panner, t, pink, 'lowpass', 1500 * r, 480, 0.7, 0.2 * level, 0.002, 0.07)
        // The deck is plate steel: every step leaves a small ring, a wall panel a louder and higher one.
        if (wallSide !== 0) noise(panner, t, white, 'bandpass', 2450 * r, 2300 * r, 10, 0.8 * level, 0.001, 0.11)
        else noise(panner, t, white, 'bandpass', 1650 * r, 1560 * r, 10, 0.32 * level, 0.001, 0.06)
    }

    function jumpSound(kind: 'ground' | 'double' | 'wall' | 'slide'): void {
        const t = ctx.currentTime
        if (kind === 'double') {
            // The air jump is a jet, not a leg: a rising puff with a chirp in it, unmistakable by ear.
            noise(sfx, t, white, 'bandpass', 900, 3400, 1.4, 0.5, 0.006, 0.2)
            tone(sfx, t, 'sine', 430, 900, 0.09, 0.13, 0.004, 0.16)
            tone(sfx, t, 'sine', 95, 58, 0.05, 0.3, 0.002, 0.09)
            return
        }
        tone(close, t, 'sine', 155, 82, 0.06, 0.27, 0.002, 0.1)
        noise(close, t, pink, 'bandpass', 480, 1500, 0.9, 0.3, 0.012, 0.14)
        if (kind === 'slide') noise(close, t, white, 'bandpass', 2400, 4000, 1.2, 0.2, 0.004, 0.1)
        if (kind === 'wall') {
            tone(close, t, 'sine', 180, 78, 0.07, 0.4, 0.002, 0.12)
            noise(sfx, t, white, 'bandpass', 1280, 1180, 9, 1.1, 0.001, 0.14)
        }
    }

    function landSound(impact: number): void {
        const k = saturate((impact - 1.5) / 18)
        if (k <= 0) {
            footstep(0.7, 0)
            return
        }
        const t = ctx.currentTime
        tone(close, t, 'sine', 132 - 40 * k, 46, 0.08 + 0.08 * k, 0.12 + 0.3 * k + 0.5 * k * k, 0.002, 0.13 + 0.27 * k)
        noise(close, t, pink, 'lowpass', 900 + 1300 * k, 300, 0.6, 0.1 + 0.24 * k + 0.4 * k * k, 0.002, 0.11 + 0.16 * k)
        if (k > 0.3) {
            // A hard landing rattles the deck plates.
            noise(sfx, t, white, 'bandpass', 2300, 2100, 9, 1.5 * k, 0.001, 0.18)
            noise(sfx, t + 0.035, white, 'bandpass', 3150, 2950, 11, 0.9 * k, 0.001, 0.12)
        }
    }

    /** Hands on the lip, cloth over the edge, a boot finding it. */
    function mantleSound(durationS: number): void {
        const t = ctx.currentTime
        noise(close, t, white, 'bandpass', 1380, 1280, 9, 1.2, 0.001, 0.11)
        tone(close, t, 'sine', 142, 74, 0.05, 0.3, 0.002, 0.09)
        noise(close, t + 0.02, pink, 'bandpass', 480, 1150, 0.8, 0.36, 0.03, 0.15)
        noise(close, t + durationS * 0.55, pink, 'bandpass', 950, 430, 0.8, 0.3, 0.03, 0.16)
        noise(close, t + durationS * 0.85, white, 'bandpass', 1950, 1820, 10, 0.7, 0.001, 0.07)
        tone(close, t + durationS * 0.85, 'sine', 115, 62, 0.04, 0.22, 0.002, 0.07)
    }

    function grappleFireSound(): void {
        const t = ctx.currentTime
        noise(sfx, t, white, 'highpass', 4500, 4500, 0.7, 0.3, 0.0005, 0.012)
        noise(sfx, t, white, 'bandpass', 1400, 5400, 1.6, 0.6, 0.003, 0.12)
        tone(sfx, t, 'sawtooth', 960, 240, 0.07, 0.1, 0.001, 0.1)
        tone(sfx, t, 'sine', 165, 70, 0.05, 0.4, 0.002, 0.09)
    }

    function grappleAttachSound(pos: Vec3, enemy: number): void {
        // The reference distance is long on purpose: this is the cue to start steering, at any range.
        const dest = at(pos, 30, sfx)
        const t = ctx.currentTime
        const r = vary(0.04)
        tone(dest, t, 'sine', 125, 58, 0.05, 0.6, 0.002, 0.1)
        if (enemy >= 0) {
            noise(dest, t, white, 'bandpass', 720, 520, 3, 1.2, 0.001, 0.1)
            tone(dest, t, 'square', 1250 * r, 300, 0.07, 0.1, 0.001, 0.1)
        } else {
            noise(dest, t, white, 'highpass', 3000, 3000, 0.7, 0.5, 0.0005, 0.012)
            tone(dest, t, 'triangle', 640 * r, 612 * r, 0.1, 0.3, 0.001, 0.24)
            tone(dest, t, 'triangle', 1483 * r, 1460 * r, 0.1, 0.2, 0.001, 0.32)
            tone(dest, t, 'sine', 2371 * r, 2371 * r, 0, 0.11, 0.001, 0.2)
        }
        tone(sfx, t + 0.02, 'sawtooth', 105, 215, 0.12, 0.09, 0.01, 0.15) // the line coming taut
    }

    function grappleReleaseSound(attached: boolean): void {
        const t = ctx.currentTime
        if (attached) {
            tone(sfx, t, 'sine', 640, 185, 0.13, 0.2, 0.002, 0.22)
            noise(sfx, t, white, 'bandpass', 2700, 900, 1.5, 0.32, 0.004, 0.15)
            clack(close, t + 0.09, 2200, 0.07)
        } else {
            noise(close, t, white, 'bandpass', 1900, 700, 2, 0.2, 0.003, 0.11)
        }
    }

    function switchSound(weapon: number): void {
        const t = ctx.currentTime
        const def = WEAPONS[weapon]
        const raiseS = (def === undefined ? 20 : def.raiseTicks) * DT
        noise(close, t, pink, 'bandpass', 480, 1750, 0.9, 0.26, 0.02, 0.15)
        // The latch lands when the weapon can fire: the ear learns each raise time.
        clack(close, t + raiseS - 0.015, LATCH_HZ[weapon] ?? 2400, 0.16)
        if (weapon === WEAPON_LANCE) tone(close, t + raiseS - 0.06, 'sine', 620, 1240, 0.07, 0.04, 0.01, 0.12)
    }

    function hurtSound(amount: number): void {
        const t = ctx.currentTime
        const k = saturate(amount / 60)
        tone(feedback, t, 'sine', 112, 48, 0.12, 0.45 + 0.4 * k, 0.003, 0.24)
        noise(feedback, t, pink, 'lowpass', 1150, 300, 0.7, 0.5 + 0.4 * k, 0.002, 0.17)
        if (k > 0.4) tone(feedback, t, 'sine', 3900, 3900, 0, 0.025 * k, 0.06, 1.4) // ears ringing
    }

    function enemyDieSound(pos: Vec3, crit: boolean): void {
        const dest = at(pos, 10, big)
        const t = ctx.currentTime
        const r = vary(0.08)
        noise(dest, t, white, 'highpass', 2000, 2000, 0.7, 0.7, 0.0005, 0.02)
        noise(dest, t, white, 'lowpass', 3200, 280, 0.8, 0.8, 0.002, 0.38)
        // The drone's own voice, falling apart.
        tone(dest, t, 'square', 1500 * r, 78, 0.2, 0.2, 0.001, 0.28)
        tone(dest, t, 'sawtooth', 760 * r, 52, 0.24, 0.17, 0.001, 0.32)
        tone(dest, t, 'sine', 124, 36, 0.18, 0.8, 0.002, 0.34)
        const shards = crit ? 7 : 4
        for (let i = 0; i < shards; i++) {
            const hz = 2200 + rand() * 4200
            tone(dest, t + 0.03 + rand() * 0.3, 'sine', hz, hz * 0.92, 0.08, 0.07, 0.001, 0.13 + rand() * 0.1)
        }
    }

    // ---- loops: built once, steered from frame() -------------------------------------------------------------

    function loopNoise(buffer: AudioBuffer, type: BiquadFilterType, hz: number, q: number): BiquadFilterNode {
        const src = ctx.createBufferSource()
        src.buffer = buffer
        src.loop = true
        const filter = ctx.createBiquadFilter()
        filter.type = type
        filter.frequency.value = hz
        filter.Q.value = q
        src.connect(filter)
        src.start(0, rand() * 1.9)
        return filter
    }

    function loopOsc(type: OscillatorType, hz: number): OscillatorNode {
        const osc = ctx.createOscillator()
        osc.type = type
        osc.frequency.value = hz
        osc.start()
        return osc
    }

    function silentGain(dest: AudioNode): GainNode {
        const g = ctx.createGain()
        g.gain.value = 0
        g.connect(dest)
        return g
    }

    function pannerTo(dest: AudioNode, pan: number): StereoPannerNode {
        const p = ctx.createStereoPanner()
        p.pan.value = pan
        p.connect(dest)
        return p
    }

    // Wind: a body that opens with speed and two decorrelated whistles, one for each ear.
    const windLowFilter = loopNoise(pink, 'lowpass', 140, 0.6)
    const windLowGain = silentGain(world)
    windLowFilter.connect(windLowGain)
    const windLeftFilter = loopNoise(white, 'bandpass', 900, 1.3)
    const windLeftGain = silentGain(pannerTo(world, -0.7))
    windLeftFilter.connect(windLeftGain)
    const windRightFilter = loopNoise(white, 'bandpass', 1000, 1.3)
    const windRightGain = silentGain(pannerTo(world, 0.7))
    windRightFilter.connect(windRightGain)

    // Slide: hiss of the suit on the deck, a low grind under it, and a thin ring of steel on top.
    const slideHissFilter = loopNoise(white, 'bandpass', 1500, 1.1)
    const slideHissGain = silentGain(sfx)
    slideHissFilter.connect(slideHissGain)
    const slideGrindGain = silentGain(close)
    loopNoise(brown, 'lowpass', 260, 0.7).connect(slideGrindGain)
    const slideRingFilter = loopNoise(white, 'bandpass', 3100, 9)
    const slideRingGain = silentGain(sfx)
    slideRingFilter.connect(slideRingGain)

    // Wall-run: the boots' grip humming against the panel, on the wall's side of the head.
    const wallPan = pannerTo(sfx, 0)
    const wallGain = silentGain(wallPan)
    const wallFilter = ctx.createBiquadFilter()
    wallFilter.type = 'lowpass'
    wallFilter.frequency.value = 320
    wallFilter.Q.value = 2
    wallFilter.connect(wallGain)
    const wallOscA = loopOsc('sawtooth', 73)
    const wallOscB = loopOsc('sawtooth', 110)
    wallOscA.connect(wallFilter)
    wallOscB.connect(wallFilter)
    const wallAirGain = silentGain(wallPan)
    loopNoise(pink, 'bandpass', 950, 1.5).connect(wallAirGain)

    // Grapple: a motor whose pitch is the line's tension, and a ratchet chopped by a square wave.
    const reelOsc = loopOsc('sawtooth', 150)
    const reelFilter = ctx.createBiquadFilter()
    reelFilter.type = 'lowpass'
    reelFilter.frequency.value = 1700
    const reelGain = silentGain(sfx)
    reelOsc.connect(reelFilter).connect(reelGain)
    const ratchetChop = ctx.createGain()
    ratchetChop.gain.value = 0.5
    const ratchetLfo = loopOsc('square', 30)
    const ratchetDepth = ctx.createGain()
    ratchetDepth.gain.value = 0.5
    ratchetLfo.connect(ratchetDepth).connect(ratchetChop.gain)
    const ratchetGain = silentGain(sfx)
    loopNoise(white, 'bandpass', 2600, 3).connect(ratchetChop).connect(ratchetGain)

    // Lance charge: a whine that climbs two and a half octaves with the charge, and trembles once it is full.
    const chargeGain = silentGain(sfx)
    const chargeFilter = ctx.createBiquadFilter()
    chargeFilter.type = 'lowpass'
    chargeFilter.frequency.value = 800
    chargeFilter.connect(chargeGain)
    const chargeOscA = loopOsc('sine', 170)
    const chargeOscB = loopOsc('sawtooth', 341)
    const chargeOscC = loopOsc('sine', 255)
    const chargeMixB = ctx.createGain()
    chargeMixB.gain.value = 0.3
    const chargeMixC = ctx.createGain()
    chargeMixC.gain.value = 0.5
    chargeOscA.connect(chargeFilter)
    chargeOscB.connect(chargeMixB).connect(chargeFilter)
    chargeOscC.connect(chargeMixC).connect(chargeFilter)
    const chargeTremor = ctx.createGain()
    chargeTremor.gain.value = 0
    loopOsc('sine', 13).connect(chargeTremor).connect(chargeGain.gain)

    // Heartbeat: one oscillator for the whole game; each beat is only automation on its gain and pitch. It skips
    // the muffle and the duck: it is inside the head.
    const heartOsc = loopOsc('sine', 50)
    const heartGain = silentGain(live)
    heartOsc.connect(heartGain)

    // Drones: a few voices shared by the nearest machines, each with its own pitch and wobble.
    const humOsc: OscillatorNode[] = []
    const humOver: OscillatorNode[] = []
    const humGain: GainNode[] = []
    const humPan: StereoPannerNode[] = []
    const humEnemy = new Int32Array(HUM_VOICES).fill(-1)
    const humLevel = new Float32Array(HUM_VOICES)
    for (let i = 0; i < HUM_VOICES; i++) {
        const pan = pannerTo(sfx, 0)
        const level = silentGain(pan)
        const wobble = ctx.createGain()
        wobble.connect(level)
        const depth = ctx.createGain()
        depth.gain.value = 0.3
        loopOsc('sine', 5.1 + i * 0.83)
            .connect(depth)
            .connect(wobble.gain)
        const osc = loopOsc('triangle', 120)
        const over = loopOsc('sawtooth', 241)
        const overMix = ctx.createGain()
        overMix.gain.value = 0.12
        osc.connect(wobble)
        over.connect(overMix).connect(wobble)
        humOsc.push(osc)
        humOver.push(over)
        humGain.push(level)
        humPan.push(pan)
    }

    // Music: a drone, a kick, a bass pulse, a hat and an arpeggio. Every note is automation on these nodes.
    const droneGain = silentGain(musicBus)
    const droneFilter = ctx.createBiquadFilter()
    droneFilter.type = 'lowpass'
    droneFilter.frequency.value = 200
    droneFilter.connect(droneGain)
    loopOsc('sawtooth', 55).connect(droneFilter)
    loopOsc('sawtooth', 55.3).connect(droneFilter)
    loopOsc('sawtooth', 82.2).connect(droneFilter)
    const kickOsc = loopOsc('sine', 50)
    const kickGain = silentGain(musicBus)
    kickOsc.connect(kickGain)
    const bassOsc = loopOsc('sawtooth', 55)
    const bassGain = ctx.createGain()
    bassGain.gain.value = 0
    const bassFilter = ctx.createBiquadFilter()
    bassFilter.type = 'lowpass'
    bassFilter.frequency.value = 300
    bassFilter.Q.value = 3
    bassOsc.connect(bassGain).connect(bassFilter).connect(musicBus)
    const hatGain = silentGain(musicBus)
    loopNoise(white, 'highpass', 7500, 0.7).connect(hatGain)
    const arpOsc = loopOsc('square', 220)
    const arpGain = ctx.createGain()
    arpGain.gain.value = 0
    const arpFilter = ctx.createBiquadFilter()
    arpFilter.type = 'lowpass'
    arpFilter.frequency.value = 2200
    const arpEcho = ctx.createDelay(0.5)
    arpEcho.delayTime.value = MUSIC_STEP_S * 3
    const arpEchoGain = ctx.createGain()
    arpEchoGain.gain.value = 0.38
    arpOsc.connect(arpGain).connect(arpFilter).connect(musicBus)
    arpFilter.connect(arpEcho).connect(arpEchoGain).connect(arpEcho)
    arpEchoGain.connect(pannerTo(musicBus, 0.5))

    // ---- loop state ------------------------------------------------------------------------------------------

    let liveLevel = 0
    let windSpeed = 0
    let slideLevel = 0
    let wallLevel = 0
    let wallPanNow = 0
    let reelLevel = 0
    let chargeLevel = 0
    let slideOn = false
    let wallOn = false
    let reelOn = false
    let chargeOn = false
    let chargePitch = 0
    let muffleHz = MUFFLE_OPEN_HZ
    let nextBeatS = 0
    let heat = 0 // 0..1: recent shooting and kills, decays; pushes the music with speed
    let drive = 0 // 0..1: what the music follows
    let musicStep = 0
    let nextStepS = 0

    function heartbeat(t: number, level: number): void {
        const peak = 0.26 * level * clamp(game.settings.sfxVolume, 0, 1)
        heartOsc.frequency.setValueAtTime(66, t)
        heartOsc.frequency.exponentialRampToValueAtTime(42, t + 0.1)
        heartGain.gain.setTargetAtTime(peak, t, 0.008)
        heartGain.gain.setTargetAtTime(0, t + 0.035, 0.03)
        heartOsc.frequency.setValueAtTime(58, t + 0.17)
        heartOsc.frequency.exponentialRampToValueAtTime(40, t + 0.27)
        heartGain.gain.setTargetAtTime(peak * 0.7, t + 0.17, 0.008)
        heartGain.gain.setTargetAtTime(0, t + 0.2, 0.035)
    }

    function musicNote(t: number, step: number, m: number): void {
        const s = step & 15
        const root = MUSIC_ROOTS[(step >> 4) & 3]
        if (m > 0.3 && (s & 3) === 0) {
            kickOsc.frequency.setValueAtTime(125, t)
            kickOsc.frequency.exponentialRampToValueAtTime(44, t + 0.09)
            kickGain.gain.setTargetAtTime(0.5 * m, t, 0.002)
            kickGain.gain.setTargetAtTime(0, t + 0.03, 0.05)
        }
        // The pulse fills in with speed: quarters, then eighths, then every sixteenth.
        if (m > 0.12 && ((s & 3) === 0 || (m > 0.42 && (s & 1) === 0) || m > 0.72)) {
            bassOsc.frequency.setValueAtTime(55 * semitones(MUSIC_BASS[s] + root), t)
            bassGain.gain.setTargetAtTime(0.16 + 0.2 * m, t, 0.003)
            bassGain.gain.setTargetAtTime(0, t + 0.02, 0.045 + 0.03 * m)
        }
        if (m > 0.35 && ((s & 3) === 2 || (m > 0.62 && (s & 1) === 0) || m > 0.86)) {
            const open = (s & 3) === 2
            hatGain.gain.setTargetAtTime((open ? 0.1 : 0.06) * m, t, 0.001)
            hatGain.gain.setTargetAtTime(0, t + 0.004, open ? 0.03 : 0.011)
        }
        if (m > 0.5) {
            arpOsc.frequency.setValueAtTime(110 * semitones(MUSIC_ARP[s] + root), t)
            arpGain.gain.setTargetAtTime((m - 0.5) * 0.16, t, 0.004)
            arpGain.gain.setTargetAtTime(0, t + 0.025, 0.05)
        }
    }

    /** Hands free drone voices to the nearest machines and fades the ones whose machine died or fell behind. */
    function updateHums(dt: number, audible: boolean): void {
        const enemies = game.world.enemies
        const yaw = game.viewYaw
        const rightX = Math.cos(yaw)
        const rightZ = -Math.sin(yaw)
        for (let v = 0; v < HUM_VOICES; v++) {
            const id = humEnemy[v]
            if (id < 0 && humLevel[v] === 0) continue
            let target = 0
            let pan = humPan[v].pan.value
            if (id >= 0 && audible) {
                for (let i = 0; i < enemies.length; i++) {
                    const e = enemies[i]
                    if (e.id !== id) continue
                    if (!e.alive) break
                    const dx = e.pos.x - earX
                    const dy = e.pos.y + e.height * 0.5 - earY
                    const dz = e.pos.z - earZ
                    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz)
                    if (dist > HUM_RANGE_M) break
                    // Falls to nothing at the edge of the range, so a voice changing hands is never heard.
                    target = (HUM_REF_M / (HUM_REF_M + dist)) * (1 - dist / HUM_RANGE_M) * 0.11
                    if (dist > 0.3) pan = clamp(((dx * rightX + dz * rightZ) / dist) * 0.85, -1, 1)
                    break
                }
            }
            const level = settle(smooth(humLevel[v], target, dt, target > humLevel[v] ? 0.12 : 0.06))
            humLevel[v] = level
            humGain[v].gain.value = level
            humPan[v].pan.value = pan
            if (target === 0 && level === 0) humEnemy[v] = -1
        }
        if (!audible) return
        for (let v = 0; v < HUM_VOICES; v++) {
            if (humEnemy[v] >= 0) continue
            let best = -1
            let bestSq = HUM_RANGE_M * HUM_RANGE_M
            for (let i = 0; i < enemies.length; i++) {
                const e = enemies[i]
                if (!e.alive) continue
                let taken = false
                for (let o = 0; o < HUM_VOICES; o++) if (humEnemy[o] === e.id) taken = true
                if (taken) continue
                const dx = e.pos.x - earX
                const dy = e.pos.y - earY
                const dz = e.pos.z - earZ
                const sq = dx * dx + dy * dy + dz * dz
                if (sq < bestSq) {
                    bestSq = sq
                    best = i
                }
            }
            if (best < 0) return
            const e = enemies[best]
            humEnemy[v] = e.id
            // Each machine sings its own note: bigger kinds lower, and its seed spreads a flock into a chord.
            const hz = (132 - 14 * e.kind) * (1 + 0.5 * e.seed)
            humOsc[v].frequency.value = hz
            humOver[v].frequency.value = hz * 2.01
        }
    }

    function frame(f: Frame): void {
        layers = 0
        const dt = f.dt
        const now = ctx.currentTime
        const awake = ctx.state === 'running'
        const a = game.world.actors[game.localActor]

        liveLevel = smooth(liveLevel, game.paused ? 0 : 1, dt, game.paused ? 0.07 : 0.03)
        glide(live.gain, liveLevel)
        if (a === undefined) return
        updateEar()

        const alive = a.alive
        const vx = a.vel.x
        const vy = a.vel.y
        const vz = a.vel.z
        const speedXZ = alive ? Math.sqrt(vx * vx + vz * vz) : 0
        const speed = alive ? Math.sqrt(vx * vx + vy * vy + vz * vz) : 0

        // Wind follows the full speed (a long fall roars too) on the field of view's curve, over a whisper that
        // is already there at a run. Two slow sines stand in for gusts.
        windSpeed = smooth(windSpeed, speed, dt, WIND_TAU_S)
        const x = saturate((windSpeed - 9) / 15)
        const rush = x * x * (3 - 2 * x)
        const whisper = saturate(windSpeed / 9) * 0.09
        const gust = 1 + 0.13 * Math.sin(f.time * 1.3) + 0.07 * Math.sin(f.time * 3.1 + 1.7)
        windLowGain.gain.value = (whisper * 1.6 + 0.85 * rush) * gust * 0.22
        windLowFilter.frequency.value = 150 + 750 * rush
        windLeftGain.gain.value = rush * gust * 0.08
        windRightGain.gain.value = rush * (2 - gust) * 0.08
        windLeftFilter.frequency.value = 900 + 2500 * rush
        windRightFilter.frequency.value = 1020 + 2900 * rush

        // Each loop below is written only while it sounds, and once more to land on zero: most frames most of
        // them are silent, and a write to an AudioParam is a call into the audio engine.
        const sliding = alive && a.sliding
        const slideTo = sliding ? 0.35 + 0.65 * saturate(speedXZ / 16) : 0
        slideLevel = settle(smooth(slideLevel, slideTo, dt, sliding ? 0.03 : 0.07))
        if (slideLevel > 0 || slideOn) {
            slideOn = slideLevel > 0
            glide(slideHissGain.gain, slideLevel * 0.16)
            slideHissFilter.frequency.value = 1300 + 110 * speedXZ
            glide(slideGrindGain.gain, slideLevel * 0.26)
            glide(slideRingGain.gain, slideLevel * 0.26)
            slideRingFilter.frequency.value = 2700 + 60 * speedXZ
        }

        const onWall = alive && a.wallRunning
        wallLevel = settle(smooth(wallLevel, onWall ? 1 : 0, dt, onWall ? 0.06 : 0.12))
        if (wallLevel > 0 || wallOn) {
            wallOn = wallLevel > 0
            if (onWall) wallPanNow = smooth(wallPanNow, a.wallSide * 0.5, dt, 0.05)
            wallPan.pan.value = wallPanNow
            wallGain.gain.value = wallLevel * 0.1
            wallAirGain.gain.value = wallLevel * 0.12
            wallFilter.frequency.value = 280 + 28 * speedXZ
            wallOscA.frequency.value = 70 + 1.7 * speedXZ
            wallOscB.frequency.value = (70 + 1.7 * speedXZ) * 1.503
        }

        const attached = alive && a.grapple === GRAPPLE_ATTACHED
        const flying = alive && a.grapple === GRAPPLE_FLYING
        const reelTo = attached ? 1 : flying ? 0.5 : 0
        reelLevel = settle(smooth(reelLevel, reelTo, dt, attached || flying ? 0.025 : 0.06))
        if (reelLevel > 0 || reelOn) {
            reelOn = reelLevel > 0
            const tension = attached ? saturate(a.grappleTicks / 48) : 0
            reelOsc.frequency.value = flying ? 430 : 150 + 130 * tension + 7 * speed
            glide(reelGain.gain, reelLevel * (flying ? 0.03 : 0.075))
            glide(ratchetGain.gain, reelLevel * 0.22)
            ratchetLfo.frequency.value = flying ? 75 : 26 + 3.2 * speed
        }

        const charging = alive && a.weapon === WEAPON_LANCE && a.charge > 0
        if (charging) chargePitch = a.charge
        // Out in 25 ms: the shot's own crack covers the cut, and a switch away drops the whine like the charge.
        const chargeTo = charging ? 0.3 + 0.7 * a.charge : 0
        chargeLevel = settle(smooth(chargeLevel, chargeTo, dt, charging ? 0.02 : 0.025))
        if (chargeLevel > 0 || chargeOn) {
            chargeOn = chargeLevel > 0
            const whineHz = 170 * Math.pow(2, 2.5 * chargePitch)
            chargeOscA.frequency.value = whineHz
            chargeOscB.frequency.value = whineHz * 2.006
            chargeOscC.frequency.value = whineHz * 1.498
            chargeFilter.frequency.value = 700 + 5200 * chargePitch
            const whine = chargeLevel * 0.1
            glide(chargeGain.gain, whine)
            chargeTremor.gain.value = charging && a.chargeHeldTicks > 0 ? whine * 0.45 : 0
        }

        // Low health closes the top of the world and brings the heart up; death closes it further.
        const low = alive ? saturate((LOW_HEALTH - a.health) / (LOW_HEALTH - LOW_HEALTH_FULL)) : 0
        const muffleTo = alive ? MUFFLE_OPEN_HZ * Math.pow(MUFFLE_LOW_HZ / MUFFLE_OPEN_HZ, low) : MUFFLE_DEAD_HZ
        muffleHz = smooth(muffleHz, muffleTo, dt, muffleTo < muffleHz ? 0.12 : 0.5)
        muffle.frequency.value = muffleHz
        const playing = awake && !game.paused
        if (low > 0 && playing) {
            if (nextBeatS < now) nextBeatS = now + 0.02
            if (nextBeatS < now + 0.1) {
                heartbeat(nextBeatS, low)
                nextBeatS += 1 / HEART_HZ
            }
        }

        updateHums(dt, playing)

        // Music: speed drives it, shooting keeps it up between sprints; it rises faster than it falls.
        heat = Math.max(heat - dt * 0.22, 0)
        const want = alive ? Math.max(saturate((windSpeed - 4) / 16), heat) : 0
        drive = smooth(drive, want, dt, want > drive ? 0.7 : 2.4)
        droneGain.gain.value = 0.1 + 0.08 * drive
        droneFilter.frequency.value = 160 + 700 * drive
        bassFilter.frequency.value = 240 + 1100 * drive
        if (playing) {
            if (nextStepS < now - 0.05) nextStepS = now + 0.03 // back from a pause or a sleeping tab: start clean
            while (nextStepS < now + MUSIC_AHEAD_S) {
                musicNote(nextStepS, musicStep, drive)
                musicStep = (musicStep + 1) & 63
                nextStepS += MUSIC_STEP_S
            }
        }
    }

    // ---- events ----------------------------------------------------------------------------------------------

    function onEvent(e: SimEvent): void {
        // A context that is not running would stack every scheduled sound onto the instant it wakes.
        if (ctx.state !== 'running') return
        const local = game.localActor
        switch (e.type) {
            case 'fire':
                if (e.actor === local) {
                    fireSound(e.weapon, big, ctx.currentTime, 1, e.charge, true)
                    heat = Math.min(heat + (e.weapon === WEAPON_STITCH ? 0.03 : 0.12), 0.75)
                } else {
                    fireSound(e.weapon, at(e.origin, 12, big), ctx.currentTime, 0.9, e.charge, false)
                }
                break
            case 'hit':
                if (e.actor !== local || e.victim === local) break
                hitDamage += e.damage
                if (e.crit) hitCrit = true
                if (e.killed) hitKilled = true
                break
            case 'explosion':
                explosionSound(e.pos, e.radius)
                break
            case 'impact':
                impactSound(e.pos, e.weapon)
                break
            case 'enemyDie':
                enemyDieSound(e.pos, e.crit)
                break
            case 'enemySpawn':
                tone(at(e.pos, 8, sfx), ctx.currentTime, 'sine', 300, 900, 0.14, 0.12, 0.02, 0.22)
                break
            case 'dryFire':
                if (e.actor === local) clack(close, ctx.currentTime, 3400, 0.14)
                break
            case 'weaponSwitch':
                if (e.actor === local) switchSound(e.weapon)
                break
            case 'chargeStart':
                if (e.actor === local) clack(close, ctx.currentTime, 4200, 0.05)
                break
            case 'jump':
                if (e.actor === local) jumpSound(e.kind)
                break
            case 'land':
                if (e.actor !== local) break
                landSound(e.impact)
                stepM = 0 // the landing was a footfall: the next one is a full stride away
                break
            case 'slideStart':
                if (e.actor !== local) break
                noise(sfx, ctx.currentTime, white, 'bandpass', 3300, 1500, 1, 0.5, 0.004, 0.22)
                tone(close, ctx.currentTime, 'sine', 120, 60, 0.05, 0.3, 0.002, 0.09)
                break
            case 'slideEnd':
                if (e.actor === local) noise(close, ctx.currentTime, pink, 'bandpass', 850, 400, 0.8, 0.2, 0.01, 0.12)
                break
            case 'wallrunStart':
                if (e.actor !== local) break
                footstep(1.2, e.side)
                wallStepM = 0
                wallPanNow = e.side * 0.5
                break
            case 'mantle': {
                if (e.actor !== local) break
                const a = game.world.actors[local]
                mantleSound(clamp((a === undefined ? 30 : a.mantleDuration) * DT, 0.12, 0.6))
                break
            }
            case 'grappleFire':
                if (e.actor === local) grappleFireSound()
                break
            case 'grappleAttach':
                if (e.actor === local) grappleAttachSound(e.pos, e.enemy)
                break
            case 'grappleRelease':
                if (e.actor === local) grappleReleaseSound(e.attached)
                break
            case 'actorHurt':
                if (e.actor === local) hurtSound(e.amount)
                break
            case 'actorDie':
                if (e.actor !== local) break
                tone(feedback, ctx.currentTime, 'sawtooth', 220, 38, 0.8, 0.14, 0.01, 1.1)
                noise(feedback, ctx.currentTime, pink, 'lowpass', 2000, 120, 0.7, 0.5, 0.01, 1.2)
                break
            case 'actorSpawn':
                if (e.actor !== local) break
                tone(sfx, ctx.currentTime, 'sine', 330, 660, 0.18, 0.1, 0.02, 0.34)
                tone(sfx, ctx.currentTime + 0.06, 'sine', 495, 990, 0.18, 0.07, 0.02, 0.34)
                break
            default:
                break
        }
    }

    function onTick(): void {
        impactsThisTick = 0
        if (ctx.state !== 'running') {
            hitDamage = 0
            hitCrit = false
            hitKilled = false
            return
        }
        updateEar()
        flushHits()
        const a = game.world.actors[game.localActor]
        if (a === undefined || !a.alive) return
        const dx = a.pos.x - a.prevPos.x
        const dz = a.pos.z - a.prevPos.z
        const movedM = Math.sqrt(dx * dx + dz * dz)
        if (movedM > 2) return // a respawn or a teleport is not a stride
        if (a.wallRunning) {
            wallStepM += movedM
            if (wallStepM >= WALL_STEP_EVERY_M) {
                wallStepM -= WALL_STEP_EVERY_M
                footstep(0.8, a.wallSide)
            }
        } else if (a.onGround && !a.sliding && !a.mantling) {
            stepM += movedM
            if (stepM >= FOOTSTEP_EVERY_M) {
                stepM -= FOOTSTEP_EVERY_M
                footstep(a.crouched ? 0.45 : 1, 0)
            }
        }
    }

    function onWorld(): void {
        stepM = 0
        wallStepM = 0
        hitDamage = 0
        hitCrit = false
        hitKilled = false
        hitStreak = 0
        killChain = 0
        heat = 0
        // Enemy ids start over in a new world: the voices let go and find their machines again.
        humEnemy.fill(-1)
    }

    return { ctx, onEvent, onTick, frame, onWorld, settingsChanged }
}
