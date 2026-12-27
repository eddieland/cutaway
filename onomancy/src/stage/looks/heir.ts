/**
 * A child of two creatures. One is its parent. The other is the one that its own word gives. It has the body of the
 * second, and a person who knows both can name both: one gives the coat and the other the marks on it, and on its head
 * it has a small thing that its parent's kind is known by.
 */
import { clamp01, lerp, Rng } from '../core/rng.ts'
import type { Looks, Palette } from './looks.ts'
import { KEEPSAKES, NIGHT, patternsOf, suitsPlan } from './looks.ts'

/** One in this many children of a rare parent is rare too. */
const RARE_IN = 4
/** Two colors closer than this look like one, from 0 to 1. */
const APART = 0.3

const channels = (hex: string): number[] => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)

const apart = (a: string, b: string): number => {
    const other = channels(b)
    return Math.hypot(...channels(a).map((c, i) => c - other[i]))
}

/** The coat of one, and on it the marks of the other. */
function paletteOf(coat: Palette, marks: Palette): Palette {
    const clear = [marks.base, marks.accent, marks.mark].find((hex) => apart(hex, coat.base) > APART)
    return {
        id: `${coat.id}-${marks.id}`,
        base: coat.base,
        belly: coat.belly,
        mark: clear ?? coat.mark,
        accent: marks.accent,
        eye: marks.eye,
    }
}

export function childOf(own: Looks, parent: Looks): Looks {
    const { plan } = own
    const dice = new Rng((own.seed ^ parent.seed) >>> 0).fork('heir')
    const [coat, marks] = dice.chance(0.6) ? [parent, own] : [own, parent]
    // The marks have to show, or only one of the two does.
    const pattern = [marks.pattern, coat.pattern, ...patternsOf(plan)].find(
        (id) => id !== 'plain' && patternsOf(plan).includes(id),
    )
    const mid = (what: 'size' | 'bulk'): number => (own.shape[what] + parent.shape[what]) / 2
    /** From its parent, where it has one and the body of the child can have it. */
    const from = <K extends 'ears' | 'horns' | 'tail' | 'back'>(what: K): Looks[K] =>
        parent[what] !== 'none' && suitsPlan(plan, what, parent[what]) ? parent[what] : own[what]
    const keepsake = parent.plan === plan ? parent.odd : KEEPSAKES[parent.plan]
    const rare = own.rare === 'none' && dice.chance(1 / RARE_IN) ? parent.rare : own.rare
    return {
        ...own,
        shape: { ...own.shape, size: mid('size'), bulk: mid('bulk') },
        pattern: pattern ?? own.pattern,
        patternAmount: clamp01(lerp(0.5, 0.85, dice.next())),
        ears: from('ears'),
        horns: from('horns'),
        back: from('back'),
        tail: from('tail'),
        odd: keepsake === 'none' ? own.odd : keepsake,
        rare,
        eyes: { ...own.eyes, count: parent.eyes.count, pupil: parent.eyes.pupil },
        palette: rare === 'none' ? paletteOf(coat.palette, marks.palette) : NIGHT,
        // It has its own throat, and says hello with the notes of its parent.
        voice: { ...own.voice, motif: [...parent.voice.motif] },
    }
}
