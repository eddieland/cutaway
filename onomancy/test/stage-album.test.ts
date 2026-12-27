import { beforeEach, describe, expect, it, vi } from 'vitest'

import { keepPrint, prints } from '../src/ranch/album.ts'

let store = new Map<string, string>()
let roomFor = Infinity

const print = (n: number, size = 10): { url: string; name: string; line: string } => ({
    url: `data:image/jpeg;base64,${'x'.repeat(size)}`,
    name: `Moss ${String(n)}`,
    line: 'Spring',
})

beforeEach(() => {
    store = new Map()
    roomFor = Infinity
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
            if (value.length > roomFor) {
                throw new Error('full')
            }
            store.set(key, value)
        },
    })
})

describe('the prints in the book', () => {
    it('come newest first, and the oldest ones go', () => {
        for (let n = 0; n < 15; n++) {
            keepPrint(print(n))
        }
        expect(prints()).toHaveLength(12)
        expect(prints()[0]?.name).toBe('Moss 14')
    })

    it('make room for the new one when the browser is full, and never touch the farm', () => {
        store.set('onomancy.ranch.save', 'the farm')
        roomFor = 700
        for (let n = 0; n < 6; n++) {
            keepPrint(print(n, 200))
        }
        expect(prints()[0]?.name).toBe('Moss 5')
        expect(prints().length).toBeLessThan(4)
        // One that is too large for the browser is lost, and the others stay.
        const before = prints()
        keepPrint(print(9, 5000))
        expect(prints()).toEqual(before)
        expect(store.get('onomancy.ranch.save')).toBe('the farm')
    })

    it('are gone, and nothing else, when the list is torn', () => {
        store.set('onomancy.ranch.album', '[{"url":')
        expect(prints()).toEqual([])
        store.set('onomancy.ranch.album', '[{"url":"javascript:alert(1)","name":"a","line":"b"}, 4]')
        expect(prints()).toEqual([])
    })
})
