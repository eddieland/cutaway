import { Signal } from './signal.ts'

/**
 * URL-state codec. Every control an exhibit exposes is a typed parameter that round-trips
 * through the query string, so a link reproduces a view exactly (decision D9).
 */
export interface NumberDef {
    readonly kind: 'number'
    readonly id: string
    readonly value: number
    readonly min: number
    readonly max: number
    readonly step: number
}
export interface BoolDef {
    readonly kind: 'bool'
    readonly id: string
    readonly value: boolean
}
export interface ChoiceDef {
    readonly kind: 'choice'
    readonly id: string
    readonly value: string
    readonly options: readonly string[]
}
/** A fixed-length list of numbers, used for camera poses. */
export interface VectorDef {
    readonly kind: 'vector'
    readonly id: string
    readonly value: readonly number[]
    /** Decimal places kept in the URL. */
    readonly digits: number
}
/**
 * Free text the page writes itself, such as E6.17's save: letters, digits, "-" and "_" only, so it needs no
 * escaping in a link. Anything else, or anything longer than `maxLength`, falls back to the default.
 */
export interface TextDef {
    readonly kind: 'text'
    readonly id: string
    readonly value: string
    readonly maxLength: number
}
export type ParamDef = NumberDef | BoolDef | ChoiceDef | VectorDef | TextDef
export type ParamValue = number | boolean | string | readonly number[]

function snap(def: NumberDef, raw: number): number {
    if (!Number.isFinite(raw)) {
        return def.value
    }
    const clamped = Math.min(def.max, Math.max(def.min, raw))
    const stepped = def.min + Math.round((clamped - def.min) / def.step) * def.step
    // Rounding removes the float dust that would otherwise leak into the URL (0.30000000000000004).
    return Math.min(def.max, Number(stepped.toFixed(6)))
}

/** Parse one raw query value. Anything malformed falls back to the default. */
export function decodeParam(def: ParamDef, raw: string | null): ParamValue {
    if (raw === null) {
        return def.value
    }
    if (def.kind === 'number') {
        return raw.trim() === '' ? def.value : snap(def, Number(raw))
    }
    if (def.kind === 'bool') {
        return raw === '1' ? true : raw === '0' ? false : def.value
    }
    if (def.kind === 'choice') {
        return def.options.includes(raw) ? raw : def.value
    }
    if (def.kind === 'text') {
        return raw.length <= def.maxLength && /^[\w-]*$/u.test(raw) ? raw : def.value
    }
    const parts = raw.split('_').map(Number)
    const ok = parts.length === def.value.length && parts.every((n) => Number.isFinite(n))
    return ok ? parts : def.value
}

export function encodeParam(def: ParamDef, value: ParamValue): string {
    if (def.kind === 'number') {
        return String(typeof value === 'number' ? snap(def, value) : def.value)
    }
    if (def.kind === 'bool') {
        return value === true ? '1' : '0'
    }
    if (def.kind === 'choice' || def.kind === 'text') {
        return typeof value === 'string' ? value : def.value
    }
    const list = typeof value === 'object' ? value : def.value
    return list.map((n) => String(Number(n.toFixed(def.digits)))).join('_')
}

function sameValue(a: ParamValue, b: ParamValue): boolean {
    if (typeof a === 'object' && typeof b === 'object') {
        return a.length === b.length && a.every((n, i) => n === b[i])
    }
    return a === b
}

/**
 * The set of parameters for one mounted exhibit. Controls register here, read and write
 * values, and the store serializes whatever differs from the defaults.
 */
export class ParamStore {
    readonly changed = new Signal<string>()
    readonly #initial: URLSearchParams
    readonly #defs = new Map<string, ParamDef>()
    readonly #values = new Map<string, ParamValue>()

    constructor(query = '') {
        this.#initial = new URLSearchParams(query)
    }

    /** Register a parameter. Its starting value comes from the query string if present. */
    register(def: ParamDef): void {
        if (this.#defs.has(def.id)) {
            throw new Error(`Duplicate URL parameter "${def.id}"`)
        }
        this.#defs.set(def.id, def)
        this.#values.set(def.id, decodeParam(def, this.#initial.get(def.id)))
    }

    has(id: string): boolean {
        return this.#defs.has(id)
    }

    get(id: string): ParamValue {
        const value = this.#values.get(id)
        if (value === undefined) {
            throw new Error(`Unknown URL parameter "${id}"`)
        }
        return value
    }

    number(id: string): number {
        const value = this.get(id)
        if (typeof value !== 'number') {
            throw new TypeError(`URL parameter "${id}" is not a number`)
        }
        return value
    }

    bool(id: string): boolean {
        const value = this.get(id)
        if (typeof value !== 'boolean') {
            throw new TypeError(`URL parameter "${id}" is not a boolean`)
        }
        return value
    }

    text(id: string): string {
        const value = this.get(id)
        if (typeof value !== 'string') {
            throw new TypeError(`URL parameter "${id}" is not a choice or text`)
        }
        return value
    }

    vector(id: string): readonly number[] {
        const value = this.get(id)
        if (typeof value !== 'object') {
            throw new TypeError(`URL parameter "${id}" is not a vector`)
        }
        return value
    }

    /** Set a value. It is normalized through the codec, so the store never holds an invalid one. */
    set(id: string, value: ParamValue): void {
        const def = this.#defs.get(id)
        if (def === undefined) {
            throw new Error(`Unknown URL parameter "${id}"`)
        }
        const normalized = decodeParam(def, encodeParam(def, value))
        const previous = this.#values.get(id)
        if (previous !== undefined && sameValue(previous, normalized)) {
            return
        }
        this.#values.set(id, normalized)
        this.changed.emit(id)
    }

    /**
     * Set every registered parameter a query string names, as if each were changed by hand: controls refresh and
     * listeners run. Unknown names are ignored. A clip's beats change the scene this way (kit, `ExhibitClip`).
     */
    apply(query: string): void {
        for (const [id, raw] of new URLSearchParams(query)) {
            const def = this.#defs.get(id)
            if (def !== undefined) {
                this.set(id, decodeParam(def, raw))
            }
        }
    }

    /** Set a value without notifying. For things like the camera pose that change every frame. */
    setQuiet(id: string, value: ParamValue): void {
        const def = this.#defs.get(id)
        if (def === undefined) {
            throw new Error(`Unknown URL parameter "${id}"`)
        }
        this.#values.set(id, decodeParam(def, encodeParam(def, value)))
    }

    /**
     * The query string for the current state. Defaults are left out so links stay short.
     * `keep` lists parameters owned by someone else (the app's route) to carry through untouched.
     */
    toQuery(keep: readonly string[] = []): string {
        const out = new URLSearchParams()
        for (const key of keep) {
            const value = this.#initial.get(key)
            if (value !== null) {
                out.set(key, value)
            }
        }
        for (const [id, def] of this.#defs) {
            const value = this.#values.get(id)
            if (value === undefined) {
                continue
            }
            const encoded = encodeParam(def, value)
            if (encoded !== encodeParam(def, def.value)) {
                out.set(id, encoded)
            }
        }
        return out.toString()
    }
}
