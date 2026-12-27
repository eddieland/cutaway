// Settings: the defaults (docs/FEEL.md, section 5), the ranges the menu and the loader share, and load and save.
// Storage is a convenience, never a requirement: the single-file build opens from file:// and may run inside a
// sandboxed frame, where touching localStorage throws. Every access is guarded and a failure means "defaults".

import type { Settings } from './api.ts'

const STORAGE_KEY = 'ferrowind.settings.v1'

export const SETTINGS_DEFAULTS: Readonly<Settings> = Object.freeze({
    fovDeg: 105, // horizontal at 16:9: Quake's classic 90 at 4:3
    sensitivity: 2.2, // 0.022 degrees per count: 26 cm per turn at 1600 DPI, 52 cm at 800
    invertY: false,
    masterVolume: 0.8,
    musicVolume: 0.5,
    sfxVolume: 1,
    shake: 1,
    viewBob: 1,
    fpsCap: 0,
    padSensitivity: 240,
    padDeadzone: 0.12,
    quality: 1,
    showSpeed: true,
})

type NumericKey = {
    [K in keyof Settings]: Settings[K] extends number ? K : never
}[keyof Settings]

/** Inclusive [min, max] for every numeric setting. The menu's sliders and the loader read the same table. */
export const SETTINGS_RANGES: Readonly<Record<NumericKey, readonly [number, number]>> = Object.freeze({
    fovDeg: [80, 130],
    sensitivity: [0.2, 12],
    masterVolume: [0, 1],
    musicVolume: [0, 1],
    sfxVolume: [0, 1],
    shake: [0, 1],
    viewBob: [0, 1],
    fpsCap: [0, 1000],
    padSensitivity: [60, 540],
    padDeadzone: [0, 0.5],
    quality: [0, 1],
})

// A cap below this is a slide show and, with the 0.1 s frame clamp, slow motion: treat it as a slip of the slider.
const FPS_CAP_MIN = 30

export function defaultSettings(): Settings {
    return { ...SETTINGS_DEFAULTS }
}

function isRecord(x: unknown): x is Record<string, unknown> {
    return typeof x === 'object' && x !== null && !Array.isArray(x)
}

function readNumber(raw: Record<string, unknown>, key: NumericKey, out: Settings): void {
    const v = raw[key]
    if (typeof v !== 'number' || !Number.isFinite(v)) return
    const range = SETTINGS_RANGES[key]
    out[key] = v < range[0] ? range[0] : v > range[1] ? range[1] : v
}

/**
 * Turns anything (parsed JSON from an older build, a hand-edited entry, garbage) into a complete, in-range Settings.
 * Unknown keys are dropped and bad values fall back to the default, so a stale entry can never break the game.
 */
export function sanitizeSettings(raw: unknown): Settings {
    const out = defaultSettings()
    if (!isRecord(raw)) return out
    readNumber(raw, 'fovDeg', out)
    readNumber(raw, 'sensitivity', out)
    readNumber(raw, 'masterVolume', out)
    readNumber(raw, 'musicVolume', out)
    readNumber(raw, 'sfxVolume', out)
    readNumber(raw, 'shake', out)
    readNumber(raw, 'viewBob', out)
    readNumber(raw, 'fpsCap', out)
    readNumber(raw, 'padSensitivity', out)
    readNumber(raw, 'padDeadzone', out)
    readNumber(raw, 'quality', out)
    out.quality = Math.round(out.quality)
    out.fpsCap = Math.round(out.fpsCap)
    if (out.fpsCap > 0 && out.fpsCap < FPS_CAP_MIN) out.fpsCap = FPS_CAP_MIN
    if (typeof raw.invertY === 'boolean') out.invertY = raw.invertY
    if (typeof raw.showSpeed === 'boolean') out.showSpeed = raw.showSpeed
    return out
}

export function loadSettings(): Settings {
    try {
        // The getter itself throws in a sandboxed frame, so it has to sit inside the try.
        const text = globalThis.localStorage.getItem(STORAGE_KEY)
        if (text === null) return defaultSettings()
        return sanitizeSettings(JSON.parse(text))
    } catch {
        return defaultSettings()
    }
}

/** Returns false when nothing was stored (no storage, private mode, quota): the session keeps its settings anyway. */
export function saveSettings(settings: Settings): boolean {
    try {
        globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizeSettings(settings)))
        return true
    } catch {
        return false
    }
}

/** Mouse travel for a full turn, in centimeters: the number players compare, shown beside the sensitivity slider. */
export function cmPer360(sensitivity: number, dpi: number): number {
    const countsPerTurn = 360 / (sensitivity / 100)
    return (countsPerTurn / dpi) * 2.54
}
