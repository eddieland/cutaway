/**
 * The addresses of the site, and what a player already has (ADR 0021).
 *
 * A link that somebody sent and a farm in somebody's browser are older than the page that reads them. These tests
 * hold the addresses and the storage keys as text, because a change to either one loses them.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { startSession, toLink, toSave } from '@portal/index.ts'

import front from '../index.html?raw'
import older from '../ranch.html?raw'
import { linkTo, visited, wordInAddress } from '../src/ranch/link.ts'
import { drawSeed, restore, store } from '../src/ranch/storage.ts'
import config from '../vite.config.ts'
import { content, FIXTURE_KEYWORD } from './helpers.ts'

const RANCH = 'onomancy.ranch.save'
const PLAIN = 'onomancy.save'
const UNREAD = 'onomancy.ranch.unread'

const farm = startSession(7, FIXTURE_KEYWORD, content)
const other = startSession(8, 'pickle', content)
const saved = (session: typeof farm): string => JSON.stringify(toSave(session))

/** A browser that holds these saves. The map is what it holds afterward. */
function browserWith(saves: Record<string, string>): Map<string, string> {
    const held = new Map(Object.entries(saves))
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => held.get(key) ?? null,
        setItem: (key: string, value: string) => held.set(key, value),
    })
    return held
}

afterEach(() => {
    vi.unstubAllGlobals()
})

describe('the addresses', () => {
    it('has the ranch at the front', () => {
        expect(front).toContain('<script type="module" src="/src/ranch/main.ts"></script>')
    })

    it('sends the older address to the front, with the query and the visit, and leaves no step for Back', () => {
        expect(older).toMatch(
            /<script>\s*location\.replace\(`\/\$\{location\.search\}\$\{location\.hash\}`\)\s*<\/script>/u,
        )
        expect(older).toContain('<a href="/">')
        expect(older).not.toContain('type="module"')
    })

    it('builds both pages', () => {
        expect(config.build?.rolldownOptions?.input).toEqual(['index.html', 'ranch.html'])
    })

    it.each(['/', '/index.html'])('makes a link to the front from %s, and reads it back', (pathname) => {
        vi.stubGlobal('location', { origin: 'https://host', pathname })
        const link = linkTo(farm)
        expect(link).toBe(`https://host/#visit=${toLink(farm)}`)

        vi.stubGlobal('location', new URL(link))
        expect(visited(content)).toMatchObject({ state: farm.state })
    })
})

describe('an address of the plain page', () => {
    it('names one creature, and the next word draws its own seed', () => {
        const at = new URL('https://host/?still&seed=7&keyword=pickle')
        vi.stubGlobal('location', at)
        vi.stubGlobal('history', {
            replaceState: (_state: null, _title: string, url: string) => {
                at.href = new URL(url, at).href
            },
        })
        expect(wordInAddress()).toBe('pickle')
        expect(drawSeed()).toBe(7)
        expect(wordInAddress()).toBe('')
        expect(at.search).toBe('?still=')
        expect(drawSeed()).not.toBe(7)
    })
})

describe('the farm in the browser', () => {
    it('comes back from the key that the ranch always had', () => {
        browserWith({ [RANCH]: saved(farm) })
        expect(restore(content)).toMatchObject({ state: farm.state })
    })

    it('comes back from the plain page when the ranch has none, and stays there too', () => {
        const held = browserWith({ [PLAIN]: saved(farm) })
        expect(restore(content)).toMatchObject({ state: farm.state })
        store(other)
        expect(held).toEqual(
            new Map([
                [PLAIN, saved(farm)],
                [RANCH, saved(other)],
            ]),
        )
    })

    it('is the one of the ranch when both pages have one', () => {
        browserWith({ [PLAIN]: saved(farm), [RANCH]: saved(other) })
        expect(restore(content)).toMatchObject({ state: other.state })
    })

    it('never gives way to the one of the plain page, also when nobody can read it', () => {
        const held = browserWith({ [PLAIN]: saved(farm), [RANCH]: 'torn' })
        expect(restore(content)).toBe('unreadable')
        expect(held.get(UNREAD)).toBe('torn')
    })

    it('is unreadable when only a torn one of the plain page is there', () => {
        const held = browserWith({ [PLAIN]: 'torn' })
        expect(restore(content)).toBe('unreadable')
        expect(held).toEqual(new Map([[PLAIN, 'torn']]))
    })

    it('is nothing in a browser that has none', () => {
        browserWith({})
        expect(restore(content)).toBe('nothing')
    })
})
