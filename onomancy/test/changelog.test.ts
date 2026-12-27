/** What the notice board may say. The page is for players, so a title is not trusted. */
import { describe, expect, it } from 'vitest'

import { allowedBehind, isPublic, mergedIn, newsFrom, readRecord, wordsOf } from '../tools/changelog.ts'

const line = (at: string, title: string): string => `${at}\u001F${title}`

describe('the words of a title', () => {
    it.each([
        ['Send a creature to a friend as a link (#39)', 'Send a creature to a friend as a link'],
        ['fix(ranch): the jar hears you again (#50)', 'The jar hears you again'],
        ['Implement techniques: content and learning (#15)', null],
        ['web: add a favicon (#33)', null],
        ['Bump three from 0.187 to 0.188 (#51)', null],
        ['Bump the npm group with 3 updates (#55)', null],
        ['Balance: raise the seeds (#56)', null],
        ['See the new page at example.com (#57)', null],
        ['Undo 1234567 (#58)', null],
        ['Bump into a rival at the gate (#52)', 'Bump into a rival at the gate'],
        ['What Eddie asked for (#53)', null],
        ['Undo 0f97a92 (#54)', null],
    ])('%s', (title, words) => {
        expect(wordsOf(title)).toBe(words)
    })
})

describe('the news', () => {
    const merged = mergedIn(
        [
            line('2026-12-24T09:00:00-05:00', 'A second jar (#61)'),
            line('2026-12-24T08:00:00-05:00', 'work that is not merged'),
            line('2026-12-23T08:00:00-05:00', 'Rework the panel (#60)'),
        ].join('\n'),
    )

    it('takes merged pull requests only, and says when in UTC', () => {
        expect(merged.map(({ pr, at }) => [pr, at])).toEqual([
            ['61', '2026-12-24T14:00:00.000Z'],
            ['60', '2026-12-23T13:00:00.000Z'],
        ])
    })

    it('adds what git no longer has, lets the record speak, and waits for what has not merged', () => {
        expect(
            newsFrom(merged, {
                '2': { at: '2026-01-02T00:00:00.000Z', say: 'The first jar' },
                '60': { say: 'The panel is easier to read' },
                '99': { say: 'Not merged yet' },
            }).map(({ text }) => text),
        ).toEqual(['A second jar', 'The panel is easier to read', 'The first jar'])
    })

    it('has a record that may go on a public page', () => {
        const said = Object.values(readRecord()).flatMap(({ say }) => (say === null ? [] : [say]))
        expect(said.filter((text) => !isPublic(text))).toEqual([])
    })
})

describe('how far behind the record may be', () => {
    const onMain = allowedBehind('refs/heads/main')

    it.each(['refs/pull/47/merge', 'refs/heads/a-branch', undefined])('is stricter before a merge: %s', (ref) => {
        expect(allowedBehind(ref)).toBe(5)
    })

    it('lets main pass after a green pull request, and after others that merge beside it', () => {
        expect(onMain).toBeGreaterThan(allowedBehind('refs/pull/47/merge') + 1)
    })

    it('fails main before a line leaves the ten commits that Vercel sees', () => {
        expect(onMain).toBeLessThan(10)
    })
})
