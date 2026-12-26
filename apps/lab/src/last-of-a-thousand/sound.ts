import { createRng } from '@cutaway/core'

import type { Car, Race } from './race.ts'

/** Uneven firing order, 200 exhaust pulses a second at nominal pitch. The last pulses wrap to avoid a click. */
function exhaust(ctx: AudioContext): AudioBuffer {
    const rng = createRng(8302)
    const hz = 24_000
    const buffer = ctx.createBuffer(1, hz * 2, hz)
    const data = buffer.getChannelData(0)
    for (let cycle = 0; cycle < 100; cycle++) {
        for (const phase of [0, 0.82, 1.84, 2.69]) {
            const start = Math.round((cycle * 4 + phase) * 120 + rng.range(-3, 3))
            const power = rng.range(0.7, 1.3)
            for (let j = 0; j < 600; j++) {
                const s = j / hz
                const bark = Math.sin(4200 * s) * 0.48 + rng.range(-0.32, 0.32)
                const pulse = Math.sin(1070 * s) * Math.exp(-210 * s) + bark * Math.exp(-590 * s)
                const i = (data.length + start + j) % data.length
                data[i] = (data[i] ?? 0) + power * pulse
            }
        }
    }
    // The first lobe of each pulse is stronger than the return. Center the loop before mixing several copies.
    const bias = data.reduce((sum, value) => sum + value, 0) / data.length
    for (let i = 0; i < data.length; i++) {
        data[i] = (data[i] ?? 0) - bias
    }
    return buffer
}

function loop(ctx: AudioContext, buffer: AudioBuffer, offsetS: number): AudioBufferSourceNode {
    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.start(0, offsetS)
    return source
}

function channel(source: AudioNode, output: AudioNode, type: BiquadFilterType, q: number) {
    const filter = source.context.createBiquadFilter()
    filter.type = type
    filter.Q.value = q
    const volume = source.context.createGain()
    volume.gain.value = 0
    source.connect(filter).connect(volume).connect(output)
    let scheduled = false
    let previous = 0
    return (now: number, hz: number, level: number, hold = 0, sustain = 0, cutoff = hz): void => {
        // A long frame mustn't leave an impact ringing or the motor stuck between gears.
        if (scheduled) {
            filter.frequency.cancelScheduledValues(now)
            volume.gain.cancelScheduledValues(now)
        }
        const glide = Math.min(0.065, Math.max(0.02, (now - previous) * 0.32))
        previous = now
        filter.frequency.setTargetAtTime(hz, now, glide)
        volume.gain.setTargetAtTime(level, now, glide * 0.7)
        scheduled = hold > 0
        if (scheduled) {
            filter.frequency.setTargetAtTime(cutoff, now + hold, 0.03)
            volume.gain.setTargetAtTime(sustain, now + hold, 0.035)
        }
    }
}

/** Two spatial voices cover the whole field. Pitch bends sharply as a car crosses your shoulder. */
function shoulder(ctx: AudioContext, buffer: AudioBuffer, output: AudioNode, side: number) {
    const source = loop(ctx, buffer, 0.85 + side * 0.4)
    const pan = ctx.createStereoPanner()
    pan.connect(output)
    const mix = channel(source, pan, 'lowpass', 0)
    return (now: number, car: Car | null, player: Car): void => {
        if (car === null) {
            mix(now, 500, 0)
            return
        }
        const ahead = car.s - player.s
        const across = car.x - player.x
        const range = Math.hypot(ahead, across, 1)
        const closing = ((player.speed - car.speed) * ahead) / range
        const revs = 0.47 + car.speed * 0.007 + (car.id % 8) * 0.028
        source.playbackRate.setTargetAtTime(revs * (1 + closing / 200), now, 0.027)
        pan.pan.setTargetAtTime(across / range, now, 0.02)
        const near = 1 / (1 + (range / 6) ** 2)
        mix(now, 700 + near * 2300, near * 0.19)
    }
}

function mixer() {
    const ctx = new AudioContext()
    const out = ctx.createGain()
    out.gain.value = 0
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -6
    limiter.knee.value = 4
    limiter.attack.value = 0.003
    out.connect(limiter).connect(ctx.destination)

    const motor = exhaust(ctx)
    const crank = loop(ctx, motor, 0)
    const engine = channel(crank, out, 'lowpass', 0)
    const left = shoulder(ctx, motor, out, -1)
    const right = shoulder(ctx, motor, out, 1)

    const rng = createRng(273)
    const air = ctx.createBuffer(2, 72_000, 24_000)
    for (let ear = 0; ear < 2; ear++) {
        const data = air.getChannelData(ear)
        for (let i = 0; i < data.length; i++) {
            data[i] = rng.range(-1, 1)
        }
    }
    const noise = loop(ctx, air, 0)
    const wind = channel(noise, out, 'lowpass', -2)
    const tire = channel(noise, out, 'bandpass', 19)
    const turbo = channel(noise, out, 'bandpass', 5)
    const crunch = channel(noise, out, 'lowpass', 7)

    let shiftS = -1
    let gear = 0
    let previousS = -1
    function drive(race: Race): void {
        const now = ctx.currentTime
        const { player, draft, boost, slip, hit, timeS } = race
        const { speed, braking } = player
        // Offset the downshift threshold so a small change in speed doesn't hunt between two gears.
        if (timeS < previousS || gear === 0) {
            gear = Math.max(1, Math.ceil(speed / 17))
            shiftS = -1
        } else if (speed > gear * 17 || speed < (gear - 1) * 17 - 4) {
            gear += speed > gear * 17 ? 1 : -1
            shiftS = timeS
        }
        previousS = timeS
        const dip = Math.max(0, shiftS + 0.095 - timeS)
        const revs = Math.max(0.36, (1.23 * speed) / (gear * 17) + 0.08 * slip)
        crank.playbackRate.setTargetAtTime(revs, now, 0.055)
        const cutoff = braking ? 490 : revs * 2700
        const body = 0.26 + boost * 0.06
        engine(now, dip > 0 ? 490 : cutoff, dip > 0 ? 0.085 : body, dip, body, cutoff)

        let leftCar: Car | null = null
        let rightCar: Car | null = null
        let leftSq = 1600
        let rightSq = 1600
        // The field is sorted along the track. Back up from our rank to the first audible car.
        let first = race.cars.length + 1 - race.place
        while (first > 0 && (race.cars[first - 1]?.s ?? -Infinity) >= player.s - 40) {
            first--
        }
        for (let i = first; i < race.cars.length; i++) {
            const car = race.cars[i]
            if (!car || car.s - player.s > 40) {
                break
            }
            const dx = car.x - player.x
            const distanceSq = (car.s - player.s) ** 2 + dx * dx
            if (dx < 0 && distanceSq < leftSq) {
                leftSq = distanceSq
                leftCar = car
            } else if (dx >= 0 && distanceSq < rightSq) {
                rightSq = distanceSq
                rightCar = car
            }
        }
        left(now, leftCar, player)
        right(now, rightCar, player)

        // Air falls quiet in the pocket. The whistle builds there, then bursts into a rush on release.
        wind(now, 140 + 16 * speed, speed * 0.0023 * (1 - draft * 0.75) + boost * 0.3)
        turbo(now, 480 + 1260 * draft + 1740 * boost, 0.24 * draft + 0.45 * boost)
        const grass = Math.abs(player.x) > 8
        tire(now, grass ? 220 : 1020 + slip * 470 + 33 * Math.sin(47 * timeS), grass ? 2.1 : 1.1 * slip)
        crunch(now, 115 + 800 * hit ** 4, hit * 1.2, hit * 0.07)
    }
    return { ctx, out, drive }
}

export class Sound {
    #mix: ReturnType<typeof mixer> | undefined
    #muted = false

    /** The audio graph only exists after the first gesture, and survives restarts. */
    start(): void {
        this.#mix ??= mixer()
        const { ctx } = this.#mix
        if (ctx.state !== 'running') {
            void ctx.resume().catch(() => null)
        }
        this.mute(this.#muted)
    }

    mute(muted: boolean): void {
        this.#muted = muted
        if (this.#mix) {
            const { ctx, out } = this.#mix
            out.gain.setTargetAtTime(muted ? 0 : 0.82, ctx.currentTime, 0.025)
        }
    }

    update(race: Race): void {
        if (this.#mix && !this.#muted) {
            if (race.timeS >= 180) {
                const { ctx, out } = this.#mix
                out.gain.setTargetAtTime(0, ctx.currentTime, 0.2)
            } else {
                this.#mix.drive(race)
            }
        }
    }
}
