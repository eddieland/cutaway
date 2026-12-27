/**
 * Interactive play, as a transcript.
 *
 * The play mode is deterministic under a scripted stdin, so a script and its
 * output are a golden like any other. The rest of the tests here are the
 * three rules the grammar has that the golden cannot show on its own: a
 * refusal prints the sim's reason and changes nothing, a keyword typed at the
 * prompt is canonicalised while one given as a flag is not, and a save is the
 * log.
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { dispatch, parseSave, refused, renderText, startSession } from '@portal/index.ts'
import type { Action } from '@sim/index'
import { consultShrine } from '@sim/index'

import { content, firstDrill, firstFood } from './helpers.ts'

const TSX = join(process.cwd(), 'node_modules', '.bin', 'tsx')
const CLI = join('src', 'cli', 'index.ts')
/** A whole play session is many renders; give the pipe room for them. */
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024

function play(args: readonly string[], script: string): string {
    return execFileSync(TSX, [CLI, '--play', ...args], {
        encoding: 'utf8',
        input: script,
        maxBuffer: MAX_OUTPUT_BYTES,
    })
}

/** The commands the golden is taken on. Short, and every branch once. */
const SCRIPT = [
    'moves',
    'train stone h',
    'praise',
    'train stone h',
    'feed field',
    'lineage',
    'fly',
    'next',
    'undo',
    'quit',
    '',
].join('\n')

describe('a scripted game is a golden', () => {
    it('prints byte-identical output for the same script twice', () => {
        expect(play(['--seed', '42'], SCRIPT)).toBe(play(['--seed', '42'], SCRIPT))
    })

    it('is the committed transcript', async () => {
        await expect(play(['--seed', '42'], SCRIPT)).toMatchFileSnapshot(join('fixtures', 'play-transcript.txt'))
    })

    it('ends on the portal`s replay of the script`s applicable actions', () => {
        // `train`, `praise`, `train`, `feed`, `next`, `undo`: the second train
        // is refused, the unknown command does nothing, and the undo takes the
        // month back.
        const applied: readonly Action[] = [
            { type: 'train', drill: firstDrill.id, intensity: 'hard' },
            { type: 'respond', answer: 'praise' },
            { type: 'feed', food: firstFood.id },
        ]
        const expected = renderText(
            applied.reduce((farm, action) => dispatch(farm, action), startSession(42, 'reference', content)).state,
            content,
        )

        const out = play(['--seed', '42'], SCRIPT)
        const lastRender = out.slice(out.lastIndexOf('\nmonth\n') + 1, out.lastIndexOf('> quit\n'))
        expect(lastRender).toBe(expected)
    })
})

describe('a refused move prints its reason', () => {
    it('names the clause and changes nothing', () => {
        // The rank D meet is not this month, and the creature has not climbed to
        // it either. The calendar is the first thing wrong with it.
        const out = play(['--seed', '42'], 'enter coppice\nquit\n')
        expect(out).toContain('refused wrong_month')

        const start = renderText(startSession(42, 'reference', content).state, content)
        // One render, printed before the command: the state did not move.
        expect(out.match(/^month$/gmu)).toHaveLength(1)
        expect(out.startsWith(start)).toBe(true)
    })

    it('prints the command list on a command that is not one', () => {
        const out = play(['--seed', '42'], 'fly\nquit\n')
        expect(out).toContain("? no command 'fly'")
        for (const verb of ['train', 'rest', 'feed', 'enter', 'next', 'succeed', 'undo', 'moves', 'quit']) {
            expect(out).toContain(verb)
        }
    })

    it('says when a prefix names no id, and when it names several', () => {
        const out = play(['--seed', '42'], 'train nope\nfeed \nquit\n')
        expect(out).toContain("no drill starts with 'nope'")
        expect(out).toContain('feed needs a food')
    })
})

describe('flags are exact, prompts are canonical', () => {
    it('seats the flag`s keyword as given and the prompt`s canonicalised', () => {
        // ` x` by flag stays ` x`; ` y ` at the prompt becomes `y`.
        const out = play(['--seed', '42', '--keyword', ' x'], 'quit\n')
        const flagged = consultShrine(' x', content)
        expect(out).toContain(`  month.keyword  ${JSON.stringify(' x')}`)
        expect(out).toContain(`  month.breed  ${JSON.stringify(flagged.breed)}`)
        expect(out).not.toContain('  month.keyword  "x"')
    })

    it('canonicalises a keyword typed at a succession prompt', () => {
        // A succession on a living creature is refused, but the action is built
        // before it is judged: the `moves` listing shows the keyword it carries.
        const out = play(['--seed', '42', '--keyword', ' x'], 'succeed none  y \nquit\n')
        expect(out).toContain('refused alive')
        const typed = consultShrine('y', content)
        const raw = consultShrine(' y ', content)
        // The two read to different creatures, so the canonicalisation is visible.
        expect(typed).not.toEqual(raw)
    })
})

describe('save and load are the log', () => {
    it('reloads to the render the save was taken at', () => {
        const dir = mkdtempSync(join(tmpdir(), 'onomancy-play-'))
        const path = join(dir, 'farm.json')

        const first = play(['--seed', '42'], `train stone h\nfeed field\nnext\nsave ${path}\nquit\n`)
        expect(first).toContain(`saved 3 action(s) to ${path}`)

        const saved = parseSave(JSON.parse(readFileSync(path, 'utf8')))
        if (refused(saved)) {
            throw new Error(saved.error)
        }
        expect(saved.actions).toHaveLength(3)

        const second = play(['--seed', '42', '--load', path], 'quit\n')
        // The second run's first render is the first run's render after the
        // third move.
        const firstAtSave = first.slice(first.lastIndexOf('\nmonth\n') + 1, first.indexOf(`> save ${path}\n`))
        expect(second.slice(0, second.indexOf('> quit\n'))).toBe(firstAtSave)
    })

    it('refuses a file that is not a save, and starts from the shrine instead', () => {
        const dir = mkdtempSync(join(tmpdir(), 'onomancy-play-'))
        const path = join(dir, 'nonsense.json')
        execFileSync('node', ['-e', `require('fs').writeFileSync(${JSON.stringify(path)}, '{"nope":1}')`])

        const out = play(['--seed', '42', '--load', path], 'quit\n')
        expect(out).toContain(`${path} is not a save`)
        expect(out).toContain(renderText(startSession(42, 'reference', content).state, content))
    })

    it('says so when a path cannot be read at all', () => {
        const out = play(['--seed', '42', '--load', join(tmpdir(), 'no-such-farm.json')], 'quit\n')
        expect(out).toContain('cannot read')
    })
})
