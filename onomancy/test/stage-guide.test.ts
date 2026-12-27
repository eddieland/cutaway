/** The rancher: her data fits the stage, her lines stay short, and nobody is taught twice. */
import { beforeEach, describe, expect, it } from 'vitest'

import { monthView, startSession } from '@portal/index'
import { FOLK_MOVES } from '@stage/creature/folk-moves'

import type { Facts, PanelId } from '../src/ranch/guide.ts'
import { Guide } from '../src/ranch/guide.ts'
import { fill, lead, leadLooks } from '../src/ranch/lead.ts'
import { readKnown } from '../src/ranch/storage.ts'
import { content } from './helpers.ts'

const store = new Map<string, string>()
beforeEach(() => {
    store.clear()
    globalThis.localStorage = {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
        removeItem: (key: string) => void store.delete(key),
    } as unknown as Storage
})

const month = monthView(startSession(7, 'pickle', content).state, content)
const calm: Facts = { month, meet: false, fee: false }
const PANELS: readonly PanelId[] = ['month', 'work', 'play', 'meets', 'moment', 'supper', 'call', 'next']

const lines = [
    ...lead.gate,
    lead.met,
    ...lead.back,
    ...lead.chat,
    ...Object.values(lead.lessons),
    ...Object.values(lead.remarks),
    lead.goodbye.sit,
    ...Object.values(lead.goodbye.memories),
    lead.goodbye.word,
    lead.goodbye.jar,
    lead.goodbye.title,
]

describe('the rancher', () => {
    it('has a body, and a face and a gesture for each line', () => {
        expect(leadLooks.plan).toBe('folk')
        for (const line of lines) {
            expect(lead.faces).toHaveProperty(line.face)
            expect(FOLK_MOVES).toHaveProperty(line.act)
        }
    })

    it('says at most two lines at once on a phone', () => {
        const longest = {
            NAME: 'Marmalade',
            OTHER: 'Marmalade',
            FOOD: 'Honeycake',
            MEET: 'Coppice Circuit',
            WORD: 'Moss',
            WHY: 'too tired and hungry',
        }
        // A phone 390 px wide holds about 43 letters in a line of this type.
        const long = lines
            .map(({ says }) => fill(says, { ...longest, HABIT: 'for noticing' }))
            .filter((says) => says.length > 86)
        expect(long).toEqual([])
    })

    it('says each small thing once, also to a returning player, and nothing when she is asked to be quiet', () => {
        const guide = new Guide(null)
        guide.knowAll()
        for (const [i] of lead.chat.entries()) {
            expect(guide.chat).toBe(i)
            guide.noteChat(i)
        }
        expect(guide.chat).toBeNull()
        const other = new Guide([])
        other.quiet = true
        expect(other.chat).toBeNull()
    })

    it('teaches in at most two sentences', () => {
        const wordy = Object.values(lead.lessons).filter(({ says }) => says.split(/[.!?](?: |$)/u).length > 3)
        expect(wordy).toEqual([])
    })

    it('leaves no blank unfilled', () => {
        expect(fill('NAME ran for FOOD.', { NAME: 'Moss', FOOD: 'Honeycake' })).toBe('Moss ran for Honeycake.')
        const left = lines.map(({ says }) => fill(says, {})).filter((says) => /\b[A-Z]{3,}\b/u.test(says))
        expect(left).toEqual([])
    })
})

describe('the guide', () => {
    it('gives each lesson once, one on a page', () => {
        const guide = Guide.open()
        expect(guide.isNew).toBe(true)
        guide.begin()
        expect(guide.due('month', calm)).toBe('work')
        expect(guide.due('month', calm)).toBe('work')
        guide.note('work')
        expect(guide.due('month', calm)).toBeNull()
        expect(guide.due('work', calm)).toBe('effort')
        guide.note('effort')
        expect(guide.due('work', calm)).toBe('drills')
        // A page that is loaded again goes on where it was.
        const again = Guide.open()
        expect(again.isNew).toBe(false)
        expect(again.due('work', calm)).toBe('drills')
        expect(again.pages().written).toEqual(['work', 'effort'])
    })

    it('says the thing that cannot wait first', () => {
        const guide = new Guide(['work'])
        const red = { ...month, fatigue: { value: 80, cap: 100 } }
        expect(guide.due('month', { ...calm, month: { ...red, age: 5 } })).toBe('danger')
        expect(guide.due('month', { ...calm, meet: true, month: red })).toBe('meet')
        expect(guide.due('month', { ...calm, month: { ...month, age: 5 } })).toBe('life')
    })

    it('teaches nothing to a player who had a farm before she came', () => {
        const guide = Guide.open()
        guide.knowAll()
        for (const panel of PANELS) {
            expect(guide.due(panel, { month, meet: true, fee: true })).toBeNull()
        }
        expect(guide.fresh('won')).toBe(false)
        expect(guide.pages().empty).toBe(0)
    })

    it('is quiet when the player asks, and goes on when the player asks again', () => {
        const guide = Guide.open()
        guide.quiet = true
        expect(guide.due('month', calm)).toBeNull()
        expect(guide.shows('bond', null)).toBe(true)
        guide.quiet = false
        expect(guide.due('month', calm)).toBe('work')
    })

    it('shows a bar from the lesson that explains it', () => {
        const guide = new Guide([])
        expect(guide.shows('fullness', null)).toBe(false)
        expect(guide.shows('fullness', 'supper')).toBe(true)
        guide.note('supper')
        expect(guide.shows('fullness', null)).toBe(true)
        guide.knowAll()
        for (const meter of ['fatigue', 'stress', 'fullness', 'spirits', 'bond'] as const) {
            expect(guide.shows(meter, null)).toBe(true)
        }
    })

    it('puts a thing in the bar from the lesson that explains it', () => {
        const guide = new Guide(['work'])
        expect(guide.told(['life'], null)).toBe(false)
        expect(guide.told(['life'], 'life')).toBe(true)
        guide.note('ring')
        expect(guide.told(['meet', 'ring'], null)).toBe(true)
        guide.quiet = true
        expect(guide.told(['life'], null)).toBe(true)
    })

    it('starts nobody over because of a torn list', () => {
        store.set('onomancy.ranch.known', '["work"')
        expect(readKnown()).toEqual([])
        expect(Guide.open().isNew).toBe(false)
    })
})
