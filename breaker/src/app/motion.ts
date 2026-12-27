/** The phone's own sensors and its screen: asking for them, listening, and keeping the choice. */
import { FEELS } from '../core/tilt.ts'
import type { Feel, Tilt } from '../core/tilt.ts'

const KEEP = 'breaker-tilt'
/** A sensor that is there speaks at once. A phone that lies still may say one thing and then nothing more. */
const WAIT_MS = 1500

export interface Choice {
    /** Tilting was chosen the last time. */
    readonly on: boolean
    readonly feel: Feel
}

const isFeel = (value: unknown): value is Feel => typeof value === 'string' && Object.hasOwn(FEELS, value)

export function readChoice(): Choice {
    try {
        const kept: unknown = JSON.parse(localStorage.getItem(KEEP) ?? 'null')
        if (typeof kept === 'object' && kept !== null && 'on' in kept && 'feel' in kept && isFeel(kept.feel)) {
            return { on: kept.on === true, feel: kept.feel }
        }
    } catch {
        // A private window, or a note that is not ours.
    }
    return { on: false, feel: 'normal' }
}

export function keepChoice(choice: Choice): void {
    try {
        localStorage.setItem(KEEP, JSON.stringify(choice))
    } catch {
        // A private window keeps nothing.
    }
}

export const canTilt = (): boolean => isSecureContext && 'DeviceOrientationEvent' in globalThis

/** iPhones ask the person, and only from inside a tap: so nothing may be waited for before this. */
async function isAllowed(): Promise<boolean> {
    const event: unknown = DeviceOrientationEvent
    if (typeof event !== 'function' || !('requestPermission' in event)) {
        return true
    }
    const ask = event.requestPermission
    if (typeof ask !== 'function') {
        return true
    }
    try {
        return (await ask.call(event)) === 'granted'
    } catch {
        return false
    }
}

/**
 * How far the page is turned on the phone. The old `orientation` is asked first: every phone has it, and it has meant
 * the same on all of them for longer than `screen.orientation` has been on an iPhone. The wrong sign steers backwards.
 */
const screenAngle = (): number => {
    const old: unknown = Reflect.get(globalThis, 'orientation')
    return typeof old === 'number' ? old : screen.orientation.angle
}

export type Answer = 'refused' | 'silent' | { readonly stop: () => void }

/** Ask for the sensors, and let the tilt feel them. `turned` is called when the page turns on the phone. */
export async function feelMotion(tilt: Tilt, turned: () => void): Promise<Answer> {
    if (!(await isAllowed())) {
        return 'refused'
    }
    let last = screenAngle()
    const off = new AbortController()
    const heard = new Promise<boolean>((resolve) => {
        const late = setTimeout(() => {
            resolve(false)
        }, WAIT_MS)
        addEventListener(
            'deviceorientation',
            ({ alpha, beta, gamma }) => {
                const angle = screenAngle()
                tilt.read(alpha, beta, gamma, angle)
                if (angle !== last) {
                    last = angle
                    turned()
                }
                if (tilt.isFelt) {
                    clearTimeout(late)
                    resolve(true)
                }
            },
            { signal: off.signal },
        )
    })
    if (!(await heard)) {
        off.abort()
        return 'silent'
    }
    return {
        stop: () => {
            off.abort()
        },
    }
}

/** Nobody touches the screen during a ride, and a phone would soon turn it off. */
export class Awake {
    private isWanted = false
    private lock: WakeLockSentinel | null = null

    set(wanted: boolean): void {
        this.isWanted = wanted
        void this.settle()
    }

    private async settle(): Promise<void> {
        if (!this.isWanted) {
            const { lock } = this
            this.lock = null
            await lock?.release()
            return
        }
        if ((this.lock !== null && !this.lock.released) || !('wakeLock' in navigator)) {
            return
        }
        try {
            const lock = await navigator.wakeLock.request('screen')
            // oxlint-disable-next-line typescript/no-unnecessary-condition -- the ride can end while the phone thinks
            if (this.isWanted && (this.lock?.released ?? true)) {
                this.lock = lock
            } else {
                await lock.release()
            }
        } catch {
            // A phone low on power says no. The ride goes on.
        }
    }
}
