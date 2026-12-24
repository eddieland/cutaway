/**
 * A clumsy person made of numbers. Its faults are the ones people have: it brakes early, lets go all at once, stays in
 * the middle of the road, gets on the gas too soon, and its thumbs shake. It reads the coach's sentence, mends that one
 * fault by a part, and drives again: if hints are true, its times fall.
 *
 *   node tools/one-corner/src/bot.ts        a table of tries against the better driver, corner by corner
 */
import { readFileSync } from 'node:fs'

import { asBetterFile, betterDrive } from '../../../apps/lab/src/one-corner/better.ts'
import { createCar, placeCar, stepCar } from '../../../apps/lab/src/one-corner/car.ts'
import { coachNow } from '../../../apps/lab/src/one-corner/coach.ts'
import type { Hint } from '../../../apps/lab/src/one-corner/coach.ts'
import { gripAt, layCorner, readAt } from '../../../apps/lab/src/one-corner/corner.ts'
import type { Corner } from '../../../apps/lab/src/one-corner/corner.ts'
import { CORNERS } from '../../../apps/lab/src/one-corner/corners.ts'
import { Recorder, isOff, steerAlong } from '../../../apps/lab/src/one-corner/driver.ts'
import type { Drive } from '../../../apps/lab/src/one-corner/driver.ts'
import { createRng } from '../../../packages/core/src/rng.ts'
import type { Rng } from '../../../packages/core/src/rng.ts'

export const BETTER = asBetterFile(
    JSON.parse(readFileSync(new URL('../../../apps/lab/src/one-corner/better.json', import.meta.url), 'utf8')),
)

export interface Faults {
    /** Meters the braking starts before the better driver's (negative is late). */
    earlyM: number
    /** 0 lets the brake go as the better driver does, 1 drops it at the turn. */
    drop: number
    /** Meters the gas comes before (positive) or after the better driver's. */
    gasM: number
    /** 0 is the better line, 1 the middle of the road. */
    middle: number
    shake: number
    /** Share of speed left unused everywhere, out of respect. */
    caution: number
}

/** The speeds this person believes their own line can take: what grip allows, and braking for it in time. */
function believed(corner: Corner, line: Float32Array, caution: number): Float32Array {
    const speed = new Float32Array(line.length).fill(80)
    for (let s = 4; s < line.length - 4; s++) {
        const wander = ((line[s - 4] ?? 0) - 2 * (line[s] ?? 0) + (line[s + 4] ?? 0)) / 16
        const bend = readAt(corner.bend, s) / (1 - (line[s] ?? 0) * readAt(corner.bend, s)) + wander
        const grip = 11.6 * gripAt(corner, s, line[s] ?? 0) - 9.81 * readAt(corner.bank, s) * Math.sign(bend)
        const weight = 1 + (readAt(corner.dip, s) * 900) / 9.81
        speed[s] = Math.sqrt((Math.max(3, grip * weight) * (1 - caution)) / Math.max(1e-4, Math.abs(bend)))
    }
    for (let s = line.length - 2; s >= 0; s--) {
        const stop = 10.5 * gripAt(corner, s, 0) * (1 - caution)
        speed[s] = Math.min(speed[s] ?? 0, Math.sqrt((speed[s + 1] ?? 0) ** 2 + 2 * stop))
    }
    return speed
}

/** One try by a person with these faults. */
export function clumsyDrive(corner: Corner, better: Drive, faults: Faults, rng: Rng): Drive {
    const car = createCar()
    placeCar(car, corner)
    const recorder = new Recorder(corner)
    recorder.note(car)
    const [a, b] = [rng.next() * 6, rng.next() * 6]
    const line = better.n.map((value, s) => {
        const drift = Math.sin(s / 23 + a) + Math.sin(s / 37 + b)
        return value * (1 - faults.middle) + drift * faults.shake * 1.6
    })
    const speeds = believed(corner, line, faults.caution)
    let thumb = 0
    let pedal = 1
    let wobble = 0
    for (let i = 0; i < 24 * 240; i++) {
        // Eyes and hands: twenty decisions a second.
        if (i % 12 === 0) {
            wobble += (rng.next() - 0.5) * 0.4 - wobble * 0.2
            const slowing = readAt(speeds, car.s + faults.earlyM + 3) < readAt(speeds, car.s + faults.earlyM)
            const look = slowing ? faults.earlyM : Math.max(0, faults.gasM)
            const now = readAt(speeds, car.s + look)
            const soon = readAt(speeds, car.s + look + 4)
            const pull = ((soon * soon - now * now) / 8 + (now - car.speed) * 5) / 11
            const wanted = pull < 0 ? pull : pull * 2
            // Someone who lets go all at once knows three pedals: all, nothing, all.
            const blunt = wanted < -0.35 ? -0.85 : wanted > 0.3 ? 1 : 0
            pedal = Math.max(
                -0.95,
                Math.min(1, wanted * (1 - faults.drop) + blunt * faults.drop + wobble * faults.shake),
            )
            // Anyone lifts when the tail comes round.
            pedal = car.pushRear > 1.7 && pedal > 0.25 ? 0.25 : pedal
            thumb = steerAlong(car, corner, line) + wobble * faults.shake * 0.3
        }
        stepCar(car, corner, thumb, pedal)
        if (recorder.note(car)) {
            return recorder.drive
        }
        if (Math.abs(car.n) > 14) {
            break
        }
    }
    return recorder.giveUp()
}

export function mend(faults: Faults, hint: Hint): Faults {
    const next = { ...faults, caution: faults.caution * 0.8, shake: faults.shake * 0.93 }
    const keep = 0.35
    if (hint.kind === 'brake') {
        next.earlyM *= keep
    } else if (hint.kind === 'release') {
        next.drop *= keep
        next.earlyM *= 0.7
    } else if (hint.kind === 'gas') {
        next.gasM *= keep
        next.drop *= 0.7
    } else if (hint.kind === 'line') {
        next.middle *= keep
    }
    return next
}

if (process.argv[1]?.endsWith('bot.ts') === true) {
    for (const spec of CORNERS) {
        const corner = layCorner(spec)
        const better = betterDrive(BETTER, corner)
        let faults: Faults = { earlyM: 16, drop: 1, gasM: 9, middle: 0.8, shake: 0.35, caution: 0.22 }
        const rng = createRng(3).fork(spec.id)
        console.log(`\n${spec.name}: the better driver ${better.timeS.toFixed(2)} s`)
        for (let i = 0; i < 8; i++) {
            const drive = clumsyDrive(corner, better, faults, rng)
            const hint = coachNow(corner, drive, better)
            console.log(
                `  ${i + 1}: ${drive.timeS.toFixed(2)} (+${(drive.timeS - better.timeS).toFixed(2)})` +
                    `${isOff(drive) ? ' OFF' : ''}  ${hint.text} [${hint.kind}, ${hint.worthS.toFixed(2)} s]`,
            )
            faults = mend(faults, hint)
        }
    }
}
