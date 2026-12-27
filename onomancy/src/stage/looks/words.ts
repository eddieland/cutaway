import { clamp01, hashText } from '../core/rng.ts'
import type { Looks, LooksInput } from './looks.ts'
import { BACKS, COATS, PLANS, completeLooks } from './looks.ts'

/**
 * How a word sounds decides how its animal is built. Soft sounds (moon, blubber) make round, slow, low-voiced animals;
 * sharp ones (tik, zest) make pointed, quick, high-voiced ones. It is the oldest trick in naming, and it means that
 * people guess right about a creature before it has hatched.
 */
export interface Sound {
    /** 0 all soft, 1 all sharp. */
    sharp: number
    /** 0 low vowels (oo, o), 1 high vowels (ee, i). */
    high: number
    /** 0 a very short word, 1 a long one. */
    long: number
    /** Doubled letters, up to 3: each gives it a second pair of something. */
    doubles: number
    /** Hissing and buzzing sounds, 0 to 1. */
    hiss: number
}

const SHARP: Record<string, number> = { k: 1, t: 0.9, z: 1, x: 1, q: 0.9, c: 0.8, p: 0.65, i: 0.75, e: 0.5, v: 0.55 }
const SOFT: Record<string, number> = { m: 1, b: 0.9, l: 0.8, o: 0.95, u: 0.9, w: 0.8, n: 0.5, a: 0.4, h: 0.45, y: 0.2 }
const HIGH: Record<string, number> = { i: 1, e: 0.75, y: 0.8, a: 0.45, o: 0.15, u: 0 }

export function soundOf(word: string): Sound {
    const letters = plain(word).replaceAll(' ', '')
    if (letters.length === 0) {
        return { sharp: 0.5, high: 0.5, long: 0.4, doubles: 0, hiss: 0.2 }
    }
    let sharp = 0
    let soft = 0
    let high = 0
    let vowels = 0
    let doubles = 0
    let hiss = 0
    for (let i = 0; i < letters.length; i++) {
        const c = letters[i]
        sharp += SHARP[c] ?? 0
        soft += SOFT[c] ?? 0
        if (c in HIGH) {
            high += HIGH[c]
            vowels++
        }
        if ('szxfv'.includes(c) || (c === 'h' && 'st'.includes(letters[i - 1] ?? '-'))) {
            hiss++
        }
        if (c === letters[i - 1]) {
            doubles++
        }
    }
    const lean = sharp + soft === 0 ? 0.5 : sharp / (sharp + soft)
    return {
        sharp: clamp01((lean - 0.5) * 1.35 + 0.5),
        high: vowels === 0 ? 0.6 : high / vowels,
        long: clamp01((letters.length - 2) / 12),
        doubles: Math.min(3, doubles),
        hiss: clamp01((hiss / letters.length) * 3),
    }
}

/** Lower case, no accents, letters and single spaces only. Empty for a word in another script, which still hatches. */
export function plain(word: string): string {
    return word
        .normalize('NFD')
        .toLowerCase()
        .replaceAll(/[^a-z ]/gu, '')
        .replaceAll(/ +/gu, ' ')
        .trim()
}

/** What a word means, for the ones we know. Every field is a nudge, never a rule. */
export interface Meaning {
    palette?: string
    plan?: string
    coat?: string
    back?: string
    size?: number
    round?: number
    bold?: number
    warm?: number
    busy?: number
}

const GROUPS: [string, Meaning][] = [
    ['fire flame ember blaze coal lava burn hot torch match candle', { palette: 'ember', bold: 0.4, busy: 0.3 }],
    ['sun summer gold golden honey bee butter syrup mustard lemon noon', { palette: 'honey', warm: 0.4 }],
    ['marmalade orange apricot peach mango pumpkin carrot ginger fox amber', { palette: 'marmalade', warm: 0.3 }],
    ['rose love heart blush berry cherry jam raspberry pink kiss valentine', { palette: 'jam', warm: 0.5 }],
    ['moss fern forest wood leaf tree garden meadow grass clover ivy', { palette: 'moss', back: 'moss', busy: -0.2 }],
    ['pickle lime frog pea sprout cactus cabbage kale mint apple pear', { palette: 'pickle' }],
    ['sea ocean wave tide fish river lake pond water rain harbor whale', { palette: 'tide', coat: 'slick' }],
    ['ice snow winter frost cold glacier penguin blizzard', { palette: 'frost', coat: 'shaggy', warm: -0.2 }],
    [
        'cloud mist fog breeze wind sky feather sigh ghost whisper dream',
        { palette: 'cloud', plan: 'drift', size: -0.1 },
    ],
    [
        'night midnight moon star raven shadow dark owl bat eclipse space',
        { palette: 'midnight', busy: -0.2, bold: 0.1 },
    ],
    ['plum grape violet lavender dusk twilight magic wizard witch spell', { palette: 'dusk' }],
    [
        'stone rock pebble boulder mountain hill gravel brick iron anvil',
        { palette: 'slate', back: 'stones', size: 0.2 },
    ],
    ['mud dirt potato root truffle chocolate cocoa coffee bread toast biscuit', { palette: 'cocoa', round: 0.3 }],
    ['mushroom toadstool fungus spore', { palette: 'toadstool', back: 'caps' }],
    ['paper ghost bone ivory milk cream egg vanilla oat porridge wool', { palette: 'oat', warm: 0.2 }],
    ['robot copper brass penny kettle clock engine machine rust', { palette: 'copper', coat: 'plated' }],
    ['disco party glitter carnival parrot confetti rainbow jazz funk', { palette: 'carnival', busy: 0.5, bold: 0.3 }],
    ['coral shrimp crab lobster flamingo sunset salmon', { palette: 'coral' }],
    ['thunder storm lightning boom drum roar quake giant titan', { bold: 0.6, size: 0.3, palette: 'storm' }],
    ['shy quiet hush timid little tiny wee small mouse dot crumb', { bold: -0.6, size: -0.3 }],
    ['big huge bear ox bull elephant hippo tank barrel', { size: 0.4, plan: 'trundle', bold: 0.2 }],
    ['grump grumpy monday grumble bother cranky vinegar thistle', { warm: -0.6, plan: 'lump' }],
    ['sleepy sleep nap pillow blanket sunday slow snail sloth yawn', { busy: -0.7, round: 0.4, plan: 'trundle' }],
    ['zip zoom fast race rocket quick dash rabbit hare squirrel', { busy: 0.7, plan: 'skulk' }],
    ['noodle spaghetti worm snake eel ribbon scarf train sausage', { plan: 'dawdle', round: 0.2 }],
    ['heron stilt crane giraffe lanky ladder flamingo ostrich tall', { plan: 'stilt' }],
    ['toad frog mouth gulp hungry pudding dumpling burger', { plan: 'gawp', round: 0.4 }],
    ['wolf cat fox lynx tiger panther sneak thief ninja', { plan: 'skulk', bold: 0.2 }],
    ['bubble balloon jelly jellyfish lantern kite', { plan: 'drift', round: 0.3 }],
    ['grandpa grandma uncle aunt professor bishop butler troll', { plan: 'lump' }],
    ['happy joy smile laugh giggle hug friend puppy', { warm: 0.7, busy: 0.2 }],
    ['shell turtle snail armor knight castle', { back: 'shell', coat: 'plated', busy: -0.2 }],
    ['spike thorn hedgehog needle prickle bramble urchin', { back: 'quills', round: -0.2 }],
    ['crystal glass diamond jewel gem ruby sapphire', { back: 'crystals', palette: 'frost' }],
    ['flower daisy tulip blossom petal spring bloom', { back: 'blooms', warm: 0.3 }],
]

const MEANINGS = new Map<string, Meaning>()
for (const [words, meaning] of GROUPS) {
    for (const word of words.split(' ')) {
        MEANINGS.set(word, { ...MEANINGS.get(word), ...meaning })
    }
}

/** Pictures that people type. Each one stands for words that the list above knows. */
const PICTURES: [string, string][] = [
    ['🦑🐙', 'jellyfish dusk'],
    ['🍄', 'mushroom'],
    ['🔥🌶', 'fire'],
    ['☀🌞🍯🐝', 'sun'],
    ['❤💖💕🌹🍓🍒', 'love'],
    ['🌲🌳🌿🍀', 'forest'],
    ['🐸🥒🌵', 'frog pickle'],
    ['🌊🐟🐠🐳🐋', 'sea'],
    ['❄⛄🧊🐧', 'snow'],
    ['☁👻💨', 'ghost'],
    ['🌙⭐🌟🦉🦇', 'moon'],
    ['🔮🍇🧙', 'magic'],
    ['🪨⛰', 'stone'],
    ['🥔🍫☕🍞💩', 'potato'],
    ['🤖⚙', 'robot'],
    ['🎉🌈🪩🦜', 'party'],
    ['🦀🦐🦞🦩', 'coral'],
    ['⚡⛈🥁', 'thunder'],
    ['🐻🐘🦛', 'bear'],
    ['😴💤🐌🦥', 'sleepy snail'],
    ['🚀🐇🐰🐿', 'rocket'],
    ['🍝🍜🐍🪱', 'noodle'],
    ['🦒🪜', 'giraffe'],
    ['🍔🥟🐊', 'burger'],
    ['🐱🐈🦊🐺🐯', 'fox cat'],
    ['🎈🪁🪼', 'balloon'],
    ['🐢🛡', 'turtle'],
    ['🦔', 'hedgehog'],
    ['💎', 'diamond'],
    ['🌸🌼🌷🌻', 'flower'],
]

/** The meaning of a phrase: of its words, and of the words hiding inside them (`moonbeam` has a moon in it). */
export function meaningOf(word: string): Meaning {
    const found: Meaning = {}
    const seen = PICTURES.flatMap(([pictures, words]) =>
        [...pictures].some((one) => word.includes(one)) ? words.split(' ') : [],
    )
    for (const part of [...plain(word).split(' '), ...seen]) {
        const exact = MEANINGS.get(part) ?? MEANINGS.get(part.replace(/(s|y|ing)$/u, ''))
        if (exact) {
            Object.assign(found, exact)
            continue
        }
        for (const [key, meaning] of MEANINGS) {
            if (key.length >= 4 && part.includes(key)) {
                Object.assign(found, meaning)
            }
        }
    }
    return found
}

/** An animal for a word, for the development pages: soft sounds make round ones, sharp sounds pointed ones. */
export function looksFromWord(word: string): Looks {
    const sound = soundOf(word)
    const meaning = meaningOf(word)
    const seed = hashText(word.trim().toLowerCase())
    const input: LooksInput = {
        seed,
        shape: { round: clamp01(1 - sound.sharp + (meaning.round ?? 0)), length: clamp01(0.25 + sound.long * 0.5) },
        temperament: {},
    }
    const plan = PLANS.find((p) => p === meaning.plan)
    const back = BACKS.find((b) => b === meaning.back)
    const coat = COATS.find((c) => c === meaning.coat)
    if (plan) {
        input.plan = plan
    }
    if (back) {
        input.back = back
    }
    if (coat) {
        input.coat = coat
    }
    if (meaning.palette) {
        input.palette = meaning.palette
    }
    if (meaning.size !== undefined) {
        input.shape = { ...input.shape, size: 1 + meaning.size * 0.6 }
    }
    const lean = { ...input.temperament }
    for (const axis of ['bold', 'warm', 'busy'] as const) {
        const nudge = meaning[axis]
        if (nudge !== undefined) {
            lean[axis] = Math.max(-1, Math.min(1, nudge * 1.4))
        }
    }
    input.temperament = lean
    if (sound.doubles >= 2) {
        input.eyes = { count: sound.doubles > 2 ? 4 : 3 }
    }
    return completeLooks(input)
}
