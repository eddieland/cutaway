import { Rng, clamp, clamp01, lerp } from '../core/rng.ts'

/** What an animal looks, moves and sounds like, as plain data. No rules, and no renderer types. */

/**
 * The ways to be put together. `creature/plans/` has one file for each.
 * trundle: a hill on four legs, with something on it. stilt: long legs, long neck, a fan of matches. dawdle: long, low, six short legs.
 * gawp: all mouth, squatting on big forearms. skulk: slim, under a tail as large as the rest. drift: no legs, floats,
 * trailing skirts. lump: upright on short legs, a belly and long arms. tumble: a ball in burrs, with a face on it.
 * inch: a long sock without legs. flutter: small and round, with four wings of cloth. lodge: a slug with a cottage on
 * its back. sprout: a bulb on two roots, under tall leaves.
 * loom: high shoulders, and arms to the ground. spindle: a ball of wool on six thin legs. simmer: a pot on three feet,
 * with a trunk for a spout. toll: it floats, under a bell that is too large for it.
 * And one more for people. folk: upright, clothed, with a nose and hair. See `Dress`.
 */
export type PlanId =
    | 'trundle'
    | 'stilt'
    | 'dawdle'
    | 'gawp'
    | 'skulk'
    | 'drift'
    | 'lump'
    | 'folk'
    | 'tumble'
    | 'inch'
    | 'flutter'
    | 'lodge'
    | 'sprout'
    | 'loom'
    | 'spindle'
    | 'simmer'
    | 'toll'
/** The dice choose among these. `folk` is a person, and a person is only ever made on purpose. */
export const PLANS: readonly PlanId[] = [
    'trundle',
    'stilt',
    'dawdle',
    'gawp',
    'skulk',
    'drift',
    'lump',
    'tumble',
    'inch',
    'flutter',
    'lodge',
    'sprout',
    'loom',
    'spindle',
    'simmer',
    'toll',
]

export type CoatId = 'plush' | 'shaggy' | 'slick' | 'plated' | 'downy' | 'felt'
export type PatternId = 'plain' | 'saddle' | 'spots' | 'stripes' | 'mask' | 'dapple' | 'socks'
export type EarId = 'none' | 'round' | 'long' | 'droop' | 'tuft' | 'fin' | 'leaf'
export type HornId = 'none' | 'nubs' | 'curl' | 'prong' | 'antler' | 'single'
export type TailId = 'none' | 'stub' | 'whip' | 'brush' | 'paddle' | 'club' | 'curl'
export type BackId = 'none' | 'moss' | 'caps' | 'shell' | 'quills' | 'stones' | 'crystals' | 'blooms' | 'fins' | 'mane'
export type MouthId = 'beak' | 'muzzle' | 'wide' | 'button' | 'jowl' | 'tusks' | 'lips'
/**
 * A small thing on its head that has no reason to be there. `KEEPSAKES` says which breed of parent each one comes from.
 */
export type OddId =
    | 'none'
    | 'flower'
    | 'matches'
    | 'key'
    | 'burr'
    | 'cap'
    | 'combs'
    | 'chimney'
    | 'sprig'
    | 'sock'
    | 'needle'
    | 'lid'
    | 'bell'
/** What very few of them have. `starry`: its coat is a piece of the night, and the stars in it shine. */
export type RareId = 'none' | 'starry'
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

/** Chosen by hand, so that no roll of the dice is ugly. Each creature has a shade of its own, not far from one of these. */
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
    { id: 'midnight', base: '#474a86', belly: '#b3b0e2', mark: '#23214a', accent: '#ffd97a', eye: '#ffe08a' },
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

/** What a person wears. Hex colors. The skin is the palette's `belly`. */
export interface Dress {
    hairColor: string
    grey: string
    hatColor: string
    scarf: string
    shirt: string
    /** The waistcoat over it. */
    over: string
    legs: string
    boots: string
    /** Brass, and the pages of the book on the belt. */
    trim: string
    /** 0 to 1: how far up the sleeves are rolled. */
    rolled: number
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

/** Kinds of throat, as animals have them. `voice.ts` says how each one sounds. */
export type ThroatId = 'clear' | 'flute' | 'reed' | 'purr' | 'bleat' | 'croak' | 'kettle'

export interface Voice {
    /** The throat that its plan has. Without this the numbers below choose one. */
    throat?: ThroatId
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

/**
 * Everything the client needs to know to draw, move and voice one animal. Plain JSON: whoever owns the rules fills it
 * in however it likes, or fills in only what it cares about and lets `completeLooks` choose the rest from the seed.
 */
export interface Looks {
    /** Decides everything too small to have a field: which ear is notched, where the spots fall. */
    seed: number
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
    odd: OddId
    rare: RareId
    temperament: Temperament
    voice: Voice
    gait: Gait
    /** Only a person has one. */
    dress?: Dress
}

/** Which parts look right on which plan. The dice choose among these only. */
interface Parts {
    ears: EarId[]
    horns: HornId[]
    tail: TailId[]
    back: BackId[]
    mouth: MouthId[]
    /** Where not every coat or pattern suits it. */
    coat?: CoatId[]
    pattern?: PatternId[]
    /** Its throat, and the pitch of a grown one, in Hz: low to high. */
    voice?: { throat: ThroatId; pitchHz: [number, number] }
}

const PARTS: Record<PlanId, Parts> = {
    trundle: {
        ears: ['round', 'droop', 'tuft', 'leaf'],
        horns: ['none', 'none', 'nubs', 'curl'],
        tail: ['stub', 'stub', 'whip', 'none'],
        back: ['moss', 'blooms'],
        mouth: ['muzzle', 'jowl', 'tusks', 'wide'],
    },
    stilt: {
        ears: ['none', 'tuft', 'long', 'fin', 'leaf'],
        horns: ['none', 'none', 'prong', 'nubs', 'single'],
        tail: ['none'],
        back: ['none', 'none', 'mane'],
        mouth: ['beak', 'beak', 'beak', 'button'],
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
        ears: ['tuft', 'long', 'leaf'],
        horns: ['none', 'none', 'none', 'prong', 'nubs'],
        tail: ['none'],
        back: ['none', 'none', 'mane'],
        mouth: ['muzzle'],
        // Every one of them has the mask, and the gloves.
        pattern: ['mask'],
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
    tumble: {
        ears: ['none', 'round', 'leaf', 'tuft', 'droop'],
        horns: ['none', 'none', 'none', 'nubs', 'single'],
        tail: ['none', 'none', 'stub', 'curl'],
        back: ['none'],
        mouth: ['button', 'wide', 'muzzle', 'beak'],
        voice: { throat: 'bleat', pitchHz: [230, 380] },
    },
    inch: {
        ears: ['none', 'none', 'round', 'tuft', 'leaf'],
        horns: ['none', 'none', 'none', 'nubs'],
        tail: ['none'],
        back: ['none'],
        mouth: ['button', 'wide', 'muzzle'],
        coat: ['felt'],
        pattern: ['stripes', 'stripes', 'stripes', 'spots', 'dapple', 'plain'],
        voice: { throat: 'flute', pitchHz: [125, 215] },
    },
    flutter: {
        ears: ['none'],
        horns: ['none', 'none', 'nubs'],
        tail: ['none'],
        back: ['none'],
        mouth: ['button', 'wide', 'muzzle'],
        coat: ['downy', 'plush', 'shaggy'],
        voice: { throat: 'purr', pitchHz: [380, 520] },
    },
    lodge: {
        ears: ['none'],
        horns: ['none'],
        tail: ['none'],
        back: ['none'],
        mouth: ['wide', 'button', 'jowl', 'muzzle'],
        coat: ['slick', 'plush'],
        voice: { throat: 'croak', pitchHz: [150, 240] },
    },
    sprout: {
        ears: ['none'],
        horns: ['none'],
        tail: ['none'],
        back: ['none'],
        mouth: ['button', 'wide', 'jowl'],
        coat: ['slick'],
        voice: { throat: 'reed', pitchHz: [260, 360] },
    },
    loom: {
        ears: ['round', 'droop', 'tuft', 'long'],
        horns: ['none'],
        tail: ['none', 'stub'],
        back: ['none'],
        mouth: ['wide', 'tusks', 'jowl', 'muzzle'],
        coat: ['shaggy', 'plush', 'shaggy', 'downy'],
        voice: { throat: 'croak', pitchHz: [72, 112] },
    },
    spindle: {
        ears: ['none'],
        horns: ['none'],
        tail: ['none'],
        back: ['none'],
        mouth: ['button', 'button', 'muzzle'],
        coat: ['felt'],
        pattern: ['plain', 'dapple', 'stripes'],
        voice: { throat: 'clear', pitchHz: [420, 560] },
    },
    simmer: {
        ears: ['round', 'droop', 'leaf', 'fin'],
        horns: ['none'],
        tail: ['none'],
        back: ['none'],
        mouth: ['button', 'wide'],
        coat: ['slick'],
        pattern: ['plain', 'spots', 'stripes', 'dapple'],
        voice: { throat: 'kettle', pitchHz: [200, 330] },
    },
    toll: {
        ears: ['none', 'droop', 'long', 'none'],
        horns: ['none'],
        tail: ['none'],
        back: ['none'],
        mouth: ['button', 'button', 'wide', 'muzzle'],
        coat: ['downy', 'felt', 'slick'],
        pattern: ['plain', 'dapple', 'mask', 'spots'],
        voice: { throat: 'flute', pitchHz: [420, 600] },
    },
    folk: { ears: ['none'], horns: ['none'], tail: ['none'], back: ['none'], mouth: ['lips'] },
}

/** Felt is for the plans that are made of cloth. */
export const COATS: readonly CoatId[] = ['plush', 'shaggy', 'slick', 'plated', 'downy']
/** The coats that suit a plan. */
export const coatsOf = (plan: PlanId): readonly CoatId[] => PARTS[plan].coat ?? COATS
/** Whether these ears or horns, this tail, or this growth on the back is one that a plan can have. */
export const suitsPlan = (plan: PlanId, what: 'ears' | 'horns' | 'tail' | 'back', id: string): boolean =>
    PARTS[plan][what].some((own) => own === id)
/** The patterns that suit a plan. */
export const patternsOf = (plan: PlanId): readonly PatternId[] => PARTS[plan].pattern ?? PATTERNS
const PATTERNS: readonly PatternId[] = ['plain', 'saddle', 'spots', 'stripes', 'mask', 'dapple', 'socks']
const ODDS: readonly OddId[] = [
    'flower',
    'matches',
    'key',
    'burr',
    'cap',
    'combs',
    'chimney',
    'sprig',
    'sock',
    'needle',
    'lid',
    'bell',
]
/** What a child has on its head from a parent of this plan. */
export const KEEPSAKES: Record<PlanId, OddId> = {
    trundle: 'flower',
    stilt: 'matches',
    skulk: 'key',
    tumble: 'burr',
    inch: 'cap',
    flutter: 'combs',
    lodge: 'chimney',
    sprout: 'sprig',
    loom: 'sock',
    spindle: 'needle',
    simmer: 'lid',
    toll: 'bell',
    dawdle: 'flower',
    gawp: 'lid',
    lump: 'cap',
    drift: 'bell',
    folk: 'none',
}
/** One in this many words gives something odd, and one in this many something rare. */
const ODD_IN = 6
const RARE_IN = 300
/** What a starry one is made of, whatever its breed is. */
export const NIGHT: Palette = {
    id: 'night',
    base: '#20245c',
    belly: '#544aa0',
    mark: '#11143a',
    accent: '#ffe39a',
    eye: '#ffe9b0',
}
export const BACKS: readonly BackId[] = [
    'none',
    'moss',
    'caps',
    'shell',
    'quills',
    'stones',
    'crystals',
    'blooms',
    'fins',
    'mane',
]

/** Some of the looks, as another program would say them. A palette may be one of ours by id, or five colors. */
export type LooksInput = { seed: number; palette?: string | Palette } & {
    [K in 'shape' | 'eyes' | 'temperament' | 'voice' | 'gait']?: Partial<Looks[K]>
} & Partial<
        Pick<
            Looks,
            | 'plan'
            | 'coat'
            | 'pattern'
            | 'patternAmount'
            | 'ears'
            | 'horns'
            | 'tail'
            | 'back'
            | 'mouth'
            | 'odd'
            | 'rare'
            | 'dress'
        >
    >

/** Fills in what was not said, from the seed. The same input always gives the same animal. */
export function completeLooks(input: LooksInput): Looks {
    const root = new Rng(input.seed)
    const body = root.fork('body')
    const plan = input.plan ?? body.pick(PLANS)
    if ((plan === 'folk') !== (input.dress !== undefined)) {
        throw new Error('a person wears something, and nobody else does')
    }
    const near = (center: number, spread: number): number => clamp01(center + body.bell() * spread)
    const round = input.shape?.round ?? near(0.5, 0.45)
    const shape: Shape = {
        round,
        size: clamp(1 + body.bell() * 0.18, 0.8, 1.3),
        bulk: near(0.35 + round * 0.35, 0.35),
        length: near(0.5, 0.4),
        neck: near(0.45, 0.4),
        legs: near(0.6 - round * 0.3, 0.4),
        head: near(0.5, 0.45),
        snout: near(0.65 - round * 0.35, 0.4),
        belly: near(0.25 + round * 0.4, 0.4),
        ...input.shape,
    }

    const mind = root.fork('mind')
    const temperament: Temperament = {
        bold: clamp(mind.bell() * 0.9 + (shape.size - 1), -1, 1),
        warm: clamp(mind.bell() * 0.9 + (round - 0.5) * 0.4, -1, 1),
        busy: clamp(mind.bell() * 0.9, -1, 1),
        stubborn: clamp(mind.bell(), -1, 1),
        ...input.temperament,
    }

    const dice = root.fork('looks')
    const parts = PARTS[plan]
    const pointed = 1 - round
    const wanted = input.palette
    const palette = typeof wanted === 'object' ? wanted : (PALETTES.find((p) => p.id === wanted) ?? dice.pick(PALETTES))
    const throat = root.fork('voice')
    const small = clamp01((1.3 - shape.size) / 0.5)
    const [lowHz, highHz] = parts.voice?.pitchHz ?? [95, 420]
    // These have dice of their own, so that they change nothing else about it.
    const luck = new Rng(input.seed).fork('luck')
    const rare = input.rare ?? (luck.chance(1 / RARE_IN) ? 'starry' : 'none')
    const some = luck.chance(1 / ODD_IN) ? luck.pick(ODDS) : 'none'
    // Nobody has the keepsake of its own breed: a bell on a bell is no surprise.
    const odd = input.odd ?? (plan === 'folk' || some === KEEPSAKES[plan] ? 'none' : some)
    return {
        seed: input.seed,
        plan,
        shape,
        coat:
            input.coat ??
            dice.weighted(
                coatsOf(plan),
                (c) => ({ plush: 3, shaggy: 2 - round, slick: 1.4, plated: 1.6 - round, downy: 1.2, felt: 1 })[c],
            ),
        pattern: input.pattern ?? dice.pick(parts.pattern ?? PATTERNS),
        patternAmount: input.patternAmount ?? dice.range(0.35, 0.9),
        ears: input.ears ?? dice.pick(parts.ears),
        horns: input.horns ?? dice.weighted(parts.horns, (h) => (h === 'none' ? 1 : 0.5 + pointed)),
        tail: input.tail ?? dice.pick(parts.tail),
        back: input.back ?? dice.pick(parts.back),
        mouth: input.mouth ?? dice.pick(parts.mouth),
        eyes: {
            count: dice.chance(0.07) ? 1 : dice.chance(0.05) ? 3 : 2,
            size: clamp01(0.45 + round * 0.3 + dice.bell() * 0.4),
            spacing: dice.next(),
            pupil: dice.weighted(['round', 'slot', 'bar', 'star', 'heart'], (p) =>
                p === 'round' ? 5 : p === 'slot' ? 1 + pointed * 2 : p === 'bar' ? 1.4 : 0.35,
            ),
            lid: clamp01(0.3 - temperament.busy * 0.3 + dice.bell() * 0.2),
            ...input.eyes,
        },
        palette:
            rare === 'starry'
                ? NIGHT
                : typeof wanted === 'object'
                  ? palette
                  : tint(palette, dice.range(-1, 1), luck.range(-0.2, 0.2)),
        odd,
        rare,
        temperament,
        voice: {
            ...(parts.voice ? { throat: parts.voice.throat } : {}),
            pitchHz: Math.round(lerp(lowHz, highHz, clamp01(0.1 + small * 0.55 + throat.bell() * 0.35))),
            rasp: clamp01(0.15 + pointed * 0.35 + throat.bell() * 0.3),
            wobble: clamp01(0.35 - temperament.bold * 0.2 + throat.bell() * 0.4),
            bright: clamp01(0.5 + throat.bell() * 0.4),
            clip: clamp01(pointed * 0.6 + temperament.busy * 0.2 + throat.bell() * 0.2),
            motif: motifFrom(throat),
            ...input.voice,
        },
        gait: { ...gaitFrom(temperament, shape, root.fork('gait')), ...input.gait },
        ...(input.dress ? { dress: input.dress } : {}),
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
    folk: 'Folk',
    tumble: 'Tumble',
    inch: 'Inch',
    flutter: 'Flutter',
    lodge: 'Lodge',
    sprout: 'Sprout',
    loom: 'Loom',
    spindle: 'Spindle',
    simmer: 'Simmer',
    toll: 'Toll',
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

/**
 * A shade of its own: two of one palette are not the same purple. `way` is from -1 to 1, and so is `light`, which is
 * how much lighter it gets. All its colors go together, so they still suit each other.
 */
function tint(palette: Palette, way: number, light: number): Palette {
    const [hue] = hexToHsl(palette.base)
    // Between red and yellow a small turn is already another color.
    const turn = way * (hue < 0.16 || hue > 0.94 ? 0.02 : 0.045)
    const shift = (hex: string): string => {
        const [h, s, l] = hexToHsl(hex)
        // Near white and near black there is less room.
        return hslToHex((h + turn + 1) % 1, clamp01(s * (1 - light)), l + light * Math.min(l, 1 - l))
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
