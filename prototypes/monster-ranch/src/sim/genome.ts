import { Rng, clamp, clamp01, hashText, lerp } from '../core/rng.ts'
import { braidWords, meaningOf, nameFrom, soundOf } from './words.ts'

/**
 * Everything a sayling is, decided once from its word. No renderer types here: the creature module turns this into a
 * body, the audio module into a voice, and the rules into a career.
 */

export type StatId = 'brawn' | 'spark' | 'nimble' | 'nerve' | 'hide'
export const STATS: readonly StatId[] = ['brawn', 'spark', 'nimble', 'nerve', 'hide']

/**
 * Seven ways to be put together.
 * trundle: a heavy four-legged loaf. stilt: long legs, long neck, stub wings. dawdle: long, low, six short legs.
 * gawp: all mouth, squatting on big forearms. skulk: high shoulders, low head, long tail. drift: no legs, floats,
 * trailing skirts. lump: upright on short legs, a belly and long arms.
 */
export type PlanId = 'trundle' | 'stilt' | 'dawdle' | 'gawp' | 'skulk' | 'drift' | 'lump'
export const PLANS: readonly PlanId[] = ['trundle', 'stilt', 'dawdle', 'gawp', 'skulk', 'drift', 'lump']

export type CoatId = 'plush' | 'shaggy' | 'slick' | 'plated' | 'downy'
export type PatternId = 'plain' | 'saddle' | 'spots' | 'stripes' | 'mask' | 'dapple' | 'socks'
export type EarId = 'none' | 'round' | 'long' | 'droop' | 'tuft' | 'fin' | 'leaf'
export type HornId = 'none' | 'nubs' | 'curl' | 'prong' | 'antler' | 'single'
export type TailId = 'none' | 'stub' | 'whip' | 'brush' | 'paddle' | 'club' | 'curl'
export type BackId = 'none' | 'moss' | 'caps' | 'shell' | 'quills' | 'stones' | 'crystals' | 'blooms' | 'fins' | 'mane'
export type MouthId = 'beak' | 'muzzle' | 'wide' | 'button' | 'jowl' | 'tusks'
export type PupilId = 'round' | 'slot' | 'bar' | 'star' | 'heart'

export interface Palette {
    id: string
    /** Hex colors. `eye` is the iris. */
    base: string
    belly: string
    mark: string
    accent: string
    eye: string
}

/** Chosen by hand, so that no roll of the dice is ugly. Breeds vary the hue a little from here. */
export const PALETTES: readonly Palette[] = [
    { id: 'ember', base: '#c8452f', belly: '#f6c58a', mark: '#5a1f2b', accent: '#ffb02e', eye: '#ffd24a' },
    { id: 'honey', base: '#e8a93a', belly: '#fff0c4', mark: '#8a4b1f', accent: '#e4572e', eye: '#5b3a1e' },
    { id: 'marmalade', base: '#ec7a34', belly: '#ffe3b5', mark: '#a33a1f', accent: '#2f8f83', eye: '#2f8f83' },
    { id: 'jam', base: '#c23b63', belly: '#ffd3d0', mark: '#6b1d45', accent: '#ffd166', eye: '#7bd1b2' },
    { id: 'moss', base: '#6d8b43', belly: '#e6dfa8', mark: '#37512d', accent: '#e07a4b', eye: '#e8b83a' },
    { id: 'pickle', base: '#9fbd3f', belly: '#f7f3b8', mark: '#4c7a3a', accent: '#d6457c', eye: '#d6552f' },
    { id: 'tide', base: '#2f7f9e', belly: '#d9f0e3', mark: '#174a6b', accent: '#ff9b71', eye: '#ffdd77' },
    { id: 'frost', base: '#a9cfe0', belly: '#ffffff', mark: '#5a86b0', accent: '#f39bb4', eye: '#2d6fb0' },
    { id: 'cloud', base: '#d8dcea', belly: '#fffaf0', mark: '#9aa3c7', accent: '#f7b267', eye: '#6a5fb0' },
    { id: 'midnight', base: '#33345e', belly: '#8e8cc0', mark: '#1a1836', accent: '#ffd97a', eye: '#ffe08a' },
    { id: 'dusk', base: '#7d5aa6', belly: '#f3cfe0', mark: '#47306e', accent: '#ffb35c', eye: '#9be3c8' },
    { id: 'slate', base: '#7c8791', belly: '#dfe0d6', mark: '#48525e', accent: '#d9743f', eye: '#f2b13c' },
    { id: 'cocoa', base: '#7a4a32', belly: '#edcfa5', mark: '#43261d', accent: '#e9b44c', eye: '#8fbf6a' },
    { id: 'toadstool', base: '#efe1c8', belly: '#fffaf0', mark: '#c43d33', accent: '#c43d33', eye: '#4a7d6a' },
    { id: 'oat', base: '#e2c9a0', belly: '#fff7e6', mark: '#a47a50', accent: '#6fa3a8', eye: '#4b6b8a' },
    { id: 'copper', base: '#b56a3f', belly: '#f0c9a2', mark: '#3f7f73', accent: '#59b3a2', eye: '#59b3a2' },
    { id: 'carnival', base: '#2f9e8f', belly: '#ffe8a3', mark: '#d63f5c', accent: '#f7b32b', eye: '#d63f5c' },
    { id: 'coral', base: '#f2897a', belly: '#ffe9d6', mark: '#b8405e', accent: '#38a3a5', eye: '#22577a' },
    { id: 'storm', base: '#4b5f7d', belly: '#cfd9e3', mark: '#26304a', accent: '#ffe14d', eye: '#ffe14d' },
]

/** Each from -1 to 1. Bold against shy, warm against prickly, busy against lazy, stubborn against biddable. */
export interface Temperament {
    bold: number
    warm: number
    busy: number
    stubborn: number
}

export interface Shape {
    /** 0 pointed, 1 round. */
    round: number
    /** Scale of the grown animal, about 0.8 to 1.3. */
    size: number
    /** The rest are 0 to 1, small to large, and 0.5 is the plan's own proportion. */
    bulk: number
    length: number
    neck: number
    legs: number
    head: number
    snout: number
    belly: number
}

export interface Voice {
    /** Fundamental of the grown animal, Hz. Hatchlings are higher, elders a little lower. */
    pitchHz: number
    /** 0 pure, 1 gravel. */
    rasp: number
    /** 0 steady, 1 warbling. */
    wobble: number
    /** 0 closed and humming, 1 open and bright. */
    bright: number
    /** 0 long notes, 1 short chirps. */
    clip: number
    /** Its own three to five note motif, in semitones from the fundamental: how it greets you. */
    motif: number[]
}

export interface Gait {
    /** 0 to 1 each. */
    bounce: number
    sway: number
    stomp: number
    /** Steps, relative to the plan's own rate: 0.75 to 1.3. */
    tempo: number
}

export type FoodId = 'porridge' | 'roots' | 'berries' | 'fish' | 'greens' | 'cake'
export const FOODS: readonly FoodId[] = ['porridge', 'roots', 'berries', 'fish', 'greens', 'cake']

export interface Genome {
    /** The word as it was typed. */
    word: string
    seed: number
    name: string
    plan: PlanId
    shape: Shape
    coat: CoatId
    pattern: PatternId
    /** 0 to 1: how much of the body the pattern covers. */
    patternAmount: number
    ears: EarId
    horns: HornId
    tail: TailId
    back: BackId
    mouth: MouthId
    eyes: { count: 1 | 2 | 3 | 4; size: number; spacing: number; pupil: PupilId; lid: number }
    palette: Palette
    temperament: Temperament
    voice: Voice
    gait: Gait
    /** How fast each stat learns: about 0.7 to 1.4, and always the same sum. */
    aptitude: Record<StatId, number>
    loves: FoodId
    hates: FoodId
    /** Weeks it would live if nothing wore it down. */
    lifespan: number
    /** 0 for a hatched word, 1 or more for a braid. */
    generation: number
    parents: [string, string] | null
}

const PLAN_LEAN: Record<PlanId, Record<StatId, number>> = {
    trundle: { brawn: 1.2, spark: 0.85, nimble: 0.75, nerve: 0.95, hide: 1.25 },
    stilt: { brawn: 0.85, spark: 1.05, nimble: 1.2, nerve: 1.1, hide: 0.8 },
    dawdle: { brawn: 0.9, spark: 1.0, nimble: 1.0, nerve: 1.15, hide: 0.95 },
    gawp: { brawn: 1.15, spark: 1.1, nimble: 0.8, nerve: 0.9, hide: 1.05 },
    skulk: { brawn: 1.05, spark: 0.9, nimble: 1.25, nerve: 0.95, hide: 0.85 },
    drift: { brawn: 0.75, spark: 1.35, nimble: 1.1, nerve: 1.0, hide: 0.8 },
    lump: { brawn: 1.2, spark: 0.95, nimble: 0.8, nerve: 1.1, hide: 0.95 },
}

/** Which parts look right on which plan. The dice choose among these only. */
const PARTS: Record<PlanId, { ears: EarId[]; horns: HornId[]; tail: TailId[]; back: BackId[]; mouth: MouthId[] }> = {
    trundle: {
        ears: ['round', 'droop', 'tuft', 'leaf'],
        horns: ['none', 'nubs', 'curl', 'single', 'antler'],
        tail: ['stub', 'club', 'paddle', 'whip'],
        back: ['none', 'moss', 'shell', 'stones', 'mane', 'quills', 'caps', 'blooms', 'crystals'],
        mouth: ['muzzle', 'jowl', 'tusks', 'wide'],
    },
    stilt: {
        ears: ['none', 'tuft', 'long', 'fin', 'leaf'],
        horns: ['none', 'none', 'prong', 'nubs', 'single'],
        tail: ['brush', 'stub', 'whip', 'curl'],
        back: ['none', 'mane', 'fins', 'blooms', 'quills'],
        mouth: ['beak', 'button', 'muzzle'],
    },
    dawdle: {
        ears: ['none', 'tuft', 'fin', 'leaf', 'round'],
        horns: ['none', 'prong', 'nubs', 'curl'],
        tail: ['curl', 'paddle', 'club', 'brush'],
        back: ['fins', 'moss', 'caps', 'quills', 'crystals', 'blooms', 'none', 'mane'],
        mouth: ['button', 'wide', 'muzzle', 'beak'],
    },
    gawp: {
        ears: ['none', 'fin', 'round', 'leaf'],
        horns: ['none', 'nubs', 'prong', 'curl'],
        tail: ['none', 'stub', 'paddle'],
        back: ['none', 'stones', 'caps', 'moss', 'fins', 'crystals', 'blooms'],
        mouth: ['wide', 'jowl', 'tusks'],
    },
    skulk: {
        ears: ['long', 'tuft', 'fin', 'round', 'leaf'],
        horns: ['none', 'none', 'prong', 'curl', 'antler'],
        tail: ['brush', 'whip', 'curl', 'club'],
        back: ['none', 'mane', 'quills', 'fins', 'crystals', 'blooms'],
        mouth: ['muzzle', 'beak', 'button', 'tusks'],
    },
    drift: {
        ears: ['none', 'fin', 'long', 'tuft', 'droop'],
        horns: ['none', 'nubs', 'single', 'antler', 'prong'],
        tail: ['none'],
        back: ['none', 'caps', 'crystals', 'fins', 'blooms'],
        mouth: ['button', 'wide', 'beak'],
    },
    lump: {
        ears: ['round', 'droop', 'tuft', 'none', 'long'],
        horns: ['none', 'nubs', 'curl', 'single', 'antler'],
        tail: ['stub', 'none', 'club', 'whip'],
        back: ['none', 'moss', 'mane', 'caps', 'stones', 'quills', 'blooms'],
        mouth: ['jowl', 'tusks', 'muzzle', 'button', 'wide'],
    },
}

function isPlan(id: string | undefined): id is PlanId {
    return PLANS.some((plan) => plan === id)
}

const COATS: readonly CoatId[] = ['plush', 'shaggy', 'slick', 'plated', 'downy']
const BACKS: readonly BackId[] = PARTS.trundle.back.concat('fins')

/** The same word always hatches the same sayling, whatever its capitals or stray spaces. */
export function hatch(phrase: string): Genome {
    const word = phrase.trim().replaceAll(/\s+/gu, ' ').slice(0, 60) || 'nobody'
    const seed = hashText(word.toLowerCase())
    const root = new Rng(seed)
    const sound = soundOf(word)
    const meaning = meaningOf(word)

    const body = root.fork('body')
    const plan = isPlan(meaning.plan) && body.chance(0.8) ? meaning.plan : body.pick(PLANS)
    const near = (center: number, spread: number): number => clamp01(center + body.bell() * spread)
    const round = clamp01(1 - sound.sharp + (meaning.round ?? 0) + body.bell() * 0.15)
    const shape: Shape = {
        round,
        size: clamp(1 + (meaning.size ?? 0) * 0.5 + (0.5 - sound.high) * 0.12 + body.bell() * 0.12, 0.8, 1.3),
        bulk: near(0.35 + round * 0.35, 0.35),
        length: near(0.25 + sound.long * 0.5, 0.35),
        neck: near(0.3 + sound.long * 0.35, 0.4),
        legs: near(0.6 - round * 0.3, 0.4),
        head: near(0.5, 0.45),
        snout: near(0.65 - round * 0.35, 0.4),
        belly: near(0.25 + round * 0.4, 0.4),
    }

    const looks = root.fork('looks')
    const parts = PARTS[plan]
    const palette = PALETTES.find((p) => p.id === meaning.palette) ?? looks.pick(PALETTES)
    const coat =
        COATS.find((c) => c === meaning.coat) ??
        looks.weighted(COATS, (c) => ({ plush: 3, shaggy: 2 - round, slick: 1.4, plated: 1.6 - round, downy: 1.2 })[c])
    const back = BACKS.find((b) => b === meaning.back) ?? looks.pick(parts.back)
    const pointed = 1 - round
    const count = sound.doubles >= 2 ? looks.pick([3, 4] as const) : looks.chance(0.07) ? 1 : looks.chance(0.05) ? 3 : 2

    const mind = root.fork('mind')
    const temperament: Temperament = {
        bold: clamp(mind.bell() * 0.9 + (meaning.bold ?? 0) + (shape.size - 1), -1, 1),
        warm: clamp(mind.bell() * 0.9 + (meaning.warm ?? 0) + (round - 0.5) * 0.4, -1, 1),
        busy: clamp(mind.bell() * 0.9 + (meaning.busy ?? 0) + (sound.sharp - 0.5) * 0.5, -1, 1),
        stubborn: clamp(mind.bell(), -1, 1),
    }

    const throat = root.fork('voice')
    const small = clamp01((1.3 - shape.size) / 0.5)
    const voice: Voice = {
        pitchHz: Math.round(lerp(95, 420, clamp01(sound.high * 0.55 + small * 0.35 + throat.bell() * 0.2))),
        rasp: clamp01(sound.hiss * 0.5 + sound.sharp * 0.3 + throat.bell() * 0.3),
        wobble: clamp01(0.35 - temperament.bold * 0.2 + throat.bell() * 0.4),
        bright: clamp01(sound.high * 0.6 + 0.2 + throat.bell() * 0.3),
        clip: clamp01(sound.sharp * 0.7 + temperament.busy * 0.2 + throat.bell() * 0.2),
        motif: motifFrom(throat),
    }

    const life = root.fork('life')
    const loves = life.pick(FOODS.filter((f) => f !== 'porridge'))
    return {
        word,
        seed,
        name: nameFrom(word),
        plan,
        shape,
        coat,
        pattern: looks.pick(['plain', 'saddle', 'spots', 'stripes', 'mask', 'dapple', 'socks']),
        patternAmount: looks.range(0.35, 0.9),
        ears: looks.pick(parts.ears),
        horns: looks.weighted(parts.horns, (h) => (h === 'none' ? 1 : 0.5 + pointed)),
        tail: looks.pick(parts.tail),
        back,
        mouth: looks.pick(parts.mouth),
        eyes: {
            count,
            size: clamp01(0.45 + round * 0.3 + looks.bell() * 0.4),
            spacing: looks.next(),
            pupil: looks.weighted(['round', 'slot', 'bar', 'star', 'heart'], (p) =>
                p === 'round' ? 5 : p === 'slot' ? 1 + pointed * 2 : p === 'bar' ? 1.4 : 0.35,
            ),
            lid: clamp01(0.3 - temperament.busy * 0.3 + looks.bell() * 0.2),
        },
        palette: tint(palette, looks.range(-0.022, 0.022)),
        temperament,
        voice,
        gait: gaitFrom(temperament, shape, life),
        aptitude: aptitudeFrom(plan, life),
        loves,
        hates: life.pick(FOODS.filter((f) => f !== loves && f !== 'cake')),
        lifespan: Math.round(48 + life.bell() * 7 + shape.size * 4),
        generation: 0,
        parents: null,
    }
}

/** Two saylings braided into one new word. Each trait comes from one parent or lies between them, with a few new. */
export function braid(a: Genome, b: Genome, salt = 0): Genome {
    const word = braidWords(a.word, b.word)
    const fresh = hatch(word)
    const rng = new Rng(hashText(`${a.seed}+${b.seed}+${salt}`))
    const either = <T>(x: T, y: T, wild: T, p = 0.1): T => (rng.chance(p) ? wild : rng.chance(0.5) ? x : y)
    const mix = (x: number, y: number): number => lerp(x, y, rng.next()) + rng.bell() * 0.06
    const mixAll = <T extends object>(x: T, y: T, min: number, max: number): T => {
        const out = new Map<string, unknown>(Object.entries(x))
        for (const [key, value] of Object.entries(x)) {
            const other: unknown = Reflect.get(y, key)
            if (typeof value === 'number' && typeof other === 'number') {
                out.set(key, clamp(mix(value, other), min, Math.max(value, other) > 2 ? 1000 : max))
            }
        }
        return Object.fromEntries(out) as T
    }
    // The body plan comes from one parent; the coat and colors tend to come from the other, so both show.
    const [frame, dress] = rng.chance(0.5) ? [a, b] : [b, a]
    const fits = PARTS[frame.plan]
    const fit = <T>(allowed: T[], wanted: T, own: T): T => (allowed.includes(wanted) ? wanted : own)
    const aptitude = { ...frame.aptitude }
    for (const stat of STATS) {
        // Leans toward the better parent: this is why people braid.
        const hi = Math.max(a.aptitude[stat], b.aptitude[stat])
        const lo = Math.min(a.aptitude[stat], b.aptitude[stat])
        aptitude[stat] = clamp(lerp(lo, hi, rng.range(0.45, 1)) + 0.03, 0.6, 1.75)
    }
    const shape = mixAll(a.shape, b.shape, 0, 1)
    shape.size = clamp(mix(a.shape.size, b.shape.size), 0.8, 1.35)
    const temperament = mixAll(a.temperament, b.temperament, -1, 1)
    return {
        ...fresh,
        plan: frame.plan,
        shape,
        coat: either(dress.coat, frame.coat, fresh.coat),
        pattern: either(dress.pattern, frame.pattern, fresh.pattern, 0.2),
        patternAmount: clamp01(mix(a.patternAmount, b.patternAmount)),
        ears: fit(fits.ears, dress.ears, frame.ears),
        horns: fit(fits.horns, either(a.horns, b.horns, fresh.horns), frame.horns),
        tail: fit(fits.tail, either(a.tail, b.tail, fresh.tail), frame.tail),
        back: fit(fits.back, dress.back === 'none' ? frame.back : dress.back, frame.back),
        mouth: either(frame.mouth, fit(fits.mouth, dress.mouth, frame.mouth), frame.mouth),
        eyes: { ...either(a.eyes, b.eyes, fresh.eyes) },
        palette: {
            id: dress.palette.id,
            base: dress.palette.base,
            belly: rng.chance(0.5) ? a.palette.belly : b.palette.belly,
            mark: frame.palette.mark,
            accent: frame.palette.accent,
            eye: rng.chance(0.5) ? a.palette.eye : b.palette.eye,
        },
        temperament,
        voice: {
            ...mixAll(a.voice, b.voice, 0, 1),
            // It greets you with half of each parent's song.
            motif: a.voice.motif.slice(0, 2).concat(b.voice.motif.slice(-2)),
        },
        gait: mixAll(a.gait, b.gait, 0, 1.3),
        aptitude,
        loves: either(a.loves, b.loves, fresh.loves),
        hates: fresh.hates === fresh.loves ? 'porridge' : fresh.hates,
        lifespan: Math.round(clamp((a.lifespan + b.lifespan) / 2 + rng.range(-3, 5), 40, 66)),
        generation: Math.max(a.generation, b.generation) + 1,
        parents: [a.word, b.word],
    }
}

/** One or two words for a temperament, for people to read. */
export function temperamentName(t: Temperament): string {
    const names: [string, number][] = [
        ['Blustering', t.bold - t.warm],
        ['Gallant', t.bold + t.warm],
        ['Skittish', -t.bold + t.busy],
        ['Tender', -t.bold + t.warm],
        ['Prickly', -t.warm - t.bold * 0.2 + t.stubborn * 0.4],
        ['Dreamy', -t.busy + t.warm * 0.6],
        ['Stately', -t.busy + t.bold * 0.7],
        ['Madcap', t.busy + t.bold * 0.6],
        ['Eager', t.busy - t.stubborn * 0.8],
        ['Mulish', t.stubborn * 1.5 - t.busy * 0.3],
        ['Easygoing', 0.75 - Math.abs(t.bold) - Math.abs(t.busy) * 0.5],
    ]
    return names.reduce((best, next) => (next[1] > best[1] ? next : best))[0]
}

export const PLAN_NAMES: Record<PlanId, string> = {
    trundle: 'Trundle',
    stilt: 'Stilt',
    dawdle: 'Dawdle',
    gawp: 'Gawp',
    skulk: 'Skulk',
    drift: 'Drift',
    lump: 'Lump',
}

function aptitudeFrom(plan: PlanId, rng: Rng): Record<StatId, number> {
    const out = { ...PLAN_LEAN[plan] }
    let total = 0
    for (const stat of STATS) {
        out[stat] += rng.bell() * 0.22
        total += out[stat]
    }
    for (const stat of STATS) {
        out[stat] = Math.round((out[stat] * 500) / total) / 100
    }
    return out
}

function gaitFrom(t: Temperament, shape: Shape, rng: Rng): Gait {
    return {
        bounce: clamp01(0.45 + t.busy * 0.3 + t.warm * 0.15 + rng.bell() * 0.2),
        sway: clamp01(0.35 + shape.round * 0.35 - t.busy * 0.2 + rng.bell() * 0.2),
        stomp: clamp01(0.3 + t.bold * 0.35 + (shape.size - 1) + rng.bell() * 0.15),
        tempo: clamp(1 + t.busy * 0.18 - (shape.size - 1) * 0.4 + rng.bell() * 0.06, 0.75, 1.3),
    }
}

function motifFrom(rng: Rng): number[] {
    // A pentatonic scale: any order of these is a tune.
    const scale = [0, 2, 4, 7, 9, 12, 14]
    let at = rng.int(0, 3)
    const motif = [scale[at]]
    const count = rng.int(3, 5)
    while (motif.length < count) {
        at = clamp(at + rng.pick([-2, -1, 1, 1, 2, 3]), 0, scale.length - 1)
        motif.push(scale[at])
    }
    return motif
}

/** Turns every color's hue by a fraction of the wheel. */
function tint(palette: Palette, turn: number): Palette {
    const shift = (hex: string): string => {
        const [h, s, l] = hexToHsl(hex)
        return hslToHex((h + turn + 1) % 1, s, l)
    }
    return { ...palette, base: shift(palette.base), belly: shift(palette.belly), mark: shift(palette.mark) }
}

function hexToHsl(hex: string): [number, number, number] {
    const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const l = (max + min) / 2
    const d = max - min
    if (d === 0) {
        return [0, 0, l]
    }
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
    return [h / 6, s, l]
}

function hslToHex(h: number, s: number, l: number): string {
    const a = s * Math.min(l, 1 - l)
    const channel = (n: number): string => {
        const k = (n + h * 12) % 12
        return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
            .toString(16)
            .padStart(2, '0')
    }
    return `#${channel(0)}${channel(8)}${channel(4)}`
}
