/**
 * Content drives the client, mechanically.
 *
 * Every file under `src/portal` and `src/ranch` is read with its
 * comments stripped, and no string literal in any of them may equal a content
 * id, a stat id, a rank id, a technique class, or an intensity. Those arrive
 * from content and from the schema; a literal is a second place the game's
 * vocabulary is written down, and the first one to go stale.
 *
 * The client half also bans an action literal: every move on a screen is one
 * the portal enumerated, so a client has no reason to build an action and no
 * permission to (ADR 0014).
 *
 * The ban is on literals in code, not on prose. Comments are stripped before
 * matching, and a message that has to say a stat's name reads it from
 * `STAT_IDS` -- which is what content-driven means anyway.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { INTENSITIES, RANK_IDS, STAT_IDS, TECHNIQUE_CLASSES, TEMPER_IDS } from '@content/schema/index'

import { content } from './helpers.ts'

const PORTAL = join('src', 'portal')
const RANCH = join('src', 'ranch')

/** Every `.ts`/`.tsx` file under `dir`, recursively. Absent directories are empty. */
function sources(dir: string): readonly string[] {
    let entries: readonly string[]
    try {
        entries = readdirSync(dir)
    } catch {
        return []
    }
    return entries.flatMap((entry) => {
        const path = join(dir, entry)
        if (statSync(path).isDirectory()) {
            return sources(path)
        }
        return /\.tsx?$/u.test(entry) ? [path] : []
    })
}

/** A module's code, with block and line comments removed. */
function declarations(path: string): string {
    return readFileSync(path, 'utf8')
        .replaceAll(/\/\*[\s\S]*?\*\//gu, '')
        .replaceAll(/\/\/.*$/gmu, '')
}

/**
 * Every single- or double-quoted literal in a module, unquoted.
 *
 * Template literals are deliberately not matched: a template is
 * interpolation, and a bare backtick string carrying a content id would be
 * caught by the same expression if it had quotes. The ban is a tripwire on
 * the ordinary way to write one down, not a parser.
 */
function literals(path: string): readonly string[] {
    const matched = declarations(path).match(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/gu) ?? []
    return matched.map((quoted) => quoted.slice(1, -1))
}

/** Everything content and the schema name. The whole banned vocabulary. */
const VOCABULARY: ReadonlySet<string> = new Set<string>([
    ...content.breeds.map((breed) => breed.id),
    ...content.drills.map((drill) => drill.id),
    ...content.foods.map((food) => food.id),
    ...content.tournaments.map((meet) => meet.id),
    ...content.tournaments.flatMap((meet) => meet.opponents.map((opponent) => opponent.id)),
    ...content.techniques.map((technique) => technique.id),
    ...content.pastimes.map((pastime) => pastime.id),
    ...content.habits.map((habit) => habit.id),
    ...TEMPER_IDS,
    ...STAT_IDS,
    ...RANK_IDS,
    ...TECHNIQUE_CLASSES,
    ...INTENSITIES,
])

/** Every banned literal in a module, with the file that holds it. */
function smuggled(path: string): readonly { file: string; literal: string }[] {
    return literals(path)
        .filter((literal) => VOCABULARY.has(literal))
        .map((literal) => ({ file: path, literal }))
}

describe('the portal writes none of the game down', () => {
    const files = sources(PORTAL)

    it('has files to check', () => {
        expect(files.length).toBeGreaterThan(0)
    })

    it('holds no content id, stat, rank, class, or intensity as a literal', () => {
        expect(files.flatMap((file) => smuggled(file))).toEqual([])
    })

    it('would catch one', () => {
        // The check that the check works: the ban is worth nothing if the reader
        // or the vocabulary is wrong, so insert a stance and look for it.
        const [first] = files
        if (first === undefined) {
            throw new Error('the portal has no sources')
        }
        const [stance] = TECHNIQUE_CLASSES
        const spiked = `${declarations(first)}\nconst stance = '${stance}';\n`
        const found = (spiked.match(/'(?:[^'\\\n]|\\.)*'/gu) ?? [])
            .map((quoted) => quoted.slice(1, -1))
            .filter((literal) => VOCABULARY.has(literal))
        expect(found).toContain(stance)
    })
})

describe('the client builds no action', () => {
    const files = sources(RANCH)

    it('holds no content id, stat, rank, class, or intensity as a literal', () => {
        expect(files.flatMap((file) => smuggled(file))).toEqual([])
    })

    it('carries no action literal in any object', () => {
        // `type: 'train'` in a client file means the client built a move the
        // portal was supposed to hand it. The portal's own `moves.ts` is the one
        // place above the sim allowed to, and it is not under this half.
        const actionTypes = ['train', 'rest', 'feed', 'enter_tournament', 'succeed', 'advance_month']
        const offenders = files.flatMap((file) => {
            const source = declarations(file)
            return actionTypes.flatMap((type) =>
                new RegExp(`type\\s*:\\s*['"\`]${type}['"\`]`, 'u').test(source) ? [{ file, type }] : [],
            )
        })
        expect(offenders).toEqual([])
    })
})
